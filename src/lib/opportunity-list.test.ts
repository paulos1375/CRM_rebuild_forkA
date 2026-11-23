import { describe, expect, it } from "vitest";
import {
  PAGE_SIZE,
  compareDefault,
  parseListQuery,
  queryList,
  serializeListQuery,
  type ListQuery,
  type OpportunityListRow,
} from "./opportunity-list";

const today = "2026-11-20";

let nextId = 1;
function row(overrides: Partial<OpportunityListRow> = {}): OpportunityListRow {
  const id = nextId++;
  return {
    id,
    name: `Opportunity ${id}`,
    company_id: 1,
    company_name: "Acme",
    company_website: null,
    company_relationship: "prospect",
    stage: "new",
    priority: "medium",
    deal_value: null,
    expected_close_date: null,
    closed_date: null,
    owner_id: 1,
    owner_name: "Sophie de Vries",
    owner_initials: "SV",
    next_action: null,
    last_activity: null,
    ...overrides,
  };
}

const baseQuery: ListQuery = {
  filters: { owner: null, stage: null, priority: null, relationship: null, needsAttention: false },
  sort: null,
  dir: "asc",
  page: 1,
  view: "list",
};

describe("compareDefault (spec/03, default order)", () => {
  const names = (rows: OpportunityListRow[]) => [...rows].sort(compareDefault).map((r) => r.name);

  it("puts open opportunities by expected close date, earliest first", () => {
    const rows = [
      row({ name: "late", stage: "qualified", expected_close_date: "2027-03-01" }),
      row({ name: "early", stage: "proposal", expected_close_date: "2026-12-01" }),
    ];
    expect(names(rows)).toEqual(["early", "late"]);
  });

  it("puts open opportunities without a date after those with one, by company name A to Z", () => {
    const rows = [
      row({ name: "no date, Zeta", company_name: "Zeta" }),
      row({ name: "dated", stage: "qualified", expected_close_date: "2030-01-01", company_name: "Zzz" }),
      row({ name: "no date, Alpha", company_name: "Alpha" }),
    ];
    expect(names(rows)).toEqual(["dated", "no date, Alpha", "no date, Zeta"]);
  });

  it("breaks ties by company name, then opportunity name", () => {
    const rows = [
      row({ name: "B", company_name: "Beta", expected_close_date: "2026-12-01" }),
      row({ name: "Z", company_name: "Alpha", expected_close_date: "2026-12-01" }),
      row({ name: "A", company_name: "Alpha", expected_close_date: "2026-12-01" }),
    ];
    expect(names(rows)).toEqual(["A", "Z", "B"]);
  });

  it("puts Won and Lost after the open ones, by closed date, most recent first", () => {
    const rows = [
      row({ name: "won old", stage: "won", closed_date: "2026-06-01" }),
      row({ name: "open", stage: "new" }),
      row({ name: "lost new", stage: "lost", closed_date: "2026-11-10" }),
      row({ name: "won mid", stage: "won", closed_date: "2026-09-01" }),
    ];
    expect(names(rows)).toEqual(["open", "lost new", "won mid", "won old"]);
  });
});

describe("parseListQuery", () => {
  const users = [1, 2, 3];

  it("defaults to my opportunities, no other filters, page 1", () => {
    expect(parseListQuery({}, 2, users)).toEqual({
      filters: { owner: 2, stage: null, priority: null, relationship: null, needsAttention: false },
      sort: null,
      dir: "asc",
      page: 1,
      view: "list",
    });
  });

  it("reads owner=all as no owner filter and a user id as that owner", () => {
    expect(parseListQuery({ owner: "all" }, 2, users).filters.owner).toBeNull();
    expect(parseListQuery({ owner: "3" }, 2, users).filters.owner).toBe(3);
  });

  it("falls back to my opportunities for an unknown owner", () => {
    expect(parseListQuery({ owner: "99" }, 2, users).filters.owner).toBe(2);
    expect(parseListQuery({ owner: "abc" }, 2, users).filters.owner).toBe(2);
  });

  it("reads the other filters and ignores invalid values", () => {
    const q = parseListQuery({ stage: "won", priority: "high", relationship: "customer", attention: "1" }, 1, users);
    expect(q.filters).toMatchObject({ stage: "won", priority: "high", relationship: "customer", needsAttention: true });
    const bad = parseListQuery({ stage: "nope", priority: "x", relationship: "y", attention: "0" }, 1, users);
    expect(bad.filters).toMatchObject({ stage: null, priority: null, relationship: null, needsAttention: false });
  });

  it("reads the sort column, direction and page, with safe fallbacks", () => {
    expect(parseListQuery({ sort: "deal_value", dir: "desc", page: "3" }, 1, users)).toMatchObject({
      sort: "deal_value",
      dir: "desc",
      page: 3,
    });
    expect(parseListQuery({ sort: "bogus", dir: "sideways", page: "-4" }, 1, users)).toMatchObject({
      sort: null,
      dir: "asc",
      page: 1,
    });
    expect(parseListQuery({ page: ["2", "3"] }, 1, users).page).toBe(2);
  });
});

describe("queryList: filtering", () => {
  const rows = [
    row({ name: "a", owner_id: 1, stage: "new", priority: "high", company_relationship: "prospect" }),
    row({ name: "b", owner_id: 2, stage: "won", priority: "low", company_relationship: "customer", closed_date: "2026-10-01" }),
    row({ name: "c", owner_id: 2, stage: "qualified", priority: "high", company_relationship: "customer" }),
  ];
  const run = (filters: Partial<ListQuery["filters"]>) =>
    queryList(rows, { ...baseQuery, filters: { ...baseQuery.filters, ...filters } }, today).rows.map((r) => r.name);

  it("filters by owner, stage, priority and company relationship", () => {
    expect(run({ owner: 2 }).sort()).toEqual(["b", "c"]);
    expect(run({ stage: "won" })).toEqual(["b"]);
    expect(run({ priority: "high" }).sort()).toEqual(["a", "c"]);
    expect(run({ relationship: "customer" }).sort()).toEqual(["b", "c"]);
  });

  it("combines filters", () => {
    expect(run({ owner: 2, priority: "high" })).toEqual(["c"]);
  });

  it("filters on needs attention: overdue in any stage, or open without a next action", () => {
    const attention = [
      row({ name: "open, no action", stage: "new" }),
      row({ name: "open, overdue", stage: "qualified", next_action: { type: "follow_up", due_date: "2026-11-01", note: null } }),
      row({ name: "open, fine", stage: "qualified", next_action: { type: "follow_up", due_date: "2026-12-01", note: null } }),
      row({ name: "won, no action", stage: "won", closed_date: "2026-10-01" }),
      row({ name: "won, overdue", stage: "won", closed_date: "2026-10-01", next_action: { type: "follow_up", due_date: "2026-11-01", note: null } }),
    ];
    const result = queryList(attention, { ...baseQuery, filters: { ...baseQuery.filters, needsAttention: true } }, today);
    expect(result.rows.map((r) => r.name).sort()).toEqual(["open, no action", "open, overdue", "won, overdue"]);
  });
});

describe("queryList: sorting", () => {
  const names = (rows: OpportunityListRow[], sort: ListQuery["sort"], dir: ListQuery["dir"]) =>
    queryList(rows, { ...baseQuery, sort, dir }, today).rows.map((r) => r.name);

  it("sorts by a column in both directions", () => {
    const rows = [row({ name: "mid", deal_value: 50 }), row({ name: "low", deal_value: 10 }), row({ name: "high", deal_value: 90 })];
    expect(names(rows, "deal_value", "asc")).toEqual(["low", "mid", "high"]);
    expect(names(rows, "deal_value", "desc")).toEqual(["high", "mid", "low"]);
  });

  it("keeps empty values last in both directions", () => {
    const rows = [row({ name: "none" }), row({ name: "ten", deal_value: 10 }), row({ name: "ninety", deal_value: 90 })];
    expect(names(rows, "deal_value", "asc")).toEqual(["ten", "ninety", "none"]);
    expect(names(rows, "deal_value", "desc")).toEqual(["ninety", "ten", "none"]);
  });

  it("sorts by next action due date, with no next action last", () => {
    const action = (due: string) => ({ type: "follow_up" as const, due_date: due, note: null });
    const rows = [row({ name: "none" }), row({ name: "later", next_action: action("2026-12-10") }), row({ name: "sooner", next_action: action("2026-11-25") })];
    expect(names(rows, "next_action", "asc")).toEqual(["sooner", "later", "none"]);
  });

  it("sorts stage in pipeline order and priority from high to low", () => {
    const rows = [row({ name: "won", stage: "won", closed_date: "2026-01-01" }), row({ name: "new", stage: "new" }), row({ name: "prop", stage: "proposal" })];
    expect(names(rows, "stage", "asc")).toEqual(["new", "prop", "won"]);
    const pr = [row({ name: "l", priority: "low" }), row({ name: "h", priority: "high" }), row({ name: "m", priority: "medium" })];
    expect(names(pr, "priority", "asc")).toEqual(["h", "m", "l"]);
  });

  it("sorts text columns ignoring case", () => {
    const rows = [row({ name: "banana" }), row({ name: "Apple" }), row({ name: "cherry" })];
    expect(names(rows, "name", "asc")).toEqual(["Apple", "banana", "cherry"]);
  });

  it("sorts by last activity, newest first when descending", () => {
    const rows = [row({ name: "old", last_activity: "2026-10-01T10:00:00Z" }), row({ name: "new", last_activity: "2026-11-15T10:00:00Z" }), row({ name: "never" })];
    expect(names(rows, "last_activity", "desc")).toEqual(["new", "old", "never"]);
  });

  it("uses the default order for rows that are equal in the chosen column", () => {
    const rows = [row({ name: "B", company_name: "Beta", priority: "high" }), row({ name: "A", company_name: "Alpha", priority: "high" })];
    expect(names(rows, "priority", "asc")).toEqual(["A", "B"]);
  });
});

describe("queryList: paging", () => {
  const many = Array.from({ length: 60 }, (_, i) => row({ name: `n${String(i).padStart(2, "0")}`, expected_close_date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}` }));

  it("shows 25 rows per page", () => {
    expect(PAGE_SIZE).toBe(25);
    const first = queryList(many, baseQuery, today);
    expect(first.rows).toHaveLength(25);
    expect(first).toMatchObject({ total: 60, page: 1, pageCount: 3 });
    expect(queryList(many, { ...baseQuery, page: 3 }, today).rows).toHaveLength(10);
  });

  it("does not repeat rows across pages", () => {
    const ids = [1, 2, 3].flatMap((page) => queryList(many, { ...baseQuery, page }, today).rows.map((r) => r.id));
    expect(new Set(ids).size).toBe(60);
  });

  it("clamps a page that is too high to the last page", () => {
    expect(queryList(many, { ...baseQuery, page: 99 }, today).page).toBe(3);
  });

  it("has one empty page when nothing matches", () => {
    expect(queryList([], baseQuery, today)).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1 });
  });
});

describe("serializeListQuery", () => {
  it("writes nothing for the default state, which is my opportunities on page 1", () => {
    expect(serializeListQuery(parseListQuery({}, 2, [1, 2, 3]), 2).toString()).toBe("");
  });

  it("writes owner=all for every owner and an id for another user", () => {
    const all = { ...baseQuery, filters: { ...baseQuery.filters, owner: null } };
    expect(serializeListQuery(all, 2).get("owner")).toBe("all");
    const other = { ...baseQuery, filters: { ...baseQuery.filters, owner: 3 } };
    expect(serializeListQuery(other, 2).get("owner")).toBe("3");
  });

  it("round-trips every setting through parseListQuery", () => {
    const query: ListQuery = {
      filters: { owner: 3, stage: "proposal", priority: "high", relationship: "customer", needsAttention: true },
      sort: "deal_value",
      dir: "desc",
      page: 2,
      view: "list",
    };
    const params = Object.fromEntries(serializeListQuery(query, 1));
    expect(parseListQuery(params, 1, [1, 2, 3])).toEqual(query);
  });

  it("leaves out the direction and page when they are the defaults", () => {
    const params = serializeListQuery({ ...baseQuery, filters: { ...baseQuery.filters, owner: 2 }, sort: "name" }, 2);
    expect(params.has("dir")).toBe(false);
    expect(params.has("page")).toBe(false);
    expect(params.get("sort")).toBe("name");
  });
});

describe("the view parameter", () => {
  it("defaults to the list and reads view=board", () => {
    expect(parseListQuery({}, 1, [1]).view).toBe("list");
    expect(parseListQuery({ view: "board" }, 1, [1]).view).toBe("board");
    expect(parseListQuery({ view: "nonsense" }, 1, [1]).view).toBe("list");
  });

  it("is kept in the URL only for the board", () => {
    const q = parseListQuery({ view: "board", priority: "high" }, 1, [1]);
    expect(serializeListQuery(q, 1).toString()).toBe("priority=high&view=board");
    expect(serializeListQuery({ ...q, view: "list" }, 1).toString()).toBe("priority=high");
  });
});
