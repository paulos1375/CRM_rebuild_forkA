import { describe, expect, it } from "vitest";
import { sanitizeFieldInputs } from "./inputs";

describe("sanitizeFieldInputs", () => {
  it("keeps valid values of the known fields", () => {
    const { values, errors } = sanitizeFieldInputs({
      name: "  New name  ",
      priority: "high",
      owner_id: 3,
      deal_value: 12000,
      expected_close_date: "2027-01-31",
      project_start_date: "2027-02-01",
      project_end_date: "2027-03-01",
      win_percentage: 55,
      propositions: [2, 3],
      closing_reason: "price",
      closing_note: "Cheaper",
    });
    expect(errors).toEqual([]);
    expect(values).toEqual({
      name: "New name",
      priority: "high",
      owner_id: 3,
      deal_value: 12000,
      expected_close_date: "2027-01-31",
      project_start_date: "2027-02-01",
      project_end_date: "2027-03-01",
      win_percentage: 55,
      propositions: [2, 3],
      closing_reason: "price",
      closing_note: "Cheaper",
    });
  });

  it("only returns the keys that were sent", () => {
    expect(sanitizeFieldInputs({ priority: "low" }).values).toEqual({ priority: "low" });
    expect(sanitizeFieldInputs({}).values).toEqual({});
  });

  it("ignores unknown keys, so stage and system fields cannot be set this way", () => {
    const { values } = sanitizeFieldInputs({ stage: "won", closed_date: "2026-01-01", company_id: 9, id: 1, priority: "low" });
    expect(values).toEqual({ priority: "low" });
  });

  it("turns empty strings and null into null for optional fields", () => {
    const { values, errors } = sanitizeFieldInputs({
      deal_value: "",
      win_percentage: null,
      expected_close_date: "",
      closing_note: "   ",
      closing_reason: null,
    });
    expect(errors).toEqual([]);
    expect(values).toEqual({
      deal_value: null,
      win_percentage: null,
      expected_close_date: null,
      closing_note: null,
      closing_reason: null,
    });
  });

  it("accepts numbers written as text, as form fields send them", () => {
    const { values } = sanitizeFieldInputs({ deal_value: "1500", win_percentage: "40" });
    expect(values).toEqual({ deal_value: 1500, win_percentage: 40 });
  });

  it("reports values of the wrong type instead of guessing", () => {
    const { values, errors } = sanitizeFieldInputs({
      name: 42,
      priority: "urgent",
      owner_id: "abc",
      deal_value: "twelve",
      win_percentage: Number.NaN,
      propositions: "all",
      closing_reason: "because",
      expected_close_date: 20261120,
    });
    expect(values).toEqual({});
    expect(errors.map((e) => e.field).sort()).toEqual(
      ["closing_reason", "deal_value", "expected_close_date", "name", "owner_id", "priority", "propositions", "win_percentage"].sort(),
    );
    expect(errors.every((e) => e.code === "invalid")).toBe(true);
  });

  it("cleans the proposition list: whole positive ids only, no repeats", () => {
    expect(sanitizeFieldInputs({ propositions: [3, 3, 1] }).values).toEqual({ propositions: [3, 1] });
    expect(sanitizeFieldInputs({ propositions: [] }).values).toEqual({ propositions: [] });
    expect(sanitizeFieldInputs({ propositions: [1, -2] }).errors).toHaveLength(1);
    expect(sanitizeFieldInputs({ propositions: [1.5] }).errors).toHaveLength(1);
  });

  it("returns nothing for input that is not an object", () => {
    expect(sanitizeFieldInputs(null)).toEqual({ values: {}, errors: [] });
    expect(sanitizeFieldInputs("x")).toEqual({ values: {}, errors: [] });
    expect(sanitizeFieldInputs([1])).toEqual({ values: {}, errors: [] });
  });
});
