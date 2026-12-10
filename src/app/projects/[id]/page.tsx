import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CompanyName } from "@/components/company/company-logo";
import { ProcessTimeline } from "@/components/process/process-timeline";
import { ProjectControls } from "@/components/project/project-controls";
import { RoleNeedsCard, type RoleNeedView } from "@/components/project/role-needs-card";
import { ProjectFields } from "@/components/project/project-fields";
import { InlineField } from "@/components/opportunity/inline-field";
import { ProjectStatusBadge } from "@/components/project/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProcessesOf } from "@/lib/data/process-lists";
import { getProject, getProjectTimeline } from "@/lib/data/projects";
import { getEmployeeRows, getItemRows } from "@/lib/data/skills";
import { getBookings, getRoleNeeds } from "@/lib/data/staffing";
import { getUsers } from "@/lib/data/users";
import { todayInAmsterdam, toAmsterdamDate } from "@/lib/domain/dates";
import { isId } from "@/lib/domain/ids";
import { pastEndDate } from "@/lib/domain/projects";
import { rankEmployees } from "@/lib/domain/skills";
import { describeRequirements, peakLoad, roleNeedWarnings } from "@/lib/domain/staffing";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link href="/projects" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.project.page.back}
      </Link>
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
  const [roleNeeds, itemRows, employees, bookings] = await Promise.all([getRoleNeeds(id), getItemRows(), getEmployeeRows(), getBookings()]);
  const window = { start: project.startDate, end: project.endDate };
  const itemName = new Map(itemRows.map((i) => [i.id, i.name]));
  const needViews: RoleNeedView[] = roleNeeds.map((need) => {
    const employee = employees.find((e) => e.id === need.employeeId) ?? null;
    return {
      id: need.id,
      fte: need.fte,
      items: need.items,
      description: describeRequirements(itemRows, need.items),
      employeeId: need.employeeId,
      employeeName: employee?.name ?? null,
      warnings: roleNeedWarnings({ roleNeedId: need.id, items: itemRows, required: need.items, employee, window, bookings }),
      candidates: rankEmployees(employees, itemRows, need.items).map((c) => ({
        id: c.id,
        name: c.name,
        booked: peakLoad(bookings.filter((b) => b.employeeId === c.id && b.roleNeedId !== need.id), window),
        levels: c.levels.map((l) => ({ name: itemName.get(l.itemId) ?? "?", level: l.level })),
      })),
    };
  });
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

      <RoleNeedsCard
        projectId={project.id}
        needs={needViews}
        items={itemRows.map((i) => ({ id: i.id, name: i.name, kind: i.kind, active: i.active }))}
        editable={project.status === "active"}
        period={`${formatDate(project.startDate)} to ${formatDate(project.endDate)}`}
      />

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
