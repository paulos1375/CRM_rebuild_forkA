import { RememberList } from "@/components/remember-list";
import Link from "next/link";
import { Suspense } from "react";
import { ListPagination } from "@/components/lists/list-pagination";
import { ProcessAreaNav } from "@/components/process/process-area-nav";
import { ProcessFilters } from "@/components/process/process-filters";
import { ProcessTable } from "@/components/process/process-table";
import { todayInAmsterdam } from "@/lib/domain/dates";
import {
  matchesOwnerTypeAndStage,
  parseProcessQuery,
  PROCESS_TABS,
  processSummary,
  queryProcesses,
  serializeProcessQuery,
} from "@/lib/domain/process-views";
import { getOverviewRows } from "@/lib/data/process-lists";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

export default function ProcessesPage({ searchParams }: PageProps<"/processes">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.process.overview.title}</h1>
      <ProcessAreaNav current="overview" />
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.process.overview.loading}</p>}>
        <ProcessList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProcessList({ searchParams }: { searchParams: PageProps<"/processes">["searchParams"] }) {
  const [params, users, rows] = await Promise.all([searchParams, getUsers(), getOverviewRows()]);
  const current = await getCurrentUser(users);
  const t = text.process.overview;
  const today = todayInAmsterdam();
  const query = parseProcessQuery(params, current.id, users.map((u) => u.id));
  const result = queryProcesses(rows, query, today);
  const summary = processSummary(rows.filter((r) => matchesOwnerTypeAndStage(r, query)), today);
  const filtersActive = query.owner !== current.id || query.type !== null || query.stage !== null || query.overdue || query.escalated;

  const hrefFor = (patch: Partial<typeof query>) => {
    const qs = serializeProcessQuery({ ...query, ...patch }, current.id).toString();
    return qs ? `/processes?${qs}` : "/processes";
  };
  const empty = filtersActive && rows.some((r) => r.status === query.tab)
    ? t.emptyFiltered
    : { running: t.emptyRunning, completed: t.emptyCompleted, cancelled: t.emptyCancelled }[query.tab];

  return (
    <>
      <RememberList list="processes" userId={current.id} />
      <nav aria-label={t.tabs} className="flex gap-1 border-b">
        {PROCESS_TABS.map((tab) => (
          <Link
            key={tab}
            href={hrefFor({ tab, page: 1, sort: null })}
            aria-current={query.tab === tab ? "page" : undefined}
            className={cn(
              "-mb-px rounded-t-sm border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
              query.tab === tab ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {text.process.status[tab]}
          </Link>
        ))}
      </nav>
      <ProcessFilters query={query} users={users} currentUserId={current.id} />
      <p className="text-sm text-muted-foreground">{t.summary(summary)}</p>

      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{empty}</p>
        </div>
      ) : (
        <div className="rounded-lg border">
          <ProcessTable rows={result.rows} query={query} today={today} currentUserId={current.id} />
        </div>
      )}
      <ListPagination result={result} showing={t.showing} hrefFor={(page) => hrefFor({ page })} />
    </>
  );
}
