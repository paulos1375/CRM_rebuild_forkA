import { TeamStrip } from "@/components/employees/team-strip";
import { ListLink } from "@/components/list-link";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CompanyName } from "@/components/company/company-logo";
import { ProcessTimeline } from "@/components/process/process-timeline";
import { ProjectControls } from "@/components/project/project-controls";
import { RoleNeedsCard } from "@/components/project/role-needs-card";
import { ProjectFields } from "@/components/project/project-fields";
import { InlineField } from "@/components/opportunity/inline-field";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProcessesOf } from "@/lib/data/process-lists";
import { getProject, getProjectTimeline } from "@/lib/data/projects";
import { getStaffingView } from "@/lib/data/staffing-view";
import { getUsers } from "@/lib/data/users";
import { todayInAmsterdam, toAmsterdamDate } from "@/lib/domain/dates";
import { isId } from "@/lib/domain/ids";
import { pastEndDate } from "@/lib/domain/projects";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <ListLink list="projects" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.project.page.back}
      </ListLink>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.project.page.loading}</p>}>
        <ProjectContent params={params} />
      </Suspense>
    </main>
  );
}

async function ProjectContent({ params }: { params: PageProps<"/projects/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!isId(id)) notFound();
  const [project, users, timeline] = await Promise.all([getProject(id), getUsers(), getProjectTimeline(id)]);
  if (!project) notFound();
  const staffing = await getStaffingView(project);
  const processes = project.opportunityId === null ? [] : await getProcessesOf({ opportunityId: project.opportunityId });

  const p = text.project.page;
  const today = todayInAmsterdam();
  const userChoices = users.map((u) => ({ id: u.id, name: u.name }));

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          {project.status === "active" || project.status === "suspended" ? (
            <InlineField record="project" recordId={project.id} fieldKey="name" label={p.name} kind="text" value={project.name}>
              <h1 className="min-w-0 break-words text-xl font-semibold">{project.name}</h1>
            </InlineField>
          ) : (
            <h1 className="min-w-0 break-words text-xl font-semibold">{project.name}</h1>
          )}
          <Badge variant="outline">{text.project.kind[project.kind]}</Badge>
          <ProjectStatusBadge status={project.status} pastEnd={pastEndDate({ status: project.status, endDate: project.endDate }, today)} />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {project.companyId !== null && project.companyName && (
            <Link href={`/companies/${project.companyId}`} className="inline-flex rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              <CompanyName name={project.companyName} website={project.companyWebsite} />
            </Link>
          )}
          {project.opportunityId !== null ? (
            <Link href={`/opportunities/${project.opportunityId}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              {p.opportunity}
            </Link>
          ) : project.kind === "external" ? (
            <span>{text.project.noOpportunity}</span>
          ) : null}
          {processes[0] && (
            <Link href={`/processes/${processes[0].id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              {p.processLink}
            </Link>
          )}
          <span>
            {p.lead}: <span className="text-foreground">{project.leadName}</span>
          </span>
          {project.team.length > 0 && <TeamStrip team={project.team} size="lg" moreHref="#roles-needed" />}
          <span>
            {p.created} {formatDate(toAmsterdamDate(project.createdAt))}
          </span>
          {project.endedAt && (
            <span>
              {p.ended} {formatDate(toAmsterdamDate(project.endedAt))}
            </span>
          )}
        </div>
      </div>

      {project.status === "suspended" && project.statusReason && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          {p.suspendedBanner(project.statusReason)}
        </p>
      )}
      {project.status === "cancelled" && project.statusReason && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          {p.cancelledBanner(project.statusReason)}
        </p>
      )}
      {project.status === "completed" && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          {p.completedBanner}
        </p>
      )}

      {(project.status === "active" || project.status === "suspended") && (
        <ProjectControls projectId={project.id} status={project.status} hasOpportunity={project.opportunityId !== null} />
      )}

      <Card>
        <CardHeader>
          <CardTitle>{p.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectFields
            projectId={project.id}
            leadId={project.leadId}
            leadName={project.leadName}
            startDate={project.startDate}
            endDate={project.endDate}
            status={project.status}
            users={userChoices}
          />
        </CardContent>
      </Card>

      <RoleNeedsCard projectId={staffing.projectId} needs={staffing.needs} items={staffing.items} editable={staffing.editable} period={staffing.period} />

      <Card>
        <CardHeader>
          <CardTitle>{p.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProcessTimeline entries={timeline} />
        </CardContent>
      </Card>
    </div>
  );
}
