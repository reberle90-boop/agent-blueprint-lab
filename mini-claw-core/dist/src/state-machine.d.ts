import type { RunRecord, RunState } from "./types.js";
export declare function canTransition(from: RunState, to: RunState): boolean;
export declare function transitionRun(run: RunRecord, next: RunState): RunRecord;
