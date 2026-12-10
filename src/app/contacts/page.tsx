import { RememberList } from "@/components/remember-list";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { ContactTable } from "@/components/contacts/contact-table";
import { AddContact } from "@/components/records/add-buttons";
import { ListPagination } from "@/components/lists/list-pagination";
import { RecordFilters } from "@/components/lists/record-filters";
import { parseContactQuery, queryContacts, serializeContactQuery } from "@/lib/contact-list";
import { getContactListRows } from "@/lib/data/contacts";
import { getUsers } from "@/lib/data/users";
import { getCurrentUser } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{text.contacts.title}</h1>
        <div className="flex items-center gap-2">
          <Link href="/contacts/archived" className={buttonVariants({ variant: "ghost" })}>
            {text.archive.viewArchived}
          </Link>
          <Suspense fallback={null}>
            <AddContact />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.contacts.loading}</p>}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContactList({ searchParams }: { searchParams: PageProps<"/contacts">["searchParams"] }) {
  const [params, users, allRows] = await Promise.all([searchParams, getUsers(), getContactListRows()]);
  const actor = await getCurrentUser(users);
  const t = text.contacts;
  const query = parseContactQuery(params, users.map((u) => u.id));
  const result = queryContacts(allRows, query);
  const hrefFor = (page: number) => {
    const qs = serializeContactQuery({ ...query, page }).toString();
    return qs ? `/contacts?${qs}` : "/contacts";
  };

  const current: Record<string, string> = {};
  for (const [key, value] of serializeContactQuery({ ...query, page: 1 })) current[key] = value;

  return (
    <>
      <RememberList list="contacts" userId={actor.id} />
      <RecordFilters basePath="/contacts" params={current} label={t.filters.label} users={users} owner={query.owner} labels={t.filters} />

      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <p>{allRows.length > 0 && query.owner !== null ? t.emptyFiltered : t.emptyNone}</p>
          {!(allRows.length > 0 && query.owner !== null) && (
            <div className="mt-4">
              <AddContact variant="link" />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border">
          <ContactTable rows={result.rows} query={query} />
        </div>
      )}

      <ListPagination result={result} showing={t.showing} hrefFor={hrefFor} />
    </>
  );
}
