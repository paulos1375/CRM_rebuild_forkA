import { teamOf, type TeamMember } from "../domain/team";
import "server-only";
import { overAllocated, type Booking } from "../domain/staffing";
import type { RequiredItem } from "../domain/skills";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";

// Reads for staffing (spec/11 rules 7 to 9). The writes are in src/lib/staffing-service.ts.

type Rows<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

export interface RoleNeedRow {
  id: number;
  projectId: number;
  fte: number;
  employeeId: number | null;
  items: RequiredItem[];
}

interface RoleNeedRecord {
  id: number;
  project_id: number;
  fte: number | string;
  employee_id: number | null;
  items: { item_id: number; minimum: number }[];
}

const SELECT = "id, project_id, fte, employee_id, items:role_need_items(item_id, minimum)";

const toRow = (r: RoleNeedRecord): RoleNeedRow => ({
  id: r.id,
  projectId: r.project_id,
  fte: Number(r.fte),
  employeeId: r.employee_id,
  items: [...r.items].sort((a, b) => a.item_id - b.item_id).map((i) => ({ itemId: i.item_id, minimum: i.minimum })),
});

/** The role needs of one project, in the order they were added. */
export async function getRoleNeeds(projectId: number): Promise<RoleNeedRow[]> {
  const { data, error } = await supabaseServer().from("role_needs").select(SELECT).eq("project_id", projectId).order("id");
  if (error) throw new Error(error.message);
  return (data as unknown as RoleNeedRecord[]).map(toRow);
}

/** One role need, or null when it does not exist. */
export async function getRoleNeed(id: number): Promise<RoleNeedRow | null> {
  const { data, error } = await supabaseServer().from("role_needs").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data as unknown as RoleNeedRecord) : null;
}

interface TeamRecord {
  project_id: number;
  employee: { id: number; name: string; active: boolean; picture_key: string | null } | null;
}

const toMember = (e: NonNullable<TeamRecord["employee"]>): TeamMember => ({ id: e.id, name: e.name, active: e.active, pictureKey: e.picture_key });

/** The team of every project that has one (spec/14 rule 6), by project id: the picked employees, each once, in role need order. */
export async function getTeams(): Promise<Map<number, TeamMember[]>> {
  const db = supabaseServer();
  const rows = await fetchAll<TeamRecord>(
    (from, to) =>
      db.from("role_needs").select("project_id, employee:employees(id, name, active, picture_key)").order("id").range(from, to) as unknown as Rows<TeamRecord>,
  );
  const byProject = new Map<number, TeamRecord[]>();
  for (const r of rows) byProject.set(r.project_id, [...(byProject.get(r.project_id) ?? []), r]);
  return new Map([...byProject].map(([projectId, needs]) => [projectId, teamOf(needs.map((n) => ({ employee: n.employee ? toMember(n.employee) : null })))]));
}

/** How many role needs each project has and how many of them have an employee, by project id. */
export async function getRoleNeedCounts(): Promise<Map<number, { total: number; filled: number }>> {
  const db = supabaseServer();
  const rows = await fetchAll<{ project_id: number; employee_id: number | null }>(
    (from, to) => db.from("role_needs").select("project_id, employee_id").order("id").range(from, to) as unknown as Rows<{ project_id: number; employee_id: number | null }>,
  );
  const counts = new Map<number, { total: number; filled: number }>();
  for (const r of rows) {
    const c = counts.get(r.project_id) ?? { total: 0, filled: 0 };
    c.total += 1;
    if (r.employee_id !== null) c.filled += 1;
    counts.set(r.project_id, c);
  }
  return counts;
}

/**
 * Every filled role need of an active project, as a booking over that project's delivery period.
 * Only active projects count for the load (spec/11 rule 9).
 */
export async function getBookings(): Promise<(Booking & { projectId: number })[]> {
  const db = supabaseServer();
  type Record = { id: number; project_id: number; fte: number | string; employee_id: number; project: { start_date: string; end_date: string; status: string } };
  const rows = await fetchAll<Record>(
    (from, to) =>
      db
        .from("role_needs")
        .select("id, project_id, fte, employee_id, project:projects!inner(start_date, end_date, status)")
        .not("employee_id", "is", null)
        .eq("project.status", "active")
        .order("id")
        .range(from, to) as unknown as Rows<Record>,
  );
  return rows.map((r) => ({ projectId: r.project_id, roleNeedId: r.id, employeeId: r.employee_id, fte: Number(r.fte), start: r.project.start_date, end: r.project.end_date }));
}

/** The ids of the active projects that have an employee booked above 1.0 FTE during the project's period. */
export async function getOverAllocatedProjectIds(): Promise<Set<number>> {
  const bookings = await getBookings();
  const ids = new Set<number>();
  for (const b of bookings) {
    if (!ids.has(b.projectId) && overAllocated(bookings, b.employeeId, { start: b.start, end: b.end })) ids.add(b.projectId);
  }
  return ids;
}

export interface EmployeeProject {
  roleNeedId: number;
  projectId: number;
  projectName: string;
  kind: "external" | "internal";
  fte: number;
  start: string;
  end: string;
  items: RequiredItem[];
}

/** The active projects an employee works on, by end date: one line per role need they fill. */
export async function getEmployeeProjects(employeeId: number): Promise<EmployeeProject[]> {
  type Record = {
    id: number;
    project_id: number;
    fte: number | string;
    items: { item_id: number; minimum: number }[];
    project: { name: string; kind: "external" | "internal"; start_date: string; end_date: string };
  };
  const { data, error } = await supabaseServer()
    .from("role_needs")
    .select("id, project_id, fte, items:role_need_items(item_id, minimum), project:projects!inner(name, kind, start_date, end_date, status)")
    .eq("employee_id", employeeId)
    .eq("project.status", "active");
  if (error) throw new Error(error.message);
  return (data as unknown as Record[])
    .map((r) => ({
      roleNeedId: r.id,
      projectId: r.project_id,
      projectName: r.project.name,
      kind: r.project.kind,
      fte: Number(r.fte),
      start: r.project.start_date,
      end: r.project.end_date,
      items: [...r.items].sort((a, b) => a.item_id - b.item_id).map((i) => ({ itemId: i.item_id, minimum: i.minimum })),
    }))
    .sort((a, b) => a.end.localeCompare(b.end) || a.projectName.localeCompare(b.projectName) || a.roleNeedId - b.roleNeedId);
}
