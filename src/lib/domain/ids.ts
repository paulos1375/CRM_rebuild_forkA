/**
 * True for a record id: a whole number of 1 or more that a number can hold exactly.
 * Server actions are public endpoints, and what arrives is whatever the caller sent, so
 * every id is checked with this before it is used.
 */
export function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}
