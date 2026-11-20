import { describe, expect, it } from "vitest";
import { completeNextAction, nextActionChange, validateNextAction } from "./next-action";
import type { NextAction } from "./types";

const call: NextAction = { type: "call_decision_maker", due_date: "2026-11-25", note: null };
const meeting: NextAction = { type: "schedule_meeting", due_date: "2026-12-01", note: null };

describe("validateNextAction", () => {
  it("accepts a type with a due date", () => {
    expect(validateNextAction(call)).toEqual([]);
  });
  it("requires a real due date", () => {
    expect(validateNextAction({ ...call, due_date: "2026-13-01" })).toEqual([{ field: "due_date", code: "invalid_date" }]);
    expect(validateNextAction({ ...call, due_date: "" })).toEqual([{ field: "due_date", code: "invalid_date" }]);
  });
  it("requires a note when the type is other", () => {
    expect(validateNextAction({ type: "other", due_date: "2026-11-25", note: null })).toEqual([{ field: "note", code: "note_required" }]);
    expect(validateNextAction({ type: "other", due_date: "2026-11-25", note: "  " })).toEqual([{ field: "note", code: "note_required" }]);
    expect(validateNextAction({ type: "other", due_date: "2026-11-25", note: "Send the NDA" })).toEqual([]);
  });
  it("accepts a due date in the past, which just makes it overdue", () => {
    expect(validateNextAction({ ...call, due_date: "2020-01-01" })).toEqual([]);
  });
});

describe("nextActionChange", () => {
  it("logs a newly set next action", () => {
    expect(nextActionChange(null, call)).toEqual({
      record: "opportunity",
      entry_type: "next_action_changed",
      detail: "Next action set: Call decision maker, due 25 Nov 2026",
    });
  });
  it("logs a changed next action with the old and the new one", () => {
    expect(nextActionChange(call, meeting)).toEqual({
      record: "opportunity",
      entry_type: "next_action_changed",
      detail: "Next action changed from Call decision maker, due 25 Nov 2026 to Schedule meeting, due 1 Dec 2026",
    });
  });
  it("logs a removed next action", () => {
    expect(nextActionChange(call, null)).toEqual({
      record: "opportunity",
      entry_type: "next_action_removed",
      detail: "Next action removed: Call decision maker, was due 25 Nov 2026",
    });
  });
  it("logs nothing when nothing changed", () => {
    expect(nextActionChange(null, null)).toBeNull();
    expect(nextActionChange(call, { ...call })).toBeNull();
  });
  it("shows the note for the type other", () => {
    const other: NextAction = { type: "other", due_date: "2026-11-25", note: "Send the NDA" };
    expect(nextActionChange(null, other)?.detail).toBe("Next action set: Other (Send the NDA), due 25 Nov 2026");
  });
});

describe("completeNextAction", () => {
  it("logs the completed action with the outcome note", () => {
    expect(completeNextAction(call, "  Agreed to a second call  ")).toEqual({
      record: "opportunity",
      entry_type: "next_action_completed",
      detail: "Call decision maker completed. Outcome: Agreed to a second call",
    });
  });
  it("works without an outcome note, which is optional", () => {
    expect(completeNextAction(call, null).detail).toBe("Call decision maker completed");
    expect(completeNextAction(call, "   ").detail).toBe("Call decision maker completed");
  });
});
