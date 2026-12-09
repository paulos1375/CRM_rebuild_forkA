import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";

/** The Overdue and Escalated flags of a process. Colour is for status, and the text is always there. */
export function ProcessFlags({ overdue, escalated }: { overdue: boolean; escalated: boolean }) {
  if (!overdue && !escalated) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {escalated && (
        <Badge variant="destructive">
          <TriangleAlert aria-hidden className="size-3" />
          {text.process.escalated}
        </Badge>
      )}
      {overdue && <span className={`text-xs font-medium ${statusStyles.overdue}`}>{text.process.overdue}</span>}
    </span>
  );
}
