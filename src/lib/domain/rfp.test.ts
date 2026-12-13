import { describe, expect, it } from "vitest";
import {
  dueDateOf,
  planEscalation,
  planStart,
  RFP_RESPONSE_TEMPLATE,
  startableTypes,
  startsWithDetails,
  taskApplies,
  type KeyDates,
  type ProcessTask,
} from "./processes";
import { planKeyDatesChange, planRfpStart, validateRfpDetails, type RfpTaskState } from "./rfp";

const TODAY = "2026-12-14";
const dates = (over: Partial<KeyDates> = {}): KeyDates => ({
  questionRound: true,
  questionDeadline: "2027-01-05",
  submissionDeadline: "2027-01-22",
  presentationDate: null,
  ...over,
});
const task = (key: string) => RFP_RESPONSE_TEMPLATE.find((t) => t.key === key)!;
const details = { submission_deadline: "2027-01-22", question_deadline: "2027-01-05", reviewer_id: 2, approver_id: 3 };

describe("validateRfpDetails (RFP spec rule 3)", () => {
  it("accepts complete details and reads the dates and people", () => {
    const result = validateRfpDetails(details, TODAY, 1);
    expect(result).toEqual({
      ok: true,
      details: { keyDates: { questionRound: true, questionDeadline: "2027-01-05", submissionDeadline: "2027-01-22", presentationDate: null }, reviewerId: 2, approverId: 3 },
    });
  });
  it("refuses a submission deadline less than 14 days away, with no way around it", () => {
    const soon = validateRfpDetails({ ...details, submission_deadline: "2026-12-27", question_deadline: "2026-12-20" }, TODAY, 1);
    expect(soon).toEqual({ ok: false, errors: [{ field: "submission_deadline", code: "too_soon" }] });
    expect(validateRfpDetails({ ...details, submission_deadline: "2026-12-28", question_deadline: "2026-12-20" }, TODAY, 1).ok).toBe(true);
  });
  it("needs a question deadline unless there is no question round, and orders the dates", () => {
    expect(validateRfpDetails({ ...details, question_deadline: "" }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "question_deadline", code: "required" }] });
    expect(validateRfpDetails({ ...details, question_deadline: "2027-02-01" }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "question_deadline", code: "after_submission" }] });
    expect(validateRfpDetails({ ...details, question_deadline: "2026-12-01" }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "question_deadline", code: "in_the_past" }] });
    const none = validateRfpDetails({ ...details, no_question_round: true, question_deadline: "" }, TODAY, 1);
    expect(none.ok && none.details.keyDates).toEqual({ questionRound: false, questionDeadline: null, submissionDeadline: "2027-01-22", presentationDate: null });
  });
  it("keeps the presentation date optional and not before the submission deadline", () => {
    expect(validateRfpDetails({ ...details, presentation_date: "2027-01-10" }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "presentation_date", code: "before_submission" }] });
    const ok = validateRfpDetails({ ...details, presentation_date: "2027-02-10" }, TODAY, 1);
    expect(ok.ok && ok.details.keyDates.presentationDate).toBe("2027-02-10");
  });
  it("needs two people, neither of them the owner, who may be the same person", () => {
    expect(validateRfpDetails({ ...details, reviewer_id: null, approver_id: null }, TODAY, 1)).toEqual({
      ok: false,
      errors: [{ field: "reviewer_id", code: "required" }, { field: "approver_id", code: "required" }],
    });
    expect(validateRfpDetails({ ...details, reviewer_id: 1 }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "reviewer_id", code: "same_as_owner" }] });
    expect(validateRfpDetails({ ...details, reviewer_id: 2, approver_id: 2 }, TODAY, 1).ok).toBe(true);
  });
  it("refuses a date that is not a real date, and input that is not an object", () => {
    expect(validateRfpDetails({ ...details, submission_deadline: "2027-02-30" }, TODAY, 1)).toEqual({ ok: false, errors: [{ field: "submission_deadline", code: "invalid_date" }] });
    expect(validateRfpDetails(null, TODAY, 1).ok).toBe(false);
  });
});

describe("due dates counted from key dates (RFP spec rule 7)", () => {
  it("counts days before and after a key date", () => {
    expect(dueDateOf(task("write_price"), TODAY, dates())).toBe("2027-01-15");
    expect(dueDateOf(task("submit_response"), TODAY, dates())).toBe("2027-01-21");
    expect(dueDateOf(task("follow_up_evaluation"), TODAY, dates())).toBe("2027-02-01");
    expect(dueDateOf(task("process_answers"), TODAY, dates())).toBe("2027-01-10");
  });
  it("takes the earlier of 5 days after the start and 2 days before the question deadline for the decision", () => {
    expect(dueDateOf(task("decide_bid"), TODAY, dates())).toBe("2026-12-19");
    expect(dueDateOf(task("decide_bid"), TODAY, dates({ questionDeadline: "2026-12-18" }))).toBe("2026-12-16");
    expect(dueDateOf(task("decide_bid"), TODAY, dates({ questionRound: false, questionDeadline: null }))).toBe("2026-12-19");
  });
  it("sets a due date that would be in the past to today", () => {
    expect(dueDateOf(task("plan_response"), TODAY, dates({ submissionDeadline: "2026-12-20" }))).toBe(TODAY);
  });
});

describe("planRfpStart", () => {
  const ok = (over: Partial<KeyDates> = {}) => {
    const plan = planRfpStart({ keyDates: dates(over), reviewerId: 2, approverId: 3 }, 1, TODAY);
    if (!plan.ok) throw new Error(plan.code);
    return plan;
  };
  it("creates all 16 tasks of the template without a presentation date", () => {
    const plan = ok();
    expect(plan.tasks).toHaveLength(16);
    expect(plan.tasks.map((t) => t.templateKey)).not.toContain("hold_presentation");
    expect(plan.keyDates).toEqual(dates());
  });
  it("leaves the stage Ask questions empty without a question round (rule 8)", () => {
    const plan = ok({ questionRound: false, questionDeadline: null });
    expect(plan.tasks.filter((t) => t.stage === "questions")).toEqual([]);
    expect(plan.tasks).toHaveLength(13);
  });
  it("adds the three presentation tasks when a presentation date is set (rule 9)", () => {
    const plan = ok({ presentationDate: "2027-02-10" });
    const present = plan.tasks.filter((t) => t.stage === "present");
    expect(present.map((t) => [t.templateKey, t.dueDate])).toEqual([
      ["follow_up_evaluation", "2027-02-01"],
      ["prepare_presentation", "2027-02-05"],
      ["hold_presentation", "2027-02-10"],
      ["note_outcome", "2027-02-13"],
    ]);
  });
  it("gives the two independent reviews to the reviewer and the approver, and everything else to the owner", () => {
    const plan = ok();
    const assignee = (key: string) => plan.tasks.find((t) => t.templateKey === key)!.assigneeId;
    expect(assignee("review_response")).toBe(2);
    expect(assignee("approve_price")).toBe(3);
    expect(assignee("write_summary")).toBe(1);
    expect(plan.tasks.filter((t) => t.independentReview).map((t) => t.templateKey)).toEqual(["review_response", "approve_price"]);
  });
  it("escalates the reply tasks after one day and leaves the others on the usual days (rule 11)", () => {
    const plan = ok();
    const days = (key: string) => plan.tasks.find((t) => t.templateKey === key)!.escalateAfterDays;
    expect(days("submit_response")).toBe(1);
    expect(days("plan_response")).toBe(1);
    expect(days("follow_up_evaluation")).toBeNull();
    expect(days("register_rfp")).toBeNull();
  });
  it("refuses an approver who is the owner, and a missing approver", () => {
    expect(planStart({ type: "rfp_response", today: TODAY, ownerId: 1, newCustomer: false, reviewerId: 2, approverId: 1, keyDates: dates() })).toEqual({ ok: false, code: "review_by_owner" });
    expect(planStart({ type: "rfp_response", today: TODAY, ownerId: 1, newCustomer: false, reviewerId: 2, keyDates: dates() })).toEqual({ ok: false, code: "approver_required" });
  });
  it("applies a task to the key dates it needs", () => {
    expect(taskApplies(task("collect_questions"), dates({ questionRound: false, questionDeadline: null }))).toBe(false);
    expect(taskApplies(task("hold_presentation"), dates())).toBe(false);
    expect(taskApplies(task("write_price"), dates())).toBe(true);
  });
});

describe("planKeyDatesChange (RFP spec rule 10)", () => {
  const running = { type: "rfp_response" as const, status: "running" as const, ownerId: 1 };
  const state = (over: Partial<RfpTaskState> & { templateKey: string; dueDate: string }): RfpTaskState => ({
    id: 1,
    status: "open",
    title: task(over.templateKey).title,
    movedByHand: false,
    assigneeId: 1,
    ...over,
  });
  const raw = (over: Record<string, unknown> = {}) => ({ submission_deadline: "2027-01-22", question_deadline: "2027-01-05", presentation_date: null, ...over });

  it("moves the open template tasks counted from a changed date, one entry per task", () => {
    const tasks = [state({ id: 1, templateKey: "submit_response", dueDate: "2027-01-21" }), state({ id: 2, templateKey: "register_rfp", dueDate: "2026-12-15" })];
    const plan = planKeyDatesChange(running, dates(), raw({ submission_deadline: "2027-01-15" }), tasks, TODAY);
    expect(plan.ok && plan.moves).toEqual([{ taskId: 1, dueDate: "2027-01-14" }]);
    expect(plan.ok && plan.entries.map((e) => e.entry_type)).toEqual(["rfp_dates_changed", "task_due_date_changed"]);
    expect(plan.ok && plan.entries[1].detail).toBe('Due date of "Submit the response" changed from 21 Jan 2027 to 14 Jan 2027');
  });
  it("leaves tasks that were moved by hand, done tasks and tasks users added where they are", () => {
    const tasks = [
      state({ id: 1, templateKey: "write_price", dueDate: "2027-01-20", movedByHand: true }),
      state({ id: 2, templateKey: "write_legal", dueDate: "2027-01-16", status: "done" }),
      { ...state({ id: 3, templateKey: "write_summary", dueDate: "2027-01-17" }), templateKey: null },
    ];
    const plan = planKeyDatesChange(running, dates(), raw({ submission_deadline: "2027-01-15" }), tasks, TODAY);
    expect(plan.ok && plan.moves).toEqual([]);
  });
  it("does not need 14 days again, but refuses a date in the past and an unchanged set", () => {
    expect(planKeyDatesChange(running, dates(), raw({ submission_deadline: "2026-12-20", question_deadline: "2026-12-18" }), [], TODAY).ok).toBe(true);
    expect(planKeyDatesChange(running, dates(), raw({ submission_deadline: "2026-12-01" }), [], TODAY)).toMatchObject({ ok: false, code: "invalid_dates" });
    expect(planKeyDatesChange(running, dates(), raw(), [], TODAY)).toEqual({ ok: false, code: "unchanged" });
  });
  it("adds the presentation tasks once when a presentation date is set later, and does not allow clearing it", () => {
    const plan = planKeyDatesChange(running, dates(), raw({ presentation_date: "2027-02-10" }), [], TODAY);
    expect(plan.ok && plan.newTasks.map((t) => t.templateKey)).toEqual(["prepare_presentation", "hold_presentation", "note_outcome"]);
    const later = planKeyDatesChange(running, dates({ presentationDate: "2027-02-10" }), raw({ presentation_date: "2027-02-20" }), [], TODAY);
    expect(later.ok && later.newTasks).toEqual([]);
    expect(planKeyDatesChange(running, dates({ presentationDate: "2027-02-10" }), raw({ presentation_date: "" }), [], TODAY)).toMatchObject({ ok: false, code: "invalid_dates" });
  });
  it("keeps counting the decision from the day the process started when the question deadline changes", () => {
    // Started 10 days ago: 5 days after the start is 5 days ago, so the decision is due today, not 5 days from now.
    const tasks = [state({ id: 1, templateKey: "decide_bid", dueDate: "2026-12-14" })];
    const plan = planKeyDatesChange({ ...running, startedOn: "2026-12-04" }, dates({ questionDeadline: "2027-01-05" }), raw({ question_deadline: "2027-01-12" }), tasks, TODAY);
    expect(plan.ok && plan.moves).toEqual([]);
    const later = planKeyDatesChange({ ...running, startedOn: "2026-12-12" }, dates({ questionDeadline: "2026-12-20" }), raw({ question_deadline: "2027-01-12" }), [state({ id: 1, templateKey: "decide_bid", dueDate: "2026-12-18" })], TODAY);
    expect(later.ok && later.moves).toEqual([{ taskId: 1, dueDate: "2026-12-17" }]);
  });
  it("is refused when the process is not a running RFP response", () => {
    expect(planKeyDatesChange({ ...running, status: "cancelled" }, dates(), raw({ submission_deadline: "2027-01-15" }), [], TODAY)).toEqual({ ok: false, code: "process_not_running" });
    expect(planKeyDatesChange({ ...running, type: "proposal_review" }, dates(), raw({ submission_deadline: "2027-01-15" }), [], TODAY)).toEqual({ ok: false, code: "process_not_running" });
  });
});

describe("escalation days per task (RFP spec rule 11)", () => {
  const open = (over: Partial<ProcessTask>): ProcessTask => ({
    id: 1, stage: "reply", title: "Submit the response", mandatory: true, status: "open", dueDate: "2026-12-10", assigneeId: 1, escalatedAt: null, independentReview: false, ...over,
  });
  it("escalates a task with one day after more than one day overdue, and the others after more than three", () => {
    expect(planEscalation([open({ escalateAfterDays: 1 })], "2026-12-12")).toHaveLength(1);
    expect(planEscalation([open({ escalateAfterDays: 1 })], "2026-12-11")).toHaveLength(0);
    expect(planEscalation([open({ escalateAfterDays: null })], "2026-12-13")).toHaveLength(0);
    expect(planEscalation([open({ escalateAfterDays: null })], "2026-12-14")).toHaveLength(1);
  });
});

describe("starting an RFP response from the opportunity (RFP spec rules 4 and 5)", () => {
  const open = { stage: "qualified" as const, archived: false };
  it("is listed only for an opportunity with the flag and no running RFP response", () => {
    expect(startableTypes({ ...open, rfp: false }, [])).toEqual(["proposal_review"]);
    expect(startableTypes({ ...open, rfp: true }, [])).toEqual(["proposal_review", "rfp_response"]);
    expect(startableTypes({ ...open, rfp: true }, ["rfp_response"])).toEqual(["proposal_review"]);
    expect(startableTypes({ ...open, rfp: true }, ["proposal_review"])).toEqual(["rfp_response"]);
  });
  it("is not listed on a Won, Lost or archived opportunity", () => {
    expect(startableTypes({ stage: "won", archived: false, rfp: true }, [])).toEqual([]);
    expect(startableTypes({ stage: "lost", archived: false, rfp: true }, [])).toEqual([]);
    expect(startableTypes({ stage: "new", archived: true, rfp: true }, [])).toEqual([]);
  });
  it("asks for its details in a form of its own", () => {
    expect(startsWithDetails("rfp_response")).toBe(true);
    expect(startsWithDetails("proposal_review")).toBe(false);
  });
});
