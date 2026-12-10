import { revalidatePath } from "next/cache";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import type { GateField } from "@/lib/domain/types";
import type { FieldError } from "@/lib/domain/validation";

// Shared by the server actions. Not a "use server" file, so it can export types and plain helpers.

export type ActionResult =
  | { status: "ok" }
  | { status: "error"; message?: string; errors?: FieldError[] }
  | { status: "needs_input"; missing: GateField[] }
  /** A stage move that needs the user's yes first, with what it will do (spec/11 rule 5). */
  | { status: "needs_confirmation"; message: string };

export const failed = (message: string): ActionResult => ({ status: "error", message });
export const fieldErrors = (errors: FieldError[]): ActionResult => ({ status: "error", errors });

export function done(): ActionResult {
  revalidatePath("/", "layout");
  return { status: "ok" };
}

export async function whoIsActing() {
  const users = await getUsers();
  return { users, current: await getCurrentUser(users) };
}
