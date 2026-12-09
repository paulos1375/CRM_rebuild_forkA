"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { text } from "@/lib/text";

/** Switches My tasks to another user's tasks. The choice is in the URL, and the current user is the default. */
export function UserFilter({ users, selected, currentUserId }: { users: { id: number; name: string }[]; selected: number; currentUserId: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const items = Object.fromEntries(users.map((u) => [String(u.id), u.name]));
  return (
    <div className="flex items-center gap-2 text-sm" aria-busy={pending}>
      <span className="text-muted-foreground">{text.process.myTasks.userFilter}</span>
      <Select
        value={String(selected)}
        items={items}
        onValueChange={(v) => v && startTransition(() => router.push(Number(v) === currentUserId ? "/tasks" : `/tasks?user=${v}`))}
      >
        <SelectTrigger size="sm" aria-label={text.process.myTasks.userFilter} className="min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {users.map((u) => (
            <SelectItem key={u.id} value={String(u.id)}>
              {u.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
