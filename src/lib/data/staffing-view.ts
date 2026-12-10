import "server-only";
import type { ItemChoice, RoleNeedView } from "@/components/project/role-needs-card";
import type { ProjectRow } from "../domain/project-views";
import { rankEmployees } from "../domain/skills";
import { describeRequirements, peakLoad, roleNeedWarnings } from "../domain/staffing";
import { formatDate } from "../format";
import { getEmployeeRows, getItemRows } from "./skills";
import { getBookings, getRoleNeeds } from "./staffing";

export interface StaffingView {
  projectId: number;
  needs: RoleNeedView[];
  items: ItemChoice[];
  /** Role needs only change while the project is active (spec/11). */
  editable: boolean;
  /** "1 Jan 2027 to 30 Jun 2027" */
  period: string;
}

/**
 * Everything the Roles needed card shows for a project: its role needs with warnings and the pick list
 * of each. Used by the project page and by the staffing widgets of the process tasks.
 */
export async function getStaffingView(project: ProjectRow): Promise<StaffingView> {
  const [roleNeeds, itemRows, employees, bookings] = await Promise.all([getRoleNeeds(project.id), getItemRows(), getEmployeeRows(), getBookings()]);
  const window = { start: project.startDate, end: project.endDate };
  const itemName = new Map(itemRows.map((i) => [i.id, i.name]));
  const needs: RoleNeedView[] = roleNeeds.map((need) => {
    const employee = employees.find((e) => e.id === need.employeeId) ?? null;
    return {
      id: need.id,
      fte: need.fte,
      items: need.items,
      description: describeRequirements(itemRows, need.items),
      employeeId: need.employeeId,
      employeeName: employee?.name ?? null,
      employeePictureKey: employee?.pictureKey ?? null,
      warnings: roleNeedWarnings({ roleNeedId: need.id, items: itemRows, required: need.items, employee, window, bookings }),
      candidates: rankEmployees(employees, itemRows, need.items).map((c) => ({
        id: c.id,
        name: c.name,
        pictureKey: employees.find((e) => e.id === c.id)?.pictureKey ?? null,
        booked: peakLoad(bookings.filter((b) => b.employeeId === c.id && b.roleNeedId !== need.id), window),
        levels: c.levels.map((l) => ({ name: itemName.get(l.itemId) ?? "?", level: l.level })),
      })),
    };
  });
  return {
    projectId: project.id,
    needs,
    items: itemRows.map((i) => ({ id: i.id, name: i.name, kind: i.kind, active: i.active })),
    editable: project.status === "active",
    period: `${formatDate(project.startDate)} to ${formatDate(project.endDate)}`,
  };
}
