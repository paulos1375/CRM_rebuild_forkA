import "server-only";
import { getProcessState, getProcessTask } from "./data/processes";
import { getProjectOfOpportunity } from "./data/projects";
import { getStaffingView, type StaffingView } from "./data/staffing-view";
import { widgetOfTemplateTask, type TaskWidget } from "./domain/processes";

/** What the widget of a task shows, read when its screen opens and again after each change (spec/12 rule 4). */
export type WidgetData =
  | { widget: "delivery_dates"; start: string; end: string }
  | { widget: Exclude<TaskWidget, "delivery_dates">; staffing: StaffingView };

export type WidgetLoad = { ok: true; data: WidgetData } | { ok: false; code: "task_not_found" | "not_found" | "no_widget" | "needs_project" };

/** The data of the widget of a task: the dates of its project, or its role needs. A widget edits the real data. */
export async function loadWidgetData(taskId: number): Promise<WidgetLoad> {
  const found = await getProcessTask(taskId);
  if (!found) return { ok: false, code: "task_not_found" };
  const widget = widgetOfTemplateTask(found.templateKey);
  if (!widget) return { ok: false, code: "no_widget" };
  const process = await getProcessState(found.processId);
  if (!process) return { ok: false, code: "not_found" };
  const project = await getProjectOfOpportunity(process.opportunityId);
  if (!project) return { ok: false, code: "needs_project" };
  if (widget === "delivery_dates") return { ok: true, data: { widget, start: project.startDate, end: project.endDate } };
  return { ok: true, data: { widget, staffing: await getStaffingView(project) } };
}
