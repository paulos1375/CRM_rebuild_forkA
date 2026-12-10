// What the process screens show: overview rows, the filter state in the URL, My tasks groups
// and the History of a process (spec/08, Views). Pure functions.
import { compareColumn, compareText, firstParam, oneOf, paginate, parsePage, type Paged, type Params } from "../list-utils";
import { toAmsterdamDate } from "./dates";
import {
  addDays,
  daysOverdue,
  isOverdue,
  ALL_STAGES,
  PROCESS_TYPES,
  stagesOf,
  stageCompletedDetail,
  type ProcessStage,
  type ProcessType,
  type ProcessStatus,
  type ProcessTask,
} from "./processes";
import type { IsoDate, TimelineEntryType } from "./types";

type TaskLine = Pick<ProcessTask, "id" | "stage" | "title" | "mandatory" | "status" | "dueDate">;

/** One process as the overview shows it. */
export interface OverviewRow {
  id: number;
  type: ProcessType;
  opportunityId: number;
  opportunityName: string;
  companyId: number;
  companyName: string;
  companyWebsite: string | null;
  ownerId: number;
  ownerName: string;
  ownerInitials: string;
  status: ProcessStatus;
  stage: ProcessStage;
  escalated: boolean;
  startedAt: string;
  endedAt: string | null;
  tasks: TaskLine[];
}

export interface ProcessSummary {
  /** Mandatory tasks that are done or skipped, out of all mandatory tasks. */
  progress: { done: number; total: number };
  /** The open tasks of the current stage: how many, and the first two titles by due date. */
  openInStage: { count: number; titles: string[] };
  /** The earliest due date of an open task. */
  nextDue: IsoDate | null;
  /** A running process with an open task past its due date. */
  overdue: boolean;
}

const byDue = (a: TaskLine, b: TaskLine) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.id - b.id);

export function summariseProcess(row: OverviewRow, today: IsoDate): ProcessSummary {
  const mandatory = row.tasks.filter((t) => t.mandatory);
  const open = row.tasks.filter((t) => t.status === "open").sort(byDue);
  const inStage = open.filter((t) => t.stage === row.stage);
  return {
    progress: { done: mandatory.filter((t) => t.status !== "open").length, total: mandatory.length },
    openInStage: { count: inStage.length, titles: inStage.slice(0, 2).map((t) => t.title) },
    nextDue: open[0]?.dueDate ?? null,
    overdue: row.status === "running" && open.some((t) => isOverdue(t, today)),
  };
}

export const PROCESS_TABS = ["running", "completed", "cancelled"] as const;
export type ProcessTab = (typeof PROCESS_TABS)[number];
export const PROCESS_SORT_KEYS = ["opportunity", "type", "stage", "next_due", "owner", "started", "ended"] as const;
export type ProcessSortKey = (typeof PROCESS_SORT_KEYS)[number];

export interface ProcessQuery {
  tab: ProcessTab;
  /** A user id, or null for every owner. */
  owner: number | null;
  type: ProcessType | null;
  stage: ProcessStage | null;
  overdue: boolean;
  escalated: boolean;
  sort: ProcessSortKey | null;
  dir: "asc" | "desc";
  page: number;
}

/** Without parameters the list shows the running processes of the current user. `owner=all` shows everyone's. */
export function parseProcessQuery(params: Params, currentUserId: number, userIds: number[]): ProcessQuery {
  const ownerParam = firstParam(params.owner);
  let owner: number | null = currentUserId;
  if (ownerParam === "all") owner = null;
  else if (userIds.includes(Number(ownerParam))) owner = Number(ownerParam);
  const type = oneOf(firstParam(params.type), PROCESS_TYPES);
  // A stage only counts when it belongs to the chosen type.
  const stage = oneOf(firstParam(params.stage), type ? stagesOf(type) : ALL_STAGES);
  return {
    tab: oneOf(firstParam(params.tab), PROCESS_TABS) ?? "running",
    owner,
    type,
    stage,
    overdue: firstParam(params.overdue) === "1",
    escalated: firstParam(params.escalated) === "1",
    sort: oneOf(firstParam(params.sort), PROCESS_SORT_KEYS),
    dir: firstParam(params.dir) === "desc" ? "desc" : "asc",
    page: parsePage(params.page),
  };
}

/** The URL parameters of a list state. The default state has none. */
export function serializeProcessQuery(query: ProcessQuery, currentUserId: number): URLSearchParams {
  const params = new URLSearchParams();
  if (query.tab !== "running") params.set("tab", query.tab);
  if (query.owner === null) params.set("owner", "all");
  else if (query.owner !== currentUserId) params.set("owner", String(query.owner));
  if (query.type) params.set("type", query.type);
  if (query.stage) params.set("stage", query.stage);
  if (query.overdue) params.set("overdue", "1");
  if (query.escalated) params.set("escalated", "1");
  if (query.sort) {
    params.set("sort", query.sort);
    if (query.dir === "desc") params.set("dir", "desc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** Owner, type and stage filters, which the summary line follows as well. */
export function matchesOwnerTypeAndStage(row: OverviewRow, query: Pick<ProcessQuery, "owner" | "type" | "stage">): boolean {
  return (
    (query.owner === null || row.ownerId === query.owner) &&
    (query.type === null || row.type === query.type) &&
    (query.stage === null || row.stage === query.stage)
  );
}

const endedOrder = (a: OverviewRow, b: OverviewRow) => (b.endedAt ?? "").localeCompare(a.endedAt ?? "") || a.id - b.id;

/**
 * Filters, orders and pages the processes. Running: escalated first, then overdue, then by the date of
 * the next due task. Completed and Cancelled: most recently ended first.
 */
export function queryProcesses(rows: OverviewRow[], query: ProcessQuery, today: IsoDate): Paged<OverviewRow> {
  const summaries = new Map(rows.map((r) => [r.id, summariseProcess(r, today)]));
  const filtered = rows.filter(
    (r) =>
      r.status === query.tab &&
      matchesOwnerTypeAndStage(r, query) &&
      (!query.overdue || summaries.get(r.id)!.overdue) &&
      (!query.escalated || r.escalated),
  );

  const runningOrder = (a: OverviewRow, b: OverviewRow) => {
    const sa = summaries.get(a.id)!;
    const sb = summaries.get(b.id)!;
    if (a.escalated !== b.escalated) return a.escalated ? -1 : 1;
    if (sa.overdue !== sb.overdue) return sa.overdue ? -1 : 1;
    if (sa.nextDue !== sb.nextDue) return sa.nextDue === null ? 1 : sb.nextDue === null ? -1 : sa.nextDue < sb.nextDue ? -1 : 1;
    return a.id - b.id;
  };
  const defaultOrder = query.tab === "running" ? runningOrder : endedOrder;

  const value: Record<ProcessSortKey, (r: OverviewRow) => string | number | null> = {
    opportunity: (r) => r.opportunityName,
    type: (r) => PROCESS_TYPES.indexOf(r.type),
    stage: (r) => ALL_STAGES.indexOf(r.stage),
    next_due: (r) => summaries.get(r.id)!.nextDue,
    owner: (r) => r.ownerName,
    started: (r) => Date.parse(r.startedAt),
    ended: (r) => (r.endedAt === null ? null : Date.parse(r.endedAt)),
  };
  const order = query.sort ? compareColumn(value[query.sort], query.dir, defaultOrder) : defaultOrder;
  return paginate([...filtered].sort(order), query.page);
}

/** The first day of the calendar quarter of a date. */
export function quarterStart(date: IsoDate): IsoDate {
  const [year, month] = date.split("-").map(Number);
  const first = Math.floor((month - 1) / 3) * 3 + 1;
  return `${year}-${String(first).padStart(2, "0")}-01`;
}

export interface OverviewSummary {
  running: number;
  /** Running processes per type. */
  runningByType: Record<ProcessType, number>;
  overdue: number;
  escalated: number;
  completedThisQuarter: number;
}

/** The summary line above the overview. Pass the rows that match the owner, type and stage filters. */
export function processSummary(rows: OverviewRow[], today: IsoDate): OverviewSummary {
  const running = rows.filter((r) => r.status === "running");
  const from = quarterStart(today);
  return {
    running: running.length,
    runningByType: Object.fromEntries(PROCESS_TYPES.map((t) => [t, running.filter((r) => r.type === t).length])) as Record<ProcessType, number>,
    overdue: running.filter((r) => summariseProcess(r, today).overdue).length,
    escalated: running.filter((r) => r.escalated).length,
    completedThisQuarter: rows.filter((r) => r.status === "completed" && r.endedAt !== null && toAmsterdamDate(r.endedAt) >= from).length,
  };
}

/** A task in My tasks, with where it belongs. */
export interface MyTaskRow {
  id: number;
  processType: ProcessType;
  title: string;
  stage: ProcessStage;
  /** The key of the template task, null for a task a user added. */
  templateKey: string | null;
  mandatory: boolean;
  dueDate: IsoDate;
  status: "open" | "done" | "skipped";
  closedAt: string | null;
  processId: number;
  opportunityId: number;
  opportunityName: string;
  companyId: number;
  companyName: string;
  companyWebsite: string | null;
}

export interface MyTaskGroups {
  overdue: MyTaskRow[];
  dueToday: MyTaskRow[];
  thisWeek: MyTaskRow[];
  later: MyTaskRow[];
}

const byDueDate = (a: MyTaskRow, b: MyTaskRow) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.id - b.id);

/** Open tasks grouped as Overdue, Due today, This week (until Sunday) and Later, each by due date. */
export function groupMyTasks(rows: MyTaskRow[], today: IsoDate): MyTaskGroups {
  const [y, m, d] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7; // Monday 1 to Sunday 7
  const weekEnd = addDays(today, 7 - weekday);
  const open = rows.filter((r) => r.status === "open").sort(byDueDate);
  return {
    overdue: open.filter((r) => r.dueDate < today),
    dueToday: open.filter((r) => r.dueDate === today),
    thisWeek: open.filter((r) => r.dueDate > today && r.dueDate <= weekEnd),
    later: open.filter((r) => r.dueDate > weekEnd),
  };
}

export const RECENT_DAYS = 14;

/** Tasks done in the last 14 days, newest first. */
export function recentlyDone(rows: MyTaskRow[], today: IsoDate): MyTaskRow[] {
  const from = addDays(today, -RECENT_DAYS);
  return rows
    .filter((r) => r.status === "done" && r.closedAt !== null && toAmsterdamDate(r.closedAt) >= from)
    .sort((a, b) => b.closedAt!.localeCompare(a.closedAt!) || a.id - b.id);
}

/** How many open tasks are overdue, for the count in the navigation. */
export function countOverdue(rows: Pick<MyTaskRow, "status" | "dueDate">[], today: IsoDate): number {
  return rows.filter((r) => isOverdue(r, today)).length;
}

export interface HistoryEntry {
  entry_type: TimelineEntryType;
  detail: string | null;
  created_at: string;
  actor_name: string | null;
}

export interface HistoryTask {
  id: number;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  status: "open" | "done" | "skipped";
  dueDate: IsoDate;
  closedAt: string | null;
  closedByName: string | null;
  closingNote: string | null;
}

export interface HistoryStage {
  stage: ProcessStage;
  startedAt: string | null;
  completedAt: string | null;
  /** Whole days from start to completion, or to now for the current stage. Null when it has not started. */
  days: number | null;
  current: boolean;
  /** A cancelled process ended in this stage. */
  endedHere?: true;
}

export type Timing = { kind: "on_time"; days: number } | { kind: "late"; days: number } | null;

export interface HistoryTaskLine {
  id: number;
  stage: ProcessStage;
  title: string;
  dueDate: IsoDate;
  closedAt: string | null;
  skipped: boolean;
  timing: Timing;
  doneBy: string | null;
  note: string | null;
}

export interface History {
  stages: HistoryStage[];
  tasks: HistoryTaskLine[];
  /** Reassignments, due date and owner changes, added tasks, escalations and cancellation, in time order. */
  events: HistoryEntry[];
}

const EVENT_TYPES: readonly TimelineEntryType[] = [
  "task_reassigned",
  "task_due_date_changed",
  "process_owner_changed",
  "task_added",
  "process_escalated",
  "process_cancelled",
];

/** Whole calendar days from one timestamp to another, in Amsterdam dates. */
function daysBetween(from: string, to: string): number {
  const utc = (iso: string) => {
    const [y, m, d] = toAmsterdamDate(iso).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** The signed distance of a closing day from the due date: late is positive. */
function timingOf(task: HistoryTask): Timing {
  if (task.status === "open" || task.closedAt === null) return null;
  const late = daysOverdue(task.dueDate, toAmsterdamDate(task.closedAt));
  return late > 0 ? { kind: "late", days: late } : { kind: "on_time", days: daysOverdue(toAmsterdamDate(task.closedAt), task.dueDate) };
}

/**
 * How a process ran, from the timeline entries and the done date and person of each task. Nothing
 * is typed in separately (spec/08, History).
 */
export function buildHistory(input: {
  type: ProcessType;
  status: ProcessStatus;
  stage: ProcessStage;
  startedAt: string;
  endedAt: string | null;
  tasks: HistoryTask[];
  entries: HistoryEntry[];
  today: IsoDate;
}): History {
  const completion = (stage: ProcessStage) =>
    input.entries.find((e) => e.entry_type === "process_stage_completed" && e.detail === stageCompletedDetail(stage))?.created_at ?? null;

  // "Now" for the running stage is the end of today in Amsterdam, as a calendar day.
  const nowDay = `${input.today}T12:00:00Z`;
  let previousEnd: string | null = input.startedAt;
  const typeStages = stagesOf(input.type);
  const stages: HistoryStage[] = typeStages.map((stage) => {
    const startedAt = previousEnd;
    const completedAt = completion(stage);
    const index = typeStages.indexOf(stage);
    const reached = index <= typeStages.indexOf(input.stage);
    const isCurrent = input.status === "running" && stage === input.stage;
    const endedHere = input.status === "cancelled" && stage === input.stage;
    previousEnd = completedAt;
    const end = completedAt ?? (endedHere ? input.endedAt : isCurrent ? nowDay : null);
    return {
      stage,
      startedAt: reached || completedAt ? startedAt : null,
      completedAt,
      days: startedAt && end && (reached || completedAt) ? daysBetween(startedAt, end) : null,
      current: isCurrent,
      ...(endedHere ? { endedHere: true as const } : {}),
    };
  });

  const tasks: HistoryTaskLine[] = input.tasks.map((t) => ({
    id: t.id,
    stage: t.stage,
    title: t.title,
    dueDate: t.dueDate,
    closedAt: t.closedAt,
    skipped: t.status === "skipped",
    timing: timingOf(t),
    doneBy: t.closedByName,
    note: t.closingNote,
  }));

  const events = input.entries.filter((e) => EVENT_TYPES.includes(e.entry_type)).sort((a, b) => compareText(a.created_at, b.created_at));
  return { stages, tasks, events };
}
