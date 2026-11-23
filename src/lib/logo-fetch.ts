// Fetching a logo from the service, on the server (spec/04, Company logos). The caller caches the result.

const MAX_BYTES = 200_000;
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type FetchedLogo = { kind: "logo"; bytes: Uint8Array } | { kind: "none" };

/**
 * Asks the service for a logo. "Not found" means the domain has no logo and is a normal answer.
 * Anything else that is not a small PNG (a rejected key, a rate limit, an outage, a page that is
 * not an image) throws, so the caller does not cache it.
 */
export async function fetchLogo(url: string, fetchFn: typeof fetch = fetch): Promise<FetchedLogo> {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(5000), redirect: "error" });
  if (response.status === 404) return { kind: "none" };
  if (!response.ok) throw new Error(`The logo service answered ${response.status}`);
  if (!(response.headers.get("content-type") ?? "").startsWith("image/png")) throw new Error("The logo service did not send a PNG");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new Error(`The logo has an unusable size: ${bytes.length} bytes`);
  if (!PNG_START.every((byte, i) => bytes[i] === byte)) throw new Error("The logo is not a PNG image");
  return { kind: "logo", bytes };
}
