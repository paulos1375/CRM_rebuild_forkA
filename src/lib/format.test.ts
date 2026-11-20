import { describe, expect, it } from "vitest";
import { formatDate, formatEuro, formatEuroCompact } from "./format";

describe("formatEuro", () => {
  it("writes whole euros with a thousands separator", () => {
    expect(formatEuro(120000)).toBe("€120,000");
    expect(formatEuro(0)).toBe("€0");
  });
});

describe("formatEuroCompact", () => {
  it("uses k and m for board headers", () => {
    expect(formatEuroCompact(120000)).toBe("€120k");
    expect(formatEuroCompact(1500000)).toBe("€1.5m");
    expect(formatEuroCompact(900)).toBe("€900");
  });
});

describe("formatDate", () => {
  it("writes a calendar date like 20 Nov 2026", () => {
    expect(formatDate("2026-11-20")).toBe("20 Nov 2026");
    expect(formatDate("2026-09-05")).toBe("5 Sep 2026");
  });
  it("rejects anything that is not a calendar date", () => {
    expect(() => formatDate("20/11/2026")).toThrow();
  });
});
