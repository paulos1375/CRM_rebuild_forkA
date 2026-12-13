// Processes: the project start template and the rules every process follows (spec/08).
// Pure functions. They plan what happens and which timeline entries belong to it; the process
// engine stores the finished plan (docs/07-process-engine.md).
import { formatDate } from "../format";
import { isValidIsoDate } from "./dates";
import { planProjectDates, type ProjectState } from "./projects";
import { sanitizeAnswers, splitAnswers, type Answers, type TaskForm } from "./task-forms";
import { OPEN_STAGES, type IsoDate, type Stage, type TimelineEntryType } from "./types";
import { validateFreeText, validateName, type FieldError } from "./validation";

/** The process types (spec/10). A type is fixed in this version: it is defined here and in the spec. */
export const PROCESS_TYPES = ["project_start", "proposal_review", "lost_deal_followup", "rfp_response"] as const;
export type ProcessType = (typeof PROCESS_TYPES)[number];

export const TYPE_LABEL: Record<ProcessType, string> = {
  project_start: "Project start",
  proposal_review: "Proposal review",
  lost_deal_followup: "Lost deal follow-up",
  rfp_response: "RFP response",
};

/** The ordered stages of every type. A stage key belongs to one type only. */
export const STAGES_OF_TYPE = {
  project_start: ["kickoff", "scheduling", "start"],
  proposal_review: ["prepare", "review", "send"],
  lost_deal_followup: ["debrief", "stay_in_touch"],
  rfp_response: ["qualify", "questions", "reply", "present"],
} as const;

export type ProcessStage = (typeof STAGES_OF_TYPE)[ProcessType][number];
export type ProcessStatus = "running" | "completed" | "cancelled";
export type TaskStatus = "open" | "done" | "skipped";

/** Every stage of every type, in the order of the types. The overview filters and sorts by it. */
export const ALL_STAGES: readonly ProcessStage[] = PROCESS_TYPES.flatMap((t) => STAGES_OF_TYPE[t]);

/** The stages of a type, in order. */
export function stagesOf(type: ProcessType): readonly ProcessStage[] {
  return STAGES_OF_TYPE[type];
}

export const STAGE_LABEL: Record<ProcessStage, string> = {
  kickoff: "Kickoff",
  scheduling: "Scheduling",
  start: "Start",
  prepare: "Prepare",
  review: "Review",
  send: "Send",
  debrief: "Debrief",
  stay_in_touch: "Stay in touch",
  qualify: "Qualify",
  questions: "Ask questions",
  reply: "Reply",
  present: "Present",
};

/** The opportunity stage that starts a type by itself, and that cancels it when the opportunity leaves it (spec/10 rule 3). */
export const TRIGGER_STAGE: Partial<Record<ProcessType, Stage>> = { project_start: "won", lost_deal_followup: "lost" };

/** The types a user starts by hand from the opportunity page (spec/10 rule 4). */
export const MANUAL_TYPES: readonly ProcessType[] = ["proposal_review", "rfp_response"];

/** The types that ask for details before they start, in a form of their own (spec/processes/process-rfp-response.md). */
export function startsWithDetails(type: ProcessType): boolean {
  return type === "rfp_response";
}

/**
 * The manual types a user can start on an opportunity now (spec/10 rule 4): the opportunity is open (not Won,
 * not Lost, not archived) and no process of that type is running on it.
 */
export function startableTypes(
  opportunity: { stage: Stage; archived: boolean; rfp?: boolean },
  runningTypes: readonly ProcessType[],
): ProcessType[] {
  if (opportunity.archived || !(OPEN_STAGES as readonly string[]).includes(opportunity.stage)) return [];
  // An RFP response is listed only for an opportunity with the RFP flag (RFP spec rule 5).
  return MANUAL_TYPES.filter((t) => !runningTypes.includes(t) && (t !== "rfp_response" || opportunity.rfp === true));
}

/** Whether a type asks who does the independent review when it is started (spec/10 rules 4 and 6). */
export function needsReviewer(type: ProcessType): boolean {
  return TEMPLATES[type].some((t) => t.independentReview === true);
}

/** The reason of a cancelled RFP response when its opportunity is lost (RFP spec rule 19). */
export const OPPORTUNITY_NO_LONGER_OPEN = "Opportunity no longer open";

/**
 * What a stage change does to the automatic processes: the types that start and the types that are cancelled.
 * A running RFP response is cancelled when the opportunity is lost, and not when it is won (RFP spec rule 19).
 */
export function processesForStageChange(from: Stage, to: Stage): { start: ProcessType[]; cancel: ProcessType[] } {
  const start: ProcessType[] = [];
  const cancel: ProcessType[] = [];
  for (const type of PROCESS_TYPES) {
    const trigger = TRIGGER_STAGE[type];
    if (!trigger || from === to) continue;
    if (to === trigger) start.push(type);
    else if (from === trigger) cancel.push(type);
  }
  if (to === "lost" && from !== "lost") cancel.push("rfp_response");
  return { start, cancel };
}

/** Days overdue after which a mandatory task escalates the process (rule 11). */
export const ESCALATION_DAYS = 3;

export const TEMPLATE_VERSION = 1;

export interface TemplateTask {
  /** Stable key, so a task can be told apart from the ones users add. */
  key: string;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  /** Only added when the company is a new customer (rule 2). */
  newCustomerOnly: boolean;
  /** Calendar days after the start of the process (for project start: after the win). Not set when `dueFrom` is. */
  dueAfterDays?: number;
  /**
   * Counted from a key date of the process instead: `days` after it, or before it when negative. With
   * `earlierOfStart` the task is due on the earlier of that and `dueAfterDays` after the start (RFP spec rule 7).
   */
  dueFrom?: { date: KeyDate; days: number; earlierOfStart?: boolean };
  /** Only added when the process has this: a question round, or a presentation date (RFP spec rules 8 and 9). */
  requires?: "question_round" | "presentation_date";
  /** Days after its due date at which an open task escalates the process. The usual 3 days when not set (RFP spec rule 11). */
  escalateAfterDays?: number;
  /** Who does an independent review: the person named as reviewer (default) or the one who approves the price and terms. */
  reviewBy?: "reviewer" | "approver";
  /** A review by someone other than the process owner (spec/10 rule 6). */
  independentReview?: boolean;
  /** The form this task asks for before it can be completed (spec/12). Without one the task has the optional note. */
  form?: TaskForm;
  /** The widget this task opens: a part of the project page that edits the real data (spec/12 rule 4). */
  widget?: TaskWidget;
}

/** The dates of an RFP response that its tasks are counted from (RFP spec, Key dates and due dates). */
export const KEY_DATES = ["question_deadline", "submission_deadline", "presentation_date"] as const;
export type KeyDate = (typeof KEY_DATES)[number];

/** The widgets of the project start tasks. They edit the dates and the role needs of the project. */
export type TaskWidget = "delivery_dates" | "role_needs" | "employee_picker";

/** The provisional template, version 1 (spec/08). Fixed in this version, with no editor. */
export const PROJECT_START_TEMPLATE: readonly TemplateTask[] = [
  { key: "announce_win", stage: "kickoff", title: "Announce the win internally", mandatory: true, newCustomerOnly: false, dueAfterDays: 1 },
  { key: "communicate_win", stage: "kickoff", title: "Communicate the win to the customer", mandatory: true, newCustomerOnly: false, dueAfterDays: 2 },
  { key: "register_invoicing", stage: "kickoff", title: "Register the customer for invoicing", mandatory: true, newCustomerOnly: true, dueAfterDays: 5, form: { fields: [{ key: "invoice_email", label: "Invoice email", kind: "email", required: true, savedOn: "company" }, { key: "customer_reference", label: "Customer or reference number", kind: "text", required: false, savedOn: "company" }, { key: "payment_term_days", label: "Payment term (days)", kind: "number", required: false, savedOn: "company", min: 0, max: 365 }] } },
  { key: "confirm_dates", stage: "scheduling", title: "Confirm the agreed delivery dates", mandatory: true, newCustomerOnly: false, dueAfterDays: 5, widget: "delivery_dates" },
  { key: "define_roles", stage: "scheduling", title: "Define the roles needed", mandatory: true, newCustomerOnly: false, dueAfterDays: 6, widget: "role_needs" },
  { key: "pick_employees", stage: "scheduling", title: "Pick employees for the roles", mandatory: true, newCustomerOnly: false, dueAfterDays: 7, widget: "employee_picker" },
  { key: "prepare_contract", stage: "start", title: "Prepare the contract and project set-up", mandatory: true, newCustomerOnly: false, dueAfterDays: 10, form: { fields: [{ key: "contract_signed_date", label: "Contract signed date", kind: "date", required: true, savedOn: "task" }, { key: "contract_reference", label: "Contract or order reference", kind: "text", required: false, savedOn: "task" }, { key: "note", label: "Note", kind: "long_text", required: false, savedOn: "task" }] } },
  { key: "kickoff_meeting", stage: "start", title: "Hold the kickoff meeting with the customer", mandatory: true, newCustomerOnly: false, dueAfterDays: 14, form: { fields: [{ key: "meeting_date", label: "Meeting date", kind: "date", required: true, savedOn: "task" }, { key: "attendees", label: "Attendees", kind: "long_text", required: false, savedOn: "task" }, { key: "note", label: "Note", kind: "long_text", required: false, savedOn: "task" }] } },
  { key: "handover", stage: "start", title: "Hand over to the delivery lead", mandatory: true, newCustomerOnly: false, dueAfterDays: 15, form: { fields: [{ key: "delivery_lead", label: "Delivery lead", kind: "user", required: true, savedOn: "project_lead" }, { key: "handover_note", label: "Handover note", kind: "long_text", required: true, savedOn: "task" }] } },
];

/** Proposal review (spec/10). Started by hand. */
export const PROPOSAL_REVIEW_TEMPLATE: readonly TemplateTask[] = [
  { key: "write_proposal", stage: "prepare", title: "Write the proposal", mandatory: true, newCustomerOnly: false, dueAfterDays: 5 },
  { key: "estimate_effort", stage: "prepare", title: "Estimate effort and price", mandatory: true, newCustomerOnly: false, dueAfterDays: 5 },
  { key: "review_proposal", stage: "review", title: "Review the proposal", mandatory: true, newCustomerOnly: false, dueAfterDays: 7, independentReview: true },
  { key: "send_proposal", stage: "send", title: "Send the proposal to the customer", mandatory: true, newCustomerOnly: false, dueAfterDays: 10 },
  { key: "follow_up_proposal", stage: "send", title: "Follow up with the customer", mandatory: true, newCustomerOnly: false, dueAfterDays: 17 },
];

/** Lost deal follow-up (spec/10). Started when the opportunity is lost. */
export const LOST_FOLLOWUP_TEMPLATE: readonly TemplateTask[] = [
  { key: "thank_customer", stage: "debrief", title: "Thank the customer and ask for feedback", mandatory: true, newCustomerOnly: false, dueAfterDays: 3 },
  { key: "internal_debrief", stage: "debrief", title: "Hold an internal debrief", mandatory: true, newCustomerOnly: false, dueAfterDays: 7 },
  { key: "note_feedback", stage: "stay_in_touch", title: "Note the feedback on the opportunity", mandatory: true, newCustomerOnly: false, dueAfterDays: 14 },
  { key: "set_next_action", stage: "stay_in_touch", title: "Set a next action to get back in touch", mandatory: true, newCustomerOnly: false, dueAfterDays: 14 },
];

/** RFP response (spec/processes/process-rfp-response.md). Started by hand on an opportunity with the RFP flag. */
export const RFP_RESPONSE_TEMPLATE: readonly TemplateTask[] = [
  { key: "register_rfp", stage: "qualify", title: "Register the RFP", mandatory: true, newCustomerOnly: false, dueAfterDays: 1 },
  { key: "check_requirements", stage: "qualify", title: "Check the requirements against our offer", mandatory: true, newCustomerOnly: false, dueAfterDays: 3 },
  { key: "decide_bid", stage: "qualify", title: "Decide bid or no-bid", mandatory: true, newCustomerOnly: false, dueAfterDays: 5, dueFrom: { date: "question_deadline", days: -2, earlierOfStart: true } },
  { key: "collect_questions", stage: "questions", title: "Collect the open questions", mandatory: true, newCustomerOnly: false, requires: "question_round", dueFrom: { date: "question_deadline", days: -4 } },
  { key: "send_questions", stage: "questions", title: "Send the questions to the customer", mandatory: true, newCustomerOnly: false, requires: "question_round", dueFrom: { date: "question_deadline", days: -1 } },
  { key: "process_answers", stage: "questions", title: "Process the answers", mandatory: true, newCustomerOnly: false, requires: "question_round", dueFrom: { date: "question_deadline", days: 5 } },
  { key: "plan_response", stage: "reply", title: "Plan the response and who writes what", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -12 } },
  { key: "write_approach", stage: "reply", title: "Write the technical and delivery approach", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -8 } },
  { key: "write_team", stage: "reply", title: "Write the team, CVs and references", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -8 } },
  { key: "write_price", stage: "reply", title: "Write the price and commercial terms", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -7 } },
  { key: "write_legal", stage: "reply", title: "Write the legal, security and compliance answers", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -6 } },
  { key: "write_summary", stage: "reply", title: "Write the management summary", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -5 } },
  { key: "review_response", stage: "reply", title: "Review the response", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, independentReview: true, reviewBy: "reviewer", dueFrom: { date: "submission_deadline", days: -3 } },
  { key: "approve_price", stage: "reply", title: "Approve the price and terms", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, independentReview: true, reviewBy: "approver", dueFrom: { date: "submission_deadline", days: -2 } },
  { key: "submit_response", stage: "reply", title: "Submit the response", mandatory: true, newCustomerOnly: false, escalateAfterDays: 1, dueFrom: { date: "submission_deadline", days: -1 } },
  { key: "follow_up_evaluation", stage: "present", title: "Follow up with the customer on the evaluation", mandatory: true, newCustomerOnly: false, dueFrom: { date: "submission_deadline", days: 10 } },
  { key: "prepare_presentation", stage: "present", title: "Prepare the presentation", mandatory: true, newCustomerOnly: false, requires: "presentation_date", dueFrom: { date: "presentation_date", days: -5 } },
  { key: "hold_presentation", stage: "present", title: "Hold the presentation", mandatory: true, newCustomerOnly: false, requires: "presentation_date", dueFrom: { date: "presentation_date", days: 0 } },
  { key: "note_outcome", stage: "present", title: "Note the outcome and next steps", mandatory: true, newCustomerOnly: false, requires: "presentation_date", dueFrom: { date: "presentation_date", days: 3 } },
];

/** The template of every type. Template keys are unique across types. */
export const TEMPLATES: Record<ProcessType, readonly TemplateTask[]> = {
  project_start: PROJECT_START_TEMPLATE,
  proposal_review: PROPOSAL_REVIEW_TEMPLATE,
  lost_deal_followup: LOST_FOLLOWUP_TEMPLATE,
  rfp_response: RFP_RESPONSE_TEMPLATE,
};

const ALL_TEMPLATE_TASKS: readonly TemplateTask[] = PROCESS_TYPES.flatMap((t) => TEMPLATES[t]);

/** The shortest escalation of any task, which the daily check uses to narrow its query. */
export const SHORTEST_ESCALATION_DAYS = Math.min(ESCALATION_DAYS, ...ALL_TEMPLATE_TASKS.map((t) => t.escalateAfterDays ?? ESCALATION_DAYS));

export interface ProcessState {
  type: ProcessType;
  status: ProcessStatus;
  stage: ProcessStage;
  ownerId: number;
}

export interface ProcessTask {
  id: number;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  status: TaskStatus;
  dueDate: IsoDate;
  assigneeId: number;
  escalatedAt: string | null;
  /** A review by someone other than the process owner (spec/10 rule 6). */
  independentReview: boolean;
  /** Days after the due date at which the task escalates the process. Null means the usual 3 days. */
  escalateAfterDays?: number | null;
}

/** A timeline entry of a process, written on the opportunity timeline. */
export interface ProcessEntry {
  entry_type: TimelineEntryType;
  detail: string;
}

export type PlanError =
  | "process_not_running"
  | "task_not_open"
  | "text_too_long"
  | "reason_required"
  | "unchanged"
  | "invalid_date"
  | "invalid"
  | "stage_passed"
  | "title_required"
  | "title_too_long"
  | "sent_text_required"
  | "form_required"
  | "widget_required"
  | "needs_project"
  | "end_before_start"
  | "reviewer_required"
  | "review_by_owner"
  | "approver_required";

export type Plan<T> =
  | ({ ok: true } & T)
  | { ok: false; code: PlanError }
  | { ok: false; code: "mandatory_open"; open: number }
  | { ok: false; code: "invalid_answers"; errors: FieldError[] };

const fail = (code: PlanError): { ok: false; code: PlanError } => ({ ok: false, code });

/** The timeline detail of a completed stage. The History reads it back, so both use this one text. */
export function stageCompletedDetail(stage: ProcessStage): string {
  return `Stage completed: ${STAGE_LABEL[stage]}`;
}

/** Adds calendar days to a YYYY-MM-DD date (rule 3: calendar days, not working days). */
export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Whole days from `due` to `today`, or 0 when the due date is not in the past. */
export function daysOverdue(due: IsoDate, today: IsoDate): number {
  const utc = (iso: IsoDate) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.max(0, Math.round((utc(today) - utc(due)) / 86_400_000));
}

export function isOverdue(task: Pick<ProcessTask, "status" | "dueDate">, today: IsoDate): boolean {
  return task.status === "open" && task.dueDate < today;
}

/**
 * A company is a new customer when it has no other process that is running or completed
 * (rule 2). A cancelled process does not count.
 */
export function isNewCustomer(otherProcessStatuses: readonly ProcessStatus[] | readonly string[]): boolean {
  return !otherProcessStatuses.some((s) => s === "running" || s === "completed");
}

export interface StartInput {
  type?: ProcessType;
  today: IsoDate;
  ownerId: number;
  newCustomer: boolean;
  /** Who does the independent review of a type that has one (spec/10 rule 6). */
  reviewerId?: number | null;
  /** Who approves the price and terms of an RFP response. Never the owner. */
  approverId?: number | null;
  /** The key dates of an RFP response, already checked (planRfpStart). */
  keyDates?: KeyDates;
}

/** The dates of an RFP response that tasks are counted from. */
export interface KeyDates {
  questionRound: boolean;
  questionDeadline: IsoDate | null;
  submissionDeadline: IsoDate;
  presentationDate: IsoDate | null;
}

export interface TaskDraft {
  templateKey: string;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  dueDate: IsoDate;
  assigneeId: number;
  independentReview: boolean;
  escalateAfterDays: number | null;
}

export interface StartPlan {
  newCustomer: boolean;
  templateVersion: number;
  tasks: TaskDraft[];
  entry: ProcessEntry;
  keyDates: KeyDates | null;
}

/**
 * The due date of a template task, from the start of the process and the key dates. Never before today. `startedOn`
 * is the day the process started, which is today when it starts and an earlier day when its dates change later.
 */
export function dueDateOf(task: TemplateTask, today: IsoDate, keyDates: KeyDates | null, startedOn: IsoDate = today): IsoDate {
  const fromStart = task.dueAfterDays === undefined ? null : addDays(startedOn, task.dueAfterDays);
  const key = task.dueFrom && keyDates ? dateOf(keyDates, task.dueFrom.date) : null;
  const fromKey = task.dueFrom && key ? addDays(key, task.dueFrom.days) : null;
  let due: IsoDate;
  if (fromKey && fromStart && task.dueFrom?.earlierOfStart) due = fromStart < fromKey ? fromStart : fromKey;
  else due = fromKey ?? fromStart ?? today;
  return due < today ? today : due;
}

/** The value of a key date, or null when it is not set. */
export function dateOf(keyDates: KeyDates, date: KeyDate): IsoDate | null {
  return date === "question_deadline" ? keyDates.questionDeadline : date === "submission_deadline" ? keyDates.submissionDeadline : keyDates.presentationDate;
}

/** Whether a template task applies to a process with these key dates (RFP spec rules 8 and 9). */
export function taskApplies(task: TemplateTask, keyDates: KeyDates | null): boolean {
  if (task.requires === "question_round") return keyDates?.questionRound === true;
  if (task.requires === "presentation_date") return keyDates?.presentationDate != null;
  return true;
}

/** What starting a process of a type creates (rules 1 to 4, spec/10 rules 1 and 6). */
export function planStart(input: StartInput): Plan<StartPlan> {
  const type = input.type ?? "project_start";
  const keyDates = input.keyDates ?? null;
  const template = TEMPLATES[type].filter((t) => (input.newCustomer || !t.newCustomerOnly) && taskApplies(t, keyDates));
  if (needsReviewer(type)) {
    if (input.reviewerId === null || input.reviewerId === undefined) return fail("reviewer_required");
    if (input.reviewerId === input.ownerId) return fail("review_by_owner");
  }
  if (template.some((t) => t.reviewBy === "approver")) {
    if (input.approverId === null || input.approverId === undefined) return fail("approver_required");
    if (input.approverId === input.ownerId) return fail("review_by_owner");
  }
  const tasks = template.map((t) => draftOf(t, input, keyDates));
  const detail = input.newCustomer
    ? `${TYPE_LABEL[type]} started: ${tasks.length} tasks, including the new customer tasks`
    : `${TYPE_LABEL[type]} started: ${tasks.length} tasks`;
  return { ok: true, newCustomer: input.newCustomer, templateVersion: TEMPLATE_VERSION, tasks, entry: { entry_type: "process_started", detail }, keyDates };
}

/** One task of a template, with its due date and its assignee. */
export function draftOf(
  t: TemplateTask,
  who: { today: IsoDate; ownerId: number; reviewerId?: number | null; approverId?: number | null; startedOn?: IsoDate },
  keyDates: KeyDates | null,
): TaskDraft {
  const reviewer = t.reviewBy === "approver" ? who.approverId : who.reviewerId;
  return {
    templateKey: t.key,
    stage: t.stage,
    title: t.title,
    mandatory: t.mandatory,
    dueDate: dueDateOf(t, who.today, keyDates, who.startedOn),
    assigneeId: t.independentReview ? (reviewer as number) : who.ownerId,
    independentReview: t.independentReview === true,
    escalateAfterDays: t.escalateAfterDays ?? null,
  };
}

function closable(process: ProcessState, task: ProcessTask): PlanError | null {
  if (process.status !== "running") return "process_not_running";
  if (task.status !== "open") return "task_not_open";
  return null;
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

/** Marking a task done, with an optional note (rule 8). Tasks of later stages may be done early. */
export function planCompleteTask(
  process: ProcessState,
  task: ProcessTask,
  note: string | null | undefined,
  templateKey: string | null = null,
): Plan<{ note: string | null; entries: ProcessEntry[] }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (!validateFreeText(note).ok) return fail("text_too_long");
  // The dates are confirmed in their widget, which saves them with the completion.
  if (widgetOfTemplateTask(templateKey) === "delivery_dates") return fail("widget_required");
  // A task with a form is completed through its form, so it is never done without its data (spec/12 rule 2).
  if (formOfTemplateTask(templateKey) !== null) return fail("form_required");
  // The win message tasks are done with the text of the email that was actually sent (spec/12 assumption 3).
  if (templateKey !== null && SENT_TEXT_TASKS.includes(templateKey) && cleanText(note) === null) return fail("sent_text_required");
  return { ok: true, note: cleanText(note), entries: [{ entry_type: "task_done", detail: `Task done: "${task.title}"` }] };
}

/** Skipping a task. A mandatory one needs a reason, which is logged (rule 9). */
export function planSkipTask(process: ProcessState, task: ProcessTask, reason: string | null | undefined): Plan<{ reason: string | null; entries: ProcessEntry[] }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (!validateFreeText(reason).ok) return fail("text_too_long");
  const clean = cleanText(reason);
  if (task.mandatory && clean === null) return fail("reason_required");
  const entries: ProcessEntry[] = task.mandatory
    ? [{ entry_type: "task_skipped", detail: `Mandatory task skipped: "${task.title}". Reason: ${clean}` }]
    : [];
  return { ok: true, reason: clean, entries };
}

/** The tasks that are completed with the pasted text of the email that was sent. */
export const SENT_TEXT_TASKS: readonly string[] = ["announce_win", "communicate_win"];

/** The form of a template task, or null when it has none (a task users add, or a task without a form). */
export function formOfTemplateTask(templateKey: string | null): TaskForm | null {
  return ALL_TEMPLATE_TASKS.find((t) => t.key === templateKey)?.form ?? null;
}

/** The widget of a template task, or null when it has none. */
export function widgetOfTemplateTask(templateKey: string | null): TaskWidget | null {
  return ALL_TEMPLATE_TASKS.find((t) => t.key === templateKey)?.widget ?? null;
}

/**
 * Confirming the delivery dates (spec/12 rule 4, spec/11 rule 6): the dates of the project are set to
 * what was confirmed and the task is completed. When they differ from the project's, the change is logged
 * on the project too; the process always logs "Delivery dates set".
 */
export function planCompleteDatesTask(
  process: ProcessState,
  task: ProcessTask,
  project: ProjectState | null,
  start: unknown,
  end: unknown,
): Plan<{ dates: { start: IsoDate; end: IsoDate } | null; entries: ProcessEntry[]; projectEntries: ProcessEntry[] }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (!project) return fail("needs_project");
  if (typeof start !== "string" || typeof end !== "string" || !isValidIsoDate(start) || !isValidIsoDate(end)) return fail("invalid_date");
  if (end < start) return fail("end_before_start");
  const change = planProjectDates(project, start, end);
  if (!change.ok && change.code !== "unchanged") return fail("invalid");
  return {
    ok: true,
    dates: change.ok ? { start, end } : null,
    entries: [
      { entry_type: "task_done", detail: `Task done: "${task.title}"` },
      { entry_type: "delivery_dates_set", detail: `Delivery dates set: ${formatDate(start)} to ${formatDate(end)}` },
    ],
    projectEntries: change.ok ? [change.entry] : [],
  };
}

export interface GuidedContext {
  /** The ids of the users a "user" field may name. */
  userIds: number[];
  /** The current lead of the project, or null when the opportunity has no project. */
  currentLeadId: number | null;
  userName: (id: number) => string;
}

/**
 * Completing a task that has a form (spec/12 rules 2, 4 and 5): checks the answers, sorts them by where
 * they are saved, and plans the entries. The answers saved on the task are null when there are none.
 */
export function planCompleteGuidedTask(
  process: ProcessState,
  task: ProcessTask,
  form: TaskForm,
  raw: unknown,
  ctx: GuidedContext,
): Plan<{ answers: Answers | null; company: Answers; projectLead: number | null; entries: ProcessEntry[]; projectEntries: ProcessEntry[] }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  const { values, errors } = sanitizeAnswers(form, raw, ctx.userIds);
  if (errors.length > 0) return { ok: false, code: "invalid_answers", errors };
  const split = splitAnswers(form, values);
  const projectEntries: ProcessEntry[] =
    split.projectLead !== null && split.projectLead !== ctx.currentLeadId
      ? [{ entry_type: "project_lead_changed", detail: `Project lead changed to ${ctx.userName(split.projectLead)}` }]
      : [];
  return {
    ok: true,
    answers: Object.keys(split.task).length > 0 ? split.task : null,
    company: split.company,
    projectLead: split.projectLead,
    entries: [{ entry_type: "task_done", detail: `Task done: "${task.title}"` }],
    projectEntries,
  };
}

export interface NewTaskInput {
  stage: string;
  title: string;
  description: string | null | undefined;
  dueDate: string;
  assigneeId: number | null;
}

export interface NewTask {
  stage: ProcessStage;
  title: string;
  description: string | null;
  dueDate: IsoDate;
  assigneeId: number;
}

/** Adding a task to the current or a later stage. Added tasks are never mandatory (rule 7). */
export function planAddTask(process: ProcessState, input: NewTaskInput): Plan<{ task: NewTask; entry: ProcessEntry }> {
  if (process.status !== "running") return fail("process_not_running");
  const stages = stagesOf(process.type);
  const stage = stages.find((s) => s === input.stage);
  if (!stage) return fail("invalid");
  if (stages.indexOf(stage) < stages.indexOf(process.stage)) return fail("stage_passed");
  const title = validateName(input.title);
  if (!title.ok) return fail(title.code === "required" ? "title_required" : "title_too_long");
  if (!validateFreeText(input.description).ok) return fail("text_too_long");
  if (!isValidIsoDate(input.dueDate)) return fail("invalid_date");
  const task: NewTask = {
    stage,
    title: title.value,
    description: cleanText(input.description),
    dueDate: input.dueDate,
    assigneeId: input.assigneeId ?? process.ownerId,
  };
  return { ok: true, task, entry: { entry_type: "task_added", detail: `Task added to ${STAGE_LABEL[stage]}: "${task.title}", due ${formatDate(task.dueDate)}` } };
}

/** Completing the current stage. No mandatory task of that stage may be open (rules 5 and 6). */
export function planCompleteStage(process: ProcessState, tasks: readonly ProcessTask[]): Plan<{ from: ProcessStage; next: ProcessStage | null; entries: ProcessEntry[] }> {
  if (process.status !== "running") return fail("process_not_running");
  const open = tasks.filter((t) => t.stage === process.stage && t.mandatory && t.status === "open").length;
  if (open > 0) return { ok: false, code: "mandatory_open", open };
  const from = process.stage;
  const stages = stagesOf(process.type);
  const next = stages[stages.indexOf(from) + 1] ?? null;
  const entries: ProcessEntry[] = [{ entry_type: "process_stage_completed", detail: stageCompletedDetail(from) }];
  if (next === null) entries.push({ entry_type: "process_completed", detail: `${TYPE_LABEL[process.type]} completed` });
  return { ok: true, from, next, entries };
}

/** Cancelling a running process with a reason (rule 13). */
export function planCancel(process: ProcessState, reason: string | null | undefined): Plan<{ reason: string; entry: ProcessEntry }> {
  if (process.status !== "running") return fail("process_not_running");
  if (!validateFreeText(reason).ok) return fail("text_too_long");
  const clean = cleanText(reason);
  if (clean === null) return fail("reason_required");
  return { ok: true, reason: clean, entry: { entry_type: "process_cancelled", detail: cancelledDetail(process.type, clean) } };
}

/** The timeline detail of a cancelled process. */
export function cancelledDetail(type: ProcessType, reason: string): string {
  return `${TYPE_LABEL[type]} cancelled. Reason: ${reason}`;
}

/** The reason used when the opportunity leaves the stage that started the process (rule 12, spec/10 rule 3). */
export function leftStageReason(stage: Stage): string {
  return `Opportunity no longer ${stage}`;
}

export const LEFT_WON_REASON = leftStageReason("won");

export function planReassign(process: ProcessState, task: ProcessTask, assigneeId: number, userNames: Record<number, string>): Plan<{ entry: ProcessEntry }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (task.assigneeId === assigneeId) return fail("unchanged");
  if (task.independentReview && assigneeId === process.ownerId) return fail("review_by_owner");
  const name = (id: number) => userNames[id] ?? "Unknown";
  return { ok: true, entry: { entry_type: "task_reassigned", detail: `Task "${task.title}" reassigned from ${name(task.assigneeId)} to ${name(assigneeId)}` } };
}

export function planDueDateChange(process: ProcessState, task: ProcessTask, dueDate: string): Plan<{ entry: ProcessEntry }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (!isValidIsoDate(dueDate)) return fail("invalid_date");
  if (task.dueDate === dueDate) return fail("unchanged");
  return {
    ok: true,
    entry: { entry_type: "task_due_date_changed", detail: `Due date of "${task.title}" changed from ${formatDate(task.dueDate)} to ${formatDate(dueDate)}` },
  };
}

/** Changing the owner of a running process. Open tasks keep their assignees (rule 4). */
export function planOwnerChange(
  process: ProcessState,
  ownerId: number,
  userNames: Record<number, string>,
  tasks: readonly ProcessTask[] = [],
): Plan<{ entry: ProcessEntry }> {
  if (process.status !== "running") return fail("process_not_running");
  if (process.ownerId === ownerId) return fail("unchanged");
  // The owner cannot be the one who does an open independent review (spec/10 rule 6).
  if (tasks.some((t) => t.independentReview && t.status === "open" && t.assigneeId === ownerId)) return fail("review_by_owner");
  const name = (id: number) => userNames[id] ?? "Unknown";
  return { ok: true, entry: { entry_type: "process_owner_changed", detail: `Process owner changed from ${name(process.ownerId)} to ${name(ownerId)}` } };
}

export interface Escalation {
  taskId: number;
  entry: ProcessEntry;
}

/**
 * The mandatory open tasks of a running process that are more than 3 days overdue and
 * have not escalated yet. One entry per task (rule 11).
 */
export function planEscalation(tasks: readonly ProcessTask[], today: IsoDate): Escalation[] {
  return tasks
    .filter(
      (t) =>
        t.mandatory &&
        t.status === "open" &&
        t.escalatedAt === null &&
        daysOverdue(t.dueDate, today) > (t.escalateAfterDays ?? ESCALATION_DAYS),
    )
    .map((t) => ({
      taskId: t.id,
      entry: {
        entry_type: "process_escalated" as const,
        detail: `Process escalated: "${t.title}" is ${daysOverdue(t.dueDate, today)} days overdue`,
      },
    }));
}
