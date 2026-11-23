"use server";

import { revalidatePath } from "next/cache";
import { deleteNoteById, insertNote, updateNoteText } from "@/lib/data/opportunity-writes";
import type { RecordKind } from "@/lib/data/timeline";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import type { FieldError } from "@/lib/domain/validation";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

export type NoteResult = { status: "ok" } | { status: "error"; message?: string; errors?: FieldError[] };

const KINDS: readonly string[] = ["company", "contact", "opportunity"];
const failed = (message: string): NoteResult => ({ status: "error", message });
const needsText: NoteResult = { status: "error", errors: [{ field: "text", code: "required" }] };

function done(): NoteResult {
  revalidatePath("/", "layout");
  return { status: "ok" };
}

async function currentUserId(): Promise<number> {
  const users = await getUsers();
  return (await getCurrentUser(users)).id;
}

function clean(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
}

/** A note can be added to any company, contact or opportunity at any time (spec/03). */
export async function addNote(kind: string, recordId: number, raw: unknown): Promise<NoteResult> {
  try {
    if (!KINDS.includes(kind) || !isId(recordId)) return failed(text.errors.invalid);
    const value = clean(raw);
    if (value === null) return needsText;
    const result = await insertNote({ kind: kind as RecordKind, id: recordId }, value, await currentUserId());
    return result.ok ? done() : failed(text.errors.saveFailed);
  } catch (error) {
    logActionError("addNote", error);
    return failed(text.errors.saveFailed);
  }
}

/** Only the author can change a note. */
export async function editNote(noteId: number, raw: unknown): Promise<NoteResult> {
  try {
    if (!isId(noteId)) return failed(text.errors.invalid);
    const value = clean(raw);
    if (value === null) return needsText;
    return (await updateNoteText(noteId, value, await currentUserId())) ? done() : failed(text.errors.notAllowed);
  } catch (error) {
    logActionError("editNote", error);
    return failed(text.errors.saveFailed);
  }
}

export async function deleteNote(noteId: number): Promise<NoteResult> {
  try {
    if (!isId(noteId)) return failed(text.errors.invalid);
    return (await deleteNoteById(noteId, await currentUserId())) ? done() : failed(text.errors.notAllowed);
  } catch (error) {
    logActionError("deleteNote", error);
    return failed(text.errors.saveFailed);
  }
}
