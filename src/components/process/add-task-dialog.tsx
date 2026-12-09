"use client";

import { useState, useTransition } from "react";
import { addTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ProcessStage } from "@/lib/domain/processes";
import { text } from "@/lib/text";

/** Adds a task to the current or a later stage. Added tasks are never mandatory (spec/08 rule 7). */
export function AddTaskButton({
  processId,
  stages,
  currentStage,
  ownerId,
  users,
  today,
}: {
  processId: number;
  stages: ProcessStage[];
  currentStage: ProcessStage;
  ownerId: number;
  users: { id: number; name: string }[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const t = text.process.addTask;
  const [stage, setStage] = useState<ProcessStage>(currentStage);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(today);
  const [assignee, setAssignee] = useState(String(ownerId));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // The page stays mounted when the stage moves on, so the fields start fresh each time the dialog opens.
  function openDialog() {
    setStage(currentStage);
    setTitle("");
    setDescription("");
    setDueDate(today);
    setAssignee(String(ownerId));
    setError(null);
    setOpen(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addTaskAction(processId, { stage, title, description, dueDate, assigneeId: Number(assignee) });
      if (result.status === "ok") {
        setOpen(false);
      } else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  const stageItems = Object.fromEntries(stages.map((s) => [s, text.process.stage[s]]));
  const userItems = Object.fromEntries(users.map((u) => [String(u.id), u.name]));

  return (
    <>
      <Button variant="outline" size="sm" onClick={openDialog}>
        {text.process.page.addTask}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t.title}</DialogTitle>
              <DialogDescription>{t.description}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="task-title">{t.name}</Label>
              <Input id="task-title" name="title" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-description">{t.details}</Label>
              <Textarea id="task-description" name="description" autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t.stage}</Label>
                <Select value={stage} items={stageItems} onValueChange={(v) => v && setStage(v as ProcessStage)}>
                  <SelectTrigger aria-label={t.stage} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {stages.map((s) => (
                      <SelectItem key={s} value={s}>
                        {text.process.stage[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="task-due">{t.due}</Label>
                <Input id="task-due" name="due-date" autoComplete="off" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>{t.assignee}</Label>
                <Select value={assignee} items={userItems} onValueChange={(v) => v && setAssignee(v)}>
                  <SelectTrigger aria-label={t.assignee} className="w-full">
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
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                {text.process.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? text.process.saving : t.confirm}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
