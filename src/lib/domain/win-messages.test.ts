import { describe, expect, it } from "vitest";
import { buildWinMessage, messageKindOf, type WinMessageData } from "./win-messages";

const data: WinMessageData = {
  company: "Acme",
  opportunity: "Cloud migration",
  dealValue: 125000,
  owner: "Anna",
  contacts: [
    { name: "Dana Smith", role: "decision_maker", email: "dana@acme.example" },
    { name: "Eli Jones", role: "champion", email: null },
  ],
  expectedCloseDate: "2026-12-15",
};

describe("messageKindOf", () => {
  it("offers a message on the two win communication tasks only", () => {
    expect(messageKindOf("announce_win")).toBe("internal");
    expect(messageKindOf("communicate_win")).toBe("external");
    expect(messageKindOf("handover")).toBeNull();
    expect(messageKindOf(null)).toBeNull();
  });
});

describe("buildWinMessage (spec/08, Win communication messages)", () => {
  it("fills the internal message with value, owner, contacts and the close date", () => {
    const m = buildWinMessage("internal", data);
    expect(m.subject).toBe("We won Cloud migration at Acme");
    expect(m.body).toContain("Good news: Acme has chosen us for Cloud migration with a value of €125,000.");
    expect(m.body).toContain("Anna led the deal.");
    expect(m.body).toContain("Contacts at the customer: Dana Smith (Decision maker), Eli Jones (Champion).");
    expect(m.body).toContain("Expected close date: 15 Dec 2026.");
    expect(m.body).toContain("Scheduling and kickoff are next.");
    expect(m.recipients).toEqual([]);
  });

  it("leaves out a missing value or date together with its sentence, never a gap", () => {
    const m = buildWinMessage("internal", { ...data, dealValue: null, expectedCloseDate: null, contacts: [] });
    expect(m.body).toBe("Good news: Acme has chosen us for Cloud migration. Anna led the deal. Scheduling and kickoff are next.");
    expect(m.body).not.toMatch(/\{|null|undefined|  /);
  });

  it("makes the external message and lists the decision makers' addresses to copy", () => {
    const m = buildWinMessage("external", data);
    expect(m.subject).toBe("Thank you, Acme");
    expect(m.body).toBe(
      "Thank you for choosing us for Cloud migration. We are looking forward to working with you. Next, we will agree the dates and the team with you, and plan the kickoff.",
    );
    expect(m.recipients).toEqual(["dana@acme.example"]);
  });

  it("lists only decision makers that have an email address", () => {
    const m = buildWinMessage("external", { ...data, contacts: [{ name: "X", role: "decision_maker", email: null }, { name: "Y", role: "champion", email: "y@acme.example" }] });
    expect(m.recipients).toEqual([]);
  });
});
