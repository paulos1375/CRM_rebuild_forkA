import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { serializeListQuery, type ListQuery } from "@/lib/opportunity-list";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

/** Switches between the list and the board. The filters carry over, through the URL. */
export function ViewSwitch({ query, currentUserId }: { query: ListQuery; currentUserId: number }) {
  const t = text.opportunities.views;
  const href = (view: ListQuery["view"]) => {
    // Sorting and paging belong to the list only.
    const qs = serializeListQuery({ ...query, view, sort: null, dir: "asc", page: 1 }, currentUserId).toString();
    return qs ? `/opportunities?${qs}` : "/opportunities";
  };

  return (
    <nav aria-label={t.label} className="flex items-center gap-1">
      {(["list", "board"] as const).map((view) => (
        <Link
          key={view}
          href={href(view)}
          aria-current={query.view === view ? "page" : undefined}
          className={cn(buttonVariants({ variant: query.view === view ? "default" : "outline", size: "sm" }))}
        >
          {t[view]}
        </Link>
      ))}
    </nav>
  );
}
