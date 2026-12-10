import { RememberList } from "@/components/remember-list";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { CompanyTable } from "@/components/companies/company-table";
import { ListPagination } from "@/components/lists/list-pagination";
import { AddCompany } from "@/components/records/add-buttons";
import { RecordFilters } from "@/components/lists/record-filters";
import { parseCompanyQuery, queryCompanies, serializeCompanyQuery } from "@/lib/company-list";
import { getCompanyListRows } from "@/lib/data/companies";
import { getUsers } from "@/lib/data/users";
import { getCurrentUser } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{text.companies.title}</h1>
        <div className="flex items-center gap-2">
          <Link href="/companies/archived" className={buttonVariants({ variant: "ghost" })}>
            {text.archive.viewArchived}
          </Link>
          <Suspense fallback={null}>
            <AddCompany />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.companies.loading}</p>}>
        <CompanyList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompanyList({ searchParams }: { searchParams: PageProps<"/companies">["searchParams"] }) {
  const [params, users, allRows] = await Promise.all([searchParams, getUsers(), getCompanyListRows()]);
  const actor = await getCurrentUser(users);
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
      <RememberList list="companies" userId={actor.id} />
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
          <p>{allRows.length > 0 && filtersActive ? t.emptyFiltered : t.emptyNone}</p>
          {!(allRows.length > 0 && filtersActive) && (
            <div className="mt-4">
              <AddCompany variant="link" />
            </div>
          )}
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
