import { describe, expect, it } from "vitest";
import { planStageChange } from "./stage-change";
import { makeFullOpportunity, makeOpportunity } from "./test-helpers";

const today = "2026-11-20";
const prospect = { company_relationship: "prospect" as const };
const customer = { company_relationship: "customer" as const };

describe("planStageChange: unchanged and backward moves", () => {
  it("does nothing when the stage is the same", () => {
    expect(planStageChange(makeOpportunity(), "new", today, {}, prospect)).toEqual({ status: "unchanged" });
  });

  it("always allows a move to an earlier stage and removes no data", () => {
    const opp = makeFullOpportunity({ stage: "negotiation" });
    const result = planStageChange(opp, "qualified", today, {}, prospect);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toEqual({ stage: "qualified" });
    expect(result.next.deal_value).toBe(50000);
    expect(result.next.win_percentage).toBe(60);
    expect(result.timeline).toEqual([
      { record: "opportunity", entry_type: "stage_changed", detail: "Stage changed from Negotiation to Qualified" },
    ]);
  });
});

describe("planStageChange: moving forward", () => {
  it("moves forward when the gate is met", () => {
    const opp = makeFullOpportunity({ stage: "qualified" });
    const result = planStageChange(opp, "proposal", today, {}, prospect);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toEqual({ stage: "proposal" });
    expect(result.next.closed_date).toBeNull();
  });

  it("asks for exactly the missing fields and changes nothing", () => {
    const opp = makeOpportunity({ stage: "new" });
    const result = planStageChange(opp, "qualified", today, {}, prospect);
    expect(result).toEqual({ status: "needs_input", missing: ["expected_close_date", "propositions"] });
  });

  it("asks for all skipped gates at once", () => {
    const result = planStageChange(makeOpportunity(), "negotiation", today, {}, prospect);
    expect(result.status).toBe("needs_input");
    if (result.status !== "needs_input") return;
    expect(result.missing).toHaveLength(6);
  });

  it("completes the move once the dialog fields are supplied, and stores them", () => {
    const result = planStageChange(
      makeOpportunity(),
      "qualified",
      today,
      { expected_close_date: "2027-02-01", propositions: [2, 3] },
      prospect,
    );
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toEqual({
      stage: "qualified",
      expected_close_date: "2027-02-01",
      propositions: [2, 3],
    });
  });

  it("still asks when the supplied fields do not cover the gate", () => {
    const result = planStageChange(makeOpportunity(), "qualified", today, { expected_close_date: "2027-02-01" }, prospect);
    expect(result).toEqual({ status: "needs_input", missing: ["propositions"] });
  });

  it("rejects supplied values that are invalid", () => {
    const opp = makeFullOpportunity({ stage: "qualified", project_start_date: null, project_end_date: null, deal_value: null });
    const result = planStageChange(
      opp,
      "proposal",
      today,
      { deal_value: 1000, project_start_date: "2027-05-01", project_end_date: "2027-04-01" },
      prospect,
    );
    expect(result.status).toBe("invalid");
    if (result.status !== "invalid") return;
    expect(result.errors.map((e) => e.code)).toContain("end_before_start");
  });
});

describe("planStageChange: closing", () => {
  const negotiation = makeFullOpportunity({ stage: "negotiation" });

  it("needs a closing reason to close", () => {
    expect(planStageChange(negotiation, "won", today, {}, prospect)).toEqual({
      status: "needs_input",
      missing: ["closing_reason"],
    });
    expect(planStageChange(negotiation, "lost", today, {}, prospect)).toEqual({
      status: "needs_input",
      missing: ["closing_reason"],
    });
  });

  it("sets the closed date to today and records the reason", () => {
    const result = planStageChange(negotiation, "lost", today, { closing_reason: "competitor" }, prospect);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toEqual({ stage: "lost", closing_reason: "competitor", closed_date: today });
    expect(result.timeline).toEqual([
      {
        record: "opportunity",
        entry_type: "stage_changed",
        detail: "Stage changed from Negotiation to Lost. Closing reason: Competitor",
      },
    ]);
  });

  it("can close as Lost straight from New with only a reason", () => {
    const result = planStageChange(makeOpportunity(), "lost", today, { closing_reason: "no_budget" }, prospect);
    expect(result.status).toBe("ok");
  });

  it("rejects a reason from the wrong list as a missing reason", () => {
    const result = planStageChange(negotiation, "won", today, { closing_reason: "competitor" }, prospect);
    expect(result).toEqual({ status: "needs_input", missing: ["closing_reason"] });
  });

  it("requires a note when the reason is other", () => {
    const result = planStageChange(negotiation, "won", today, { closing_reason: "other" }, prospect);
    expect(result).toEqual({ status: "needs_input", missing: ["closing_note"] });
    const done = planStageChange(negotiation, "won", today, { closing_reason: "other", closing_note: "Referral" }, prospect);
    expect(done.status).toBe("ok");
  });
});

describe("planStageChange: relationship promotion", () => {
  const negotiation = makeFullOpportunity({ stage: "negotiation", name: "Loyalty app" });

  it("promotes a prospect to customer when the opportunity is won", () => {
    const result = planStageChange(negotiation, "won", today, { closing_reason: "price" }, prospect);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.promoteCompany).toBe(true);
    expect(result.timeline).toContainEqual({
      record: "company",
      entry_type: "relationship_promoted",
      detail: 'Became a Customer after the opportunity "Loyalty app" was won',
    });
  });

  it("does nothing for a company that is already a customer", () => {
    const result = planStageChange(negotiation, "won", today, { closing_reason: "price" }, customer);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.promoteCompany).toBe(false);
    expect(result.timeline.some((e) => e.entry_type === "relationship_promoted")).toBe(false);
  });

  it("never promotes on Lost", () => {
    const result = planStageChange(negotiation, "lost", today, { closing_reason: "price" }, prospect);
    expect(result.status === "ok" && result.promoteCompany).toBe(false);
  });
});

describe("planStageChange: reopening", () => {
  const won = makeFullOpportunity({
    stage: "won",
    closing_reason: "solution_fit",
    closing_note: null,
    closed_date: "2026-10-05",
  });

  it("is allowed for anyone, clears the closing fields and logs it", () => {
    const result = planStageChange(won, "negotiation", today, {}, customer);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toEqual({
      stage: "negotiation",
      closing_reason: null,
      closed_date: null,
    });
    expect(result.timeline).toEqual([
      { record: "opportunity", entry_type: "stage_changed", detail: "Stage changed from Won to Negotiation" },
      {
        record: "opportunity",
        entry_type: "reopened",
        detail: "Reopened. The earlier outcome was Won, reason: Solution fit",
      },
    ]);
  });

  it("keeps the earlier reason in the timeline even when the note is set", () => {
    const lost = makeFullOpportunity({ stage: "lost", closing_reason: "other", closing_note: "Went in-house", closed_date: "2026-09-01" });
    const result = planStageChange(lost, "qualified", today, {}, prospect);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toMatchObject({ closing_reason: null, closing_note: null, closed_date: null });
    expect(result.timeline[1].detail).toBe("Reopened. The earlier outcome was Lost, reason: Other (Went in-house)");
  });

  it("requires a new closing reason to close again", () => {
    const result = planStageChange(
      { ...won, stage: "negotiation", closing_reason: null, closed_date: null },
      "won",
      today,
      {},
      customer,
    );
    expect(result).toEqual({ status: "needs_input", missing: ["closing_reason"] });
  });

  it("does not promote again when a reopened opportunity is won again", () => {
    const reopened = makeFullOpportunity({ stage: "negotiation" });
    const result = planStageChange(reopened, "won", today, { closing_reason: "speed" }, customer);
    expect(result.status === "ok" && result.promoteCompany).toBe(false);
  });
});

describe("planStageChange: Won and Lost directly", () => {
  const won = makeFullOpportunity({ stage: "won", closing_reason: "solution_fit", closed_date: "2026-10-05" });

  it("needs a new reason to go from Won to Lost, even if the old one would also fit", () => {
    const priceWon = { ...won, closing_reason: "price" as const };
    expect(planStageChange(priceWon, "lost", today, {}, customer)).toEqual({
      status: "needs_input",
      missing: ["closing_reason"],
    });
  });

  it("moves from Won to Lost with a new reason and a new closed date", () => {
    const result = planStageChange(won, "lost", today, { closing_reason: "timing" }, customer);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.changes).toMatchObject({ stage: "lost", closing_reason: "timing", closed_date: today });
  });

  it("needs a new reason to go from Lost to Won", () => {
    const lost = makeFullOpportunity({ stage: "lost", closing_reason: "price", closed_date: "2026-10-05" });
    expect(planStageChange(lost, "won", today, {}, prospect)).toEqual({
      status: "needs_input",
      missing: ["closing_reason"],
    });
  });
});

describe("planStageChange: review findings", () => {
  it("logs a deal value that the missing-fields dialog filled in (spec/02, Tracked changes)", () => {
    const opp = makeOpportunity({
      stage: "qualified",
      expected_close_date: "2027-01-31",
      propositions: [1],
    });
    const result = planStageChange(
      opp,
      "proposal",
      today,
      { deal_value: 80000, project_start_date: "2027-03-01", project_end_date: "2027-09-01" },
      prospect,
    );
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.timeline.map((e) => e.entry_type)).toContain("deal_value_changed");
  });

  it("applies the gates when a Lost opportunity is reopened to a later stage than it had", () => {
    // Lost from New: no deal value yet. Reopening straight into Proposal must still ask for it.
    const lostEarly = makeOpportunity({
      stage: "lost",
      closing_reason: "price",
      closed_date: "2026-10-05",
    });
    const result = planStageChange(lostEarly, "proposal", today, {}, prospect);
    expect(result.status).toBe("needs_input");
    if (result.status !== "needs_input") return;
    expect(result.missing).toEqual(
      expect.arrayContaining(["expected_close_date", "propositions", "deal_value"]),
    );
  });

  it("still reopens a Won opportunity to any open stage without asking", () => {
    const won = makeFullOpportunity({ stage: "won", closing_reason: "speed", closed_date: "2026-10-05" });
    expect(planStageChange(won, "negotiation", today, {}, customer).status).toBe("ok");
  });
});
