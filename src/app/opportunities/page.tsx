import { Suspense } from "react";
import { FilterBar } from "@/components/opportunities/filter-bar";
import { OpportunityTable } from "@/components/opportunities/opportunity-table";
import { Pagination } from "@/components/opportunities/pagination";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { getOpportunityListRows } from "@/lib/data/opportunities";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { parseListQuery, queryList } from "@/lib/opportunity-list";
import { text } from "@/lib/text";

export default function OpportunitiesPage({ searchParams }: PageProps<"/opportunities">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.opportunities.title}</h1>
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

  const filtersActive =
    query.filters.owner !== null ||
    query.filters.stage !== null ||
    query.filters.priority !== null ||
    query.filters.relationship !== null ||
    query.filters.needsAttention;

  return (
    <>
      <FilterBar query={query} users={users} currentUserId={current.id} />

      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {allRows.length > 0 && filtersActive ? text.opportunities.emptyFiltered : text.opportunities.emptyNone}
        </div>
      ) : (
        <div className="rounded-lg border">
          <OpportunityTable rows={result.rows} query={query} currentUserId={current.id} today={today} />
        </div>
      )}

      <Pagination result={result} query={query} currentUserId={current.id} />
    </>
  );
}
