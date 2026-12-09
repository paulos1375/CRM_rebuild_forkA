"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROCESS_STAGES } from "@/lib/domain/processes";
import { serializeProcessQuery, type ProcessQuery } from "@/lib/domain/process-views";
import { text } from "@/lib/text";

const ALL = "all";

/** Owner, stage, overdue and escalated filters. The state lives in the URL, like the other lists. */
export function ProcessFilters({ query, users, currentUserId }: { query: ProcessQuery; users: { id: number; name: string }[]; currentUserId: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = text.process.overview;

  function update(patch: Partial<ProcessQuery>) {
    const qs = serializeProcessQuery({ ...query, ...patch, page: 1 }, currentUserId).toString();
    startTransition(() => router.push(qs ? `/processes?${qs}` : "/processes"));
  }

  const mineActive = query.owner === currentUserId;
  const isDefault = mineActive && !query.stage && !query.overdue && !query.escalated;
  const ownerItems = { [ALL]: t.allOwners, ...Object.fromEntries(users.map((u) => [String(u.id), u.name])) };
  const stageItems = { [ALL]: t.allStages, ...text.process.stage };

  return (
    <div role="group" aria-label={t.filtersLabel} aria-busy={pending} className="flex flex-wrap items-center gap-2">
      <Button variant={mineActive ? "default" : "outline"} size="sm" aria-pressed={mineActive} onClick={() => update({ owner: mineActive ? null : currentUserId })}>
        {t.mine}
      </Button>
      <Select value={query.owner === null ? ALL : String(query.owner)} items={ownerItems} onValueChange={(v) => v && update({ owner: v === ALL ? null : Number(v) })}>
        <SelectTrigger size="sm" aria-label={t.owner} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(ownerItems).map(([key, label]) => (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={query.stage ?? ALL} items={stageItems} onValueChange={(v) => v && update({ stage: v === ALL ? null : (v as (typeof PROCESS_STAGES)[number]) })}>
        <SelectTrigger size="sm" aria-label={t.stage} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t.allStages}</SelectItem>
          {PROCESS_STAGES.map((s) => (
            <SelectItem key={s} value={s}>
              {text.process.stage[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant={query.overdue ? "default" : "outline"} size="sm" aria-pressed={query.overdue} onClick={() => update({ overdue: !query.overdue })}>
        {t.overdueOnly}
      </Button>
      <Button variant={query.escalated ? "default" : "outline"} size="sm" aria-pressed={query.escalated} onClick={() => update({ escalated: !query.escalated })}>
        {t.escalatedOnly}
      </Button>
      {!isDefault && (
        <Button variant="ghost" size="sm" onClick={() => update({ owner: currentUserId, stage: null, overdue: false, escalated: false })}>
          {t.clear}
        </Button>
      )}
    </div>
  );
}
