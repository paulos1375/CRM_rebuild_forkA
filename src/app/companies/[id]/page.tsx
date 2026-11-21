import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NextActionCell } from "@/components/opportunities/next-action-cell";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { Timeline } from "@/components/opportunity/timeline";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCompanyDetail } from "@/lib/data/companies";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { toAmsterdamDate, todayInAmsterdam } from "@/lib/domain/dates";
import { formatDate, formatEuro } from "@/lib/format";
import { text } from "@/lib/text";
import { websiteHref } from "@/lib/website";

export default function CompanyPage({ params }: PageProps<"/companies/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link
        href="/companies"
        className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {text.companyPage.back}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.companyPage.loading}</p>}>
        <CompanyContent params={params} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({ params }: { params: PageProps<"/companies/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  const [company, users] = await Promise.all([getCompanyDetail(id), getUsers()]);
  if (!company) notFound();
  const current = await getCurrentUser(users);
  const today = todayInAmsterdam();
  const t = text.companyPage;
  const dash = <span className="text-muted-foreground">{text.opportunities.noValue}</span>;
  const href = websiteHref(company.website);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{company.name}</h1>
        <Badge variant="outline">{text.relationship[company.relationship]}</Badge>
        {company.archived && <Badge variant="outline">{t.archived}</Badge>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t.fields.website}>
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
            </Field>
            <Field label={t.fields.industry}>{company.industry ?? dash}</Field>
            <Field label={t.fields.size}>{company.size ? text.companySize[company.size] : dash}</Field>
            <Field label={t.fields.country}>{company.country ?? dash}</Field>
            <Field label={t.fields.city}>{company.city ?? dash}</Field>
            <Field label={t.fields.relationship}>{text.relationship[company.relationship]}</Field>
            <Field label={t.fields.owner}>{company.owner.name}</Field>
            <Field label={t.fields.created}>
              {text.opportunity.createdBy(formatDate(toAmsterdamDate(company.created_at)), company.created_by_name)}
            </Field>
          </dl>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t.sections.contacts}</CardTitle>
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
          <CardHeader>
            <CardTitle>{t.sections.opportunities}</CardTitle>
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
