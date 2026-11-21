"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Looks up matches for what is being typed, after a short pause. An answer that
 * arrives after the person typed something newer is ignored. An empty query always
 * shows no matches.
 */
export function useMatches<T>(query: string, lookup: (query: string) => Promise<T>, empty: T, delayMs = 250): T {
  const [found, setFound] = useState<{ query: string; matches: T } | null>(null);
  const lookupRef = useRef(lookup);

  useEffect(() => {
    lookupRef.current = lookup;
  });

  useEffect(() => {
    if (query.trim() === "") return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const matches = await lookupRef.current(query);
        if (current) setFound({ query, matches });
      } catch {
        if (current) setFound(null);
      }
    }, delayMs);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, delayMs]);

  // Matches found for an earlier text are not shown for the current one.
  return query.trim() !== "" && found?.query === query ? found.matches : empty;
}
