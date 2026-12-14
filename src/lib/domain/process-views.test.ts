import { describe, expect, it } from "vitest";
import {
  buildHistory,
  matchesOwnerTypeAndStage,
  groupMyTasks,
  parseProcessQuery,
  processSummary,
  queryProcesses,
  quarterStart,
  recentlyDone,
  serializeProcessQuery,
  summariseProcess,
  type HistoryEntry,
  type MyTaskRow,
  type OverviewRow,
} from "./process-views";

const TODAY = "2026-12-09"; // a Wednesday

const row = (over: Partial<OverviewRow> = {}): OverviewRow => ({
  id: 1,
  type: "project_start",
  opportunityId: 10,
  opportunityName: "Alpha",
  companyId: 5,
  companyName: "Acme",
  companyWebsite: null,
  ownerId: 1,
  ownerName: "Anna",
  ownerInitials: "AN",
  status: "running",
  stage: "kickoff",
  escalated: false,
  startedAt: "2026-12-01T09:00:00Z",
  endedAt: null,
  tasks: [
    { id: 1, stage: "kickoff", title: "A", mandatory: true, status: "open", dueDate: "2026-12-10" },
    { id: 2, stage: "kickoff", title: "B", mandatory: true, status: "open", dueDate: "2026-12-11" },
    { id: 3, stage: "kickoff", title: "C", mandatory: true, status: "done", dueDate: "2026-12-08" },
    { id: 4, stage: "scheduling", title: "D", mandatory: true, status: "open", dueDate: "2026-12-20" },
    { id: 5, stage: "kickoff", title: "Extra", mandatory: false, status: "open", dueDate: "2026-12-05" },
  ],
  ...over,
});

describe("summariseProcess (spec/08, Processes overview)", () => {
  it("counts mandatory tasks handled (done or skipped) out of all mandatory tasks", () => {
    const s = summariseProcess(row({ tasks: [
      { id: 1, stage: "kickoff", title: "A", mandatory: true, status: "done", dueDate: TODAY },
      { id: 2, stage: "kickoff", title: "B", mandatory: true, status: "skipped", dueDate: TODAY },
      { id: 3, stage: "kickoff", title: "C", mandatory: true, status: "open", dueDate: TODAY },
      { id: 4, stage: "kickoff", title: "D", mandatory: false, status: "open", dueDate: TODAY },
    ] }), TODAY);
    expect(s.progress).toEqual({ done: 2, total: 3 });
  });
  it("lists the open tasks of the current stage: a count and the first two titles by due date", () => {
    const s = summariseProcess(row(), TODAY);
    expect(s.openInStage).toEqual({ count: 3, titles: ["Extra", "A"] });
  });
  it("gives the earliest due date of any open task, and whether anything is overdue", () => {
    const s = summariseProcess(row(), TODAY);
    expect(s.nextDue).toBe("2026-12-05");
    expect(s.overdue).toBe(true);
    const fine = summariseProcess(row({ tasks: [{ id: 1, stage: "kickoff", title: "A", mandatory: true, status: "open", dueDate: TODAY }] }), TODAY);
    expect(fine.overdue).toBe(false);
    expect(fine.nextDue).toBe(TODAY);
  });
  it("has no next due date when nothing is open, and no overdue flag once ended", () => {
    const ended = summariseProcess(row({ status: "completed", tasks: [{ id: 1, stage: "start", title: "A", mandatory: true, status: "done", dueDate: "2026-11-01" }] }), TODAY);
    expect(ended.nextDue).toBeNull();
    expect(ended.overdue).toBe(false);
    const cancelled = summariseProcess(row({ status: "cancelled" }), TODAY);
    expect(cancelled.overdue).toBe(false);
  });
});

describe("parseProcessQuery and serializeProcessQuery", () => {
  const users = [1, 2, 3];
  it("opens on Running with the current user's processes", () => {
    expect(parseProcessQuery({}, 2, users)).toMatchObject({ tab: "running", owner: 2, stage: null, overdue: false, escalated: false, page: 1 });
  });
  it("reads every filter and ignores unknown values", () => {
    const q = parseProcessQuery({ tab: "completed", owner: "all", stage: "start", overdue: "1", escalated: "1", sort: "started", dir: "desc", page: "3" }, 2, users);
    expect(q).toMatchObject({ tab: "completed", owner: null, stage: "start", overdue: true, escalated: true, sort: "started", dir: "desc", page: 3 });
    expect(parseProcessQuery({ tab: "x", owner: "99", stage: "nope", sort: "nope", page: "-1" }, 2, users)).toMatchObject({ tab: "running", owner: 2, stage: null, sort: null, page: 1 });
  });
  it("round-trips, leaving the default state out of the URL", () => {
    expect(serializeProcessQuery(parseProcessQuery({}, 2, users), 2).toString()).toBe("");
    const q = parseProcessQuery({ tab: "cancelled", owner: "all", stage: "scheduling", overdue: "1", sort: "ended", dir: "desc", page: "2" }, 2, users);
    expect(parseProcessQuery(Object.fromEntries(serializeProcessQuery(q, 2)), 2, users)).toEqual(q);
  });
});

describe("queryProcesses", () => {
  const q = (over = {}) => ({ ...parseProcessQuery({ owner: "all" }, 1, [1, 2]), ...over });
  const running = (id: number, over: Partial<OverviewRow> = {}) => row({ id, opportunityName: `Opp ${id}`, ...over });
  const open = (due: string) => [{ id: id0++, stage: "kickoff" as const, title: "T", mandatory: true, status: "open" as const, dueDate: due }];
  let id0 = 100;

  it("shows the tab's status only, and filters by owner, stage, overdue and escalated", () => {
    const rows = [
      running(1),
      running(2, { status: "completed", endedAt: "2026-12-05T10:00:00Z" }),
      running(3, { ownerId: 2 }),
      running(4, { stage: "start", tasks: open("2027-01-01") }),
      running(5, { escalated: true, tasks: open("2027-01-01") }),
    ];
    expect(queryProcesses(rows, q(), TODAY).rows.map((r) => r.id).sort()).toEqual([1, 3, 4, 5]);
    expect(queryProcesses(rows, q({ tab: "completed" }), TODAY).rows.map((r) => r.id)).toEqual([2]);
    expect(queryProcesses(rows, q({ owner: 2 }), TODAY).rows.map((r) => r.id)).toEqual([3]);
    expect(queryProcesses(rows, q({ stage: "start" }), TODAY).rows.map((r) => r.id)).toEqual([4]);
    expect(queryProcesses(rows, q({ overdue: true }), TODAY).rows.map((r) => r.id).sort()).toEqual([1, 3]);
    expect(queryProcesses(rows, q({ escalated: true }), TODAY).rows.map((r) => r.id)).toEqual([5]);
  });

  it("orders Running by escalated, then overdue, then next due date", () => {
    const rows = [
      running(1, { tasks: open("2027-01-05") }),
      running(2, { tasks: open("2027-01-02") }),
      running(3, { tasks: open("2026-12-01") }), // overdue
      running(4, { escalated: true, tasks: open("2027-02-01") }),
    ];
    expect(queryProcesses(rows, q(), TODAY).rows.map((r) => r.id)).toEqual([4, 3, 2, 1]);
  });

  it("orders Completed and Cancelled by the most recently ended", () => {
    const rows = [
      running(1, { status: "completed", endedAt: "2026-12-01T10:00:00Z" }),
      running(2, { status: "completed", endedAt: "2026-12-08T10:00:00Z" }),
    ];
    expect(queryProcesses(rows, q({ tab: "completed" }), TODAY).rows.map((r) => r.id)).toEqual([2, 1]);
  });

  it("sorts by a column and pages by 25", () => {
    const many = Array.from({ length: 30 }, (_, i) => running(i + 1, { opportunityName: `Opp ${String(i + 1).padStart(2, "0")}` }));
    const page1 = queryProcesses(many, q({ sort: "opportunity", dir: "desc" }), TODAY);
    expect(page1.total).toBe(30);
    expect(page1.rows).toHaveLength(25);
    expect(page1.rows[0].opportunityName).toBe("Opp 30");
    expect(queryProcesses(many, q({ sort: "opportunity", dir: "desc", page: 2 }), TODAY).rows).toHaveLength(5);
  });
});

describe("quarterStart and processSummary", () => {
  it("finds the first day of the quarter", () => {
    expect(quarterStart("2026-12-09")).toBe("2026-10-01");
    expect(quarterStart("2027-01-01")).toBe("2027-01-01");
    expect(quarterStart("2027-05-31")).toBe("2027-04-01");
  });
  it("counts running, overdue and escalated processes, and those completed this quarter", () => {
    const rows = [
      row({ id: 1 }), // overdue (due 2026-12-05)
      row({ id: 2, escalated: true, tasks: [] }),
      row({ id: 3, tasks: [] }),
      row({ id: 4, status: "completed", endedAt: "2026-11-02T10:00:00Z" }),
      row({ id: 5, status: "completed", endedAt: "2026-09-30T10:00:00Z" }),
      row({ id: 6, status: "cancelled", endedAt: "2026-11-02T10:00:00Z" }),
    ];
    expect(processSummary(rows, TODAY)).toEqual({ running: 3, runningByType: { project_start: 3, proposal_review: 0, lost_deal_followup: 0, rfp_response: 0 }, overdue: 1, escalated: 1, completedThisQuarter: 1 });
  });
});

describe("groupMyTasks (spec/08, My tasks)", () => {
  const t = (id: number, dueDate: string): MyTaskRow => ({
    id, title: `T${id}`, stage: "kickoff", templateKey: null, mandatory: true, dueDate, status: "open", closedAt: null,
    processId: 1, processType: "project_start", opportunityId: 10, opportunityName: "Alpha", companyId: 5, companyName: "Acme", companyWebsite: null,
  });
  it("groups into Overdue, Due today, This week (until Sunday) and Later, each by due date", () => {
    const g = groupMyTasks([t(1, "2026-12-20"), t(2, "2026-12-13"), t(3, "2026-12-09"), t(4, "2026-12-01"), t(5, "2026-12-14"), t(6, "2026-12-10"), t(7, "2026-12-02")], TODAY);
    expect(g.overdue.map((x) => x.id)).toEqual([4, 7]);
    expect(g.dueToday.map((x) => x.id)).toEqual([3]);
    expect(g.thisWeek.map((x) => x.id)).toEqual([6, 2]); // Thursday and Sunday 13 Dec
    expect(g.later.map((x) => x.id)).toEqual([5, 1]); // Monday 14 Dec starts the next week
  });
  it("puts nothing in This week on a Sunday", () => {
    const g = groupMyTasks([t(1, "2026-12-14")], "2026-12-13");
    expect(g.thisWeek).toEqual([]);
    expect(g.later.map((x) => x.id)).toEqual([1]);
  });
});

describe("recentlyDone", () => {
  const done = (id: number, closedAt: string, status: "done" | "skipped" = "done"): MyTaskRow => ({
    id, title: `T${id}`, stage: "kickoff", templateKey: null, mandatory: true, dueDate: TODAY, status, closedAt,
    processId: 1, processType: "project_start", opportunityId: 10, opportunityName: "Alpha", companyId: 5, companyName: "Acme", companyWebsite: null,
  });
  it("keeps tasks done in the last 14 days, newest first, and leaves out skipped ones", () => {
    const rows = [done(1, "2026-11-24T10:00:00Z"), done(2, "2026-11-25T10:00:00Z"), done(3, "2026-12-08T10:00:00Z"), done(4, "2026-12-08T11:00:00Z", "skipped")];
    expect(recentlyDone(rows, TODAY).map((r) => r.id)).toEqual([3, 2]);
  });
});

describe("buildHistory (spec/08, History)", () => {
  const entry = (entry_type: HistoryEntry["entry_type"], detail: string, created_at: string, actor = "Anna"): HistoryEntry => ({ entry_type, detail, created_at, actor_name: actor });
  const task = (over = {}) => ({ id: 1, stage: "kickoff" as const, title: "Announce", mandatory: true, status: "done" as const, dueDate: "2026-12-02", closedAt: "2026-12-04T10:00:00Z", closedByName: "Ben", closingNote: "Sent", ...over });

  it("gives per stage the start, the end and the days it took, and the current stage its running time", () => {
    const h = buildHistory({
      type: "project_start",
      status: "running", stage: "scheduling", startedAt: "2026-12-01T09:00:00Z", endedAt: null,
      tasks: [], entries: [entry("process_stage_completed", "Stage completed: Kickoff", "2026-12-06T09:00:00Z")], today: TODAY,
    });
    expect(h.stages[0]).toEqual({ stage: "kickoff", startedAt: "2026-12-01T09:00:00Z", completedAt: "2026-12-06T09:00:00Z", days: 5, current: false });
    expect(h.stages[1]).toEqual({ stage: "scheduling", startedAt: "2026-12-06T09:00:00Z", completedAt: null, days: 3, current: true });
    expect(h.stages[2]).toEqual({ stage: "start", startedAt: null, completedAt: null, days: null, current: false });
  });

  it("stops the clock of the stage a cancelled process ended in", () => {
    const h = buildHistory({ type: "project_start", status: "cancelled", stage: "kickoff", startedAt: "2026-12-01T09:00:00Z", endedAt: "2026-12-03T09:00:00Z", tasks: [], entries: [], today: TODAY });
    expect(h.stages[0]).toMatchObject({ completedAt: null, days: 2, current: false, endedHere: true });
  });

  it("compares the planned due date with the day a task was closed", () => {
    const h = buildHistory({ type: "project_start", status: "running", stage: "kickoff", startedAt: "2026-12-01T09:00:00Z", endedAt: null, today: TODAY, entries: [], tasks: [
      task(),
      task({ id: 2, dueDate: "2026-12-04" }),
      task({ id: 3, dueDate: "2026-12-06" }),
      task({ id: 4, status: "skipped", closingNote: "Not needed" }),
      task({ id: 5, status: "open", closedAt: null, closedByName: null, closingNote: null }),
    ] });
    expect(h.tasks.map((x) => x.timing)).toEqual([{ kind: "late", days: 2 }, { kind: "on_time", days: 0 }, { kind: "on_time", days: 2 }, { kind: "late", days: 2 }, null]);
    expect(h.tasks[0]).toMatchObject({ doneBy: "Ben", note: "Sent" });
    expect(h.tasks[3]).toMatchObject({ skipped: true, note: "Not needed" });
  });

  it("lists the events between, in time order", () => {
    const h = buildHistory({ type: "project_start", status: "running", stage: "kickoff", startedAt: "2026-12-01T09:00:00Z", endedAt: null, today: TODAY, tasks: [], entries: [
      entry("process_started", "Project start started", "2026-12-01T09:00:00Z"),
      entry("task_done", "Task done", "2026-12-02T09:00:00Z"),
      entry("process_escalated", "Escalated", "2026-12-05T09:00:00Z"),
      entry("task_reassigned", "Reassigned", "2026-12-03T09:00:00Z"),
      entry("process_stage_completed", "Stage completed: Kickoff", "2026-12-06T09:00:00Z"),
    ] });
    expect(h.events.map((e) => e.detail)).toEqual(["Reassigned", "Escalated"]);
  });
});

describe("the type in the overview (spec/10)", () => {
  const params = (p: Record<string, string>) => parseProcessQuery(p, 1, [1, 2]);
  it("reads the type from the address and keeps a stage only when it belongs to the type", () => {
    expect(params({ type: "proposal_review", stage: "review" })).toMatchObject({ type: "proposal_review", stage: "review" });
    expect(params({ type: "proposal_review", stage: "kickoff" })).toMatchObject({ type: "proposal_review", stage: null });
    expect(params({ stage: "kickoff" })).toMatchObject({ type: null, stage: "kickoff" });
    expect(params({ type: "nonsense" }).type).toBeNull();
  });
  it("writes the type back and the default state has none", () => {
    const q = params({ type: "lost_deal_followup", stage: "debrief" });
    expect(serializeProcessQuery(q, 1).toString()).toBe("type=lost_deal_followup&stage=debrief");
    expect(serializeProcessQuery(params({}), 1).toString()).toBe("");
  });
  const rows = [
    row({ id: 1, type: "project_start" }),
    row({ id: 2, type: "proposal_review", stage: "prepare", tasks: [] }),
    row({ id: 3, type: "lost_deal_followup", stage: "debrief", tasks: [] }),
    row({ id: 4, type: "proposal_review", stage: "review", tasks: [] }),
  ];
  it("filters by type, and by type and stage", () => {
    const ids = (q: Record<string, string>) => queryProcesses(rows, params({ owner: "all", ...q }), TODAY).rows.map((r) => r.id).sort();
    expect(ids({ type: "proposal_review" })).toEqual([2, 4]);
    expect(ids({ type: "proposal_review", stage: "review" })).toEqual([4]);
    expect(ids({})).toEqual([1, 2, 3, 4]);
    expect(matchesOwnerTypeAndStage(rows[0], { owner: null, type: "lost_deal_followup", stage: null })).toBe(false);
  });
  it("sorts by type in the order of the types", () => {
    const q = params({ owner: "all", sort: "type" });
    expect(queryProcesses(rows, q, TODAY).rows.map((r) => r.type)).toEqual(["project_start", "proposal_review", "proposal_review", "lost_deal_followup"]);
  });
  it("counts the running processes per type for the summary", () => {
    expect(processSummary(rows, TODAY).runningByType).toEqual({ project_start: 1, proposal_review: 2, lost_deal_followup: 1, rfp_response: 0 });
    expect(processSummary([...rows, row({ id: 5, type: "proposal_review", status: "cancelled", endedAt: "2026-12-02T09:00:00Z" })], TODAY).runningByType.proposal_review).toBe(2);
  });
});
