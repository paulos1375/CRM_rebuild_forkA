"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/action-support";
import { type ArchivableRecord, getArchiveState, setRecordArchived } from "@/lib/data/archiving";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { archiveEntry, canRestoreOpportunity } from "@/lib/domain/archiving";
import { canArchiveCompany } from "@/lib/domain/relations";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

const RECORDS: readonly string[] = ["company", "contact", "opportunity"];

/**
 * Archives or restores a company, contact or opportunity (spec/04, Archiving). The rules are
 * checked here for a clear message and again inside the database function under a lock.
 */
export async function setArchived(record: unknown, id: unknown, archived: unknown): Promise<ActionResult> {
  try {
    if (typeof record !== "string" || !RECORDS.includes(record) || typeof archived !== "boolean") {
      return { status: "error", message: text.errors.invalid };
    }
    if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return { status: "error", message: text.errors.invalid };
    const kind = record as ArchivableRecord;

    const state = await getArchiveState(kind, id);
    if (!state) return { status: "error", message: text.errors.notFound };
    if (state.archived === archived) return { status: "ok" };

    if (kind === "company" && archived) {
      const check = canArchiveCompany(state.opportunities);
      if (!check.ok) return { status: "error", message: text.archive.blockedCompany(check.blockedBy.length) };
    }
    if (kind === "opportunity" && !archived && state.stage && !canRestoreOpportunity(state.stage, state.companyArchived)) {
      return { status: "error", message: text.archive.blockedRestore };
    }

    const current = await getCurrentUser(await getUsers());
    const outcome = await setRecordArchived(kind, id, archived, [archiveEntry(kind, archived)], current.id);
    if (outcome === "company_has_open_opportunities") return { status: "error", message: text.archive.blockedCompanyNow };
    if (outcome === "company_archived") return { status: "error", message: text.archive.blockedRestore };

    revalidatePath("/", "layout");
    return { status: "ok" };
  } catch (error) {
    logActionError("setArchived", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
