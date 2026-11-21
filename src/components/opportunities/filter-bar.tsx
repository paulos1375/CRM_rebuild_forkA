"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PRIORITIES, RELATIONSHIPS, STAGES } from "@/lib/domain/types";
import { serializeListQuery, type ListFilters, type ListQuery } from "@/lib/opportunity-list";
import { text } from "@/lib/text";

const ALL = "all";

interface Props {
  query: ListQuery;
  users: { id: number; name: string }[];
  currentUserId: number;
}

export function FilterBar({ query, users, currentUserId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = text.opportunities.filters;

  function update(patch: Partial<ListFilters>) {
    const next: ListQuery = { ...query, filters: { ...query.filters, ...patch }, page: 1 };
    const qs = serializeListQuery(next, currentUserId).toString();
    startTransition(() => router.push(qs ? `/opportunities?${qs}` : "/opportunities"));
  }

  const { filters } = query;
  const isDefault =
    filters.owner === currentUserId &&
    !filters.stage &&
    !filters.priority &&
    !filters.relationship &&
    !filters.needsAttention;
  const mineActive = filters.owner === currentUserId;

  const ownerItems = { [ALL]: t.allOwners, ...Object.fromEntries(users.map((u) => [String(u.id), u.name])) };
  const stageItems = { [ALL]: t.allStages, ...text.stage };
  const priorityItems = { [ALL]: t.allPriorities, ...text.priority };
  const relationshipItems = { [ALL]: t.allRelationships, ...text.relationship };

  return (
    <div role="group" aria-label={t.label} className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <Button
        variant={mineActive ? "default" : "outline"}
        size="sm"
        aria-pressed={mineActive}
        onClick={() => update({ owner: mineActive ? null : currentUserId })}
      >
        {t.mine}
      </Button>

      <FilterSelect
        label={t.owner}
        items={ownerItems}
        value={filters.owner === null ? ALL : String(filters.owner)}
        onChange={(v) => update({ owner: v === ALL ? null : Number(v) })}
      />
      {query.view === "list" && (
      <FilterSelect
        label={t.stage}
        items={stageItems}
        value={filters.stage ?? ALL}
        onChange={(v) => update({ stage: v === ALL ? null : (v as (typeof STAGES)[number]) })}
      />
      )}
      <FilterSelect
        label={t.priority}
        items={priorityItems}
        value={filters.priority ?? ALL}
        onChange={(v) => update({ priority: v === ALL ? null : (v as (typeof PRIORITIES)[number]) })}
      />
      <FilterSelect
        label={t.relationship}
        items={relationshipItems}
        value={filters.relationship ?? ALL}
        onChange={(v) => update({ relationship: v === ALL ? null : (v as (typeof RELATIONSHIPS)[number]) })}
      />

      <Button
        variant={filters.needsAttention ? "default" : "outline"}
        size="sm"
        aria-pressed={filters.needsAttention}
        onClick={() => update({ needsAttention: !filters.needsAttention })}
      >
        {t.needsAttention}
      </Button>

      {!isDefault && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            update({ owner: currentUserId, stage: null, priority: null, relationship: null, needsAttention: false })
          }
        >
          {t.clear}
        </Button>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: Record<string, string>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} items={items} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger size="sm" aria-label={label} className="min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(items).map(([key, itemLabel]) => (
          <SelectItem key={key} value={key}>
            {itemLabel}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
