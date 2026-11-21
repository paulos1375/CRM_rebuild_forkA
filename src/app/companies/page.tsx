import { Suspense } from "react";
import { CompanyTable } from "@/components/companies/company-table";
import { ListPagination } from "@/components/lists/list-pagination";
import { RecordFilters } from "@/components/lists/record-filters";
import { parseCompanyQuery, queryCompanies, serializeCompanyQuery } from "@/lib/company-list";
import { getCompanyListRows } from "@/lib/data/companies";
import { getUsers } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.companies.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.companies.loading}</p>}>
        <CompanyList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompanyList({ searchParams }: { searchParams: PageProps<"/companies">["searchParams"] }) {
  const [params, users, allRows] = await Promise.all([searchParams, getUsers(), getCompanyListRows()]);
  const t = text.companies;
  const query = parseCompanyQuery(params, users.map((u) => u.id));
  const result = queryCompanies(allRows, query);
  const filtersActive = query.owner !== null || query.relationship !== null;
  const hrefFor = (page: number) => {
    const qs = serializeCompanyQuery({ ...query, page }).toString();
    return qs ? `/companies?${qs}` : "/companies";
  };

  const current: Record<string, string> = {};
  for (const [key, value] of serializeCompanyQuery({ ...query, page: 1 })) current[key] = value;

  return (
    <>
      <RecordFilters
        basePath="/companies"
        params={current}
        label={t.filters.label}
        users={users}
        owner={query.owner}
        relationship={query.relationship}
        showRelationship
        labels={t.filters}
      />

      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {allRows.length > 0 && filtersActive ? t.emptyFiltered : t.emptyNone}
        </div>
      ) : (
        <div className="rounded-lg border">
          <CompanyTable rows={result.rows} query={query} />
        </div>
      )}

      <ListPagination result={result} showing={t.showing} hrefFor={hrefFor} />
    </>
  );
}
