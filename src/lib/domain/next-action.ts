import { formatDate } from "../format";
import { text } from "../text";
import { isValidIsoDate } from "./dates";
import { validateFreeText, type FieldError } from "./validation";
import type { NextAction, TimelineDraft } from "./types";

/** Type and due date are required. A note is required when the type is other. */
export function validateNextAction(action: NextAction): FieldError[] {
  const errors: FieldError[] = [];
  if (!isValidIsoDate(action.due_date)) errors.push({ field: "due_date", code: "invalid_date" });
  if (action.type === "other" && (action.note ?? "").trim() === "") {
    errors.push({ field: "note", code: "note_required" });
  }
  if (!validateFreeText(action.note).ok) errors.push({ field: "note", code: "text_too_long" });
  return errors;
}

/** The outcome note of a completed next action is optional, and at most 5,000 characters. */
export function validateOutcomeNote(outcome: string | null): FieldError[] {
  return validateFreeText(outcome).ok ? [] : [{ field: "outcome", code: "text_too_long" }];
}

function typeText(action: NextAction): string {
  const label = text.nextActionType[action.type];
  const note = (action.note ?? "").trim();
  return action.type === "other" && note ? `${label} (${note})` : label;
}

function sameAction(a: NextAction, b: NextAction): boolean {
  return a.type === b.type && a.due_date === b.due_date && (a.note ?? "").trim() === (b.note ?? "").trim();
}

/** The timeline entry for adding, changing or removing the next action, or null when nothing changed. */
export function nextActionChange(before: NextAction | null, after: NextAction | null): TimelineDraft | null {
  if (before === null && after === null) return null;
  if (before !== null && after !== null && sameAction(before, after)) return null;

  const describe = (a: NextAction) => `${typeText(a)}, due ${formatDate(a.due_date)}`;
  if (before === null && after !== null) {
    return { record: "opportunity", entry_type: "next_action_changed", detail: `Next action set: ${describe(after)}` };
  }
  if (before !== null && after === null) {
    return {
      record: "opportunity",
      entry_type: "next_action_removed",
      detail: `Next action removed: ${typeText(before)}, was due ${formatDate(before.due_date)}`,
    };
  }
  return {
    record: "opportunity",
    entry_type: "next_action_changed",
    detail: `Next action changed from ${describe(before!)} to ${describe(after!)}`,
  };
}

/**
 * Completing the next action asks for an optional outcome note. The completed action
 * and its note become a timeline entry. It does not require a new next action.
 */
export function completeNextAction(action: NextAction, outcomeNote: string | null): TimelineDraft {
  const outcome = (outcomeNote ?? "").trim();
  return {
    record: "opportunity",
    entry_type: "next_action_completed",
    detail: outcome ? `${typeText(action)} completed. Outcome: ${outcome}` : `${typeText(action)} completed`,
  };
}
