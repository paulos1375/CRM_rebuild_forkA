import { isValidEmail, NAME_MAX_LENGTH, validateName, type FieldError } from "./validation";
import { COMPANY_SIZES, RELATIONSHIPS, type TimelineDraft } from "./types";

/** The company fields a person can set by hand (spec/01, Company). Archiving has its own action. */
export interface CompanyEditable {
  name: string;
  website: string | null;
  industry: string | null;
  size: (typeof COMPANY_SIZES)[number] | null;
  country: string | null;
  city: string | null;
  relationship: (typeof RELATIONSHIPS)[number];
  owner_id: number;
}

/** The contact fields a person can set by hand (spec/01, Contact). */
export interface ContactEditable {
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  company_id: number | null;
  owner_id: number;
}

type Cleaner = (raw: unknown) => { ok: true; value: unknown } | { ok: false; code: FieldError["code"] };
const ok = (value: unknown) => ({ ok: true as const, value });
const fail = (code: FieldError["code"]) => ({ ok: false as const, code });

const requiredName: Cleaner = (raw) => {
  if (typeof raw !== "string") return fail("invalid");
  const result = validateName(raw);
  return result.ok ? ok(result.value) : fail(result.code);
};

/** Optional single-line text: trimmed, empty means none, at most 200 characters. */
const optionalText: Cleaner = (raw) => {
  if (raw === null || raw === undefined) return ok(null);
  if (typeof raw !== "string") return fail("invalid");
  const trimmed = raw.trim();
  if (trimmed.length > NAME_MAX_LENGTH) return fail("too_long");
  return ok(trimmed === "" ? null : trimmed);
};

const optionalEmail: Cleaner = (raw) => {
  const text = optionalText(raw);
  if (!text.ok || text.value === null) return text;
  return isValidEmail(text.value as string) ? text : fail("invalid");
};

const oneOf =
  (allowed: readonly string[], nullable: boolean): Cleaner =>
  (raw) => {
    if (raw === null || raw === undefined) return nullable ? ok(null) : fail("invalid");
    return typeof raw === "string" && allowed.includes(raw) ? ok(raw) : fail("invalid");
  };

const positiveInt = (raw: unknown) => typeof raw === "number" && Number.isInteger(raw) && raw > 0;
const ownerId: Cleaner = (raw) => (positiveInt(raw) ? ok(raw) : fail("invalid"));
const optionalId: Cleaner = (raw) => (raw === null ? ok(null) : positiveInt(raw) ? ok(raw) : fail("invalid"));

function sanitize<T>(raw: unknown, cleaners: Record<string, Cleaner>): { values: Partial<T>; errors: FieldError[] } {
  const values: Record<string, unknown> = {};
  const errors: FieldError[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { values: {}, errors };
  for (const [key, clean] of Object.entries(cleaners)) {
    if (!(key in raw)) continue;
    const result = clean((raw as Record<string, unknown>)[key]);
    if (result.ok) values[key] = result.value;
    else errors.push({ field: key, code: result.code });
  }
  return { values: values as Partial<T>, errors };
}

/**
 * Cleans company values from the browser. Unknown keys are dropped, so a form can
 * never set archived or the creator. Fields keep the order of the data dictionary.
 */
export function sanitizeCompanyInputs(raw: unknown) {
  return sanitize<CompanyEditable>(raw, {
    name: requiredName,
    website: optionalText,
    industry: optionalText,
    size: oneOf(COMPANY_SIZES, true),
    country: optionalText,
    city: optionalText,
    relationship: oneOf(RELATIONSHIPS, false),
    owner_id: ownerId,
  });
}

/** Cleans contact values from the browser, see sanitizeCompanyInputs. */
export function sanitizeContactInputs(raw: unknown) {
  return sanitize<ContactEditable>(raw, {
    first_name: requiredName,
    last_name: requiredName,
    email: optionalEmail,
    phone: optionalText,
    job_title: optionalText,
    company_id: optionalId,
    owner_id: ownerId,
  });
}

/** The system entry for an owner change on a company or contact (spec/02, Ownership). */
export function ownerChangeEntry(
  record: TimelineDraft["record"],
  before: number,
  after: number,
  userName: (id: number) => string,
): TimelineDraft | null {
  if (before === after) return null;
  return {
    record,
    entry_type: "owner_changed",
    detail: `Owner changed from ${userName(before)} to ${userName(after)}`,
  };
}

/**
 * The system entry when a contact moves to another company, or an opportunity does
 * (spec/02, Links and history). Companies are compared by id, not by name.
 */
export function companyChangeEntry(
  record: "contact" | "opportunity",
  before: { id: number; name: string } | null,
  after: { id: number; name: string } | null,
): TimelineDraft | null {
  if (before?.id === after?.id) return null;
  const detail =
    before === null
      ? `Company set to ${after!.name}`
      : after === null
        ? `Company removed (was ${before.name})`
        : `Company changed from ${before.name} to ${after.name}`;
  return { record, entry_type: "company_changed", detail };
}
