// The boundary between the screens and whatever runs processes (docs/07-process-engine.md).
// Screens and server actions call this interface only. The first implementation is the Postgres
// engine; a Temporal engine could replace it without touching the callers.
import type { CompletionRuleError } from "../domain/staffing";
import type { FieldError } from "../domain/validation";
import type { OpportunityFields, TimelineDraft } from "../domain/types";
import type { PlanError, ProcessType } from "../domain/processes";

export type EngineErrorCode = PlanError | CompletionRuleError | "mandatory_open" | "stage_changed" | "task_not_found" | "not_found" | "process_running" | "opportunity_not_open" | "rfp_locked";

export type EngineResult = { ok: true } | { ok: false; code: EngineErrorCode };

/** The result of completing a task with a form: the answers can be wrong, field by field. */
export type GuidedResult = EngineResult | { ok: false; code: "invalid_answers"; errors: FieldError[] };

/** A stage change that has already been planned and checked (planStageChange). */
export interface StageChange {
  opportunityId: number;
  /** The name of the opportunity, which the project of a win starts with. */
  opportunityName: string;
  companyId: number;
  from: OpportunityFields["stage"];
  to: OpportunityFields["stage"];
  /** Only the fields that change, including the stage. */
  fields: Record<string, unknown>;
  propositions?: number[];
  timeline: TimelineDraft[];
  promoteCompany: boolean;
  /** The owner of the opportunity once the change is stored. It becomes the owner of a new process. */
  ownerId: number;
  /** Today in Amsterdam, the start of the due dates. */
  today: string;
  actorId: number;
}

/** A process a user starts by hand (spec/10 rule 4). The user starting it is its owner. */
export interface ManualStart {
  opportunityId: number;
  type: ProcessType;
  ownerId: number;
  /** Who does the independent review, for a type that has one. Never the owner. */
  reviewerId: number | null;
  /** Today in Amsterdam, the start of the due dates. */
  today: string;
}

/** What the user filled in to start an RFP response, still unchecked (RFP spec rule 3). */
export interface RfpStart {
  opportunityId: number;
  ownerId: number;
  /** Today in Amsterdam, the start of the due dates. */
  today: string;
  details: unknown;
}

/** An RFP action can fail on the details, field by field. */
export type RfpResult = EngineResult | { ok: false; code: "invalid_details"; errors: FieldError[] };

/** An opportunity that is created as an RFP, with its details (RFP spec rule 1). */
export interface RfpOpportunity {
  name: string;
  companyId: number | null;
  newCompanyName: string | null;
  ownerId: number;
  priority: string;
  actorId: number;
  today: string;
  details: unknown;
}

export interface ProcessEngine {
  /**
   * Stores a stage change. Entering a stage that starts a type starts a process of it (Won: project start,
   * Lost: lost deal follow-up); leaving that stage cancels the running one of that type. All of it happens in
   * the same transaction as the stage change.
   */
  applyStageChange(change: StageChange): Promise<void>;
  /** Starts a process of a manual type on an open opportunity. */
  startProcess(input: ManualStart, actorId: number): Promise<EngineResult>;
  /** Starts an RFP response on an open opportunity and sets its RFP flag (RFP spec rules 2 and 5). */
  startRfpResponse(input: RfpStart, actorId: number): Promise<RfpResult>;
  /** Creates an opportunity that is an RFP and starts its RFP response, in one transaction (RFP spec rule 1). */
  createRfpOpportunity(input: RfpOpportunity): Promise<RfpResult | { ok: true; id: number }>;
  /** Changes the key dates of a running RFP response and moves what depends on them (RFP spec rule 10). */
  changeKeyDates(processId: number, raw: unknown, today: string, actorId: number): Promise<RfpResult>;
  completeTask(taskId: number, note: string | null | undefined, actorId: number): Promise<EngineResult>;
  /** Completes a task that has a form: checks the answers, saves them where the form says, and completes. */
  completeGuidedTask(taskId: number, answers: unknown, actorId: number): Promise<GuidedResult>;
  /** Completes "Confirm the agreed delivery dates": sets the dates of the project when they differ, and completes. */
  completeDatesTask(taskId: number, start: unknown, end: unknown, actorId: number): Promise<EngineResult>;
  skipTask(taskId: number, reason: string | null | undefined, actorId: number): Promise<EngineResult>;
  addTask(
    processId: number,
    input: { stage: string; title: string; description: string | null | undefined; dueDate: string; assigneeId: number | null },
    actorId: number,
  ): Promise<EngineResult>;
  reassignTask(taskId: number, assigneeId: number, actorId: number): Promise<EngineResult>;
  changeDueDate(taskId: number, dueDate: string, actorId: number): Promise<EngineResult>;
  completeStage(processId: number, actorId: number): Promise<EngineResult>;
  cancel(processId: number, reason: string | null | undefined, actorId: number): Promise<EngineResult>;
  changeOwner(processId: number, ownerId: number, actorId: number): Promise<EngineResult>;
  /** The daily check. Returns how many tasks escalated. */
  checkOverdue(today: string): Promise<number>;
}
