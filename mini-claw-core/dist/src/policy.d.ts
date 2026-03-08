import type { PolicyDecision, RunRecord, RuntimePack } from "./types.js";
export declare function checkTerminalEvidence(run: RunRecord, pack: RuntimePack): PolicyDecision;
export declare function checkFailureEscalation(failureClass: string, existing: RunRecord[], pack: RuntimePack): PolicyDecision;
