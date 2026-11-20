import { Badge } from "@/components/ui/badge";
import type { Stage } from "@/lib/domain/types";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";

export function StageBadge({ stage }: { stage: Stage }) {
  const className = stage === "won" ? statusStyles.won : stage === "lost" ? statusStyles.lost : undefined;
  return (
    <Badge variant="outline" className={className}>
      {text.stage[stage]}
    </Badge>
  );
}
