"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/action-support";
import { removePicture, replacePicture } from "@/lib/data/pictures";
import { checkPicture } from "@/lib/domain/pictures";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { toStoredPicture } from "@/lib/picture-process";
import { text } from "@/lib/text";

// Server actions for the picture of an employee (spec/14). Any user may change any picture.

const refreshed = (): ActionResult => {
  revalidatePath("/", "layout");
  return { status: "ok" };
};

/** Sets or replaces the picture. The file is checked by what it contains, then re-encoded as a small square WebP. */
export async function uploadEmployeePictureAction(employeeId: unknown, formData: unknown): Promise<ActionResult> {
  try {
    if (!isId(employeeId) || !(formData instanceof FormData)) return { status: "error", message: text.errors.invalid };
    const file = formData.get("picture");
    if (!(file instanceof File)) return { status: "error", message: text.employeePage.picture.errors.empty };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const checked = checkPicture(bytes);
    if (!checked.ok) return { status: "error", message: text.employeePage.picture.errors[checked.code] };
    const stored = await toStoredPicture(bytes);
    if (!stored) return { status: "error", message: text.employeePage.picture.errors.unsupported };
    if (!(await replacePicture(employeeId, stored))) return { status: "error", message: text.errors.notFound };
    return refreshed();
  } catch (error) {
    logActionError("uploadEmployeePicture", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Takes the picture away. An employee without one is not an error. */
export async function removeEmployeePictureAction(employeeId: unknown): Promise<ActionResult> {
  try {
    if (!isId(employeeId)) return { status: "error", message: text.errors.invalid };
    if (!(await removePicture(employeeId))) return { status: "error", message: text.errors.notFound };
    return refreshed();
  } catch (error) {
    logActionError("removeEmployeePicture", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
