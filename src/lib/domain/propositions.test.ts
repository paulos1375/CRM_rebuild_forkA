import { describe, expect, it } from "vitest";
import { sanitizePropositionName } from "./propositions";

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
