import { RememberList } from "@/components/remember-list";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { AddOpportunity } from "@/components/records/add-buttons";
import { Board } from "@/components/opportunities/board";
import { FilterBar } from "@/components/opportunities/filter-bar";
import { OpportunityTable } from "@/components/opportunities/opportunity-table";
import { Pagination } from "@/components/opportunities/pagination";
import { ViewSwitch } from "@/components/opportunities/view-switch";
import { buildBoard, currentQuarter } from "@/lib/board";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { getOpportunityListRows } from "@/lib/data/opportunities";
import { getActivePropositions } from "@/lib/data/opportunity-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { parseListQuery, queryList } from "@/lib/opportunity-list";
import { text } from "@/lib/text";

export default function OpportunitiesPage({ searchParams }: PageProps<"/opportunities">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{text.opportunities.title}</h1>
        <div className="flex items-center gap-2">
          <Link href="/opportunities/archived" className={buttonVariants({ variant: "ghost" })}>
            {text.archive.viewArchived}
          </Link>
          <Suspense fallback={null}>
            <AddOpportunity />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.opportunities.loading}</p>}>
        <OpportunityList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function OpportunityList({ searchParams }: { searchParams: PageProps<"/opportunities">["searchParams"] }) {
  const [params, users, allRows] = await Promise.all([searchParams, getUsers(), getOpportunityListRows()]);
  const current = await getCurrentUser(users);

  const today = todayInAmsterdam();
  const query = parseListQuery(
    params,
    current.id,
    users.map((u) => u.id),
  );
  const result = queryList(allRows, query, today);
  const board = query.view === "board";
  const columns = board ? buildBoard(allRows, query.filters, today) : [];
  const propositions = board ? await getActivePropositions() : [];

  const filtersActive =
    query.filters.owner !== null ||
    query.filters.stage !== null ||
    query.filters.priority !== null ||
    query.filters.relationship !== null ||
    query.filters.needsAttention;

  return (
    <>
      <RememberList list="opportunities" userId={current.id} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterBar query={query} users={users} currentUserId={current.id} />
        <ViewSwitch query={query} currentUserId={current.id} />
      </div>

      {allRows.length === 0 ? (
        <EmptyOpportunities />
      ) : board ? (
        <Board columns={columns} quarter={currentQuarter(today)} today={today} propositionOptions={propositions} />
      ) : result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {filtersActive ? text.opportunities.emptyFiltered : text.opportunities.emptyNone}
        </div>
      ) : (
        <div className="rounded-lg border">
          <OpportunityTable rows={result.rows} query={query} currentUserId={current.id} today={today} />
        </div>
      )}

      {!board && <Pagination result={result} query={query} currentUserId={current.id} />}
    </>
  );
}

/** Shown on the list and on the board when there are no opportunities at all (spec/03, Empty states). */
function EmptyOpportunities() {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
      <p>{text.opportunities.emptyNone}</p>
      <div className="mt-4">
        <AddOpportunity variant="link" />
      </div>
    </div>
  );
}
