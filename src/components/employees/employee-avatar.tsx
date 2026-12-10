"use client";

import { useEffect, useRef, useState } from "react";
import { initialsOf, pictureUrl } from "@/lib/domain/pictures";
import { cn } from "@/lib/utils";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE: Record<AvatarSize, string> = {
  xs: "size-5 text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
  xl: "size-24 text-2xl",
};

/**
 * The picture of an employee as a circle (spec/14 rules 3 and 4): the picture with the middle of it used, or a
 * neutral circle with the initials when there is none or it cannot be loaded (rule 10). Colour is not used for
 * decoration. Pass `named` when the name is written next to it, so a screen reader does not read it twice.
 */
export function EmployeeAvatar({
  id,
  name,
  pictureKey,
  size = "md",
  named = false,
  className,
}: {
  id: number;
  name: string;
  pictureKey: string | null;
  size?: AvatarSize;
  named?: boolean;
  className?: string;
}) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);
  // A picture that failed before the page was interactive has already reported its error to nobody.
  useEffect(() => {
    const el = image.current;
    if (el && el.complete && el.naturalWidth === 0 && pictureKey !== null) setFailedKey(pictureKey);
  }, [pictureKey]);
  const showPicture = pictureKey !== null && failedKey !== pictureKey;
  return (
    <span
      className={cn("relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full border bg-muted font-medium text-muted-foreground", SIZE[size], className)}
      {...(named ? { "aria-hidden": true } : { role: "img", "aria-label": name })}
    >
      {showPicture ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own route, already a small square WebP
        <img ref={image} src={pictureUrl(id, pictureKey)} alt="" loading="lazy" decoding="async" className="size-full object-cover" onError={() => setFailedKey(pictureKey)} />
      ) : (
        <span aria-hidden>{initialsOf(name)}</span>
      )}
    </span>
  );
}
