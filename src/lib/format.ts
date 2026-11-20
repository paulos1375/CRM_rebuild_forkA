// Display formats from spec/04-data-handling.md.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Whole euros with a thousands separator, for example €120,000. */
export function formatEuro(amount: number): string {
  return `€${Math.round(amount).toLocaleString("en-US")}`;
}

/** Compact euros, used only in board column headers, for example €120k. */
export function formatEuroCompact(amount: number): string {
  if (amount >= 1_000_000) return `€${trim(amount / 1_000_000)}m`;
  if (amount >= 1_000) return `€${trim(amount / 1_000)}k`;
  return `€${Math.round(amount)}`;
}

/** A calendar date (YYYY-MM-DD) as for example 20 Nov 2026. */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new Error(`Not a calendar date: ${isoDate}`);
  const [, year, month, day] = match;
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

function trim(value: number): string {
  return String(Math.round(value * 10) / 10);
}
