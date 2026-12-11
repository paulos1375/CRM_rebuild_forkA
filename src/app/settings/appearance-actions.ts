"use server";

import { validateAppearance } from "@/lib/appearance";
import { saveAppearanceSetting } from "@/lib/data/app-settings";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/** Saves the look for everybody who uses the application (spec/05, Appearance). Only a complete look with known values is stored. */
export async function saveAppearanceAction(raw: unknown): Promise<{ status: "ok"; rev: string } | { status: "error"; message: string }> {
  const appearance = validateAppearance(raw);
  if (!appearance) return { status: "error", message: text.errors.invalid };
  try {
    return { status: "ok", rev: await saveAppearanceSetting(appearance) };
  } catch (error) {
    logActionError("saveAppearance", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
