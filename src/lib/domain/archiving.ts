// Archiving rules (spec/04, Archiving). Pure functions. canArchiveCompany is in relations.ts.
import { isOpen } from "./derived";
import type { Stage, TimelineDraft } from "./types";

/**
 * An open opportunity cannot come back under an archived company, because that company
 * could not have been archived with it open. Closed ones stay active under an archived company.
 */
export function canRestoreOpportunity(stage: Stage, companyArchived: boolean): boolean {
  return !companyArchived || !isOpen(stage);
}

/** The system entry for archiving or restoring a record (spec/03, Timeline). */
export function archiveEntry(record: TimelineDraft["record"], archived: boolean): TimelineDraft {
  const label = record === "company" ? "Company" : record === "contact" ? "Contact" : "Opportunity";
  return {
    record,
    entry_type: archived ? "archived" : "restored",
    detail: `${label} ${archived ? "archived" : "restored"}`,
  };
}
