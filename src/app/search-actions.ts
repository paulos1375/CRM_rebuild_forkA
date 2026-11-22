"use server";

import { type SearchResults, searchRecords } from "@/lib/data/search";
import { searchTokens } from "@/lib/domain/search";
import { logActionError } from "@/lib/log-error";

const NONE: SearchResults = { companies: [], contacts: [], opportunities: [] };

/** Global search over names, archived records left out. Never throws: a failed search shows no results. */
export async function searchAll(query: unknown): Promise<SearchResults> {
  try {
    if (typeof query !== "string") return NONE;
    return await searchRecords(searchTokens(query));
  } catch (error) {
    logActionError("searchAll", error);
    return NONE;
  }
}
