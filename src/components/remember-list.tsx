"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { rememberList, serializeListMemory, type RememberedList } from "@/lib/list-memory";
import { ACTING_USER_KEY, readListMemory, writeListMemory } from "./list-link";

/** Tells the links which user is acting. The id comes from the server, because the cookie it is in is httpOnly. */
export function ActingUserMarker({ userId }: { userId: number }) {
  useEffect(() => {
    document.documentElement.dataset[ACTING_USER_KEY] = String(userId);
  }, [userId]);
  return null;
}

function Remember({ list, userId }: { list: RememberedList; userId: number }) {
  const search = useSearchParams().toString();
  useEffect(() => {
    document.documentElement.dataset[ACTING_USER_KEY] = String(userId);
    const before = readListMemory();
    const after = rememberList(before, userId, list, search);
    if (serializeListMemory(after) !== serializeListMemory(before)) writeListMemory(after);
  }, [list, userId, search]);
  return null;
}

/** Put on a list page: keeps its view and filters, as they are in the address, for the next visit of this user (spec/03). */
export function RememberList(props: { list: RememberedList; userId: number }) {
  return (
    <Suspense fallback={null}>
      <Remember {...props} />
    </Suspense>
  );
}
