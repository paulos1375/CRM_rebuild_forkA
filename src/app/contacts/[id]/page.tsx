import { ListLink } from "@/components/list-link";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { InlineField } from "@/components/opportunity/inline-field";
import { Timeline } from "@/components/opportunity/timeline";
import { Badge } from "@/components/ui/badge";
import { CompanyName } from "@/components/company/company-logo";
import { ArchiveButton } from "@/components/records/archive-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getContactDetail } from "@/lib/data/contacts";
import { getCompanyChoices } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { toAmsterdamDate, todayInAmsterdam } from "@/lib/domain/dates";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export default function ContactPage({ params }: PageProps<"/contacts/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <ListLink list="contacts" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.contactPage.back}
      </ListLink>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.contactPage.loading}</p>}>
        <ContactContent params={params} />
      </Suspense>
    </main>
  );
}

async function ContactContent({ params }: { params: PageProps<"/contacts/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  const [contact, users] = await Promise.all([getContactDetail(id), getUsers()]);
  if (!contact) notFound();
  const [current, companyChoices] = await Promise.all([getCurrentUser(users), getCompanyChoices()]);
  // Companies it can move to, plus the current one even when that company is archived.
  const companyOptions =
    contact.company && !companyChoices.some((c) => c.id === contact.company!.id)
      ? [...companyChoices, { id: contact.company.id, name: contact.company.name, website: contact.company.website }]
      : companyChoices;
  const today = todayInAmsterdam();
  const t = text.contactPage;
  const dash = <span className="text-muted-foreground">{text.opportunities.noValue}</span>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">
          {contact.first_name} {contact.last_name}
        </h1>
        {contact.archived && <Badge variant="outline">{t.archived}</Badge>}
        <ArchiveButton record="contact" id={id} archived={contact.archived} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t.fields.first_name}>
              <InlineField record="contact" recordId={id} fieldKey="first_name" label={t.fields.first_name} kind="text" value={contact.first_name}>
                {contact.first_name}
              </InlineField>
            </Field>
            <Field label={t.fields.last_name}>
              <InlineField record="contact" recordId={id} fieldKey="last_name" label={t.fields.last_name} kind="text" value={contact.last_name}>
                {contact.last_name}
              </InlineField>
            </Field>
            <Field label={t.fields.email}>
              <InlineField record="contact" recordId={id} fieldKey="email" label={t.fields.email} kind="text" value={contact.email}>
                {contact.email ? <a href={`mailto:${contact.email}`} className="break-all hover:underline">{contact.email}</a> : dash}
              </InlineField>
            </Field>
            <Field label={t.fields.phone}>
              <InlineField record="contact" recordId={id} fieldKey="phone" label={t.fields.phone} kind="text" value={contact.phone}>
                {contact.phone ?? dash}
              </InlineField>
            </Field>
            <Field label={t.fields.job_title}>
              <InlineField record="contact" recordId={id} fieldKey="job_title" label={t.fields.job_title} kind="text" value={contact.job_title}>
                {contact.job_title ?? dash}
              </InlineField>
            </Field>
            <Field label={t.fields.company}>
              <InlineField
                record="contact"
                recordId={id}
                fieldKey="company_id"
                label={t.fields.company}
                kind="select"
                numeric
                nullValue="none"
                value={contact.company?.id ?? null}
                options={[
                  { value: "none", label: t.noneOption },
                  ...companyOptions.map((c) => ({ value: String(c.id), label: c.name, website: c.website })),
                ]}
              >
                {contact.company ? (
                  <>
                    <Link href={`/companies/${contact.company.id}`} className="hover:underline">
                      <CompanyName name={contact.company.name} website={contact.company.website} />
                    </Link>
                    {contact.company.archived && (
                      <Badge variant="outline" className="ml-2">
                        {text.companyPage.archived}
                      </Badge>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">{t.noCompany}</span>
                )}
              </InlineField>
            </Field>
            <Field label={t.fields.owner}>
              <InlineField
                record="contact"
                recordId={id}
                fieldKey="owner_id"
                label={t.fields.owner}
                kind="select"
                numeric
                value={contact.owner.id}
                options={users.map((u) => ({ value: String(u.id), label: u.name }))}
              >
                {contact.owner.name}
              </InlineField>
            </Field>
            <Field label={t.fields.created}>
              {text.opportunity.createdBy(formatDate(toAmsterdamDate(contact.created_at)), contact.created_by_name)}
            </Field>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.opportunities}</CardTitle>
        </CardHeader>
        <CardContent>
          {contact.opportunities.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noOpportunities}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.opportunityColumns.name}</TableHead>
                  <TableHead>{t.opportunityColumns.company}</TableHead>
                  <TableHead>{t.opportunityColumns.stage}</TableHead>
                  <TableHead>{t.opportunityColumns.role}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contact.opportunities.map((o) => (
                  <TableRow key={o.link_id}>
                    <TableCell className="font-medium">
                      <Link href={`/opportunities/${o.opportunity_id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                        {o.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/companies/${o.company_id}`} className="hover:underline">
                        {o.company_name}
                      </Link>
                      {contact.company?.id !== o.company_id && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({contact.company ? t.nowAt(contact.company.name) : t.noLongerAtCompany})
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StageBadge stage={o.stage} />
                    </TableCell>
                    <TableCell>{text.contactRole[o.role]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline record={{ kind: "contact", id }} items={contact.timeline} today={today} currentUserId={current.id} />
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
