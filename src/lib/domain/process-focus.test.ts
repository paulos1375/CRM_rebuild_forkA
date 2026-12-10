import { describe, expect, it } from "vitest";
import { collectedLinesByTask, collectedSteps, nextOpenTask, parseFocus, stepStatus, type CollectedInput } from "./process-focus";

const tasks = [
  { id: 1, stage: "kickoff", status: "done" },
  { id: 2, stage: "kickoff", status: "open" },
  { id: 3, stage: "scheduling", status: "open" },
] as const;
const list = [...tasks];

describe("nextOpenTask", () => {
  it("takes the first open task of the current stage", () => {
    expect(nextOpenTask(list, "kickoff")?.id).toBe(2);
  });
  it("falls back to the first open task of a later stage", () => {
    expect(nextOpenTask([{ id: 1, stage: "kickoff", status: "done" }, { id: 3, stage: "scheduling", status: "open" }], "kickoff")?.id).toBe(3);
  });
  it("is null when nothing is open", () => {
    expect(nextOpenTask([{ id: 1, stage: "kickoff", status: "skipped" }], "kickoff")).toBeNull();
  });
});

describe("parseFocus", () => {
  it("selects a task of this process", () => {
    expect(parseFocus("3", list, "kickoff", "running")).toEqual({ kind: "task", taskId: 3 });
  });
  it("selects a done task too", () => {
    expect(parseFocus("1", list, "kickoff", "running")).toEqual({ kind: "task", taskId: 1 });
  });
  it("selects Collected so far", () => {
    expect(parseFocus("collected", list, "kickoff", "running")).toEqual({ kind: "collected" });
  });
  it("opens on the next open task without a parameter", () => {
    expect(parseFocus(undefined, list, "kickoff", "running")).toEqual({ kind: "task", taskId: 2 });
  });
  it.each(["99", "abc", "0", "-1", "1.5", "2abc", "", "99999999999999999999"])("ignores %s and opens on the next open task", (value) => {
    expect(parseFocus(value, list, "kickoff", "running")).toEqual({ kind: "task", taskId: 2 });
  });
  it("uses the first value of a repeated parameter", () => {
    expect(parseFocus(["3", "2"], list, "kickoff", "running")).toEqual({ kind: "task", taskId: 3 });
  });
  it("opens on Collected so far when nothing is open", () => {
    expect(parseFocus(undefined, [{ id: 1, stage: "kickoff", status: "done" }], "start", "running")).toEqual({ kind: "collected" });
  });
  it("opens on Collected so far when the process has ended", () => {
    expect(parseFocus(undefined, list, "kickoff", "cancelled")).toEqual({ kind: "collected" });
    expect(parseFocus(undefined, list, "start", "completed")).toEqual({ kind: "collected" });
  });
});

describe("stepStatus", () => {
  const running = { type: "project_start", stage: "kickoff", status: "running" } as const;
  it("shows done and skipped as they are", () => {
    expect(stepStatus({ id: 1, stage: "kickoff", status: "done", dueDate: "2020-01-01" }, running, "2026-12-10")).toBe("done");
    expect(stepStatus({ id: 1, stage: "kickoff", status: "skipped", dueDate: "2020-01-01" }, running, "2026-12-10")).toBe("skipped");
  });
  it("shows an open task past its due date as overdue", () => {
    expect(stepStatus({ id: 1, stage: "kickoff", status: "open", dueDate: "2026-12-09" }, running, "2026-12-10")).toBe("overdue");
  });
  it("does not call a task due today overdue", () => {
    expect(stepStatus({ id: 1, stage: "kickoff", status: "open", dueDate: "2026-12-10" }, running, "2026-12-10")).toBe("current");
  });
  it("shows an open task of a later stage as still to come", () => {
    expect(stepStatus({ id: 1, stage: "scheduling", status: "open", dueDate: "2026-12-20" }, running, "2026-12-10")).toBe("upcoming");
  });
  it("shows an open task of an ended process as not done", () => {
    expect(stepStatus({ id: 1, stage: "kickoff", status: "open", dueDate: "2020-01-01" }, { type: "project_start", stage: "kickoff", status: "cancelled" }, "2026-12-10")).toBe("not_done");
  });
});

const base: CollectedInput = {
  tasks: [
    { id: 1, stage: "kickoff", title: "Announce the win internally", status: "done", templateKey: "announce_win", answers: null, closingNote: "Sent it." },
    { id: 2, stage: "kickoff", title: "Register the customer for invoicing", status: "open", templateKey: "register_invoicing", answers: null, closingNote: null },
    { id: 3, stage: "scheduling", title: "Confirm the agreed delivery dates", status: "open", templateKey: "confirm_dates", answers: null, closingNote: null },
    { id: 4, stage: "scheduling", title: "Define the roles needed", status: "open", templateKey: "define_roles", answers: null, closingNote: null },
    { id: 5, stage: "scheduling", title: "Pick employees for the roles", status: "open", templateKey: "pick_employees", answers: null, closingNote: null },
    { id: 6, stage: "start", title: "Prepare the contract and project set-up", status: "done", templateKey: "prepare_contract", answers: { contract_signed_date: "2027-01-05", note: "Signed." }, closingNote: null },
    { id: 7, stage: "start", title: "A task someone added", status: "open", templateKey: null, answers: null, closingNote: null },
  ],
  company: { invoiceEmail: null, customerReference: null, paymentTermDays: null },
  project: { startDate: "2027-08-01", endDate: "2028-01-31", leadName: "Maaike Bos" },
  roleNeeds: [
    { description: "Architecture 3+", fte: 0.6, employeeName: "Sam Jansen" },
    { description: "Testing", fte: 1, employeeName: null },
  ],
  currentTaskId: 2,
};

describe("collectedSteps", () => {
  const steps = collectedSteps(base);
  const of = (id: number) => steps.find((s) => s.taskId === id)!;

  it("lists only tasks that collect something, in order", () => {
    expect(steps.map((s) => s.taskId)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("marks the current step", () => {
    expect(steps.filter((s) => s.current).map((s) => s.taskId)).toEqual([2]);
  });
  it("shows the missing fields of an open form as null, with the company values that are there", () => {
    expect(of(2).lines).toEqual([
      { label: "Invoice email", value: null },
      { label: "Customer or reference number", value: null },
      { label: "Payment term (days)", value: null },
    ]);
    const filled = collectedSteps({ ...base, company: { invoiceEmail: "ap@target.com", customerReference: null, paymentTermDays: 30 } }).find((s) => s.taskId === 2)!;
    expect(filled.lines.map((l) => l.value)).toEqual(["ap@target.com", null, "30"]);
  });
  it("reads the answers saved on the task, with dates written like 5 Jan 2027", () => {
    expect(of(6).lines).toEqual([
      { label: "Contract signed date", value: "5 Jan 2027" },
      { label: "Contract or order reference", value: null },
      { label: "Note", value: "Signed." },
    ]);
  });
  it("reads the delivery dates from the project", () => {
    expect(of(3).lines).toEqual([{ label: "Delivery dates", value: "1 Aug 2027 to 31 Jan 2028" }]);
    expect(collectedSteps({ ...base, project: null }).find((s) => s.taskId === 3)!.lines[0].value).toBeNull();
  });
  it("lists the role needs and who fills them", () => {
    expect(of(4).lines.map((l) => l.value)).toEqual(["Architecture 3+ (0.6 FTE)", "Testing (1.0 FTE)"]);
    expect(of(5).lines).toEqual([
      { label: "Architecture 3+", value: "Sam Jansen" },
      { label: "Testing", value: null },
    ]);
  });
  it("shows one missing line when there are no role needs", () => {
    const none = collectedSteps({ ...base, roleNeeds: [] });
    expect(none.find((s) => s.taskId === 4)!.lines).toEqual([{ label: "Roles needed", value: null }]);
    expect(none.find((s) => s.taskId === 5)!.lines).toEqual([{ label: "Employees", value: null }]);
  });
  it("shows the lead of the project for the handover", () => {
    const withHandover = collectedSteps({
      ...base,
      tasks: [{ id: 8, stage: "start", title: "Hand over", status: "open", templateKey: "handover", answers: null, closingNote: null }],
    });
    expect(withHandover[0].lines).toEqual([
      { label: "Delivery lead", value: "Maaike Bos" },
      { label: "Handover note", value: null },
    ]);
  });
  it("shows the text of the sent email from the note", () => {
    expect(of(1).lines).toEqual([{ label: "Email that was sent", value: "Sent it." }]);
  });
});

describe("collectedLinesByTask", () => {
  const lines = collectedLinesByTask(collectedSteps(base));
  it("lists the filled lines of done tasks only", () => {
    expect([...lines.keys()]).toEqual([6]);
    expect(lines.get(6)).toEqual(["Contract signed date: 5 Jan 2027", "Note: Signed."]);
  });
  it("leaves out the sent email, which the History shows as the note", () => {
    expect(lines.has(1)).toBe(false);
  });
  it("leaves out skipped tasks", () => {
    const skipped = collectedSteps({ ...base, tasks: base.tasks.map((t) => (t.id === 6 ? { ...t, status: "skipped" as const } : t)) });
    expect(collectedLinesByTask(skipped).has(6)).toBe(false);
  });
});
