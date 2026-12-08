import { describe, expect, it } from "vitest";
import { cleanNoteText } from "./notes";
import { completeNextAction, validateNextAction, validateOutcomeNote } from "./next-action";
import { makeFullOpportunity } from "./test-helpers";
import { FREE_TEXT_MAX_LENGTH, validateFreeText, validateOpportunityValues } from "./validation";

const long = (n: number) => "a".repeat(n);

describe("free text limit (spec/04, Validation)", () => {
  it("is 5,000 characters", () => {
    expect(FREE_TEXT_MAX_LENGTH).toBe(5000);
  });
});

describe("validateFreeText", () => {
  it("accepts text up to the limit, and nothing", () => {
    expect(validateFreeText(long(5000))).toEqual({ ok: true });
    expect(validateFreeText("")).toEqual({ ok: true });
    expect(validateFreeText(null)).toEqual({ ok: true });
    expect(validateFreeText(undefined)).toEqual({ ok: true });
  });
  it("refuses a longer text, never cutting it off", () => {
    expect(validateFreeText(long(5001))).toEqual({ ok: false, code: "text_too_long" });
  });
  it("measures what is stored, so spaces around the text do not count", () => {
    expect(validateFreeText(`  ${long(5000)}  `)).toEqual({ ok: true });
  });
  it("counts characters, not bytes", () => {
    expect(validateFreeText("é".repeat(5000))).toEqual({ ok: true });
    expect(validateFreeText("😀".repeat(5000))).toEqual({ ok: true });
    expect(validateFreeText("😀".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
  });
});

describe("cleanNoteText", () => {
  it("trims a note", () => {
    expect(cleanNoteText("  hello  ")).toEqual({ ok: true, value: "hello" });
  });
  it("needs text", () => {
    for (const bad of ["", "   ", null, undefined, 5, {}]) expect(cleanNoteText(bad)).toEqual({ ok: false, code: "required" });
  });
  it("refuses a note over 5,000 characters, and accepts exactly 5,000", () => {
    expect(cleanNoteText(long(5000)).ok).toBe(true);
    expect(cleanNoteText(long(5001))).toEqual({ ok: false, code: "text_too_long" });
  });
});

describe("the closing note", () => {
  it("is refused over 5,000 characters", () => {
    const opportunity = makeFullOpportunity({ stage: "lost", closing_reason: "other", closing_note: long(5001) });
    const errors = validateOpportunityValues(opportunity, "2026-11-20").errors.map((e) => `${e.field}:${e.code}`);
    expect(errors).toContain("closing_note:text_too_long");
  });
  it("is accepted at 5,000 characters", () => {
    const opportunity = makeFullOpportunity({ stage: "lost", closing_reason: "other", closing_note: long(5000) });
    const errors = validateOpportunityValues(opportunity, "2026-11-20").errors.map((e) => `${e.field}:${e.code}`);
    expect(errors).not.toContain("closing_note:text_too_long");
  });
});

describe("the note of a next action", () => {
  const action = { type: "other" as const, due_date: "2026-12-01", note: null as string | null };
  it("is refused over 5,000 characters", () => {
    expect(validateNextAction({ ...action, note: long(5001) })).toContainEqual({ field: "note", code: "text_too_long" });
  });
  it("is accepted at 5,000 characters", () => {
    expect(validateNextAction({ ...action, note: long(5000) })).toEqual([]);
  });
});

describe("the outcome note of a completed next action", () => {
  it("is refused over 5,000 characters", () => {
    expect(validateOutcomeNote(long(5001))).toEqual([{ field: "outcome", code: "text_too_long" }]);
  });
  it("is accepted at 5,000 characters, empty or missing", () => {
    expect(validateOutcomeNote(long(5000))).toEqual([]);
    expect(validateOutcomeNote("")).toEqual([]);
    expect(validateOutcomeNote(null)).toEqual([]);
  });
  it("keeps the timeline entry within its 11,000 character limit at the longest legal texts", () => {
    // Two texts of 5,000 characters, the note of a next action of type Other and its outcome, plus the system's wording.
    const entry = completeNextAction({ type: "other", due_date: "2026-12-01", note: long(5000) }, long(5000));
    expect(entry.detail.length).toBeLessThanOrEqual(11000);
    const plain = completeNextAction({ type: "follow_up", due_date: "2026-12-01", note: null }, long(5000));
    expect(plain.detail.length).toBeLessThanOrEqual(5100);
  });
});
