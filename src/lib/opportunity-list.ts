// Filtering, ordering and paging for the opportunity list (spec/03). Pure
// functions, so the rules can be tested without a database or a screen.
import { isOpen, needsAttention } from "./domain/derived";
import {
  PRIORITIES,
  RELATIONSHIPS,
  STAGES,
  type IsoDate,
  type NextAction,
  type Priority,
  type Relationship,
  type Stage,
} from "./domain/types";

export const PAGE_SIZE = 25;

export interface OpportunityListRow {
  id: number;
  name: string;
  company_id: number;
  company_name: string;
  /** For the company logo (spec/01 logo_domain). */
  company_website: string | null;
  company_relationship: Relationship;
  stage: Stage;
  priority: Priority;
  deal_value: number | null;
  expected_close_date: IsoDate | null;
  closed_date: IsoDate | null;
  owner_id: number;
  owner_name: string;
  owner_initials: string;
  next_action: Pick<NextAction, "type" | "due_date" | "note"> | null;
  /** Timestamp of the newest timeline entry, or null when there is none. */
  last_activity: string | null;
}

export const SORT_KEYS = [
  "name",
  "company",
  "stage",
  "next_action",
  "deal_value",
  "expected_close_date",
  "priority",
  "owner",
  "last_activity",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface ListFilters {
  /** A user id, or null for all owners. */
  owner: number | null;
  stage: Stage | null;
  priority: Priority | null;
  relationship: Relationship | null;
  needsAttention: boolean;
}

export interface ListQuery {
  filters: ListFilters;
  /** Null means the default order. */
  sort: SortKey | null;
  dir: "asc" | "desc";
  page: number;
  /** The board shows the same filters, one column per stage. */
  view: "list" | "board";
}

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return allowed.find((a) => a === value) ?? null;
}

/**
 * Reads the list state from the URL. Without an owner parameter the list shows
 * "My opportunities". `owner=all` shows every owner.
 */
export function parseListQuery(params: Params, currentUserId: number, userIds: number[]): ListQuery {
  const ownerParam = first(params.owner);
  let owner: number | null = currentUserId;
  if (ownerParam === "all") owner = null;
  else if (ownerParam !== undefined && userIds.includes(Number(ownerParam))) owner = Number(ownerParam);

  const page = Number(first(params.page));
  return {
    filters: {
      owner,
      stage: oneOf(first(params.stage), STAGES),
      priority: oneOf(first(params.priority), PRIORITIES),
      relationship: oneOf(first(params.relationship), RELATIONSHIPS),
      needsAttention: first(params.attention) === "1",
    },
    sort: oneOf(first(params.sort), SORT_KEYS),
    dir: first(params.dir) === "desc" ? "desc" : "asc",
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    view: first(params.view) === "board" ? "board" : "list",
  };
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base" });
}

/**
 * The default order (spec/03). Open opportunities come first, by expected close
 * date with the earliest first. Those without a date follow, by company name.
 * Ties go by company name, then opportunity name. Won and Lost come after, by
 * closed date with the most recent first.
 */
export function compareDefault(a: OpportunityListRow, b: OpportunityListRow): number {
  const aOpen = isOpen(a.stage);
  if (aOpen !== isOpen(b.stage)) return aOpen ? -1 : 1;

  if (aOpen) {
    const ad = a.expected_close_date;
    const bd = b.expected_close_date;
    if (ad && bd && ad !== bd) return ad < bd ? -1 : 1;
    if (!ad !== !bd) return ad ? -1 : 1;
  } else {
    const ad = a.closed_date;
    const bd = b.closed_date;
    if (ad && bd && ad !== bd) return ad > bd ? -1 : 1;
    if (!ad !== !bd) return ad ? -1 : 1;
  }
  return compareText(a.company_name, b.company_name) || compareText(a.name, b.name);
}

type SortValue = string | number | null;

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

const SORT_VALUE: Record<SortKey, (row: OpportunityListRow) => SortValue> = {
  name: (r) => r.name,
  company: (r) => r.company_name,
  stage: (r) => STAGES.indexOf(r.stage),
  next_action: (r) => r.next_action?.due_date ?? null,
  deal_value: (r) => r.deal_value,
  expected_close_date: (r) => r.expected_close_date,
  priority: (r) => PRIORITY_RANK[r.priority],
  owner: (r) => r.owner_name,
  last_activity: (r) => (r.last_activity === null ? null : Date.parse(r.last_activity)),
};

function compareColumn(key: SortKey, dir: "asc" | "desc") {
  const value = SORT_VALUE[key];
  const sign = dir === "asc" ? 1 : -1;
  return (a: OpportunityListRow, b: OpportunityListRow): number => {
    const av = value(a);
    const bv = value(b);
    // Empty values stay last in both directions.
    if (av === null || bv === null) {
      if (av === bv) return compareDefault(a, b);
      return av === null ? 1 : -1;
    }
    const result = typeof av === "string" && typeof bv === "string" ? compareText(av, bv) : av < bv ? -1 : av > bv ? 1 : 0;
    return result * sign || compareDefault(a, b);
  };
}

export interface ListResult {
  rows: OpportunityListRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

/** Applies the filters. The list and the board share them. */
export function filterRows(rows: OpportunityListRow[], filters: ListFilters, today: IsoDate): OpportunityListRow[] {
  return rows.filter(
    (r) =>
      (filters.owner === null || r.owner_id === filters.owner) &&
      (filters.stage === null || r.stage === filters.stage) &&
      (filters.priority === null || r.priority === filters.priority) &&
      (filters.relationship === null || r.company_relationship === filters.relationship) &&
      (!filters.needsAttention || needsAttention(r, r.next_action, today)),
  );
}

/** Applies the filters, the order and the paging to the rows. */
export function queryList(rows: OpportunityListRow[], query: ListQuery, today: IsoDate): ListResult {
  const filtered = filterRows(rows, query.filters, today);

  const sorted = [...filtered].sort(query.sort ? compareColumn(query.sort, query.dir) : compareDefault);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(query.page, pageCount);
  return {
    rows: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total,
    page,
    pageCount,
    pageSize: PAGE_SIZE,
  };
}

/** The URL parameters for a list state. The default state has none, so it stays "My opportunities". */
export function serializeListQuery(query: ListQuery, currentUserId: number): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = query;
  if (filters.owner === null) params.set("owner", "all");
  else if (filters.owner !== currentUserId) params.set("owner", String(filters.owner));
  if (filters.stage) params.set("stage", filters.stage);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.relationship) params.set("relationship", filters.relationship);
  if (filters.needsAttention) params.set("attention", "1");
  if (query.sort) {
    params.set("sort", query.sort);
    if (query.dir === "desc") params.set("dir", "desc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  if (query.view === "board") params.set("view", "board");
  return params;
}
