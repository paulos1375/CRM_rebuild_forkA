import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmployeeProjects } from "@/components/employees/employee-projects";
import { EmployeeEditor } from "@/components/employees/employee-editor";
import { getEmployee, getItemRows } from "@/lib/data/skills";
import { getBookings, getEmployeeProjects } from "@/lib/data/staffing";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { overAllocated, peakLoad } from "@/lib/domain/staffing";
import { text } from "@/lib/text";

export default function EmployeePage({ params }: PageProps<"/employees/[id]">) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-xl space-y-6 px-6 py-6">
      <Link
        href="/employees"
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

async function EmployeeContent({ params }: { params: PageProps<"/employees/[id]">["params"] }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [employee, items, projects, bookings] = await Promise.all([getEmployee(id), getItemRows(), getEmployeeProjects(id), getBookings()]);
  if (!employee) notFound();
  const own = bookings.filter((b) => b.employeeId === id);
  const today = todayInAmsterdam();
  return (
    <div className="space-y-6">
      <EmployeeEditor employee={employee} items={items} />
      <EmployeeProjects
        projects={projects}
        items={items}
        bookedToday={peakLoad(own, { start: today, end: today })}
        overAllocated={overAllocated(own, id)}
      />
    </div>
  );
}
