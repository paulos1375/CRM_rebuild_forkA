"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { searchAll } from "@/app/search-actions";
import { CompanyLogo } from "@/components/company/company-logo";
import { useMatches } from "@/components/records/use-matches";
import { MIN_QUERY_LENGTH } from "@/lib/domain/search";
import type { SearchResults } from "@/lib/data/search";
import { text } from "@/lib/text";

const EMPTY: SearchResults = { companies: [], contacts: [], opportunities: [] };
const GROUPS = ["companies", "contacts", "opportunities"] as const;
const PATH = { companies: "/companies", contacts: "/contacts", opportunities: "/opportunities" } as const;

/** The global search box in the header (spec/03, Search). Results are grouped by type. */
export function GlobalSearch() {
  const t = text.search;
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Returning focus to the box after Escape must not open the panel again.
  const skipFocusOpen = useRef(false);
  const results = useMatches(query, searchAll, EMPTY, 200);

  const searchable = query.trim().length >= MIN_QUERY_LENGTH;
  // The hook returns its own empty value until an answer for this exact text has arrived.
  const ready = searchable && results !== EMPTY;
  const total = GROUPS.reduce((sum, group) => sum + results[group].length, 0);
  const showPanel = open && query.trim() !== "";

  // Close when a press lands outside the search. Not on blur: Safari does not focus a link or
  // button when it is clicked, so the box blurs with nothing to receive focus and the panel
  // would close before the click on a result lands.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const links = () => Array.from(containerRef.current?.querySelectorAll<HTMLAnchorElement>("a[data-hit]") ?? []);

  function close(refocus = false) {
    setOpen(false);
    if (refocus) {
      skipFocusOpen.current = true;
      inputRef.current?.focus();
    }
  }

  function onInputKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      links()[0]?.focus();
    } else if (event.key === "Enter") {
      const first = GROUPS.flatMap((group) => results[group].map((hit) => `${PATH[group]}/${hit.id}`))[0];
      if (first && ready) {
        event.preventDefault();
        close();
        router.push(first);
      }
    } else if (event.key === "Escape") {
      close();
    }
  }

  function onPanelKeyDown(event: React.KeyboardEvent) {
    const all = links();
    const index = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      all[Math.min(index + 1, all.length - 1)]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index <= 0) inputRef.current?.focus();
      else all[index - 1]?.focus();
    } else if (event.key === "Escape") {
      close(true);
    }
  }

  return (
    <div
      ref={containerRef}
      role="search"
      className="relative w-full max-w-sm"
      onBlur={(event) => {
        // Tabbing to something outside closes the panel. A blur with no target is a press, handled above.
        const next = event.relatedTarget as Node | null;
        if (next && !containerRef.current?.contains(next)) setOpen(false);
      }}
    >
      <label htmlFor="global-search" className="sr-only">
        {t.label}
      </label>
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        id="global-search"
        name="search"
        type="search"
        autoComplete="off"
        spellCheck={false}
        value={query}
        placeholder={t.placeholder}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (skipFocusOpen.current) skipFocusOpen.current = false;
          else setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onInputKeyDown}
        className="h-8 w-full rounded-lg border border-input bg-transparent pl-8 pr-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />

      <p className="sr-only" aria-live="polite">
        {ready ? t.resultsCount(total) : ""}
      </p>

      {showPanel && (
        <div
          onKeyDown={onPanelKeyDown}
          className="absolute left-0 top-full z-50 mt-1 max-h-[70dvh] w-[min(28rem,calc(100vw-3rem))] overflow-y-auto overscroll-contain rounded-lg border bg-popover p-2 text-sm shadow-md"
        >
          {!searchable ? (
            <p className="px-2 py-1.5 text-muted-foreground">{t.hint}</p>
          ) : !ready ? (
            <p className="px-2 py-1.5 text-muted-foreground">{t.searching}</p>
          ) : total === 0 ? (
            <p className="break-words px-2 py-1.5 text-muted-foreground">{t.noResults(query.trim())}</p>
          ) : (
            GROUPS.filter((group) => results[group].length > 0).map((group) => (
              <section key={group} aria-label={t.groups[group]} className="py-1">
                <p aria-hidden className="px-2 pb-1 text-xs font-medium text-muted-foreground">
                  {t.groups[group]}
                </p>
                <ul>
                  {results[group].map((hit) => (
                    <li key={hit.id}>
                      <Link
                        data-hit
                        href={`${PATH[group]}/${hit.id}`}
                        onClick={() => close()}
                        className="flex min-w-0 items-baseline justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <span className="flex min-w-0 items-center gap-2 font-medium">
                          {group === "companies" && hit.company && <CompanyLogo name={hit.company.name} website={hit.company.website} />}
                          <span className="min-w-0 truncate">{hit.label}</span>
                        </span>
                        {hit.detail && (
                          <span className="flex min-w-0 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                            {group !== "companies" && hit.company && <CompanyLogo name={hit.company.name} website={hit.company.website} />}
                            <span className="truncate">{hit.detail}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
