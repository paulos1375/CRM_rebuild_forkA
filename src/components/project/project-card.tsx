import Link from "next/link";
import { TeamStrip } from "@/components/employees/team-strip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProjectRow } from "@/lib/domain/project-views";
import { pastEndDate } from "@/lib/domain/projects";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { ProjectStatusBadge } from "./status-badge";

/** The project of a won opportunity: its status, its dates next to the estimate that was sold, and how many roles are filled (spec/11, Views). */
export function ProjectCard({
  project,
  estimate,
  today,
}: {
  project: ProjectRow | null;
  /** The estimated project start and end date of the opportunity, when both are set. */
  estimate: { start: string; end: string } | null;
  today: string;
}) {
  const c = text.project.card;
  if (!project) return null;
  const period = text.project.list.period(formatDate(project.startDate), formatDate(project.endDate));
  const changed = estimate !== null && (estimate.start !== project.startDate || estimate.end !== project.endDate);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{c.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/projects/${project.id}`} className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {project.name}
          </Link>
          <ProjectStatusBadge status={project.status} pastEnd={pastEndDate({ status: project.status, endDate: project.endDate }, today)} />
        </div>
        <p className="tabular-nums">{period}</p>
        {changed && estimate && <p className="text-muted-foreground">{c.estimate(text.project.list.period(formatDate(estimate.start), formatDate(estimate.end)))}</p>}
        <p className="text-muted-foreground">{c.staffing(project.roleNeeds.filled, project.roleNeeds.total)}</p>
        <TeamStrip team={project.team} size="sm" moreHref={`/projects/${project.id}`} />
        {project.overAllocated && <p className="text-amber-700">{c.overAllocated}</p>}
      </CardContent>
    </Card>
  );
}
