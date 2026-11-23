// Filtering, ordering and paging for the company list (spec/03). Pure functions.
import { RELATIONSHIPS, type Relationship } from "./domain/types";
import {
  compareColumn,
  compareText,
  firstParam,
  oneOf,
  paginate,
  parseOwner,
  parsePage,
  type Paged,
  type Params,
} from "./list-utils";

export interface CompanyListRow {
  id: number;
  name: string;
  /** For the logo (spec/01 logo_domain). */
  website: string | null;
  relationship: Relationship;
  country: string | null;
  owner_id: number;
  owner_name: string;
  owner_initials: string;
  /** Non-archived opportunities of this company that are open. */
  open_opportunities: number;
  /** Timestamp of the newest timeline entry on the company, or null. */
  last_activity: string | null;
}

export const COMPANY_SORT_KEYS = ["name", "relationship", "country", "owner", "open_opportunities", "last_activity"] as const;
export type CompanySortKey = (typeof COMPANY_SORT_KEYS)[number];

export interface CompanyQuery {
  /** A user id, or null for all owners. */
  owner: number | null;
  relationship: Relationship | null;
  sort: CompanySortKey | null;
  dir: "asc" | "desc";
  page: number;
}

export function parseCompanyQuery(params: Params, userIds: number[]): CompanyQuery {
  return {
    owner: parseOwner(params.owner, userIds),
    relationship: oneOf(firstParam(params.relationship), RELATIONSHIPS),
    sort: oneOf(firstParam(params.sort), COMPANY_SORT_KEYS),
    dir: firstParam(params.dir) === "desc" ? "desc" : "asc",
    page: parsePage(params.page),
  };
}

export function serializeCompanyQuery(query: CompanyQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.owner !== null) params.set("owner", String(query.owner));
  if (query.relationship) params.set("relationship", query.relationship);
  if (query.sort) {
    params.set("sort", query.sort);
    if (query.dir === "desc") params.set("dir", "desc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** The default order: by name, A to Z. */
export function compareCompanyDefault(a: CompanyListRow, b: CompanyListRow): number {
  return compareText(a.name, b.name) || a.id - b.id;
}

const SORT_VALUE: Record<CompanySortKey, (row: CompanyListRow) => string | number | null> = {
  name: (r) => r.name,
  relationship: (r) => r.relationship,
  country: (r) => r.country,
  owner: (r) => r.owner_name,
  open_opportunities: (r) => r.open_opportunities,
  last_activity: (r) => (r.last_activity === null ? null : Date.parse(r.last_activity)),
};

export function queryCompanies(rows: CompanyListRow[], query: CompanyQuery): Paged<CompanyListRow> {
  const filtered = rows.filter(
    (r) => (query.owner === null || r.owner_id === query.owner) && (query.relationship === null || r.relationship === query.relationship),
  );
  const order = query.sort ? compareColumn(SORT_VALUE[query.sort], query.dir, compareCompanyDefault) : compareCompanyDefault;
  return paginate([...filtered].sort(order), query.page);
}
