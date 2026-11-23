import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { Badge } from "@/components/ui/badge";
import { isOpen } from "@/lib/domain/derived";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { OpportunityDetail } from "@/lib/data/opportunity-detail";
import { PRIORITIES } from "@/lib/domain/types";
import { formatDate, formatEuro } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { InlineField } from "./inline-field";
import { StageControl } from "./stage-control";

interface Props {
  detail: OpportunityDetail;
  today: string;
  users: { id: number; name: string }[];
  /** Propositions that can be chosen: the active ones, plus any this opportunity already has. */
  propositionOptions: { id: number; name: string; active: boolean }[];
  /** Companies the opportunity can be moved to. */
  companyOptions: { id: number; name: string; website: string | null }[];
}

export function DetailsPanel({ detail, today, users, propositionOptions, companyOptions }: Props) {
  const t = text.opportunity;
  const f = detail.fields;
  const id = detail.id;
  const dash = <span className="text-muted-foreground">{t.none}</span>;
  const date = (value: string | null) => (value ? formatDate(value) : dash);
  const closed = !isOpen(f.stage);
  const closeDatePassed = !closed && f.expected_close_date !== null && f.expected_close_date < today;

  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t.fields.company}>
        <InlineField
          recordId={id}
          fieldKey="company_id"
          label={t.fields.company}
          kind="select"
          numeric
          value={detail.company.id}
          options={companyOptions.map((c) => ({ value: String(c.id), label: c.name, website: c.website }))}
        >
          <Link href={`/companies/${detail.company.id}`} className="hover:underline">
            <CompanyName name={detail.company.name} website={detail.company.website} />
          </Link>
        </InlineField>
      </Field>
      <Field label={t.fields.owner}>
        <InlineField
          recordId={id}
          fieldKey="owner_id"
          label={t.fields.owner}
          kind="select"
          numeric
          value={f.owner_id}
          options={users.map((u) => ({ value: String(u.id), label: u.name }))}
        >
          {detail.owner.name}
        </InlineField>
      </Field>
      <Field label={t.fields.stage}>
        <StageControl
          opportunityId={id}
          stage={f.stage}
          propositionOptions={propositionOptions.filter((p) => p.active).map(({ id, name }) => ({ id, name }))}
        />
      </Field>
      <Field label={t.fields.priority}>
        <InlineField
          recordId={id}
          fieldKey="priority"
          label={t.fields.priority}
          kind="select"
          value={f.priority}
          options={PRIORITIES.map((p) => ({ value: p, label: text.priority[p] }))}
        >
          {text.priority[f.priority]}
        </InlineField>
      </Field>
      <Field label={t.fields.deal_value}>
        <InlineField recordId={id} fieldKey="deal_value" label={t.fields.deal_value} kind="money" value={f.deal_value}>
          {f.deal_value === null ? dash : formatEuro(f.deal_value)}
        </InlineField>
      </Field>
      <Field label={t.fields.win_percentage}>
        <InlineField recordId={id} fieldKey="win_percentage" label={t.fields.win_percentage} kind="percent" value={f.win_percentage}>
          {f.win_percentage === null ? dash : `${f.win_percentage}%`}
        </InlineField>
      </Field>
      <Field label={t.fields.expected_close_date}>
        <InlineField recordId={id} fieldKey="expected_close_date" label={t.fields.expected_close_date} kind="date" value={f.expected_close_date}>
          {date(f.expected_close_date)}
          {closeDatePassed && (
            <span className={`ml-2 inline-flex items-center gap-1 text-xs ${statusStyles.noNextAction}`}>
              <TriangleAlert aria-hidden className="size-3.5" />
              {t.closeDatePassed}
            </span>
          )}
        </InlineField>
      </Field>
      <Field label={t.fields.project_start_date}>
        <InlineField recordId={id} fieldKey="project_start_date" label={t.fields.project_start_date} kind="date" value={f.project_start_date}>
          {date(f.project_start_date)}
        </InlineField>
      </Field>
      <Field label={t.fields.project_end_date}>
        <InlineField recordId={id} fieldKey="project_end_date" label={t.fields.project_end_date} kind="date" value={f.project_end_date}>
          {date(f.project_end_date)}
        </InlineField>
      </Field>
      <Field label={t.fields.propositions}>
        <InlineField
          recordId={id}
          fieldKey="propositions"
          label={t.fields.propositions}
          kind="propositions"
          value={f.propositions}
          options={propositionOptions.map((p) => ({ value: String(p.id), label: p.active ? p.name : `${p.name} (inactive)` }))}
        >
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
        </InlineField>
      </Field>
      <Field label={t.fields.closing_reason}>{f.closing_reason ? text.closingReason[f.closing_reason] : dash}</Field>
      <Field label={t.fields.closing_note}>
        {closed ? (
          <InlineField recordId={id} fieldKey="closing_note" label={t.fields.closing_note} kind="text" value={f.closing_note}>
            {f.closing_note ? f.closing_note : dash}
          </InlineField>
        ) : f.closing_note ? (
          f.closing_note
        ) : (
          dash
        )}
      </Field>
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
