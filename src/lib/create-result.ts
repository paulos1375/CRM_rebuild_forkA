import type { FieldError } from "./domain/validation";

/** What a create action answers: the id of the new record, or what went wrong. */
export type CreateResult =
  | { status: "ok"; id: number }
  | { status: "error"; message?: string; errors?: FieldError[] };
