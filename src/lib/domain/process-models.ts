// The diagram of a process type (spec/10, Process models and the process map). One shape serves both: the model
// is drawn from the template, the map from a running process, so the two cannot drift apart. Pure functions.
import { stepStatus, type StepStatus } from "./process-focus";
import {
  stagesOf,
  TEMPLATES,
  TRIGGER_STAGE,
  type KeyDate,
  type ProcessStage,
  type ProcessStatus,
  type ProcessType,
  type TaskStatus,
} from "./processes";
import type { IsoDate, Stage } from "./types";

export interface DiagramTask {
  /** The template key, null for a task a user added. */
  key: string | null;
  title: string;
  mandatory: boolean;
  /** The independent review of spec/10 rule 6. */
  independentReview: boolean;
  /** Model only: days after the start of the process. */
  dueAfterDays: number | null;
  /** Model only: counted from a key date of the process (RFP spec rule 7). */
  dueFrom: { date: KeyDate; days: number; earlierOfStart: boolean } | null;
  /** Model only: only added when the process has a question round or a presentation date. */
  requires: "question_round" | "presentation_date" | null;
  /** Model only: only added for a new customer. */
  newCustomerOnly: boolean;
  /** Map only. */
  status: StepStatus | null;
  /** Map only: the id of the task, which the diagram links to. */
  taskId: number | null;
  dueDate: IsoDate | null;
}

export interface DiagramStage {
  stage: ProcessStage;
  tasks: DiagramTask[];
  /** Map only: the stage the process is in. */
  current: boolean;
  /** Map only: mandatory tasks done or skipped, out of all mandatory tasks of the stage. */
  progress: { done: number; total: number } | null;
}

/** The model of a type: its stages and the template tasks of each, in the order of the template. */
export function modelDiagram(type: ProcessType): DiagramStage[] {
  return stagesOf(type).map((stage) => ({
    stage,
    current: false,
    progress: null,
    tasks: TEMPLATES[type]
      .filter((t) => t.stage === stage)
      .map((t) => ({
        key: t.key,
        title: t.title,
        mandatory: t.mandatory,
        independentReview: t.independentReview === true,
        dueAfterDays: t.dueAfterDays ?? null,
        dueFrom: t.dueFrom ? { ...t.dueFrom, earlierOfStart: t.dueFrom.earlierOfStart === true } : null,
        requires: t.requires ?? null,
        newCustomerOnly: t.newCustomerOnly,
        status: null,
        taskId: null,
        dueDate: null,
      })),
  }));
}

export interface RunTask {
  id: number;
  stage: ProcessStage;
  templateKey: string | null;
  title: string;
  mandatory: boolean;
  status: TaskStatus;
  dueDate: IsoDate;
  independentReview: boolean;
}

/**
 * The map of a running or finished process: the stages of its type with the tasks it really has and their
 * status. Template tasks come first in the order of the template, tasks added by hand after them.
 */
export function runDiagram(
  type: ProcessType,
  process: { stage: ProcessStage; status: ProcessStatus },
  tasks: readonly RunTask[],
  today: IsoDate,
): DiagramStage[] {
  const order = (key: string | null) => {
    const index = TEMPLATES[type].findIndex((t) => t.key === key);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return stagesOf(type).map((stage) => {
    const inStage = tasks.filter((t) => t.stage === stage).sort((a, b) => order(a.templateKey) - order(b.templateKey) || a.id - b.id);
    const mandatory = inStage.filter((t) => t.mandatory);
    return {
      stage,
      current: process.status === "running" && process.stage === stage,
      progress: { done: mandatory.filter((t) => t.status !== "open").length, total: mandatory.length },
      tasks: inStage.map((t) => ({
        key: t.templateKey,
        title: t.title,
        mandatory: t.mandatory,
        independentReview: t.independentReview,
        dueAfterDays: null,
        dueFrom: null,
        requires: null,
        newCustomerOnly: false,
        status: stepStatus(t, { type, ...process }, today),
        taskId: t.id,
        dueDate: t.dueDate,
      })),
    };
  });
}

/** How a type starts and stops (spec/10 rule 3 and 4), for the card of a model. */
export function triggerOf(type: ProcessType): { kind: "automatic"; stage: Stage } | { kind: "manual" } {
  const stage = TRIGGER_STAGE[type];
  return stage ? { kind: "automatic", stage } : { kind: "manual" };
}
