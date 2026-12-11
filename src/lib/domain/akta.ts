// The AKTA profile (spec/13): the rules around what akta.pro returns. Pure functions: the domain of a website,
// the company size from a headcount range, the country from a code, what is copied into empty company fields, the
// monthly credit window and reading an answer that may have missing or extra parts. Nothing here talks to akta.pro.
import { COMPANY_SIZES, type IsoDate } from "./types";

/** The six sections one request asks for (spec/13 rule 1), in the order the card shows them. */
export const AKTA_SECTIONS = ["firmographic", "business_model", "company_assessment", "industry", "location", "technology"] as const;
export type AktaSection = (typeof AKTA_SECTIONS)[number];

/** Credits per section, from akta.pro's pricing (spec/13, Cost). */
export const SECTION_CREDITS: Record<AktaSection, number> = {
  firmographic: 2,
  business_model: 2,
  company_assessment: 2,
  industry: 1,
  location: 0.5,
  technology: 2,
};

/** What one profile costs: 9.5 credits. */
export const PROFILE_CREDITS = AKTA_SECTIONS.reduce((sum, s) => sum + SECTION_CREDITS[s], 0);

/** The credits spent this month, the limit, and the first day of the next month, when the count starts again. */
export interface AktaUsage {
  used: number;
  limit: number;
  resetsOn: IsoDate;
}

/** The monthly limit when none is configured (spec/13 rule 17). */
export const DEFAULT_MONTHLY_LIMIT = 95;

/** The monthly limit from the configuration: a positive number, else the default. */
export function monthlyLimit(configured: string | undefined): number {
  const n = Number(configured);
  return configured !== undefined && configured.trim() !== "" && Number.isFinite(n) && n > 0 ? n : DEFAULT_MONTHLY_LIMIT;
}

/**
 * The domain of a website for the free lookup (spec/13 rule 4): without the protocol, `www.` and any path, query,
 * port or login. Subdomains are kept. Null when there is nothing that looks like a domain.
 */
export function websiteDomain(website: string | null | undefined): string | null {
  if (!website) return null;
  let value = website.trim().toLowerCase();
  if (value === "") return null;
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.replace(/^[^/@?#]*@/, "");
  value = value.split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  value = value.replace(/^www\./, "");
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(value) ? value : null;
}

/**
 * The company size from akta.pro's headcount range (spec/13 rule 8): the upper end of the range decides. A range with no
 * upper end, such as 10001+, is the largest size. Null when the range cannot be read.
 */
export function headcountToSize(range: unknown): (typeof COMPANY_SIZES)[number] | null {
  if (typeof range !== "string") return null;
  const text = range.replace(/[,\s]/g, "");
  let upper: number;
  const between = /^(\d+)[-–](\d+)$/.exec(text);
  const open = /^(\d+)\+$/.exec(text);
  const single = /^(\d+)$/.exec(text);
  if (between) upper = Number(between[2]);
  else if (open) upper = Infinity;
  else if (single) upper = Number(single[1]);
  else return null;
  if (upper <= 10) return "1_10";
  if (upper <= 50) return "11_50";
  if (upper <= 200) return "51_200";
  if (upper <= 1000) return "201_1000";
  return "1000_plus";
}

// ISO 3166-1 alpha-3 codes and the alpha-2 codes the country names come from.
const ALPHA3_TO_ALPHA2 =
  "ABW AW AFG AF AGO AO AIA AI ALA AX ALB AL AND AD ARE AE ARG AR ARM AM ASM AS ATA AQ ATF TF ATG AG AUS AU AUT AT AZE AZ BDI BI BEL BE BEN BJ BES BQ BFA BF BGD BD BGR BG BHR BH BHS BS BIH BA BLM BL BLR BY BLZ BZ BMU BM BOL BO BRA BR BRB BB BRN BN BTN BT BVT BV BWA BW CAF CF CAN CA CCK CC CHE CH CHL CL CHN CN CIV CI CMR CM COD CD COG CG COK CK COL CO COM KM CPV CV CRI CR CUB CU CUW CW CXR CX CYM KY CYP CY CZE CZ DEU DE DJI DJ DMA DM DNK DK DOM DO DZA DZ ECU EC EGY EG ERI ER ESH EH ESP ES EST EE ETH ET FIN FI FJI FJ FLK FK FRA FR FRO FO FSM FM GAB GA GBR GB GEO GE GGY GG GHA GH GIB GI GIN GN GLP GP GMB GM GNB GW GNQ GQ GRC GR GRD GD GRL GL GTM GT GUF GF GUM GU GUY GY HKG HK HMD HM HND HN HRV HR HTI HT HUN HU IDN ID IMN IM IND IN IOT IO IRL IE IRN IR IRQ IQ ISL IS ISR IL ITA IT JAM JM JEY JE JOR JO JPN JP KAZ KZ KEN KE KGZ KG KHM KH KIR KI KNA KN KOR KR KWT KW LAO LA LBN LB LBR LR LBY LY LCA LC LIE LI LKA LK LSO LS LTU LT LUX LU LVA LV MAC MO MAF MF MAR MA MCO MC MDA MD MDG MG MDV MV MEX MX MHL MH MKD MK MLI ML MLT MT MMR MM MNE ME MNG MN MNP MP MOZ MZ MRT MR MSR MS MTQ MQ MUS MU MWI MW MYS MY MYT YT NAM NA NCL NC NER NE NFK NF NGA NG NIC NI NIU NU NLD NL NOR NO NPL NP NRU NR NZL NZ OMN OM PAK PK PAN PA PCN PN PER PE PHL PH PLW PW PNG PG POL PL PRI PR PRK KP PRT PT PRY PY PSE PS PYF PF QAT QA REU RE ROU RO RUS RU RWA RW SAU SA SDN SD SEN SN SGP SG SGS GS SHN SH SJM SJ SLB SB SLE SL SLV SV SMR SM SOM SO SPM PM SRB RS SSD SS STP ST SUR SR SVK SK SVN SI SWE SE SWZ SZ SXM SX SYC SC SYR SY TCA TC TCD TD TGO TG THA TH TJK TJ TKL TK TKM TM TLS TL TON TO TTO TT TUN TN TUR TR TUV TV TWN TW TZA TZ UGA UG UKR UA UMI UM URY UY USA US UZB UZ VAT VA VCT VC VEN VE VGB VG VIR VI VNM VN VUT VU WLF WF WSM WS YEM YE ZAF ZA ZMB ZM ZWE ZW";

const ALPHA3 = new Map<string, string>();
{
  const parts = ALPHA3_TO_ALPHA2.split(" ");
  for (let i = 0; i + 1 < parts.length; i += 2) ALPHA3.set(parts[i], parts[i + 1]);
}
const REGION_NAMES = new Intl.DisplayNames("en", { type: "region" });

/** The English name of a country from its three-letter code (AUS is Australia). Null for an unknown code. */
export function countryName(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const alpha2 = ALPHA3.get(code.trim().toUpperCase());
  if (!alpha2) return null;
  const name = REGION_NAMES.of(alpha2);
  if (!name || name === alpha2) return null;
  // akta.pro's list writes some names with a trailing "(the)".
  const trimmed = name.trimEnd();
  return trimmed.toLowerCase().endsWith("(the)") ? trimmed.slice(0, -5).trimEnd() : trimmed;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

export interface AktaIndustry {
  code: string | null;
  label: string;
  primary: boolean;
}

/** The parts of an answer the application uses. Anything that is missing or of the wrong kind is null or empty. */
export interface AktaSummary {
  headcountRange: string | null;
  website: string | null;
  city: string | null;
  countryCode: string | null;
  industries: AktaIndustry[];
}

/** Reads the six sections of an answer, whatever is in them (spec/13, Data: missing and extra parts). */
export function readProfile(sections: unknown): AktaSummary {
  const s = isRecord(sections) ? sections : {};
  const firmographic = isRecord(s.firmographic) ? s.firmographic : {};
  const hq = isRecord(s.location) && isRecord(s.location.hq) ? s.location.hq : {};
  const list = isRecord(s.industry) && Array.isArray(s.industry.industry) ? s.industry.industry : [];
  const industries: AktaIndustry[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const label = text(item.label);
    if (label === null) continue;
    industries.push({ code: text(item.code), label: label.slice(0, 200), primary: item.is_primary === true });
  }
  return {
    headcountRange: text(firmographic.headcount_range),
    website: text(firmographic.website),
    city: text(hq.city),
    countryCode: text(hq.country),
    industries,
  };
}

export interface CompanyFillable {
  size: string | null;
  website: string | null;
  industry: string | null;
  city: string | null;
  country: string | null;
}

export type CopyField = "size" | "website" | "industry" | "city" | "country";

/**
 * What a fetch copies into the company (spec/13 rule 8): only into a field that is empty, only a value that could be
 * read, and the industry only when one is marked primary. A value a person typed is never overwritten.
 */
export function planCopy(company: CompanyFillable, profile: AktaSummary): { values: Partial<Record<CopyField, string>>; fields: CopyField[] } {
  const empty = (v: string | null) => v === null || v.trim() === "";
  const wanted: Record<CopyField, string | null> = {
    size: headcountToSize(profile.headcountRange),
    website: profile.website,
    industry: profile.industries.find((i) => i.primary)?.label ?? null,
    city: profile.city,
    country: countryName(profile.countryCode),
  };
  const values: Partial<Record<CopyField, string>> = {};
  const fields: CopyField[] = [];
  for (const field of ["size", "website", "industry", "city", "country"] as const) {
    const value = wanted[field];
    if (value !== null && empty(company[field])) {
      values[field] = value;
      fields.push(field);
    }
  }
  return { values, fields };
}

/** The credits of akta.pro's answer, or the expected cost when the answer does not say. */
export function creditsOf(answer: unknown): number {
  const credits = isRecord(answer) ? answer.credits_consumed : undefined;
  return typeof credits === "number" && Number.isFinite(credits) && credits >= 0 ? credits : PROFILE_CREDITS;
}

const OFFSET = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Amsterdam", timeZoneName: "shortOffset" });

/** The instant at which a calendar day starts in Amsterdam. The clocks change on a Sunday night, never on the first of a month. */
function amsterdamStartOfDay(year: number, month: number, day: number): Date {
  const utcMidnight = Date.UTC(year, month - 1, day);
  const part = OFFSET.formatToParts(new Date(utcMidnight + 12 * 3_600_000)).find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const match = /GMT([+-]\d+)(?::(\d+))?/.exec(part);
  const offsetMinutes = match ? Number(match[1]) * 60 + Math.sign(Number(match[1])) * Number(match[2] ?? 0) : 60;
  return new Date(utcMidnight - offsetMinutes * 60_000);
}

/** The calendar month in Amsterdam time that `now` falls in: from (included), to (excluded) and the first day of the next month. */
export function monthWindow(now: Date, todayAmsterdam: IsoDate): { from: Date; to: Date; resetsOn: IsoDate } {
  const [year, month] = todayAmsterdam.split("-").map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    from: amsterdamStartOfDay(year, month, 1),
    to: amsterdamStartOfDay(nextYear, nextMonth, 1),
    resetsOn: `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`,
  };
}

/** Whether a request may be sent: what is used plus what this one is expected to cost stays within the limit (rule 17). */
export function withinLimit(used: number, expected: number, limit: number): boolean {
  // Credits are counted in tenths, so that 85 + 9.5 is compared without a rounding error.
  return Math.round(used * 10) + Math.round(expected * 10) <= Math.round(limit * 10);
}

/** The text of the timeline entry of a fetch, before the list of filled fields the database adds. */
export function fetchedDetail(credits: number): string {
  return `AKTA profile fetched from akta.pro. ${credits} credits.`;
}

export const REMOVED_DETAIL = "AKTA profile removed";

/** One company akta.pro found, as the dialog shows it (spec/13 rule 4). */
export interface AktaCandidate {
  uuid: string;
  name: string;
  website: string | null;
  productCategory: string | null;
  status: string | null;
}

/** The companies of a search answer. Entries without an id or a name are left out. */
export function readCandidates(answer: unknown): AktaCandidate[] {
  const data = isRecord(answer) && Array.isArray(answer.data) ? answer.data : [];
  const out: AktaCandidate[] = [];
  for (const item of data) {
    if (!isRecord(item)) continue;
    const uuid = text(item.uuid);
    const name = text(item.name);
    if (uuid === null || name === null) continue;
    out.push({ uuid, name, website: text(item.website), productCategory: text(item.product_category), status: text(item.company_status) });
  }
  return out;
}

/**
 * What a search by domain shows (spec/13 rule 4). akta.pro's search is fuzzy: it answers a domain with many similar
 * companies (canva.com also finds Canvas Prime and CAVA). The companies whose website has exactly that domain are the
 * answer; only when none has, the closest results are shown as they came, so the user can still pick or refuse.
 */
export function matchesOfDomain(candidates: AktaCandidate[], domain: string): { candidates: AktaCandidate[]; exact: boolean } {
  const exact = candidates.filter((c) => websiteDomain(c.website) === domain);
  return exact.length > 0 ? { candidates: exact, exact: true } : { candidates, exact: false };
}

/** How a company was asked for in the free lookup: by its domain, or by its name when there is no website. */
export function lookupQuery(company: { name: string; website: string | null }): { kind: "domain" | "name"; query: string } {
  const domain = websiteDomain(company.website);
  return domain ? { kind: "domain", query: domain } : { kind: "name", query: company.name.trim() };
}
