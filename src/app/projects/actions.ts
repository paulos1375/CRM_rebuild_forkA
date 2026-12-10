"use server";

import { revalidatePath } from "next/cache";
import { whoIsActing, type ActionResult } from "@/app/action-support";
import type { CreateResult } from "@/lib/create-result";
import { getProject } from "@/lib/data/projects";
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

/**
 * Changes one field of a project, the way the pencil next to a value does: name, lead_id, start_date or
 * end_date. A date is changed together with the other one, which is read here, so the pair stays valid.
 */
export async function updateProjectFieldAction(projectId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(projectId) || typeof input !== "object" || input === null || Array.isArray(input)) return invalid;
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length !== 1) return invalid;
  const [key, value] = entries[0];
  if (key === "name" && typeof value === "string") return run("updateProjectField", () => updateProject(projectId, { name: value }));
  if (key === "lead_id" && isId(value)) return run("updateProjectField", () => updateProject(projectId, { leadId: value }));
  if ((key === "start_date" || key === "end_date") && typeof value === "string") {
    return run("updateProjectField", async (actor) => {
      const project = await getProject(projectId);
      if (!project) return { ok: false, code: "not_found" };
      return setProjectDates(projectId, key === "start_date" ? value : project.startDate, key === "end_date" ? value : project.endDate, actor);
    });
  }
  return invalid;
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
