"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult } from "@/app/action-support";
import { deactivateProposition, getPropositionNames, insertProposition, renameProposition } from "@/lib/data/propositions";
import { isDuplicatePropositionName, sanitizePropositionName } from "@/lib/domain/propositions";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

const duplicate: ActionResult = { status: "error", errors: [{ field: "name", code: "duplicate_name" }] };

const refreshed = (): ActionResult => {
  revalidatePath("/", "layout");
  return { status: "ok" };
};

/** Adds a proposition. It starts active (spec/01, Proposition). */
export async function addProposition(name: unknown): Promise<ActionResult> {
  try {
    const clean = sanitizePropositionName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    if (isDuplicatePropositionName(clean.value, await getPropositionNames())) return duplicate;
    if ((await insertProposition(clean.value)) === "duplicate") return duplicate;
    return refreshed();
  } catch (error) {
    logActionError("addProposition", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Renames a proposition. Opportunities that use it show the new name. */
export async function renamePropositionAction(id: unknown, name: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    const clean = sanitizePropositionName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    if (isDuplicatePropositionName(clean.value, await getPropositionNames(), id)) return duplicate;
    const result = await renameProposition(id, clean.value);
    if (result === "duplicate") return duplicate;
    if (result === "missing") return { status: "error", message: text.errors.notFound };
    return refreshed();
  } catch (error) {
    logActionError("renamePropositionAction", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Deactivates a proposition: it can no longer be chosen, and stays on opportunities that already use it. */
export async function deactivatePropositionAction(id: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    if (!(await deactivateProposition(id))) return { status: "error", message: text.errors.notFound };
    return refreshed();
  } catch (error) {
    logActionError("deactivatePropositionAction", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
