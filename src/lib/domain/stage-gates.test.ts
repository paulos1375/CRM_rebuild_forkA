import { describe, expect, it } from "vitest";
import { gatedFields, isFilled, missingFields } from "./stage-gates";
import { makeFullOpportunity, makeOpportunity } from "./test-helpers";

describe("missingFields: entering an open stage", () => {
  it("asks for nothing when entering New", () => {
    expect(missingFields(makeOpportunity(), "new")).toEqual([]);
  });

  it("asks for expected close date and a proposition when entering Qualified", () => {
    expect(missingFields(makeOpportunity(), "qualified")).toEqual(["expected_close_date", "propositions"]);
    expect(
      missingFields(makeOpportunity({ expected_close_date: "2027-01-31" }), "qualified"),
    ).toEqual(["propositions"]);
  });

  it("asks for deal value and both project dates when entering Proposal", () => {
    const qualified = makeOpportunity({
      stage: "qualified",
      expected_close_date: "2027-01-31",
      propositions: [1],
    });
    expect(missingFields(qualified, "proposal")).toEqual([
      "deal_value",
      "project_start_date",
      "project_end_date",
    ]);
  });

  it("asks for the win percentage when entering Negotiation", () => {
    const proposal = makeFullOpportunity({ stage: "proposal", win_percentage: null });
    expect(missingFields(proposal, "negotiation")).toEqual(["win_percentage"]);
  });

  it("treats a win percentage of 0 and a deal value of 0 as filled in", () => {
    const opp = makeFullOpportunity({ stage: "proposal", win_percentage: 0, deal_value: 0 });
    expect(missingFields(opp, "negotiation")).toEqual([]);
  });

  it("asks for every skipped gate at once", () => {
    expect(missingFields(makeOpportunity(), "negotiation")).toEqual([
      "expected_close_date",
      "propositions",
      "deal_value",
      "project_start_date",
      "project_end_date",
      "win_percentage",
    ]);
  });

  it("only asks for what is still missing when moving forward again", () => {
    // Was in Negotiation, moved back to Qualified, everything is still filled in.
    const back = makeFullOpportunity({ stage: "qualified" });
    expect(missingFields(back, "negotiation")).toEqual([]);
    // One field is gone, so only that one is asked for.
    expect(missingFields({ ...back, deal_value: null }, "negotiation")).toEqual(["deal_value"]);
  });

  it("does not count an empty proposition list or blank text as filled in", () => {
    expect(missingFields(makeOpportunity({ propositions: [], expected_close_date: "2027-01-31" }), "qualified"))
      .toEqual(["propositions"]);
    expect(missingFields(makeOpportunity({ name: "   " }), "new")).toEqual(["name"]);
  });
});

describe("missingFields: entering a closed stage", () => {
  it("asks for a closing reason when entering Lost from any stage, and nothing else", () => {
    expect(missingFields(makeOpportunity(), "lost")).toEqual(["closing_reason"]);
    expect(missingFields(makeFullOpportunity({ stage: "negotiation" }), "lost")).toEqual(["closing_reason"]);
  });

  it("does not ask Lost for the gates of the stages it skips", () => {
    const missing = missingFields(makeOpportunity(), "lost");
    expect(missing).not.toContain("deal_value");
    expect(missing).not.toContain("expected_close_date");
  });

  it("asks Won for every gate up to Negotiation plus a closing reason", () => {
    expect(missingFields(makeOpportunity(), "won")).toEqual([
      "expected_close_date",
      "propositions",
      "deal_value",
      "project_start_date",
      "project_end_date",
      "win_percentage",
      "closing_reason",
    ]);
  });

  it("accepts a reason that belongs to the target list", () => {
    const base = makeFullOpportunity({ stage: "negotiation" });
    expect(missingFields({ ...base, closing_reason: "solution_fit" }, "won")).toEqual([]);
    expect(missingFields({ ...base, closing_reason: "competitor" }, "lost")).toEqual([]);
  });

  it("rejects a reason that belongs to the other list", () => {
    const base = makeFullOpportunity({ stage: "negotiation" });
    expect(missingFields({ ...base, closing_reason: "competitor" }, "won")).toEqual(["closing_reason"]);
    expect(missingFields({ ...base, closing_reason: "solution_fit" }, "lost")).toEqual(["closing_reason"]);
  });

  it("accepts price for both outcomes", () => {
    const base = makeFullOpportunity({ stage: "negotiation", closing_reason: "price" });
    expect(missingFields(base, "won")).toEqual([]);
    expect(missingFields(base, "lost")).toEqual([]);
  });

  it("asks for a closing note when the reason is other", () => {
    const base = makeFullOpportunity({ stage: "negotiation", closing_reason: "other" });
    expect(missingFields(base, "won")).toEqual(["closing_note"]);
    expect(missingFields({ ...base, closing_note: "  " }, "lost")).toEqual(["closing_note"]);
    expect(missingFields({ ...base, closing_note: "Client went in-house" }, "lost")).toEqual([]);
  });
});

describe("gatedFields", () => {
  it("lists the fields an opportunity in that stage must keep filled in", () => {
    expect(gatedFields("new")).toEqual(["name", "company_id", "owner_id"]);
    expect(gatedFields("qualified")).toEqual(["name", "company_id", "owner_id", "expected_close_date", "propositions"]);
    expect(gatedFields("negotiation")).toContain("win_percentage");
    expect(gatedFields("negotiation")).toContain("deal_value");
  });
  it("follows the same stages as missingFields, so Lost needs only the first gate", () => {
    expect(gatedFields("lost")).toEqual(["name", "company_id", "owner_id"]);
    expect(gatedFields("won")).toEqual(gatedFields("negotiation"));
  });
});

describe("isFilled", () => {
  it("is false for empty values and true for a zero", () => {
    expect(isFilled(makeOpportunity({ deal_value: 0 }), "deal_value")).toBe(true);
    expect(isFilled(makeOpportunity({ deal_value: null }), "deal_value")).toBe(false);
    expect(isFilled(makeOpportunity({ propositions: [] }), "propositions")).toBe(false);
    expect(isFilled(makeOpportunity({ name: " " }), "name")).toBe(false);
  });
});
