"use server";

import { revalidatePath } from "next/cache";
import type { CreateResult } from "@/lib/create-result";
import { ensureIndustry } from "@/lib/data/akta";
import { createCompanyRecord, getAllCompanyNames } from "@/lib/data/record-creates";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { findDuplicateCompanies, sanitizeNewCompany, suggestCompanies } from "@/lib/domain/record-creation";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

export interface CompanyMatches {
  /** Same name, ignoring case and spaces: a warning (spec/04). */
  same: { id: number; name: string; archived: boolean; website: string | null }[];
  /** Names that contain what was typed: suggestions while typing. */
  similar: { id: number; name: string; archived: boolean; website: string | null }[];
}

/** Existing companies that match a name being typed. It never blocks anything. */
export async function findCompanyMatches(name: unknown): Promise<CompanyMatches> {
  try {
    if (typeof name !== "string" || name.trim() === "") return { same: [], similar: [] };
    const all = await getAllCompanyNames();
    const same = findDuplicateCompanies(name, all);
    const sameIds = new Set(same.map((c) => c.id));
    const similar = suggestCompanies(name, all).filter((c) => !sameIds.has(c.id));
    return { same, similar };
  } catch (error) {
    logActionError("findCompanyMatches", error);
    return { same: [], similar: [] };
  }
}

/** Creates a company. Duplicates only warn on screen, so a same-named company is allowed here (spec/04). */
export async function createCompany(raw: unknown): Promise<CreateResult> {
  try {
    const users = await getUsers();
    const current = await getCurrentUser(users);
    const { values, errors } = sanitizeNewCompany(raw, current.id);
    if (errors.length > 0) return { status: "error", errors };
    if (!users.some((u) => u.id === values.owner_id)) {
      return { status: "error", errors: [{ field: "owner_id", code: "invalid" }] };
    }
    const id = await createCompanyRecord(values, current.id);
    // An industry typed here joins the Industry list (spec/13 rule 9), so everybody can pick it.
    if (typeof values.industry === "string" && values.industry !== "") await ensureIndustry(values.industry).catch((e) => logActionError("ensureIndustry", e));
    revalidatePath("/", "layout");
    return { status: "ok", id };
  } catch (error) {
    logActionError("createCompany", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
