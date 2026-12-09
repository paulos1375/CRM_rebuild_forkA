import { Suspense } from "react";
import { EmployeeList } from "@/components/employees/employee-list";
import { getEmployeeRows, getItemRows } from "@/lib/data/skills";
import { text } from "@/lib/text";

export default function EmployeesPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{text.employeeList.title}</h1>
        <p className="text-sm text-muted-foreground">{text.employeeList.description}</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.employeeList.loading}</p>}>
        <Employees />
      </Suspense>
    </main>
  );
}

async function Employees() {
  const [employees, items] = await Promise.all([getEmployeeRows(), getItemRows()]);
  return <EmployeeList employees={employees} items={items} />;
}
