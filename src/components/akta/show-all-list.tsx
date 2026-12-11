"use client";

import { useState } from "react";
import type { ViewItem } from "@/lib/domain/akta-view";
import { text } from "@/lib/text";

const FIRST = 3;

/** A list of items that shows the first three and a Show all button (spec/13 rule 7). Sources are links that open in a new tab. */
export function ShowAllList({ label, items }: { label: string; items: ViewItem[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, FIRST);
  const t = text.akta.card;
  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-medium">{label}</h4>
      <ul className="space-y-2">
        {shown.map((item, i) => (
          <li key={`${item.title ?? item.text ?? ""}-${i}`} className="space-y-0.5 text-sm">
            {item.title && <p className="break-words font-medium">{item.title}</p>}
            {item.text && <p className="break-words text-muted-foreground">{item.text}</p>}
            {item.meta.length > 0 && <p className="text-xs text-muted-foreground">{item.meta.join(" · ")}</p>}
            {item.sources.length > 0 && (
              <p className="text-xs">
                {item.sources.map((url, n) => (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mr-2 underline underline-offset-2 hover:text-foreground">
                    {t.source1(n + 1)}
                  </a>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      {items.length > FIRST && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="rounded-sm text-sm underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">
          {all ? t.showFewer : t.showAll(items.length)}
        </button>
      )}
    </div>
  );
}
