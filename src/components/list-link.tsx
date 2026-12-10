"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import {
  LIST_MEMORY_COOKIE,
  LIST_MEMORY_MAX_AGE_SECONDS,
  parseListMemory,
  REMEMBERED_LISTS,
  rememberedHref,
  serializeListMemory,
  type ListMemory,
  type RememberedList,
} from "@/lib/list-memory";

/** The acting user is in an httpOnly cookie, so the server puts its id on the page for the links to use. */
export const ACTING_USER_KEY = "actingUser";

export function readListMemory(): ListMemory {
  const found = document.cookie.match(new RegExp(`(?:^|; )${LIST_MEMORY_COOKIE}=([^;]*)`));
  return parseListMemory(found?.[1]);
}

export function writeListMemory(memory: ListMemory): void {
  document.cookie = `${LIST_MEMORY_COOKIE}=${serializeListMemory(memory)}; path=/; max-age=${LIST_MEMORY_MAX_AGE_SECONDS}; samesite=lax`;
}

const actingUser = (): number | null => {
  const id = Number(document.documentElement.dataset[ACTING_USER_KEY]);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * A link to a list (spec/03, Remembered lists). Its address is the plain path, which means the defaults, so
 * opening it in a new tab or by a shared link works as before. A normal click opens the list the way this user
 * left it.
 */
export function ListLink({ list, className, children, "aria-current": current }: { list: RememberedList; className?: string; children: ReactNode; "aria-current"?: "page" }) {
  const router = useRouter();

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = rememberedHref(readListMemory(), actingUser(), list);
    if (href === REMEMBERED_LISTS[list]) return;
    event.preventDefault();
    router.push(href);
  }

  return (
    <Link href={REMEMBERED_LISTS[list]} onClick={open} aria-current={current} className={className}>
      {children}
    </Link>
  );
}
