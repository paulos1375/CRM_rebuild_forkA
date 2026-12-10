import { Suspense } from "react";
import { getOverdueTaskCount } from "@/lib/data/process-lists";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { logActionError } from "@/lib/log-error";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { GlobalSearch } from "./global-search";
import { ListLink } from "./list-link";
import { NavLink } from "./nav-link";
import { ActingUserMarker } from "./remember-list";
import { UserSwitcher } from "./user-switcher";

/** The frame is static. Only the switcher reads the cookie, so only it streams in. */
export function AppHeader() {
  return (
    <header className="app-header border-b bg-background text-foreground">
      <div className="mx-auto flex h-12 max-w-screen-2xl items-center gap-6 px-6">
        <ListLink list="opportunities" className="font-semibold">
          {text.appName}
        </ListLink>
        <nav aria-label={text.header.mainNavigation} className="app-nav flex items-center gap-4 text-sm">
          <NavLink href="/opportunities" list="opportunities">
            {text.nav.opportunities}
          </NavLink>
          <NavLink href="/companies" list="companies">
            {text.nav.companies}
          </NavLink>
          <NavLink href="/contacts" list="contacts">
            {text.nav.contacts}
          </NavLink>
          <NavLink href="/employees">
            {text.nav.employees}
          </NavLink>
          <NavLink href="/projects" list="projects">
            {text.nav.projects}
          </NavLink>
          <NavLink href="/processes" list="processes">
            {text.nav.processes}
          </NavLink>
          <Suspense fallback={<MyTasksLink overdue={0} />}>
            <MyTasksWithCount />
          </Suspense>
          <NavLink href="/settings">
            {text.nav.settings}
          </NavLink>
        </nav>
        <div className="flex min-w-0 flex-1 justify-center">
          <GlobalSearch />
        </div>
        <div>
          <Suspense fallback={<div className="h-8 w-60" aria-hidden />}>
            <CurrentUserSwitcher />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function CurrentUserSwitcher() {
  const users = await getUsers();
  const current = await getCurrentUser(users);
  return (
    <>
      <ActingUserMarker userId={current.id} />
      <UserSwitcher users={users} currentUserId={current.id} />
    </>
  );
}

function MyTasksLink({ overdue }: { overdue: number }) {
  return (
    <NavLink href="/tasks" list="tasks" className="inline-flex items-center gap-1.5">
      {text.nav.myTasks}
      {overdue > 0 && <span className={`rounded-sm bg-white px-1.5 py-0.5 text-xs ${statusStyles.overdue}`}>{text.nav.myTasksOverdue(overdue)}</span>}
    </NavLink>
  );
}

/** The count of overdue tasks of the current user, next to the link. Reads the cookie, so it streams in. */
async function MyTasksWithCount() {
  const users = await getUsers();
  const current = await getCurrentUser(users);
  // The count is a courtesy on every page, so a failed read must not break the page: show the link without it.
  const overdue = await getOverdueTaskCount(current.id, todayInAmsterdam()).catch((error) => {
    logActionError("myTasksCount", error);
    return 0;
  });
  return <MyTasksLink overdue={overdue} />;
}
