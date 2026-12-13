import "server-only";
import {
  addDays,
  SHORTEST_ESCALATION_DAYS,
  type KeyDates,
  type ProcessStage,
  type ProcessType,
  type ProcessState,
  type ProcessStatus,
  type ProcessTask,
  type TaskStatus,
} from "../domain/processes";
import { toAmsterdamDate } from "../domain/dates";
import type { RfpTaskState } from "../domain/rfp";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";

// Reads and writes of processes and their tasks (spec/08). The rules are in src/lib/domain/processes.ts,
// the writes go through the Postgres functions of the processes migration.

interface TaskRow {
  id: number;
  process_id: number;
  template_key: string | null;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  status: TaskStatus;
  due_date: string;
  assignee_id: number;
  escalated_at: string | null;
  independent_review: boolean;
  escalate_after_days: number | null;
}

const TASK_COLUMNS = "id, process_id, template_key, stage, title, mandatory, status, due_date, assignee_id, escalated_at, independent_review, escalate_after_days";

function toTask(row: TaskRow): ProcessTask {
  return {
    id: row.id,
    stage: row.stage,
    title: row.title,
    mandatory: row.mandatory,
    status: row.status,
    dueDate: row.due_date,
    assigneeId: row.assignee_id,
    escalatedAt: row.escalated_at,
    independentReview: row.independent_review,
    escalateAfterDays: row.escalate_after_days,
  };
}

/** The state of a process, or null when it does not exist. */
export async function getProcessState(processId: number): Promise<(ProcessState & { id: number; opportunityId: number }) | null> {
  const { data, error } = await supabaseServer()
    .from("processes")
    .select("id, opportunity_id, type, status, stage, owner_id")
    .eq("id", processId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { id: data.id, opportunityId: data.opportunity_id, type: data.type as ProcessType, status: data.status as ProcessStatus, stage: data.stage as ProcessStage, ownerId: data.owner_id };
}

export async function getProcessTasks(processId: number): Promise<ProcessTask[]> {
  const { data, error } = await supabaseServer().from("process_tasks").select(TASK_COLUMNS).eq("process_id", processId).order("id");
  if (error) throw new Error(error.message);
  return (data as TaskRow[]).map(toTask);
}

/** One task, the id of its process and its template key (null for a task added by hand), or null when it does not exist. */
export async function getProcessTask(taskId: number): Promise<{ processId: number; templateKey: string | null; task: ProcessTask } | null> {
  const { data, error } = await supabaseServer().from("process_tasks").select(TASK_COLUMNS).eq("id", taskId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { processId: (data as TaskRow).process_id, templateKey: (data as TaskRow).template_key, task: toTask(data as TaskRow) } : null;
}

/** The statuses of every project start of a company, for the new customer check (spec/08 rule 2). Other types do not count. */
export async function getCompanyProcessStatuses(companyId: number): Promise<ProcessStatus[]> {
  const { data, error } = await supabaseServer()
    .from("processes")
    .select("status, opportunities!inner(company_id)")
    .eq("type", "project_start")
    .eq("opportunities.company_id", companyId);
  if (error) throw new Error(error.message);
  return data.map((p) => p.status as ProcessStatus);
}

/**
 * Open mandatory tasks of running processes that are more than the escalation limit overdue and
 * have not escalated yet. The domain rule decides again, this only narrows the query.
 */
export async function getEscalationCandidates(today: string): Promise<ProcessTask[]> {
  const db = supabaseServer();
  const rows = await fetchAll<TaskRow>((from, to) =>
    db
      .from("process_tasks")
      .select(`${TASK_COLUMNS}, processes!inner(status)`)
      .eq("status", "open")
      .eq("mandatory", true)
      .is("escalated_at", null)
      .eq("processes.status", "running")
      .lt("due_date", addDays(today, -SHORTEST_ESCALATION_DAYS))
      .range(from, to) as unknown as PromiseLike<{ data: TaskRow[] | null; error: { message: string } | null }>,
  );
  return rows.map(toTask);
}

export type GuardCode =
  | "process_not_running"
  | "task_not_open"
  | "task_not_found"
  | "stage_changed"
  | "mandatory_open"
  | "needs_role_need"
  | "needs_employees"
  | "needs_project"
  | "review_by_owner"
  | "process_running"
  | "opportunity_not_open"
  | "rfp_locked";
export type RpcOutcome = { ok: true } | { ok: false; code: GuardCode };

/** The guard codes the process functions raise, see the processes migration. */
const GUARD_CODES: readonly string[] = ["process_not_running", "task_not_open", "task_not_found", "stage_changed", "mandatory_open", "needs_role_need", "needs_employees", "needs_project", "review_by_owner", "process_running", "opportunity_not_open", "rfp_locked"];

/** A guard that failed is a code, anything else is a real error. */
export function rpcOutcome(error: { message: string } | null): RpcOutcome {
  if (!error) return { ok: true };
  if (GUARD_CODES.includes(error.message)) return { ok: false, code: error.message as GuardCode };
  throw new Error(error.message);
}

/** The key dates of an RFP response and its tasks, as a change of the dates needs them. Null when it is not one. */
export async function getRfpState(processId: number): Promise<{ keyDates: KeyDates; startedOn: string; tasks: RfpTaskState[] } | null> {
  const db = supabaseServer();
  const { data, error } = await db
    .from("processes")
    .select("type, started_at, question_round, question_deadline, submission_deadline, presentation_date")
    .eq("id", processId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.type !== "rfp_response" || !data.submission_deadline) return null;
  const { data: rows, error: taskError } = await db
    .from("process_tasks")
    .select("id, template_key, status, due_date, title, moved_by_hand, assignee_id")
    .eq("process_id", processId)
    .order("id");
  if (taskError) throw new Error(taskError.message);
  return {
    startedOn: toAmsterdamDate(data.started_at),
    keyDates: {
      questionRound: data.question_round === true,
      questionDeadline: data.question_deadline,
      submissionDeadline: data.submission_deadline,
      presentationDate: data.presentation_date,
    },
    tasks: rows.map((t) => ({
      id: t.id,
      templateKey: t.template_key,
      status: t.status as TaskStatus,
      dueDate: t.due_date,
      title: t.title,
      movedByHand: t.moved_by_hand,
      assigneeId: t.assignee_id,
    })),
  };
}
