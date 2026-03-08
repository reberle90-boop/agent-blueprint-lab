import type { AgentId } from "./types.js";

export type EventPriority = "low" | "normal" | "high" | "critical";

export type EventType =
  | "intake.requested"
  | "intake.triaged"
  | "intake.rejected"
  | "build.dispatched"
  | "build.started"
  | "build.completed"
  | "build.failed"
  | "verify.started"
  | "verify.completed"
  | "verify.failed"
  | "ops.check.started"
  | "ops.check.completed"
  | "ops.alert.raised"
  | "archive.started"
  | "archive.completed"
  | "run.summary.published"
  | "run.escalated"
  | "run.retried"
  | "run.cancelled";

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

let seq = 0;

export function newEventId(prefix = "evt"): string {
  seq += 1;
  const ts = new Date().toISOString().replace(/[-:.TZ]/g, "");
  return `${prefix}_${ts}_${String(seq).padStart(6, "0")}`;
}

export function createEvent(params: {
  type: EventType;
  runId: string;
  sender: string;
  recipient: string;
  payload?: Record<string, unknown>;
  priority?: EventPriority;
  correlationId?: string;
  causationId?: string;
}): EventEnvelope {
  return {
    event_id: newEventId(),
    event_type: params.type,
    schema_version: "1.0",
    run_id: params.runId,
    sender: params.sender,
    recipient: params.recipient,
    priority: params.priority ?? "normal",
    created_at: new Date().toISOString(),
    payload: params.payload ?? {},
    meta: {
      correlation_id: params.correlationId ?? params.runId,
      ...(params.causationId ? { causation_id: params.causationId } : {}),
    },
  };
}

