"use client";

import { Pencil } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { updateCompanyField } from "@/app/companies/[id]/actions";
import { updateContactField } from "@/app/contacts/[id]/actions";
import { changeOpportunityCompany, updateOpportunityField } from "@/app/opportunities/[id]/actions";
import { updateProjectFieldAction } from "@/app/projects/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { hasLogos, OptionLabel } from "@/components/company/company-logo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { text } from "@/lib/text";
import { INDUSTRY_LIST_ID, IndustryOptions } from "@/components/records/industry-options";
import { describeResult } from "./action-helpers";

export type InlineKind = "text" | "money" | "percent" | "date" | "select" | "propositions";

export type InlineRecord = "opportunity" | "company" | "contact" | "project";

interface Props {
  /** Which kind of record the field belongs to. Defaults to an opportunity. */
  record?: InlineRecord;
  recordId: number;
  /** The key sent to the server, from the data dictionary. */
  fieldKey: string;
  label: string;
  kind: InlineKind;
  /** The current value, used as the starting point of the editor. */
  value: string | number | number[] | null;
  /** Choices for select and propositions. Select values are numbers when `numeric` is set. */
  options?: { value: string; label: string; /** A company option: shows its logo. */ website?: string | null }[];
  numeric?: boolean;
  /** For a select: the option that means "no value". It is sent as null. */
  nullValue?: string;
  /** How the value is shown when not editing. */
  children: ReactNode;
}

/** Shows a value with a pencil. The pencil turns it into an editor that saves on Enter or Save. */
export function InlineField({ record = "opportunity", recordId, fieldKey, label, kind, value, options = [], numeric, nullValue, children }: Props) {
  const t = text.opportunity.edit;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | number[]>(() => start());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = `field-${fieldKey}`;

  function start() {
    return kind === "select" && value === null && nullValue !== undefined ? nullValue : initialDraft(kind, value);
  }

  function open() {
    setDraft(start());
    setError(null);
    setEditing(true);
  }

  function save(next: string | number[] = draft) {
    startTransition(async () => {
      const sent = kind === "select" && next === nullValue ? null : kind === "select" && numeric ? Number(next) : next;
      const result = await saveField(record, recordId, fieldKey, sent);
      if (result.status === "ok") {
        setEditing(false);
        return;
      }
      const { byField, general } = describeResult(result);
      setError(byField[fieldKey] ?? general ?? text.errors.saveFailed);
    });
  }

  if (!editing) {
    return (
      <span className="flex items-start gap-1.5">
        <span className="min-w-0">{children}</span>
        <Button variant="ghost" size="icon-xs" onClick={open} aria-label={t.editField(label)} className="shrink-0">
          <Pencil aria-hidden />
        </Button>
      </span>
    );
  }

  const cancel = () => setEditing(false);
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") cancel();
  };

  return (
    <div className="space-y-2" onKeyDown={onKeyDown}>
      {kind === "select" ? (
        <Select
          value={String(draft)}
          items={Object.fromEntries(options.map((o) => [o.value, o.label]))}
          disabled={pending}
          defaultOpen
          onValueChange={(v) => {
            if (v === null) return;
            setDraft(v);
            save(v);
          }}
        >
          <SelectTrigger size="sm" aria-label={label} className="min-w-40">
            <SelectValue>
              {hasLogos(options)
                ? (v: string | null) => {
                    const o = options.find((x) => x.value === v);
                    return o ? <OptionLabel label={o.label} website={o.website} /> : null;
                  }
                : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                <OptionLabel label={o.label} website={o.website} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : kind === "propositions" ? (
        <fieldset className="space-y-1.5">
          <legend className="sr-only">{label}</legend>
          {options.map((o) => {
            const id = Number(o.value);
            const checked = (draft as number[]).includes(id);
            return (
              <label key={o.value} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(on) =>
                    setDraft((d) => (on ? [...(d as number[]), id] : (d as number[]).filter((x) => x !== id)))
                  }
                />
                {o.label}
              </label>
            );
          })}
        </fieldset>
      ) : (
        <>
        <Input
          id={inputId}
          name={fieldKey}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          list={record === "company" && fieldKey === "industry" ? INDUSTRY_LIST_ID : undefined}
          type={kind === "date" ? "date" : kind === "text" ? "text" : "number"}
          inputMode={kind === "money" || kind === "percent" ? "numeric" : undefined}
          min={kind === "money" || kind === "percent" ? 0 : undefined}
          max={kind === "percent" ? 100 : undefined}
          step={kind === "money" || kind === "percent" ? 1 : undefined}
          value={draft as string}
          disabled={pending}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              save();
            }
          }}
          className="h-8 max-w-60"
        />
        {record === "company" && fieldKey === "industry" && <IndustryOptions />}
        </>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      {kind !== "select" && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => save()} disabled={pending}>
            {pending ? t.saving : t.save}
          </Button>
          <Button size="sm" variant="outline" onClick={cancel} disabled={pending}>
            {t.cancel}
          </Button>
        </div>
      )}
    </div>
  );
}

function saveField(record: InlineRecord, id: number, key: string, value: unknown) {
  if (record === "company") return updateCompanyField(id, { [key]: value });
  if (record === "contact") return updateContactField(id, { [key]: value });
  if (record === "project") return updateProjectFieldAction(id, { [key]: value });
  // The company of an opportunity has its own action, because moving it is logged.
  if (key === "company_id") return changeOpportunityCompany(id, value);
  return updateOpportunityField(id, { [key]: value });
}

function initialDraft(kind: InlineKind, value: Props["value"]): string | number[] {
  if (kind === "propositions") return Array.isArray(value) ? [...value] : [];
  return value === null || Array.isArray(value) ? "" : String(value);
}
