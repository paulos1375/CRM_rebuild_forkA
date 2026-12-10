import "server-only";
import { getCompanyProcessStatuses, getEscalationCandidates, getProcessState, getProcessTask, getProcessTasks, rpcOutcome } from "../data/processes";
import { getProjectOfOpportunity } from "../data/projects";
import { getRoleNeeds } from "../data/staffing";
import { getUsers } from "../data/users";
import { logActionError } from "../log-error";
import { stateOf } from "../project-service";
import {
  isNewCustomer,
  LEFT_WON_REASON,
  planAddTask,
  planCancel,
  PROCESS_STAGES,
  planCompleteStage,
  formOfTemplateTask,
  planCompleteDatesTask,
  planCompleteGuidedTask,
  widgetOfTemplateTask,
  planCompleteTask,
  planDueDateChange,
  planEscalation,
  planOwnerChange,
  planReassign,
  planSkipTask,
  planStart,
  type Plan,
  type ProcessEntry,
} from "../domain/processes";
import { projectCreatedDetail, projectResumedByWinDetail, projectSuspendedByLeavingWonDetail } from "../domain/projects";
import { checkCompletionRule } from "../domain/staffing";
import { supabaseServer } from "../supabase/server";
import type { EngineResult, GuidedResult, ProcessEngine, StageChange } from "./engine";

// The first process engine: rules in TypeScript, state in Postgres. Each operation reads the
// current state, lets a pure function in src/lib/domain/processes.ts plan it, and stores the plan
// in one transaction with a Postgres function. The functions check the state again under a lock,
// so two people acting at once cannot both succeed.

const rpc = (name: string, args: Record<string, unknown>) => supabaseServer().rpc(name, args);

function refused<T>(plan: Plan<T>): { ok: false; code: Extract<EngineResult, { ok: false }>["code"] } | null {
  if (plan.ok) return null;
  // Only a task with a form has answers to check, and that goes through completeGuidedTask.
  return { ok: false, code: plan.code === "invalid_answers" ? "invalid" : plan.code };
}

async function userNames(): Promise<Record<number, string>> {
  return Object.fromEntries((await getUsers()).map((u) => [u.id, u.name]));
}

const STAFFING_TASKS = ["confirm_dates", "define_roles", "pick_employees"];

const base: ProcessEngine = {
  async applyStageChange(change: StageChange) {
    const entering = change.to === "won" && change.from !== "won";
    const leaving = change.from === "won" && change.to !== "won";
    let start: Record<string, unknown> | null = null;
    if (entering) {
      const newCustomer = isNewCustomer(await getCompanyProcessStatuses(change.companyId));
      const plan = planStart({ today: change.today, ownerId: change.ownerId, newCustomer });
      start = {
        owner_id: change.ownerId,
        new_customer: plan.newCustomer,
        template_version: plan.templateVersion,
        tasks: plan.tasks.map((t) => ({
          template_key: t.templateKey,
          stage: t.stage,
          title: t.title,
          mandatory: t.mandatory,
          assignee_id: t.assigneeId,
          due_date: t.dueDate,
        })),
        entry: plan.entry,
        // The project of the win is created, or comes back when it was suspended (spec/11 rule 2 and 5).
        project_created_detail: projectCreatedDetail(change.opportunityName),
        project_resumed_detail: projectResumedByWinDetail,
      };
    }
    const { error } = await rpc("apply_opportunity_stage_change", {
      p_opportunity_id: change.opportunityId,
      p_fields: change.fields,
      p_propositions: change.propositions ?? null,
      p_timeline: change.timeline,
      p_promote_company: change.promoteCompany,
      p_actor: change.actorId,
      p_start: start,
      p_cancel: leaving
        ? {
            reason: LEFT_WON_REASON,
            detail: `Project start cancelled. Reason: ${LEFT_WON_REASON}`,
            // The project is suspended with the same reason, and its role needs are kept.
            project_detail: projectSuspendedByLeavingWonDetail,
          }
        : null,
    });
    if (error) throw new Error(error.message);
  },

  async completeTask(taskId, note, actorId) {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const plan = planCompleteTask(process, found.task, note, found.templateKey);
    if (!plan.ok) return refused(plan)!;
    // The staffing tasks can only be completed when the project is ready for them (spec/11 rules 6 to 8).
    let check: string | null = null;
    if (found.templateKey !== null && STAFFING_TASKS.includes(found.templateKey)) {
      const project = await getProjectOfOpportunity(process.opportunityId);
      const roleNeeds = project ? await getRoleNeeds(project.id) : [];
      // A project always has its delivery dates, so they are set as soon as the project exists.
      const blocked = checkCompletionRule(found.templateKey, { hasProject: project !== null, datesSet: project !== null, roleNeeds });
      if (blocked) return { ok: false, code: blocked };
      // The database checks the roles again under the project lock, in the same transaction as the closing.
      if (found.templateKey === "define_roles" || found.templateKey === "pick_employees") check = found.templateKey;
    }
    return rpcOutcome(
      (await rpc("close_process_task", { p_task_id: taskId, p_status: "done", p_note: plan.note, p_actor: actorId, p_entries: plan.entries, p_check: check })).error,
    );
  },

  async completeGuidedTask(taskId, answers, actorId): Promise<GuidedResult> {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    const form = formOfTemplateTask(found.templateKey);
    if (!form) return { ok: false, code: "invalid" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const [project, users] = await Promise.all([getProjectOfOpportunity(process.opportunityId), getUsers()]);
    const plan = planCompleteGuidedTask(process, found.task, form, answers, {
      userIds: users.map((u) => u.id),
      currentLeadId: project?.leadId ?? null,
      userName: (id) => users.find((u) => u.id === id)?.name ?? "",
    });
    if (!plan.ok) return plan.code === "invalid_answers" ? plan : refused(plan)!;
    if (plan.projectLead !== null && !project) return { ok: false, code: "needs_project" };
    return rpcOutcome(
      (
        await rpc("complete_guided_task", {
          p_task_id: taskId,
          p_note: null,
          p_answers: plan.answers,
          p_company: plan.company,
          p_lead: plan.projectLead,
          p_actor: actorId,
          p_entries: plan.entries,
          p_project_entries: plan.projectEntries,
        })
      ).error,
    );
  },

  async completeDatesTask(taskId, start, end, actorId) {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    if (widgetOfTemplateTask(found.templateKey) !== "delivery_dates") return { ok: false, code: "invalid" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const project = await getProjectOfOpportunity(process.opportunityId);
    const plan = planCompleteDatesTask(process, found.task, project ? stateOf(project) : null, start, end);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome(
      (
        await rpc("complete_guided_task", {
          p_task_id: taskId,
          p_note: null,
          p_answers: null,
          p_company: null,
          p_lead: null,
          p_actor: actorId,
          p_entries: plan.entries,
          p_project_entries: plan.projectEntries,
          p_dates: plan.dates,
        })
      ).error,
    );
  },

  async skipTask(taskId, reason, actorId) {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const plan = planSkipTask(process, found.task, reason);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome((await rpc("close_process_task", { p_task_id: taskId, p_status: "skipped", p_note: plan.reason, p_actor: actorId, p_entries: plan.entries })).error);
  },

  async addTask(processId, input, actorId) {
    const process = await getProcessState(processId);
    if (!process) return { ok: false, code: "not_found" };
    if (input.assigneeId !== null && !(input.assigneeId in (await userNames()))) return { ok: false, code: "invalid" };
    const plan = planAddTask(process, input);
    if (!plan.ok) return refused(plan)!;
    const { task } = plan;
    return rpcOutcome(
      (await rpc("add_process_task", {
        p_process_id: processId,
        p_stage: task.stage,
        p_title: task.title,
        p_description: task.description,
        p_assignee: task.assigneeId,
        p_due_date: task.dueDate,
        p_actor: actorId,
        p_entries: [plan.entry],
      })).error,
    );
  },

  async reassignTask(taskId, assigneeId, actorId) {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const names = await userNames();
    if (!(assigneeId in names)) return { ok: false, code: "invalid" };
    const plan = planReassign(process, found.task, assigneeId, names);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome((await rpc("update_process_task", { p_task_id: taskId, p_fields: { assignee_id: assigneeId }, p_actor: actorId, p_entries: [plan.entry] })).error);
  },

  async changeDueDate(taskId, dueDate, actorId) {
    const found = await getProcessTask(taskId);
    if (!found) return { ok: false, code: "task_not_found" };
    const process = await getProcessState(found.processId);
    if (!process) return { ok: false, code: "not_found" };
    const plan = planDueDateChange(process, found.task, dueDate);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome((await rpc("update_process_task", { p_task_id: taskId, p_fields: { due_date: dueDate }, p_actor: actorId, p_entries: [plan.entry] })).error);
  },

  async completeStage(processId, actorId) {
    const process = await getProcessState(processId);
    if (!process) return { ok: false, code: "not_found" };
    const plan = planCompleteStage(process, await getProcessTasks(processId));
    if (!plan.ok) return plan.code === "mandatory_open" ? { ok: false, code: "mandatory_open" } : refused(plan)!;
    return rpcOutcome(
      (await rpc("complete_process_stage", { p_process_id: processId, p_from: plan.from, p_next: plan.next, p_actor: actorId, p_entries: plan.entries as ProcessEntry[] })).error,
    );
  },

  async cancel(processId, reason, actorId) {
    const process = await getProcessState(processId);
    if (!process) return { ok: false, code: "not_found" };
    const plan = planCancel(process, reason);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome((await rpc("cancel_process", { p_process_id: processId, p_reason: plan.reason, p_actor: actorId, p_entries: [plan.entry] })).error);
  },

  async changeOwner(processId, ownerId, actorId) {
    const process = await getProcessState(processId);
    if (!process) return { ok: false, code: "not_found" };
    const names = await userNames();
    if (!(ownerId in names)) return { ok: false, code: "invalid" };
    const plan = planOwnerChange(process, ownerId, names);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome((await rpc("set_process_owner", { p_process_id: processId, p_owner: ownerId, p_actor: actorId, p_entries: [plan.entry] })).error);
  },

  async checkOverdue(today) {
    const escalations = planEscalation(await getEscalationCandidates(today), today);
    if (escalations.length === 0) return 0;
    const { data, error } = await rpc("escalate_tasks", {
      p_items: escalations.map((e) => ({ task_id: e.taskId, detail: e.entry.detail })),
    });
    if (error) throw new Error(error.message);
    return data as number;
  },
};

/**
 * A stage completes by itself (spec/08 rule 5): once the last open mandatory task of the current stage is done or
 * skipped, the stage is completed with the same planning and the same database function as ever, and so is a next
 * stage whose mandatory tasks are all done already. The last stage completes the process. Each step checks the
 * state again under the lock of the database, so two people closing the last two tasks at once cannot complete the
 * stage twice. Whatever happens here, the task itself is already stored: a failure leaves the stage ready, and the
 * process page then offers Complete stage.
 */
async function advanceStages(processId: number, actorId: number): Promise<void> {
  try {
    for (let step = 0; step < PROCESS_STAGES.length; step++) {
      const process = await getProcessState(processId);
      if (!process || process.status !== "running") return;
      const plan = planCompleteStage(process, await getProcessTasks(processId));
      if (!plan.ok) return;
      const { error } = await rpc("complete_process_stage", { p_process_id: processId, p_from: plan.from, p_next: plan.next, p_actor: actorId, p_entries: plan.entries as ProcessEntry[] });
      if (error) {
        // Another action completed the stage first (a guard), which is fine. Anything else is worth a log line.
        if (!["stage_changed", "process_not_running", "mandatory_open"].includes(error.message)) logActionError("advanceStages", new Error(error.message));
        return;
      }
    }
  } catch (error) {
    logActionError("advanceStages", error);
  }
}

/** Runs the check after a task was closed. Needs the process of the task, which is read after the closing. */
async function afterClosing<R extends { ok: boolean }>(taskId: number, actorId: number, result: R): Promise<R> {
  if (!result.ok) return result;
  const found = await getProcessTask(taskId);
  if (found) await advanceStages(found.processId, actorId);
  return result;
}

export const postgresEngine: ProcessEngine = {
  ...base,
  completeTask: async (taskId, note, actorId) => afterClosing(taskId, actorId, await base.completeTask(taskId, note, actorId)),
  completeGuidedTask: async (taskId, answers, actorId) => afterClosing(taskId, actorId, await base.completeGuidedTask(taskId, answers, actorId)),
  completeDatesTask: async (taskId, start, end, actorId) => afterClosing(taskId, actorId, await base.completeDatesTask(taskId, start, end, actorId)),
  skipTask: async (taskId, reason, actorId) => afterClosing(taskId, actorId, await base.skipTask(taskId, reason, actorId)),
  // The fallback button completes one stage; a next stage that is ready as well follows, like after a task.
  completeStage: async (processId, actorId) => {
    const result = await base.completeStage(processId, actorId);
    if (result.ok) await advanceStages(processId, actorId);
    return result;
  },
};
