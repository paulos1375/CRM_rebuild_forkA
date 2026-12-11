import "server-only";
import { AKTA_SECTIONS, monthWindow, monthlyLimit, type AktaSection } from "../domain/akta";
import { todayInAmsterdam } from "../domain/dates";
import { supabaseServer } from "../supabase/server";

// Reads and writes of the AKTA profile (spec/13). The rules are in src/lib/domain/akta.ts, the writes go through the
// functions of the akta_profile migration, which re-check their guards under a lock.

const TABLE: Record<AktaSection, string> = {
  firmographic: "akta_firmographic",
  business_model: "akta_business_model",
  company_assessment: "akta_company_assessment",
  industry: "akta_industry",
  location: "akta_location",
  technology: "akta_technology",
};

export interface StoredProfile {
  aktaId: string;
  fetchedAt: string;
  /** Each section as akta.pro returned it. */
  sections: Record<AktaSection, Record<string, unknown>>;
}

/** The AKTA profile of a company, or null when it has none. */
export async function getAktaProfile(companyId: number): Promise<StoredProfile | null> {
  const db = supabaseServer();
  const results = await Promise.all(
    AKTA_SECTIONS.map(async (section) => {
      const { data, error } = await db.from(TABLE[section]).select("akta_id, fetched_at, data").eq("company_id", companyId).maybeSingle();
      if (error) throw new Error(error.message);
      return [section, data] as const;
    }),
  );
  const firmographic = results.find(([s]) => s === "firmographic")?.[1];
  if (!firmographic) return null;
  const sections = Object.fromEntries(results.map(([section, row]) => [section, (row?.data as Record<string, unknown> | undefined) ?? {}])) as StoredProfile["sections"];
  return { aktaId: firmographic.akta_id as string, fetchedAt: firmographic.fetched_at as string, sections };
}

/** Whether a company has a profile, without reading it. */
export async function hasAktaProfile(companyId: number): Promise<boolean> {
  const { count, error } = await supabaseServer().from("akta_firmographic").select("company_id", { count: "exact", head: true }).eq("company_id", companyId);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export interface AktaUsage {
  used: number;
  limit: number;
  /** The first day of the next month, the day the count starts again. */
  resetsOn: string;
}

/** The credits spent this calendar month in Amsterdam time, from the request log (spec/13 rule 17). A running request counts with its expected credits. */
export async function getAktaUsage(now: Date = new Date()): Promise<AktaUsage> {
  const window = monthWindow(now, todayInAmsterdam(now));
  const { data, error } = await supabaseServer()
    .from("akta_requests")
    .select("credits")
    .in("status", ["running", "done"])
    .gte("requested_at", window.from.toISOString())
    .lt("requested_at", window.to.toISOString());
  if (error) throw new Error(error.message);
  const used = (data ?? []).reduce((sum, r) => sum + Number(r.credits), 0);
  return { used: Math.round(used * 10) / 10, limit: monthlyLimit(process.env.AKTA_MONTHLY_CREDIT_LIMIT), resetsOn: window.resetsOn };
}

export interface CompanyForAkta {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  size: string | null;
  city: string | null;
  country: string | null;
  archived: boolean;
}

export async function getCompanyForAkta(companyId: number): Promise<CompanyForAkta | null> {
  const { data, error } = await supabaseServer().from("companies").select("id, name, website, industry, size, city, country, archived").eq("id", companyId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as CompanyForAkta | null;
}

/** The guard codes of the AKTA functions, which the application turns into messages. */
export type AktaGuard = "company_not_found" | "company_archived" | "profile_exists" | "limit_reached" | "no_profile" | "request_not_running";
const GUARDS: readonly string[] = ["company_not_found", "company_archived", "profile_exists", "limit_reached", "no_profile", "request_not_running"];

function guard(error: { message: string } | null): { ok: true } | { ok: false; code: AktaGuard } {
  if (!error) return { ok: true };
  if (GUARDS.includes(error.message)) return { ok: false, code: error.message as AktaGuard };
  throw new Error(error.message);
}

/** Logs a request as running and checks every guard under one lock. Returns its id. */
export async function beginAktaRequest(companyId: number, actorId: number, expected: number, limit: number, window: { from: Date; to: Date }): Promise<{ ok: true; requestId: number } | { ok: false; code: AktaGuard }> {
  const { data, error } = await supabaseServer().rpc("begin_akta_request", {
    p_company_id: companyId,
    p_actor: actorId,
    p_expected: expected,
    p_limit: limit,
    p_from: window.from.toISOString(),
    p_to: window.to.toISOString(),
  });
  const outcome = guard(error);
  return outcome.ok ? { ok: true, requestId: data as number } : outcome;
}

/** A request that failed spent nothing. Never throws, because it runs while another failure is being handled. */
export async function failAktaRequest(requestId: number): Promise<void> {
  await supabaseServer().rpc("fail_akta_request", { p_request_id: requestId });
}

export async function storeAktaProfile(input: {
  requestId: number;
  companyId: number;
  aktaId: string;
  sections: Record<string, unknown>;
  credits: number;
  industries: { code: string | null; label: string }[];
  copy: Record<string, string>;
  detail: string;
  actorId: number;
}): Promise<{ ok: true; filled: string[] } | { ok: false; code: AktaGuard }> {
  const { data, error } = await supabaseServer().rpc("store_akta_profile", {
    p_request_id: input.requestId,
    p_company_id: input.companyId,
    p_akta_id: input.aktaId,
    p_sections: input.sections,
    p_credits: input.credits,
    p_industries: input.industries,
    p_copy: input.copy,
    p_detail: input.detail,
    p_actor: input.actorId,
  });
  const outcome = guard(error);
  return outcome.ok ? { ok: true, filled: (data as string[] | null) ?? [] } : outcome;
}

export async function removeAktaProfile(companyId: number, detail: string, actorId: number): Promise<{ ok: true } | { ok: false; code: AktaGuard }> {
  const { error } = await supabaseServer().rpc("remove_akta_profile", { p_company_id: companyId, p_detail: detail, p_actor: actorId });
  return guard(error);
}

/** The Industry list for the pick list, by label (spec/13 rule 9). */
export async function getIndustries(): Promise<{ id: number; label: string; code: string | null }[]> {
  const { data, error } = await supabaseServer().from("industries").select("id, label, code").order("label").limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: number; label: string; code: string | null }[];
}

/** Adds an industry of our own, or finds the one with this label. */
export async function ensureIndustry(label: string): Promise<number> {
  const { data, error } = await supabaseServer().rpc("ensure_industry", { p_label: label });
  if (error) throw new Error(error.message);
  return data as number;
}
