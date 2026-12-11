import "server-only";
import { supabaseServer } from "../supabase/server";
import type { EmployeeSkills, Item, ItemKind } from "../domain/skills";
import { fetchAll } from "./fetch-all";

// Skills, technologies, employees and their levels (spec/09). Item names are unique through
// a database index, which is the backstop when two people add the same name at once.
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

export interface ItemRow extends Item {
  active: boolean;
  /** How many employees have it at level 1 or higher. */
  used_by: number;
}

/** Every item, active ones first, then by name, with the number of employees who have it. */
export async function getItemRows(): Promise<ItemRow[]> {
  const db = supabaseServer();
  const [items, levels] = await Promise.all([
    db.from("items").select("id, name, kind, active").limit(1000),
    fetchAll<{ item_id: number }>((from, to) => db.from("employee_levels").select("item_id").range(from, to)),
  ]);
  if (items.error) throw new Error(items.error.message);
  const counts = new Map<number, number>();
  for (const l of levels) counts.set(l.item_id, (counts.get(l.item_id) ?? 0) + 1);
  return items.data
    .map((i) => ({ id: i.id as number, name: i.name as string, kind: i.kind as ItemKind, active: i.active as boolean, used_by: counts.get(i.id as number) ?? 0 }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** Every item's id and name, active or not, for the duplicate check. */
export async function getItemNames(): Promise<{ id: number; name: string }[]> {
  const { data, error } = await supabaseServer().from("items").select("id, name").limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

/** Returns "duplicate" when an item with this name already exists. */
export async function insertItem(name: string, kind: ItemKind): Promise<"ok" | "duplicate"> {
  const { error } = await supabaseServer().from("items").insert({ name, kind });
  if (error?.code === UNIQUE_VIOLATION) return "duplicate";
  if (error) throw new Error(error.message);
  return "ok";
}

/** Returns "missing" when the item does not exist and "duplicate" when another one has this name. */
export async function renameItem(id: number, name: string): Promise<"ok" | "missing" | "duplicate"> {
  const { data, error } = await supabaseServer().from("items").update({ name }).eq("id", id).select("id");
  if (error?.code === UNIQUE_VIOLATION) return "duplicate";
  if (error) throw new Error(error.message);
  return data.length > 0 ? "ok" : "missing";
}

/** Returns false when the item does not exist. Employees keep their levels in a deactivated item. */
export async function setItemActive(id: number, active: boolean): Promise<boolean> {
  const { data, error } = await supabaseServer().from("items").update({ active }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}


type LevelRow = { employee_id: number; item_id: number; level: number };

const toSkills = (e: { id: number; name: string; active: boolean; picture_key: string | null }, levels: LevelRow[]): EmployeeSkills => ({
  id: e.id,
  name: e.name,
  active: e.active,
  pictureKey: e.picture_key,
  levels: Object.fromEntries(levels.filter((l) => l.employee_id === e.id).map((l) => [l.item_id, l.level])),
});

/** Every employee with their levels, active ones first, then by name. */
export async function getEmployeeRows(): Promise<EmployeeSkills[]> {
  const db = supabaseServer();
  const [employees, levels] = await Promise.all([
    db.from("employees").select("id, name, active, picture_key").limit(1000),
    fetchAll<LevelRow>((from, to) => db.from("employee_levels").select("employee_id, item_id, level").range(from, to)),
  ]);
  if (employees.error) throw new Error(employees.error.message);
  return employees.data
    .map((e) => toSkills(e as { id: number; name: string; active: boolean; picture_key: string | null }, levels))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** One employee with their levels, or null when there is none with this id. */
export async function getEmployee(id: number): Promise<EmployeeSkills | null> {
  const db = supabaseServer();
  const [employee, levels] = await Promise.all([
    db.from("employees").select("id, name, active, picture_key").eq("id", id).maybeSingle(),
    db.from("employee_levels").select("employee_id, item_id, level").eq("employee_id", id).limit(1000),
  ]);
  if (employee.error) throw new Error(employee.error.message);
  if (levels.error) throw new Error(levels.error.message);
  if (!employee.data) return null;
  return toSkills(employee.data as { id: number; name: string; active: boolean; picture_key: string | null }, levels.data as LevelRow[]);
}

/** Adds an employee and returns their id, so the app can open their page to add skills. */
export async function insertEmployee(name: string): Promise<number> {
  const { data, error } = await supabaseServer().from("employees").insert({ name }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as number;
}

/** Returns false when the employee does not exist. */
export async function renameEmployee(id: number, name: string): Promise<boolean> {
  const { data, error } = await supabaseServer().from("employees").update({ name }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** Returns false when the employee does not exist. An inactive employee keeps their levels and cannot be picked. */
export async function setEmployeeActive(id: number, active: boolean): Promise<boolean> {
  const { data, error } = await supabaseServer().from("employees").update({ active }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** Whether the item exists and is active, and whether the employee already has a level in it. */
export async function getItemState(employeeId: number, itemId: number): Promise<{ itemExists: boolean; itemActive: boolean; hasLevel: boolean }> {
  const db = supabaseServer();
  const [item, level] = await Promise.all([
    db.from("items").select("active").eq("id", itemId).maybeSingle(),
    db.from("employee_levels").select("level").eq("employee_id", employeeId).eq("item_id", itemId).maybeSingle(),
  ]);
  if (item.error) throw new Error(item.error.message);
  if (level.error) throw new Error(level.error.message);
  return { itemExists: item.data !== null, itemActive: item.data?.active === true, hasLevel: level.data !== null };
}

/** Level 0 removes the row, 1 to 4 sets it. Returns "missing" when the employee or item does not exist. */
export async function setLevel(employeeId: number, itemId: number, level: number): Promise<"ok" | "missing"> {
  const db = supabaseServer();
  if (level === 0) {
    const { error } = await db.from("employee_levels").delete().eq("employee_id", employeeId).eq("item_id", itemId);
    if (error) throw new Error(error.message);
    return "ok";
  }
  const { error } = await db.from("employee_levels").upsert({ employee_id: employeeId, item_id: itemId, level }, { onConflict: "employee_id,item_id" });
  if (error?.code === FOREIGN_KEY_VIOLATION) return "missing";
  if (error) throw new Error(error.message);
  return "ok";
}
