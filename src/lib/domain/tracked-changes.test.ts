import { describe, expect, it } from "vitest";
import { trackedFieldChanges } from "./tracked-changes";
import { makeOpportunity } from "./test-helpers";

const userName = (id: number) => ({ 1: "Sophie de Vries", 2: "Daan Jansen" })[id] ?? "Unknown";

describe("trackedFieldChanges", () => {
  it("logs nothing when nothing tracked changed", () => {
    const opp = makeOpportunity();
    expect(trackedFieldChanges(opp, { ...opp, name: "Renamed", priority: "high" }, userName)).toEqual([]);
  });

  it("logs an owner change with both names", () => {
    const before = makeOpportunity({ owner_id: 1 });
    expect(trackedFieldChanges(before, { ...before, owner_id: 2 }, userName)).toEqual([
      { record: "opportunity", entry_type: "owner_changed", detail: "Owner changed from Sophie de Vries to Daan Jansen" },
    ]);
  });

  it("logs a deal value change in euros", () => {
    const before = makeOpportunity({ deal_value: 280000 });
    expect(trackedFieldChanges(before, { ...before, deal_value: 320000 }, userName)).toEqual([
      { record: "opportunity", entry_type: "deal_value_changed", detail: "Deal value changed from €280,000 to €320,000" },
    ]);
  });

  it("logs a deal value that is set for the first time or removed", () => {
    const empty = makeOpportunity({ deal_value: null });
    expect(trackedFieldChanges(empty, { ...empty, deal_value: 1000 }, userName)[0].detail).toBe("Deal value set to €1,000");
    const filled = makeOpportunity({ deal_value: 1000 });
    expect(trackedFieldChanges(filled, { ...filled, deal_value: null }, userName)[0].detail).toBe("Deal value removed (was €1,000)");
  });

  it("treats a change to 0 as a change", () => {
    const before = makeOpportunity({ deal_value: 500 });
    expect(trackedFieldChanges(before, { ...before, deal_value: 0 }, userName)[0].detail).toBe("Deal value changed from €500 to €0");
  });

  it("logs several tracked changes in one edit", () => {
    const before = makeOpportunity({ owner_id: 1, deal_value: 100 });
    const entries = trackedFieldChanges(before, { ...before, owner_id: 2, deal_value: 200 }, userName);
    expect(entries.map((e) => e.entry_type)).toEqual(["owner_changed", "deal_value_changed"]);
  });

  it("leaves the stage to planStageChange", () => {
    const before = makeOpportunity({ stage: "new" });
    expect(trackedFieldChanges(before, { ...before, stage: "qualified" }, userName)).toEqual([]);
  });
});
