import "server-only";
import { escapeLike } from "../domain/search";
import { logoDomain } from "../logo";
import { supabaseServer } from "../supabase/server";

/**
 * True when a company's website has this domain, archived companies included. The logo route
 * only serves domains that belong to a company, so nobody can use up the logo service's request
 * quota by asking for random domains. Websites are stored as typed, so the database narrows by
 * a substring and the domain is then worked out exactly.
 */
export async function isCompanyDomain(domain: string): Promise<boolean> {
  const { data, error } = await supabaseServer()
    .from("companies")
    .select("website")
    .ilike("website", `%${escapeLike(domain)}%`)
    .limit(50);
  if (error) throw new Error(error.message);
  return data.some((row) => logoDomain(row.website) === domain);
}
