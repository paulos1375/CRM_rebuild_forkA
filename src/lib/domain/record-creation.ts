import { sanitizeCompanyInputs, sanitizeContactInputs, type CompanyEditable, type ContactEditable } from "./record-edits";
import { PRIORITIES, type Priority } from "./types";
import type { FieldError } from "./validation";
import { NAME_MAX_LENGTH, validateName } from "./validation";

const isObject = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw);

/** Adds an error for each required key that is missing, so "not typed at all" reads as required. */
function requireKeys(raw: unknown, keys: string[], errors: FieldError[]): void {
  for (const key of keys) {
    const present = isObject(raw) && key in raw;
    if (!present && !errors.some((e) => e.field === key)) errors.push({ field: key, code: "required" });
  }
}

/** The values for a new company: the name is required, the relationship starts as prospect and the owner as the current user. */
export function sanitizeNewCompany(raw: unknown, currentUserId: number) {
  const { values, errors } = sanitizeCompanyInputs(raw);
  requireKeys(raw, ["name"], errors);
  const full: Partial<CompanyEditable> = { relationship: "prospect", owner_id: currentUserId, ...values };
  return { values: full, errors };
}

/** The values for a new contact: first and last name are required and the owner starts as the current user. */
export function sanitizeNewContact(raw: unknown, currentUserId: number) {
  const { values, errors } = sanitizeContactInputs(raw);
  requireKeys(raw, ["first_name", "last_name"], errors);
  const full: Partial<ContactEditable> = { owner_id: currentUserId, ...values };
  return { values: full, errors };
}

export interface NewOpportunity {
  name: string;
  company: { id: number } | { newName: string };
  owner_id: number;
  priority: Priority;
}

/**
 * The values for a new opportunity (spec/02: New needs name, company and owner). It
 * always starts in New. The company is an existing one or a new one with only a name.
 */
export function sanitizeNewOpportunity(
  raw: unknown,
  currentUserId: number,
): { values: Partial<NewOpportunity>; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const values: Partial<NewOpportunity> = { owner_id: currentUserId, priority: "medium" };
  const input = isObject(raw) ? raw : {};

  if (typeof input.name !== "string") errors.push({ field: "name", code: "required" });
  else {
    const name = validateName(input.name);
    if (name.ok) values.name = name.value;
    else errors.push({ field: "name", code: name.code });
  }

  if ("owner_id" in input) {
    const id = input.owner_id;
    if (typeof id === "number" && Number.isInteger(id) && id > 0) values.owner_id = id;
    else errors.push({ field: "owner_id", code: "invalid" });
  }

  if ("priority" in input) {
    if ((PRIORITIES as readonly unknown[]).includes(input.priority)) values.priority = input.priority as Priority;
    else errors.push({ field: "priority", code: "invalid" });
  }

  const existing = input.company_id;
  const hasExisting = existing !== undefined && existing !== null;
  const newName = typeof input.new_company_name === "string" ? input.new_company_name.trim() : "";
  if (hasExisting && newName !== "") {
    errors.push({ field: "company_id", code: "invalid" });
  } else if (hasExisting) {
    if (typeof existing === "number" && Number.isInteger(existing) && existing > 0) values.company = { id: existing };
    else errors.push({ field: "company_id", code: "invalid" });
  } else if (newName !== "") {
    if (newName.length > NAME_MAX_LENGTH) errors.push({ field: "company_id", code: "too_long" });
    else values.company = { newName };
  } else {
    errors.push({ field: "company_id", code: "required" });
  }

  return { values, errors };
}

const normal = (value: string) => value.trim().toLowerCase();

/** Existing companies with the same name, ignoring case and surrounding spaces (spec/04). */
export function findDuplicateCompanies<T extends { name: string }>(name: string, companies: T[]): T[] {
  const wanted = normal(name);
  if (wanted === "") return [];
  return companies.filter((c) => normal(c.name) === wanted);
}

/** Existing companies whose name contains the typed text, offered while typing (spec/04). */
export function suggestCompanies<T extends { name: string }>(query: string, companies: T[], limit = 5): T[] {
  const wanted = normal(query);
  if (wanted === "") return [];
  return companies.filter((c) => normal(c.name).includes(wanted)).slice(0, limit);
}

/** Existing contacts with the same email, ignoring case (spec/04). */
export function findDuplicateContacts<T extends { email: string | null }>(email: string, contacts: T[]): T[] {
  const wanted = normal(email);
  if (wanted === "") return [];
  return contacts.filter((c) => c.email !== null && normal(c.email) === wanted);
}
