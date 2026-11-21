/**
 * The address a stored website value links to. The value is kept as typed (spec/01),
 * so "acme.nl" links to https://acme.nl. Anything with another scheme, such as
 * javascript:, is not turned into a link.
 */
export function websiteHref(value: string | null): string | null {
  const trimmed = (value ?? "").trim();
  if (trimmed === "") return null;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[^/\s]+:\d+/.test(trimmed)) return null;
  return /^\S+$/.test(trimmed) ? `https://${trimmed}` : null;
}
