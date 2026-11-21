"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RELATIONSHIPS, type Relationship } from "@/lib/domain/types";
import { text } from "@/lib/text";

const ALL = "all";

interface Props {
  /** The list's own path, for example /companies. */
  basePath: string;
  /** The current URL parameters, so sorting is kept when a filter changes. */
  params: Record<string, string>;
  label: string;
  users: { id: number; name: string }[];
  owner: number | null;
  /** Present only on the company list. */
  relationship?: Relationship | null;
  showRelationship?: boolean;
  labels: { owner: string; allOwners: string; relationship?: string; allRelationships?: string; clear: string };
}

/** Owner filter, plus the relationship filter on companies. The state lives in the URL. */
export function RecordFilters({ basePath, params, label, users, owner, relationship = null, showRelationship = false, labels }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(patch: { owner?: number | null; relationship?: Relationship | null }) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if ("owner" in patch) {
      if (patch.owner === null || patch.owner === undefined) next.delete("owner");
      else next.set("owner", String(patch.owner));
    }
    if ("relationship" in patch) {
      if (!patch.relationship) next.delete("relationship");
      else next.set("relationship", patch.relationship);
    }
    const qs = next.toString();
    startTransition(() => router.push(qs ? `${basePath}?${qs}` : basePath));
  }

  const ownerItems = { [ALL]: labels.allOwners, ...Object.fromEntries(users.map((u) => [String(u.id), u.name])) };
  const relationshipItems = { [ALL]: labels.allRelationships ?? "", ...text.relationship };
  const filtered = owner !== null || relationship !== null;

  return (
    <div role="group" aria-label={label} aria-busy={pending} className="flex flex-wrap items-center gap-2">
      <Select value={owner === null ? ALL : String(owner)} items={ownerItems} onValueChange={(v) => v && update({ owner: v === ALL ? null : Number(v) })}>
        <SelectTrigger size="sm" aria-label={labels.owner} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(ownerItems).map(([key, itemLabel]) => (
            <SelectItem key={key} value={key}>
              {itemLabel}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showRelationship && (
        <Select
          value={relationship ?? ALL}
          items={relationshipItems}
          onValueChange={(v) => v && update({ relationship: v === ALL ? null : (v as Relationship) })}
        >
          <SelectTrigger size="sm" aria-label={labels.relationship} className="min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{labels.allRelationships}</SelectItem>
            {RELATIONSHIPS.map((r) => (
              <SelectItem key={r} value={r}>
                {text.relationship[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {filtered && (
        <Button variant="ghost" size="sm" onClick={() => update({ owner: null, relationship: null })}>
          {labels.clear}
        </Button>
      )}
    </div>
  );
}
