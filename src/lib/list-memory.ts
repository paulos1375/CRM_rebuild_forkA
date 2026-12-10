// Lists open the way they were left (spec/03, Remembered lists). The address of a list holds its view and
// filters; the last one is kept in a cookie per user, and the header and the "Back to" links open it.
// Pure functions. The cookie is client-readable on purpose, like the appearance, and holds no personal data.

export const LIST_MEMORY_COOKIE = "crm_list_state";
export const LIST_MEMORY_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** The lists that are remembered, with their paths. */
export const REMEMBERED_LISTS = {
  opportunities: "/opportunities",
  companies: "/companies",
  contacts: "/contacts",
  projects: "/projects",
  processes: "/processes",
  tasks: "/tasks",
} as const;
export type RememberedList = keyof typeof REMEMBERED_LISTS;

/** The remembered query of each list, by user id. */
export type ListMemory = Record<string, Partial<Record<RememberedList, string>>>;

const MAX_QUERY_LENGTH = 300;
const MAX_COOKIE_LENGTH = 3500; // browsers allow about 4,000 characters per cookie
/** What a query made by URLSearchParams can contain. Anything else is not ours and is ignored. */
const SAFE_QUERY = /^[A-Za-z0-9_=&%.+,~*!'()-]*$/;
const USER_KEY = /^[1-9]\d{0,9}$/;

const isList = (key: string): key is RememberedList => Object.hasOwn(REMEMBERED_LISTS, key);

/** Reads the cookie value. A damaged or edited value gives less memory, never an error. */
export function parseListMemory(raw: string | null | undefined): ListMemory {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const memory: ListMemory = {};
  for (const [userId, lists] of Object.entries(data)) {
    if (!USER_KEY.test(userId) || typeof lists !== "object" || lists === null || Array.isArray(lists)) continue;
    const kept: Partial<Record<RememberedList, string>> = {};
    for (const [list, query] of Object.entries(lists)) {
      if (isList(list) && typeof query === "string" && query.length > 0 && query.length <= MAX_QUERY_LENGTH && SAFE_QUERY.test(query)) kept[list] = query;
    }
    if (Object.keys(kept).length > 0) memory[userId] = kept;
  }
  return memory;
}

export const serializeListMemory = (memory: ListMemory): string => encodeURIComponent(JSON.stringify(memory));

/** What to keep of the address of a list: everything but the page number, which always starts at the first page. */
export function queryToRemember(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("page");
  return params.toString();
}

/**
 * The memory after a list was shown with this address. An address without choices clears the list, so
 * going back to the defaults is remembered too. The cookie stays small: if it would grow too large, the
 * memory of the longest-unused other users is dropped first, and a query that still does not fit is not kept.
 */
export function rememberList(memory: ListMemory, userId: number, list: RememberedList, search: string): ListMemory {
  const query = queryToRemember(search);
  const key = String(userId);
  const next: ListMemory = {};
  for (const [id, lists] of Object.entries(memory)) if (id !== key) next[id] = { ...lists };
  const mine = { ...memory[key] };
  if (query === "") delete mine[list];
  else if (query.length <= MAX_QUERY_LENGTH && SAFE_QUERY.test(query)) mine[list] = query;
  else return memory;
  // This user goes last: object order is the order of use, oldest first.
  if (Object.keys(mine).length > 0) next[key] = mine;
  for (const id of Object.keys(next)) {
    if (serializeListMemory(next).length <= MAX_COOKIE_LENGTH) break;
    if (id !== key) delete next[id];
  }
  return serializeListMemory(next).length <= MAX_COOKIE_LENGTH ? next : memory;
}

/** Where a header or "Back to" link of a list goes for this user: the remembered state, or the plain path. */
export function rememberedHref(memory: ListMemory, userId: number | null, list: RememberedList): string {
  const path = REMEMBERED_LISTS[list];
  const query = userId === null ? undefined : memory[String(userId)]?.[list];
  return query ? `${path}?${query}` : path;
}
