"use server";

import { revalidatePath } from "next/cache";
import { whoIsActing } from "@/app/action-support";
import { aktaEnabled, fetchProfile, searchCompanies } from "@/lib/akta-client";
import {
  beginAktaRequest,
  failAktaRequest,
  getAktaUsage,
  getCompanyForAkta,
  hasAktaProfile,
  removeAktaProfile,
  storeAktaProfile,
  type AktaGuard,
} from "@/lib/data/akta";
import { fetchedDetail, lookupQuery, matchesOfDomain, type AktaUsage, monthWindow, PROFILE_CREDITS, planCopy, readProfile, REMOVED_DETAIL, withinLimit, type AktaCandidate } from "@/lib/domain/akta";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { isId } from "@/lib/domain/ids";
import { formatDate } from "@/lib/format";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

// Server actions of the AKTA profile (spec/13). Each checks its input, lets the data layer and the akta.pro client do
// the work, and turns the outcome into a message. The key never leaves the server and never appears in a message.

const t = text.akta;

export type LookupResult =
  | { status: "ok"; kind: "domain" | "name"; query: string; candidates: AktaCandidate[]; usage: AktaUsage; needsWebsite: boolean }
  | { status: "error"; message: string };

export type ActionOutcome = { status: "ok" } | { status: "error"; message: string };

const guardMessage = (code: AktaGuard, usage?: AktaUsage): string => {
  if (code === "limit_reached" && usage) return t.limitReached(usage.used, usage.limit, formatDate(usage.resetsOn));
  return t.errors[code];
};

/** Whether the server has an akta.pro key, so the forms know whether to offer the buttons (rule 10). */
export async function aktaEnabledAction(): Promise<boolean> {
  return aktaEnabled();
}

/** The free lookup of the dialog (rule 4): by the domain of the website, or by name when asked or when there is no website. */
export async function aktaLookupAction(companyId: unknown, byName: unknown): Promise<LookupResult> {
  try {
    if (!isId(companyId)) return { status: "error", message: text.errors.invalid };
    if (!aktaEnabled()) return { status: "error", message: t.errors.off };
    const company = await getCompanyForAkta(companyId);
    if (!company) return { status: "error", message: t.errors.company_not_found };
    if (company.archived) return { status: "error", message: t.errors.company_archived };
    if (await hasAktaProfile(companyId)) return { status: "error", message: t.errors.profile_exists };
    const usage = await getAktaUsage();
    const planned = lookupQuery(company);
    // Without a website the dialog asks for one first; only when the user chooses to search by name is a name sent.
    if (planned.kind === "name" && byName !== true) return { status: "ok", kind: "name", query: planned.query, candidates: [], usage, needsWebsite: true };
    const query = byName === true ? { kind: "name" as const, query: company.name.trim() } : planned;
    const found = await searchCompanies(query.query);
    if (!found.ok) return { status: "error", message: found.reason === "rate_limited" ? t.errors.search_limit : t.errors.lookup_failed };
    // The search is fuzzy: a domain is answered with many similar companies, of which only the exact ones are shown.
    const shown = query.kind === "domain" ? matchesOfDomain(found.candidates, query.query).candidates : found.candidates;
    return { status: "ok", kind: query.kind, query: query.query, candidates: shown.slice(0, 10), usage, needsWebsite: false };
  } catch (error) {
    logActionError("aktaLookup", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

const AKTA_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The paid request (rules 1, 5, 6, 8, 11 and 17). It logs the request first, which checks the monthly limit and the
 * one-profile rule under a lock, asks akta.pro for the company by its own id, and stores everything in one step.
 * Whatever goes wrong after the request was logged marks it failed, so nothing is half stored and no credit is counted.
 */
export async function aktaFetchAction(companyId: unknown, candidate: unknown): Promise<ActionOutcome> {
  let requestId: number | null = null;
  try {
    if (!isId(companyId) || typeof candidate !== "string" || !AKTA_ID.test(candidate)) return { status: "error", message: text.errors.invalid };
    if (!aktaEnabled()) return { status: "error", message: t.errors.off };
    const { current } = await whoIsActing();
    const now = new Date();
    const window = monthWindow(now, todayInAmsterdam(now));
    const usage = await getAktaUsage(now);
    // The same check the database makes, so a refused request shows the count without a round trip to akta.pro.
    if (!withinLimit(usage.used, PROFILE_CREDITS, usage.limit)) return { status: "error", message: guardMessage("limit_reached", usage) };
    const begun = await beginAktaRequest(companyId, current.id, PROFILE_CREDITS, usage.limit, window);
    if (!begun.ok) return { status: "error", message: guardMessage(begun.code, usage) };
    requestId = begun.requestId;

    const profile = await fetchProfile(candidate);
    if (!profile.ok) {
      await failAktaRequest(requestId);
      return { status: "error", message: profile.reason === "not_found" ? t.errors.not_found : t.errors.fetch_failed };
    }
    const company = await getCompanyForAkta(companyId);
    if (!company) {
      await failAktaRequest(requestId);
      return { status: "error", message: t.errors.company_not_found };
    }
    const summary = readProfile(profile.sections);
    const plan = planCopy(company, summary);
    const stored = await storeAktaProfile({
      requestId,
      companyId,
      aktaId: profile.aktaId,
      sections: profile.sections,
      credits: profile.credits,
      industries: summary.industries.map((i) => ({ code: i.code, label: i.label })),
      copy: plan.values,
      detail: fetchedDetail(profile.credits),
      actorId: current.id,
    });
    if (!stored.ok) {
      await failAktaRequest(requestId);
      return { status: "error", message: guardMessage(stored.code) };
    }
    revalidatePath("/", "layout");
    return { status: "ok" };
  } catch (error) {
    // The request may have been logged: it spent nothing the application knows of.
    if (requestId !== null) await failAktaRequest(requestId).catch(() => {});
    logActionError("aktaFetch", error);
    return { status: "error", message: t.errors.fetch_failed };
  }
}

/** Removes the profile of a company (rule 16). Free; the request log and the copied values stay. */
export async function removeAktaProfileAction(companyId: unknown): Promise<ActionOutcome> {
  try {
    if (!isId(companyId)) return { status: "error", message: text.errors.invalid };
    const { current } = await whoIsActing();
    const removed = await removeAktaProfile(companyId, REMOVED_DETAIL, current.id);
    if (!removed.ok) return { status: "error", message: guardMessage(removed.code) };
    revalidatePath("/", "layout");
    return { status: "ok" };
  } catch (error) {
    logActionError("removeAktaProfile", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
