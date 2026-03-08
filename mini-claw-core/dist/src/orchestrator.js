import { createEvent } from "./events.js";
import { transitionRun } from "./state-machine.js";
export class Orchestrator {
    auto;
    runs = new Map();
    constructor(auto = true) {
        this.auto = auto;
    }
    getRun(runId) {
        return this.runs.get(runId);
    }
    listRuns() {
        return [...this.runs.values()];
    }
    handle(event) {
        const run = this.ensureRun(event);
        const nextEvents = [];
        switch (event.event_type) {
            case "intake.requested": {
                nextEvents.push(createEvent({
                    type: "intake.triaged",
                    runId: event.run_id,
                    sender: "triage",
                    recipient: "control",
                    causationId: event.event_id,
                    payload: {
                        intent: run.intent,
                        work_items: [{ id: run.workItemId, type: "implementation", priority: "high" }],
                        risk_level: "medium",
                    },
                }));
                break;
            }
            case "intake.triaged": {
                this.runs.set(run.runId, transitionRun(run, "triaged"));
                nextEvents.push(createEvent({
                    type: "build.dispatched",
                    runId: event.run_id,
                    sender: "control",
                    recipient: "build",
                    causationId: event.event_id,
                    payload: { work_item_id: run.workItemId },
                }));
                break;
            }
            case "build.dispatched": {
                this.runs.set(run.runId, transitionRun(run, "dispatched"));
                nextEvents.push(createEvent({
                    type: "build.started",
                    runId: event.run_id,
                    sender: "build",
                    recipient: "build",
                    causationId: event.event_id,
                }));
                break;
            }
            case "build.started": {
                this.runs.set(run.runId, transitionRun(run, "running"));
                nextEvents.push(createEvent({
                    type: "build.completed",
                    runId: event.run_id,
                    sender: "build",
                    recipient: "verify",
                    causationId: event.event_id,
                    payload: {
                        artifact_refs: [`artifacts/${event.run_id}/build_report.md`],
                        test_refs: [`artifacts/${event.run_id}/test_output.log`],
                    },
                }));
                break;
            }
            case "build.completed": {
                const updated = transitionRun(run, "build_done");
                updated.evidence.push({ kind: "file", ref: `artifacts/${event.run_id}/build_report.md` }, { kind: "file", ref: `artifacts/${event.run_id}/test_output.log` });
                this.runs.set(run.runId, updated);
                nextEvents.push(createEvent({
                    type: "verify.started",
                    runId: event.run_id,
                    sender: "verify",
                    recipient: "verify",
                    causationId: event.event_id,
                }));
                break;
            }
            case "verify.started": {
                this.runs.set(run.runId, transitionRun(run, "awaiting_verify"));
                nextEvents.push(createEvent({
                    type: "verify.completed",
                    runId: event.run_id,
                    sender: "verify",
                    recipient: "archivist",
                    causationId: event.event_id,
                    payload: {
                        verdict: "pass",
                        deviations: [],
                        residual_risks: [],
                    },
                }));
                break;
            }
            case "verify.completed": {
                const updated = transitionRun(run, "verify_done");
                updated.verdict = "pass";
                this.runs.set(run.runId, updated);
                nextEvents.push(createEvent({
                    type: "archive.started",
                    runId: event.run_id,
                    sender: "archivist",
                    recipient: "archivist",
                    causationId: event.event_id,
                }));
                break;
            }
            case "archive.started": {
                nextEvents.push(createEvent({
                    type: "archive.completed",
                    runId: event.run_id,
                    sender: "archivist",
                    recipient: "mobile-overview",
                    causationId: event.event_id,
                    payload: { report_ref: `artifacts/${event.run_id}/summary.md` },
                }));
                break;
            }
            case "archive.completed": {
                const updated = transitionRun(run, "archived");
                updated.evidence.push({ kind: "file", ref: `artifacts/${event.run_id}/summary.md` });
                this.runs.set(run.runId, updated);
                nextEvents.push(createEvent({
                    type: "run.summary.published",
                    runId: event.run_id,
                    sender: "archivist",
                    recipient: "mobile-overview",
                    causationId: event.event_id,
                    payload: {
                        status: "archived",
                        mobile_digest: `[INFO] [RUN ${event.run_id}] archived`,
                        evidence_refs: updated.evidence.map((e) => e.ref),
                    },
                }));
                break;
            }
            case "build.failed":
            case "verify.failed":
            case "run.escalated": {
                if (run.state !== "escalated" && run.state !== "archived" && run.state !== "done") {
                    this.runs.set(run.runId, transitionRun(run, "escalated"));
                }
                break;
            }
            default:
                break;
        }
        if (!this.auto) {
            return [];
        }
        return nextEvents;
    }
    ensureRun(event) {
        const existing = this.runs.get(event.run_id);
        if (existing) {
            return existing;
        }
        const created = {
            runId: event.run_id,
            workItemId: String(event.payload.work_item_id ?? `wi_${event.run_id}`),
            ownerAgent: String(event.recipient),
            state: "queued",
            triggerSource: "event",
            intent: String(event.payload.intent ?? "event-driven run"),
            evidence: [],
            startedAt: event.created_at,
        };
        this.runs.set(created.runId, created);
        return created;
    }
}
