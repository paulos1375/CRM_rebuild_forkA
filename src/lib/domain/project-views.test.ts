import { describe, expect, it } from "vitest";
import { parseProjectQuery, queryProjects, serializeProjectQuery, type ProjectRow } from "./project-views";

const row = (over: Partial<ProjectRow> = {}): ProjectRow => ({
  id: 1,
  name: "Alpha",
  kind: "external",
  status: "active",
  statusReason: null,
  opportunityId: 10,
  companyId: 5,
  companyName: "Acme",
  companyWebsite: null,
  leadId: 1,
  leadName: "Anna",
  leadInitials: "AN",
  startDate: "2027-01-01",
  endDate: "2027-06-30",
  createdAt: "2026-12-01T09:00:00Z",
  endedAt: null,
  roleNeeds: { total: 0, filled: 0 },
  team: [],
  overAllocated: false,
  ...over,
});

describe("parseProjectQuery and serializeProjectQuery", () => {
  const users = [1, 2];
  it("opens on Active with every kind and lead", () => {
    expect(parseProjectQuery({}, users)).toEqual({ tab: "active", kind: null, lead: null, sort: null, dir: "asc", page: 1 });
  });
  it("reads every filter and ignores unknown values", () => {
    const q = parseProjectQuery({ tab: "suspended", kind: "internal", lead: "2", sort: "period", dir: "desc", page: "2" }, users);
    expect(q).toEqual({ tab: "suspended", kind: "internal", lead: 2, sort: "period", dir: "desc", page: 2 });
    expect(parseProjectQuery({ tab: "x", kind: "y", lead: "99", sort: "z", page: "0" }, users)).toEqual({ tab: "active", kind: null, lead: null, sort: null, dir: "asc", page: 1 });
  });
  it("round-trips and leaves the default state out of the URL", () => {
    expect(serializeProjectQuery(parseProjectQuery({}, users)).toString()).toBe("");
    const q = parseProjectQuery({ tab: "cancelled", kind: "external", lead: "1", sort: "lead", dir: "desc", page: "3" }, users);
    expect(parseProjectQuery(Object.fromEntries(serializeProjectQuery(q)), users)).toEqual(q);
  });
});

describe("queryProjects", () => {
  const q = (over = {}) => ({ ...parseProjectQuery({}, [1, 2]), ...over });
  it("shows the status of the tab, and filters by kind and lead", () => {
    const rows = [
      row({ id: 1 }),
      row({ id: 2, status: "suspended", statusReason: "x" }),
      row({ id: 3, kind: "internal", opportunityId: null, companyId: null, companyName: null }),
      row({ id: 4, leadId: 2 }),
    ];
    expect(queryProjects(rows, q()).rows.map((r) => r.id).sort()).toEqual([1, 3, 4]);
    expect(queryProjects(rows, q({ tab: "suspended" })).rows.map((r) => r.id)).toEqual([2]);
    expect(queryProjects(rows, q({ kind: "internal" })).rows.map((r) => r.id)).toEqual([3]);
    expect(queryProjects(rows, q({ lead: 2 })).rows.map((r) => r.id)).toEqual([4]);
  });
  it("orders Active by end date, the soonest first, and the other tabs by the latest end", () => {
    const active = [row({ id: 1, endDate: "2027-09-01" }), row({ id: 2, endDate: "2026-12-31" }), row({ id: 3, endDate: "2027-03-01" })];
    expect(queryProjects(active, q()).rows.map((r) => r.id)).toEqual([2, 3, 1]);
    const done = [
      row({ id: 1, status: "completed", endedAt: "2026-11-01T10:00:00Z" }),
      row({ id: 2, status: "completed", endedAt: "2026-12-05T10:00:00Z" }),
    ];
    expect(queryProjects(done, q({ tab: "completed" })).rows.map((r) => r.id)).toEqual([2, 1]);
  });
  it("sorts by a column and pages by 25", () => {
    const many = Array.from({ length: 30 }, (_, i) => row({ id: i + 1, name: `P ${String(i + 1).padStart(2, "0")}` }));
    const first = queryProjects(many, q({ sort: "name", dir: "desc" }));
    expect(first.total).toBe(30);
    expect(first.rows).toHaveLength(25);
    expect(first.rows[0].name).toBe("P 30");
    expect(queryProjects(many, q({ sort: "name", dir: "desc", page: 2 })).rows).toHaveLength(5);
  });
});
