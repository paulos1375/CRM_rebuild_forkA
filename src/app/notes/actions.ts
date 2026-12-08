"use server";

import { revalidatePath } from "next/cache";
import { deleteNoteById, insertNote, updateNoteText } from "@/lib/data/opportunity-writes";
import type { RecordKind } from "@/lib/data/timeline";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import type { FieldError } from "@/lib/domain/validation";
import { isId } from "@/lib/domain/ids";
import { cleanNoteText } from "@/lib/domain/notes";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

export type NoteResult = { status: "ok" } | { status: "error"; message?: string; errors?: FieldError[] };

const KINDS: readonly string[] = ["company", "contact", "opportunity"];
const failed = (message: string): NoteResult => ({ status: "error", message });

function done(): NoteResult {
  revalidatePath("/", "layout");
  return { status: "ok" };
}

async function currentUserId(): Promise<number> {
  const users = await getUsers();
  return (await getCurrentUser(users)).id;
}

/** The note text, or the result to return when it is missing or longer than 5,000 characters. */
function clean(raw: unknown): { value: string } | { refused: NoteResult } {
  const result = cleanNoteText(raw);
  if (result.ok) return { value: result.value };
  return { refused: { status: "error", errors: [{ field: "text", code: result.code }] } };
}

/** A note can be added to any company, contact or opportunity at any time (spec/03). */
export async function addNote(kind: string, recordId: number, raw: unknown): Promise<NoteResult> {
  try {
    if (!KINDS.includes(kind) || !isId(recordId)) return failed(text.errors.invalid);
    const cleaned = clean(raw);
    if ("refused" in cleaned) return cleaned.refused;
    const result = await insertNote({ kind: kind as RecordKind, id: recordId }, cleaned.value, await currentUserId());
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
    const cleaned = clean(raw);
    if ("refused" in cleaned) return cleaned.refused;
    return (await updateNoteText(noteId, cleaned.value, await currentUserId())) ? done() : failed(text.errors.notAllowed);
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
