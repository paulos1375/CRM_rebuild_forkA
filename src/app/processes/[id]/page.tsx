import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CompanyName } from "@/components/company/company-logo";
import { ProcessFlags } from "@/components/process/flags";
import { AddTaskButton } from "@/components/process/add-task-dialog";
import { HistorySection } from "@/components/process/history";
import { OwnerSelect, ProcessControls } from "@/components/process/process-controls";
import { ProcessTimeline } from "@/components/process/process-timeline";
import { Stepper } from "@/components/process/stepper";
import { TaskList } from "@/components/process/task-list";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInAmsterdam, toAmsterdamDate } from "@/lib/domain/dates";
import { buildHistory } from "@/lib/domain/process-views";
import { isOverdue, PROCESS_STAGES, type ProcessStage } from "@/lib/domain/processes";
import { getProcessDetail, getWinMessageData } from "@/lib/data/process-lists";
import { getProjectOfOpportunity } from "@/lib/data/projects";
import { getUsers } from "@/lib/data/users";
import { isId } from "@/lib/domain/ids";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export default function ProcessPage({ params }: PageProps<"/processes/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link href="/processes" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.process.page.back}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.process.page.loading}</p>}>
        <ProcessContent params={params} />
      </Suspense>
    </main>
  );
}

async function ProcessContent({ params }: { params: PageProps<"/processes/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!isId(id)) notFound();
  const [detail, users] = await Promise.all([getProcessDetail(id), getUsers()]);
  if (!detail) notFound();
  const project = await getProjectOfOpportunity(detail.opportunity.id);

  const p = text.process;
  const today = todayInAmsterdam();
  const running = detail.status === "running";
  const messageData = running ? await getWinMessageData(detail.opportunity.id) : null;
  const userChoices = users.map((u) => ({ id: u.id, name: u.name }));

  const progress = Object.fromEntries(
    PROCESS_STAGES.map((s) => {
      const mandatory = detail.tasks.filter((t) => t.stage === s && t.mandatory);
      return [s, { done: mandatory.filter((t) => t.status !== "open").length, total: mandatory.length }];
    }),
  ) as Record<ProcessStage, { done: number; total: number }>;
  const overdue = running && detail.tasks.some((t) => isOverdue(t, today));
  const openMandatory = detail.tasks.filter((t) => t.stage === detail.stage && t.mandatory && t.status === "open").length;
  const laterStages = PROCESS_STAGES.slice(PROCESS_STAGES.indexOf(detail.stage));

  const history = buildHistory({
    status: detail.status,
    stage: detail.stage,
    startedAt: detail.startedAt,
    endedAt: detail.endedAt,
    today,
    entries: detail.entries,
    tasks: detail.tasks.map((t) => ({
      id: t.id,
      stage: t.stage,
      title: t.title,
      mandatory: t.mandatory,
      status: t.status,
      dueDate: t.dueDate,
      closedAt: t.closedAt,
      closedByName: t.closedByName,
      closingNote: t.closingNote,
    })),
  });

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{p.typeName}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{detail.opportunity.name}</h1>
          <Badge variant="outline">{p.status[detail.status]}</Badge>
          {detail.newCustomer && <Badge variant="secondary">{p.newCustomer}</Badge>}
          <ProcessFlags overdue={overdue} escalated={running && detail.escalated} />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link href={`/companies/${detail.company.id}`} className="inline-flex rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            <CompanyName name={detail.company.name} website={detail.company.website} />
          </Link>
          {project && (
            <Link href={`/projects/${project.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              {p.page.project}
            </Link>
          )}
          <Link href={`/opportunities/${detail.opportunity.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {p.page.opportunity}
          </Link>
          <span className="inline-flex items-center gap-2">
            {p.page.owner}:{" "}
            {running ? <OwnerSelect processId={detail.id} ownerId={detail.ownerId} users={userChoices} /> : <span className="text-foreground">{detail.ownerName}</span>}
          </span>
          <span>
            {p.page.started} {formatDate(toAmsterdamDate(detail.startedAt))}
          </span>
          {detail.endedAt && (
            <span>
              {p.page.ended} {formatDate(toAmsterdamDate(detail.endedAt))}
            </span>
          )}
        </div>
      </div>

      {detail.status === "cancelled" && detail.cancelReason && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          {p.page.cancelledBanner(detail.cancelReason)}
        </p>
      )}
      {detail.status === "completed" && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          {p.page.completedBanner}
        </p>
      )}

      <Stepper stage={detail.stage} status={detail.status} progress={progress} />
      {running && <ProcessControls processId={detail.id} openMandatory={openMandatory} lastStage={detail.stage === "start"} />}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{p.page.tasks}</CardTitle>
          {running && <AddTaskButton processId={detail.id} stages={laterStages} currentStage={detail.stage} ownerId={detail.ownerId} users={userChoices} today={today} />}
        </CardHeader>
        <CardContent>
          <TaskList tasks={detail.tasks} running={running} users={userChoices} today={today} messageData={messageData} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{p.page.timeline}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProcessTimeline entries={detail.entries} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{p.page.history}</CardTitle>
        </CardHeader>
        <CardContent>
          <HistorySection history={history} />
        </CardContent>
      </Card>
    </div>
  );
}
