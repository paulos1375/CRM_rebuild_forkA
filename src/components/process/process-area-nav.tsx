import Link from "next/link";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

/** The two areas of the processes: the overview of what runs, and the models they are designed from (spec/10). */
export function ProcessAreaNav({ current }: { current: "overview" | "models" }) {
  const a = text.process.areas;
  const items = [
    { key: "overview" as const, label: a.overview, href: "/processes" },
    { key: "models" as const, label: a.models, href: "/processes/models" },
  ];
  return (
    <nav aria-label={a.label} className="flex gap-4 text-sm">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={current === item.key ? "page" : undefined}
          className={cn("rounded-sm focus-visible:outline-2 focus-visible:outline-ring", current === item.key ? "font-medium underline underline-offset-4" : "text-muted-foreground hover:text-foreground")}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
