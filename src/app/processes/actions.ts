"use server";

import { revalidatePath } from "next/cache";
import { whoIsActing, type ActionResult } from "@/app/action-support";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { isId } from "@/lib/domain/ids";
import { MANUAL_TYPES, type ProcessType } from "@/lib/domain/processes";
import { logActionError } from "@/lib/log-error";
import { processEngine, type EngineResult } from "@/lib/process-engine";
import { text } from "@/lib/text";
import { loadWidgetData, type WidgetData } from "@/lib/widget-data";

// Server actions of the process screens (spec/08). Each one checks its input, lets the engine do
// the work and turns the engine's answer into a message.

const invalid: ActionResult = { status: "error", message: text.errors.invalid };

function answer(result: EngineResult): ActionResult {
  if (result.ok) {
    revalidatePath("/", "layout");
    return { status: "ok" };
  }
  return { status: "error", message: text.process.errors[result.code] ?? text.errors.saveFailed };
}

async function run(name: string, work: (actorId: number) => Promise<EngineResult>): Promise<ActionResult> {
  try {
    const { current } = await whoIsActing();
    return answer(await work(current.id));
  } catch (error) {
    logActionError(name, error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

const optionalText = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Starts a process of a manual type on an opportunity (spec/10 rule 4). The user acting becomes the owner. */
export async function startProcessAction(opportunityId: unknown, type: unknown, reviewerId: unknown): Promise<ActionResult> {
  if (!isId(opportunityId)) return invalid;
  if (typeof type !== "string" || !(MANUAL_TYPES as readonly string[]).includes(type)) return invalid;
  const none = reviewerId === null || reviewerId === undefined || reviewerId === "";
  if (!none && !isId(reviewerId)) return invalid;
  const reviewer = none ? null : (reviewerId as number);
  return run("startProcess", (actor) =>
    processEngine.startProcess({ opportunityId, type: type as ProcessType, ownerId: actor, reviewerId: reviewer, today: todayInAmsterdam() }, actor),
  );
}

/** Marks a task done, with an optional note. */
export async function completeTaskAction(taskId: unknown, note: unknown): Promise<ActionResult> {
  if (!isId(taskId)) return invalid;
  return run("completeTask", (actor) => processEngine.completeTask(taskId, optionalText(note), actor));
}

/** Completes a task that has a form, with its answers: { field key: value }. Wrong answers come back per field. */
export async function completeGuidedTaskAction(taskId: unknown, answers: unknown): Promise<ActionResult> {
  if (!isId(taskId)) return invalid;
  try {
    const { current } = await whoIsActing();
    const result = await processEngine.completeGuidedTask(taskId, answers, current.id);
    if (result.ok) {
      revalidatePath("/", "layout");
      return { status: "ok" };
    }
    if (result.code === "invalid_answers") return { status: "error", errors: result.errors };
    return { status: "error", message: text.process.errors[result.code] ?? text.errors.saveFailed };
  } catch (error) {
    logActionError("completeGuidedTask", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Confirms the delivery dates: the project gets these dates and the task is completed together. */
export async function completeDatesTaskAction(taskId: unknown, start: unknown, end: unknown): Promise<ActionResult> {
  if (!isId(taskId)) return invalid;
  return run("completeDatesTask", (actor) => processEngine.completeDatesTask(taskId, start, end, actor));
}

/** What the widget of a task shows: the dates, or the role needs of the project. */
export async function loadWidgetDataAction(taskId: unknown): Promise<{ status: "ok"; data: WidgetData } | { status: "error"; message: string }> {
  if (!isId(taskId)) return { status: "error", message: text.errors.invalid };
  try {
    const result = await loadWidgetData(taskId);
    if (result.ok) return { status: "ok", data: result.data };
    return { status: "error", message: text.process.errors[result.code] ?? text.errors.saveFailed };
  } catch (error) {
    logActionError("loadWidgetData", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Skips a task. A mandatory task needs a reason. */
export async function skipTaskAction(taskId: unknown, reason: unknown): Promise<ActionResult> {
  if (!isId(taskId)) return invalid;
  return run("skipTask", (actor) => processEngine.skipTask(taskId, optionalText(reason), actor));
}

/** Adds a task to the current or a later stage. */
export async function addTaskAction(processId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(processId)) return invalid;
  if (typeof input !== "object" || input === null) return invalid;
  const raw = input as Record<string, unknown>;
  const assignee = raw.assigneeId === null || raw.assigneeId === undefined ? null : raw.assigneeId;
  if (assignee !== null && !isId(assignee)) return invalid;
  return run("addTask", (actor) =>
    processEngine.addTask(
      processId,
      {
        stage: typeof raw.stage === "string" ? raw.stage : "",
        title: typeof raw.title === "string" ? raw.title : "",
        description: optionalText(raw.description),
        dueDate: typeof raw.dueDate === "string" ? raw.dueDate : "",
        assigneeId: assignee,
      },
      actor,
    ),
  );
}

export async function reassignTaskAction(taskId: unknown, assigneeId: unknown): Promise<ActionResult> {
  if (!isId(taskId) || !isId(assigneeId)) return invalid;
  return run("reassignTask", (actor) => processEngine.reassignTask(taskId, assigneeId, actor));
}

export async function changeDueDateAction(taskId: unknown, dueDate: unknown): Promise<ActionResult> {
  if (!isId(taskId) || typeof dueDate !== "string") return invalid;
  return run("changeDueDate", (actor) => processEngine.changeDueDate(taskId, dueDate, actor));
}

/** Completes the current stage. Completing the last one completes the process. */
export async function completeStageAction(processId: unknown): Promise<ActionResult> {
  if (!isId(processId)) return invalid;
  return run("completeStage", (actor) => processEngine.completeStage(processId, actor));
}

export async function cancelProcessAction(processId: unknown, reason: unknown): Promise<ActionResult> {
  if (!isId(processId)) return invalid;
  return run("cancelProcess", (actor) => processEngine.cancel(processId, optionalText(reason), actor));
}

export async function changeOwnerAction(processId: unknown, ownerId: unknown): Promise<ActionResult> {
  if (!isId(processId) || !isId(ownerId)) return invalid;
  return run("changeOwner", (actor) => processEngine.changeOwner(processId, ownerId, actor));
}
