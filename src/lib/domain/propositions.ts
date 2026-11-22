// Proposition settings rules (spec/01, Proposition). Pure functions.
import { validateName } from "./validation";

/** A proposition name is required, trimmed, and 1 to 200 characters. Anything that is not text is "required". */
export function sanitizePropositionName(raw: unknown): { ok: true; value: string } | { ok: false; code: "required" | "too_long" } {
  return validateName(typeof raw === "string" ? raw : "");
}
