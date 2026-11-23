import "server-only";
import type { Relationship, Stage } from "../domain/types";
import { escapeLike, rankMatches } from "../domain/search";
import { supabaseServer } from "../supabase/server";
import { text } from "../text";

export interface SearchHit {
  id: number;
  label: string;
  detail: string;
  /** The company whose logo is shown: the result itself for a company, otherwise its company. */
  company: { name: string; website: string | null } | null;
}

export interface SearchResults {
  companies: SearchHit[];
  contacts: SearchHit[];
  opportunities: SearchHit[];
}

/** Candidates read per type before ranking. Each query is narrowed by the first word. */
const CANDIDATES = 50;
const PER_TYPE = 6;

type Company = { name: string; website: string | null };
const one = <T>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

/**
 * Names of companies, contacts and opportunities that contain every word, archived records
 * left out (spec/03, Search). The database narrows by the first word, then the words are
 * all checked and ranked here. Typed text is escaped, so it is only ever matched literally.
 */
export async function searchRecords(tokens: string[]): Promise<SearchResults> {
  if (tokens.length === 0) return { companies: [], contacts: [], opportunities: [] };
  const db = supabaseServer();
  const pattern = `%${escapeLike(tokens[0])}%`;

  const [companies, firstNames, lastNames, opportunities] = await Promise.all([
    db.from("companies").select("id, name, relationship, website").eq("archived", false).ilike("name", pattern).limit(CANDIDATES),
    db
      .from("contacts")
      .select("id, first_name, last_name, company:companies(name, website)")
      .eq("archived", false)
      .ilike("first_name", pattern)
      .limit(CANDIDATES),
    db
      .from("contacts")
      .select("id, first_name, last_name, company:companies(name, website)")
      .eq("archived", false)
      .ilike("last_name", pattern)
      .limit(CANDIDATES),
    db
      .from("opportunities")
      .select("id, name, stage, company:companies(name, website)")
      .eq("archived", false)
      .ilike("name", pattern)
      .limit(CANDIDATES),
  ]);
  for (const result of [companies, firstNames, lastNames, opportunities]) {
    if (result.error) throw new Error(result.error.message);
  }

  const contactRows = new Map<number, SearchHit>();
  for (const r of [...(firstNames.data ?? []), ...(lastNames.data ?? [])]) {
    const company = one(r.company as Company | Company[] | null);
    contactRows.set(r.id as number, {
      id: r.id as number,
      label: `${r.first_name} ${r.last_name}`,
      detail: company?.name ?? "",
      company,
    });
  }
  const byLabel = (hit: SearchHit) => hit.label;

  return {
    companies: rankMatches(
      (companies.data ?? []).map((r) => ({
        id: r.id as number,
        label: r.name as string,
        detail: text.relationship[r.relationship as Relationship],
        company: { name: r.name as string, website: (r.website as string | null) ?? null },
      })),
      byLabel,
      tokens,
      PER_TYPE,
    ),
    contacts: rankMatches([...contactRows.values()], byLabel, tokens, PER_TYPE),
    opportunities: rankMatches(
      (opportunities.data ?? []).map((r) => {
        const company = one(r.company as Company | Company[] | null);
        const stage = text.stage[r.stage as Stage];
        return {
          id: r.id as number,
          label: r.name as string,
          detail: company ? `${company.name} · ${stage}` : stage,
          company,
        };
      }),
      byLabel,
      tokens,
      PER_TYPE,
    ),
  };
}
