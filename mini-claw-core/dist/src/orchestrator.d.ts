import { type EventEnvelope } from "./events.js";
import type { RunRecord } from "./types.js";
export declare class Orchestrator {
    private readonly auto;
    private readonly runs;
    constructor(auto?: boolean);
    getRun(runId: string): RunRecord | undefined;
    listRuns(): RunRecord[];
    handle(event: EventEnvelope): EventEnvelope[];
    private ensureRun;
}
