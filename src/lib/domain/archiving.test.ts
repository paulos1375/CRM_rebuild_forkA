import { describe, expect, it } from "vitest";
import { archiveEntry, canRestoreOpportunity } from "./archiving";

describe("canRestoreOpportunity", () => {
  it("refuses an open opportunity whose company is archived", () => {
    expect(canRestoreOpportunity("new", true)).toBe(false);
  });
  it("allows it when the company is active", () => {
    expect(canRestoreOpportunity("new", false)).toBe(true);
  });
  it("allows a closed opportunity under an archived company", () => {
    expect(canRestoreOpportunity("won", true)).toBe(true);
    expect(canRestoreOpportunity("lost", true)).toBe(true);
  });
});

describe("archiveEntry", () => {
  it("logs archiving and restoring on the record", () => {
    expect(archiveEntry("company", true)).toEqual({ record: "company", entry_type: "archived", detail: "Company archived" });
    expect(archiveEntry("contact", false)).toEqual({ record: "contact", entry_type: "restored", detail: "Contact restored" });
    expect(archiveEntry("opportunity", true).detail).toBe("Opportunity archived");
  });
});
