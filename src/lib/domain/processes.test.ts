import { describe, expect, it } from "vitest";
import {
  addDays,
  daysOverdue,
  isNewCustomer,
  isOverdue,
  planAddTask,
  planCancel,
  formOfTemplateTask,
  planCompleteDatesTask,
  planCompleteGuidedTask,
  planCompleteStage,
  planCompleteTask,
  planDueDateChange,
  planEscalation,
  planOwnerChange,
  planReassign,
  planSkipTask,
  planStart,
  processesForStageChange,
  PROJECT_START_TEMPLATE,
  PROPOSAL_REVIEW_TEMPLATE,
  LOST_FOLLOWUP_TEMPLATE,
  STAGES_OF_TYPE,
  TEMPLATES,
  leftStageReason,
  stagesOf,
  type ProcessState,
  type ProcessTask,
  widgetOfTemplateTask,
} from "./processes";

const running: ProcessState = { type: "project_start", status: "running", stage: "kickoff", ownerId: 1 };
const task = (over: Partial<ProcessTask> = {}): ProcessTask => ({
  id: 1,
  stage: "kickoff",
  title: "Announce the win internally",
  mandatory: true,
  status: "open",
  dueDate: "2026-12-10",
  assigneeId: 1,
  escalatedAt: null,
  independentReview: false,
  ...over,
});

describe("addDays", () => {
  it("counts calendar days, over month and year ends", () => {
    expect(addDays("2026-12-08", 1)).toBe("2026-12-09");
    expect(addDays("2026-12-30", 5)).toBe("2027-01-04");
    expect(addDays("2027-02-27", 2)).toBe("2027-03-01");
    expect(addDays("2026-12-08", 0)).toBe("2026-12-08");
  });
});

describe("isNewCustomer (spec/08 rule 2)", () => {
  it("is new when the company has no other process", () => {
    expect(isNewCustomer([])).toBe(true);
  });
  it("is not new when another process is running or completed", () => {
    expect(isNewCustomer(["running"])).toBe(false);
    expect(isNewCustomer(["completed"])).toBe(false);
    expect(isNewCustomer(["cancelled", "completed"])).toBe(false);
  });
  it("ignores cancelled processes, so winning again after a reopen is new again", () => {
    expect(isNewCustomer(["cancelled"])).toBe(true);
    expect(isNewCustomer(["cancelled", "cancelled"])).toBe(true);
  });
});

describe("the template", () => {
  it("has the nine agreed tasks, all mandatory, one of them for new customers only", () => {
    expect(PROJECT_START_TEMPLATE).toHaveLength(9);
    expect(PROJECT_START_TEMPLATE.every((t) => t.mandatory)).toBe(true);
    expect(PROJECT_START_TEMPLATE.filter((t) => t.newCustomerOnly).map((t) => t.title)).toEqual([
      "Register the customer for invoicing",
    ]);
  });
});

/** planStart for a plan that must succeed. */
function start(input: Parameters<typeof planStart>[0]) {
  const plan = planStart(input);
  if (!plan.ok) throw new Error(`start refused: ${plan.code}`);
  return plan;
}

describe("planStart (rules 1 to 4)", () => {
  it("creates every task for a new customer, due the template days after the win", () => {
    const plan = start({ today: "2026-12-08", ownerId: 7, newCustomer: true });
    expect(plan.tasks).toHaveLength(9);
    expect(plan.tasks[0]).toMatchObject({ stage: "kickoff", title: "Announce the win internally", dueDate: "2026-12-09", assigneeId: 7, mandatory: true });
    expect(plan.tasks[8]).toMatchObject({ stage: "start", title: "Hand over to the delivery lead", dueDate: "2026-12-23" });
    expect(plan.newCustomer).toBe(true);
  });
  it("leaves out the new customer task for an existing client", () => {
    const plan = start({ today: "2026-12-08", ownerId: 7, newCustomer: false });
    expect(plan.tasks).toHaveLength(8);
    expect(plan.tasks.map((t) => t.title)).not.toContain("Register the customer for invoicing");
  });
  it("writes one timeline entry and records the template version", () => {
    const plan = start({ today: "2026-12-08", ownerId: 7, newCustomer: true });
    expect(plan.templateVersion).toBe(1);
    expect(plan.entry.entry_type).toBe("process_started");
    expect(plan.entry.detail).toContain("new customer");
  });
});

describe("overdue (rule 10)", () => {
  it("is open with a due date before today", () => {
    expect(isOverdue(task({ dueDate: "2026-12-07" }), "2026-12-08")).toBe(true);
    expect(isOverdue(task({ dueDate: "2026-12-08" }), "2026-12-08")).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-12-07", status: "done" }), "2026-12-08")).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-12-07", status: "skipped" }), "2026-12-08")).toBe(false);
  });
  it("counts the days", () => {
    expect(daysOverdue("2026-12-05", "2026-12-08")).toBe(3);
    expect(daysOverdue("2026-12-08", "2026-12-08")).toBe(0);
    expect(daysOverdue("2026-12-10", "2026-12-08")).toBe(0);
  });
});

describe("planCompleteTask (rule 8)", () => {
  it("completes an open task with an optional note", () => {
    const plan = planCompleteTask(running, task(), "Sent to all", );
    expect(plan).toMatchObject({ ok: true, note: "Sent to all" });
    expect(planCompleteTask(running, task(), "  ")).toMatchObject({ ok: true, note: null });
    expect(planCompleteTask(running, task(), undefined)).toMatchObject({ ok: true, note: null });
  });
  it("writes an entry that names the task", () => {
    const plan = planCompleteTask(running, task(), null);
    expect(plan.ok && plan.entries[0]).toMatchObject({ entry_type: "task_done" });
    expect(plan.ok && plan.entries[0].detail).toContain("Announce the win internally");
  });
  it("refuses a note over 5,000 characters", () => {
    expect(planCompleteTask(running, task(), "x".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
    expect(planCompleteTask(running, task(), "x".repeat(5000)).ok).toBe(true);
  });
  it("refuses a closed task and a process that is not running", () => {
    expect(planCompleteTask(running, task({ status: "done" }), null)).toEqual({ ok: false, code: "task_not_open" });
    expect(planCompleteTask(running, task({ status: "skipped" }), null)).toEqual({ ok: false, code: "task_not_open" });
    expect(planCompleteTask({ ...running, status: "completed" }, task(), null)).toEqual({ ok: false, code: "process_not_running" });
    expect(planCompleteTask({ ...running, status: "cancelled" }, task(), null)).toEqual({ ok: false, code: "process_not_running" });
  });
  it("allows a task of a later stage to be completed early", () => {
    expect(planCompleteTask(running, task({ stage: "start" }), null).ok).toBe(true);
  });
});

describe("planSkipTask (rule 9)", () => {
  it("lets an optional task be skipped without a reason, and writes no entry", () => {
    const plan = planSkipTask(running, task({ mandatory: false }), null);
    expect(plan).toMatchObject({ ok: true, reason: null, entries: [] });
  });
  it("needs a reason for a mandatory task and writes an entry with it", () => {
    expect(planSkipTask(running, task(), "  ")).toEqual({ ok: false, code: "reason_required" });
    expect(planSkipTask(running, task(), null)).toEqual({ ok: false, code: "reason_required" });
    const plan = planSkipTask(running, task(), "Customer handled it");
    expect(plan.ok && plan.reason).toBe("Customer handled it");
    expect(plan.ok && plan.entries[0].entry_type).toBe("task_skipped");
    expect(plan.ok && plan.entries[0].detail).toContain("Customer handled it");
  });
  it("refuses a reason over 5,000 characters, a closed task and a finished process", () => {
    expect(planSkipTask(running, task(), "x".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
    expect(planSkipTask(running, task({ status: "done" }), "why")).toEqual({ ok: false, code: "task_not_open" });
    expect(planSkipTask({ ...running, status: "cancelled" }, task(), "why")).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("planAddTask (rule 7)", () => {
  const base = { stage: "kickoff", title: "  Call the CFO ", description: "", dueDate: "2026-12-12", assigneeId: null };
  it("adds a task to the current stage, never mandatory, assigned to the owner by default", () => {
    const plan = planAddTask(running, base);
    expect(plan).toMatchObject({ ok: true, task: { stage: "kickoff", title: "Call the CFO", description: null, assigneeId: 1, dueDate: "2026-12-12" } });
    expect(plan.ok && plan.entry.entry_type).toBe("task_added");
  });
  it("keeps an assignee that is given", () => {
    expect(planAddTask(running, { ...base, assigneeId: 5 })).toMatchObject({ ok: true, task: { assigneeId: 5 } });
  });
  it("allows a later stage but not an earlier one", () => {
    expect(planAddTask({ ...running, stage: "scheduling" }, { ...base, stage: "start" }).ok).toBe(true);
    expect(planAddTask({ ...running, stage: "scheduling" }, base)).toEqual({ ok: false, code: "stage_passed" });
  });
  it("refuses an unknown stage, a missing or long title, a long description, a bad date", () => {
    expect(planAddTask(running, { ...base, stage: "nope" })).toEqual({ ok: false, code: "invalid" });
    expect(planAddTask(running, { ...base, title: " " })).toEqual({ ok: false, code: "title_required" });
    expect(planAddTask(running, { ...base, title: "x".repeat(201) })).toEqual({ ok: false, code: "title_too_long" });
    expect(planAddTask(running, { ...base, description: "x".repeat(5001) })).toEqual({ ok: false, code: "text_too_long" });
    expect(planAddTask(running, { ...base, dueDate: "2026-02-30" })).toEqual({ ok: false, code: "invalid_date" });
    expect(planAddTask(running, { ...base, dueDate: "" })).toEqual({ ok: false, code: "invalid_date" });
  });
  it("refuses when the process is not running", () => {
    expect(planAddTask({ ...running, status: "completed" }, base)).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("planCompleteStage (rules 5 and 6)", () => {
  const open = (stage: ProcessTask["stage"], mandatory = true) => task({ stage, mandatory, status: "open" });
  it("is refused while a mandatory task of the current stage is open", () => {
    expect(planCompleteStage(running, [open("kickoff"), task({ id: 2, status: "done" })])).toEqual({ ok: false, code: "mandatory_open", open: 1 });
  });
  it("ignores open optional tasks and open tasks of other stages", () => {
    expect(planCompleteStage(running, [open("kickoff", false), open("scheduling")]).ok).toBe(true);
  });
  it("accepts done and skipped mandatory tasks", () => {
    const tasks = [task({ status: "done" }), task({ id: 2, status: "skipped" })];
    expect(planCompleteStage(running, tasks)).toMatchObject({ ok: true, from: "kickoff", next: "scheduling" });
  });
  it("moves in order and completes the process after Start", () => {
    expect(planCompleteStage({ ...running, stage: "scheduling" }, [])).toMatchObject({ ok: true, from: "scheduling", next: "start" });
    const last = planCompleteStage({ ...running, stage: "start" }, []);
    expect(last).toMatchObject({ ok: true, from: "start", next: null });
    expect(last.ok && last.entries.map((e) => e.entry_type)).toEqual(["process_stage_completed", "process_completed"]);
  });
  it("writes a single stage entry when the process goes on", () => {
    const plan = planCompleteStage(running, []);
    expect(plan.ok && plan.entries.map((e) => e.entry_type)).toEqual(["process_stage_completed"]);
  });
  it("is refused when the process is not running", () => {
    expect(planCompleteStage({ ...running, status: "completed" }, [])).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("planCancel (rule 13)", () => {
  it("needs a reason of at most 5,000 characters", () => {
    expect(planCancel(running, " ")).toEqual({ ok: false, code: "reason_required" });
    expect(planCancel(running, "x".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
    const plan = planCancel(running, " Customer withdrew ");
    expect(plan).toMatchObject({ ok: true, reason: "Customer withdrew" });
    expect(plan.ok && plan.entry.entry_type).toBe("process_cancelled");
  });
  it("is refused when the process is not running", () => {
    expect(planCancel({ ...running, status: "completed" }, "why")).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("reassigning, due dates and owner (rules 4 and 15)", () => {
  it("reassigns an open task and logs the names", () => {
    const plan = planReassign(running, task(), 2, { 1: "Anna", 2: "Ben" });
    expect(plan.ok && plan.entry.entry_type).toBe("task_reassigned");
    expect(plan.ok && plan.entry.detail).toContain("Anna");
    expect(plan.ok && plan.entry.detail).toContain("Ben");
  });
  it("does nothing when the assignee stays the same, and refuses closed tasks", () => {
    expect(planReassign(running, task(), 1, { 1: "Anna" })).toEqual({ ok: false, code: "unchanged" });
    expect(planReassign(running, task({ status: "done" }), 2, { 2: "Ben" })).toEqual({ ok: false, code: "task_not_open" });
  });
  it("changes the due date of an open task and logs both dates", () => {
    const plan = planDueDateChange(running, task(), "2026-12-15");
    expect(plan.ok && plan.entry.entry_type).toBe("task_due_date_changed");
    expect(plan.ok && plan.entry.detail).toContain("10 Dec 2026");
    expect(plan.ok && plan.entry.detail).toContain("15 Dec 2026");
    expect(planDueDateChange(running, task(), "2026-12-10")).toEqual({ ok: false, code: "unchanged" });
    expect(planDueDateChange(running, task(), "2026-13-01")).toEqual({ ok: false, code: "invalid_date" });
    expect(planDueDateChange(running, task({ status: "skipped" }), "2026-12-15")).toEqual({ ok: false, code: "task_not_open" });
  });
  it("changes the owner of a running process and leaves open tasks as they are", () => {
    const plan = planOwnerChange(running, 2, { 1: "Anna", 2: "Ben" });
    expect(plan.ok && plan.entry.entry_type).toBe("process_owner_changed");
    expect(planOwnerChange(running, 1, { 1: "Anna" })).toEqual({ ok: false, code: "unchanged" });
    expect(planOwnerChange({ ...running, status: "cancelled" }, 2, { 2: "Ben" })).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("planEscalation (rule 11)", () => {
  const today = "2026-12-20";
  it("picks mandatory open tasks more than 3 days overdue that are not escalated yet", () => {
    const tasks = [
      task({ id: 1, dueDate: "2026-12-16" }), // 4 days
      task({ id: 2, dueDate: "2026-12-17" }), // exactly 3 days: not yet
      task({ id: 3, dueDate: "2026-12-10", mandatory: false }), // optional
      task({ id: 4, dueDate: "2026-12-10", status: "done" }), // closed
      task({ id: 5, dueDate: "2026-12-10", escalatedAt: "2026-12-19T05:00:00Z" }), // once per task
    ];
    expect(planEscalation(tasks, today).map((e) => e.taskId)).toEqual([1]);
  });
  it("names the task and the days in the entry", () => {
    const [entry] = planEscalation([task({ id: 1, dueDate: "2026-12-10" })], today);
    expect(entry.entry.entry_type).toBe("process_escalated");
    expect(entry.entry.detail).toContain("Announce the win internally");
    expect(entry.entry.detail).toContain("10");
  });
});

describe("the win message tasks need the text that was sent (spec/12 assumption 3)", () => {
  it("refuses an empty note for announce_win and communicate_win, and accepts pasted text", () => {
    for (const key of ["announce_win", "communicate_win"]) {
      expect(planCompleteTask(running, task(), null, key)).toEqual({ ok: false, code: "sent_text_required" });
      expect(planCompleteTask(running, task(), "   ", key)).toEqual({ ok: false, code: "sent_text_required" });
      expect(planCompleteTask(running, task(), "Dear team,\nwe won", key)).toMatchObject({ ok: true, note: "Dear team,\nwe won" });
    }
  });
  it("leaves other tasks, and calls without a key, as they were", () => {
    expect(planCompleteTask(running, task(), null, "define_roles")).toMatchObject({ ok: true, note: null });
    expect(planCompleteTask(running, task(), null)).toMatchObject({ ok: true });
  });
  it("still checks the length first", () => {
    expect(planCompleteTask(running, task(), "x".repeat(5001), "announce_win")).toEqual({ ok: false, code: "text_too_long" });
  });
});

describe("a task with a form cannot be completed without it (spec/12 rule 2)", () => {
  it("refuses a plain completion of the tasks that have a form", () => {
    for (const key of ["register_invoicing", "prepare_contract", "kickoff_meeting", "handover"]) {
      expect(planCompleteTask(running, task(), "a note", key)).toEqual({ ok: false, code: "form_required" });
    }
  });
});

describe("planCompleteGuidedTask (spec/12 rules 2, 4 and 5)", () => {
  const handover = formOfTemplateTask("handover")!;
  const invoicing = formOfTemplateTask("register_invoicing")!;
  const contract = formOfTemplateTask("prepare_contract")!;
  const ctx = { userIds: [1, 2], currentLeadId: 1, userName: (id: number) => (id === 2 ? "Dirk" : "Sophie") };
  const t = task({ stage: "start", title: "Hand over to the delivery lead" });

  it("finds the form of a template task, and none for other tasks", () => {
    expect(formOfTemplateTask("handover")).not.toBeNull();
    expect(formOfTemplateTask("announce_win")).toBeNull();
    expect(formOfTemplateTask(null)).toBeNull();
  });
  it("saves the invoicing answers on the company and nothing on the task", () => {
    const plan = planCompleteGuidedTask(running, task({ title: "Register" }), invoicing, { invoice_email: "ap@acme.com", payment_term_days: 30 }, ctx);
    expect(plan.ok && plan.company).not.toHaveProperty("customer_reference"); // left empty: the company keeps what it has
    expect(plan).toMatchObject({ ok: true, answers: null, company: { invoice_email: "ap@acme.com", payment_term_days: 30 }, projectLead: null, projectEntries: [] });
  });
  it("keeps the contract answers on the task, with dates as typed", () => {
    const plan = planCompleteGuidedTask(running, task({ title: "Contract" }), contract, { contract_signed_date: "2027-01-03", note: " ok " }, ctx);
    expect(plan).toMatchObject({ ok: true, answers: { contract_signed_date: "2027-01-03", note: "ok" }, company: {}, projectLead: null });
  });
  it("changes the lead of the project and logs it, but not when the lead stays the same", () => {
    const changed = planCompleteGuidedTask(running, t, handover, { delivery_lead: 2, handover_note: "All yours" }, ctx);
    expect(changed).toMatchObject({ ok: true, projectLead: 2, answers: { handover_note: "All yours" } });
    expect(changed.ok && changed.projectEntries).toEqual([{ entry_type: "project_lead_changed", detail: "Project lead changed to Dirk" }]);
    expect(changed.ok && changed.entries).toEqual([{ entry_type: "task_done", detail: 'Task done: "Hand over to the delivery lead"' }]);
    const same = planCompleteGuidedTask(running, t, handover, { delivery_lead: 1, handover_note: "Mine" }, ctx);
    expect(same.ok && same.projectEntries).toEqual([]);
  });
  it("refuses wrong answers with their fields, and a lead who is not a user", () => {
    expect(planCompleteGuidedTask(running, t, handover, { delivery_lead: 2 }, ctx)).toEqual({ ok: false, code: "invalid_answers", errors: [{ field: "handover_note", code: "required" }] });
    expect(planCompleteGuidedTask(running, t, handover, { delivery_lead: 9, handover_note: "x" }, ctx)).toEqual({ ok: false, code: "invalid_answers", errors: [{ field: "delivery_lead", code: "invalid" }] });
  });
  it("is refused when the process is not running or the task is closed", () => {
    expect(planCompleteGuidedTask({ ...running, status: "cancelled" }, t, handover, {}, ctx)).toEqual({ ok: false, code: "process_not_running" });
    expect(planCompleteGuidedTask(running, task({ status: "done" }), handover, {}, ctx)).toEqual({ ok: false, code: "task_not_open" });
  });
});

describe("planCompleteDatesTask (spec/12 rule 4, the delivery dates widget)", () => {
  const project = { kind: "external", status: "active", hasOpportunity: true, startDate: "2027-01-01", endDate: "2027-06-30" } as const;
  const t = task({ stage: "scheduling", title: "Confirm the agreed delivery dates" });

  it("confirms dates that stay the same: no change of the project, but the process logs them", () => {
    const plan = planCompleteDatesTask(running, t, project, "2027-01-01", "2027-06-30");
    expect(plan).toMatchObject({ ok: true, dates: null, projectEntries: [] });
    expect(plan.ok && plan.entries).toEqual([
      { entry_type: "task_done", detail: 'Task done: "Confirm the agreed delivery dates"' },
      { entry_type: "delivery_dates_set", detail: "Delivery dates set: 1 Jan 2027 to 30 Jun 2027" },
    ]);
  });
  it("changes the dates of the project and logs the change on the project", () => {
    const plan = planCompleteDatesTask(running, t, project, "2027-02-01", "2027-07-31");
    expect(plan).toMatchObject({ ok: true, dates: { start: "2027-02-01", end: "2027-07-31" } });
    expect(plan.ok && plan.projectEntries).toEqual([
      { entry_type: "project_dates_changed", detail: "Delivery period changed from 1 Jan 2027 to 30 Jun 2027 to 1 Feb 2027 to 31 Jul 2027" },
    ]);
  });
  it("refuses unreal dates, an end before the start, anything that is not text, and a missing project", () => {
    expect(planCompleteDatesTask(running, t, project, "2027-02-30", "2027-06-30")).toEqual({ ok: false, code: "invalid_date" });
    expect(planCompleteDatesTask(running, t, project, 5, "2027-06-30")).toEqual({ ok: false, code: "invalid_date" });
    expect(planCompleteDatesTask(running, t, project, "2027-07-01", "2027-06-30")).toEqual({ ok: false, code: "end_before_start" });
    expect(planCompleteDatesTask(running, t, null, "2027-01-01", "2027-06-30")).toEqual({ ok: false, code: "needs_project" });
  });
  it("is refused when the process is not running, the task is closed, or the project is not active", () => {
    expect(planCompleteDatesTask({ ...running, status: "cancelled" }, t, project, "2027-01-01", "2027-06-30")).toEqual({ ok: false, code: "process_not_running" });
    expect(planCompleteDatesTask(running, task({ status: "done" }), project, "2027-01-01", "2027-06-30")).toEqual({ ok: false, code: "task_not_open" });
    expect(planCompleteDatesTask(running, t, { ...project, status: "suspended" }, "2027-02-01", "2027-06-30")).toEqual({ ok: false, code: "invalid" });
  });
  it("cannot be completed in the plain way, and the other staffing tasks keep their rule", () => {
    expect(planCompleteTask(running, t, null, "confirm_dates")).toEqual({ ok: false, code: "widget_required" });
    expect(planCompleteTask(running, t, null, "define_roles")).toMatchObject({ ok: true });
    expect(widgetOfTemplateTask("confirm_dates")).toBe("delivery_dates");
    expect(widgetOfTemplateTask("define_roles")).toBe("role_needs");
    expect(widgetOfTemplateTask("pick_employees")).toBe("employee_picker");
    expect(widgetOfTemplateTask("announce_win")).toBeNull();
  });
});

describe("process types (spec/10)", () => {
  it("has the stages of every type in order, and a stage key belongs to one type only", () => {
    expect(stagesOf("project_start")).toEqual(["kickoff", "scheduling", "start"]);
    expect(stagesOf("proposal_review")).toEqual(["prepare", "review", "send"]);
    expect(stagesOf("lost_deal_followup")).toEqual(["debrief", "stay_in_touch"]);
    const all = Object.values(STAGES_OF_TYPE).flat();
    expect(new Set(all).size).toBe(all.length);
  });
  it("has template keys that are unique across types, and tasks only in stages of their type", () => {
    const keys = Object.values(TEMPLATES).flatMap((t) => t.map((x) => x.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const [type, template] of Object.entries(TEMPLATES)) {
      for (const t of template) expect(stagesOf(type as keyof typeof TEMPLATES)).toContain(t.stage);
    }
  });
  it("proposal review has the tasks of spec/10, with the review marked independent", () => {
    expect(PROPOSAL_REVIEW_TEMPLATE.map((t) => [t.stage, t.title, t.dueAfterDays])).toEqual([
      ["prepare", "Write the proposal", 5],
      ["prepare", "Estimate effort and price", 5],
      ["review", "Review the proposal", 7],
      ["send", "Send the proposal to the customer", 10],
      ["send", "Follow up with the customer", 17],
    ]);
    expect(PROPOSAL_REVIEW_TEMPLATE.filter((t) => t.independentReview).map((t) => t.key)).toEqual(["review_proposal"]);
    expect(PROPOSAL_REVIEW_TEMPLATE.every((t) => t.mandatory)).toBe(true);
  });
  it("lost deal follow-up has the tasks of spec/10", () => {
    expect(LOST_FOLLOWUP_TEMPLATE.map((t) => [t.stage, t.title, t.dueAfterDays])).toEqual([
      ["debrief", "Thank the customer and ask for feedback", 3],
      ["debrief", "Hold an internal debrief", 7],
      ["stay_in_touch", "Note the feedback on the opportunity", 14],
      ["stay_in_touch", "Set a next action to get back in touch", 14],
    ]);
    expect(LOST_FOLLOWUP_TEMPLATE.every((t) => t.mandatory)).toBe(true);
  });
});

describe("planStart for the other types", () => {
  it("lost deal follow-up needs no reviewer and assigns every task to the owner", () => {
    const plan = start({ type: "lost_deal_followup", today: "2026-12-08", ownerId: 7, newCustomer: false });
    expect(plan.tasks).toHaveLength(4);
    expect(plan.tasks.every((t) => t.assigneeId === 7 && !t.independentReview)).toBe(true);
    expect(plan.entry.detail).toBe("Lost deal follow-up started: 4 tasks");
  });
  it("proposal review assigns the independent review to the reviewer and the rest to the owner", () => {
    const plan = start({ type: "proposal_review", today: "2026-12-08", ownerId: 7, newCustomer: false, reviewerId: 9 });
    expect(plan.tasks).toHaveLength(5);
    expect(plan.tasks.find((t) => t.templateKey === "review_proposal")).toMatchObject({ assigneeId: 9, independentReview: true, stage: "review", dueDate: "2026-12-15" });
    expect(plan.tasks.filter((t) => t.assigneeId === 7)).toHaveLength(4);
    expect(plan.entry.detail).toBe("Proposal review started: 5 tasks");
  });
  it("proposal review is refused without a reviewer, and with the owner as reviewer", () => {
    expect(planStart({ type: "proposal_review", today: "2026-12-08", ownerId: 7, newCustomer: false })).toEqual({ ok: false, code: "reviewer_required" });
    expect(planStart({ type: "proposal_review", today: "2026-12-08", ownerId: 7, newCustomer: false, reviewerId: null })).toEqual({ ok: false, code: "reviewer_required" });
    expect(planStart({ type: "proposal_review", today: "2026-12-08", ownerId: 7, newCustomer: false, reviewerId: 7 })).toEqual({ ok: false, code: "review_by_owner" });
  });
});

describe("processesForStageChange (spec/10 rule 3)", () => {
  it("entering Won starts the project start and entering Lost starts the follow-up", () => {
    expect(processesForStageChange("negotiation", "won")).toEqual({ start: ["project_start"], cancel: [] });
    expect(processesForStageChange("negotiation", "lost")).toEqual({ start: ["lost_deal_followup"], cancel: ["rfp_response"] });
  });
  it("leaving Won or Lost cancels that type only", () => {
    expect(processesForStageChange("won", "negotiation")).toEqual({ start: [], cancel: ["project_start"] });
    expect(processesForStageChange("lost", "qualified")).toEqual({ start: [], cancel: ["lost_deal_followup"] });
  });
  it("going from Won to Lost does both", () => {
    expect(processesForStageChange("won", "lost")).toEqual({ start: ["lost_deal_followup"], cancel: ["project_start", "rfp_response"] });
    expect(processesForStageChange("lost", "won")).toEqual({ start: ["project_start"], cancel: ["lost_deal_followup"] });
  });
  it("a Won opportunity keeps its RFP response, and only Lost cancels it (RFP spec rule 19)", () => {
    expect(processesForStageChange("negotiation", "won").cancel).not.toContain("rfp_response");
    expect(processesForStageChange("won", "negotiation").cancel).not.toContain("rfp_response");
    expect(processesForStageChange("lost", "lost")).toEqual({ start: [], cancel: [] });
  });
  it("does nothing between open stages or when the stage does not change", () => {
    expect(processesForStageChange("new", "proposal")).toEqual({ start: [], cancel: [] });
    expect(processesForStageChange("won", "won")).toEqual({ start: [], cancel: [] });
  });
  it("words the cancel reason with the stage", () => {
    expect(leftStageReason("won")).toBe("Opportunity no longer won");
    expect(leftStageReason("lost")).toBe("Opportunity no longer lost");
  });
});

describe("independent review (spec/10 rule 6)", () => {
  const review = task({ stage: "review", title: "Review the proposal", assigneeId: 9, independentReview: true });
  const proposal: ProcessState = { type: "proposal_review", status: "running", stage: "review", ownerId: 7 };
  it("cannot be reassigned to the owner, but to someone else", () => {
    expect(planReassign(proposal, review, 7, { 7: "Anna", 9: "Ben" })).toEqual({ ok: false, code: "review_by_owner" });
    expect(planReassign(proposal, review, 3, { 3: "Cas", 9: "Ben" }).ok).toBe(true);
  });
  it("an ordinary task can be reassigned to the owner", () => {
    expect(planReassign(proposal, task({ assigneeId: 9 }), 7, { 7: "Anna", 9: "Ben" }).ok).toBe(true);
  });
  it("the owner cannot become the person who does the open review", () => {
    expect(planOwnerChange(proposal, 9, { 7: "Anna", 9: "Ben" }, [review])).toEqual({ ok: false, code: "review_by_owner" });
    expect(planOwnerChange(proposal, 9, { 7: "Anna", 9: "Ben" }, [{ ...review, status: "done" }]).ok).toBe(true);
    expect(planOwnerChange(proposal, 3, { 7: "Anna", 3: "Cas" }, [review]).ok).toBe(true);
  });
});

describe("stages and texts follow the type", () => {
  const follow: ProcessState = { type: "lost_deal_followup", status: "running", stage: "debrief", ownerId: 1 };
  it("completing the last stage of a type completes the process with its name", () => {
    expect(planCompleteStage(follow, [])).toMatchObject({ ok: true, from: "debrief", next: "stay_in_touch" });
    const last = planCompleteStage({ ...follow, stage: "stay_in_touch" }, []);
    expect(last).toMatchObject({ ok: true, next: null });
    if (last.ok) expect(last.entries.at(-1)?.detail).toBe("Lost deal follow-up completed");
  });
  it("adds tasks only to the stages of the type", () => {
    const input = { stage: "kickoff", title: "x", description: "", dueDate: "2026-12-12", assigneeId: null };
    expect(planAddTask(follow, input)).toEqual({ ok: false, code: "invalid" });
    expect(planAddTask(follow, { ...input, stage: "stay_in_touch" }).ok).toBe(true);
  });
  it("names the type when it is cancelled", () => {
    const plan = planCancel(follow, "No longer needed");
    if (plan.ok) expect(plan.entry.detail).toBe("Lost deal follow-up cancelled. Reason: No longer needed");
    else throw new Error("refused");
  });
});
