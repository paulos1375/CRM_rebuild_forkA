import { describe, expect, it } from "vitest";
import type { EmployeeSkills, Item } from "./skills";
import {
  checkCompletionRule,
  describeRequirements,
  overAllocated,
  peakLoad,
  planAddRoleNeed,
  planPick,
  planRemoveRoleNeed,
  planUpdateRoleNeed,
  roleNeedWarnings,
  sanitizeRoleNeed,
  type Booking,
} from "./staffing";
import type { ProjectState } from "./projects";

const items: (Item & { active: boolean })[] = [
  { id: 1, name: "Architecture", kind: "skill", active: true },
  { id: 2, name: "Testing", kind: "skill", active: true },
  { id: 3, name: "Security", kind: "skill", active: false },
  { id: 10, name: "Azure", kind: "technology", active: true },
  { id: 11, name: "AWS", kind: "technology", active: true },
];

const project: ProjectState = { kind: "external", status: "active", hasOpportunity: true, startDate: "2027-01-01", endDate: "2027-06-30" };

describe("sanitizeRoleNeed (spec/11 rule 7)", () => {
  it("accepts skills and technologies with minimum levels and an FTE share", () => {
    const r = sanitizeRoleNeed({ fte: 0.6, items: [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 2 }, { itemId: 11, minimum: 2 }] }, items);
    expect(r.errors).toEqual([]);
    expect(r.values).toEqual({ fte: 0.6, items: [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 2 }, { itemId: 11, minimum: 2 }] });
  });
  it("starts at 1.0 FTE and minimum level 1", () => {
    expect(sanitizeRoleNeed({ items: [{ itemId: 1 }] }, items).values).toEqual({ fte: 1, items: [{ itemId: 1, minimum: 1 }] });
  });
  it("refuses an FTE share that is not 0.2, 0.4, 0.6, 0.8 or 1.0", () => {
    for (const bad of [0, 0.1, 0.5, 1.2, "1", NaN, null]) {
      expect(sanitizeRoleNeed({ fte: bad, items: [{ itemId: 1 }] }, items).errors).toEqual([{ field: "fte", code: "invalid" }]);
    }
  });
  it("needs at least one skill, so technologies alone or nothing are refused", () => {
    expect(sanitizeRoleNeed({ items: [] }, items).errors).toEqual([{ field: "items", code: "required" }]);
    expect(sanitizeRoleNeed({ items: [{ itemId: 10 }] }, items).errors).toEqual([{ field: "items", code: "required" }]);
    expect(sanitizeRoleNeed({}, items).errors).toEqual([{ field: "items", code: "required" }]);
    expect(sanitizeRoleNeed(null, items).errors).toEqual([{ field: "items", code: "required" }]);
  });
  it("refuses an unknown item, a duplicate, a bad level and a deactivated item that is new", () => {
    expect(sanitizeRoleNeed({ items: [{ itemId: 99 }] }, items).errors).toEqual([{ field: "items", code: "invalid" }]);
    expect(sanitizeRoleNeed({ items: [{ itemId: 1 }, { itemId: 1 }] }, items).errors).toEqual([{ field: "items", code: "invalid" }]);
    expect(sanitizeRoleNeed({ items: [{ itemId: 1, minimum: 5 }] }, items).errors).toEqual([{ field: "items", code: "out_of_range" }]);
    expect(sanitizeRoleNeed({ items: [{ itemId: 1, minimum: 1.5 }] }, items).errors).toEqual([{ field: "items", code: "out_of_range" }]);
    expect(sanitizeRoleNeed({ items: [{ itemId: 1 }, { itemId: 3 }] }, items).errors).toEqual([{ field: "items", code: "inactive_item" }]);
  });
  it("keeps a deactivated item that the role need already has", () => {
    expect(sanitizeRoleNeed({ items: [{ itemId: 3, minimum: 2 }] }, items, [3]).errors).toEqual([]);
  });
});

describe("describeRequirements (spec/09 Views)", () => {
  it("lists the skills, then the technologies joined with or, with levels above 1 as N+", () => {
    expect(describeRequirements(items, [{ itemId: 1, minimum: 3 }, { itemId: 2, minimum: 1 }, { itemId: 10, minimum: 2 }, { itemId: 11, minimum: 2 }])).toBe(
      "Architecture 3+, Testing, Azure 2+ or AWS 2+",
    );
  });
  it("leaves out the level when it is 1, and handles a single technology", () => {
    expect(describeRequirements(items, [{ itemId: 10, minimum: 1 }, { itemId: 1, minimum: 1 }])).toBe("Architecture, Azure");
  });
});

const b = (roleNeedId: number, employeeId: number, fte: number, start: string, end: string): Booking => ({ roleNeedId, employeeId, fte, start, end });

describe("peakLoad (spec/11 rule 9: overlaps count in full)", () => {
  it("is the most that is booked at any one day", () => {
    const bookings = [b(1, 1, 0.6, "2027-01-01", "2027-03-31"), b(2, 1, 0.6, "2027-03-31", "2027-06-30"), b(3, 1, 0.4, "2027-08-01", "2027-09-30")];
    expect(peakLoad(bookings)).toBe(1.2); // 31 March is in both
    expect(peakLoad([bookings[0], bookings[2]])).toBe(0.6); // they never overlap
  });
  it("does not add bookings that only follow each other", () => {
    expect(peakLoad([b(1, 1, 1, "2027-01-01", "2027-03-31"), b(2, 1, 1, "2027-04-01", "2027-06-30")])).toBe(1);
  });
  it("can look at a window only", () => {
    const bookings = [b(1, 1, 0.8, "2027-01-01", "2027-02-28"), b(2, 1, 0.6, "2027-02-01", "2027-02-28")];
    expect(peakLoad(bookings, { start: "2027-01-01", end: "2027-01-31" })).toBe(0.8);
    expect(peakLoad(bookings, { start: "2027-02-10", end: "2027-03-31" })).toBe(1.4);
    expect(peakLoad(bookings, { start: "2027-05-01", end: "2027-05-31" })).toBe(0);
  });
  it("is free of rounding errors", () => {
    expect(peakLoad([b(1, 1, 0.6, "2027-01-01", "2027-01-31"), b(2, 1, 0.2, "2027-01-01", "2027-01-31"), b(3, 1, 0.2, "2027-01-01", "2027-01-31")])).toBe(1);
  });
});

describe("overAllocated", () => {
  it("is true only above 1.0, for that employee", () => {
    const bookings = [b(1, 1, 0.6, "2027-01-01", "2027-03-31"), b(2, 1, 0.6, "2027-02-01", "2027-04-30"), b(3, 2, 1, "2027-01-01", "2027-04-30")];
    expect(overAllocated(bookings, 1)).toBe(true);
    expect(overAllocated(bookings, 2)).toBe(false);
    expect(overAllocated(bookings, 3)).toBe(false);
  });
  it("accepts exactly 1.0", () => {
    expect(overAllocated([b(1, 1, 0.6, "2027-01-01", "2027-03-31"), b(2, 1, 0.4, "2027-01-01", "2027-03-31")], 1)).toBe(false);
  });
});

describe("roleNeedWarnings (spec/09 rule 7, spec/11 rule 9)", () => {
  const anna: EmployeeSkills = { id: 1, name: "Anna", active: true, pictureKey: null, levels: { 1: 3, 10: 2 } };
  const required = [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 2 }];
  const base = { roleNeedId: 1, items, required, window: { start: "2027-01-01", end: "2027-06-30" }, bookings: [b(1, 1, 0.6, "2027-01-01", "2027-06-30")] };

  it("has no warning for a filled role need that fits", () => {
    expect(roleNeedWarnings({ ...base, employee: anna })).toEqual([]);
  });
  it("says not filled when there is no employee", () => {
    expect(roleNeedWarnings({ ...base, employee: null, bookings: [] })).toEqual(["not_filled"]);
  });
  it("warns over-allocated when the employee is booked above 1.0 in the period", () => {
    expect(roleNeedWarnings({ ...base, employee: anna, bookings: [...base.bookings, b(2, 1, 0.6, "2027-03-01", "2027-03-31")] })).toEqual(["over_allocated"]);
  });
  it("warns when the employee no longer meets the requirements or is deactivated", () => {
    expect(roleNeedWarnings({ ...base, employee: { ...anna, levels: { 1: 2, 10: 2 } } })).toEqual(["no_longer_qualifies"]);
    expect(roleNeedWarnings({ ...base, employee: { ...anna, active: false } })).toEqual(["employee_inactive"]);
  });
  it("can give two warnings at once", () => {
    const w = roleNeedWarnings({ ...base, employee: { ...anna, levels: { 1: 1 } }, bookings: [...base.bookings, b(2, 1, 0.6, "2027-03-01", "2027-03-31")] });
    expect(w).toEqual(["over_allocated", "no_longer_qualifies"]);
  });
});

describe("checkCompletionRule (spec/11 rules 6 to 8)", () => {
  const ctx = (roleNeeds: { employeeId: number | null }[], over: Partial<{ hasProject: boolean; datesSet: boolean }> = {}) => ({ hasProject: true, datesSet: true, roleNeeds, ...over });
  it("lets tasks without a rule through", () => {
    expect(checkCompletionRule("announce_win", ctx([]))).toBeNull();
    expect(checkCompletionRule(null, ctx([]))).toBeNull();
  });
  it("needs the delivery dates to confirm them", () => {
    expect(checkCompletionRule("confirm_dates", ctx([]))).toBeNull();
    expect(checkCompletionRule("confirm_dates", ctx([], { datesSet: false }))).toBe("needs_dates");
    expect(checkCompletionRule("confirm_dates", ctx([], { hasProject: false }))).toBe("needs_project");
  });
  it("needs the dates and at least one role need to define the roles", () => {
    expect(checkCompletionRule("define_roles", ctx([]))).toBe("needs_role_need");
    expect(checkCompletionRule("define_roles", ctx([{ employeeId: null }]))).toBeNull();
    expect(checkCompletionRule("define_roles", ctx([{ employeeId: null }], { datesSet: false }))).toBe("needs_dates");
  });
  it("needs an employee on every role need to pick employees", () => {
    expect(checkCompletionRule("pick_employees", ctx([]))).toBe("needs_role_need");
    expect(checkCompletionRule("pick_employees", ctx([{ employeeId: 1 }, { employeeId: null }]))).toBe("needs_employees");
    expect(checkCompletionRule("pick_employees", ctx([{ employeeId: 1 }, { employeeId: 2 }]))).toBeNull();
  });
});

describe("planAddRoleNeed, planUpdateRoleNeed and planRemoveRoleNeed", () => {
  const input = { fte: 0.6, items: [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 1 }, { itemId: 11, minimum: 1 }] };
  it("adds a role need to an active project and logs it", () => {
    const plan = planAddRoleNeed(project, input, items);
    expect(plan).toMatchObject({ ok: true, values: { fte: 0.6 } });
    expect(plan.ok && plan.entry.entry_type).toBe("staffing_changed");
    expect(plan.ok && plan.entry.detail).toBe("Role need added: Architecture 3+, Azure or AWS (0.6 FTE)");
  });
  it("is refused on a project that is not active", () => {
    for (const status of ["suspended", "completed", "cancelled"] as const) {
      expect(planAddRoleNeed({ ...project, status }, input, items)).toEqual({ ok: false, code: "project_not_active" });
    }
  });
  it("refuses an invalid role need with its field errors", () => {
    expect(planAddRoleNeed(project, { fte: 0.5, items: [{ itemId: 1 }] }, items)).toEqual({ ok: false, errors: [{ field: "fte", code: "invalid" }] });
  });
  it("changes a role need, keeping the items it already has, and logs the new state", () => {
    const plan = planUpdateRoleNeed(project, { fte: 0.8, items: [{ itemId: 3, minimum: 2 }] }, items, [3]);
    expect(plan.ok && plan.entry.detail).toBe("Role need changed: Security 2+ (0.8 FTE)");
    expect(planUpdateRoleNeed({ ...project, status: "suspended" }, input, items, [])).toEqual({ ok: false, code: "project_not_active" });
  });
  it("does nothing when nothing changes, whatever the order of the items", () => {
    const current = { fte: 0.6, items: [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 1 }] };
    const same = { fte: 0.6, items: [{ itemId: 10, minimum: 1 }, { itemId: 1, minimum: 3 }] };
    expect(planUpdateRoleNeed(project, same, items, [1, 10], current)).toEqual({ ok: false, code: "unchanged" });
    expect(planUpdateRoleNeed(project, { ...same, fte: 0.8 }, items, [1, 10], current)).toMatchObject({ ok: true });
    expect(planUpdateRoleNeed(project, { fte: 0.6, items: [{ itemId: 1, minimum: 4 }, { itemId: 10, minimum: 1 }] }, items, [1, 10], current)).toMatchObject({ ok: true });
  });
  it("removes a role need and logs what it was", () => {
    const plan = planRemoveRoleNeed(project, { fte: 0.6, items: [{ itemId: 1, minimum: 3 }] }, items);
    expect(plan.ok && plan.entry.detail).toBe("Role need removed: Architecture 3+ (0.6 FTE)");
    expect(planRemoveRoleNeed({ ...project, status: "completed" }, { fte: 1, items: [{ itemId: 1, minimum: 1 }] }, items)).toEqual({ ok: false, code: "project_not_active" });
  });
});

describe("planPick (spec/11 rule 8)", () => {
  const anna: EmployeeSkills = { id: 1, name: "Anna", active: true, pictureKey: null, levels: { 1: 3, 10: 2 } };
  const ben: EmployeeSkills = { id: 2, name: "Ben", active: true, pictureKey: null, levels: { 1: 1 } };
  const dirk: EmployeeSkills = { id: 4, name: "Dirk", active: false, pictureKey: null, levels: { 1: 4, 10: 4 } };
  const required = [{ itemId: 1, minimum: 3 }, { itemId: 10, minimum: 2 }];
  const need = { fte: 0.6, items: required };

  it("fills a role need with a qualifying active employee and logs it", () => {
    const plan = planPick(project, need, items, anna, null);
    expect(plan).toMatchObject({ ok: true, employeeId: 1 });
    expect(plan.ok && plan.entry.detail).toBe('Role need "Architecture 3+, Azure 2+" (0.6 FTE): Anna picked');
  });
  it("refuses an employee who does not qualify, or is deactivated, or a project that is not active", () => {
    expect(planPick(project, need, items, ben, null)).toEqual({ ok: false, code: "not_qualified" });
    expect(planPick(project, need, items, dirk, null)).toEqual({ ok: false, code: "employee_inactive" });
    expect(planPick({ ...project, status: "suspended" }, need, items, anna, null)).toEqual({ ok: false, code: "project_not_active" });
  });
  it("empties a role need, logging who was removed", () => {
    const plan = planPick(project, need, items, null, anna);
    expect(plan).toMatchObject({ ok: true, employeeId: null });
    expect(plan.ok && plan.entry.detail).toBe('Role need "Architecture 3+, Azure 2+" (0.6 FTE): Anna removed');
  });
  it("does nothing when the same employee is picked again, or an empty role need is emptied", () => {
    expect(planPick(project, need, items, anna, anna)).toEqual({ ok: false, code: "unchanged" });
    expect(planPick(project, need, items, null, null)).toEqual({ ok: false, code: "unchanged" });
  });
  it("logs a change of employee as one entry", () => {
    const carla: EmployeeSkills = { id: 3, name: "Carla", active: true, pictureKey: null, levels: { 1: 4, 10: 3 } };
    const plan = planPick(project, need, items, carla, anna);
    expect(plan.ok && plan.entry.detail).toBe('Role need "Architecture 3+, Azure 2+" (0.6 FTE): Carla picked, Anna removed');
  });
});
