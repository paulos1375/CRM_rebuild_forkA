import { describe, expect, it } from "vitest";
import { canArchiveCompany, canLinkContact, contactIsElsewhere, isUsableCompany } from "./relations";

describe("canLinkContact", () => {
  it("allows a contact of the opportunity's own company", () => {
    expect(canLinkContact(5, 5)).toBe(true);
  });
  it("refuses a contact of another company or without a company", () => {
    expect(canLinkContact(5, 6)).toBe(false);
    expect(canLinkContact(null, 6)).toBe(false);
  });
  it("refuses an archived contact, even of the right company", () => {
    expect(canLinkContact(5, 5, true)).toBe(false);
    expect(canLinkContact(5, 5, false)).toBe(true);
  });
});

describe("isUsableCompany", () => {
  it("accepts an existing company that is not archived", () => {
    expect(isUsableCompany({ archived: false })).toBe(true);
  });
  it("refuses a missing company", () => {
    expect(isUsableCompany(null)).toBe(false);
    expect(isUsableCompany(undefined)).toBe(false);
  });
  it("refuses an archived company", () => {
    expect(isUsableCompany({ archived: true })).toBe(false);
  });
});

describe("contactIsElsewhere", () => {
  it("is true when a linked contact now belongs to a different company", () => {
    expect(contactIsElsewhere(7, 5)).toBe(true);
    expect(contactIsElsewhere(null, 5)).toBe(true);
  });
  it("is false for a contact still at the opportunity's company", () => {
    expect(contactIsElsewhere(5, 5)).toBe(false);
  });
});

describe("canArchiveCompany", () => {
  it("is blocked while the company has open, non-archived opportunities", () => {
    expect(
      canArchiveCompany([
        { id: 1, stage: "qualified", archived: false },
        { id: 2, stage: "won", archived: false },
      ]),
    ).toEqual({ ok: false, blockedBy: [1] });
  });
  it("is allowed when everything is closed or archived", () => {
    expect(
      canArchiveCompany([
        { id: 1, stage: "won", archived: false },
        { id: 2, stage: "lost", archived: false },
        { id: 3, stage: "negotiation", archived: true },
      ]),
    ).toEqual({ ok: true });
    expect(canArchiveCompany([])).toEqual({ ok: true });
  });
});
