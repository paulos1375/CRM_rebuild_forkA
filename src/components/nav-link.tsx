"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import type { RememberedList } from "@/lib/list-memory";
import { cn } from "@/lib/utils";
import { ListLink } from "./list-link";

interface Props {
  href: string;
  /** A list that opens the way it was left (spec/03, Remembered lists). */
  list?: RememberedList;
  className?: string;
  children: ReactNode;
}

/**
 * A header link that marks the page the user is on with aria-current, which the theme styles with the
 * accent. The path is only known per request, so the marked link streams in; until then it is a plain link.
 */
export function NavLink(props: Props) {
  return (
    <Suspense fallback={<PlainLink {...props} />}>
      <CurrentAwareLink {...props} />
    </Suspense>
  );
}

function PlainLink({ href, list, className, children, current }: Props & { current?: boolean }) {
  const classes = cn("font-medium", className);
  if (list) {
    return (
      <ListLink list={list} aria-current={current ? "page" : undefined} className={classes}>
        {children}
      </ListLink>
    );
  }
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={classes}>
      {children}
    </Link>
  );
}

function CurrentAwareLink(props: Props) {
  const pathname = usePathname();
  return <PlainLink {...props} current={pathname === props.href || pathname.startsWith(`${props.href}/`)} />;
}
