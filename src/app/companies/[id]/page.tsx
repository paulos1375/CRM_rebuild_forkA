import { ListLink } from "@/components/list-link";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NextActionCell } from "@/components/opportunities/next-action-cell";
import { AddContact, AddOpportunity } from "@/components/records/add-buttons";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { InlineField } from "@/components/opportunity/inline-field";
import { Timeline } from "@/components/opportunity/timeline";
import { Badge } from "@/components/ui/badge";
import { CompanyLogo } from "@/components/company/company-logo";
import { ArchiveButton } from "@/components/records/archive-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AktaButton } from "@/components/akta/akta-button";
import { AktaCard } from "@/components/akta/akta-card";
import { aktaEnabled } from "@/lib/akta-client";
import { getAktaProfile } from "@/lib/data/akta";
import { getCompanyDetail } from "@/lib/data/companies";
import { getProcessesOf } from "@/lib/data/process-lists";
import { ProcessesCard } from "@/components/process/processes-card";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { COMPANY_SIZES, RELATIONSHIPS } from "@/lib/domain/types";
import { toAmsterdamDate, todayInAmsterdam } from "@/lib/domain/dates";
import { formatDate, formatEuro } from "@/lib/format";
import { text } from "@/lib/text";
import { websiteHref } from "@/lib/website";

export default function CompanyPage({ params, searchParams }: PageProps<"/companies/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <ListLink list="companies" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.companyPage.back}
      </ListLink>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.companyPage.loading}</p>}>
        <CompanyContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({ params, searchParams }: { params: PageProps<"/companies/[id]">["params"]; searchParams: PageProps<"/companies/[id]">["searchParams"] }) {
  const [{ id: rawId }, query] = await Promise.all([params, searchParams]);
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  const [company, users, processes, aktaProfile] = await Promise.all([getCompanyDetail(id), getUsers(), getProcessesOf({ companyId: id }), getAktaProfile(id)]);
  if (!company) notFound();
  const current = await getCurrentUser(users);
  const today = todayInAmsterdam();
  const t = text.companyPage;
  const dash = <span className="text-muted-foreground">{text.opportunities.noValue}</span>;
  const href = websiteHref(company.website);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <CompanyLogo name={company.name} website={company.website} size={40} />
        <InlineField record="company" recordId={id} fieldKey="name" label={t.fields.name} kind="text" value={company.name}>
          <h1 className="text-xl font-semibold">{company.name}</h1>
        </InlineField>
        <Badge variant="outline">{text.relationship[company.relationship]}</Badge>
        {company.archived && <Badge variant="outline">{t.archived}</Badge>}
        <ArchiveButton record="company" id={id} archived={company.archived} />
        {aktaEnabled() && !company.archived && !aktaProfile && <AktaButton companyId={id} companyName={company.name} autoOpen={query.akta === "1"} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t.fields.website}>
              <InlineField record="company" recordId={id} fieldKey="website" label={t.fields.website} kind="text" value={company.website}>
                {company.website ? (
                  href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="break-all hover:underline">
                      {company.website}
                    </a>
                  ) : (
                    <span className="break-all">{company.website}</span>
                  )
                ) : (
                  dash
                )}
              </InlineField>
            </Field>
            <Field label={t.fields.industry}>
              <InlineField record="company" recordId={id} fieldKey="industry" label={t.fields.industry} kind="text" value={company.industry}>
                {company.industry ?? dash}
              </InlineField>
            </Field>
            <Field label={t.fields.size}>
              <InlineField
                record="company"
                recordId={id}
                fieldKey="size"
                label={t.fields.size}
                kind="select"
                nullValue="none"
                value={company.size}
                options={[
                  { value: "none", label: t.noneOption },
                  ...COMPANY_SIZES.map((s) => ({ value: s, label: text.companySize[s] })),
                ]}
              >
                {company.size ? text.companySize[company.size] : dash}
              </InlineField>
            </Field>
            <Field label={t.fields.country}>
              <InlineField record="company" recordId={id} fieldKey="country" label={t.fields.country} kind="text" value={company.country}>
                {company.country ?? dash}
              </InlineField>
            </Field>
            <Field label={t.fields.city}>
              <InlineField record="company" recordId={id} fieldKey="city" label={t.fields.city} kind="text" value={company.city}>
                {company.city ?? dash}
              </InlineField>
            </Field>
            <Field label={t.fields.relationship}>
              <InlineField
                record="company"
                recordId={id}
                fieldKey="relationship"
                label={t.fields.relationship}
                kind="select"
                value={company.relationship}
                options={RELATIONSHIPS.map((r) => ({ value: r, label: text.relationship[r] }))}
              >
                {text.relationship[company.relationship]}
              </InlineField>
            </Field>
            <Field label={t.fields.owner}>
              <InlineField
                record="company"
                recordId={id}
                fieldKey="owner_id"
                label={t.fields.owner}
                kind="select"
                numeric
                value={company.owner.id}
                options={users.map((u) => ({ value: String(u.id), label: u.name }))}
              >
                {company.owner.name}
              </InlineField>
            </Field>
            <Field label={t.fields.created}>
              {text.opportunity.createdBy(formatDate(toAmsterdamDate(company.created_at)), company.created_by_name)}
            </Field>
          </dl>
        </CardContent>
      </Card>

      {aktaProfile && <AktaCard companyId={id} profile={aktaProfile} archived={company.archived} />}

      <div className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{t.sections.contacts}</CardTitle>
            {!company.archived && (
              <Suspense fallback={null}>
                <AddContact fixedCompany={{ id: company.id, name: company.name }} variant="link" />
              </Suspense>
            )}
          </CardHeader>
          <CardContent>
            {company.contacts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noContacts}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.contactColumns.name}</TableHead>
                    <TableHead>{t.contactColumns.job_title}</TableHead>
                    <TableHead>{t.contactColumns.email}</TableHead>
                    <TableHead>{t.contactColumns.phone}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {company.contacts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">
                        <Link href={`/contacts/${c.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                          {c.name}
                        </Link>
                        {c.archived && (
                          <Badge variant="outline" className="ml-2">
                            {t.archivedContact}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>{c.job_title ?? dash}</TableCell>
                      <TableCell>{c.email ? <a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a> : dash}</TableCell>
                      <TableCell>{c.phone ?? dash}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{t.sections.opportunities}</CardTitle>
            {!company.archived && (
              <Suspense fallback={null}>
                <AddOpportunity fixedCompany={{ id: company.id, name: company.name }} variant="link" />
              </Suspense>
            )}
          </CardHeader>
          <CardContent>
            {company.opportunities.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.noOpportunities}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.opportunityColumns.name}</TableHead>
                    <TableHead>{t.opportunityColumns.stage}</TableHead>
                    <TableHead>{t.opportunityColumns.next_action}</TableHead>
                    <TableHead className="text-right">{t.opportunityColumns.deal_value}</TableHead>
                    <TableHead>{t.opportunityColumns.owner}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {company.opportunities.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">
                        <Link href={`/opportunities/${o.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                          {o.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <StageBadge stage={o.stage} />
                      </TableCell>
                      <TableCell>
                        <NextActionCell nextAction={o.next_action} stage={o.stage} today={today} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{o.deal_value === null ? dash : formatEuro(o.deal_value)}</TableCell>
                      <TableCell>
                        <span title={o.owner_name}>{o.owner_initials}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <ProcessesCard rows={processes} today={today} showOpportunity />

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline record={{ kind: "company", id }} items={company.timeline} today={today} currentUserId={current.id} />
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
