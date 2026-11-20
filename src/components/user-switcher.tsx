"use client";

import { useTransition } from "react";
import { setCurrentUser } from "@/app/actions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { text } from "@/lib/text";

interface Props {
  users: { id: number; name: string }[];
  currentUserId: number;
}

export function UserSwitcher({ users, currentUserId }: Props) {
  const [pending, startTransition] = useTransition();
  const items = Object.fromEntries(users.map((u) => [String(u.id), u.name]));

  return (
    <div className="flex items-center gap-2 text-sm">
      <span id="user-switcher-label" className="text-muted-foreground">
        {text.header.actingAs}
      </span>
      <Select
        value={String(currentUserId)}
        items={items}
        disabled={pending}
        onValueChange={(value) => {
          if (value) startTransition(() => setCurrentUser(Number(value)));
        }}
      >
        <SelectTrigger size="sm" aria-labelledby="user-switcher-label" className="min-w-40">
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
