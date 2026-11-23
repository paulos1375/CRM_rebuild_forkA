// Filtering, ordering and paging for the contact list (spec/03). Pure functions.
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

export interface ContactListRow {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  company_id: number | null;
  company_name: string | null;
  /** For the company logo (spec/01 logo_domain). */
  company_website: string | null;
  owner_id: number;
  owner_name: string;
  owner_initials: string;
  /** Timestamp of the newest timeline entry on the contact, or null. */
  last_activity: string | null;
}

export const CONTACT_SORT_KEYS = ["name", "email", "phone", "company", "owner", "last_activity"] as const;
export type ContactSortKey = (typeof CONTACT_SORT_KEYS)[number];

export interface ContactQuery {
  owner: number | null;
  sort: ContactSortKey | null;
  dir: "asc" | "desc";
  page: number;
}

export function parseContactQuery(params: Params, userIds: number[]): ContactQuery {
  return {
    owner: parseOwner(params.owner, userIds),
    sort: oneOf(firstParam(params.sort), CONTACT_SORT_KEYS),
    dir: firstParam(params.dir) === "desc" ? "desc" : "asc",
    page: parsePage(params.page),
  };
}

export function serializeContactQuery(query: ContactQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.owner !== null) params.set("owner", String(query.owner));
  if (query.sort) {
    params.set("sort", query.sort);
    if (query.dir === "desc") params.set("dir", "desc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

export function contactName(row: Pick<ContactListRow, "first_name" | "last_name">): string {
  return `${row.first_name} ${row.last_name}`;
}

/** The default order: by last name, then first name, A to Z. */
export function compareContactDefault(a: ContactListRow, b: ContactListRow): number {
  return compareText(a.last_name, b.last_name) || compareText(a.first_name, b.first_name) || a.id - b.id;
}

const SORT_VALUE: Record<ContactSortKey, (row: ContactListRow) => string | number | null> = {
  name: (r) => `${r.last_name} ${r.first_name}`,
  email: (r) => r.email,
  phone: (r) => r.phone,
  company: (r) => r.company_name,
  owner: (r) => r.owner_name,
  last_activity: (r) => (r.last_activity === null ? null : Date.parse(r.last_activity)),
};

export function queryContacts(rows: ContactListRow[], query: ContactQuery): Paged<ContactListRow> {
  const filtered = rows.filter((r) => query.owner === null || r.owner_id === query.owner);
  const order = query.sort ? compareColumn(SORT_VALUE[query.sort], query.dir, compareContactDefault) : compareContactDefault;
  return paginate([...filtered].sort(order), query.page);
}
