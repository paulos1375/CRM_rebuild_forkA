import { describe, expect, it } from "vitest";
import { PROJECT_START_TEMPLATE } from "./processes";
import { checkForm, describeAnswers, MAX_FORM_FIELDS, sanitizeAnswers, splitAnswers, type TaskForm } from "./task-forms";

const form: TaskForm = {
  fields: [
    { key: "signed", label: "Signed date", kind: "date", required: true, savedOn: "task" },
    { key: "reference", label: "Reference", kind: "text", required: false, savedOn: "task" },
    { key: "note", label: "Note", kind: "long_text", required: false, savedOn: "task" },
  ],
};

const all: TaskForm = {
  fields: [
    { key: "email", label: "Email", kind: "email", required: false, savedOn: "company" },
    { key: "days", label: "Days", kind: "number", required: false, savedOn: "company", min: 0, max: 365 },
    { key: "kind", label: "Kind", kind: "choice", required: false, savedOn: "task", options: ["a", "b"] },
    { key: "lead", label: "Lead", kind: "user", required: false, savedOn: "project_lead" },
    { key: "yes", label: "Yes", kind: "boolean", required: false, savedOn: "task" },
  ],
};

describe("sanitizeAnswers (spec/12 rule 3)", () => {
  it("trims text and turns empty answers into null", () => {
    const r = sanitizeAnswers(form, { signed: "2027-01-03", reference: "  PO-1  ", note: "   " }, []);
    expect(r.errors).toEqual([]);
    expect(r.values).toEqual({ signed: "2027-01-03", reference: "PO-1", note: null });
  });
  it("refuses a missing required field, an unreal date and too long text", () => {
    expect(sanitizeAnswers(form, {}, []).errors).toEqual([{ field: "signed", code: "required" }]);
    expect(sanitizeAnswers(form, { signed: "2027-02-30" }, []).errors).toEqual([{ field: "signed", code: "invalid_date" }]);
    expect(sanitizeAnswers(form, { signed: "2027-01-03", reference: "x".repeat(201) }, []).errors).toEqual([{ field: "reference", code: "too_long" }]);
    expect(sanitizeAnswers(form, { signed: "2027-01-03", note: "x".repeat(5001) }, []).errors).toEqual([{ field: "note", code: "text_too_long" }]);
    expect(sanitizeAnswers(form, { signed: "2027-01-03", note: "x".repeat(5000) }, []).errors).toEqual([]);
  });
  it("refuses anything that is not text where text is expected, and input that is not an object", () => {
    expect(sanitizeAnswers(form, { signed: 5 }, []).errors).toEqual([{ field: "signed", code: "invalid" }]);
    expect(sanitizeAnswers(form, null, []).errors).toEqual([{ field: "signed", code: "required" }]);
    expect(sanitizeAnswers(form, [1], []).errors).toEqual([{ field: "signed", code: "required" }]);
  });
  it("ignores keys the form does not have", () => {
    expect(sanitizeAnswers(form, { signed: "2027-01-03", extra: "x" }, []).values).not.toHaveProperty("extra");
  });
  it("checks an email, a whole number in range, a choice, a known user and a yes or no", () => {
    expect(sanitizeAnswers(all, { email: "a@b.nl", days: 30, kind: "a", lead: 2, yes: true }, [1, 2]).errors).toEqual([]);
    expect(sanitizeAnswers(all, { email: "nope" }, []).errors).toEqual([{ field: "email", code: "invalid" }]);
    expect(sanitizeAnswers(all, { days: 366 }, []).errors).toEqual([{ field: "days", code: "out_of_range" }]);
    expect(sanitizeAnswers(all, { days: -1 }, []).errors).toEqual([{ field: "days", code: "out_of_range" }]);
    expect(sanitizeAnswers(all, { days: 1.5 }, []).errors).toEqual([{ field: "days", code: "not_whole_number" }]);
    expect(sanitizeAnswers(all, { days: "30" }, []).errors).toEqual([{ field: "days", code: "invalid" }]);
    expect(sanitizeAnswers(all, { kind: "c" }, []).errors).toEqual([{ field: "kind", code: "invalid" }]);
    expect(sanitizeAnswers(all, { lead: 9 }, [1, 2]).errors).toEqual([{ field: "lead", code: "invalid" }]);
    expect(sanitizeAnswers(all, { lead: "2" }, [1, 2]).errors).toEqual([{ field: "lead", code: "invalid" }]);
    expect(sanitizeAnswers(all, { yes: "true" }, []).errors).toEqual([{ field: "yes", code: "invalid" }]);
  });
  it("reports every field that is wrong, in the order of the form", () => {
    expect(sanitizeAnswers(all, { email: "x", days: 999 }, []).errors.map((e) => e.field)).toEqual(["email", "days"]);
  });
});

describe("splitAnswers (spec/12 rule 5)", () => {
  it("separates what is saved on the task, on the company and as the lead of the project", () => {
    const values = { email: "a@b.nl", days: 30, kind: "a", lead: 2, yes: false };
    expect(splitAnswers(all, values)).toEqual({ task: { kind: "a", yes: false }, company: { email: "a@b.nl", days: 30 }, projectLead: 2 });
  });
  it("leaves out empty answers, so an optional field never wipes what the record has", () => {
    expect(splitAnswers(all, { email: null, days: null, kind: null, lead: null, yes: null })).toEqual({ task: {}, company: {}, projectLead: null });
  });
});

describe("describeAnswers (spec/12 rule 10)", () => {
  it("lists the filled answers by label, with dates in the app format", () => {
    expect(describeAnswers(form, { signed: "2027-01-03", reference: "PO-1", note: null })).toEqual(["Signed date: 3 Jan 2027", "Reference: PO-1"]);
  });
});

describe("checkForm and the forms of the project start template (spec/12)", () => {
  it("accepts at most ten fields, with unique keys and options for a choice", () => {
    expect(checkForm({ fields: Array.from({ length: MAX_FORM_FIELDS + 1 }, (_, i) => ({ key: `f${i}`, label: "F", kind: "text" as const, required: false, savedOn: "task" as const })) })).toBe("too_many_fields");
    expect(checkForm({ fields: [form.fields[0], form.fields[0]] })).toBe("duplicate_key");
    expect(checkForm({ fields: [{ key: "c", label: "C", kind: "choice", required: false, savedOn: "task" }] })).toBe("choice_needs_options");
    expect(checkForm(form)).toBeNull();
  });
  it("has valid forms, and only the tasks of spec/12 have one", () => {
    const withForm = PROJECT_START_TEMPLATE.filter((t) => t.form).map((t) => t.key);
    expect(withForm).toEqual(["register_invoicing", "prepare_contract", "kickoff_meeting", "handover"]);
    for (const t of PROJECT_START_TEMPLATE) if (t.form) expect(checkForm(t.form)).toBeNull();
  });
  it("asks what spec/12 says", () => {
    const f = (key: string) => PROJECT_START_TEMPLATE.find((t) => t.key === key)!.form!.fields.map((x) => `${x.key}${x.required ? "*" : ""}:${x.savedOn}`);
    expect(f("register_invoicing")).toEqual(["invoice_email*:company", "customer_reference:company", "payment_term_days:company"]);
    expect(f("prepare_contract")).toEqual(["contract_signed_date*:task", "contract_reference:task", "note:task"]);
    expect(f("kickoff_meeting")).toEqual(["meeting_date*:task", "attendees:task", "note:task"]);
    expect(f("handover")).toEqual(["delivery_lead*:project_lead", "handover_note*:task"]);
  });
});
