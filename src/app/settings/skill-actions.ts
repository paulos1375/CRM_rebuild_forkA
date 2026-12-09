"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult } from "@/app/action-support";
import { isId } from "@/lib/domain/ids";
import { isDuplicateItemName, isValidLevel, sanitizeItemName } from "@/lib/domain/skills";
import {
  getItemNames,
  getItemState,
  insertEmployee,
  insertItem,
  renameEmployee,
  renameItem,
  setEmployeeActive,
  setItemActive,
  setLevel,
} from "@/lib/data/skills";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

// Server actions for skills, technologies, employees and their levels (spec/09, spec/08).

const duplicate: ActionResult = { status: "error", errors: [{ field: "name", code: "duplicate_item" }] };
const notFound: ActionResult = { status: "error", message: text.errors.notFound };
const saveFailed: ActionResult = { status: "error", message: text.errors.saveFailed };

const refreshed = (): ActionResult => {
  revalidatePath("/", "layout");
  return { status: "ok" };
};

/** Adds a skill or a technology. It starts active, and its kind is fixed from now on. */
export async function addItem(name: unknown, kind: unknown): Promise<ActionResult> {
  try {
    if (kind !== "skill" && kind !== "technology") return { status: "error", message: text.errors.invalid };
    const clean = sanitizeItemName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    if (isDuplicateItemName(clean.value, await getItemNames())) return duplicate;
    if ((await insertItem(clean.value, kind)) === "duplicate") return duplicate;
    return refreshed();
  } catch (error) {
    logActionError("addItem", error);
    return saveFailed;
  }
}

export async function renameItemAction(id: unknown, name: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    const clean = sanitizeItemName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    if (isDuplicateItemName(clean.value, await getItemNames(), id)) return duplicate;
    const result = await renameItem(id, clean.value);
    if (result === "duplicate") return duplicate;
    if (result === "missing") return notFound;
    return refreshed();
  } catch (error) {
    logActionError("renameItemAction", error);
    return saveFailed;
  }
}

/** Deactivates or reactivates an item. Employees keep their levels in a deactivated one. */
export async function setItemActiveAction(id: unknown, active: unknown): Promise<ActionResult> {
  try {
    if (!isId(id) || typeof active !== "boolean") return { status: "error", message: text.errors.invalid };
    if (!(await setItemActive(id, active))) return notFound;
    return refreshed();
  } catch (error) {
    logActionError("setItemActiveAction", error);
    return saveFailed;
  }
}

/** Adds an employee. The answer carries the new id, so the screen can open the employee page to add skills. */
export async function addEmployee(name: unknown): Promise<ActionResult | { status: "ok"; id: number }> {
  try {
    const clean = sanitizeItemName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    const id = await insertEmployee(clean.value);
    revalidatePath("/", "layout");
    return { status: "ok", id };
  } catch (error) {
    logActionError("addEmployee", error);
    return saveFailed;
  }
}

export async function renameEmployeeAction(id: unknown, name: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    const clean = sanitizeItemName(name);
    if (!clean.ok) return { status: "error", errors: [{ field: "name", code: clean.code }] };
    if (!(await renameEmployee(id, clean.value))) return notFound;
    return refreshed();
  } catch (error) {
    logActionError("renameEmployeeAction", error);
    return saveFailed;
  }
}

/** Deactivates an employee: they keep their levels and can no longer be picked (spec/08, Employee). */
export async function deactivateEmployeeAction(id: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return { status: "error", message: text.errors.invalid };
    if (!(await setEmployeeActive(id, false))) return notFound;
    return refreshed();
  } catch (error) {
    logActionError("deactivateEmployeeAction", error);
    return saveFailed;
  }
}

/**
 * Sets an employee's level in an item. 0 removes it, 1 to 4 sets it (spec/09, rule 1 and 2).
 * An item can only be added while it is active; the level of an item the employee already has
 * can always be changed or removed.
 */
export async function setEmployeeLevelAction(employeeId: unknown, itemId: unknown, level: unknown): Promise<ActionResult> {
  try {
    if (!isId(employeeId) || !isId(itemId) || !isValidLevel(level)) return { status: "error", message: text.errors.invalid };
    const state = await getItemState(employeeId, itemId);
    if (!state.itemExists) return notFound;
    if (level > 0 && !state.hasLevel && !state.itemActive) {
      return { status: "error", errors: [{ field: "item", code: "inactive_item" }] };
    }
    if ((await setLevel(employeeId, itemId, level)) === "missing") return notFound;
    return refreshed();
  } catch (error) {
    logActionError("setEmployeeLevelAction", error);
    return saveFailed;
  }
}
