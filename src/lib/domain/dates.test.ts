import { describe, expect, it } from "vitest";
import { isValidIsoDate, toAmsterdamDate, todayInAmsterdam } from "./dates";

describe("todayInAmsterdam", () => {
  it("uses the Amsterdam date, not the UTC date, in winter (UTC+1)", () => {
    expect(todayInAmsterdam(new Date("2026-11-20T23:30:00Z"))).toBe("2026-11-21");
    expect(todayInAmsterdam(new Date("2026-11-20T22:59:00Z"))).toBe("2026-11-20");
  });
  it("uses the Amsterdam date in summer (UTC+2)", () => {
    expect(todayInAmsterdam(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(todayInAmsterdam(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
  });
});

describe("isValidIsoDate", () => {
  it("accepts real calendar dates", () => {
    expect(isValidIsoDate("2026-11-20")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });
  it("rejects impossible dates and other formats", () => {
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("20/11/2026")).toBe(false);
    expect(isValidIsoDate("2026-11-20T10:00:00Z")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });
});

describe("toAmsterdamDate", () => {
  it("turns a timestamp into the Amsterdam calendar date", () => {
    expect(toAmsterdamDate("2026-11-20T23:30:00Z")).toBe("2026-11-21");
    expect(toAmsterdamDate("2026-11-20T12:00:00+00:00")).toBe("2026-11-20");
    expect(toAmsterdamDate("2026-07-01T22:30:00.123456+00:00")).toBe("2026-07-02");
  });
});
