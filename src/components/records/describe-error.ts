import type { CreateResult } from "@/lib/create-result";
import { text } from "@/lib/text";

/** Turns a failed create result into one message per field plus an optional general message. */
export function describeCreateError(result: Extract<CreateResult, { status: "error" }>): {
  byField: Record<string, string>;
  general: string | null;
} {
  const byField: Record<string, string> = {};
  for (const error of result.errors ?? []) byField[error.field] ??= text.errors[error.code];
  const general = result.message ?? (Object.keys(byField).length === 0 ? text.errors.saveFailed : null);
  return { byField, general };
}

/** After a failed submit, moves focus to the first field that has an error (after React has shown it). */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  setTimeout(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 50);
}
