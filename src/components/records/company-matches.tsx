"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { findCompanyMatches } from "@/app/companies/actions";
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
        <p className="break-words text-muted-foreground">
          {t.similar}{" "}
          {similar.map((c, index) => (
            <span key={c.id}>
              {index > 0 && ", "}
              <Link href={`/companies/${c.id}`} target="_blank" rel="noopener noreferrer" className="underline">
                {c.name}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
