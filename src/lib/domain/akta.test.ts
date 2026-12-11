import { describe, expect, it } from "vitest";
import {
  AKTA_SECTIONS,
  countryName,
  creditsOf,
  fetchedDetail,
  headcountToSize,
  lookupQuery,
  matchesOfDomain,
  monthlyLimit,
  monthWindow,
  planCopy,
  PROFILE_CREDITS,
  readCandidates,
  readProfile,
  websiteDomain,
  withinLimit,
} from "./akta";

describe("the cost of a profile (spec/13, Cost)", () => {
  it("is six sections and 9.5 credits", () => {
    expect(AKTA_SECTIONS).toHaveLength(6);
    expect(PROFILE_CREDITS).toBe(9.5);
  });
});

describe("monthlyLimit (rule 17)", () => {
  it("is 95 unless a positive number is configured", () => {
    expect(monthlyLimit(undefined)).toBe(95);
    expect(monthlyLimit("")).toBe(95);
    expect(monthlyLimit("abc")).toBe(95);
    expect(monthlyLimit("0")).toBe(95);
    expect(monthlyLimit("-5")).toBe(95);
    expect(monthlyLimit("190")).toBe(190);
    expect(monthlyLimit("57")).toBe(57);
  });
});

describe("websiteDomain (rule 4)", () => {
  it("drops the protocol, www, path, query, port and login, and keeps subdomains", () => {
    expect(websiteDomain("https://www.Canva.com/pricing?x=1#top")).toBe("canva.com");
    expect(websiteDomain("http://app.example.co.uk:8080/a")).toBe("app.example.co.uk");
    expect(websiteDomain("canva.com")).toBe("canva.com");
    expect(websiteDomain("www.target.com/")).toBe("target.com");
    expect(websiteDomain("https://user:pw@shop.acme.nl/x")).toBe("shop.acme.nl");
    expect(websiteDomain("  EXAMPLE.org.  ")).toBe("example.org");
  });
  it("is null when there is no domain in it", () => {
    for (const bad of [null, undefined, "", "   ", "localhost", "not a domain", "http://", "https://-bad-.com", "a..b"]) {
      expect(websiteDomain(bad as string | null)).toBeNull();
    }
  });
});

describe("headcountToSize (rule 8)", () => {
  it("uses the upper end of the range", () => {
    expect(headcountToSize("1-10")).toBe("1_10");
    expect(headcountToSize("11-50")).toBe("11_50");
    expect(headcountToSize("51-200")).toBe("51_200");
    expect(headcountToSize("201-500")).toBe("201_1000");
    expect(headcountToSize("501-1000")).toBe("201_1000");
    expect(headcountToSize("1001-5000")).toBe("1000_plus");
  });
  it("puts a range that straddles a boundary by its upper end, and an open end in the largest size", () => {
    expect(headcountToSize("5-11")).toBe("11_50");
    expect(headcountToSize("10001+")).toBe("1000_plus");
    expect(headcountToSize("1,001-5,000")).toBe("1000_plus");
    expect(headcountToSize("1–10")).toBe("1_10");
  });
  it("is null for what cannot be read", () => {
    for (const bad of [null, undefined, "", "many", "abc-def", 12, {}]) expect(headcountToSize(bad)).toBeNull();
  });
});

describe("countryName (rule 8)", () => {
  it("turns a three-letter code into the English name", () => {
    expect(countryName("AUS")).toBe("Australia");
    expect(countryName("nld")).toBe("Netherlands");
    expect(countryName("USA")).toBe("United States");
    expect(countryName("GBR")).toBe("United Kingdom");
    expect(countryName("DEU")).toBe("Germany");
  });
  it("is null for an unknown code, a two-letter code and anything else", () => {
    for (const bad of ["XXX", "NL", "", null, undefined, 5]) expect(countryName(bad)).toBeNull();
  });
});

const profile = {
  firmographic: { headcount_range: "1001-5000", website: "http://www.canva.com" },
  location: { hq: { city: "Sydney", country: "AUS" } },
  industry: {
    industry: [
      { code: "B", label: "Second", is_primary: false },
      { code: "A", label: "Managed Application Platforms", is_primary: true },
    ],
  },
};

describe("readProfile", () => {
  it("reads what the application uses", () => {
    expect(readProfile(profile)).toEqual({
      headcountRange: "1001-5000",
      website: "http://www.canva.com",
      city: "Sydney",
      countryCode: "AUS",
      industries: [
        { code: "B", label: "Second", primary: false },
        { code: "A", label: "Managed Application Platforms", primary: true },
      ],
    });
  });
  it("copes with missing parts, parts of the wrong kind and extra parts", () => {
    expect(readProfile({})).toEqual({ headcountRange: null, website: null, city: null, countryCode: null, industries: [] });
    expect(readProfile(null)).toEqual({ headcountRange: null, website: null, city: null, countryCode: null, industries: [] });
    expect(readProfile("text").industries).toEqual([]);
    const odd = readProfile({
      firmographic: { headcount_range: 5, website: "  ", extra: true },
      location: { hq: "Sydney" },
      industry: { industry: ["x", null, { label: "" }, { code: "C", label: "Kept" }, { code: 3, label: "No code", is_primary: "yes" }] },
      surprise: { a: 1 },
    });
    expect(odd.headcountRange).toBeNull();
    expect(odd.website).toBeNull();
    expect(odd.city).toBeNull();
    expect(odd.industries).toEqual([
      { code: "C", label: "Kept", primary: false },
      { code: null, label: "No code", primary: false },
    ]);
  });
});

describe("planCopy (rule 8)", () => {
  const empty = { size: null, website: null, industry: null, city: null, country: null };
  it("fills every empty field it can read", () => {
    const plan = planCopy(empty, readProfile(profile));
    expect(plan.values).toEqual({ size: "1000_plus", website: "http://www.canva.com", industry: "Managed Application Platforms", city: "Sydney", country: "Australia" });
    expect(plan.fields).toEqual(["size", "website", "industry", "city", "country"]);
  });
  it("never overwrites a value a person typed, and treats blank text as empty", () => {
    const plan = planCopy({ size: "11_50", website: "https://canva.com", industry: "Design", city: "  ", country: "" }, readProfile(profile));
    expect(plan.values).toEqual({ city: "Sydney", country: "Australia" });
    expect(plan.fields).toEqual(["city", "country"]);
  });
  it("copies nothing it cannot read: no primary industry, a bad range, an unknown country", () => {
    const plan = planCopy(
      empty,
      readProfile({ firmographic: { headcount_range: "lots" }, location: { hq: { country: "XXX", city: "Sydney" } }, industry: { industry: [{ code: "B", label: "Second", is_primary: false }] } }),
    );
    expect(plan.values).toEqual({ city: "Sydney" });
  });
});

describe("creditsOf", () => {
  it("takes the credits of the answer, and the expected cost when it does not say", () => {
    expect(creditsOf({ credits_consumed: 8 })).toBe(8);
    expect(creditsOf({ credits_consumed: 0 })).toBe(0);
    expect(creditsOf({})).toBe(9.5);
    expect(creditsOf({ credits_consumed: -1 })).toBe(9.5);
    expect(creditsOf({ credits_consumed: "9" })).toBe(9.5);
    expect(creditsOf(null)).toBe(9.5);
  });
});

describe("monthWindow (rule 17)", () => {
  it("is the calendar month in Amsterdam time, which starts an hour early in winter and two in summer", () => {
    const winter = monthWindow(new Date("2026-12-11T10:00:00Z"), "2026-12-11");
    expect(winter.from.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(winter.to.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(winter.resetsOn).toBe("2027-01-01");
    const summer = monthWindow(new Date("2026-07-15T10:00:00Z"), "2026-07-15");
    expect(summer.from.toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(summer.to.toISOString()).toBe("2026-07-31T22:00:00.000Z");
    expect(summer.resetsOn).toBe("2026-08-01");
  });
  it("handles the month in which the clocks change", () => {
    const march = monthWindow(new Date("2026-03-20T10:00:00Z"), "2026-03-20");
    expect(march.from.toISOString()).toBe("2026-02-28T23:00:00.000Z");
    expect(march.to.toISOString()).toBe("2026-03-31T22:00:00.000Z");
  });
});

describe("withinLimit", () => {
  it("allows a request that stays within the limit, to the tenth of a credit", () => {
    expect(withinLimit(0, 9.5, 95)).toBe(true);
    expect(withinLimit(85.5, 9.5, 95)).toBe(true);
    expect(withinLimit(85.6, 9.5, 95)).toBe(false);
    expect(withinLimit(95, 9.5, 95)).toBe(false);
    expect(withinLimit(0.1 + 0.2, 9.5, 9.8)).toBe(true);
  });
});

describe("matchesOfDomain (rule 4)", () => {
  const found = [
    { uuid: "1", name: "Canva", website: "http://www.canva.com", productCategory: null, status: null },
    { uuid: "2", name: "Canvas Prime", website: "http://www.canvas.vc", productCategory: null, status: null },
    { uuid: "3", name: "CAVA", website: "https://cava.com", productCategory: null, status: null },
    { uuid: "4", name: "No website", website: null, productCategory: null, status: null },
  ];
  it("keeps only the companies whose website has exactly that domain", () => {
    expect(matchesOfDomain(found, "canva.com")).toEqual({ candidates: [found[0]], exact: true });
  });
  it("keeps every company with that domain, and treats a subdomain as another domain", () => {
    const two = [...found, { uuid: "5", name: "Canva Holding", website: "https://canva.com/about", productCategory: null, status: null }];
    expect(matchesOfDomain(two, "canva.com").candidates.map((c) => c.uuid)).toEqual(["1", "5"]);
    expect(matchesOfDomain(found, "shop.canva.com").exact).toBe(false);
  });
  it("shows the closest results as they came when none has the domain", () => {
    expect(matchesOfDomain(found, "unknown.example")).toEqual({ candidates: found, exact: false });
    expect(matchesOfDomain([], "canva.com")).toEqual({ candidates: [], exact: false });
  });
});

describe("the timeline detail and the free lookup", () => {
  it("names the credits", () => {
    expect(fetchedDetail(9.5)).toBe("AKTA profile fetched from akta.pro. 9.5 credits.");
  });
  it("looks up by domain when there is a website, and by name when there is not", () => {
    expect(lookupQuery({ name: "Canvas", website: "https://www.canva.com/x" })).toEqual({ kind: "domain", query: "canva.com" });
    expect(lookupQuery({ name: " Canvas ", website: null })).toEqual({ kind: "name", query: "Canvas" });
    expect(lookupQuery({ name: "Canvas", website: "not a domain" })).toEqual({ kind: "name", query: "Canvas" });
  });
  it("reads the companies of a search answer and leaves out entries without an id or a name", () => {
    const found = readCandidates({
      data: [
        { uuid: "00001", name: "Canva", website: "https://canva.com", product_category: "Software", company_status: "private", akta_rank: 5 },
        { name: "No id" },
        { uuid: "2", name: "" },
        "x",
        { uuid: "00003", name: "Other" },
      ],
      count: 5,
    });
    expect(found).toEqual([
      { uuid: "00001", name: "Canva", website: "https://canva.com", productCategory: "Software", status: "private" },
      { uuid: "00003", name: "Other", website: null, productCategory: null, status: null },
    ]);
    expect(readCandidates(null)).toEqual([]);
    expect(readCandidates({ data: "x" })).toEqual([]);
  });
});
