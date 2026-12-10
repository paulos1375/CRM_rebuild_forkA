import Link from "next/link";
import { Suspense } from "react";
import { getOverdueTaskCount } from "@/lib/data/process-lists";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { logActionError } from "@/lib/log-error";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { GlobalSearch } from "./global-search";
import { UserSwitcher } from "./user-switcher";

/** The frame is static. Only the switcher reads the cookie, so only it streams in. */
export function AppHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-12 max-w-screen-2xl items-center gap-6 px-6">
        <Link href="/opportunities" className="font-semibold">
          {text.appName}
        </Link>
        <nav aria-label={text.header.mainNavigation} className="flex items-center gap-4 text-sm">
          <Link href="/opportunities" className="font-medium">
            {text.nav.opportunities}
          </Link>
          <Link href="/companies" className="font-medium">
            {text.nav.companies}
          </Link>
          <Link href="/contacts" className="font-medium">
            {text.nav.contacts}
          </Link>
          <Link href="/employees" className="font-medium">
            {text.nav.employees}
          </Link>
          <Link href="/projects" className="font-medium">
            {text.nav.projects}
          </Link>
          <Link href="/processes" className="font-medium">
            {text.nav.processes}
          </Link>
          <Suspense fallback={<MyTasksLink overdue={0} />}>
            <MyTasksWithCount />
          </Suspense>
          <Link href="/settings" className="font-medium">
            {text.nav.settings}
          </Link>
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
  return <UserSwitcher users={users} currentUserId={current.id} />;
}

function MyTasksLink({ overdue }: { overdue: number }) {
  return (
    <Link href="/tasks" className="inline-flex items-center gap-1.5 font-medium">
      {text.nav.myTasks}
      {overdue > 0 && <span className={`text-xs ${statusStyles.overdue}`}>{text.nav.myTasksOverdue(overdue)}</span>}
    </Link>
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
