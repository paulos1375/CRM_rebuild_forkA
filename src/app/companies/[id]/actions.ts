"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/action-support";
import { ensureIndustry } from "@/lib/data/akta";
import { applyCompanyUpdate, getCompanyForEdit } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { ownerChangeEntry, sanitizeCompanyInputs } from "@/lib/domain/record-edits";
import type { TimelineDraft } from "@/lib/domain/types";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/** Edits one or more company fields in place. An owner change is logged on the company's timeline. */
export async function updateCompanyField(id: number, raw: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    const { values, errors } = sanitizeCompanyInputs(raw);
    if (errors.length > 0) return { status: "error", errors };

    const [users, before] = await Promise.all([getUsers(), getCompanyForEdit(id)]);
    if (!before) return { status: "error", message: text.errors.notFound };
    if (values.owner_id !== undefined && !users.some((u) => u.id === values.owner_id)) {
      return { status: "error", errors: [{ field: "owner_id", code: "invalid" }] };
    }
    if (Object.keys(values).length === 0) return { status: "ok" };

    const current = await getCurrentUser(users);
    const userName = (userId: number) => users.find((u) => u.id === userId)?.name ?? "Unknown";
    const timeline: TimelineDraft[] = [];
    if (values.owner_id !== undefined) {
      const entry = ownerChangeEntry("company", before.owner_id, values.owner_id, userName);
      if (entry) timeline.push(entry);
    }

    await applyCompanyUpdate(id, { fields: values, timeline, actorId: current.id });
    if (typeof values.industry === "string" && values.industry !== "") await ensureIndustry(values.industry).catch((e) => logActionError("ensureIndustry", e));
    revalidatePath("/", "layout");
    return { status: "ok" };
  } catch (error) {
    logActionError("updateCompanyField", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
