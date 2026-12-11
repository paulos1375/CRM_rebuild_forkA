import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { aktaBase, fetchProfile, searchCompanies } = await import("./akta-client");

const reply = (status: number, body?: unknown) => ({ status, json: async () => body }) as Response;
const noSleep = async () => {};

beforeEach(() => {
  process.env.AKTA_API_KEY = "secret-test-key";
  delete process.env.AKTA_BASE_URL;
});
afterEach(() => {
  delete process.env.AKTA_API_KEY;
  delete process.env.AKTA_BASE_URL;
});

describe("aktaBase", () => {
  it("is akta.pro, or an address on this machine for tests, and nothing else", () => {
    expect(aktaBase(undefined)).toBe("https://api.akta.pro/api");
    expect(aktaBase("http://localhost:4010/api/")).toBe("http://localhost:4010/api");
    expect(aktaBase("http://127.0.0.1:4010")).toBe("http://127.0.0.1:4010");
    for (const bad of ["https://evil.example/api", "http://evil.example", "http://localhost.evil.example", "https://localhost:4010", "http://user:pw@localhost:4010", "not a url"]) {
      expect(aktaBase(bad)).toBe("https://api.akta.pro/api");
    }
  });
});

describe("searchCompanies (rule 4)", () => {
  it("asks with the query and the key in a header, and reads the companies", async () => {
    const fetchFn = vi.fn(async () => reply(200, { data: [{ uuid: "00001", name: "Canva", website: "https://canva.com" }], count: 1, credits_consumed: 0 }));
    const result = await searchCompanies("canva.com", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep });
    expect(result).toEqual({ ok: true, candidates: [{ uuid: "00001", name: "Canva", website: "https://canva.com", productCategory: null, status: null }] });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.akta.pro/api/v1/company/search/?query=canva.com");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("secret-test-key");
    expect(url).not.toContain("secret-test-key");
  });
  it("answers an empty list for no match (204)", async () => {
    const fetchFn = vi.fn(async () => reply(204));
    expect(await searchCompanies("zzz", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: true, candidates: [] });
  });
  it("retries a rate limit three times with growing pauses, then reports it", async () => {
    const fetchFn = vi.fn(async () => reply(429));
    const sleeps: number[] = [];
    const result = await searchCompanies("x", { fetchFn: fetchFn as unknown as typeof fetch, sleep: async (ms) => void sleeps.push(ms) });
    expect(result).toEqual({ ok: false, reason: "rate_limited" });
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(sleeps).toEqual([1000, 2000, 4000]);
  });
  it("succeeds when a retry is answered", async () => {
    const answers = [reply(503), reply(500), reply(200, { data: [] })];
    const fetchFn = vi.fn(async () => answers.shift() as Response);
    expect(await searchCompanies("x", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: true, candidates: [] });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
  it("does not retry a refused key or a bad request, and fails on a network error", async () => {
    for (const status of [400, 401, 403, 404]) {
      const fetchFn = vi.fn(async () => reply(status));
      expect(await searchCompanies("x", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "failed" });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }
    const broken = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await searchCompanies("x", { fetchFn: broken as unknown as typeof fetch, sleep: noSleep, pauses: [1] })).toEqual({ ok: false, reason: "failed" });
    expect(broken).toHaveBeenCalledTimes(2);
  });
  it("sends nothing without a key", async () => {
    delete process.env.AKTA_API_KEY;
    const fetchFn = vi.fn();
    expect(await searchCompanies("x", { fetchFn: fetchFn as unknown as typeof fetch })).toEqual({ ok: false, reason: "failed" });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("fetchProfile (rules 1 and 4)", () => {
  const sections = {
    firmographic: { name: "Canva", headcount_range: "1001-5000" },
    business_model: { gtm_type: { code: "b2b" } },
    company_assessment: {},
    industry: { industry: [] },
    location: { hq: { city: "Sydney", country: "AUS" } },
    technology: { core_technology: "x" },
    company_hierarchy: { not: "asked for" },
  };
  it("asks for the six sections by akta.pro's id and returns them with the credits", async () => {
    const fetchFn = vi.fn(async () => reply(200, { data: { uuid: "00001", ...sections }, credits_consumed: 9.5 }));
    const result = await fetchProfile("00001", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.credits).toBe(9.5);
      expect(result.aktaId).toBe("00001");
      expect(Object.keys(result.sections)).toEqual(["firmographic", "business_model", "company_assessment", "industry", "location", "technology"]);
    }
    const url = (fetchFn.mock.calls[0] as unknown as [string])[0];
    expect(url).toBe("https://api.akta.pro/api/v1/company/enrichment/?company=00001&sections=firmographic%2Cbusiness_model%2Ccompany_assessment%2Cindustry%2Clocation%2Ctechnology");
  });
  it("keeps a missing section as an empty one, so the card says Not available", async () => {
    const fetchFn = vi.fn(async () => reply(200, { data: { uuid: "1", firmographic: { name: "A" } }, credits_consumed: 2 }));
    const result = await fetchProfile("1", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep });
    expect(result.ok && result.sections.technology).toEqual({});
    expect(result.ok && result.credits).toBe(2);
  });
  it("takes the expected cost when the answer does not report credits", async () => {
    const fetchFn = vi.fn(async () => reply(200, { data: { uuid: "1" } }));
    const result = await fetchProfile("1", { fetchFn: fetchFn as unknown as typeof fetch, sleep: noSleep });
    expect(result.ok && result.credits).toBe(9.5);
  });
  it("reports an unknown company, and fails on a refused key, an odd answer and exhausted retries", async () => {
    expect(await fetchProfile("1", { fetchFn: (async () => reply(400)) as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "not_found" });
    for (const status of [401, 403]) {
      expect(await fetchProfile("1", { fetchFn: (async () => reply(status)) as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "failed" });
    }
    expect(await fetchProfile("1", { fetchFn: (async () => reply(200, { nothing: true })) as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "failed" });
    expect(await fetchProfile("1", { fetchFn: (async () => reply(200, { data: [] })) as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "failed" });
    const limited = vi.fn(async () => reply(429));
    expect(await fetchProfile("1", { fetchFn: limited as unknown as typeof fetch, sleep: noSleep })).toEqual({ ok: false, reason: "failed" });
    expect(limited).toHaveBeenCalledTimes(4);
  });
});
