// The process page is built around one step at a time (spec/12 rules 12 to 14): which step is selected,
// the status of each step in the column, and what the process has collected so far. Pure functions.
import { formatDate } from "../format";
import {
  formOfTemplateTask,
  isOverdue,
  widgetOfTemplateTask,
  SENT_TEXT_TASKS,
  stagesOf,
  type ProcessStage,
  type ProcessStatus,
  type ProcessType,
  type TaskStatus,
} from "./processes";
import type { Answers } from "./task-forms";
import type { IsoDate } from "./types";

/** The value of the address parameter that selects Collected so far. */
export const COLLECTED_PARAM = "collected";

export type Focus = { kind: "task"; taskId: number } | { kind: "collected" };

interface StepTask {
  id: number;
  stage: ProcessStage;
  status: TaskStatus;
}

/** The next open task: the first open one of the current stage, else the first open one of any later stage. */
export function nextOpenTask<T extends StepTask>(tasks: T[], stage: ProcessStage): T | null {
  return tasks.find((t) => t.status === "open" && t.stage === stage) ?? tasks.find((t) => t.status === "open") ?? null;
}

/**
 * The selected step, from the `task` address parameter (spec/12 rule 12). A task of this process
 * selects it, `collected` selects Collected so far, and anything else opens on the next open task of a
 * running process, or on Collected so far when nothing is left to do or the process has ended.
 */
export function parseFocus(param: string | string[] | undefined, tasks: StepTask[], stage: ProcessStage, status: ProcessStatus): Focus {
  const value = Array.isArray(param) ? param[0] : param;
  if (value === COLLECTED_PARAM) return { kind: "collected" };
  const id = value !== undefined && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
  const chosen = id === null ? undefined : tasks.find((t) => t.id === id);
  if (chosen) return { kind: "task", taskId: chosen.id };
  const next = status === "running" ? nextOpenTask(tasks, stage) : null;
  return next ? { kind: "task", taskId: next.id } : { kind: "collected" };
}

export type StepStatus = "done" | "skipped" | "overdue" | "current" | "upcoming" | "not_done";

/** The status of a task in the column: done, skipped, overdue, current (open in this stage), still to come, or never done. */
export function stepStatus(task: StepTask & { dueDate: IsoDate }, process: { type: ProcessType; stage: ProcessStage; status: ProcessStatus }, today: IsoDate): StepStatus {
  if (task.status !== "open") return task.status;
  if (process.status !== "running") return "not_done";
  if (isOverdue(task, today)) return "overdue";
  const stages = stagesOf(process.type);
  return stages.indexOf(task.stage) <= stages.indexOf(process.stage) ? "current" : "upcoming";
}

export interface CollectedLine {
  label: string;
  /** Null while it is missing. */
  value: string | null;
}

export interface CollectedStep {
  taskId: number;
  stage: ProcessStage;
  title: string;
  status: TaskStatus;
  /** The next open task, whose fields are marked (rule 13). */
  current: boolean;
  /** False when the History already shows it, like the text of a sent email, which is the note of the task. */
  inHistory: boolean;
  lines: CollectedLine[];
}

export interface CollectedInput {
  tasks: { id: number; stage: ProcessStage; title: string; status: TaskStatus; templateKey: string | null; answers: Answers | null; closingNote: string | null }[];
  company: { invoiceEmail: string | null; customerReference: string | null; paymentTermDays: number | null };
  project: { startDate: IsoDate; endDate: IsoDate; leadName: string | null } | null;
  roleNeeds: { description: string; fte: number; employeeName: string | null }[];
  /** The id of the next open task, or null. */
  currentTaskId: number | null;
}

const fte1 = (fte: number) => fte.toFixed(1);

/**
 * What the process has gathered, step by step (rule 13): the data on the records (dates, roles and
 * employees, invoicing details, lead) and the answers saved on tasks. Only tasks that collect something are
 * listed, in the order of the process. A value that is still missing is null.
 */
export function collectedSteps(input: CollectedInput): CollectedStep[] {
  const company: Record<string, string | null> = {
    invoice_email: input.company.invoiceEmail,
    customer_reference: input.company.customerReference,
    payment_term_days: input.company.paymentTermDays === null ? null : String(input.company.paymentTermDays),
  };
  const steps: CollectedStep[] = [];
  for (const task of input.tasks) {
    const form = formOfTemplateTask(task.templateKey);
    const widget = widgetOfTemplateTask(task.templateKey);
    let lines: CollectedLine[] | null = null;
    let inHistory = true;

    if (form) {
      lines = form.fields.map((field) => {
        let value: string | null;
        if (field.savedOn === "company") value = company[field.key] ?? null;
        else if (field.savedOn === "project_lead") value = input.project?.leadName ?? null;
        else {
          const answer = task.answers?.[field.key];
          if (answer === null || answer === undefined) value = null;
          else if (field.kind === "date" && typeof answer === "string") value = formatDate(answer);
          else if (field.kind === "boolean") value = answer ? "Yes" : "No";
          else value = String(answer);
        }
        return { label: field.label, value };
      });
    } else if (widget === "delivery_dates") {
      lines = [{ label: "Delivery dates", value: input.project ? `${formatDate(input.project.startDate)} to ${formatDate(input.project.endDate)}` : null }];
    } else if (widget === "role_needs") {
      lines = input.roleNeeds.length === 0 ? [{ label: "Roles needed", value: null }] : input.roleNeeds.map((r) => ({ label: "Role", value: `${r.description} (${fte1(r.fte)} FTE)` }));
    } else if (widget === "employee_picker") {
      lines = input.roleNeeds.length === 0 ? [{ label: "Employees", value: null }] : input.roleNeeds.map((r) => ({ label: r.description, value: r.employeeName }));
    } else if (task.templateKey !== null && SENT_TEXT_TASKS.includes(task.templateKey)) {
      inHistory = false;
      lines = [{ label: "Email that was sent", value: task.closingNote && task.closingNote.trim() !== "" ? task.closingNote : null }];
    }

    if (lines) steps.push({ taskId: task.id, stage: task.stage, title: task.title, status: task.status, current: task.id === input.currentTaskId, inHistory, lines });
  }
  return steps;
}

/** What each done task collected, as "Label: value" lines, for the History (spec/12 rule 10). Skipped tasks collected nothing. */
export function collectedLinesByTask(steps: CollectedStep[]): Map<number, string[]> {
  return new Map(
    steps
      .filter((s) => s.status === "done" && s.inHistory)
      .map((s) => [s.taskId, s.lines.flatMap((l) => (l.value === null ? [] : [`${l.label}: ${l.value}`]))] as const)
      .filter(([, lines]) => lines.length > 0),
  );
}
