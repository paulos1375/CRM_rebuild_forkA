// Forms of guided tasks (spec/12 rules 1 to 5): what a task asks for, the checks on the answers, and
// where each answer is saved. Pure functions; the engine stores the finished plan.
import { formatDate } from "../format";
import { isValidIsoDate } from "./dates";
import { isId } from "./ids";
import { FREE_TEXT_MAX_LENGTH, isValidEmail, NAME_MAX_LENGTH, type FieldError } from "./validation";

export const FIELD_KINDS = ["text", "long_text", "date", "email", "number", "choice", "user", "boolean"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** A form has at most ten fields (rule 3). */
export const MAX_FORM_FIELDS = 10;

/** Where an answer lives (rule 5): on the task, on the company, or as the lead of the project. */
export type SavedOn = "task" | "company" | "project_lead";

export interface FormField {
  /** Stable key. For a field saved on the company it is the name of the company field. */
  key: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  savedOn: SavedOn;
  /** The allowed values of a choice. */
  options?: string[];
  /** The range of a number, whole numbers only. */
  min?: number;
  max?: number;
}

export interface TaskForm {
  fields: FormField[];
}

export type AnswerValue = string | number | boolean | null;
export type Answers = Record<string, AnswerValue>;

export type FormDefinitionError = "too_many_fields" | "duplicate_key" | "choice_needs_options";

/** Checks the definition of a form, so a mistake in the template is caught by a test. */
export function checkForm(form: TaskForm): FormDefinitionError | null {
  if (form.fields.length > MAX_FORM_FIELDS) return "too_many_fields";
  if (new Set(form.fields.map((f) => f.key)).size !== form.fields.length) return "duplicate_key";
  if (form.fields.some((f) => f.kind === "choice" && (f.options?.length ?? 0) === 0)) return "choice_needs_options";
  return null;
}

const isEmpty = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

type Checked = { ok: true; value: AnswerValue } | { ok: false; code: FieldError["code"] };
const bad = (code: FieldError["code"]): Checked => ({ ok: false, code });
const good = (value: AnswerValue): Checked => ({ ok: true, value });

function checkValue(field: FormField, raw: unknown, userIds: number[]): Checked {
  switch (field.kind) {
    case "text":
    case "long_text":
    case "date":
    case "email":
    case "choice": {
      if (typeof raw !== "string") return bad("invalid");
      const value = raw.trim();
      if (field.kind === "text" && value.length > NAME_MAX_LENGTH) return bad("too_long");
      if (field.kind === "long_text" && value.length > FREE_TEXT_MAX_LENGTH) return bad("text_too_long");
      if (field.kind === "date" && !isValidIsoDate(value)) return bad("invalid_date");
      if (field.kind === "email" && (value.length > NAME_MAX_LENGTH || !isValidEmail(value))) return bad("invalid");
      if (field.kind === "choice" && !(field.options ?? []).includes(value)) return bad("invalid");
      return good(value);
    }
    case "number": {
      if (typeof raw !== "number" || !Number.isFinite(raw)) return bad("invalid");
      if (!Number.isInteger(raw)) return bad("not_whole_number");
      if ((field.min !== undefined && raw < field.min) || (field.max !== undefined && raw > field.max)) return bad("out_of_range");
      return good(raw);
    }
    case "user":
      return isId(raw) && userIds.includes(raw) ? good(raw) : bad("invalid");
    case "boolean":
      return typeof raw === "boolean" ? good(raw) : bad("invalid");
  }
}

/**
 * The answers of a form from untrusted input. Keys the form does not have are dropped, an empty answer
 * is null, and a required field that is empty is an error. Every wrong field is reported, in form order.
 */
export function sanitizeAnswers(form: TaskForm, raw: unknown, userIds: number[]): { values: Answers; errors: FieldError[] } {
  const input = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const values: Answers = {};
  const errors: FieldError[] = [];
  for (const field of form.fields) {
    const given = input[field.key];
    if (isEmpty(given)) {
      values[field.key] = null;
      if (field.required) errors.push({ field: field.key, code: "required" });
      continue;
    }
    const checked = checkValue(field, given, userIds);
    if (checked.ok) values[field.key] = checked.value;
    else errors.push({ field: field.key, code: checked.code });
  }
  return { values, errors };
}

export interface SplitAnswers {
  /** Saved on the task and shown there read-only once it is done. */
  task: Answers;
  /** Fields of the company, by column name. */
  company: Answers;
  /** The user who becomes the lead of the project. */
  projectLead: number | null;
}

/** Sorts the answers by where they are saved (rule 5). An empty answer is left out, so it never wipes a record. */
export function splitAnswers(form: TaskForm, values: Answers): SplitAnswers {
  const split: SplitAnswers = { task: {}, company: {}, projectLead: null };
  for (const field of form.fields) {
    const value = values[field.key];
    if (value === null || value === undefined) continue;
    if (field.savedOn === "task") split.task[field.key] = value;
    else if (field.savedOn === "company") split.company[field.key] = value;
    else if (typeof value === "number") split.projectLead = value;
  }
  return split;
}

/** The filled answers as "Label: value" lines, for the History (rule 10). */
export function describeAnswers(form: TaskForm, values: Answers): string[] {
  return form.fields.flatMap((field) => {
    const value = values[field.key];
    if (value === null || value === undefined) return [];
    const shown = field.kind === "date" && typeof value === "string" ? formatDate(value) : field.kind === "boolean" ? (value ? "Yes" : "No") : String(value);
    return [`${field.label}: ${shown}`];
  });
}
