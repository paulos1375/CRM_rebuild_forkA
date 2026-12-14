import { ListLink } from "@/components/list-link";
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
import { CollectedView } from "@/components/process/collected-view";
import { FocusArea } from "@/components/process/focus-area";
import { StepsColumn } from "@/components/process/steps-column";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInAmsterdam, toAmsterdamDate } from "@/lib/domain/dates";
import { collectedLinesByTask, parseFocus } from "@/lib/domain/process-focus";
import { runDiagram } from "@/lib/domain/process-models";
import { ProcessDiagram } from "@/components/process/process-diagram";
import { buildHistory } from "@/lib/domain/process-views";
import { isOverdue, stagesOf, TYPE_LABEL, widgetOfTemplateTask } from "@/lib/domain/processes";
import { getCollectedSteps } from "@/lib/data/collected";
import { getProcessDetail, getWinMessageData } from "@/lib/data/process-lists";
import { getRfpState } from "@/lib/data/processes";
import { KeyDatesStrip } from "@/components/rfp/key-dates-strip";
import { getProjectOfOpportunity } from "@/lib/data/projects";
import { getUsers } from "@/lib/data/users";
import { isId } from "@/lib/domain/ids";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { loadWidgetData } from "@/lib/widget-data";

export default function ProcessPage({ params, searchParams }: PageProps<"/processes/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <ListLink list="processes" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {text.process.page.back}
      </ListLink>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.process.page.loading}</p>}>
        <ProcessContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProcessContent({ params, searchParams }: { params: PageProps<"/processes/[id]">["params"]; searchParams: PageProps<"/processes/[id]">["searchParams"] }) {
  const [{ id: rawId }, query] = await Promise.all([params, searchParams]);
  const id = Number(rawId);
  if (!isId(id)) notFound();
  const [detail, users, rfpState] = await Promise.all([getProcessDetail(id), getUsers(), getRfpState(id)]);
  if (!detail) notFound();
  const project = await getProjectOfOpportunity(detail.opportunity.id);

  const p = text.process;
  const today = todayInAmsterdam();
  const running = detail.status === "running";
  const messageData = running ? await getWinMessageData(detail.opportunity.id) : null;
  const userChoices = users.map((u) => ({ id: u.id, name: u.name }));

  const overdue = running && detail.tasks.some((t) => isOverdue(t, today));
  const openMandatory = detail.tasks.filter((t) => t.stage === detail.stage && t.mandatory && t.status === "open").length;

  const basePath = `/processes/${detail.id}`;
  const focus = parseFocus(query.task, detail.tasks, detail.stage, detail.status);
  const steps = await getCollectedSteps(detail, project);
  const selected = focus.kind === "task" ? detail.tasks.find((t) => t.id === focus.taskId)! : null;
  const process = { type: detail.type, stage: detail.stage, status: detail.status };
  const stages = stagesOf(detail.type);
  const lastStage = detail.stage === stages[stages.length - 1];
  let widget: Parameters<typeof FocusArea>[0]["widget"] = null;
  if (selected && running && selected.status === "open" && widgetOfTemplateTask(selected.templateKey)) {
    const loaded = await loadWidgetData(selected.id);
    widget = loaded.ok ? loaded.data : { error: p.errors[loaded.code] ?? text.errors.saveFailed };
  }
  const stageReady = running && openMandatory === 0;

  const history = buildHistory({
    type: detail.type,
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
        <p className="text-sm text-muted-foreground">{TYPE_LABEL[detail.type]}</p>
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
        {rfpState && <KeyDatesStrip keyDates={rfpState.keyDates} processId={detail.id} running={running} />}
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

      {running && <ProcessControls processId={detail.id} openMandatory={openMandatory} lastStage={lastStage} />}
      {stageReady && (
        <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
          <span className="font-medium">{p.focus.stageReadyTitle(p.stage[detail.stage])}.</span> {lastStage ? p.focus.stageReadyLast : p.focus.stageReadyBody}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-3">
          {running && (
            <AddTaskButton processId={detail.id} stages={stages.slice(stages.indexOf(detail.stage))} currentStage={detail.stage} ownerId={detail.ownerId} users={userChoices} today={today} />
          )}
          <StepsColumn basePath={basePath} tasks={detail.tasks} process={process} focus={focus} today={today} />
        </div>
        {selected ? (
          <FocusArea
            task={selected}
            process={process}
            today={today}
            users={userChoices}
            step={steps.find((s) => s.taskId === selected.id) ?? null}
            widget={widget}
            messageData={messageData}
            afterHref={basePath}
          />
        ) : (
          <CollectedView steps={steps} basePath={basePath} type={detail.type} />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{p.map.title}</CardTitle>
          <p className="text-sm text-muted-foreground">{p.map.intro}</p>
        </CardHeader>
        <CardContent>
          <ProcessDiagram
            stages={runDiagram(
              detail.type,
              { stage: detail.stage, status: detail.status },
              detail.tasks.map((t) => ({ id: t.id, stage: t.stage, templateKey: t.templateKey, title: t.title, mandatory: t.mandatory, status: t.status, dueDate: t.dueDate, independentReview: t.independentReview })),
              today,
            )}
            label={p.map.title}
            mode="map"
            basePath={basePath}
          />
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
          <HistorySection history={history} collected={collectedLinesByTask(steps)} />
        </CardContent>
      </Card>
    </div>
  );
}
