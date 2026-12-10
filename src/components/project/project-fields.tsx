import { InlineField } from "@/components/opportunity/inline-field";
import type { ProjectStatus } from "@/lib/domain/projects";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

/**
 * The lead and the delivery period of a project, each with a pencil like the fields of an opportunity
 * (spec/11 rules 5 and 6). The lead can change while the project is active or suspended, the dates
 * only while it is active.
 */
export function ProjectFields({
  projectId,
  leadId,
  leadName,
  startDate,
  endDate,
  status,
  users,
}: {
  projectId: number;
  leadId: number;
  leadName: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  users: { id: number; name: string }[];
}) {
  const p = text.project.page;
  const canEditLead = status === "active" || status === "suspended";
  const canEditDates = status === "active";
  const row = (label: string, editable: boolean, field: Parameters<typeof InlineField>[0] | null, shown: string) => (
    <div className="space-y-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>
        {editable && field ? (
          <InlineField {...field}>
            <span>{shown}</span>
          </InlineField>
        ) : (
          shown
        )}
      </dd>
    </div>
  );

  return (
    <div className="space-y-3">
      <dl className="grid gap-4 sm:grid-cols-3">
        {row(
          p.lead,
          canEditLead,
          {
            record: "project",
            recordId: projectId,
            fieldKey: "lead_id",
            label: p.lead,
            kind: "select",
            numeric: true,
            value: leadId,
            options: users.map((u) => ({ value: String(u.id), label: u.name })),
            children: null,
          },
          leadName,
        )}
        {row(
          p.start,
          canEditDates,
          { record: "project", recordId: projectId, fieldKey: "start_date", label: p.start, kind: "date", value: startDate, children: null },
          formatDate(startDate),
        )}
        {row(
          p.end,
          canEditDates,
          { record: "project", recordId: projectId, fieldKey: "end_date", label: p.end, kind: "date", value: endDate, children: null },
          formatDate(endDate),
        )}
      </dl>
      {!canEditDates && canEditLead && <p className="text-xs text-muted-foreground">{p.readOnlyDates}</p>}
    </div>
  );
}
