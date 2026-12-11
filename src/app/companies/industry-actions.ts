"use server";

import { getIndustries } from "@/lib/data/akta";
import { logActionError } from "@/lib/log-error";

/** The labels of the Industry list, for the suggestions of an industry field (spec/13 rule 9). */
export async function listIndustriesAction(): Promise<string[]> {
  try {
    return (await getIndustries()).map((i) => i.label);
  } catch (error) {
    logActionError("listIndustries", error);
    return [];
  }
}
