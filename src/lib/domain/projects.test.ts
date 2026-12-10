import { describe, expect, it } from "vitest";
import {
  leavingWonImpact,
  pastEndDate,
  planCancelProject,
  planComplete,
  planProjectDates,
  planProjectUpdate,
  planResume,
  planSuspend,
  sanitizeNewProject,
  type ProjectState,
} from "./projects";

const active: ProjectState = { kind: "external", status: "active", hasOpportunity: true, startDate: "2027-01-01", endDate: "2027-06-30" };
const internal: ProjectState = { kind: "internal", status: "active", hasOpportunity: false, startDate: "2027-01-01", endDate: "2027-06-30" };

describe("sanitizeNewProject (spec/11 rules 3 and 4)", () => {
  const base = { name: "  Internal tooling ", startDate: "2027-02-01", endDate: "2027-05-31" };
  it("accepts an internal project with a name, dates, and the current user as the lead", () => {
    const r = sanitizeNewProject({ ...base, kind: "internal" }, 7);
    expect(r.errors).toEqual([]);
    expect(r.values).toEqual({ kind: "internal", name: "Internal tooling", companyId: null, leadId: 7, startDate: "2027-02-01", endDate: "2027-05-31" });
  });
  it("needs a company for an external project, and ignores one on an internal project", () => {
    expect(sanitizeNewProject({ ...base, kind: "external" }, 7).errors).toEqual([{ field: "company_id", code: "required" }]);
    expect(sanitizeNewProject({ ...base, kind: "external", companyId: 5 }, 7).values).toMatchObject({ kind: "external", companyId: 5 });
    expect(sanitizeNewProject({ ...base, kind: "internal", companyId: 5 }, 7).values?.companyId).toBeNull();
  });
  it("keeps a lead that is given", () => {
    expect(sanitizeNewProject({ ...base, kind: "internal", leadId: 3 }, 7).values?.leadId).toBe(3);
    expect(sanitizeNewProject({ ...base, kind: "internal", leadId: "3" }, 7).errors).toEqual([{ field: "lead_id", code: "invalid" }]);
  });
  it("refuses an unknown kind, a missing or long name, bad dates and an end before the start", () => {
    expect(sanitizeNewProject({ ...base, kind: "other" }, 7).errors).toEqual([{ field: "kind", code: "invalid" }]);
    expect(sanitizeNewProject({ ...base, kind: "internal", name: " " }, 7).errors).toEqual([{ field: "name", code: "required" }]);
    expect(sanitizeNewProject({ ...base, kind: "internal", name: "x".repeat(201) }, 7).errors).toEqual([{ field: "name", code: "too_long" }]);
    expect(sanitizeNewProject({ ...base, kind: "internal", startDate: "2027-02-30" }, 7).errors).toEqual([{ field: "start_date", code: "invalid_date" }]);
    expect(sanitizeNewProject({ ...base, kind: "internal", endDate: "" }, 7).errors).toEqual([{ field: "end_date", code: "required" }]);
    expect(sanitizeNewProject({ ...base, kind: "internal", endDate: "2027-01-01" }, 7).errors).toEqual([{ field: "end_date", code: "end_before_start" }]);
  });
  it("treats anything that is not an object as missing everything", () => {
    expect(sanitizeNewProject(null, 7).errors.map((e) => e.field).sort()).toEqual(["end_date", "kind", "name", "start_date"]);
  });
});

describe("planProjectDates (rule 6)", () => {
  it("changes the dates of an active project and logs both periods", () => {
    const plan = planProjectDates(active, "2027-02-01", "2027-07-31");
    expect(plan.ok && plan.entry.entry_type).toBe("project_dates_changed");
    expect(plan.ok && plan.entry.detail).toContain("1 Jan 2027");
    expect(plan.ok && plan.entry.detail).toContain("31 Jul 2027");
  });
  it("refuses bad dates, no change, and a project that is not active", () => {
    expect(planProjectDates(active, "2027-07-01", "2027-02-01")).toEqual({ ok: false, code: "end_before_start" });
    expect(planProjectDates(active, "2027-13-01", "2027-02-01")).toEqual({ ok: false, code: "invalid_date" });
    expect(planProjectDates(active, active.startDate, active.endDate)).toEqual({ ok: false, code: "unchanged" });
    expect(planProjectDates({ ...active, status: "suspended" }, "2027-02-01", "2027-07-31")).toEqual({ ok: false, code: "project_not_active" });
    expect(planProjectDates({ ...active, status: "completed" }, "2027-02-01", "2027-07-31")).toEqual({ ok: false, code: "project_not_active" });
  });
});

describe("planProjectUpdate", () => {
  it("renames and changes the lead of an active or suspended project", () => {
    expect(planProjectUpdate(active, { name: "  New name " })).toEqual({ ok: true, fields: { name: "New name" } });
    expect(planProjectUpdate({ ...active, status: "suspended" }, { leadId: 2 })).toEqual({ ok: true, fields: { lead_id: 2 } });
  });
  it("refuses an empty name, a long name, a closed project and an empty change", () => {
    expect(planProjectUpdate(active, { name: " " })).toEqual({ ok: false, code: "required" });
    expect(planProjectUpdate(active, { name: "x".repeat(201) })).toEqual({ ok: false, code: "too_long" });
    expect(planProjectUpdate({ ...active, status: "cancelled" }, { name: "A" })).toEqual({ ok: false, code: "project_closed" });
    expect(planProjectUpdate({ ...active, status: "completed" }, { leadId: 2 })).toEqual({ ok: false, code: "project_closed" });
    expect(planProjectUpdate(active, {})).toEqual({ ok: false, code: "unchanged" });
  });
});

describe("planSuspend and planResume (rule 5)", () => {
  it("suspends an active project with a reason, which is logged", () => {
    const plan = planSuspend(active, " Customer postponed ");
    expect(plan).toMatchObject({ ok: true, reason: "Customer postponed" });
    expect(plan.ok && plan.entry.entry_type).toBe("project_suspended");
    expect(plan.ok && plan.entry.detail).toContain("Customer postponed");
  });
  it("needs a reason of at most 5,000 characters and an active project", () => {
    expect(planSuspend(active, " ")).toEqual({ ok: false, code: "reason_required" });
    expect(planSuspend(active, "x".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
    expect(planSuspend({ ...active, status: "suspended" }, "why")).toEqual({ ok: false, code: "project_not_active" });
  });
  it("resumes a suspended project", () => {
    const plan = planResume({ ...active, status: "suspended" }, true);
    expect(plan.ok && plan.entry.entry_type).toBe("project_resumed");
    expect(planResume({ ...internal, status: "suspended" }, false).ok).toBe(true);
  });
  it("refuses to resume a project that is not suspended, or whose opportunity is no longer won", () => {
    expect(planResume(active, true)).toEqual({ ok: false, code: "project_not_suspended" });
    expect(planResume({ ...active, status: "suspended" }, false)).toEqual({ ok: false, code: "opportunity_not_won" });
  });
});

describe("planComplete and planCancelProject (rule 5)", () => {
  it("completes an active project only", () => {
    const plan = planComplete(active);
    expect(plan.ok && plan.entry.entry_type).toBe("project_completed");
    expect(planComplete({ ...active, status: "suspended" })).toEqual({ ok: false, code: "project_not_active" });
    expect(planComplete({ ...active, status: "completed" })).toEqual({ ok: false, code: "project_not_active" });
  });
  it("cancels a project without an opportunity, with a reason", () => {
    const plan = planCancelProject(internal, " No budget ");
    expect(plan).toMatchObject({ ok: true, reason: "No budget" });
    expect(plan.ok && plan.entry.entry_type).toBe("project_cancelled");
    expect(planCancelProject({ ...internal, status: "suspended" }, "x").ok).toBe(true);
  });
  it("refuses to cancel a project with an opportunity, a closed project, or without a reason", () => {
    expect(planCancelProject(active, "x")).toEqual({ ok: false, code: "has_opportunity" });
    expect(planCancelProject({ ...internal, status: "completed" }, "x")).toEqual({ ok: false, code: "project_closed" });
    expect(planCancelProject({ ...internal, status: "cancelled" }, "x")).toEqual({ ok: false, code: "project_closed" });
    expect(planCancelProject(internal, " ")).toEqual({ ok: false, code: "reason_required" });
    expect(planCancelProject(internal, "x".repeat(5001))).toEqual({ ok: false, code: "text_too_long" });
  });
});

describe("pastEndDate (rule 5)", () => {
  it("is an active project whose end date has passed", () => {
    expect(pastEndDate(active, "2027-07-01")).toBe(true);
    expect(pastEndDate(active, "2027-06-30")).toBe(false);
    expect(pastEndDate({ ...active, status: "suspended" }, "2027-07-01")).toBe(false);
    expect(pastEndDate({ ...active, status: "completed" }, "2027-07-01")).toBe(false);
  });
});

describe("leavingWonImpact (rule 5, the confirmation)", () => {
  it("asks nothing when there are no role needs and no running process", () => {
    expect(leavingWonImpact({ processRunning: false, roleNeeds: { total: 0, filled: 0 } })).toBeNull();
  });
  it("names the running process and the role needs", () => {
    const m = leavingWonImpact({ processRunning: true, roleNeeds: { total: 3, filled: 2 } });
    expect(m).toContain("suspend the project");
    expect(m).toContain("cancel the running project start process");
    expect(m).toContain("3 role needs");
    expect(m).toContain("2 filled");
  });
  it("speaks of one role need in the singular and leaves out the process when none runs", () => {
    const m = leavingWonImpact({ processRunning: false, roleNeeds: { total: 1, filled: 0 } });
    expect(m).toContain("1 role need ");
    expect(m).not.toContain("process");
  });
});
