"use server";

import { revalidatePath } from "next/cache";
import { whoIsActing, type ActionResult } from "@/app/action-support";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { addRoleNeed, pickEmployee, removeRoleNeed, updateRoleNeed, type StaffingResult } from "@/lib/staffing-service";
import { text } from "@/lib/text";

// Server actions of staffing (spec/11 rules 7 to 9). Each one checks its ids, lets the service do the
// work and turns the answer into a message.

const invalid: ActionResult = { status: "error", message: text.errors.invalid };

function answer(result: StaffingResult): ActionResult {
  if (result.ok) {
    revalidatePath("/", "layout");
    return { status: "ok" };
  }
  if ("errors" in result) return { status: "error", errors: result.errors };
  return { status: "error", message: text.staffing.errors[result.code] ?? text.errors.saveFailed };
}

async function run(name: string, work: (actorId: number) => Promise<StaffingResult>): Promise<ActionResult> {
  try {
    const { current } = await whoIsActing();
    return answer(await work(current.id));
  } catch (error) {
    logActionError(name, error);
    return { status: "error", message: text.errors.saveFailed };
  }
}

/** Adds a role need: { fte, items: [{ itemId, minimum }] }. */
export async function addRoleNeedAction(projectId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(projectId)) return invalid;
  return run("addRoleNeed", (actor) => addRoleNeed(projectId, input, actor));
}

/** Changes a role need: the same input as adding one. */
export async function updateRoleNeedAction(projectId: unknown, roleNeedId: unknown, input: unknown): Promise<ActionResult> {
  if (!isId(projectId) || !isId(roleNeedId)) return invalid;
  return run("updateRoleNeed", (actor) => updateRoleNeed(projectId, roleNeedId, input, actor));
}

export async function removeRoleNeedAction(projectId: unknown, roleNeedId: unknown): Promise<ActionResult> {
  if (!isId(projectId) || !isId(roleNeedId)) return invalid;
  return run("removeRoleNeed", (actor) => removeRoleNeed(projectId, roleNeedId, actor));
}

/** Picks an employee for a role need, or empties it when employeeId is null. */
export async function pickEmployeeAction(projectId: unknown, roleNeedId: unknown, employeeId: unknown): Promise<ActionResult> {
  if (!isId(projectId) || !isId(roleNeedId)) return invalid;
  if (employeeId !== null && !isId(employeeId)) return invalid;
  return run("pickEmployee", (actor) => pickEmployee(projectId, roleNeedId, employeeId, actor));
}
