// What the AKTA profile card shows (spec/13 rule 7): each of the six sections, as stored, turned into rows, links and
// lists the card can draw without knowing akta.pro's shapes. Pure functions. Everything is read defensively, because an
// answer can have missing, extra or oddly shaped parts, and only http and https addresses ever become links.
import { countryName, type AktaSection } from "./akta";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const yesNo = (v: unknown): string | null => (v === true ? "Yes" : v === false ? "No" : null);

/** The label of an akta.pro value that is a { code, label } pair, or plain text. */
export function labelOf(v: unknown): string | null {
  if (isRecord(v)) return str(v.label) ?? str(v.code);
  return str(v);
}

/** An address that may become a link: http or https only, so a value can never run a script. */
export function safeUrl(v: unknown): string | null {
  const text = str(v);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export interface ViewRow {
  label: string;
  value: string;
  /** A value that is an address, shown as a link. */
  url?: string;
}

export interface ViewItem {
  title: string | null;
  text: string | null;
  /** Short labels such as the type, the stage or the country. */
  meta: string[];
  sources: string[];
}

export interface ViewList {
  label: string;
  items: ViewItem[];
}

export interface SectionView {
  rows: ViewRow[];
  lists: ViewList[];
  /** Nothing in the section could be shown: the card says "Not available". */
  empty: boolean;
}

interface ListSpec {
  label: string;
  key: string;
  title?: string[];
  text?: string[];
  meta?: string[];
}

function items(value: unknown, spec: ListSpec): ViewItem[] {
  if (!Array.isArray(value)) return [];
  const out: ViewItem[] = [];
  for (const raw of value) {
    // A list of plain texts, such as the cost components or the keywords.
    if (typeof raw === "string") {
      if (str(raw)) out.push({ title: null, text: str(raw), meta: [], sources: [] });
      continue;
    }
    if (!isRecord(raw)) continue;
    // The first of the keys that has a value (a title), or every one that has (a text, so a description and its notes both show).
    const pick = (keys: string[] | undefined, all = false) => {
      const found = (keys ?? []).map((key) => labelOf(raw[key])).filter((v): v is string => v !== null);
      return found.length === 0 ? null : all ? found.join(" ") : found[0];
    };
    const meta: string[] = [];
    for (const key of spec.meta ?? []) {
      const label = key === "country" ? (countryName(raw[key]) ?? str(raw[key])) : labelOf(raw[key]);
      if (label) meta.push(label);
    }
    const sources = Array.isArray(raw.source) ? raw.source.map(safeUrl).filter((u): u is string => u !== null) : [];
    const item = { title: pick(spec.title), text: pick(spec.text, true), meta, sources };
    if (item.title || item.text || item.meta.length > 0) out.push(item);
  }
  return out;
}

function lists(data: Record<string, unknown>, specs: ListSpec[]): ViewList[] {
  return specs.map((spec) => ({ label: spec.label, items: items(data[spec.key], spec) })).filter((l) => l.items.length > 0);
}

/** The regions of the markets akta.pro lists for a company that does not serve the whole world, as one text. */
function regionsOf(markets: unknown): string | null {
  if (!Array.isArray(markets)) return null;
  const regions = markets.filter(isRecord).map((m) => str(m.region)).filter((r): r is string => r !== null);
  return regions.length > 0 ? regions.join(", ") : null;
}

function rows(entries: [string, string | null, string?][]): ViewRow[] {
  return entries.filter((e): e is [string, string, string?] => e[1] !== null).map(([label, value, url]) => (url ? { label, value, url } : { label, value }));
}

/** The labelled parts of one section (spec/13, Data), in the order the card shows them. */
export function describeSection(section: AktaSection, data: unknown): SectionView {
  const d = isRecord(data) ? data : {};
  let view: Omit<SectionView, "empty">;
  switch (section) {
    case "firmographic": {
      const website = safeUrl(d.website);
      view = {
        rows: rows([
          ["Name", str(d.name)],
          ["Legal name", str(d.legal_name)],
          ["Website", website ? str(d.website) : null, website ?? undefined],
          ["Company type", labelOf(d.company_type)],
          ["Founded", typeof d.founded_year === "number" ? String(d.founded_year) : null],
          ["Operating status", labelOf(d.operating_status)],
          ["Ownership", labelOf(d.ownership_category)],
          ["Headcount", str(d.headcount_range)],
          ["Short description", str(d.company_description_short)],
          ["Description", str(d.company_description)],
        ]),
        lists: [],
      };
      break;
    }
    case "business_model":
      view = {
        rows: rows([
          ["Customers", labelOf(d.gtm_type)],
          ["Offering", labelOf(d.offering_type)],
        ]),
        lists: lists(d, [
          { label: "Go-to-market", key: "gtm_motion", text: ["description"], meta: ["type"] },
          { label: "Revenue model", key: "revenue_model", title: ["title"], text: ["description"], meta: ["type"] },
          { label: "Marketing channels", key: "marketing_channels", title: ["title"], text: ["description"], meta: ["stage", "type"] },
          { label: "Distribution channels", key: "distribution_channels", title: ["title"], text: ["description", "scope"], meta: ["target_buyer", "type"] },
          { label: "Pricing", key: "pricing_details", title: ["model"], text: ["description", "notes"], meta: ["billing_cadence"] },
          { label: "Cost components", key: "cost_components" },
        ]),
      };
      break;
    case "company_assessment": {
      const concentration = isRecord(d.customer_concentration) ? d.customer_concentration : {};
      view = {
        rows: rows([
          ["Market position", str(d.market_position)],
          ["Customer concentration", labelOf(concentration.classification)],
          ["Customer concentration, details", str(concentration.details)],
        ]),
        lists: lists(d, [
          { label: "Strengths", key: "strengths", title: ["headline"], text: ["details"] },
          { label: "Weaknesses", key: "weakness", title: ["headline"], text: ["details"] },
          { label: "Competitive moat", key: "competitive_moat", text: ["details"], meta: ["type"] },
          { label: "Key risks", key: "key_risks", title: ["headline"], text: ["details"] },
          { label: "Highlights", key: "key_highlights", title: ["headline"], text: ["details"] },
          { label: "Peers", key: "peers", title: ["name"], text: ["description"], meta: ["type"] },
        ]),
      };
      break;
    }
    case "industry": {
      const industries = Array.isArray(d.industry) ? d.industry.filter(isRecord) : [];
      view = {
        rows: rows([["Product category", str(d.product_category)]]),
        lists: [
          {
            label: "Industries",
            items: industries
              .map((i): ViewItem | null => {
                const label = str(i.label);
                return label ? { title: label, text: null, meta: i.is_primary === true ? ["Primary"] : [], sources: [] } : null;
              })
              .filter((i): i is ViewItem => i !== null),
          },
          ...lists(d, [
            { label: "Keywords", key: "keyword" },
            { label: "NAICS", key: "naics", title: ["code"], text: ["label"] },
            { label: "SIC", key: "sic", title: ["code"], text: ["label"] },
          ]),
        ].filter((l) => l.items.length > 0),
      };
      break;
    }
    case "location": {
      const hq = isRecord(d.hq) ? d.hq : {};
      const market = isRecord(d.market_served) ? d.market_served : {};
      view = {
        rows: rows([
          ["Headquarters", [str(hq.city), countryName(hq.country) ?? str(hq.country)].filter(Boolean).join(", ") || null],
          ["Region", str(hq.region)],
          ["Serves the whole world", yesNo(market.is_global)],
          ["Markets served", regionsOf(market.markets)],
        ]),
        lists: lists(d, [{ label: "Offices", key: "offices", title: ["city"], text: ["street_address", "description"], meta: ["country", "type"] }]),
      };
      break;
    }
    case "technology": {
      const api = isRecord(d.api_detail) ? d.api_detail : {};
      const apps = isRecord(d.app_detail) ? d.app_detail : {};
      const docs = safeUrl(api.docs_url);
      const appLinks = Array.isArray(apps.app_url) ? apps.app_url.filter(isRecord).map((a) => ({ platform: str(a.platform), url: safeUrl(a.url) })) : [];
      view = {
        rows: [
          ...rows([
            ["Technology company", yesNo(d.is_technology_focussed)],
            ["Core technology", str(d.core_technology)],
            ["Has an API", yesNo(api.has_api)],
            ["Has an MCP server", yesNo(api.has_mcp)],
            ["API description", str(api.description)],
            ["API documentation", docs, docs ?? undefined],
            ["AI maturity", labelOf(d.ai_maturity)],
            ["AI maturity, details", isRecord(d.ai_maturity) ? str(d.ai_maturity.description) : null],
            ["Has an app", yesNo(apps.has_app)],
          ]),
          ...appLinks.filter((a) => a.url).map((a) => ({ label: `App (${a.platform ?? "link"})`, value: a.url as string, url: a.url as string })),
        ],
        lists: lists(d, [
          { label: "Integrations", key: "integration", title: ["title"], text: ["description"], meta: ["type"] },
          { label: "AI capabilities", key: "ai_capability", text: ["description"], meta: ["type"] },
          { label: "Features", key: "feature", title: ["title"], text: ["description"], meta: ["differentiator"] },
        ]),
      };
      break;
    }
  }
  return { ...view, empty: view.rows.length === 0 && view.lists.length === 0 };
}
