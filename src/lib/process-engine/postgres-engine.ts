import "server-only";
import { getCompanyProcessStatuses, getEscalationCandidates, getProcessState, getRfpState, getProcessTask, getProcessTasks, rpcOutcome } from "../data/processes";
import { getProjectOfOpportunity } from "../data/projects";
import { getRoleNeeds } from "../data/staffing";
import { getUsers } from "../data/users";
import { logActionError } from "../log-error";
import { stateOf } from "../project-service";
import {
  isNewCustomer,
  leftStageReason,
  MANUAL_TYPES,
  OPPORTUNITY_NO_LONGER_OPEN,
  startsWithDetails,
  PROCESS_TYPES,
  processesForStageChange,
  TRIGGER_STAGE,
  cancelledDetail,
  planAddTask,
  planCancel,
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
  stagesOf,
  type Plan,
  type ProcessEntry,
} from "../domain/processes";
import { planKeyDatesChange, planRfpStart, validateRfpDetails, type RfpDetails } from "../domain/rfp";
import { projectCreatedDetail, projectResumedByWinDetail, projectSuspendedByLeavingWonDetail } from "../domain/projects";
import { checkCompletionRule } from "../domain/staffing";
import { supabaseServer } from "../supabase/server";
import type { EngineResult, GuidedResult, ManualStart, ProcessEngine, RfpResult, StageChange } from "./engine";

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

/** The plan of a start that cannot be refused: the types that start by themselves have no independent review. */
function startPlan(plan: ReturnType<typeof planStart>) {
  if (!plan.ok) throw new Error(`A process cannot start by itself: ${plan.code}`);
  return plan;
}

/** The plan of a start as the database functions read it. */
function startPayload(ownerId: number, plan: Extract<ReturnType<typeof planStart>, { ok: true }>) {
  return {
    owner_id: ownerId,
    new_customer: plan.newCustomer,
    template_version: plan.templateVersion,
    tasks: plan.tasks.map((t) => ({
      template_key: t.templateKey,
      stage: t.stage,
      title: t.title,
      mandatory: t.mandatory,
      assignee_id: t.assigneeId,
      due_date: t.dueDate,
      independent_review: t.independentReview,
      escalate_after_days: t.escalateAfterDays,
    })),
    entry: plan.entry,
    // The key dates of an RFP response (null for the other types).
    question_round: plan.keyDates?.questionRound ?? null,
    question_deadline: plan.keyDates?.questionDeadline ?? null,
    submission_deadline: plan.keyDates?.submissionDeadline ?? null,
    presentation_date: plan.keyDates?.presentationDate ?? null,
  };
}

/** Checks the details of an RFP response, and that the people named in them are users. */
async function checkedRfp(
  details: unknown,
  today: string,
  ownerId: number,
): Promise<{ ok: true; details: RfpDetails } | { ok: false; result: RfpResult }> {
  const names = await userNames();
  if (!(ownerId in names)) return { ok: false, result: { ok: false, code: "invalid" } };
  const checked = validateRfpDetails(details, today, ownerId);
  if (!checked.ok) return { ok: false, result: { ok: false, code: "invalid_details", errors: checked.errors } };
  const unknown = [
    ...(checked.details.reviewerId in names ? [] : [{ field: "reviewer_id", code: "invalid" as const }]),
    ...(checked.details.approverId in names ? [] : [{ field: "approver_id", code: "invalid" as const }]),
  ];
  if (unknown.length > 0) return { ok: false, result: { ok: false, code: "invalid_details", errors: unknown } };
  return { ok: true, details: checked.details };
}

const STAFFING_TASKS = ["confirm_dates", "define_roles", "pick_employees"];

const base: ProcessEngine = {
  async applyStageChange(change: StageChange) {
    const { start: starting, cancel: cancelling } = processesForStageChange(change.from, change.to);
    const startWon = starting.includes("project_start");
    const leavingWon = cancelling.includes("project_start");
    // The project start has its own project handling in the database function; the other types are generic.
    const others = starting.filter((t) => t !== "project_start");
    let start: Record<string, unknown> | null = null;
    if (startWon) {
      const newCustomer = isNewCustomer(await getCompanyProcessStatuses(change.companyId));
      const plan = startPlan(planStart({ type: "project_start", today: change.today, ownerId: change.ownerId, newCustomer }));
      start = {
        ...startPayload(change.ownerId, plan),
        // The project of the win is created, or comes back when it was suspended (spec/11 rule 2 and 5).
        project_created_detail: projectCreatedDetail(change.opportunityName),
        project_resumed_detail: projectResumedByWinDetail,
      };
    }
    const startOthers = others.map((type) => ({
      type,
      ...startPayload(change.ownerId, startPlan(planStart({ type, today: change.today, ownerId: change.ownerId, newCustomer: false }))),
    }));
    const cancelOthers = cancelling
      .filter((t) => t !== "project_start")
      .map((type) => {
        const trigger = TRIGGER_STAGE[type];
        // A type without a trigger stage that is cancelled by a stage change is the RFP response, on Lost.
        const reason = trigger ? leftStageReason(trigger) : OPPORTUNITY_NO_LONGER_OPEN;
        return { type, reason, detail: cancelledDetail(type, reason) };
      });
    const { error } = await rpc("apply_opportunity_stage_change", {
      p_opportunity_id: change.opportunityId,
      p_fields: change.fields,
      p_propositions: change.propositions ?? null,
      p_timeline: change.timeline,
      p_promote_company: change.promoteCompany,
      p_actor: change.actorId,
      p_start: start,
      p_cancel: leavingWon
        ? {
            reason: leftStageReason("won"),
            detail: cancelledDetail("project_start", leftStageReason("won")),
            // The project is suspended with the same reason, and its role needs are kept.
            project_detail: projectSuspendedByLeavingWonDetail,
          }
        : null,
      p_start_processes: startOthers.length > 0 ? startOthers : null,
      p_cancel_processes: cancelOthers.length > 0 ? cancelOthers : null,
    });
    if (error) throw new Error(error.message);
  },

  async startProcess(input: ManualStart, actorId: number): Promise<EngineResult> {
    // A type with details has its own start (startRfpResponse).
    if (!MANUAL_TYPES.includes(input.type) || startsWithDetails(input.type)) return { ok: false, code: "invalid" };
    const names = await userNames();
    if (!(input.ownerId in names) || (input.reviewerId !== null && !(input.reviewerId in names))) return { ok: false, code: "invalid" };
    const plan = planStart({ type: input.type, today: input.today, ownerId: input.ownerId, newCustomer: false, reviewerId: input.reviewerId });
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome(
      (await rpc("start_manual_process", { p_opportunity_id: input.opportunityId, p_type: input.type, p_start: startPayload(input.ownerId, plan), p_actor: actorId })).error,
    );
  },

  async startRfpResponse(input, actorId): Promise<RfpResult> {
    const checked = await checkedRfp(input.details, input.today, input.ownerId);
    if (!checked.ok) return checked.result;
    const plan = planRfpStart(checked.details, input.ownerId, input.today);
    if (!plan.ok) return refused(plan)!;
    return rpcOutcome(
      (await rpc("start_rfp_response", { p_opportunity_id: input.opportunityId, p_start: startPayload(input.ownerId, plan), p_actor: actorId })).error,
    );
  },

  async createRfpOpportunity(input) {
    const checked = await checkedRfp(input.details, input.today, input.ownerId);
    if (!checked.ok) return checked.result;
    const plan = planRfpStart(checked.details, input.ownerId, input.today);
    if (!plan.ok) return refused(plan)!;
    const { data, error } = await rpc("create_rfp_opportunity", {
      p_name: input.name,
      p_company_id: input.companyId,
      p_new_company_name: input.newCompanyName,
      p_owner: input.ownerId,
      p_priority: input.priority,
      p_actor: input.actorId,
      p_start: startPayload(input.ownerId, plan),
    });
    const outcome = rpcOutcome(error);
    return outcome.ok ? { ok: true, id: data as number } : outcome;
  },

  async changeKeyDates(processId, raw, today, actorId): Promise<RfpResult> {
    const process = await getProcessState(processId);
    const state = process ? await getRfpState(processId) : null;
    if (!process || !state) return { ok: false, code: "not_found" };
    const plan = planKeyDatesChange({ ...process, startedOn: state.startedOn }, state.keyDates, raw, state.tasks, today);
    if (!plan.ok) {
      return plan.code === "invalid_dates" ? { ok: false, code: "invalid_details", errors: plan.errors } : { ok: false, code: plan.code };
    }
    return rpcOutcome(
      (
        await rpc("update_rfp_dates", {
          p_process_id: processId,
          p_dates: {
            question_deadline: plan.keyDates.questionDeadline,
            submission_deadline: plan.keyDates.submissionDeadline,
            presentation_date: plan.keyDates.presentationDate,
          },
          p_task_moves: plan.moves.map((m) => ({ task_id: m.taskId, due_date: m.dueDate })),
          p_new_tasks: plan.newTasks.map((t) => ({
            template_key: t.templateKey,
            stage: t.stage,
            title: t.title,
            mandatory: t.mandatory,
            assignee_id: t.assigneeId,
            due_date: t.dueDate,
            escalate_after_days: t.escalateAfterDays,
          })),
          p_actor: actorId,
          p_entries: plan.entries,
        })
      ).error,
    );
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
    const plan = planOwnerChange(process, ownerId, names, await getProcessTasks(processId));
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
/** The most stages a type has, which bounds the cascade of advanceStages. */
const MAX_STAGES = Math.max(...PROCESS_TYPES.map((t) => stagesOf(t).length));

async function advanceStages(processId: number, actorId: number): Promise<void> {
  try {
    for (let step = 0; step < MAX_STAGES; step++) {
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
