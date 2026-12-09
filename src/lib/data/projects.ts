import "server-only";
import type { HistoryEntry } from "../domain/process-views";
import type { ProjectRow } from "../domain/project-views";
import type { ProjectKind, ProjectStatus } from "../domain/projects";
import type { TimelineEntryType } from "../domain/types";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";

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

function toRow(r: ProjectRecord): ProjectRow {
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
    // Role needs come with the staffing (spec/11 rule 7), which is not built yet.
    roleNeeds: { total: 0, filled: 0 },
  };
}

/** Every project, for the Projects list. */
export async function getProjectRows(): Promise<ProjectRow[]> {
  const db = supabaseServer();
  const records = await fetchAll<ProjectRecord>((from, to) => db.from("projects").select(SELECT).order("id").range(from, to) as unknown as Rows<ProjectRecord>);
  return records.map(toRow);
}

/** One project, or null when it does not exist. */
export async function getProject(id: number): Promise<ProjectRow | null> {
  const { data, error } = await supabaseServer().from("projects").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data as unknown as ProjectRecord) : null;
}

/** The project of an opportunity, or null when it has none. */
export async function getProjectOfOpportunity(opportunityId: number): Promise<ProjectRow | null> {
  const { data, error } = await supabaseServer().from("projects").select(SELECT).eq("opportunity_id", opportunityId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data as unknown as ProjectRecord) : null;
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
  const { count, error } = await supabaseServer()
    .from("processes")
    .select("id", { count: "exact", head: true })
    .eq("opportunity_id", opportunityId)
    .eq("status", "running");
  if (error) throw new Error(error.message);
  // Role needs come with the staffing, which is not built yet.
  return { processRunning: (count ?? 0) > 0, roleNeeds: { total: 0, filled: 0 } };
}
