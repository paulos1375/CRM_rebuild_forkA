import { RememberList } from "@/components/remember-list";
import Link from "next/link";
import { Suspense } from "react";
import { ListPagination } from "@/components/lists/list-pagination";
import { NewProjectDialog } from "@/components/project/new-project-dialog";
import { ProjectFilters } from "@/components/project/project-filters";
import { ProjectTable } from "@/components/project/project-table";
import { getProjectRows } from "@/lib/data/projects";
import { getCompanyChoices } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { PROJECT_TABS, parseProjectQuery, queryProjects, serializeProjectQuery } from "@/lib/domain/project-views";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

export default function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.project.list.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.project.list.loading}</p>}>
        <ProjectList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProjectList({ searchParams }: { searchParams: PageProps<"/projects">["searchParams"] }) {
  const [params, users, rows, companies] = await Promise.all([searchParams, getUsers(), getProjectRows(), getCompanyChoices()]);
  const current = await getCurrentUser(users);
  const t = text.project.list;
  const today = todayInAmsterdam();
  const query = parseProjectQuery(params, users.map((u) => u.id));
  const result = queryProjects(rows, query);
  const filtersActive = query.kind !== null || query.lead !== null;
  const hrefFor = (patch: Partial<typeof query>) => {
    const qs = serializeProjectQuery({ ...query, ...patch }).toString();
    return qs ? `/projects?${qs}` : "/projects";
  };
  const empty =
    filtersActive && rows.some((r) => r.status === query.tab)
      ? t.emptyFiltered
      : { active: t.emptyActive, suspended: t.emptySuspended, completed: t.emptyCompleted, cancelled: t.emptyCancelled }[query.tab];

  return (
    <>
      <RememberList list="projects" userId={current.id} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label={t.tabs} className="flex gap-1 border-b">
          {PROJECT_TABS.map((tab) => (
            <Link
              key={tab}
              href={hrefFor({ tab, page: 1, sort: null })}
              aria-current={query.tab === tab ? "page" : undefined}
              className={cn(
                "-mb-px rounded-t-sm border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
                query.tab === tab ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {text.project.status[tab]}
            </Link>
          ))}
        </nav>
        <NewProjectDialog users={users.map((u) => ({ id: u.id, name: u.name }))} currentUserId={current.id} companies={companies} />
      </div>
      <ProjectFilters query={query} users={users.map((u) => ({ id: u.id, name: u.name }))} />
      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{empty}</p>
        </div>
      ) : (
        <div className="rounded-lg border">
          <ProjectTable rows={result.rows} query={query} today={today} />
        </div>
      )}
      <ListPagination result={result} showing={t.showing} hrefFor={(page) => hrefFor({ page })} />
    </>
  );
}
