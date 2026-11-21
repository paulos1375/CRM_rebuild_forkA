import {
  LOST_REASONS,
  WON_REASONS,
  type GateField,
  type OpportunityFields,
  type Stage,
} from "./types";

/** The fields each open stage asks for (spec/02, Stage gates). */
const GATES = {
  new: ["name", "company_id", "owner_id"],
  qualified: ["expected_close_date", "propositions"],
  proposal: ["deal_value", "project_start_date", "project_end_date"],
  negotiation: ["win_percentage"],
} as const satisfies Record<string, readonly GateField[]>;

const OPEN_STAGE_ORDER = ["new", "qualified", "proposal", "negotiation"] as const;

/** True when the field holds a value. A zero counts as filled in. */
export function isFilled(opportunity: OpportunityFields, field: GateField): boolean {
  switch (field) {
    case "name":
      return opportunity.name.trim() !== "";
    case "propositions":
      return opportunity.propositions.length > 0;
    case "closing_reason":
    case "closing_note":
      return false; // handled by closingFieldsMissing
    default:
      return opportunity[field] !== null && opportunity[field] !== undefined;
  }
}

function closingFieldsMissing(opportunity: OpportunityFields, target: "won" | "lost"): GateField[] {
  const allowed: readonly string[] = target === "won" ? WON_REASONS : LOST_REASONS;
  const reason = opportunity.closing_reason;
  if (reason === null || !allowed.includes(reason)) return ["closing_reason"];
  if (reason === "other" && (opportunity.closing_note ?? "").trim() === "") return ["closing_note"];
  return [];
}

function stagesNeeded(target: Stage): readonly (keyof typeof GATES)[] {
  return target === "lost"
    ? ["new"]
    : target === "won"
      ? OPEN_STAGE_ORDER
      : OPEN_STAGE_ORDER.slice(0, OPEN_STAGE_ORDER.indexOf(target) + 1);
}

/** The fields an opportunity in this stage must keep filled in, apart from the closing reason. */
export function gatedFields(target: Stage): GateField[] {
  return [...new Set(stagesNeeded(target).flatMap((stage) => GATES[stage]))];
}

/**
 * The fields still missing before the opportunity can enter `target`. Entering a
 * stage needs the gates of every open stage up to it, and a requirement stays
 * once met. Lost is the exception: it is allowed from any stage, so it only asks
 * for the gate of New and a closing reason.
 *
 * Moves to an earlier stage need nothing. That is decided by the caller, see
 * planStageChange.
 */
export function missingFields(opportunity: OpportunityFields, target: Stage): GateField[] {
  const missing = gatedFields(target).filter((field) => !isFilled(opportunity, field));
  if (target === "won" || target === "lost") missing.push(...closingFieldsMissing(opportunity, target));
  return missing;
}
