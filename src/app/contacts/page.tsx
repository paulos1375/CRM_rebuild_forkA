import { Suspense } from "react";
import { ContactTable } from "@/components/contacts/contact-table";
import { ListPagination } from "@/components/lists/list-pagination";
import { RecordFilters } from "@/components/lists/record-filters";
import { parseContactQuery, queryContacts, serializeContactQuery } from "@/lib/contact-list";
import { getContactListRows } from "@/lib/data/contacts";
import { getUsers } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.contacts.title}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.contacts.loading}</p>}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContactList({ searchParams }: { searchParams: PageProps<"/contacts">["searchParams"] }) {
  const [params, users, allRows] = await Promise.all([searchParams, getUsers(), getContactListRows()]);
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
      <RecordFilters basePath="/contacts" params={current} label={t.filters.label} users={users} owner={query.owner} labels={t.filters} />

      {result.total === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {allRows.length > 0 && query.owner !== null ? t.emptyFiltered : t.emptyNone}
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
