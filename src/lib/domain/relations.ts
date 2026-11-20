import { isOpen } from "./derived";
import type { Stage } from "./types";

/** A contact can only be linked to an opportunity of its own company at the time of linking. */
export function canLinkContact(contactCompanyId: number | null, opportunityCompanyId: number): boolean {
  return contactCompanyId !== null && contactCompanyId === opportunityCompanyId;
}

/** True when a linked contact now belongs elsewhere, so the opportunity shows "now at ...". */
export function contactIsElsewhere(contactCompanyId: number | null, opportunityCompanyId: number): boolean {
  return contactCompanyId !== opportunityCompanyId;
}

/** A company with open opportunities cannot be archived until they are closed or archived. */
export function canArchiveCompany(
  opportunities: { id: number; stage: Stage; archived: boolean }[],
): { ok: true } | { ok: false; blockedBy: number[] } {
  const blockedBy = opportunities.filter((o) => !o.archived && isOpen(o.stage)).map((o) => o.id);
  return blockedBy.length === 0 ? { ok: true } : { ok: false, blockedBy };
}
