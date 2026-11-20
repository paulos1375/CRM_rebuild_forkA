import { formatEuro } from "../format";
import type { OpportunityFields, TimelineDraft } from "./types";

/**
 * Timeline entries for tracked changes to owner and deal value (spec/02, Tracked
 * changes). Stage changes are logged by planStageChange and next action changes by
 * nextActionChange.
 */
export function trackedFieldChanges(
  before: OpportunityFields,
  after: OpportunityFields,
  userName: (userId: number) => string,
): TimelineDraft[] {
  const entries: TimelineDraft[] = [];

  if (before.owner_id !== after.owner_id) {
    entries.push({
      record: "opportunity",
      entry_type: "owner_changed",
      detail: `Owner changed from ${userName(before.owner_id)} to ${userName(after.owner_id)}`,
    });
  }

  if (before.deal_value !== after.deal_value) {
    const detail =
      before.deal_value === null
        ? `Deal value set to ${formatEuro(after.deal_value!)}`
        : after.deal_value === null
          ? `Deal value removed (was ${formatEuro(before.deal_value)})`
          : `Deal value changed from ${formatEuro(before.deal_value)} to ${formatEuro(after.deal_value)}`;
    entries.push({ record: "opportunity", entry_type: "deal_value_changed", detail });
  }

  return entries;
}
