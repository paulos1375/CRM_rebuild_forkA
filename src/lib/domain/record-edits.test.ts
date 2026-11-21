import { describe, expect, it } from "vitest";
import {
  companyChangeEntry,
  ownerChangeEntry,
  sanitizeCompanyInputs,
  sanitizeContactInputs,
} from "./record-edits";

describe("sanitizeCompanyInputs", () => {
  it("trims text and turns empty optional text into null", () => {
    const { values, errors } = sanitizeCompanyInputs({ name: "  Acme  ", city: "   ", country: " Netherlands " });
    expect(errors).toEqual([]);
    expect(values).toEqual({ name: "Acme", city: null, country: "Netherlands" });
  });
  it("requires a name and caps it at 200 characters", () => {
    expect(sanitizeCompanyInputs({ name: "   " }).errors).toEqual([{ field: "name", code: "required" }]);
    expect(sanitizeCompanyInputs({ name: "a".repeat(201) }).errors).toEqual([{ field: "name", code: "too_long" }]);
    expect(sanitizeCompanyInputs({ name: "a".repeat(200) }).errors).toEqual([]);
  });
  it("caps optional text at 200 characters", () => {
    expect(sanitizeCompanyInputs({ industry: "x".repeat(201) }).errors).toEqual([{ field: "industry", code: "too_long" }]);
  });
  it("accepts only known sizes and relationships", () => {
    expect(sanitizeCompanyInputs({ size: "11_50", relationship: "customer" }).errors).toEqual([]);
    expect(sanitizeCompanyInputs({ size: null }).values).toEqual({ size: null });
    expect(sanitizeCompanyInputs({ size: "huge" }).errors).toEqual([{ field: "size", code: "invalid" }]);
    expect(sanitizeCompanyInputs({ relationship: "partner" }).errors).toEqual([{ field: "relationship", code: "invalid" }]);
    expect(sanitizeCompanyInputs({ relationship: null }).errors).toEqual([{ field: "relationship", code: "invalid" }]);
  });
  it("requires a positive whole owner id", () => {
    expect(sanitizeCompanyInputs({ owner_id: 3 }).values).toEqual({ owner_id: 3 });
    expect(sanitizeCompanyInputs({ owner_id: "3" }).errors).toEqual([{ field: "owner_id", code: "invalid" }]);
    expect(sanitizeCompanyInputs({ owner_id: 0 }).errors).toEqual([{ field: "owner_id", code: "invalid" }]);
  });
  it("drops keys it does not know, such as archived", () => {
    expect(sanitizeCompanyInputs({ archived: true, id: 9, name: "A" }).values).toEqual({ name: "A" });
  });
  it("reports values of the wrong type", () => {
    expect(sanitizeCompanyInputs({ website: 5 }).errors).toEqual([{ field: "website", code: "invalid" }]);
    expect(sanitizeCompanyInputs("nope")).toEqual({ values: {}, errors: [] });
  });
});

describe("sanitizeContactInputs", () => {
  it("requires first and last name", () => {
    expect(sanitizeContactInputs({ first_name: "", last_name: " " }).errors).toEqual([
      { field: "first_name", code: "required" },
      { field: "last_name", code: "required" },
    ]);
  });
  it("checks that an email looks like one, and clears an empty one", () => {
    expect(sanitizeContactInputs({ email: "a@b.nl" }).values).toEqual({ email: "a@b.nl" });
    expect(sanitizeContactInputs({ email: "  " }).values).toEqual({ email: null });
    expect(sanitizeContactInputs({ email: "nope" }).errors).toEqual([{ field: "email", code: "invalid" }]);
  });
  it("does not check the phone format", () => {
    expect(sanitizeContactInputs({ phone: "call me" }).values).toEqual({ phone: "call me" });
  });
  it("takes a company id or null, nothing else", () => {
    expect(sanitizeContactInputs({ company_id: 4 }).values).toEqual({ company_id: 4 });
    expect(sanitizeContactInputs({ company_id: null }).values).toEqual({ company_id: null });
    expect(sanitizeContactInputs({ company_id: "4" }).errors).toEqual([{ field: "company_id", code: "invalid" }]);
    expect(sanitizeContactInputs({ company_id: -1 }).errors).toEqual([{ field: "company_id", code: "invalid" }]);
  });
});

describe("ownerChangeEntry", () => {
  it("logs the change on the record, or nothing when the owner stays", () => {
    const name = (id: number) => (id === 1 ? "Sam" : "Alex");
    expect(ownerChangeEntry("company", 1, 2, name)).toEqual({
      record: "company",
      entry_type: "owner_changed",
      detail: "Owner changed from Sam to Alex",
    });
    expect(ownerChangeEntry("contact", 1, 1, name)).toBeNull();
  });
});

describe("companyChangeEntry", () => {
  const acme = { id: 1, name: "Acme" };
  const globex = { id: 2, name: "Globex" };
  it("describes a move, a first company and a removed company", () => {
    expect(companyChangeEntry("contact", acme, globex)).toEqual({
      record: "contact",
      entry_type: "company_changed",
      detail: "Company changed from Acme to Globex",
    });
    expect(companyChangeEntry("contact", null, globex)?.detail).toBe("Company set to Globex");
    expect(companyChangeEntry("contact", acme, null)?.detail).toBe("Company removed (was Acme)");
  });
  it("logs nothing when the company stays", () => {
    expect(companyChangeEntry("opportunity", acme, { ...acme })).toBeNull();
    expect(companyChangeEntry("contact", null, null)).toBeNull();
  });
  it("compares ids, so two companies with the same name still count as a move", () => {
    expect(companyChangeEntry("contact", acme, { id: 9, name: "Acme" })?.detail).toBe("Company changed from Acme to Acme");
  });
  it("works for an opportunity", () => {
    expect(companyChangeEntry("opportunity", acme, globex)?.record).toBe("opportunity");
  });
});
