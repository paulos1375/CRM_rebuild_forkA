import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Paged } from "@/lib/list-utils";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

/** Paging for a list, with the row range and previous and next links. */
export function ListPagination({
  result,
  showing,
  hrefFor,
}: {
  result: Paged<unknown>;
  showing: (from: number, to: number, total: number) => string;
  hrefFor: (page: number) => string;
}) {
  const t = text.opportunities;
  const from = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <p aria-live="polite">{showing(from, to, result.total)}</p>
      {result.pageCount > 1 && (
        <nav aria-label={t.paginationLabel} className="flex items-center gap-3">
          <span>{t.page(result.page, result.pageCount)}</span>
          {result.page > 1 && (
            <Link href={hrefFor(result.page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t.previous}
            </Link>
          )}
          {result.page < result.pageCount && (
            <Link href={hrefFor(result.page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t.next}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
