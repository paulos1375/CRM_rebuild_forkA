import type { ActionResult } from "@/app/action-support";
import { text } from "@/lib/text";

type Messages = Record<string, string>;

/** Turns an action result into one message per field plus an optional general message. */
export function describeResult(result: ActionResult): { byField: Messages; general: string | null } {
  if (result.status === "ok" || result.status === "needs_input" || result.status === "needs_confirmation") return { byField: {}, general: null };
  const byField: Messages = {};
  for (const error of result.errors ?? []) {
    byField[error.field] ??= text.errors[error.code];
  }
  return { byField, general: result.message ?? (Object.keys(byField).length === 0 ? text.errors.saveFailed : null) };
}
