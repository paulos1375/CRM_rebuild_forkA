import {
  LOST_REASONS,
  PRIORITIES,
  WON_REASONS,
  type ClosingReason,
  type OpportunityFields,
} from "./types";
import type { FieldError } from "./validation";

/** The opportunity fields a person can set, from a form or from the missing-fields dialog. */
export type EditableFields = Pick<
  OpportunityFields,
  | "name"
  | "priority"
  | "owner_id"
  | "deal_value"
  | "expected_close_date"
  | "project_start_date"
  | "project_end_date"
  | "win_percentage"
  | "propositions"
  | "closing_reason"
  | "closing_note"
>;

const CLOSING_REASONS: readonly string[] = [...new Set<string>([...WON_REASONS, ...LOST_REASONS])];

type Result = { ok: true; value: unknown } | { ok: false };
const ok = (value: unknown): Result => ({ ok: true, value });
const bad: Result = { ok: false };

function optionalNumber(raw: unknown): Result {
  if (raw === null || raw === undefined) return ok(null);
  if (typeof raw === "string") {
    if (raw.trim() === "") return ok(null);
    const n = Number(raw);
    return Number.isFinite(n) ? ok(n) : bad;
  }
  return typeof raw === "number" && Number.isFinite(raw) ? ok(raw) : bad;
}

function optionalText(raw: unknown): Result {
  if (raw === null || raw === undefined) return ok(null);
  if (typeof raw !== "string") return bad;
  const trimmed = raw.trim();
  return ok(trimmed === "" ? null : trimmed);
}

const SANITIZERS: Record<keyof EditableFields, (raw: unknown) => Result> = {
  name: (raw) => (typeof raw === "string" ? ok(raw.trim()) : bad),
  priority: (raw) => ((PRIORITIES as readonly unknown[]).includes(raw) ? ok(raw) : bad),
  owner_id: (raw) => (typeof raw === "number" && Number.isInteger(raw) && raw > 0 ? ok(raw) : bad),
  deal_value: optionalNumber,
  win_percentage: optionalNumber,
  expected_close_date: optionalText,
  project_start_date: optionalText,
  project_end_date: optionalText,
  closing_note: optionalText,
  closing_reason: (raw) =>
    raw === null || raw === undefined
      ? ok(null)
      : typeof raw === "string" && CLOSING_REASONS.includes(raw)
        ? ok(raw as ClosingReason)
        : bad,
  propositions: (raw) => {
    if (!Array.isArray(raw)) return bad;
    if (!raw.every((id) => typeof id === "number" && Number.isInteger(id) && id > 0)) return bad;
    return ok([...new Set(raw as number[])]);
  },
};

/**
 * Cleans values that arrive from the browser. Unknown keys are dropped, so a form
 * can never set the stage, the closed date or the company this way. Values of the
 * wrong type are reported, not guessed. Whether a value makes sense, such as a
 * percentage above 100, is checked afterwards by validateOpportunityValues.
 */
export function sanitizeFieldInputs(raw: unknown): { values: Partial<EditableFields>; errors: FieldError[] } {
  const values: Record<string, unknown> = {};
  const errors: FieldError[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { values: {}, errors };

  for (const key of Object.keys(SANITIZERS) as (keyof EditableFields)[]) {
    if (!(key in raw)) continue;
    const result = SANITIZERS[key]((raw as Record<string, unknown>)[key]);
    if (result.ok) values[key] = result.value;
    else errors.push({ field: key, code: "invalid" });
  }
  return { values: values as Partial<EditableFields>, errors };
}
