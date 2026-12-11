import { describe, expect, it } from "vitest";
import { describeSection, labelOf, safeUrl } from "./akta-view";

describe("safeUrl", () => {
  it("lets only http and https through", () => {
    expect(safeUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeUrl("http://example.com")).toBe("http://example.com/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "example.com", "", "  ", null, undefined, 5, "ftp://x.example"]) {
      expect(safeUrl(bad)).toBeNull();
    }
  });
});

describe("labelOf", () => {
  it("reads a { code, label } pair or a plain text", () => {
    expect(labelOf({ code: "b2b", label: "B2B" })).toBe("B2B");
    expect(labelOf({ code: "only_code" })).toBe("only_code");
    expect(labelOf("Plain")).toBe("Plain");
    expect(labelOf(null)).toBeNull();
    expect(labelOf({})).toBeNull();
  });
});

describe("pricing and texts with several parts", () => {
  it("shows the pricing model as the title, the description and notes as the text, and the cadence as the label", () => {
    const view = describeSection("business_model", {
      pricing_details: [{ model: { code: "seat", label: "Per seat" }, billing_cadence: { code: "monthly", label: "Monthly" }, description: "Priced per user.", notes: "Free tier available.", source: ["https://a.example"] }],
    });
    expect(view.lists[0]).toEqual({
      label: "Pricing",
      items: [{ title: "Per seat", text: "Priced per user. Free tier available.", meta: ["Monthly"], sources: ["https://a.example/"] }],
    });
  });
});

describe("describeSection (spec/13 rule 7)", () => {
  it("says a section is empty when akta.pro returned nothing in it", () => {
    for (const section of ["firmographic", "business_model", "company_assessment", "industry", "location", "technology"] as const) {
      expect(describeSection(section, {}).empty).toBe(true);
      expect(describeSection(section, null).empty).toBe(true);
      expect(describeSection(section, "text").empty).toBe(true);
    }
  });
  it("shows the firmographic rows that are present, with the website as a link only when it is a safe address", () => {
    const view = describeSection("firmographic", { name: "Canva", website: "http://www.canva.com", founded_year: 2013, company_type: { code: "private", label: "Private" }, headcount_range: "1001-5000" });
    expect(view.empty).toBe(false);
    expect(view.rows).toEqual([
      { label: "Name", value: "Canva" },
      { label: "Website", value: "http://www.canva.com", url: "http://www.canva.com/" },
      { label: "Company type", value: "Private" },
      { label: "Founded", value: "2013" },
      { label: "Headcount", value: "1001-5000" },
    ]);
    const bad = describeSection("firmographic", { website: "javascript:alert(1)" });
    expect(bad.rows).toEqual([]);
    expect(bad.empty).toBe(true);
  });
  it("keeps list items with their type, and drops sources that are not http or https", () => {
    const view = describeSection("company_assessment", {
      market_position: "Leading.",
      customer_concentration: { classification: { code: "Low", label: "Low" }, details: "Many small customers." },
      strengths: [
        { headline: "Brand", details: "Strong.", source: ["https://a.example/x", "javascript:alert(1)", 5] },
        { headline: "", details: "" },
        42,
      ],
      competitive_moat: [{ details: "Network effects.", type: { code: "network", label: "Network Effects" } }],
    });
    expect(view.rows.map((r) => r.label)).toEqual(["Market position", "Customer concentration", "Customer concentration, details"]);
    const strengths = view.lists.find((l) => l.label === "Strengths");
    expect(strengths?.items).toEqual([{ title: "Brand", text: "Strong.", meta: [], sources: ["https://a.example/x"] }]);
    expect(view.lists.find((l) => l.label === "Competitive moat")?.items[0].meta).toEqual(["Network Effects"]);
  });
  it("lists the industries with the primary one marked, and the codes of NAICS and SIC", () => {
    const view = describeSection("industry", {
      industry: [{ code: "A", label: "Managed Application Platforms", is_primary: true }, { code: "B", label: "Second", is_primary: false }, { code: "C" }],
      keyword: ["design", "visual"],
      naics: [{ code: "511210", label: "Software Publishers" }],
      product_category: "Visual Design Software",
    });
    expect(view.rows).toEqual([{ label: "Product category", value: "Visual Design Software" }]);
    expect(view.lists[0]).toEqual({
      label: "Industries",
      items: [
        { title: "Managed Application Platforms", text: null, meta: ["Primary"], sources: [] },
        { title: "Second", text: null, meta: [], sources: [] },
      ],
    });
    expect(view.lists.map((l) => l.label)).toEqual(["Industries", "Keywords", "NAICS"]);
  });
  it("turns country codes into names in the location, and shows the market as yes or no", () => {
    const view = describeSection("location", {
      hq: { city: "Sydney", country: "AUS", region: "Oceania" },
      market_served: { is_global: true },
      offices: [{ city: "Manila", country: "PHL", description: "An office.", type: { code: "office", label: "Office" } }],
    });
    expect(view.rows).toEqual([
      { label: "Headquarters", value: "Sydney, Australia" },
      { label: "Region", value: "Oceania" },
      { label: "Serves the whole world", value: "Yes" },
    ]);
    expect(view.lists[0].items[0]).toEqual({ title: "Manila", text: "An office.", meta: ["Philippines", "Office"], sources: [] });
  });
  it("shows the markets served, the street address of an office and the details of the AI maturity (found in real answers)", () => {
    const location = describeSection("location", {
      market_served: { is_global: false, markets: [{ region: "Europe", source: ["https://a.example"] }, { region: "Asia" }, "x"] },
      offices: [{ city: "Amsterdam", country: "NLD", street_address: "Keynesplein 12", description: "Head office.", type: { label: "Headquarters" } }],
    });
    expect(location.rows).toContainEqual({ label: "Markets served", value: "Europe, Asia" });
    expect(location.rows).toContainEqual({ label: "Serves the whole world", value: "No" });
    expect(location.lists[0].items[0]).toEqual({ title: "Amsterdam", text: "Keynesplein 12 Head office.", meta: ["Netherlands", "Headquarters"], sources: [] });
    const technology = describeSection("technology", { ai_maturity: { label: "AI Featured", scale: 2, description: "Uses AI in several ways." } });
    expect(technology.rows).toEqual([
      { label: "AI maturity", value: "AI Featured" },
      { label: "AI maturity, details", value: "Uses AI in several ways." },
    ]);
  });
  it("shows the technology facts and the app links, and ignores app links that are not safe", () => {
    const view = describeSection("technology", {
      is_technology_focussed: true,
      api_detail: { has_api: true, has_mcp: false, docs_url: "https://example.com/docs" },
      ai_maturity: { label: "Unknown" },
      app_detail: { has_app: true, app_url: [{ platform: "appstore", url: "https://example.com/app" }, { platform: "x", url: "javascript:1" }] },
      feature: [{ title: "Templates", description: "Many.", differentiator: { code: "high", label: "High" } }],
    });
    const labels = view.rows.map((r) => r.label);
    expect(labels).toContain("API documentation");
    expect(labels).toContain("App (appstore)");
    expect(labels).not.toContain("App (x)");
    expect(view.rows.find((r) => r.label === "AI maturity")?.value).toBe("Unknown");
    expect(view.lists[0].items[0].meta).toEqual(["High"]);
  });
  it("shows plain-text lists such as the cost components", () => {
    const view = describeSection("business_model", { cost_components: ["Cloud hosting", " ", "Staff"], gtm_type: { label: "B2B" } });
    expect(view.lists[0]).toEqual({ label: "Cost components", items: [{ title: null, text: "Cloud hosting", meta: [], sources: [] }, { title: null, text: "Staff", meta: [], sources: [] }] });
    expect(view.rows).toEqual([{ label: "Customers", value: "B2B" }]);
  });
});
