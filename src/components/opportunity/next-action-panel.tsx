import { isOpen } from "@/lib/domain/derived";
import type { OpportunityDetail } from "@/lib/data/opportunity-detail";
import { NextActionCell } from "@/components/opportunities/next-action-cell";
import { text } from "@/lib/text";
import { NextActionEditor } from "./next-action-editor";

export function NextActionPanel({ detail, today }: { detail: OpportunityDetail; today: string }) {
  const { nextAction, fields } = detail;
  return (
    <div className="space-y-3 text-sm">
      {nextAction ? (
        <>
          <NextActionCell nextAction={nextAction} stage={fields.stage} today={today} />
          {nextAction.note && <p className="text-muted-foreground">{nextAction.note}</p>}
        </>
      ) : isOpen(fields.stage) ? (
        <NextActionCell nextAction={null} stage={fields.stage} today={today} />
      ) : (
        <p className="text-muted-foreground">{text.opportunity.noNextActionClosed}</p>
      )}
      <NextActionEditor opportunityId={detail.id} nextAction={nextAction} />
    </div>
  );
}
