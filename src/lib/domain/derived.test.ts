import { describe, expect, it } from "vitest";
import { isOpen, isOverdue, lastActivity, needsAttention, openOpportunityCount } from "./derived";
import type { NextAction } from "./types";

const today = "2026-11-20";
const action = (due_date: string): NextAction => ({ type: "follow_up", due_date, note: null });

describe("isOpen", () => {
  it("is true for the four open stages only", () => {
    expect(["new", "qualified", "proposal", "negotiation"].every((s) => isOpen(s as never))).toBe(true);
    expect(isOpen("won")).toBe(false);
    expect(isOpen("lost")).toBe(false);
  });
});

describe("isOverdue", () => {
  it("is true only when the due date is before today", () => {
    expect(isOverdue(action("2026-11-19"), today)).toBe(true);
    expect(isOverdue(action("2026-11-20"), today)).toBe(false);
    expect(isOverdue(action("2026-11-21"), today)).toBe(false);
  });
  it("is false without a next action", () => {
    expect(isOverdue(null, today)).toBe(false);
  });
});

describe("needsAttention", () => {
  it("flags an open opportunity without a next action", () => {
    expect(needsAttention({ stage: "new" }, null, today)).toBe(true);
    expect(needsAttention({ stage: "negotiation" }, null, today)).toBe(true);
  });
  it("flags an overdue next action in any stage, including closed ones", () => {
    expect(needsAttention({ stage: "qualified" }, action("2026-11-01"), today)).toBe(true);
    expect(needsAttention({ stage: "won" }, action("2026-11-01"), today)).toBe(true);
    expect(needsAttention({ stage: "lost" }, action("2026-11-01"), today)).toBe(true);
  });
  it("never flags a closed opportunity that has no next action", () => {
    expect(needsAttention({ stage: "won" }, null, today)).toBe(false);
    expect(needsAttention({ stage: "lost" }, null, today)).toBe(false);
  });
  it("does not flag an open opportunity with a next action that is not overdue", () => {
    expect(needsAttention({ stage: "proposal" }, action("2026-11-20"), today)).toBe(false);
    expect(needsAttention({ stage: "proposal" }, action("2027-01-01"), today)).toBe(false);
  });
  it("does not flag a closed opportunity with a future next action", () => {
    expect(needsAttention({ stage: "won" }, action("2026-12-01"), today)).toBe(false);
  });
});

describe("lastActivity", () => {
  it("is the newest timeline entry", () => {
    expect(
      lastActivity(["2026-11-01T10:00:00Z", "2026-11-18T09:00:00Z", "2026-10-30T12:00:00Z"]),
    ).toBe("2026-11-18T09:00:00Z");
  });
  it("is null when there are no entries", () => {
    expect(lastActivity([])).toBeNull();
  });
});

describe("openOpportunityCount", () => {
  it("counts non-archived opportunities that are open", () => {
    expect(
      openOpportunityCount([
        { stage: "new", archived: false },
        { stage: "negotiation", archived: false },
        { stage: "qualified", archived: true },
        { stage: "won", archived: false },
        { stage: "lost", archived: false },
      ]),
    ).toBe(2);
  });
});
