import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser, getUsers } from "@/lib/data/users";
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
