import { describe, expect, it } from "vitest";
import { modelDiagram, runDiagram, triggerOf, type RunTask } from "./process-models";
import { PROCESS_TYPES, stagesOf, TEMPLATES } from "./processes";

describe("modelDiagram (spec/10, Process models)", () => {
  it("has the stages of the type in order, each with the tasks of the template", () => {
    for (const type of PROCESS_TYPES) {
      const model = modelDiagram(type);
      expect(model.map((s) => s.stage)).toEqual(stagesOf(type));
      expect(model.flatMap((s) => s.tasks.map((t) => t.key))).toEqual(TEMPLATES[type].map((t) => t.key));
    }
  });
  it("is drawn from the template: due days, new customer tasks and the independent review", () => {
    const review = modelDiagram("proposal_review").flatMap((s) => s.tasks).find((t) => t.key === "review_proposal");
    expect(review).toMatchObject({ title: "Review the proposal", independentReview: true, dueAfterDays: 7, mandatory: true, status: null });
    const invoicing = modelDiagram("project_start").flatMap((s) => s.tasks).find((t) => t.key === "register_invoicing");
    expect(invoicing?.newCustomerOnly).toBe(true);
  });
  it("marks no stage as current and has no progress", () => {
    expect(modelDiagram("lost_deal_followup").every((s) => !s.current && s.progress === null)).toBe(true);
  });
});

describe("runDiagram (spec/10, the process map)", () => {
  const task = (over: Partial<RunTask>): RunTask => ({
    id: 1, stage: "debrief", templateKey: "thank_customer", title: "Thank the customer and ask for feedback", mandatory: true,
    status: "open", dueDate: "2026-12-20", independentReview: false, ...over,
  });
  const tasks = [
    task({ id: 4, stage: "stay_in_touch", templateKey: "set_next_action", title: "Set a next action to get back in touch" }),
    task({ id: 2, templateKey: "internal_debrief", title: "Hold an internal debrief", status: "done" }),
    task({ id: 1 }),
    task({ id: 9, templateKey: null, title: "Extra", mandatory: false, stage: "debrief" }),
  ];
  const run = runDiagram("lost_deal_followup", { stage: "debrief", status: "running" }, tasks, "2026-12-11");

  it("has the stages of the type and marks the current one", () => {
    expect(run.map((s) => [s.stage, s.current])).toEqual([["debrief", true], ["stay_in_touch", false]]);
  });
  it("orders template tasks by the template, then added tasks", () => {
    expect(run[0].tasks.map((t) => t.taskId)).toEqual([1, 2, 9]);
  });
  it("gives every task its status and counts the mandatory tasks done", () => {
    expect(run[0].tasks.map((t) => t.status)).toEqual(["current", "done", "current"]);
    expect(run[0].progress).toEqual({ done: 1, total: 2 });
    expect(run[1].tasks[0].status).toBe("upcoming");
  });
  it("shows an open task past its due date as overdue", () => {
    const late = runDiagram("lost_deal_followup", { stage: "debrief", status: "running" }, [task({ dueDate: "2026-12-01" })], "2026-12-11");
    expect(late[0].tasks[0].status).toBe("overdue");
  });
  it("marks no stage as current when the process has ended, and shows open tasks as not done", () => {
    const ended = runDiagram("lost_deal_followup", { stage: "debrief", status: "cancelled" }, tasks, "2026-12-11");
    expect(ended.every((s) => !s.current)).toBe(true);
    expect(ended[0].tasks[0].status).toBe("not_done");
  });
});

describe("triggerOf", () => {
  it("is the stage for the automatic types and manual for the proposal review", () => {
    expect(triggerOf("project_start")).toEqual({ kind: "automatic", stage: "won" });
    expect(triggerOf("lost_deal_followup")).toEqual({ kind: "automatic", stage: "lost" });
    expect(triggerOf("proposal_review")).toEqual({ kind: "manual" });
  });
});
