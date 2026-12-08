// Proposition settings rules (spec/01, Proposition). Pure functions.
import { validateName } from "./validation";

/** A proposition name is required, trimmed, and 1 to 200 characters. Anything that is not text is "required". */
export function sanitizePropositionName(raw: unknown): { ok: true; value: string } | { ok: false; code: "required" | "too_long" } {
  return validateName(typeof raw === "string" ? raw : "");
}

const sameName = (a: string, b: string) => a.trim().normalize("NFC").toLowerCase() === b.trim().normalize("NFC").toLowerCase();

/**
 * True when another proposition already has this name, active or not, ignoring case and
 * surrounding spaces (spec/01, Proposition). When a proposition is renamed, pass its own id.
 */
export function isDuplicatePropositionName(name: string, existing: { id: number; name: string }[], ignoreId?: number): boolean {
  return existing.some((p) => p.id !== ignoreId && sameName(p.name, name));
}
