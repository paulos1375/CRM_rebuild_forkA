import "server-only";
import { postgresEngine } from "./postgres-engine";

export type { EngineResult, GuidedResult, ProcessEngine, StageChange } from "./engine";

/** The engine the application runs processes with. Swap it here to try another one (docs/07). */
export const processEngine = postgresEngine;
