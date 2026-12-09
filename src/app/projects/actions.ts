"use server";

import { revalidatePath } from "next/cache";
import { whoIsActing, type ActionResult } from "@/app/action-support";
import type { CreateResult } from "@/lib/create-result";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import {
  cancelProject,
  completeProject,
  createProject,
  resumeProject,
  setProjectDates,
  suspendProject,
  updateProject,
  type ProjectResult,
} from "@/lib/project-service";
import { text } from "@/lib/text";

// Server actions of the Projects area (spec/11). Each one checks its input, lets the service do the
// work and turns the answer into a message.

const invalid: ActionResult = { status: "error", message: text.errors.invalid };

function answer(result: ProjectResult): ActionResult {
  if (result.ok) {
    revalidatePath("/", "layout");
    return { status: "ok" };
  }
  if ("errors" in result) return { status: "error", errors: result.errors };
  return { status: "error", message: text.project.errors[result.code] ?? text.errors.saveFailed };
}

async function run(name: string, work: (actorId: number) => Promise<ProjectResult>): Promise<ActionResult> {
  try {
    const { current } = await whoIsActing();
    return answer(await work(current.id));
  } catch (error) {
    logActionError(name, error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

const optionalText = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Creates an internal project, or an external one for a company with no opportunity. */
export async function createProjectAction(raw: unknown): Promise<CreateResult> {
  try {
    const { current } = await whoIsActing();
    const result = await createProject(raw, current.id);
    if (result.ok && result.id !== undefined) {
      revalidatePath("/", "layout");
      return { status: "ok", id: result.id };
    }
    if (!result.ok && "errors" in result) return { status: "error", errors: result.errors };
    return { status: "error", message: text.errors.saveFailed };
  } catch (error) {
    logActionError("createProject", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

export async function setProjectDatesAction(projectId: unknown, start: unknown, end: unknown): Promise<ActionResult> {
  if (!isId(projectId) || typeof start !== "string" || typeof end !== "string") return invalid;
  return run("setProjectDates", (actor) => setProjectDates(projectId, start, end, actor));
}

export async function updateProjectAction(projectId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(projectId) || typeof input !== "object" || input === null) return invalid;
  const raw = input as Record<string, unknown>;
  const leadId = raw.leadId === undefined ? undefined : raw.leadId;
  if (leadId !== undefined && !isId(leadId)) return invalid;
  const name = raw.name === undefined ? undefined : typeof raw.name === "string" ? raw.name : null;
  if (name === null) return invalid;
  return run("updateProject", () => updateProject(projectId, { name, leadId }));
}

export async function suspendProjectAction(projectId: unknown, reason: unknown): Promise<ActionResult> {
  if (!isId(projectId)) return invalid;
  return run("suspendProject", (actor) => suspendProject(projectId, optionalText(reason), actor));
}

export async function resumeProjectAction(projectId: unknown): Promise<ActionResult> {
  if (!isId(projectId)) return invalid;
  return run("resumeProject", (actor) => resumeProject(projectId, actor));
}

export async function completeProjectAction(projectId: unknown): Promise<ActionResult> {
  if (!isId(projectId)) return invalid;
  return run("completeProject", (actor) => completeProject(projectId, actor));
}

export async function cancelProjectAction(projectId: unknown, reason: unknown): Promise<ActionResult> {
  if (!isId(projectId)) return invalid;
  return run("cancelProject", (actor) => cancelProject(projectId, optionalText(reason), actor));
}
