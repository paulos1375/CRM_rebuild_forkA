import Link from "next/link";
import { teamStrip, type TeamMember } from "@/lib/domain/team";
import { text } from "@/lib/text";
import { EmployeeAvatar, type AvatarSize } from "./employee-avatar";

/**
 * The team of a project as a row of round pictures next to each other (spec/14 rules 6 and 7). Each picture shows
 * the name on hover and on keyboard focus and opens the employee. More than 8 end in a "+N" circle. A project with
 * nobody picked shows nothing.
 */
export function TeamStrip({ team, size = "md", moreHref }: { team: TeamMember[]; size?: AvatarSize; moreHref?: string }) {
  if (team.length === 0) return null;
  const { shown, more } = teamStrip(team);
  const sizeClass = { xs: "size-5", sm: "size-6", md: "size-8", lg: "size-10", xl: "size-24" }[size];
  return (
    <ul aria-label={text.team.label} className="flex flex-wrap items-center gap-1.5">
      {shown.map((member) => (
        <li key={member.id} className="group relative">
          <Link
            href={`/employees/${member.id}`}
            aria-label={member.active ? member.name : `${member.name} (${text.team.inactive})`}
            className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <EmployeeAvatar id={member.id} name={member.name} pictureKey={member.pictureKey} size={size} named className={member.active ? undefined : "opacity-60"} />
          </Link>
          <span
            role="presentation"
            className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-focus-within:block group-hover:block"
          >
            {member.name}
            {!member.active && <> &middot; {text.team.inactive}</>}
          </span>
        </li>
      ))}
      {more > 0 && (
        <li>
          {moreHref ? (
            <Link href={moreHref} aria-label={text.team.more(more)} className={`inline-flex items-center justify-center rounded-full border bg-muted text-xs font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring ${sizeClass}`}>
              +{more}
            </Link>
          ) : (
            <span aria-label={text.team.more(more)} className={`inline-flex items-center justify-center rounded-full border bg-muted text-xs font-medium text-muted-foreground ${sizeClass}`}>
              +{more}
            </span>
          )}
        </li>
      )}
    </ul>
  );
}
