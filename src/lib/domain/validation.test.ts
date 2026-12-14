import { describe, expect, it } from "vitest";
import { isValidEmail, validateName, validateOpportunityValues } from "./validation";
import { makeFullOpportunity, makeOpportunity } from "./test-helpers";

const today = "2026-11-20";
const codes = (r: ReturnType<typeof validateOpportunityValues>) => r.errors.map((e) => `${e.field}:${e.code}`);

describe("validateName", () => {
  it("trims and accepts 1 to 200 characters", () => {
    expect(validateName("  Acme  ")).toEqual({ ok: true, value: "Acme" });
    expect(validateName("a".repeat(200)).ok).toBe(true);
  });
  it("rejects empty, blank and too long names", () => {
    expect(validateName("")).toEqual({ ok: false, code: "required" });
    expect(validateName("   ")).toEqual({ ok: false, code: "required" });
    expect(validateName("a".repeat(201))).toEqual({ ok: false, code: "too_long" });
  });
});

describe("isValidEmail", () => {
  it("accepts things that look like an email address", () => {
    expect(isValidEmail("eva@brightwave.example")).toBe(true);
    expect(isValidEmail("a.b+c@sub.example.nl")).toBe(true);
  });
  it("rejects things that do not", () => {
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("a b@c.nl")).toBe(false);
    expect(isValidEmail("@c.nl")).toBe(false);
  });
  it("rejects empty parts in the domain", () => {
    expect(isValidEmail("a@b..nl")).toBe(false);
    expect(isValidEmail("a@.b.nl")).toBe(false);
    expect(isValidEmail("a@b.nl.")).toBe(false);
  });
  it("answers a very long input at once", () => {
    const start = Date.now();
    expect(isValidEmail("a@" + "b.".repeat(50_000))).toBe(false);
    expect(isValidEmail("a@" + "b".repeat(100_000))).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe("validateOpportunityValues", () => {
  it("accepts a fully filled opportunity", () => {
    expect(validateOpportunityValues(makeFullOpportunity(), today)).toEqual({ errors: [], warnings: [] });
  });

  it("accepts a deal value of 0 and rejects a negative one", () => {
    expect(codes(validateOpportunityValues(makeOpportunity({ deal_value: 0 }), today))).toEqual([]);
    expect(codes(validateOpportunityValues(makeOpportunity({ deal_value: -1 }), today))).toEqual(["deal_value:out_of_range"]);
  });

  it("limits the win percentage to whole numbers from 0 to 100", () => {
    for (const ok of [0, 50, 100]) {
      expect(codes(validateOpportunityValues(makeOpportunity({ win_percentage: ok }), today))).toEqual([]);
    }
    expect(codes(validateOpportunityValues(makeOpportunity({ win_percentage: 101 }), today))).toEqual(["win_percentage:out_of_range"]);
    expect(codes(validateOpportunityValues(makeOpportunity({ win_percentage: -1 }), today))).toEqual(["win_percentage:out_of_range"]);
    expect(codes(validateOpportunityValues(makeOpportunity({ win_percentage: 12.5 }), today))).toEqual(["win_percentage:not_whole_number"]);
  });

  it("rejects an end date before the start date, but allows the same day", () => {
    const bad = makeOpportunity({ project_start_date: "2027-05-01", project_end_date: "2027-04-30" });
    expect(codes(validateOpportunityValues(bad, today))).toEqual(["project_end_date:end_before_start"]);
    const same = makeOpportunity({ project_start_date: "2027-05-01", project_end_date: "2027-05-01" });
    expect(codes(validateOpportunityValues(same, today))).toEqual([]);
  });

  it("warns, but does not fail, for an expected close date in the past", () => {
    const result = validateOpportunityValues(makeOpportunity({ expected_close_date: "2026-11-19" }), today);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([{ field: "expected_close_date", code: "close_date_in_past" }]);
    expect(validateOpportunityValues(makeOpportunity({ expected_close_date: "2026-11-20" }), today).warnings).toEqual([]);
  });

  it("does not warn about a past close date on a closed opportunity", () => {
    const won = makeFullOpportunity({ stage: "won", expected_close_date: "2026-01-01", closing_reason: "price", closed_date: "2026-01-05" });
    expect(validateOpportunityValues(won, today).warnings).toEqual([]);
  });

  it("rejects impossible dates", () => {
    expect(codes(validateOpportunityValues(makeOpportunity({ expected_close_date: "2026-02-30" }), today))).toEqual(["expected_close_date:invalid_date"]);
  });

  it("requires the reason to fit the closed stage, and a note for other", () => {
    const wrong = makeFullOpportunity({ stage: "won", closing_reason: "competitor", closed_date: "2026-11-01" });
    expect(codes(validateOpportunityValues(wrong, today))).toEqual(["closing_reason:invalid_reason"]);
    const noNote = makeFullOpportunity({ stage: "lost", closing_reason: "other", closed_date: "2026-11-01" });
    expect(codes(validateOpportunityValues(noNote, today))).toEqual(["closing_note:note_required"]);
  });

  it("checks the name length", () => {
    expect(codes(validateOpportunityValues(makeOpportunity({ name: "a".repeat(201) }), today))).toEqual(["name:too_long"]);
  });
});
