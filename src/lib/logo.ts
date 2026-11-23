// Company logos (spec/01 logo_domain, spec/04 Company logos). Pure functions.

const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * The domain a company's logo is looked up by: the host of its website, lowercase, without
 * "www.", scheme, path, port or login details. Null when there is no usable host. The website
 * is stored as typed (spec/01), so "acme.nl" and "https://www.acme.nl/about" give the same domain.
 */
export function logoDomain(website: string | null): string | null {
  let value = (website ?? "").trim();
  if (value === "") return null;
  // Another scheme, such as javascript: or mailto:, is not a website. A port after a host is fine.
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && !/^[^/\s:]+:\d+/.test(value)) return null;
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const host = value.split(/[/?#]/)[0].split("@").pop() ?? "";
  const name = host.replace(/:\d*$/, "").toLowerCase().replace(/^www\./, "");
  const labels = name.split(".");
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) return null;
  // An address such as 192.168.0.1 has no logo.
  if (labels.every((label) => /^\d+$/.test(label))) return null;
  return name;
}

/** The Logo.dev address of a domain. fallback=404 makes the service answer "not found" instead of drawing a placeholder. */
export function logoUrl(domain: string, token: string, size: number): string {
  const params = new URLSearchParams({ token, size: String(size), format: "png", fallback: "404" });
  return `https://img.logo.dev/${encodeURIComponent(domain)}?${params}`;
}

/** The letter shown when a company has no logo. */
export function logoInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : "?";
}
