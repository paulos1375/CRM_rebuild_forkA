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

/** The two sizes the app asks for: 48 pixels for a 24 pixel logo and 80 for a 40 pixel one, so they are sharp on dense screens. */
export const LOGO_SIZES = [48, 80] as const;

/** A size from a request, or null when it is not one of the allowed sizes. */
export function parseLogoSize(raw: string | null): (typeof LOGO_SIZES)[number] | null {
  return LOGO_SIZES.find((size) => String(size) === raw) ?? null;
}

/** Where a browser asks the app for a logo. The app fetches it from the service and caches it. */
export function logoPath(domain: string, size: number): string {
  return `/logo/${encodeURIComponent(domain)}?size=${size}`;
}

/** The address of the logo service. Only Logo.dev itself, or an address on this machine for tests with a fake service, so the key can never be sent to another host by a configuration mistake. */
export function logoServiceBase(configured: string | undefined): string {
  const fallback = "https://img.logo.dev";
  if (!configured) return fallback;
  try {
    const url = new URL(configured);
    const local = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1") && url.username === "" && url.password === "";
    return local ? url.origin : fallback;
  } catch {
    return fallback;
  }
}

/** The text without the slashes at its end. A loop, not a regular expression, so a long run of slashes costs nothing. */
function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end--;
  return value.slice(0, end);
}

/** The address the app's server asks the service for. fallback=404 makes it answer "not found" instead of drawing a placeholder. */
export function logoServiceUrl(base: string, domain: string, token: string, size: number): string {
  const params = new URLSearchParams({ token, size: String(size), format: "png", fallback: "404" });
  return `${withoutTrailingSlashes(base)}/${encodeURIComponent(domain)}?${params}`;
}

/** The letter shown when a company has no logo. */
export function logoInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : "?";
}
