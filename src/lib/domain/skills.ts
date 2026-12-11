// Skills and technologies of employees (spec/09). Pure functions.
import { validateName } from "./validation";

export type ItemKind = "skill" | "technology";

export interface Item {
  id: number;
  name: string;
  kind: ItemKind;
}

/** An employee with the levels they have, by item id. A missing item means level 0, no skill. */
export interface EmployeeSkills {
  id: number;
  name: string;
  active: boolean;
  /** The key of the stored picture (spec/14), or null when the employee has none. */
  pictureKey: string | null;
  levels: Record<number, number>;
}

/** A skill or technology a role need asks for, with a minimum level from 1 to 4. */
export interface RequiredItem {
  itemId: number;
  minimum: number;
}

/** Level 0 is the absence of a record, 1 to 4 are Novice, Intermediate, Advanced and Expert. */
export const LEVELS = [1, 2, 3, 4] as const;
export const MAX_LEVEL = 4;

/** A level from 0 to 4. Anything else is refused, because a server action can be called with any value. */
export function isValidLevel(value: unknown): value is 0 | 1 | 2 | 3 | 4 {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_LEVEL;
}

/** An item name is required, trimmed and 1 to 200 characters. Anything that is not text is "required". */
export function sanitizeItemName(raw: unknown): { ok: true; value: string } | { ok: false; code: "required" | "too_long" } {
  return validateName(typeof raw === "string" ? raw : "");
}

/** Names are unique across skills and technologies, active or not, ignoring case and surrounding spaces. */
const sameName = (a: string, b: string) => a.trim().normalize("NFC").toLowerCase() === b.trim().normalize("NFC").toLowerCase();

export function isDuplicateItemName(name: string, existing: { id: number; name: string }[], ignoreId?: number): boolean {
  return existing.some((i) => i.id !== ignoreId && sameName(i.name, name));
}

const levelOf = (employee: EmployeeSkills, itemId: number) => employee.levels[itemId] ?? 0;

/**
 * Whether an employee meets a request (spec/09, rule 5): every required skill at or above its
 * minimum level and, when technologies are required, at least one of them at or above its
 * minimum level. A request without items, or with an unknown item, matches nobody.
 */
export function qualifies(employee: EmployeeSkills, items: Item[], required: RequiredItem[]): boolean {
  if (required.length === 0) return false;
  const kindOf = new Map(items.map((i) => [i.id, i.kind]));
  const skills: RequiredItem[] = [];
  const technologies: RequiredItem[] = [];
  for (const r of required) {
    const kind = kindOf.get(r.itemId);
    if (kind === "skill") skills.push(r);
    else if (kind === "technology") technologies.push(r);
    else return false;
  }
  if (!skills.every((r) => levelOf(employee, r.itemId) >= r.minimum)) return false;
  return technologies.length === 0 || technologies.some((r) => levelOf(employee, r.itemId) >= r.minimum);
}

export interface RankedEmployee {
  id: number;
  name: string;
  /** The sum of the levels in the required skills plus the highest level among the required technologies. */
  score: number;
  /** The level in each required item, for showing next to the name. */
  levels: { itemId: number; level: number }[];
}

/** The pick list: active employees who qualify, best score first, then by name (spec/09, rule 5). */
export function rankEmployees(employees: EmployeeSkills[], items: Item[], required: RequiredItem[]): RankedEmployee[] {
  const kindOf = new Map(items.map((i) => [i.id, i.kind]));
  return employees
    .filter((e) => e.active && qualifies(e, items, required))
    .map((e) => {
      const skillSum = required.filter((r) => kindOf.get(r.itemId) === "skill").reduce((sum, r) => sum + levelOf(e, r.itemId), 0);
      const bestTechnology = Math.max(0, ...required.filter((r) => kindOf.get(r.itemId) === "technology").map((r) => levelOf(e, r.itemId)));
      return {
        id: e.id,
        name: e.name,
        score: skillSum + bestTechnology,
        levels: required.map((r) => ({ itemId: r.itemId, level: levelOf(e, r.itemId) })),
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** An employee's highest items, highest level first, ties by name (spec/09, Employee list). */
export function topItems(employee: EmployeeSkills, items: Item[], count: number): (Item & { level: number })[] {
  return items
    .map((i) => ({ ...i, level: levelOf(employee, i.id) }))
    .filter((i) => i.level > 0)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
    .slice(0, count);
}
