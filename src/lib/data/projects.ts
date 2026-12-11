import "server-only";
import type { HistoryEntry } from "../domain/process-views";
import type { ProjectRow } from "../domain/project-views";
import type { ProjectKind, ProjectStatus } from "../domain/projects";
import type { TimelineEntryType } from "../domain/types";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";
import { teamOf, type TeamMember } from "../domain/team";
import { getOverAllocatedProjectIds, getRoleNeedCounts, getTeams } from "./staffing";

// Reads for projects (spec/11). The writes are in src/lib/project-service.ts.

type Rows<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

interface ProjectRecord {
  id: number;
  name: string;
  kind: ProjectKind;
  status: ProjectStatus;
  status_reason: string | null;
  opportunity_id: number | null;
  company_id: number | null;
  lead_id: number;
  start_date: string;
  end_date: string;
  created_at: string;
  ended_at: string | null;
  company: { name: string; website: string | null } | null;
  lead: { name: string; initials: string };
}

const SELECT = `id, name, kind, status, status_reason, opportunity_id, company_id, lead_id, start_date, end_date, created_at, ended_at,
  company:companies(name, website),
  lead:app_users!projects_lead_id_fkey(name, initials)`;

const NO_ROLE_NEEDS = { total: 0, filled: 0 };

function toRow(r: ProjectRecord, roleNeeds = NO_ROLE_NEEDS, overAllocated = false, team: TeamMember[] = []): ProjectRow {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    status: r.status,
    statusReason: r.status_reason,
    opportunityId: r.opportunity_id,
    companyId: r.company_id,
    companyName: r.company?.name ?? null,
    companyWebsite: r.company?.website ?? null,
    leadId: r.lead_id,
    leadName: r.lead.name,
    leadInitials: r.lead.initials,
    startDate: r.start_date,
    endDate: r.end_date,
    createdAt: r.created_at,
    endedAt: r.ended_at,
    roleNeeds,
    team,
    overAllocated,
  };
}

async function withCounts(record: ProjectRecord): Promise<ProjectRow> {
  const { data, error } = await supabaseServer()
    .from("role_needs")
    .select("employee_id, employee:employees(id, name, active, picture_key)")
    .eq("project_id", record.id)
    .order("id");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as { employee_id: number | null; employee: { id: number; name: string; active: boolean; picture_key: string | null } | null }[];
  const team = teamOf(rows.map((r) => ({ employee: r.employee ? { id: r.employee.id, name: r.employee.name, active: r.employee.active, pictureKey: r.employee.picture_key } : null })));
  return toRow(record, { total: rows.length, filled: rows.filter((r) => r.employee_id !== null).length }, (await getOverAllocatedProjectIds()).has(record.id), team);
}

/** Every project, for the Projects list. */
export async function getProjectRows(): Promise<ProjectRow[]> {
  const db = supabaseServer();
  const [records, counts, over, teams] = await Promise.all([
    fetchAll<ProjectRecord>((from, to) => db.from("projects").select(SELECT).order("id").range(from, to) as unknown as Rows<ProjectRecord>),
    getRoleNeedCounts(),
    getOverAllocatedProjectIds(),
    getTeams(),
  ]);
  return records.map((r) => toRow(r, counts.get(r.id), over.has(r.id), teams.get(r.id)));
}

/** One project, or null when it does not exist. */
export async function getProject(id: number): Promise<ProjectRow | null> {
  const { data, error } = await supabaseServer().from("projects").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? withCounts(data as unknown as ProjectRecord) : null;
}

/** The project of an opportunity, or null when it has none. */
export async function getProjectOfOpportunity(opportunityId: number): Promise<ProjectRow | null> {
  const { data, error } = await supabaseServer().from("projects").select(SELECT).eq("opportunity_id", opportunityId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? withCounts(data as unknown as ProjectRecord) : null;
}

/** The timeline of one project, newest first. */
export async function getProjectTimeline(projectId: number): Promise<(HistoryEntry & { id: number })[]> {
  const { data, error } = await supabaseServer()
    .from("timeline_entries")
    .select("id, entry_type, detail, created_at, actor:app_users(name)")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((e) => {
    const row = e as unknown as { id: number; entry_type: TimelineEntryType; detail: string | null; created_at: string; actor: { name: string } | null };
    return { id: row.id, entry_type: row.entry_type, detail: row.detail, created_at: row.created_at, actor_name: row.actor?.name ?? null };
  });
}

/** What moving an opportunity out of Won would affect: a running process and the role needs of its project. */
export async function getLeavingWonImpact(opportunityId: number): Promise<{ processRunning: boolean; roleNeeds: { total: number; filled: number } }> {
  const db = supabaseServer();
  const [running, project] = await Promise.all([
    db.from("processes").select("id", { count: "exact", head: true }).eq("opportunity_id", opportunityId).eq("status", "running"),
    db.from("projects").select("id").eq("opportunity_id", opportunityId).maybeSingle(),
  ]);
  if (running.error) throw new Error(running.error.message);
  if (project.error) throw new Error(project.error.message);
  let roleNeeds = { total: 0, filled: 0 };
  if (project.data) {
    const needs = await db.from("role_needs").select("employee_id").eq("project_id", project.data.id);
    if (needs.error) throw new Error(needs.error.message);
    const rows = needs.data ?? [];
    roleNeeds = { total: rows.length, filled: rows.filter((r) => r.employee_id !== null).length };
  }
  return { processRunning: (running.count ?? 0) > 0, roleNeeds };
}
