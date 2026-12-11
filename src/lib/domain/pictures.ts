// Employee pictures (spec/14): what is accepted, the initials circle and where a picture is served from.
// Pure functions.

/** The largest file a user can upload (spec/14 rule 2). */
export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

export type PictureKind = "jpeg" | "png" | "webp";

/** The kind of image a file really is, from its first bytes, not from its name. Null for anything else. */
export function sniffPictureKind(bytes: Uint8Array): PictureKind | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "jpeg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => at(i) === b)) return "png";
  // WebP is "RIFF", four size bytes, then "WEBP".
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export type PictureError = "empty" | "too_large" | "unsupported";

/** Whether an uploaded file may be used: not empty, at most 2 MB, and a JPEG, PNG or WebP by its content. */
export function checkPicture(bytes: Uint8Array): { ok: true; kind: PictureKind } | { ok: false; code: PictureError } {
  if (bytes.length === 0) return { ok: false, code: "empty" };
  if (bytes.length > MAX_PICTURE_BYTES) return { ok: false, code: "too_large" };
  const kind = sniffPictureKind(bytes);
  return kind ? { ok: true, kind } : { ok: false, code: "unsupported" };
}

/**
 * The initials of the initials circle (spec/14 rule 4): the first letter of the first and of the last word of
 * the name, in capitals, or one letter for a single word.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letter = (w: string) => Array.from(w)[0].toLocaleUpperCase("en");
  return words.length === 1 ? letter(words[0]) : letter(words[0]) + letter(words[words.length - 1]);
}

/** The address a picture is served from. The key is part of it, so a new picture is a new address. */
export function pictureUrl(employeeId: number, pictureKey: string): string {
  return `/employees/${employeeId}/picture?v=${encodeURIComponent(pictureKey)}`;
}
