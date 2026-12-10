// Projects: the work that follows a win, and its status rules (spec/11). Pure functions.
// They plan what happens and which timeline entries belong to it; the data layer stores the plan.
import { formatDate } from "../format";
import { isValidIsoDate } from "./dates";
import { isId } from "./ids";
import type { IsoDate, TimelineEntryType } from "./types";
import { validateFreeText, validateName, type FieldError } from "./validation";

export const PROJECT_KINDS = ["external", "internal"] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];
export const PROJECT_STATUSES = ["active", "suspended", "completed", "cancelled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** What the rules need to know about a project. */
export interface ProjectState {
  kind: ProjectKind;
  status: ProjectStatus;
  /** An external project created by a win has an opportunity; the other projects have none. */
  hasOpportunity: boolean;
  startDate: IsoDate;
  endDate: IsoDate;
}

export interface ProjectEntry {
  entry_type: TimelineEntryType;
  detail: string;
}

export type ProjectPlanError =
  | "project_not_active"
  | "project_not_suspended"
  | "project_closed"
  | "has_opportunity"
  | "opportunity_not_won"
  | "reason_required"
  | "text_too_long"
  | "unchanged"
  | "invalid_date"
  | "end_before_start"
  | "required"
  | "too_long";

type Failed = { ok: false; code: ProjectPlanError };
export type ProjectPlan<T> = ({ ok: true } & T) | Failed;

const fail = (code: ProjectPlanError): Failed => ({ ok: false, code });

/** The reason recorded when an opportunity leaves Won and its project is suspended (spec/11 rule 5). */
export const SUSPENDED_BY_LEAVING_WON = "Opportunity no longer won";

export const projectCreatedDetail = (name: string) => `Project created: "${name}"`;
export const projectResumedByWinDetail = "Project resumed: the opportunity is won again";
export const projectSuspendedByLeavingWonDetail = `Project suspended. Reason: ${SUSPENDED_BY_LEAVING_WON}`;

export interface NewProject {
  kind: ProjectKind;
  name: string;
  /** Only an external project has a company. */
  companyId: number | null;
  leadId: number;
  startDate: IsoDate;
  endDate: IsoDate;
}

const isObject = (raw: unknown): raw is Record<string, unknown> => typeof raw === "object" && raw !== null && !Array.isArray(raw);

/**
 * The values for a project created by hand: an internal project, or an external one for a company
 * with no opportunity (spec/11 rules 3 and 4). The lead starts as the current user.
 */
export function sanitizeNewProject(raw: unknown, currentUserId: number): { values?: NewProject; errors: FieldError[] } {
  const input = isObject(raw) ? raw : {};
  const errors: FieldError[] = [];

  const kind = (PROJECT_KINDS as readonly unknown[]).includes(input.kind) ? (input.kind as ProjectKind) : null;
  if (kind === null) errors.push({ field: "kind", code: input.kind === undefined || input.kind === null || input.kind === "" ? "required" : "invalid" });

  let name = "";
  if (typeof input.name !== "string") errors.push({ field: "name", code: "required" });
  else {
    const clean = validateName(input.name);
    if (clean.ok) name = clean.value;
    else errors.push({ field: "name", code: clean.code });
  }

  let companyId: number | null = null;
  if (kind === "external") {
    if (input.companyId === undefined || input.companyId === null) errors.push({ field: "company_id", code: "required" });
    else if (!isId(input.companyId)) errors.push({ field: "company_id", code: "invalid" });
    else companyId = input.companyId;
  }

  let leadId = currentUserId;
  if (input.leadId !== undefined && input.leadId !== null) {
    if (isId(input.leadId)) leadId = input.leadId;
    else errors.push({ field: "lead_id", code: "invalid" });
  }

  const date = (value: unknown, field: string): IsoDate | null => {
    if (typeof value !== "string" || value === "") {
      errors.push({ field, code: "required" });
      return null;
    }
    if (!isValidIsoDate(value)) {
      errors.push({ field, code: "invalid_date" });
      return null;
    }
    return value;
  };
  const startDate = date(input.startDate, "start_date");
  const endDate = date(input.endDate, "end_date");
  if (startDate && endDate && endDate < startDate) errors.push({ field: "end_date", code: "end_before_start" });

  if (errors.length > 0 || kind === null || startDate === null || endDate === null) return { errors };
  return { values: { kind, name, companyId, leadId, startDate, endDate }, errors };
}

const period = (start: IsoDate, end: IsoDate) => `${formatDate(start)} to ${formatDate(end)}`;

/** Changing the delivery period of an active project (spec/11 rule 6). */
export function planProjectDates(project: ProjectState, start: string, end: string): ProjectPlan<{ entry: ProjectEntry }> {
  if (project.status !== "active") return fail("project_not_active");
  if (!isValidIsoDate(start) || !isValidIsoDate(end)) return fail("invalid_date");
  if (end < start) return fail("end_before_start");
  if (start === project.startDate && end === project.endDate) return fail("unchanged");
  return {
    ok: true,
    entry: {
      entry_type: "project_dates_changed",
      detail: `Delivery period changed from ${period(project.startDate, project.endDate)} to ${period(start, end)}`,
    },
  };
}

/** Renaming a project and changing its lead. Allowed while it is active or suspended. */
export function planProjectUpdate(
  project: ProjectState,
  input: { name?: string; leadId?: number },
): ProjectPlan<{ fields: { name?: string; lead_id?: number } }> {
  if (project.status === "completed" || project.status === "cancelled") return fail("project_closed");
  const fields: { name?: string; lead_id?: number } = {};
  if (input.name !== undefined) {
    const clean = validateName(input.name);
    if (!clean.ok) return fail(clean.code);
    fields.name = clean.value;
  }
  if (input.leadId !== undefined) fields.lead_id = input.leadId;
  if (Object.keys(fields).length === 0) return fail("unchanged");
  return { ok: true, fields };
}

function cleanReason(reason: string | null | undefined): { ok: true; value: string } | Failed {
  if (!validateFreeText(reason).ok) return fail("text_too_long");
  const value = (reason ?? "").trim();
  return value === "" ? fail("reason_required") : { ok: true, value };
}

/** Suspending an active project by hand, with a reason (spec/11 rule 5). */
export function planSuspend(project: ProjectState, reason: string | null | undefined): ProjectPlan<{ reason: string; entry: ProjectEntry }> {
  if (project.status !== "active") return fail("project_not_active");
  const clean = cleanReason(reason);
  if (!clean.ok) return clean;
  return { ok: true, reason: clean.value, entry: { entry_type: "project_suspended", detail: `Project suspended. Reason: ${clean.value}` } };
}

/**
 * Resuming a suspended project. A project with an opportunity can only resume while that opportunity
 * is Won, because winning again is what brings it back.
 */
export function planResume(project: ProjectState, opportunityIsWon: boolean): ProjectPlan<{ entry: ProjectEntry }> {
  if (project.status !== "suspended") return fail("project_not_suspended");
  if (project.hasOpportunity && !opportunityIsWon) return fail("opportunity_not_won");
  return { ok: true, entry: { entry_type: "project_resumed", detail: "Project resumed" } };
}

/** Completing an active project. This is final. */
export function planComplete(project: ProjectState): ProjectPlan<{ entry: ProjectEntry }> {
  if (project.status !== "active") return fail("project_not_active");
  return { ok: true, entry: { entry_type: "project_completed", detail: "Project completed" } };
}

/** Cancelling a project that has no opportunity, with a reason. This is final. */
export function planCancelProject(project: ProjectState, reason: string | null | undefined): ProjectPlan<{ reason: string; entry: ProjectEntry }> {
  if (project.hasOpportunity) return fail("has_opportunity");
  if (project.status === "completed" || project.status === "cancelled") return fail("project_closed");
  const clean = cleanReason(reason);
  if (!clean.ok) return clean;
  return { ok: true, reason: clean.value, entry: { entry_type: "project_cancelled", detail: `Project cancelled. Reason: ${clean.value}` } };
}

/** An active project whose end date has passed gets the "Past end date" hint. Nothing completes it. */
export function pastEndDate(project: Pick<ProjectState, "status" | "endDate">, today: IsoDate): boolean {
  return project.status === "active" && project.endDate < today;
}

/**
 * The confirmation text for moving a Won opportunity to another stage, or null when nothing needs
 * asking: no running process and no role needs (spec/11 rule 5).
 */
export function leavingWonImpact(input: { processRunning: boolean; roleNeeds: { total: number; filled: number } }): string | null {
  const { processRunning, roleNeeds } = input;
  if (!processRunning && roleNeeds.total === 0) return null;
  let message = `Moving this opportunity out of Won will suspend the project${processRunning ? " and cancel the running project start process" : ""}.`;
  if (roleNeeds.total > 0) {
    message += ` The project has ${roleNeeds.total} role ${roleNeeds.total === 1 ? "need" : "needs"} (${roleNeeds.filled} filled), which stop counting for the load.`;
  }
  return message;
}
