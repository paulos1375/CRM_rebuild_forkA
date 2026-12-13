// Types and allowed values from spec/01-data-dictionary.md. Keys are used exactly.

export const STAGES = ["new", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export const OPEN_STAGES = ["new", "qualified", "proposal", "negotiation"] as const;
export const CLOSED_STAGES = ["won", "lost"] as const;

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const COMPANY_SIZES = ["1_10", "11_50", "51_200", "201_1000", "1000_plus"] as const;
export const RELATIONSHIPS = ["prospect", "customer"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export const WON_REASONS = [
  "price",
  "relationship",
  "expertise_or_references",
  "speed",
  "solution_fit",
  "other",
] as const;
export const LOST_REASONS = [
  "price",
  "competitor",
  "no_budget",
  "stalled_or_no_decision",
  "timing",
  "not_a_fit",
  "other",
] as const;
export type ClosingReason = (typeof WON_REASONS)[number] | (typeof LOST_REASONS)[number];

export const CONTACT_ROLES = [
  "decision_maker",
  "influencer",
  "champion",
  "budget_holder",
  "user",
  "other",
] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export const NEXT_ACTION_TYPES = [
  "call_decision_maker",
  "schedule_meeting",
  "send_proposal",
  "follow_up",
  "prepare_for_meeting",
  "other",
] as const;
export type NextActionType = (typeof NEXT_ACTION_TYPES)[number];

export const TIMELINE_ENTRY_TYPES = [
  "note",
  "next_action_completed",
  "next_action_removed",
  "created",
  "stage_changed",
  "owner_changed",
  "deal_value_changed",
  "next_action_changed",
  "reopened",
  "relationship_promoted",
  "company_changed",
  "archived",
  "restored",
  // Processes and staffing (spec/08).
  "delivery_dates_set",
  "staffing_changed",
  "process_started",
  "process_stage_completed",
  "process_completed",
  "process_cancelled",
  "process_escalated",
  "task_added",
  "task_done",
  "task_skipped",
  "task_reassigned",
  "task_due_date_changed",
  "process_owner_changed",
  // Projects (spec/11).
  "project_created",
  "project_completed",
  "project_suspended",
  "project_resumed",
  "project_cancelled",
  "project_dates_changed",
  "project_lead_changed",
  "akta_profile",
  "rfp_changed",
  "rfp_dates_changed",
] as const;
export type TimelineEntryType = (typeof TIMELINE_ENTRY_TYPES)[number];

/** Calendar dates are ISO strings, YYYY-MM-DD, with no time of day. */
export type IsoDate = string;

export interface OpportunityFields {
  name: string;
  company_id: number;
  owner_id: number;
  stage: Stage;
  priority: Priority;
  deal_value: number | null;
  expected_close_date: IsoDate | null;
  project_start_date: IsoDate | null;
  project_end_date: IsoDate | null;
  win_percentage: number | null;
  /** Proposition ids. */
  propositions: number[];
  closing_reason: ClosingReason | null;
  closing_note: string | null;
  closed_date: IsoDate | null;
  /** A formal RFP, see spec/processes/process-rfp-response.md. */
  rfp: boolean;
}

export interface NextAction {
  type: NextActionType;
  due_date: IsoDate;
  note: string | null;
}

/** A field that a stage gate can ask for. */
export type GateField =
  | "name"
  | "company_id"
  | "owner_id"
  | "expected_close_date"
  | "propositions"
  | "deal_value"
  | "project_start_date"
  | "project_end_date"
  | "win_percentage"
  | "closing_reason"
  | "closing_note";

/** A timeline entry the caller still has to store. The caller adds the actor and the time. */
export interface TimelineDraft {
  record: "opportunity" | "company" | "contact";
  entry_type: TimelineEntryType;
  detail: string;
}
