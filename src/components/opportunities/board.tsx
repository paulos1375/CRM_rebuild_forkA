"use client";

import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { useState, useTransition } from "react";
import { changeStage } from "@/app/opportunities/[id]/actions";
import { MissingFieldsDialog } from "@/components/opportunity/stage-control";
import { describeResult } from "@/components/opportunity/action-helpers";
import { ConfirmDialog } from "@/components/opportunity/confirm-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { BoardColumn, Quarter } from "@/lib/board";
import { isOpen } from "@/lib/domain/derived";
import { STAGES, type GateField, type Stage } from "@/lib/domain/types";
import { formatEuro, formatEuroCompact } from "@/lib/format";
import type { OpportunityListRow } from "@/lib/opportunity-list";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";
import { NextActionCell } from "./next-action-cell";

interface Props {
  columns: BoardColumn[];
  quarter: Quarter;
  today: string;
  propositionOptions: { id: number; name: string }[];
}

/**
 * The board (spec/03). A card moves by dragging it to another column, or with the
 * stage menu on the card, which is the keyboard alternative. Both go through the
 * same stage change as the opportunity page, so the gate rules and the
 * missing-fields dialog apply.
 */
export function Board({ columns, quarter, today, propositionOptions }: Props) {
  const [pending, startTransition] = useTransition();
  const [movingId, setMovingId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [overStage, setOverStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ id: number; target: Stage; missing: GateField[] } | null>(null);
  const [confirm, setConfirm] = useState<{ id: number; target: Stage; message: string } | null>(null);

  const stageOf = new Map(columns.flatMap((c) => c.rows.map((r) => [r.id, r.stage] as const)));

  function move(id: number, target: Stage, confirmed = false) {
    if (pending || !stageOf.has(id)) return; // one move at a time, and only our own cards
    if (stageOf.get(id) === target) return; // dropping on the same column does nothing
    setError(null);
    setMovingId(id);
    startTransition(async () => {
      const result = await changeStage(id, target, {}, confirmed);
      setMovingId(null);
      if (result.status === "needs_input") setDialog({ id, target, missing: result.missing });
      else if (result.status === "needs_confirmation") setConfirm({ id, target, message: result.message });
      else if (result.status === "error") setError(describeResult(result).general ?? text.errors.saveFailed);
      else setConfirm(null);
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{text.board.dragHint}</p>
      <p role="alert" className={cn("text-sm text-destructive", !error && "sr-only")}>
        {error}
      </p>

      <div
        role="group"
        aria-label={text.board.label}
        aria-busy={pending}
        // Focusable, so the keyboard can scroll the board sideways.
        tabIndex={0}
        // relative: the hidden form inputs of the cards' selects are absolutely positioned. Without a
        // positioned scroll area they sit relative to the page and widen it, so the whole page
        // scrolled sideways, not only the board.
        className={cn(
          "relative flex items-stretch gap-3 overflow-x-auto rounded-lg pb-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          draggingId !== null && "select-none",
        )}
      >
        {columns.map((column) => (
          <section
            key={column.stage}
            data-slot="board-column"
            data-open={isOpen(column.stage)}
            aria-label={text.board.columnLabel(text.stage[column.stage])}
            onDragOver={(e) => {
              if (draggingId === null) return;
              e.preventDefault();
              setOverStage(column.stage);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverStage(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = Number(e.dataTransfer.getData("text/plain"));
              setOverStage(null);
              setDraggingId(null);
              if (Number.isInteger(id)) move(id, column.stage);
            }}
            className={cn(
              // Every column is at least as tall as the screen and as tall as the tallest column,
              // so an empty column is still a clear place to drop a card.
              "flex min-h-[calc(100dvh-15rem)] w-72 shrink-0 flex-col rounded-lg border bg-muted/30",
              overStage === column.stage && draggingId !== null && "ring-2 ring-ring",
            )}
          >
            <ColumnHeader column={column} quarter={quarter} />
            <ul className="flex-1 space-y-2 p-2">
              {column.rows.length === 0 && <li className="px-1 py-2 text-xs text-muted-foreground">{text.board.emptyColumn}</li>}
              {column.rows.map((row) => (
                <li key={row.id}>
                  <Card
                    row={row}
                    today={today}
                    dimmed={movingId === row.id || draggingId === row.id}
                    onDragStart={() => setDraggingId(row.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setOverStage(null);
                    }}
                    onMove={(target) => move(row.id, target)}
                    disabled={pending}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && !pending && setConfirm(null)}
          title={text.project.leavingWon.title}
          description={confirm.message}
          confirmLabel={text.project.leavingWon.confirm}
          pending={pending}
          error={error}
          onConfirm={() => move(confirm.id, confirm.target, true)}
        />
      )}
      {dialog && (
        <MissingFieldsDialog
          key={`${dialog.id}-${dialog.target}`}
          opportunityId={dialog.id}
          target={dialog.target}
          initialMissing={dialog.missing}
          propositionOptions={propositionOptions}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function ColumnHeader({ column, quarter }: { column: BoardColumn; quarter: Quarter }) {
  const closed = !isOpen(column.stage);
  const badge = column.stage === "won" ? statusStyles.won : column.stage === "lost" ? statusStyles.lost : "";
  return (
    // A fixed minimum height keeps the cards of every column level, whether or not the column has the quarter line.
    <header className="min-h-[6.5rem] space-y-0.5 border-b p-3">
      <h2 className="text-sm font-semibold">
        <span className={cn(closed && "rounded-md border px-1.5 py-0.5", badge)}>{text.stage[column.stage]}</span>
      </h2>
      <p className="text-xs tabular-nums text-muted-foreground">
        {text.board.summary(column.count, formatEuroCompact(column.total), column.withoutValue)}
      </p>
      {closed && <p className="text-xs text-muted-foreground">{text.board.closedIn(quarter.quarter, quarter.year)}</p>}
    </header>
  );
}

function Card({
  row,
  today,
  dimmed,
  disabled,
  onDragStart,
  onDragEnd,
  onMove,
}: {
  row: OpportunityListRow;
  today: string;
  dimmed: boolean;
  disabled: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (target: Stage) => void;
}) {
  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(row.id));
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "cursor-grab space-y-2 rounded-md border bg-card p-3 text-sm shadow-xs active:cursor-grabbing",
        dimmed && "opacity-50",
      )}
    >
      <div className="space-y-0.5">
        <Link href={`/opportunities/${row.id}`} draggable={false} className="block break-words font-medium hover:underline">
          {row.name}
        </Link>
        <CompanyName name={row.company_name} website={row.company_website} className="max-w-full text-xs text-muted-foreground" />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="tabular-nums">{row.deal_value !== null ? formatEuro(row.deal_value) : null}</span>
        <span
          className="inline-flex size-6 items-center justify-center rounded-full bg-secondary font-medium text-secondary-foreground"
          title={row.owner_name}
        >
          {row.owner_initials}
          <span className="sr-only"> ({row.owner_name})</span>
        </span>
      </div>

      <div className="text-xs">
        <NextActionCell nextAction={row.next_action} stage={row.stage} today={today} compact />
      </div>

      <Select value={row.stage} items={text.stage} disabled={disabled} onValueChange={(v) => v && onMove(v as Stage)}>
        <SelectTrigger size="sm" aria-label={text.board.moveTo(row.name)} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STAGES.map((s) => (
            <SelectItem key={s} value={s}>
              {text.stage[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </article>
  );
}
