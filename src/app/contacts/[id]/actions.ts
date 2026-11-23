"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/action-support";
import { applyContactUpdate, getCompanyRef, getContactForEdit } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { companyChangeEntry, ownerChangeEntry, sanitizeContactInputs } from "@/lib/domain/record-edits";
import type { TimelineDraft } from "@/lib/domain/types";
import { isUsableCompany } from "@/lib/domain/relations";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/**
 * Edits one or more contact fields in place. An owner change and a move to another
 * company are logged on the contact's timeline. Links on opportunities stay (spec/02).
 */
export async function updateContactField(id: number, raw: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    const { values, errors } = sanitizeContactInputs(raw);
    if (errors.length > 0) return { status: "error", errors };

    const [users, before] = await Promise.all([getUsers(), getContactForEdit(id)]);
    if (!before) return { status: "error", message: text.errors.notFound };
    if (values.owner_id !== undefined && !users.some((u) => u.id === values.owner_id)) {
      return { status: "error", errors: [{ field: "owner_id", code: "invalid" }] };
    }
    if (Object.keys(values).length === 0) return { status: "ok" };

    const userName = (userId: number) => users.find((u) => u.id === userId)?.name ?? "Unknown";
    const timeline: TimelineDraft[] = [];
    if (values.owner_id !== undefined) {
      const entry = ownerChangeEntry("contact", before.owner_id, values.owner_id, userName);
      if (entry) timeline.push(entry);
    }
    if (values.company_id !== undefined && values.company_id !== before.company_id) {
      const target = values.company_id === null ? null : await getCompanyRef(values.company_id);
      // A contact cannot be moved to a company that is missing or archived.
      if (values.company_id !== null && !isUsableCompany(target)) {
        return { status: "error", errors: [{ field: "company_id", code: "invalid" }] };
      }
      const entry = companyChangeEntry("contact", before.company, target ? { id: target.id, name: target.name } : null);
      if (entry) timeline.push(entry);
    }

    const current = await getCurrentUser(users);
    await applyContactUpdate(id, { fields: values, timeline, actorId: current.id });
    revalidatePath("/", "layout");
    return { status: "ok" };
  } catch (error) {
    logActionError("updateContactField", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
