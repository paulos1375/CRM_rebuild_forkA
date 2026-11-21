import { text } from "../text";
import { isOpen } from "./derived";
import { missingFields } from "./stage-gates";
import {
  STAGES,
  type GateField,
  type IsoDate,
  type OpportunityFields,
  type Relationship,
  type Stage,
  type TimelineDraft,
} from "./types";
import { trackedFieldChanges } from "./tracked-changes";
import { validateOpportunityValues, type FieldError } from "./validation";

/** Values the missing-fields dialog can supply along with a stage change. */
export type StageChangeInputs = Partial<Omit<OpportunityFields, "stage" | "closed_date">>;

export type StageChangePlan =
  | { status: "unchanged" }
  | { status: "needs_input"; missing: GateField[] }
  | { status: "invalid"; errors: FieldError[] }
  | {
      status: "ok";
      /** Only the fields that change, including the stage. */
      changes: Partial<OpportunityFields>;
      /** The opportunity as it will be stored. */
      next: OpportunityFields;
      /** The company becomes a Customer: set it, then store the company entry below. */
      promoteCompany: boolean;
      timeline: TimelineDraft[];
    };

function reasonText(reason: OpportunityFields["closing_reason"], note: string | null): string {
  if (reason === null) return "";
  const label = text.closingReason[reason];
  const trimmed = (note ?? "").trim();
  return trimmed ? `${label} (${trimmed})` : label;
}

function diff(before: OpportunityFields, after: OpportunityFields): Partial<OpportunityFields> {
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof OpportunityFields)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes[key] = after[key];
  }
  return changes as Partial<OpportunityFields>;
}

/**
 * Works out what a stage change does, without touching any data (spec/02).
 *
 * - A move to an earlier stage is always allowed and removes no data.
 * - Moving forward needs the gates of every stage up to the target.
 * - Closing needs a closing reason. Reopening clears the closing reason, the note
 *   and the closed date, and closing again needs a new reason.
 * - Entering Won turns a Prospect company into a Customer.
 *
 * `inputs` carries what the missing-fields dialog collected.
 */
export function planStageChange(
  opportunity: OpportunityFields,
  target: Stage,
  today: IsoDate,
  inputs: StageChangeInputs,
  context: { company_relationship: Relationship },
): StageChangePlan {
  const from = opportunity.stage;
  if (from === target) return { status: "unchanged" };

  const fromClosed = !isOpen(from);
  const targetClosed = !isOpen(target);
  // Only a move between open stages to an earlier one skips the gates. Reopening
  // a closed opportunity applies them: a Lost one may never have reached the stage
  // it is reopened into (spec/02: an opportunity can only enter a stage once its gate fields are filled in).
  const movingBack = !targetClosed && !fromClosed && STAGES.indexOf(target) < STAGES.indexOf(from);

  // Leaving a closed stage clears its outcome, so closing again needs a new reason.
  const base: OpportunityFields = fromClosed
    ? { ...opportunity, closing_reason: null, closing_note: null, closed_date: null }
    : opportunity;
  const merged: OpportunityFields = { ...base, ...inputs };

  if (!movingBack) {
    const missing = missingFields(merged, target);
    if (missing.length > 0) return { status: "needs_input", missing };

    const next = { ...merged, stage: target, closed_date: targetClosed ? today : null };
    const { errors } = validateOpportunityValues(next, today);
    if (errors.length > 0) return { status: "invalid", errors };
  }

  const next: OpportunityFields = { ...merged, stage: target, closed_date: targetClosed ? today : null };
  const fromLabel = text.stage[from];
  const toLabel = text.stage[target];

  const timeline: TimelineDraft[] = [];
  const closingText = targetClosed ? `. Closing reason: ${reasonText(next.closing_reason, next.closing_note)}` : "";
  timeline.push({
    record: "opportunity",
    entry_type: "stage_changed",
    detail: `Stage changed from ${fromLabel} to ${toLabel}${closingText}`,
  });

  if (fromClosed && !targetClosed) {
    const earlier = reasonText(opportunity.closing_reason, opportunity.closing_note);
    timeline.push({
      record: "opportunity",
      entry_type: "reopened",
      detail: `Reopened. The earlier outcome was ${fromLabel}${earlier ? `, reason: ${earlier}` : ""}`,
    });
  }

  // A deal value filled in through the dialog is a tracked change like any other.
  timeline.push(...trackedFieldChanges(opportunity, next, () => "Unknown").filter((e) => e.entry_type === "deal_value_changed"));

  const promoteCompany = target === "won" && context.company_relationship === "prospect";
  if (promoteCompany) {
    timeline.push({
      record: "company",
      entry_type: "relationship_promoted",
      detail: `Became a Customer after the opportunity "${next.name}" was won`,
    });
  }

  return { status: "ok", changes: diff(opportunity, next), next, promoteCompany, timeline };
}
