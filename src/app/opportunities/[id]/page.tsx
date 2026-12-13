import { ListLink } from "@/components/list-link";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { ContactsPanel } from "@/components/opportunity/contacts-panel";
import { InlineField } from "@/components/opportunity/inline-field";
import { DetailsPanel } from "@/components/opportunity/details-panel";
import { NextActionPanel } from "@/components/opportunity/next-action-panel";
import { Timeline } from "@/components/opportunity/timeline";
import { Badge } from "@/components/ui/badge";
import { CompanyName } from "@/components/company/company-logo";
import { ArchiveButton } from "@/components/records/archive-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import { getProcessesOf } from "@/lib/data/process-lists";
import { getProjectOfOpportunity } from "@/lib/data/projects";
import { ProjectCard } from "@/components/project/project-card";
import { ProcessesCard } from "@/components/process/processes-card";
import { startableTypes } from "@/lib/domain/processes";
import { OPEN_STAGES } from "@/lib/domain/types";
import { RfpFlagControl } from "@/components/rfp/rfp-flag-control";
import { getActivePropositions, getEligibleContacts } from "@/lib/data/opportunity-writes";
import { getCompanyChoices } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { text } from "@/lib/text";

export default function OpportunityPage({ params }: PageProps<"/opportunities/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <ListLink list="opportunities" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.opportunity.back}
      </ListLink>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.opportunity.loading}</p>}>
        <OpportunityContent params={params} />
      </Suspense>
    </main>
  );
}

async function OpportunityContent({ params }: { params: PageProps<"/opportunities/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  const [detail, users, processes, project] = await Promise.all([getOpportunityDetail(id), getUsers(), getProcessesOf({ opportunityId: id }), getProjectOfOpportunity(id)]);
  if (!detail) notFound();
  const [current, activePropositions, eligibleContacts, companyChoices] = await Promise.all([
    getCurrentUser(users),
    getActivePropositions(),
    getEligibleContacts(detail.company.id, id),
    getCompanyChoices(),
  ]);
  const today = todayInAmsterdam();
  const t = text.opportunity;

  // Active propositions, plus any this opportunity already uses that have been deactivated.
  const propositionOptions = [
    ...activePropositions.map((p) => ({ ...p, active: true })),
    ...detail.propositions.filter((p) => !p.active),
  ].sort((a, b) => a.name.localeCompare(b.name, "en"));

  // Companies it can move to, plus the current one even when that company is archived.
  const companyOptions = companyChoices.some((c) => c.id === detail.company.id)
    ? companyChoices
    : [...companyChoices, { id: detail.company.id, name: detail.company.name, website: detail.company.website }];

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <InlineField recordId={id} fieldKey="name" label={t.edit.name} kind="text" value={detail.fields.name}>
            <h1 className="text-xl font-semibold">{detail.fields.name}</h1>
          </InlineField>
          <StageBadge stage={detail.fields.stage} />
          {detail.archived && <Badge variant="outline">{t.archived}</Badge>}
          <ArchiveButton record="opportunity" id={id} archived={detail.archived} />
        </div>
        <Link href={`/companies/${detail.company.id}`} className="inline-flex max-w-full rounded-sm text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <CompanyName name={detail.company.name} website={detail.company.website} />
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <DetailsPanel
            detail={detail}
            today={today}
            users={users}
            propositionOptions={propositionOptions}
            companyOptions={companyOptions}
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.sections.nextAction}</CardTitle>
          </CardHeader>
          <CardContent>
            <NextActionPanel detail={detail} today={today} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t.sections.contacts}</CardTitle>
          </CardHeader>
          <CardContent>
            <ContactsPanel opportunityId={id} companyId={detail.company.id} contacts={detail.contacts} eligible={eligibleContacts} />
          </CardContent>
        </Card>
      </div>

      <ProjectCard
        project={project}
        estimate={detail.fields.project_start_date && detail.fields.project_end_date ? { start: detail.fields.project_start_date, end: detail.fields.project_end_date } : null}
        today={today}
      />
      <RfpFlagControl
        opportunityId={id}
        rfp={detail.fields.rfp}
        open={!detail.archived && (OPEN_STAGES as readonly string[]).includes(detail.fields.stage)}
        running={processes.some((p) => p.type === "rfp_response" && p.status === "running")}
        users={users.map((u) => ({ id: u.id, name: u.name }))}
        currentUserId={current.id}
      />
      <ProcessesCard
        rows={processes}
        today={today}
        showOpportunity={false}
        start={{
          opportunityId: id,
          types: startableTypes({ stage: detail.fields.stage, archived: detail.archived, rfp: detail.fields.rfp }, processes.filter((p) => p.status === "running").map((p) => p.type)),
          users: users.map((u) => ({ id: u.id, name: u.name })),
          currentUserId: current.id,
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline
            record={{ kind: "opportunity", id }}
            items={detail.timeline}
            upcoming={detail.nextAction ? { nextAction: detail.nextAction, stage: detail.fields.stage } : undefined}
            today={today}
            currentUserId={current.id}
          />
        </CardContent>
      </Card>
    </div>
  );
}
