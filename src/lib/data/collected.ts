import "server-only";
import { collectedSteps, nextOpenTask, type CollectedStep } from "../domain/process-focus";
import type { ProjectRow } from "../domain/project-views";
import { describeRequirements } from "../domain/staffing";
import { supabaseServer } from "../supabase/server";
import type { ProcessDetail } from "./process-lists";
import { getEmployeeRows, getItemRows } from "./skills";
import { getRoleNeeds } from "./staffing";

/**
 * What the process has collected so far (spec/12 rule 13): the invoicing details of the company, the
 * dates, lead, role needs and employees of the project, and the answers saved on the tasks.
 */
export async function getCollectedSteps(detail: ProcessDetail, project: ProjectRow | null): Promise<CollectedStep[]> {
  const [company, roleNeeds, items, employees] = await Promise.all([
    supabaseServer().from("companies").select("invoice_email, customer_reference, payment_term_days").eq("id", detail.company.id).maybeSingle(),
    project ? getRoleNeeds(project.id) : Promise.resolve([]),
    project ? getItemRows() : Promise.resolve([]),
    project ? getEmployeeRows() : Promise.resolve([]),
  ]);
  if (company.error) throw new Error(company.error.message);
  const row = company.data;
  const current = detail.status === "running" ? nextOpenTask(detail.tasks, detail.stage) : null;
  return collectedSteps({
    tasks: detail.tasks,
    company: { invoiceEmail: row?.invoice_email ?? null, customerReference: row?.customer_reference ?? null, paymentTermDays: row?.payment_term_days ?? null },
    project: project ? { startDate: project.startDate, endDate: project.endDate, leadName: project.leadName } : null,
    roleNeeds: roleNeeds.map((need) => ({
      description: describeRequirements(items, need.items),
      fte: need.fte,
      employeeName: employees.find((e) => e.id === need.employeeId)?.name ?? null,
    })),
    currentTaskId: current?.id ?? null,
  });
}
