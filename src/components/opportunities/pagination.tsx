import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { serializeListQuery, type ListQuery, type ListResult } from "@/lib/opportunity-list";
import { text } from "@/lib/text";

export function Pagination({
  result,
  query,
  currentUserId,
}: {
  result: ListResult;
  query: ListQuery;
  currentUserId: number;
}) {
  const t = text.opportunities;
  const from = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);

  const href = (page: number) => {
    const qs = serializeListQuery({ ...query, page }, currentUserId).toString();
    return qs ? `/opportunities?${qs}` : "/opportunities";
  };

  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <p aria-live="polite">{t.showing(from, to, result.total)}</p>
      {result.pageCount > 1 && (
        <nav aria-label={t.paginationLabel} className="flex items-center gap-3">
          <span>{t.page(result.page, result.pageCount)}</span>
          {result.page > 1 ? (
            <Link href={href(result.page - 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t.previous}
            </Link>
          ) : null}
          {result.page < result.pageCount ? (
            <Link href={href(result.page + 1)} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              {t.next}
            </Link>
          ) : null}
        </nav>
      )}
    </div>
  );
}
