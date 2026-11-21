import { describe, expect, it } from "vitest";
import {
  findDuplicateCompanies,
  findDuplicateContacts,
  sanitizeNewCompany,
  sanitizeNewContact,
  sanitizeNewOpportunity,
  suggestCompanies,
} from "./record-creation";

describe("sanitizeNewCompany", () => {
  it("fills in the defaults: prospect and the current user", () => {
    const { values, errors } = sanitizeNewCompany({ name: " Acme " }, 7);
    expect(errors).toEqual([]);
    expect(values).toEqual({ name: "Acme", relationship: "prospect", owner_id: 7 });
  });
  it("keeps what the person chose over the defaults", () => {
    const { values } = sanitizeNewCompany({ name: "Acme", relationship: "customer", owner_id: 2, city: "Delft", size: null }, 7);
    expect(values).toMatchObject({ relationship: "customer", owner_id: 2, city: "Delft", size: null });
  });
  it("requires a name, even when the key is missing", () => {
    expect(sanitizeNewCompany({}, 7).errors).toEqual([{ field: "name", code: "required" }]);
    expect(sanitizeNewCompany({ name: "  " }, 7).errors).toEqual([{ field: "name", code: "required" }]);
    expect(sanitizeNewCompany("junk", 7).errors).toEqual([{ field: "name", code: "required" }]);
  });
  it("reports a name that is too long", () => {
    expect(sanitizeNewCompany({ name: "a".repeat(201) }, 7).errors).toEqual([{ field: "name", code: "too_long" }]);
  });
  it("drops keys it does not know", () => {
    expect(sanitizeNewCompany({ name: "A", archived: true, id: 4 }, 7).values).not.toHaveProperty("archived");
  });
});

describe("sanitizeNewContact", () => {
  it("requires first and last name", () => {
    expect(sanitizeNewContact({}, 7).errors).toEqual([
      { field: "first_name", code: "required" },
      { field: "last_name", code: "required" },
    ]);
  });
  it("defaults the owner and leaves the company empty", () => {
    const { values, errors } = sanitizeNewContact({ first_name: "Eva", last_name: "Bos" }, 7);
    expect(errors).toEqual([]);
    expect(values).toEqual({ first_name: "Eva", last_name: "Bos", owner_id: 7 });
  });
  it("checks the email when filled in", () => {
    expect(sanitizeNewContact({ first_name: "E", last_name: "B", email: "nope" }, 7).errors).toEqual([
      { field: "email", code: "invalid" },
    ]);
  });
});

describe("sanitizeNewOpportunity", () => {
  it("takes an existing company", () => {
    const { values, errors } = sanitizeNewOpportunity({ name: " Portal ", company_id: 3 }, 7);
    expect(errors).toEqual([]);
    expect(values).toEqual({ name: "Portal", company: { id: 3 }, owner_id: 7, priority: "medium" });
  });
  it("takes a new company with only a name", () => {
    const { values, errors } = sanitizeNewOpportunity({ name: "Portal", new_company_name: " Globex " }, 7);
    expect(errors).toEqual([]);
    expect(values.company).toEqual({ newName: "Globex" });
  });
  it("needs a company, either way, and a name", () => {
    expect(sanitizeNewOpportunity({ name: "Portal" }, 7).errors).toEqual([{ field: "company_id", code: "required" }]);
    expect(sanitizeNewOpportunity({ company_id: 3 }, 7).errors).toEqual([{ field: "name", code: "required" }]);
    expect(sanitizeNewOpportunity({ name: "P", new_company_name: "  " }, 7).errors).toEqual([
      { field: "company_id", code: "required" },
    ]);
  });
  it("refuses both an existing and a new company", () => {
    expect(sanitizeNewOpportunity({ name: "P", company_id: 3, new_company_name: "X" }, 7).errors).toEqual([
      { field: "company_id", code: "invalid" },
    ]);
  });
  it("accepts only known priorities and a whole company id", () => {
    expect(sanitizeNewOpportunity({ name: "P", company_id: 3, priority: "high" }, 7).values.priority).toBe("high");
    expect(sanitizeNewOpportunity({ name: "P", company_id: 3, priority: "urgent" }, 7).errors).toEqual([
      { field: "priority", code: "invalid" },
    ]);
    expect(sanitizeNewOpportunity({ name: "P", company_id: "3" }, 7).errors).toEqual([{ field: "company_id", code: "invalid" }]);
  });
  it("cannot set the stage or other fields at creation", () => {
    const { values } = sanitizeNewOpportunity({ name: "P", company_id: 3, stage: "won", deal_value: 5 }, 7);
    expect(values).not.toHaveProperty("stage");
    expect(values).not.toHaveProperty("deal_value");
  });
});

const companies = [
  { id: 1, name: "Acme Corp" },
  { id: 2, name: "acme   " },
  { id: 3, name: "Globex" },
  { id: 4, name: "Acme Logistics" },
];

describe("findDuplicateCompanies", () => {
  it("matches the same name ignoring case and surrounding spaces", () => {
    expect(findDuplicateCompanies("  ACME ", companies).map((c) => c.id)).toEqual([2]);
    expect(findDuplicateCompanies("globex", companies).map((c) => c.id)).toEqual([3]);
  });
  it("does not match a name that only contains the typed text", () => {
    expect(findDuplicateCompanies("Acme", companies).map((c) => c.id)).toEqual([2]);
    expect(findDuplicateCompanies("Glob", companies)).toEqual([]);
  });
  it("returns nothing for an empty name", () => {
    expect(findDuplicateCompanies("   ", companies)).toEqual([]);
  });
});

describe("suggestCompanies", () => {
  it("suggests companies whose name contains the typed text, ignoring case", () => {
    expect(suggestCompanies("acme", companies).map((c) => c.id)).toEqual([1, 2, 4]);
  });
  it("suggests nothing for an empty query and at most the limit", () => {
    expect(suggestCompanies("  ", companies)).toEqual([]);
    expect(suggestCompanies("a", companies, 2)).toHaveLength(2);
  });
});

describe("findDuplicateContacts", () => {
  const contacts = [
    { id: 1, name: "Eva Bos", email: "Eva@Acme.nl" },
    { id: 2, name: "No Mail", email: null },
  ];
  it("matches the same email ignoring case and surrounding spaces", () => {
    expect(findDuplicateContacts(" eva@acme.NL ", contacts).map((c) => c.id)).toEqual([1]);
  });
  it("never matches an empty email", () => {
    expect(findDuplicateContacts("", contacts)).toEqual([]);
    expect(findDuplicateContacts("  ", contacts)).toEqual([]);
  });
});
