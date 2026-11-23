import { describe, expect, it } from "vitest";
import { buildBoard, currentQuarter } from "./board";
import type { ListFilters, OpportunityListRow } from "./opportunity-list";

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

const all: ListFilters = { owner: null, stage: null, priority: null, relationship: null, needsAttention: false };
const today = "2026-11-20";

describe("currentQuarter (calendar quarters, spec/03)", () => {
  it("gives the first and last day of the quarter", () => {
    expect(currentQuarter("2026-11-20")).toEqual({ start: "2026-10-01", end: "2026-12-31", quarter: 4, year: 2026 });
    expect(currentQuarter("2026-01-01")).toEqual({ start: "2026-01-01", end: "2026-03-31", quarter: 1, year: 2026 });
    expect(currentQuarter("2026-03-31")).toEqual({ start: "2026-01-01", end: "2026-03-31", quarter: 1, year: 2026 });
    expect(currentQuarter("2026-04-01")).toEqual({ start: "2026-04-01", end: "2026-06-30", quarter: 2, year: 2026 });
    expect(currentQuarter("2026-09-30")).toEqual({ start: "2026-07-01", end: "2026-09-30", quarter: 3, year: 2026 });
  });
});

describe("buildBoard", () => {
  it("has one column per stage, in stage order", () => {
    expect(buildBoard([], all, today).map((c) => c.stage)).toEqual([
      "new",
      "qualified",
      "proposal",
      "negotiation",
      "won",
      "lost",
    ]);
  });

  it("counts opportunities and totals their value, counting those without value separately", () => {
    const rows = [
      row({ stage: "qualified", deal_value: 100000 }),
      row({ stage: "qualified", deal_value: 20000 }),
      row({ stage: "qualified", deal_value: null }),
      row({ stage: "qualified", deal_value: null }),
      row({ stage: "new" }),
    ];
    const qualified = buildBoard(rows, all, today)[1];
    expect(qualified.count).toBe(4);
    expect(qualified.total).toBe(120000);
    expect(qualified.withoutValue).toBe(2);
    const empty = buildBoard(rows, all, today)[2];
    expect(empty).toMatchObject({ count: 0, total: 0, withoutValue: 0, rows: [] });
  });

  it("counts a value of 0 as a value", () => {
    const col = buildBoard([row({ stage: "new", deal_value: 0 })], all, today)[0];
    expect(col.withoutValue).toBe(0);
  });

  it("shows only opportunities closed in the current quarter in Won and Lost", () => {
    const rows = [
      row({ name: "won this quarter", stage: "won", closed_date: "2026-10-01" }),
      row({ name: "won today", stage: "won", closed_date: "2026-11-20" }),
      row({ name: "won last quarter", stage: "won", closed_date: "2026-09-30" }),
      row({ name: "lost this quarter", stage: "lost", closed_date: "2026-12-31" }),
      row({ name: "lost last year", stage: "lost", closed_date: "2025-11-20" }),
    ];
    const board = buildBoard(rows, all, today);
    expect(board[4].rows.map((r) => r.name)).toEqual(["won today", "won this quarter"]);
    expect(board[5].rows.map((r) => r.name)).toEqual(["lost this quarter"]);
    expect(board[4].count).toBe(2);
  });

  it("orders each column like the list: open by close date, closed by closed date, newest first", () => {
    const rows = [
      row({ name: "late", stage: "new", expected_close_date: "2027-02-01" }),
      row({ name: "early", stage: "new", expected_close_date: "2026-12-01" }),
      row({ name: "no date", stage: "new", company_name: "Zeta" }),
      row({ name: "won older", stage: "won", closed_date: "2026-10-05" }),
      row({ name: "won newer", stage: "won", closed_date: "2026-11-02" }),
    ];
    const board = buildBoard(rows, all, today);
    expect(board[0].rows.map((r) => r.name)).toEqual(["early", "late", "no date"]);
    expect(board[4].rows.map((r) => r.name)).toEqual(["won newer", "won older"]);
  });

  it("applies the owner, priority, relationship and needs-attention filters", () => {
    const rows = [
      row({ name: "mine", owner_id: 1, stage: "new" }),
      row({ name: "theirs", owner_id: 2, stage: "new" }),
    ];
    expect(buildBoard(rows, { ...all, owner: 1 }, today)[0].rows.map((r) => r.name)).toEqual(["mine"]);
    expect(buildBoard(rows, { ...all, needsAttention: true }, today)[0].count).toBe(2);
  });

  it("ignores the list's stage filter, because every stage has its own column", () => {
    const rows = [row({ stage: "new" }), row({ stage: "qualified" })];
    const board = buildBoard(rows, { ...all, stage: "new" }, today);
    expect(board[0].count).toBe(1);
    expect(board[1].count).toBe(1);
  });
});
