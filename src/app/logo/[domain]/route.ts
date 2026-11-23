import { cacheLife } from "next/cache";
import type { NextRequest } from "next/server";
import { isCompanyDomain } from "@/lib/data/logo-domains";
import { logoDomain, logoServiceBase, logoServiceUrl, parseLogoSize } from "@/lib/logo";
import { fetchLogo } from "@/lib/logo-fetch";
import { logActionError } from "@/lib/log-error";

const MONTH = 60 * 60 * 24 * 30;
const DAY = 60 * 60 * 24;

type CachedLogo = { kind: "none" } | { kind: "logo"; data: string };

/**
 * A company logo for a domain of a company's website, fetched from Logo.dev on the server and
 * passed on with a long cache (spec/04, Company logos). Browsers only ever talk to the app. A logo is kept for 30 days,
 * "no logo" for 1 day, and a failure is not kept at all.
 */
async function cachedLogo(domain: string, size: number): Promise<CachedLogo> {
  "use cache";
  const token = process.env.LOGO_DEV_API_KEY ?? "";
  const base = logoServiceBase(process.env.LOGO_DEV_BASE_URL);
  const result = await fetchLogo(logoServiceUrl(base, domain, token, size));
  if (result.kind === "none") {
    cacheLife({ stale: DAY, revalidate: DAY, expire: 2 * DAY });
    return { kind: "none" };
  }
  cacheLife({ stale: DAY, revalidate: MONTH, expire: 2 * MONTH });
  return { kind: "logo", data: Buffer.from(result.bytes).toString("base64") };
}

const cacheHeader = (seconds: number) => `public, max-age=${seconds}, s-maxage=${seconds}`;

export async function GET(request: NextRequest, ctx: RouteContext<"/logo/[domain]">) {
  const { domain } = await ctx.params;
  const size = parseLogoSize(request.nextUrl.searchParams.get("size"));
  // Only a clean domain and one of the two sizes. The service address is fixed, so this is not an open proxy.
  if (size === null || logoDomain(domain) !== domain) return new Response(null, { status: 400 });
  // Without a key there are no logos: the page shows the letter.
  if (!process.env.LOGO_DEV_API_KEY) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

  try {
    // Only domains that belong to a company, so random domains cannot use up the service's quota.
    if (!(await isCompanyDomain(domain))) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
    const result = await cachedLogo(domain, size);
    if (result.kind === "none") return new Response(null, { status: 404, headers: { "Cache-Control": cacheHeader(DAY) } });
    return new Response(Buffer.from(result.data, "base64"), {
      headers: { "Content-Type": "image/png", "X-Content-Type-Options": "nosniff", "Cache-Control": cacheHeader(MONTH) },
    });
  } catch (error) {
    logActionError("logo", error);
    return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
