import {
  CalendarPlus,
  ClipboardList,
  Ellipsis,
  Phone,
  RotateCw,
  Send,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { isOpen } from "@/lib/domain/derived";
import type { NextActionType, Stage } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import type { OpportunityListRow } from "@/lib/opportunity-list";

// One distinct icon per next-action type (spec/05, Icons).
const TYPE_ICON: Record<NextActionType, LucideIcon> = {
  call_decision_maker: Phone,
  schedule_meeting: CalendarPlus,
  send_proposal: Send,
  follow_up: RotateCw,
  prepare_for_meeting: ClipboardList,
  other: Ellipsis,
};

export function NextActionCell({
  nextAction,
  stage,
  today,
  compact = false,
}: {
  nextAction: OpportunityListRow["next_action"];
  stage: Stage;
  today: string;
  /** Board cards show the type icon and the due date, without the type name. */
  compact?: boolean;
}) {
  if (!nextAction) {
    // A closed opportunity without a next action is normal and shows nothing.
    if (!isOpen(stage)) return null;
    return (
      <span className={`inline-flex items-center gap-1.5 ${statusStyles.noNextAction}`}>
        <TriangleAlert aria-hidden className="size-4" />
        <span className={compact ? "sr-only" : undefined}>{text.opportunities.noNextAction}</span>
      </span>
    );
  }

  const Icon = TYPE_ICON[nextAction.type];
  const overdue = nextAction.due_date < today;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className={compact ? "sr-only" : undefined}>{text.nextActionType[nextAction.type]}</span>
      <span className={overdue ? `font-medium ${statusStyles.overdue}` : "text-muted-foreground"}>
        {formatDate(nextAction.due_date)}
        {overdue && <span className="ml-1 text-xs">({text.opportunities.overdue})</span>}
      </span>
    </span>
  );
}
