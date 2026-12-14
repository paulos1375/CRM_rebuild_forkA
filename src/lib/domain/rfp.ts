// The RFP response (spec/processes/process-rfp-response.md): checking the RFP details, planning the start, and
// planning a change of the key dates. Pure functions, like the rest of the process rules.
import { formatDate } from "../format";
import { isValidIsoDate } from "./dates";
import {
  addDays,
  dateOf,
  draftOf,
  planStart,
  RFP_RESPONSE_TEMPLATE,
  taskApplies,
  TEMPLATES,
  type KeyDate,
  type KeyDates,
  type Plan,
  type ProcessEntry,
  type ProcessState,
  type StartPlan,
  type TaskDraft,
} from "./processes";
import type { IsoDate } from "./types";
import type { FieldError, ValidationCode } from "./validation";

/** The submission deadline is at least this many days after today when the process starts (rule 3). */
export const MIN_SUBMISSION_LEAD_DAYS = 14;

/** What the user fills in when an RFP response starts (rule 3). All of it is checked again by the database. */
export interface RfpDetails {
  keyDates: KeyDates;
  reviewerId: number;
  approverId: number;
}

const isDate = (value: unknown): value is IsoDate => typeof value === "string" && isValidIsoDate(value);
const isId = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;

type Raw = Record<string, unknown>;

/** The dates of rule 3 in the order they must come: question deadline, submission deadline, presentation date. */
function checkDates(
  raw: Raw,
  today: IsoDate,
  rules: { leadDays: number | null; current?: KeyDates },
): { keyDates: KeyDates | null; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const add = (field: string, code: ValidationCode) => errors.push({ field, code });
  const questionRound = rules.current ? rules.current.questionRound : raw.no_question_round !== true;

  // A date that did not change is not checked against today again: the customer may have set it long ago.
  const unchanged = (value: IsoDate, previous: IsoDate | null | undefined) => previous !== undefined && previous === value;

  let submission: IsoDate | null = null;
  if (raw.submission_deadline === undefined || raw.submission_deadline === null || raw.submission_deadline === "") add("submission_deadline", "required");
  else if (!isDate(raw.submission_deadline)) add("submission_deadline", "invalid_date");
  else {
    submission = raw.submission_deadline;
    if (rules.leadDays !== null && submission < addDays(today, rules.leadDays)) add("submission_deadline", "too_soon");
    else if (rules.leadDays === null && submission < today && !unchanged(submission, rules.current?.submissionDeadline)) add("submission_deadline", "in_the_past");
  }

  let question: IsoDate | null = null;
  if (questionRound) {
    if (raw.question_deadline === undefined || raw.question_deadline === null || raw.question_deadline === "") add("question_deadline", "required");
    else if (!isDate(raw.question_deadline)) add("question_deadline", "invalid_date");
    else {
      question = raw.question_deadline;
      if (question < today && !unchanged(question, rules.current?.questionDeadline)) add("question_deadline", "in_the_past");
      else if (submission && question > submission) add("question_deadline", "after_submission");
    }
  }

  let presentation: IsoDate | null = null;
  if (raw.presentation_date !== undefined && raw.presentation_date !== null && raw.presentation_date !== "") {
    if (!isDate(raw.presentation_date)) add("presentation_date", "invalid_date");
    else {
      presentation = raw.presentation_date;
      if (submission && presentation < submission) add("presentation_date", "before_submission");
    }
  } else if (rules.current?.presentationDate) {
    // A presentation date that is set can be changed, not cleared (rule 9).
    add("presentation_date", "required");
  }

  if (errors.length > 0 || !submission) return { keyDates: null, errors };
  return { keyDates: { questionRound, questionDeadline: question, submissionDeadline: submission, presentationDate: presentation }, errors };
}

/**
 * Checks what the user filled in to start an RFP response. `ownerId` is the user who starts it. The people are
 * checked as users by the action, and the 14 days of lead time apply here only (rule 3).
 */
export function validateRfpDetails(raw: unknown, today: IsoDate, ownerId: number): { ok: true; details: RfpDetails } | { ok: false; errors: FieldError[] } {
  const input: Raw = typeof raw === "object" && raw !== null ? (raw as Raw) : {};
  const { keyDates, errors } = checkDates(input, today, { leadDays: MIN_SUBMISSION_LEAD_DAYS });
  const person = (field: string, value: unknown): number | null => {
    if (value === undefined || value === null || value === "") errors.push({ field, code: "required" });
    else if (!isId(value)) errors.push({ field, code: "invalid" });
    else if (value === ownerId) errors.push({ field, code: "same_as_owner" });
    else return value;
    return null;
  };
  const reviewerId = person("reviewer_id", input.reviewer_id);
  const approverId = person("approver_id", input.approver_id);
  if (errors.length > 0 || !keyDates || reviewerId === null || approverId === null) return { ok: false, errors };
  return { ok: true, details: { keyDates, reviewerId, approverId } };
}

/** What starting an RFP response creates: the plan of any process start, with the key dates (rules 1, 3, 7 to 9). */
export function planRfpStart(details: RfpDetails, ownerId: number, today: IsoDate): Plan<StartPlan> {
  return planStart({
    type: "rfp_response",
    today,
    ownerId,
    newCustomer: false,
    reviewerId: details.reviewerId,
    approverId: details.approverId,
    keyDates: details.keyDates,
  });
}

/** An RFP response as far as a change of its key dates needs to know it. */
export interface RfpTaskState {
  id: number;
  templateKey: string | null;
  status: "open" | "done" | "skipped";
  dueDate: IsoDate;
  title: string;
  movedByHand: boolean;
  assigneeId: number;
}

export type DatesPlanError = "process_not_running" | "invalid" | "unchanged";

export interface DatesPlan {
  keyDates: KeyDates;
  moves: { taskId: number; dueDate: IsoDate }[];
  newTasks: TaskDraft[];
  entries: ProcessEntry[];
}

const KEY_DATE_LABEL: Record<KeyDate, string> = {
  question_deadline: "Question deadline",
  submission_deadline: "Submission deadline",
  presentation_date: "Presentation date",
};

/**
 * Changing the key dates of a running RFP response (rule 10). The dates are checked as in rule 3 except the 14
 * days. Open template tasks counted from a changed date move with it, unless a user changed their due date by hand;
 * done and skipped tasks and tasks users added never move. A presentation date that is newly set adds the three
 * presentation tasks (rule 9).
 */
export function planKeyDatesChange(
  process: Pick<ProcessState, "type" | "status" | "ownerId"> & { startedOn?: IsoDate },
  current: KeyDates,
  raw: unknown,
  tasks: readonly RfpTaskState[],
  today: IsoDate,
): { ok: true } & DatesPlan | { ok: false; code: DatesPlanError } | { ok: false; code: "invalid_dates"; errors: FieldError[] } {
  if (process.type !== "rfp_response" || process.status !== "running") return { ok: false, code: "process_not_running" };
  const input: Raw = typeof raw === "object" && raw !== null ? (raw as Raw) : {};
  const checked = checkDates(input, today, { leadDays: null, current });
  if (!checked.keyDates) return { ok: false, code: "invalid_dates", errors: checked.errors };
  const next = checked.keyDates;
  if (
    next.questionDeadline === current.questionDeadline &&
    next.submissionDeadline === current.submissionDeadline &&
    next.presentationDate === current.presentationDate
  ) {
    return { ok: false, code: "unchanged" };
  }

  const entries: ProcessEntry[] = [];
  const changed = (["question_deadline", "submission_deadline", "presentation_date"] as const).filter(
    (k) => dateOf(next, k) !== dateOf(current, k),
  );
  entries.push({
    entry_type: "rfp_dates_changed",
    detail: `Key dates changed: ${changed
      .map((k) => `${KEY_DATE_LABEL[k]} from ${dateOf(current, k) ? formatDate(dateOf(current, k)!) : "not set"} to ${formatDate(dateOf(next, k)!)}`)
      .join(", ")}`,
  });

  const moves: DatesPlan["moves"] = [];
  for (const task of tasks) {
    if (task.status !== "open" || task.movedByHand || task.templateKey === null) continue;
    const template = RFP_RESPONSE_TEMPLATE.find((t) => t.key === task.templateKey);
    if (!template?.dueFrom || !changed.includes(template.dueFrom.date)) continue;
    const draft = draftOf(template, { today, ownerId: process.ownerId, startedOn: process.startedOn }, next);
    if (draft.dueDate === task.dueDate) continue;
    moves.push({ taskId: task.id, dueDate: draft.dueDate });
    entries.push({
      entry_type: "task_due_date_changed",
      detail: `Due date of "${task.title}" changed from ${formatDate(task.dueDate)} to ${formatDate(draft.dueDate)}`,
    });
  }

  // The presentation tasks come with the presentation date, once (rule 9).
  const newTasks: TaskDraft[] = [];
  const has = (key: string) => tasks.some((t) => t.templateKey === key);
  if (next.presentationDate && !current.presentationDate) {
    const reviewers = { today, ownerId: process.ownerId };
    for (const template of TEMPLATES.rfp_response) {
      if (template.requires !== "presentation_date" || has(template.key) || !taskApplies(template, next)) continue;
      newTasks.push(draftOf(template, reviewers, next));
    }
    if (newTasks.length > 0) {
      entries.push({ entry_type: "task_added", detail: `${newTasks.length} presentation tasks added to Present` });
    }
  }
  return { ok: true, keyDates: next, moves, newTasks, entries };
}
