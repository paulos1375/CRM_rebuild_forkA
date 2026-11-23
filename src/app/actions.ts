"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isId } from "@/lib/domain/ids";
import { CURRENT_USER_COOKIE, getUsers } from "@/lib/data/users";

/** Switches the current user. It changes nothing else and needs no password (spec/03). */
export async function setCurrentUser(userId: number): Promise<void> {
  if (!isId(userId)) return;
  const users = await getUsers();
  if (!users.some((u) => u.id === userId)) return;
  (await cookies()).set(CURRENT_USER_COOKIE, String(userId), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    // Only the server reads it, so scripts on the page never need to. Secure on https, which is everywhere but local development.
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/", "layout");
}
