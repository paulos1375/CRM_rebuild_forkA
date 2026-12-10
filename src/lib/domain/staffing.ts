// Staffing: role needs on a project, the people picked for them, and the load (spec/11, spec/09).
// Pure functions. They plan what happens and which timeline entries belong to it.
import { isId } from "./ids";
import { qualifies, type EmployeeSkills, type Item, type RequiredItem } from "./skills";
import type { ProjectState } from "./projects";
import type { IsoDate, TimelineEntryType } from "./types";
import type { FieldError } from "./validation";

/** The FTE shares of a role need, in tenths so that sums never suffer from rounding (spec/11 rule 7). */
export const FTE_STEPS = [0.2, 0.4, 0.6, 0.8, 1] as const;
export const MAX_ROLE_ITEM_LEVEL = 4;

type ItemWithState = Item & { active: boolean };

export interface RoleNeedValues {
  fte: number;
  items: RequiredItem[];
}

const isObject = (raw: unknown): raw is Record<string, unknown> => typeof raw === "object" && raw !== null && !Array.isArray(raw);

/** Tenths of an FTE, rounded, so 0.6 + 0.2 + 0.2 is exactly 10. */
const tenths = (fte: number) => Math.round(fte * 10);

/**
 * The values of a role need from untrusted input: an FTE share (default 1.0) and at least one
 * required skill, each item once, active unless the role need already has it (`existingItemIds`),
 * with a minimum level from 1 to 4 (default 1).
 */
export function sanitizeRoleNeed(raw: unknown, items: ItemWithState[], existingItemIds: number[] = []): { values?: RoleNeedValues; errors: FieldError[] } {
  const input = isObject(raw) ? raw : {};
  const errors: FieldError[] = [];

  let fte = 1;
  if (input.fte !== undefined) {
    if (typeof input.fte === "number" && (FTE_STEPS as readonly number[]).includes(tenths(input.fte) / 10) && Math.abs(input.fte * 10 - tenths(input.fte)) < 1e-9) fte = tenths(input.fte) / 10;
    else errors.push({ field: "fte", code: "invalid" });
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  const list = Array.isArray(input.items) ? input.items : [];
  const chosen: RequiredItem[] = [];
  const seen = new Set<number>();
  let itemError: FieldError | null = null;
  for (const entry of list) {
    const row = isObject(entry) ? entry : {};
    const item = isId(row.itemId) ? byId.get(row.itemId) : undefined;
    if (!item || seen.has(item.id)) {
      itemError ??= { field: "items", code: "invalid" };
      continue;
    }
    seen.add(item.id);
    const minimum = row.minimum === undefined ? 1 : row.minimum;
    if (typeof minimum !== "number" || !Number.isInteger(minimum) || minimum < 1 || minimum > MAX_ROLE_ITEM_LEVEL) {
      itemError ??= { field: "items", code: "out_of_range" };
      continue;
    }
    if (!item.active && !existingItemIds.includes(item.id)) {
      itemError ??= { field: "items", code: "inactive_item" };
      continue;
    }
    chosen.push({ itemId: item.id, minimum });
  }
  if (itemError) errors.push(itemError);
  else if (!chosen.some((c) => byId.get(c.itemId)?.kind === "skill")) errors.push({ field: "items", code: "required" });

  if (errors.length > 0) return { errors };
  return { values: { fte, items: chosen }, errors };
}

/** "Architecture 3+, Testing, Azure 2+ or AWS 2+": skills first, technologies joined with "or", level 1 without "+". */
export function describeRequirements(items: Item[], required: RequiredItem[]): string {
  const byId = new Map(items.map((i) => [i.id, i]));
  const label = (r: RequiredItem) => `${byId.get(r.itemId)?.name ?? "Unknown"}${r.minimum > 1 ? ` ${r.minimum}+` : ""}`;
  const skills = required.filter((r) => byId.get(r.itemId)?.kind === "skill").map(label);
  const technologies = required.filter((r) => byId.get(r.itemId)?.kind === "technology").map(label);
  return [...skills, ...(technologies.length > 0 ? [technologies.join(" or ")] : [])].join(", ");
}

/** One role need filled by one employee, over the delivery period of its project. */
export interface Booking {
  roleNeedId: number;
  employeeId: number;
  fte: number;
  start: IsoDate;
  end: IsoDate;
}

/**
 * The most FTE booked at any one day, optionally only within a window (spec/11 rule 9: overlaps
 * count in full). Both ends of a period count. Returned as a number with one decimal.
 */
export function peakLoad(bookings: Booking[], window?: { start: IsoDate; end: IsoDate }): number {
  const clipped = bookings
    .map((b) => ({ fte: tenths(b.fte), start: window && b.start < window.start ? window.start : b.start, end: window && b.end > window.end ? window.end : b.end }))
    .filter((b) => b.start <= b.end);
  // The load only goes up on the day a period starts, so those days are enough to look at.
  let peak = 0;
  for (const day of new Set(clipped.map((b) => b.start))) {
    const load = clipped.filter((b) => b.start <= day && day <= b.end).reduce((sum, b) => sum + b.fte, 0);
    peak = Math.max(peak, load);
  }
  return peak / 10;
}

/** Whether one employee is booked above 1.0 at some day. */
export function overAllocated(bookings: Booking[], employeeId: number, window?: { start: IsoDate; end: IsoDate }): boolean {
  return peakLoad(
    bookings.filter((b) => b.employeeId === employeeId),
    window,
  ) > 1;
}

export type RoleNeedWarning = "not_filled" | "over_allocated" | "employee_inactive" | "no_longer_qualifies";

/** The warnings of a role need. They are shown and never block (spec/11 rule 9). */
export function roleNeedWarnings(input: {
  roleNeedId: number;
  items: Item[];
  required: RequiredItem[];
  employee: EmployeeSkills | null;
  window: { start: IsoDate; end: IsoDate };
  bookings: Booking[];
}): RoleNeedWarning[] {
  const { employee } = input;
  if (!employee) return ["not_filled"];
  const warnings: RoleNeedWarning[] = [];
  if (overAllocated(input.bookings, employee.id, input.window)) warnings.push("over_allocated");
  if (!employee.active) warnings.push("employee_inactive");
  if (!qualifies(employee, input.items, input.required)) warnings.push("no_longer_qualifies");
  return warnings;
}

export type CompletionRuleError = "needs_project" | "needs_dates" | "needs_role_need" | "needs_employees";

/**
 * The staffing checks on process tasks (spec/11 rules 6 to 8), by the key of the template task.
 * Returns the reason a task cannot be completed yet, or null. Tasks without a rule pass.
 */
export function checkCompletionRule(
  templateKey: string | null,
  ctx: { hasProject: boolean; datesSet: boolean; roleNeeds: { employeeId: number | null }[] },
): CompletionRuleError | null {
  if (templateKey === "confirm_dates") {
    if (!ctx.hasProject) return "needs_project";
    return ctx.datesSet ? null : "needs_dates";
  }
  if (templateKey === "define_roles") {
    if (!ctx.hasProject) return "needs_project";
    if (!ctx.datesSet) return "needs_dates";
    return ctx.roleNeeds.length > 0 ? null : "needs_role_need";
  }
  if (templateKey === "pick_employees") {
    if (!ctx.hasProject) return "needs_project";
    if (ctx.roleNeeds.length === 0) return "needs_role_need";
    return ctx.roleNeeds.every((r) => r.employeeId !== null) ? null : "needs_employees";
  }
  return null;
}

export interface StaffingEntry {
  entry_type: TimelineEntryType;
  detail: string;
}

export type StaffingPlanError = "project_not_active" | "not_qualified" | "employee_inactive" | "unchanged";
export type StaffingPlan<T> = ({ ok: true } & T) | { ok: false; code: StaffingPlanError } | { ok: false; errors: FieldError[] };

const fte1 = (fte: number) => fte.toFixed(1);
const entry = (detail: string): StaffingEntry => ({ entry_type: "staffing_changed", detail });

/** Adding a role need to an active project. */
export function planAddRoleNeed(project: ProjectState, raw: unknown, items: ItemWithState[]): StaffingPlan<{ values: RoleNeedValues; entry: StaffingEntry }> {
  if (project.status !== "active") return { ok: false, code: "project_not_active" };
  const clean = sanitizeRoleNeed(raw, items);
  if (!clean.values) return { ok: false, errors: clean.errors };
  return { ok: true, values: clean.values, entry: entry(`Role need added: ${describeRequirements(items, clean.values.items)} (${fte1(clean.values.fte)} FTE)`) };
}

const sameRoleNeed = (a: RoleNeedValues, b: RoleNeedValues) =>
  tenths(a.fte) === tenths(b.fte) &&
  a.items.length === b.items.length &&
  a.items.every((i) => b.items.some((j) => j.itemId === i.itemId && j.minimum === i.minimum));

/**
 * Changing a role need of an active project. Items it already has stay valid even when deactivated.
 * When `current` is given, a change that leaves everything as it is is "unchanged" and writes nothing.
 */
export function planUpdateRoleNeed(
  project: ProjectState,
  raw: unknown,
  items: ItemWithState[],
  existingItemIds: number[],
  current?: RoleNeedValues,
): StaffingPlan<{ values: RoleNeedValues; entry: StaffingEntry }> {
  if (project.status !== "active") return { ok: false, code: "project_not_active" };
  const clean = sanitizeRoleNeed(raw, items, existingItemIds);
  if (!clean.values) return { ok: false, errors: clean.errors };
  if (current && sameRoleNeed(current, clean.values)) return { ok: false, code: "unchanged" };
  return { ok: true, values: clean.values, entry: entry(`Role need changed: ${describeRequirements(items, clean.values.items)} (${fte1(clean.values.fte)} FTE)`) };
}

/** Removing a role need from an active project; the entry says what it was. */
export function planRemoveRoleNeed(project: ProjectState, need: RoleNeedValues, items: Item[]): StaffingPlan<{ entry: StaffingEntry }> {
  if (project.status !== "active") return { ok: false, code: "project_not_active" };
  return { ok: true, entry: entry(`Role need removed: ${describeRequirements(items, need.items)} (${fte1(need.fte)} FTE)`) };
}

/**
 * Picking an employee for a role need, or emptying it with `picked` null (spec/11 rule 8). The
 * employee must be active and qualify; a role need that already has that employee is unchanged.
 */
export function planPick(
  project: ProjectState,
  need: RoleNeedValues,
  items: Item[],
  picked: EmployeeSkills | null,
  current: EmployeeSkills | null,
): StaffingPlan<{ employeeId: number | null; entry: StaffingEntry }> {
  if (project.status !== "active") return { ok: false, code: "project_not_active" };
  if ((picked?.id ?? null) === (current?.id ?? null)) return { ok: false, code: "unchanged" };
  if (picked) {
    if (!picked.active) return { ok: false, code: "employee_inactive" };
    if (!qualifies(picked, items, need.items)) return { ok: false, code: "not_qualified" };
  }
  const parts = [picked ? `${picked.name} picked` : null, current ? `${current.name} removed` : null].filter(Boolean);
  return {
    ok: true,
    employeeId: picked?.id ?? null,
    entry: entry(`Role need "${describeRequirements(items, need.items)}" (${fte1(need.fte)} FTE): ${parts.join(", ")}`),
  };
}
