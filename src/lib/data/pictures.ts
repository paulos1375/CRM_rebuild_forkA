import "server-only";
import { randomUUID } from "node:crypto";
import { logActionError } from "../log-error";
import { supabaseServer } from "../supabase/server";

// The pictures of employees (spec/14). The files are in a private bucket that only the server can reach, the key
// of the current one is on the employee. A new upload gets a new key, so an address is never reused.

const BUCKET = "employee-pictures";

const files = () => supabaseServer().storage.from(BUCKET);

async function currentKey(employeeId: number): Promise<{ exists: boolean; key: string | null }> {
  const { data, error } = await supabaseServer().from("employees").select("picture_key").eq("id", employeeId).maybeSingle();
  if (error) throw new Error(error.message);
  return { exists: data !== null, key: (data?.picture_key as string | null | undefined) ?? null };
}

/** Deleting the old file is cleanup: the picture is already replaced, so a failure is logged and not shown. */
async function discard(key: string | null): Promise<void> {
  if (key === null) return;
  const { error } = await files().remove([key]);
  if (error) logActionError("discardPicture", new Error(error.message));
}

/** Stores a picture as the picture of an employee and deletes the old file. Returns false when the employee does not exist. */
export async function replacePicture(employeeId: number, webp: Buffer): Promise<boolean> {
  const { exists, key: oldKey } = await currentKey(employeeId);
  if (!exists) return false;
  const key = `${employeeId}/${randomUUID()}.webp`;
  const uploaded = await files().upload(key, webp, { contentType: "image/webp", upsert: false });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const { data, error } = await supabaseServer().from("employees").update({ picture_key: key }).eq("id", employeeId).select("id");
  if (error || data.length === 0) {
    await discard(key);
    if (error) throw new Error(error.message);
    return false;
  }
  await discard(oldKey);
  return true;
}

/** Takes the picture of an employee away, file included. Returns false when the employee does not exist. */
export async function removePicture(employeeId: number): Promise<boolean> {
  const { exists, key } = await currentKey(employeeId);
  if (!exists) return false;
  const { error } = await supabaseServer().from("employees").update({ picture_key: null }).eq("id", employeeId);
  if (error) throw new Error(error.message);
  await discard(key);
  return true;
}

/** The stored picture of an employee, or null when there is none or it cannot be read. */
export async function readPicture(employeeId: number): Promise<Buffer | null> {
  const { key } = await currentKey(employeeId);
  if (key === null) return null;
  const { data, error } = await files().download(key);
  if (error || !data) {
    logActionError("readPicture", new Error(error?.message ?? "no data"));
    return null;
  }
  return Buffer.from(await data.arrayBuffer());
}
