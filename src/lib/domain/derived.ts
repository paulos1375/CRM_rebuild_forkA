import { OPEN_STAGES, type IsoDate, type NextAction, type Stage } from "./types";

/** Derived values from spec/01-data-dictionary.md. They are calculated, never stored. */

export function isOpen(stage: Stage): boolean {
  return (OPEN_STAGES as readonly Stage[]).includes(stage);
}

/** A next action exists and its due date is before today. ISO dates compare as plain text. */
export function isOverdue(nextAction: Pick<NextAction, "due_date"> | null, today: IsoDate): boolean {
  return nextAction !== null && nextAction.due_date < today;
}

/** Overdue in any stage, or open with no next action. A closed one without an action is normal. */
export function needsAttention(
  opportunity: { stage: Stage },
  nextAction: Pick<NextAction, "due_date"> | null,
  today: IsoDate,
): boolean {
  return isOverdue(nextAction, today) || (isOpen(opportunity.stage) && nextAction === null);
}

/** The newest of the given timeline timestamps, or null when there are none. */
export function lastActivity(createdAts: string[]): string | null {
  let newest: string | null = null;
  for (const value of createdAts) {
    if (newest === null || Date.parse(value) > Date.parse(newest)) newest = value;
  }
  return newest;
}

/** Number of non-archived opportunities of a company that are open. */
export function openOpportunityCount(opportunities: { stage: Stage; archived: boolean }[]): number {
  return opportunities.filter((o) => !o.archived && isOpen(o.stage)).length;
}
