import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StageBadge } from "@/components/opportunities/stage-badge";
import { ContactsPanel } from "@/components/opportunity/contacts-panel";
import { DetailsPanel } from "@/components/opportunity/details-panel";
import { NextActionPanel } from "@/components/opportunity/next-action-panel";
import { Timeline } from "@/components/opportunity/timeline";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import { text } from "@/lib/text";

export default function OpportunityPage({ params }: PageProps<"/opportunities/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link
        href="/opportunities"
        className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {text.opportunity.back}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.opportunity.loading}</p>}>
        <OpportunityContent params={params} />
      </Suspense>
    </main>
  );
}

async function OpportunityContent({ params }: { params: PageProps<"/opportunities/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();

  const detail = await getOpportunityDetail(id);
  if (!detail) notFound();
  const today = todayInAmsterdam();
  const t = text.opportunity;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{detail.fields.name}</h1>
        <StageBadge stage={detail.fields.stage} />
        {detail.archived && <Badge variant="outline">{t.archived}</Badge>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.details}</CardTitle>
        </CardHeader>
        <CardContent>
          <DetailsPanel detail={detail} today={today} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.sections.nextAction}</CardTitle>
          </CardHeader>
          <CardContent>
            <NextActionPanel detail={detail} today={today} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t.sections.contacts}</CardTitle>
          </CardHeader>
          <CardContent>
            <ContactsPanel detail={detail} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.sections.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline detail={detail} today={today} />
        </CardContent>
      </Card>
    </div>
  );
}
