"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { serializeProjectQuery, type ProjectQuery } from "@/lib/domain/project-views";
import { PROJECT_KINDS, type ProjectKind } from "@/lib/domain/projects";
import { text } from "@/lib/text";

const ALL = "all";

/** Kind and lead filters of the Projects list. The state lives in the URL, like the other lists. */
export function ProjectFilters({ query, users }: { query: ProjectQuery; users: { id: number; name: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = text.project.list;

  function update(patch: Partial<ProjectQuery>) {
    const qs = serializeProjectQuery({ ...query, ...patch, page: 1 }).toString();
    startTransition(() => router.push(qs ? `/projects?${qs}` : "/projects"));
  }

  const kindItems = { [ALL]: t.allKinds, ...text.project.kind };
  const leadItems = { [ALL]: t.allLeads, ...Object.fromEntries(users.map((u) => [String(u.id), u.name])) };
  const filtered = query.kind !== null || query.lead !== null;

  return (
    <div role="group" aria-label={t.filtersLabel} aria-busy={pending} className="flex flex-wrap items-center gap-2">
      <Select value={query.kind ?? ALL} items={kindItems} onValueChange={(v) => v && update({ kind: v === ALL ? null : (v as ProjectKind) })}>
        <SelectTrigger size="sm" aria-label={t.kind} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t.allKinds}</SelectItem>
          {PROJECT_KINDS.map((k) => (
            <SelectItem key={k} value={k}>
              {text.project.kind[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={query.lead === null ? ALL : String(query.lead)} items={leadItems} onValueChange={(v) => v && update({ lead: v === ALL ? null : Number(v) })}>
        <SelectTrigger size="sm" aria-label={t.lead} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t.allLeads}</SelectItem>
          {users.map((u) => (
            <SelectItem key={u.id} value={String(u.id)}>
              {u.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {filtered && (
        <Button variant="ghost" size="sm" onClick={() => update({ kind: null, lead: null })}>
          {t.clear}
        </Button>
      )}
    </div>
  );
}
