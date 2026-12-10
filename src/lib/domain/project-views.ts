// What the Projects list shows: the rows, the filters in the URL, and their order (spec/11, Views). Pure functions.
import type { TeamMember } from "./team";
import { compareColumn, compareText, firstParam, oneOf, paginate, parseOwner, parsePage, type Paged, type Params } from "../list-utils";
import { PROJECT_KINDS, PROJECT_STATUSES, type ProjectKind, type ProjectStatus } from "./projects";
import type { IsoDate } from "./types";

/** One project as the list and the page show it. */
export interface ProjectRow {
  id: number;
  name: string;
  kind: ProjectKind;
  status: ProjectStatus;
  statusReason: string | null;
  /** Null for an internal project and for an external one created by hand. */
  opportunityId: number | null;
  companyId: number | null;
  companyName: string | null;
  companyWebsite: string | null;
  leadId: number;
  leadName: string;
  leadInitials: string;
  startDate: IsoDate;
  endDate: IsoDate;
  createdAt: string;
  endedAt: string | null;
  /** Role needs of the project: how many, and how many have an employee. */
  roleNeeds: { total: number; filled: number };
  /** The employees picked on the role needs, each once (spec/14 rule 6). */
  team: TeamMember[];
  /** An employee on this active project is booked above 1.0 FTE during its period (spec/11 rule 9). */
  overAllocated: boolean;
}

export const PROJECT_TABS = PROJECT_STATUSES;
export type ProjectTab = ProjectStatus;
export const PROJECT_SORT_KEYS = ["name", "kind", "period", "lead"] as const;
export type ProjectSortKey = (typeof PROJECT_SORT_KEYS)[number];

export interface ProjectQuery {
  tab: ProjectTab;
  kind: ProjectKind | null;
  /** A user id, or null for every lead. */
  lead: number | null;
  sort: ProjectSortKey | null;
  dir: "asc" | "desc";
  page: number;
}

/** Without parameters the list shows the active projects of every kind and lead. */
export function parseProjectQuery(params: Params, userIds: number[]): ProjectQuery {
  return {
    tab: oneOf(firstParam(params.tab), PROJECT_TABS) ?? "active",
    kind: oneOf(firstParam(params.kind), PROJECT_KINDS),
    lead: parseOwner(params.lead, userIds),
    sort: oneOf(firstParam(params.sort), PROJECT_SORT_KEYS),
    dir: firstParam(params.dir) === "desc" ? "desc" : "asc",
    page: parsePage(params.page),
  };
}

export function serializeProjectQuery(query: ProjectQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.tab !== "active") params.set("tab", query.tab);
  if (query.kind) params.set("kind", query.kind);
  if (query.lead !== null) params.set("lead", String(query.lead));
  if (query.sort) {
    params.set("sort", query.sort);
    if (query.dir === "desc") params.set("dir", "desc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

const byEndDate = (a: ProjectRow, b: ProjectRow) => (a.endDate < b.endDate ? -1 : a.endDate > b.endDate ? 1 : compareText(a.name, b.name) || a.id - b.id);
const byLatestEnd = (a: ProjectRow, b: ProjectRow) => (b.endedAt ?? b.createdAt).localeCompare(a.endedAt ?? a.createdAt) || a.id - b.id;

/** Filters, orders and pages the projects. Active: the end date, the soonest first. The others: the most recently ended. */
export function queryProjects(rows: ProjectRow[], query: ProjectQuery): Paged<ProjectRow> {
  const filtered = rows.filter((r) => r.status === query.tab && (query.kind === null || r.kind === query.kind) && (query.lead === null || r.leadId === query.lead));
  const defaultOrder = query.tab === "active" ? byEndDate : byLatestEnd;
  const value: Record<ProjectSortKey, (r: ProjectRow) => string | number | null> = {
    name: (r) => r.name,
    kind: (r) => r.kind,
    period: (r) => r.startDate,
    lead: (r) => r.leadName,
  };
  const order = query.sort ? compareColumn(value[query.sort], query.dir, defaultOrder) : defaultOrder;
  return paginate([...filtered].sort(order), query.page);
}
