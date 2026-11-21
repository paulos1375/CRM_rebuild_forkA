// Small helpers shared by the company and contact lists.
export const PAGE_SIZE = 25;

export type Params = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return allowed.find((a) => a === value) ?? null;
}

export function compareText(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base" });
}

export function parsePage(value: string | string[] | undefined): number {
  const page = Number(firstParam(value));
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/** Owner filter from the URL: absent or unknown means every owner. */
export function parseOwner(value: string | string[] | undefined, userIds: number[]): number | null {
  const id = Number(firstParam(value));
  return userIds.includes(id) ? id : null;
}

type SortValue = string | number | null;

/**
 * Compares two values for a column sort. Empty values stay last in both
 * directions, and `fallback` orders rows that are equal.
 */
export function compareColumn<Row>(
  value: (row: Row) => SortValue,
  dir: "asc" | "desc",
  fallback: (a: Row, b: Row) => number,
) {
  const sign = dir === "asc" ? 1 : -1;
  return (a: Row, b: Row): number => {
    const av = value(a);
    const bv = value(b);
    if (av === null || bv === null) {
      if (av === bv) return fallback(a, b);
      return av === null ? 1 : -1;
    }
    const result = typeof av === "string" && typeof bv === "string" ? compareText(av, bv) : av < bv ? -1 : av > bv ? 1 : 0;
    return result * sign || fallback(a, b);
  };
}

export interface Paged<Row> {
  rows: Row[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

export function paginate<Row>(sorted: Row[], requestedPage: number): Paged<Row> {
  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  return { rows: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total, page, pageCount, pageSize: PAGE_SIZE };
}
