import type { IsoDate } from "./types";

const AMSTERDAM = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in the Europe/Amsterdam time zone (spec/04, Formats). */
export function todayInAmsterdam(now: Date = new Date()): IsoDate {
  return AMSTERDAM.format(now); // en-CA gives YYYY-MM-DD
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The Amsterdam calendar date of a timestamp, for example from a timeline entry. */
export function toAmsterdamDate(timestamp: string): IsoDate {
  return AMSTERDAM.format(new Date(timestamp));
}
