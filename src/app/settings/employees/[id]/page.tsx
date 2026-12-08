import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmployeeEditor } from "@/components/settings/employee-editor";
import { getEmployee, getItemRows } from "@/lib/data/skills";
import { text } from "@/lib/text";

export default function EmployeePage({ params }: PageProps<"/settings/employees/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {text.employeePage.back}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.employeePage.loading}</p>}>
        <EmployeeContent params={params} />
      </Suspense>
    </main>
  );
}

async function EmployeeContent({ params }: { params: PageProps<"/settings/employees/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [employee, items] = await Promise.all([getEmployee(id), getItemRows()]);
  if (!employee) notFound();
  return <EmployeeEditor employee={employee} items={items} />;
}
