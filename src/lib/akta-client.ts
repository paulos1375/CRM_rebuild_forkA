import "server-only";
import { AKTA_SECTIONS, creditsOf, readCandidates, type AktaCandidate } from "./domain/akta";

// The conversation with akta.pro (spec/13), from the server only. The key goes in a header and nowhere else: it is
// never part of an address, a log line, a message or the timeline (rule 12).

const DEFAULT_BASE = "https://api.akta.pro/api";

/**
 * The address of akta.pro. Only akta.pro itself, or an address on this machine for tests with a fake service, so the
 * key can never be sent to another host by a configuration mistake.
 */
export function aktaBase(configured: string | undefined): string {
  if (!configured) return DEFAULT_BASE;
  try {
    const url = new URL(configured);
    const local = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1") && url.username === "" && url.password === "";
    let path = url.pathname;
    while (path.endsWith("/")) path = path.slice(0, -1);
    return local ? `${url.origin}${path}` : DEFAULT_BASE;
  } catch {
    return DEFAULT_BASE;
  }
}

/** Whether the feature is on: without a key there are no buttons (rule 10). */
export function aktaEnabled(): boolean {
  return Boolean(process.env.AKTA_API_KEY);
}

export interface AktaDeps {
  fetchFn?: typeof fetch;
  /** Pauses between tries, so a test does not wait. */
  sleep?: (ms: number) => Promise<void>;
  /** The pauses before the first, second and third retry (rule 10: up to three retries with growing pauses). */
  pauses?: readonly number[];
}

const PAUSES = [1000, 2000, 4000] as const;
const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A temporary problem is worth another try: a rate limit or a server error. */
const temporary = (status: number) => status === 429 || status >= 500;

type Outcome = { kind: "answer"; status: number; body: unknown } | { kind: "unreachable" };

/** One GET with the key, retried while the answer is a temporary problem. */
async function get(path: string, params: Record<string, string>, timeoutMs: number, deps: AktaDeps): Promise<Outcome & { status?: number }> {
  const key = process.env.AKTA_API_KEY;
  if (!key) return { kind: "unreachable" };
  const url = `${aktaBase(process.env.AKTA_BASE_URL)}${path}?${new URLSearchParams(params)}`;
  const fetchFn = deps.fetchFn ?? fetch;
  const sleep = deps.sleep ?? realSleep;
  const pauses = deps.pauses ?? PAUSES;
  let last: Outcome = { kind: "unreachable" };
  for (let attempt = 0; attempt <= pauses.length; attempt++) {
    if (attempt > 0) await sleep(pauses[attempt - 1]);
    try {
      const response = await fetchFn(url, { headers: { "x-api-key": key, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
      let body: unknown = null;
      if (response.status !== 204) {
        try {
          body = await response.json();
        } catch {
          body = null;
        }
      }
      last = { kind: "answer", status: response.status, body };
      if (!temporary(response.status)) return last;
    } catch {
      last = { kind: "unreachable" };
    }
  }
  return last;
}

export type SearchOutcome = { ok: true; candidates: AktaCandidate[] } | { ok: false; reason: "rate_limited" | "failed" };

/**
 * The free search (spec/13 rule 4), by domain or by name. No match is a normal answer (204) and gives an empty list.
 * A rate limit that does not clear after the retries is reported as such, so the dialog can say so.
 */
export async function searchCompanies(query: string, deps: AktaDeps = {}): Promise<SearchOutcome> {
  // akta.pro redirects an address without the closing slash, and redirects are refused (the key must not follow one), so it is part of the path.
  const outcome = await get("/v1/company/search/", { query }, 15_000, deps);
  if (outcome.kind === "unreachable") return { ok: false, reason: "failed" };
  if (outcome.status === 204) return { ok: true, candidates: [] };
  if (outcome.status === 429) return { ok: false, reason: "rate_limited" };
  if (outcome.status === 200) return { ok: true, candidates: readCandidates(outcome.body) };
  return { ok: false, reason: "failed" };
}

export type ProfileOutcome =
  | { ok: true; aktaId: string; sections: Record<string, unknown>; credits: number }
  | { ok: false; reason: "not_found" | "failed" };

/**
 * The paid request (spec/13 rules 1 and 4): the six sections of the company with akta.pro's own id, so it cannot
 * resolve to another company than the one the user confirmed. The answer must carry sections, otherwise it is a failure.
 */
export async function fetchProfile(aktaId: string, deps: AktaDeps = {}): Promise<ProfileOutcome> {
  const outcome = await get("/v1/company/enrichment/", { company: aktaId, sections: AKTA_SECTIONS.join(",") }, 90_000, deps);
  if (outcome.kind === "unreachable") return { ok: false, reason: "failed" };
  if (outcome.status === 400 || outcome.status === 404) return { ok: false, reason: "not_found" };
  if (outcome.status !== 200) return { ok: false, reason: "failed" };
  const body = outcome.body;
  const data = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>).data : undefined;
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, reason: "failed" };
  const sections: Record<string, unknown> = {};
  for (const section of AKTA_SECTIONS) {
    const value = (data as Record<string, unknown>)[section];
    sections[section] = typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
  }
  return { ok: true, aktaId, sections, credits: creditsOf(body) };
}
