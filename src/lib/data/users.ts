import "server-only";
import { cookies } from "next/headers";
import { supabaseServer } from "../supabase/server";

export interface AppUser {
  id: number;
  name: string;
  initials: string;
}

/** The cookie that remembers who is acting (spec/03, User switcher). */
export const CURRENT_USER_COOKIE = "crm_user_id";

export async function getUsers(): Promise<AppUser[]> {
  const { data, error } = await supabaseServer()
    .from("app_users")
    .select("id, name, initials")
    .order("id");
  if (error) throw new Error(`Could not load users: ${error.message}`);
  return data as AppUser[];
}

/** The remembered user, or the first user of the seeded list on a first visit. */
export async function getCurrentUser(users: AppUser[]): Promise<AppUser> {
  const remembered = Number((await cookies()).get(CURRENT_USER_COOKIE)?.value);
  return users.find((u) => u.id === remembered) ?? users[0];
}
