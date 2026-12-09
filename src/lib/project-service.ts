import "server-only";
import { getCompanyRef } from "./data/record-writes";
import { getProject } from "./data/projects";
import { getUsers } from "./data/users";
import {
  planCancelProject,
  planComplete,
  planProjectDates,
  planProjectUpdate,
  planResume,
  planSuspend,
  projectCreatedDetail,
  sanitizeNewProject,
  type ProjectPlanError,
  type ProjectState,
} from "./domain/projects";
import type { ProjectRow } from "./domain/project-views";
import { isUsableCompany } from "./domain/relations";
import type { FieldError } from "./domain/validation";
import { supabaseServer } from "./supabase/server";

// The writes of projects (spec/11). Each one reads the state, lets a pure function in
// src/lib/domain/projects.ts plan it, and stores the plan with one Postgres function that checks the
// state again under a lock, so two people acting at once cannot both succeed.

export type ProjectErrorCode = ProjectPlanError | "not_found" | "state_changed" | "invalid";
export type ProjectResult = { ok: true; id?: number } | { ok: false; code: ProjectErrorCode } | { ok: false; errors: FieldError[] };

const rpc = (name: string, args: Record<string, unknown>) => supabaseServer().rpc(name, args);

const GUARDS: Record<string, ProjectErrorCode> = {
  project_not_found: "not_found",
  project_wrong_status: "state_changed",
  opportunity_not_won: "opportunity_not_won",
};

/** A guard that failed is a code, anything else is a real error. */
function outcome(error: { message: string } | null, id?: number): ProjectResult {
  if (!error) return { ok: true, id };
  const code = GUARDS[error.message];
  if (code) return { ok: false, code };
  throw new Error(error.message);
}

export const stateOf = (p: ProjectRow): ProjectState => ({
  kind: p.kind,
  status: p.status,
  hasOpportunity: p.opportunityId !== null,
  startDate: p.startDate,
  endDate: p.endDate,
});

/** Creates an internal project, or an external one for a company with no opportunity (spec/11 rules 3 and 4). */
export async function createProject(raw: unknown, actorId: number): Promise<ProjectResult> {
  const { values, errors } = sanitizeNewProject(raw, actorId);
  if (!values) return { ok: false, errors };
  if (!(await getUsers()).some((u) => u.id === values.leadId)) return { ok: false, errors: [{ field: "lead_id", code: "invalid" }] };
  if (values.companyId !== null && !isUsableCompany(await getCompanyRef(values.companyId))) {
    return { ok: false, errors: [{ field: "company_id", code: "invalid" }] };
  }
  const { data, error } = await rpc("create_project", {
    p_kind: values.kind,
    p_name: values.name,
    p_company_id: values.companyId,
    p_lead_id: values.leadId,
    p_start: values.startDate,
    p_end: values.endDate,
    p_actor: actorId,
    p_entries: [{ entry_type: "project_created", detail: projectCreatedDetail(values.name) }],
  });
  return outcome(error, data as number);
}

export async function setProjectDates(projectId: number, start: string, end: string, actorId: number): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  const plan = planProjectDates(stateOf(project), start, end);
  if (!plan.ok) return { ok: false, code: plan.code };
  return outcome((await rpc("update_project_dates", { p_project_id: projectId, p_start: start, p_end: end, p_actor: actorId, p_entries: [plan.entry] })).error);
}

/** Renames a project and changes its lead. */
export async function updateProject(projectId: number, input: { name?: string; leadId?: number }): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  if (input.leadId !== undefined && !(await getUsers()).some((u) => u.id === input.leadId)) return { ok: false, code: "invalid" };
  const plan = planProjectUpdate(stateOf(project), input);
  if (!plan.ok) return { ok: false, code: plan.code };
  return outcome((await rpc("update_project", { p_project_id: projectId, p_fields: plan.fields })).error);
}

async function changeStatus(project: ProjectRow, to: string, reason: string | null, entry: unknown, actorId: number): Promise<ProjectResult> {
  return outcome(
    (await rpc("change_project_status", { p_project_id: project.id, p_from: project.status, p_to: to, p_reason: reason, p_actor: actorId, p_entries: [entry] })).error,
  );
}

export async function suspendProject(projectId: number, reason: string | null | undefined, actorId: number): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  const plan = planSuspend(stateOf(project), reason);
  if (!plan.ok) return { ok: false, code: plan.code };
  return changeStatus(project, "suspended", plan.reason, plan.entry, actorId);
}

export async function resumeProject(projectId: number, actorId: number): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  let opportunityIsWon = true;
  if (project.opportunityId !== null) {
    const { data, error } = await supabaseServer().from("opportunities").select("stage").eq("id", project.opportunityId).maybeSingle();
    if (error) throw new Error(error.message);
    opportunityIsWon = data?.stage === "won";
  }
  const plan = planResume(stateOf(project), opportunityIsWon);
  if (!plan.ok) return { ok: false, code: plan.code };
  return changeStatus(project, "active", null, plan.entry, actorId);
}

export async function completeProject(projectId: number, actorId: number): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  const plan = planComplete(stateOf(project));
  if (!plan.ok) return { ok: false, code: plan.code };
  return changeStatus(project, "completed", null, plan.entry, actorId);
}

export async function cancelProject(projectId: number, reason: string | null | undefined, actorId: number): Promise<ProjectResult> {
  const project = await getProject(projectId);
  if (!project) return { ok: false, code: "not_found" };
  const plan = planCancelProject(stateOf(project), reason);
  if (!plan.ok) return { ok: false, code: plan.code };
  return changeStatus(project, "cancelled", plan.reason, plan.entry, actorId);
}
