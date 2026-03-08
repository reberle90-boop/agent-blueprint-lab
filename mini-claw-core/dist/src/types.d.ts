export type AgentId = "main" | "triage" | "control" | "build" | "verify" | "ops" | "archivist" | (string & {});
export type TriggerSource = "human" | "cron" | "event" | "manual";
export type RunState = "queued" | "triaged" | "dispatched" | "running" | "build_done" | "blocked" | "awaiting_verify" | "verify_done" | "archived" | "done" | "failed" | "escalated";
export type Severity = "info" | "warn" | "critical";
export type Verdict = "pass" | "partial" | "fail";
export type WorkItemType = "implementation" | "verification" | "ops_check" | "control_action";
export interface EvidenceRef {
    kind: "log" | "file" | "metric" | "command";
    ref: string;
    note?: string;
}
export interface WorkItem {
    id: string;
    type: WorkItemType;
    requestedBy: string;
    triggerSource: TriggerSource;
    intent: string;
    payload: Record<string, unknown>;
    createdAt: string;
}
export interface RunRecord {
    runId: string;
    workItemId: string;
    ownerAgent: AgentId;
    state: RunState;
    triggerSource: TriggerSource;
    intent: string;
    evidence: EvidenceRef[];
    failureClass?: string;
    verdict?: Verdict;
    startedAt: string;
    endedAt?: string;
}
export interface RouteRule {
    name: string;
    sender: string;
    matchType?: WorkItemType;
    targetAgent: AgentId;
    priority: number;
}
export interface PolicyDecision {
    allowed: boolean;
    reason?: string;
}
export interface RuntimePack {
    version: string;
    agents: Array<{
        id: AgentId;
        role: string;
        enabled: boolean;
    }>;
    routes: RouteRule[];
    concurrency?: {
        globalMaxParallel?: number;
        perAgentMaxParallel?: Record<string, number>;
    };
    policies: {
        requireEvidenceOnTerminal: boolean;
        maxRepeatedFailureClass: number;
    };
}
