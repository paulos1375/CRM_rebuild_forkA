"use client";

import { useState } from "react";
import { logoDomain, logoInitial, logoUrl } from "@/lib/logo";
import { cn } from "@/lib/utils";
import { useLogoToken } from "./logo-context";

interface LogoProps {
  name: string;
  website: string | null;
  /** Display size in pixels: 24 in lists, cards and dialogs, 40 in a page header (spec/05). */
  size?: 24 | 40;
  className?: string;
}

/**
 * A company's logo, found from its website domain with Logo.dev (spec/04, Company logos).
 * Shows a neutral square with the first letter of the name when there is no domain, no key,
 * no logo for the domain, or the service cannot be reached. It never shows a broken image.
 * Decorative: the name is always next to it.
 */
export function CompanyLogo({ name, website, size = 24, className }: LogoProps) {
  const token = useLogoToken();
  const domain = logoDomain(website);
  // Twice the display size, so the logo is sharp on high-density screens.
  const url = token && domain ? logoUrl(domain, token, size * 2) : null;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const style = { width: size, height: size };

  if (url && failedUrl !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small external image, nothing for next/image to optimise
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        // A logo inside a draggable board card must not start its own image drag.
        draggable={false}
        // No referrer: the address of this app is not shared with the service (spec/04).
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(url)}
        // The image is in the server-rendered HTML, so it can fail before React listens for the
        // error. A finished image with no width has already failed.
        ref={(img) => {
          if (img && img.complete && img.naturalWidth === 0) setFailedUrl(url);
        }}
        style={style}
        className={cn("shrink-0 rounded-md border bg-white object-contain", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: size * 0.45 }}
      className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-md border bg-muted font-medium text-muted-foreground", className)}
    >
      {logoInitial(name)}
    </span>
  );
}

/** The logo and the company name side by side, the name truncating when it is long. */
export function CompanyName({
  name,
  website,
  size = 24,
  className,
}: LogoProps & { className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <CompanyLogo name={name} website={website} size={size} />
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}

/**
 * An option of a select: plain text, or the logo and name of a company when the option carries
 * a website (null means a company without one). Options without the key, such as "No company",
 * stay plain.
 */
export function OptionLabel({ label, website }: { label: string; website?: string | null }) {
  return website === undefined ? <>{label}</> : <CompanyName name={label} website={website} />;
}

/** True when any option carries a website, so the select should show logos. */
export function hasLogos(options: { website?: string | null }[]): boolean {
  return options.some((o) => o.website !== undefined);
}
