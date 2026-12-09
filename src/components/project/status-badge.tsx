import { Badge } from "@/components/ui/badge";
import type { ProjectStatus } from "@/lib/domain/projects";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";

/** The status of a project, and the "Past end date" hint of an active project that is over. */
export function ProjectStatusBadge({ status, pastEnd = false }: { status: ProjectStatus; pastEnd?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant={status === "active" ? "outline" : "secondary"}>{text.project.status[status]}</Badge>
      {pastEnd && <span className={`text-xs font-medium ${statusStyles.noNextAction}`}>{text.project.pastEndDate}</span>}
    </span>
  );
}
