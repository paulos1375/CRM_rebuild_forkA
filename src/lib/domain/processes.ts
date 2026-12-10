// Processes: the project start template and the rules every process follows (spec/08).
// Pure functions. They plan what happens and which timeline entries belong to it; the process
// engine stores the finished plan (docs/07-process-engine.md).
import { formatDate } from "../format";
import { isValidIsoDate } from "./dates";
import { planProjectDates, type ProjectState } from "./projects";
import { sanitizeAnswers, splitAnswers, type Answers, type TaskForm } from "./task-forms";
import type { IsoDate, TimelineEntryType } from "./types";
import { validateFreeText, validateName, type FieldError } from "./validation";

export const PROCESS_STAGES = ["kickoff", "scheduling", "start"] as const;
export type ProcessStage = (typeof PROCESS_STAGES)[number];
export type ProcessStatus = "running" | "completed" | "cancelled";
export type TaskStatus = "open" | "done" | "skipped";

export const STAGE_LABEL: Record<ProcessStage, string> = { kickoff: "Kickoff", scheduling: "Scheduling", start: "Start" };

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
  /** Calendar days after the win. */
  dueAfterDays: number;
  /** The form this task asks for before it can be completed (spec/12). Without one the task has the optional note. */
  form?: TaskForm;
  /** The widget this task opens: a part of the project page that edits the real data (spec/12 rule 4). */
  widget?: TaskWidget;
}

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

export interface ProcessState {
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
  | "end_before_start";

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
  today: IsoDate;
  ownerId: number;
  newCustomer: boolean;
}

export interface TaskDraft {
  templateKey: string;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  dueDate: IsoDate;
  assigneeId: number;
}

export interface StartPlan {
  newCustomer: boolean;
  templateVersion: number;
  tasks: TaskDraft[];
  entry: ProcessEntry;
}

/** What starting a project start process creates (rules 1 to 4). */
export function planStart(input: StartInput): StartPlan {
  const tasks = PROJECT_START_TEMPLATE.filter((t) => input.newCustomer || !t.newCustomerOnly).map((t) => ({
    templateKey: t.key,
    stage: t.stage,
    title: t.title,
    mandatory: t.mandatory,
    dueDate: addDays(input.today, t.dueAfterDays),
    assigneeId: input.ownerId,
  }));
  const detail = input.newCustomer
    ? `Project start started: ${tasks.length} tasks, including the new customer tasks`
    : `Project start started: ${tasks.length} tasks`;
  return { newCustomer: input.newCustomer, templateVersion: TEMPLATE_VERSION, tasks, entry: { entry_type: "process_started", detail } };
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
  return PROJECT_START_TEMPLATE.find((t) => t.key === templateKey)?.form ?? null;
}

/** The widget of a template task, or null when it has none. */
export function widgetOfTemplateTask(templateKey: string | null): TaskWidget | null {
  return PROJECT_START_TEMPLATE.find((t) => t.key === templateKey)?.widget ?? null;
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
  const stage = PROCESS_STAGES.find((s) => s === input.stage);
  if (!stage) return fail("invalid");
  if (PROCESS_STAGES.indexOf(stage) < PROCESS_STAGES.indexOf(process.stage)) return fail("stage_passed");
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
  const next = PROCESS_STAGES[PROCESS_STAGES.indexOf(from) + 1] ?? null;
  const entries: ProcessEntry[] = [{ entry_type: "process_stage_completed", detail: stageCompletedDetail(from) }];
  if (next === null) entries.push({ entry_type: "process_completed", detail: "Project start completed" });
  return { ok: true, from, next, entries };
}

/** Cancelling a running process with a reason (rule 13). */
export function planCancel(process: ProcessState, reason: string | null | undefined): Plan<{ reason: string; entry: ProcessEntry }> {
  if (process.status !== "running") return fail("process_not_running");
  if (!validateFreeText(reason).ok) return fail("text_too_long");
  const clean = cleanText(reason);
  if (clean === null) return fail("reason_required");
  return { ok: true, reason: clean, entry: { entry_type: "process_cancelled", detail: `Project start cancelled. Reason: ${clean}` } };
}

/** The reason used when the opportunity leaves Won (rule 12). */
export const LEFT_WON_REASON = "Opportunity no longer won";

export function planReassign(process: ProcessState, task: ProcessTask, assigneeId: number, userNames: Record<number, string>): Plan<{ entry: ProcessEntry }> {
  const blocked = closable(process, task);
  if (blocked) return fail(blocked);
  if (task.assigneeId === assigneeId) return fail("unchanged");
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
export function planOwnerChange(process: ProcessState, ownerId: number, userNames: Record<number, string>): Plan<{ entry: ProcessEntry }> {
  if (process.status !== "running") return fail("process_not_running");
  if (process.ownerId === ownerId) return fail("unchanged");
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
    .filter((t) => t.mandatory && t.status === "open" && t.escalatedAt === null && daysOverdue(t.dueDate, today) > ESCALATION_DAYS)
    .map((t) => ({
      taskId: t.id,
      entry: {
        entry_type: "process_escalated" as const,
        detail: `Process escalated: "${t.title}" is ${daysOverdue(t.dueDate, today)} days overdue`,
      },
    }));
}
