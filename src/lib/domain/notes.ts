// Note text rules (spec/01 Note, spec/04 Validation). Pure functions.
import { validateFreeText } from "./validation";

/** A note needs text, and is at most 5,000 characters. The stored text is trimmed. */
export function cleanNoteText(raw: unknown): { ok: true; value: string } | { ok: false; code: "required" | "text_too_long" } {
  if (typeof raw !== "string" || raw.trim() === "") return { ok: false, code: "required" };
  const checked = validateFreeText(raw);
  return checked.ok ? { ok: true, value: raw.trim() } : checked;
}
