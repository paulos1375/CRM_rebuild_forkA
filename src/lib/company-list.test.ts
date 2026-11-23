import { describe, expect, it } from "vitest";
import {
  parseCompanyQuery,
  queryCompanies,
  serializeCompanyQuery,
  type CompanyListRow,
  type CompanyQuery,
} from "./company-list";

let nextId = 1;
function row(overrides: Partial<CompanyListRow> = {}): CompanyListRow {
  const id = nextId++;
  return {
    id,
    name: `Company ${id}`,
    website: null,
    relationship: "prospect",
    country: "Netherlands",
    owner_id: 1,
    owner_name: "Sophie de Vries",
    owner_initials: "SV",
    open_opportunities: 0,
    last_activity: null,
    ...overrides,
  };
}

const base: CompanyQuery = { owner: null, relationship: null, sort: null, dir: "asc", page: 1 };
const names = (rows: CompanyListRow[]) => rows.map((r) => r.name);

describe("parseCompanyQuery", () => {
  const users = [1, 2, 3];
  it("shows every owner and every relationship by default", () => {
    expect(parseCompanyQuery({}, users)).toEqual(base);
  });
  it("reads owner, relationship, sort, direction and page, and drops what it does not know", () => {
    expect(parseCompanyQuery({ owner: "2", relationship: "customer", sort: "country", dir: "desc", page: "3" }, users)).toEqual({
      owner: 2,
      relationship: "customer",
      sort: "country",
      dir: "desc",
      page: 3,
    });
    expect(parseCompanyQuery({ owner: "99", relationship: "x", sort: "bogus", dir: "sideways", page: "-1" }, users)).toEqual(base);
  });
  it("round-trips through serializeCompanyQuery", () => {
    const q: CompanyQuery = { owner: 3, relationship: "prospect", sort: "open_opportunities", dir: "desc", page: 2 };
    expect(parseCompanyQuery(Object.fromEntries(serializeCompanyQuery(q)), users)).toEqual(q);
    expect(serializeCompanyQuery(base).toString()).toBe("");
  });
});

describe("queryCompanies", () => {
  it("orders by name, ignoring case", () => {
    const rows = [row({ name: "zeta" }), row({ name: "Alpha" }), row({ name: "beta" })];
    expect(names(queryCompanies(rows, base).rows)).toEqual(["Alpha", "beta", "zeta"]);
  });

  it("filters by owner and by relationship", () => {
    const rows = [
      row({ name: "a", owner_id: 1, relationship: "customer" }),
      row({ name: "b", owner_id: 2, relationship: "customer" }),
      row({ name: "c", owner_id: 1, relationship: "prospect" }),
    ];
    expect(names(queryCompanies(rows, { ...base, owner: 1 }).rows)).toEqual(["a", "c"]);
    expect(names(queryCompanies(rows, { ...base, relationship: "customer" }).rows)).toEqual(["a", "b"]);
    expect(names(queryCompanies(rows, { ...base, owner: 1, relationship: "customer" }).rows)).toEqual(["a"]);
  });

  it("sorts by number of open opportunities and by last activity, with empty values last", () => {
    const rows = [
      row({ name: "none", open_opportunities: 0, last_activity: null }),
      row({ name: "two", open_opportunities: 2, last_activity: "2026-11-01T10:00:00Z" }),
      row({ name: "one", open_opportunities: 1, last_activity: "2026-11-15T10:00:00Z" }),
    ];
    expect(names(queryCompanies(rows, { ...base, sort: "open_opportunities", dir: "desc" }).rows)).toEqual(["two", "one", "none"]);
    expect(names(queryCompanies(rows, { ...base, sort: "last_activity", dir: "desc" }).rows)).toEqual(["one", "two", "none"]);
    expect(names(queryCompanies(rows, { ...base, sort: "last_activity", dir: "asc" }).rows)).toEqual(["two", "one", "none"]);
  });

  it("keeps companies without a country last, in both directions", () => {
    const rows = [row({ name: "x", country: null }), row({ name: "b", country: "Belgium" }), row({ name: "n", country: "Netherlands" })];
    expect(names(queryCompanies(rows, { ...base, sort: "country" }).rows)).toEqual(["b", "n", "x"]);
    expect(names(queryCompanies(rows, { ...base, sort: "country", dir: "desc" }).rows)).toEqual(["n", "b", "x"]);
  });

  it("shows 25 rows per page", () => {
    const many = Array.from({ length: 60 }, () => row());
    const result = queryCompanies(many, base);
    expect(result).toMatchObject({ total: 60, page: 1, pageCount: 3 });
    expect(result.rows).toHaveLength(25);
    expect(queryCompanies(many, { ...base, page: 3 }).rows).toHaveLength(10);
    expect(queryCompanies(many, { ...base, page: 9 }).page).toBe(3);
    expect(queryCompanies([], base)).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1 });
  });
});
