"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  href: string;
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

function PlainLink({ href, className, children, current }: Props & { current?: boolean }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={cn("font-medium", className)}>
      {children}
    </Link>
  );
}

function CurrentAwareLink(props: Props) {
  const pathname = usePathname();
  return <PlainLink {...props} current={pathname === props.href || pathname.startsWith(`${props.href}/`)} />;
}
