// Global search rules (spec/03, Search). Pure functions.

export const MIN_QUERY_LENGTH = 2;
const MAX_WORDS = 5;
const MAX_WORD_LENGTH = 50;

/** Lowercase words of a query. Under two characters in total, there is nothing to search for. */
export function searchTokens(query: string): string[] {
  const trimmed = query.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return [];
  return trimmed
    .toLowerCase()
    .split(/\s+/)
    .slice(0, MAX_WORDS)
    .map((word) => word.slice(0, MAX_WORD_LENGTH));
}

/** Escapes what is special in a LIKE pattern, so typed text is matched literally. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Keeps the items whose label contains every word, ignoring case and accents. Labels that
 * start with the first word come first, then the rest by name. The limit applies after ranking.
 */
export function rankMatches<T>(items: T[], label: (item: T) => string, tokens: string[], limit = Infinity): T[] {
  if (tokens.length === 0) return [];
  const words = tokens.map(fold);
  return items
    .map((item) => ({ item, name: fold(label(item)) }))
    .filter(({ name }) => words.every((w) => name.includes(w)))
    .sort((a, b) => Number(b.name.startsWith(words[0])) - Number(a.name.startsWith(words[0])) || a.name.localeCompare(b.name, "en"))
    .slice(0, limit)
    .map(({ item }) => item);
}
