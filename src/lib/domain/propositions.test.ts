import { describe, expect, it } from "vitest";
import { isDuplicatePropositionName, sanitizePropositionName } from "./propositions";

describe("sanitizePropositionName", () => {
  it("trims the name", () => {
    expect(sanitizePropositionName("  Software Factory ")).toEqual({ ok: true, value: "Software Factory" });
  });
  it("requires a name", () => {
    expect(sanitizePropositionName("   ")).toEqual({ ok: false, code: "required" });
    expect(sanitizePropositionName(undefined)).toEqual({ ok: false, code: "required" });
    expect(sanitizePropositionName(42)).toEqual({ ok: false, code: "required" });
  });
  it("allows 200 characters and refuses more", () => {
    expect(sanitizePropositionName("a".repeat(200)).ok).toBe(true);
    expect(sanitizePropositionName("a".repeat(201))).toEqual({ ok: false, code: "too_long" });
  });
});

describe("isDuplicatePropositionName", () => {
  const existing = [
    { id: 1, name: "Software Factory" },
    { id: 2, name: "Craft Database" },
    { id: 3, name: "Old Offer" },
  ];
  it("finds the same name, ignoring case and surrounding spaces", () => {
    expect(isDuplicatePropositionName("software factory", existing)).toBe(true);
    expect(isDuplicatePropositionName("  CRAFT DATABASE ", existing)).toBe(true);
  });
  it("counts propositions that are no longer active too, because the list passed in has them all", () => {
    expect(isDuplicatePropositionName("Old Offer", existing)).toBe(true);
  });
  it("allows a name nobody has", () => {
    expect(isDuplicatePropositionName("Digital Transformation", existing)).toBe(false);
    expect(isDuplicatePropositionName("Software", existing)).toBe(false);
  });
  it("does not count the proposition being renamed against itself", () => {
    expect(isDuplicatePropositionName("software factory", existing, 1)).toBe(false);
    expect(isDuplicatePropositionName("craft database", existing, 1)).toBe(true);
  });
  it("treats inner spacing as part of the name", () => {
    expect(isDuplicatePropositionName("Software  Factory", existing)).toBe(false);
  });
});
