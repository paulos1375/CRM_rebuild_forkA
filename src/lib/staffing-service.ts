import "server-only";
import { getProject } from "./data/projects";
import { getItemRows } from "./data/skills";
import { getEmployee } from "./data/skills";
import { getRoleNeed } from "./data/staffing";
import { stateOf } from "./project-service";
import { planAddRoleNeed, planPick, planRemoveRoleNeed, planUpdateRoleNeed, type StaffingPlanError } from "./domain/staffing";
import type { FieldError } from "./domain/validation";
import { supabaseServer } from "./supabase/server";

// The writes of staffing (spec/11 rules 7 to 9). Each one reads the state, lets a pure function in
// src/lib/domain/staffing.ts plan it, and stores the plan with one Postgres function that checks the
// project (and, for a pick, the employee we saw) again under a lock.

export type StaffingErrorCode = StaffingPlanError | "not_found" | "state_changed" | "invalid";
export type StaffingResult = { ok: true; id?: number } | { ok: false; code: StaffingErrorCode } | { ok: false; errors: FieldError[] };

const GUARDS: Record<string, StaffingErrorCode> = {
  project_not_found: "not_found",
  role_need_not_found: "not_found",
  project_wrong_status: "state_changed",
  role_need_changed: "state_changed",
};

const rpc = (name: string, args: Record<string, unknown>) => supabaseServer().rpc(name, args);

/** A guard that failed is a code, anything else is a real error. */
function outcome(error: { message: string } | null, id?: number): StaffingResult {
  if (!error) return { ok: true, id };
  const code = GUARDS[error.message];
  if (code) return { ok: false, code };
  throw new Error(error.message);
}

const itemPayload = (items: { itemId: number; minimum: number }[]) => items.map((i) => ({ item_id: i.itemId, minimum: i.minimum }));

/** The failure of a plan, as the result of the service. */
function failed(plan: { ok: false; code: StaffingPlanError } | { ok: false; errors: FieldError[] }): StaffingResult {
  return "errors" in plan ? { ok: false, errors: plan.errors } : { ok: false, code: plan.code };
}

export async function addRoleNeed(projectId: number, raw: unknown, actorId: number): Promise<StaffingResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  const plan = planAddRoleNeed(stateOf(project), raw, await getItemRows());
  if (!plan.ok) return failed(plan);
  const { data, error } = await rpc("add_role_need", {
    p_project_id: projectId,
    p_fte: plan.values.fte,
    p_items: itemPayload(plan.values.items),
    p_actor: actorId,
    p_entries: [plan.entry],
  });
  return outcome(error, data as number);
}

export async function updateRoleNeed(projectId: number, roleNeedId: number, raw: unknown, actorId: number): Promise<StaffingResult> {
  const [project, need] = await Promise.all([getProject(projectId), getRoleNeed(roleNeedId)]);
  if (!project || !need || need.projectId !== projectId) return { ok: false, code: "not_found" };
  const plan = planUpdateRoleNeed(stateOf(project), raw, await getItemRows(), need.items.map((i) => i.itemId), { fte: need.fte, items: need.items });
  if (!plan.ok) return failed(plan);
  return outcome(
    (
      await rpc("update_role_need", {
        p_project_id: projectId,
        p_role_need_id: roleNeedId,
        p_fte: plan.values.fte,
        p_items: itemPayload(plan.values.items),
        p_actor: actorId,
        p_entries: [plan.entry],
      })
    ).error,
  );
}

export async function removeRoleNeed(projectId: number, roleNeedId: number, actorId: number): Promise<StaffingResult> {
  const [project, need] = await Promise.all([getProject(projectId), getRoleNeed(roleNeedId)]);
  if (!project || !need || need.projectId !== projectId) return { ok: false, code: "not_found" };
  const plan = planRemoveRoleNeed(stateOf(project), { fte: need.fte, items: need.items }, await getItemRows());
  if (!plan.ok) return failed(plan);
  return outcome((await rpc("remove_role_need", { p_project_id: projectId, p_role_need_id: roleNeedId, p_actor: actorId, p_entries: [plan.entry] })).error);
}

/** Fills a role need with an employee, or empties it when employeeId is null. */
export async function pickEmployee(projectId: number, roleNeedId: number, employeeId: number | null, actorId: number): Promise<StaffingResult> {
  const [project, need] = await Promise.all([getProject(projectId), getRoleNeed(roleNeedId)]);
  if (!project || !need || need.projectId !== projectId) return { ok: false, code: "not_found" };
  const [picked, current, items] = await Promise.all([
    employeeId === null ? null : getEmployee(employeeId),
    need.employeeId === null ? null : getEmployee(need.employeeId),
    getItemRows(),
  ]);
  if (employeeId !== null && !picked) return { ok: false, code: "invalid" };
  const plan = planPick(stateOf(project), { fte: need.fte, items: need.items }, items, picked, current);
  if (!plan.ok) return failed(plan);
  return outcome(
    (
      await rpc("set_role_need_employee", {
        p_project_id: projectId,
        p_role_need_id: roleNeedId,
        p_employee_id: plan.employeeId,
        p_expected_employee_id: need.employeeId,
        p_actor: actorId,
        p_entries: [plan.entry],
      })
    ).error,
  );
}
