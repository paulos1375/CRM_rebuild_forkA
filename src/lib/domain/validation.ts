import { isValidIsoDate } from "./dates";
import { isOpen } from "./derived";
import { LOST_REASONS, WON_REASONS, type OpportunityFields } from "./types";

export type ValidationCode =
  | "required"
  | "too_long"
  | "out_of_range"
  | "not_whole_number"
  | "invalid_date"
  | "end_before_start"
  | "invalid_reason"
  | "note_required"
  | "text_too_long"
  | "duplicate_name"
  | "duplicate_item"
  | "inactive_item"
  | "too_soon"
  | "in_the_past"
  | "after_submission"
  | "before_submission"
  | "same_as_owner"
  | "invalid";

export interface FieldError {
  field: string;
  code: ValidationCode;
}

export interface FieldWarning {
  field: string;
  code: "close_date_in_past";
}

export const NAME_MAX_LENGTH = 200;

/** A note, a closing note, the note of a next action and an outcome note (spec/04, Validation). */
export const FREE_TEXT_MAX_LENGTH = 5000;

/**
 * Free text is refused when it is too long, never cut off. It is measured as it is stored, trimmed,
 * in characters (code points), the way the database counts them.
 */
export function validateFreeText(value: string | null | undefined): { ok: true } | { ok: false; code: "text_too_long" } {
  return Array.from((value ?? "").trim()).length > FREE_TEXT_MAX_LENGTH ? { ok: false, code: "text_too_long" } : { ok: true };
}

/** Required names are trimmed and 1 to 200 characters (spec/04, Validation). */
export function validateName(
  value: string,
): { ok: true; value: string } | { ok: false; code: "required" | "too_long" } {
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: false, code: "required" };
  if (trimmed.length > NAME_MAX_LENGTH) return { ok: false, code: "too_long" };
  return { ok: true, value: trimmed };
}

/** Must look like an email address. Phone has no format check. */
export function isValidEmail(value: string): boolean {
  // Dots only separate the parts of the domain, so the pattern has one way to match and cannot backtrack.
  return /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(value);
}

/**
 * Checks the values that are filled in. Whether a field is required is the job of
 * the stage gates, so an empty field is never an error here.
 */
export function validateOpportunityValues(
  opportunity: OpportunityFields,
  today: string,
): { errors: FieldError[]; warnings: FieldWarning[] } {
  const errors: FieldError[] = [];
  const warnings: FieldWarning[] = [];

  if (opportunity.name.trim().length > NAME_MAX_LENGTH) {
    errors.push({ field: "name", code: "too_long" });
  }

  const { deal_value, win_percentage } = opportunity;
  if (deal_value !== null && (!Number.isFinite(deal_value) || deal_value < 0)) {
    errors.push({ field: "deal_value", code: "out_of_range" });
  }
  if (win_percentage !== null) {
    if (!Number.isInteger(win_percentage)) errors.push({ field: "win_percentage", code: "not_whole_number" });
    else if (win_percentage < 0 || win_percentage > 100) errors.push({ field: "win_percentage", code: "out_of_range" });
  }

  const dateFields = ["expected_close_date", "project_start_date", "project_end_date", "closed_date"] as const;
  for (const field of dateFields) {
    const value = opportunity[field];
    if (value !== null && !isValidIsoDate(value)) errors.push({ field, code: "invalid_date" });
  }

  const { project_start_date: start, project_end_date: end } = opportunity;
  if (start && end && isValidIsoDate(start) && isValidIsoDate(end) && end < start) {
    errors.push({ field: "project_end_date", code: "end_before_start" });
  }

  const { expected_close_date: expected } = opportunity;
  if (expected && isValidIsoDate(expected) && expected < today && isOpen(opportunity.stage)) {
    warnings.push({ field: "expected_close_date", code: "close_date_in_past" });
  }

  const { closing_reason: reason, closing_note: note, stage } = opportunity;
  if (reason !== null) {
    if (stage === "won" && !(WON_REASONS as readonly string[]).includes(reason)) {
      errors.push({ field: "closing_reason", code: "invalid_reason" });
    }
    if (stage === "lost" && !(LOST_REASONS as readonly string[]).includes(reason)) {
      errors.push({ field: "closing_reason", code: "invalid_reason" });
    }
    if (reason === "other" && (note ?? "").trim() === "") {
      errors.push({ field: "closing_note", code: "note_required" });
    }
  }
  if (!validateFreeText(note).ok) errors.push({ field: "closing_note", code: "text_too_long" });

  return { errors, warnings };
}
