import type { AgentId } from "./types.js";
export type EventPriority = "low" | "normal" | "high" | "critical";
export type EventType = "intake.requested" | "intake.triaged" | "intake.rejected" | "build.dispatched" | "build.started" | "build.completed" | "build.failed" | "verify.started" | "verify.completed" | "verify.failed" | "ops.check.started" | "ops.check.completed" | "ops.alert.raised" | "archive.started" | "archive.completed" | "run.summary.published" | "run.escalated" | "run.retried" | "run.cancelled";
export interface EventMeta {
    correlation_id: string;
    causation_id?: string;
}
export interface EventEnvelope {
    event_id: string;
    event_type: EventType;
    schema_version: "1.0";
    run_id: string;
    sender: AgentId | string;
    recipient: AgentId | string;
    priority: EventPriority;
    created_at: string;
    payload: Record<string, unknown>;
    meta: EventMeta;
}
export declare function newEventId(prefix?: string): string;
export declare function createEvent(params: {
    type: EventType;
    runId: string;
    sender: string;
    recipient: string;
    payload?: Record<string, unknown>;
    priority?: EventPriority;
    correlationId?: string;
    causationId?: string;
}): EventEnvelope;
