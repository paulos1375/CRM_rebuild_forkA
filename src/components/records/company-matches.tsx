"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { findCompanyMatches } from "@/app/companies/actions";
import { CompanyName } from "@/components/company/company-logo";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { useMatches } from "./use-matches";

const NONE = { same: [], similar: [] };

/**
 * Under a company name field: a warning when a company with the same name exists, and
 * suggestions of similar ones. Neither blocks saving (spec/04, Duplicate warnings).
 */
export function CompanyMatches({ name }: { name: string }) {
  const t = text.create.company;
  const { same, similar } = useMatches(name, findCompanyMatches, NONE);
  if (same.length === 0 && similar.length === 0) return null;

  return (
    <div className="space-y-1.5 text-xs" aria-live="polite">
      {same.length > 0 && (
        <p className={`flex items-start gap-1.5 break-words ${statusStyles.noNextAction}`}>
          <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t.sameName(same[0].name)}{" "}
            <Link href={`/companies/${same[0].id}`} target="_blank" rel="noopener noreferrer" className="underline">
              {text.create.openExisting}
            </Link>
          </span>
        </p>
      )}
      {similar.length > 0 && (
        <div className="space-y-1 text-muted-foreground">
          <p>{t.similar}</p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {similar.map((c) => (
              <li key={c.id} className="min-w-0 max-w-full">
                <Link href={`/companies/${c.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full rounded-sm underline">
                  <CompanyName name={c.name} website={c.website} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
