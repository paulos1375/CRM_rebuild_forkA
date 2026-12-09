"use client";

import { useState, useTransition } from "react";
import { changeDueDateAction, reassignTaskAction } from "@/app/processes/actions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { text } from "@/lib/text";

/** Changes the assignee of an open task. */
export function AssigneeSelect({ taskId, title, assigneeId, users }: { taskId: number; title: string; assigneeId: number; users: { id: number; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const items = Object.fromEntries(users.map((u) => [String(u.id), u.name]));

  return (
    <span className="inline-flex flex-col">
      <Select
        value={String(assigneeId)}
        items={items}
        disabled={pending}
        onValueChange={(v) =>
          v &&
          Number(v) !== assigneeId &&
          startTransition(async () => {
            const result = await reassignTaskAction(taskId, Number(v));
            setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : null);
          })
        }
      >
        <SelectTrigger size="sm" aria-label={text.process.page.reassign(title)} className="min-w-32">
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
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

/** Changes the due date of an open task. The change is saved when the date field loses focus or a date is picked. */
export function DueDateInput({ taskId, title, dueDate, overdue }: { taskId: number; title: string; dueDate: string; overdue: boolean }) {
  const [value, setValue] = useState(dueDate);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string) {
    if (next === dueDate || next === "") {
      setValue(dueDate);
      return;
    }
    startTransition(async () => {
      const result = await changeDueDateAction(taskId, next);
      if (result.status === "error") {
        setError(result.message ?? text.errors.saveFailed);
        setValue(dueDate);
      } else setError(null);
    });
  }

  return (
    <span className="inline-flex flex-col">
      <Input
        type="date"
        name="due-date"
        autoComplete="off"
        value={value}
        disabled={pending}
        aria-label={text.process.page.changeDueDate(title)}
        aria-invalid={error !== null}
        onChange={(e) => setValue(e.target.value)}
        onBlur={(e) => save(e.target.value)}
        className={`h-8 w-40 ${overdue ? "border-red-300 text-red-700" : ""}`}
      />
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
