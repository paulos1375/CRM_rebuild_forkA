import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { isOpen } from "@/lib/domain/derived";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { OpportunityDetail } from "@/lib/data/opportunity-detail";
import { formatDate, formatEuro } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";

export function DetailsPanel({ detail, today }: { detail: OpportunityDetail; today: string }) {
  const t = text.opportunity;
  const f = detail.fields;
  const dash = <span className="text-muted-foreground">{t.none}</span>;
  const date = (value: string | null) => (value ? formatDate(value) : dash);

  const closeDatePassed = isOpen(f.stage) && f.expected_close_date !== null && f.expected_close_date < today;

  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t.fields.company}>{detail.company.name}</Field>
      <Field label={t.fields.owner}>{detail.owner.name}</Field>
      <Field label={t.fields.stage}>
        <StageBadge stage={f.stage} />
      </Field>
      <Field label={t.fields.priority}>{text.priority[f.priority]}</Field>
      <Field label={t.fields.deal_value}>{f.deal_value === null ? dash : formatEuro(f.deal_value)}</Field>
      <Field label={t.fields.win_percentage}>{f.win_percentage === null ? dash : `${f.win_percentage}%`}</Field>
      <Field label={t.fields.expected_close_date}>
        {date(f.expected_close_date)}
        {closeDatePassed && (
          <span className={`ml-2 inline-flex items-center gap-1 text-xs ${statusStyles.noNextAction}`}>
            <TriangleAlert aria-hidden className="size-3.5" />
            {t.closeDatePassed}
          </span>
        )}
      </Field>
      <Field label={t.fields.project_start_date}>{date(f.project_start_date)}</Field>
      <Field label={t.fields.project_end_date}>{date(f.project_end_date)}</Field>
      <Field label={t.fields.propositions}>
        {detail.propositions.length === 0 ? (
          dash
        ) : (
          <span className="flex flex-wrap gap-1.5">
            {detail.propositions.map((p) => (
              <Badge key={p.id} variant="secondary">
                {p.name}
                {!p.active && <span className="sr-only"> (inactive)</span>}
              </Badge>
            ))}
          </span>
        )}
      </Field>
      <Field label={t.fields.closing_reason}>
        {f.closing_reason ? text.closingReason[f.closing_reason] : dash}
      </Field>
      <Field label={t.fields.closing_note}>{f.closing_note ? f.closing_note : dash}</Field>
      <Field label={t.fields.closed_date}>{date(f.closed_date)}</Field>
      <Field label={t.fields.created}>
        {t.createdBy(formatDate(toAmsterdamDate(detail.created_at)), detail.created_by_name)}
      </Field>
    </dl>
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
