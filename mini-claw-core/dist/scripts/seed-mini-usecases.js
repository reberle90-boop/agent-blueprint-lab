import fs from "node:fs";
import path from "node:path";
import { JsonlEventBus } from "../src/event-bus.js";
import { createEvent } from "../src/events.js";
import { Orchestrator } from "../src/orchestrator.js";
function parseArg(name, fallback) {
    const idx = process.argv.indexOf(name);
    if (idx >= 0 && idx + 1 < process.argv.length) {
        return process.argv[idx + 1] ?? fallback;
    }
    return fallback;
}
const eventsDir = path.resolve(parseArg("--events-dir", "/tmp/mini-usecases"));
fs.mkdirSync(eventsDir, { recursive: true });
const bus = new JsonlEventBus(eventsDir);
const orch = new Orchestrator(true);
function runHappyPath(runId, intent) {
    const seed = createEvent({
        type: "intake.requested",
        runId,
        sender: "human-mobile",
        recipient: "triage",
        payload: { intent, requested_by: "richard" },
    });
    const q = [seed];
    while (q.length > 0) {
        const e = q.shift();
        if (!e)
            continue;
        bus.append(e);
        q.push(...orch.handle(e));
    }
}
// Usecase 1: normal feature request
runHappyPath("run_uc_feature_001", "Implement simple README improvement with tests");
// Usecase 2: ops monitoring snapshot + archive summary publication
const opsStarted = createEvent({
    type: "ops.check.started",
    runId: "run_uc_ops_001",
    sender: "scheduler",
    recipient: "ops",
    payload: { check: "hourly-health" },
});
bus.append(opsStarted);
const opsCompleted = createEvent({
    type: "ops.check.completed",
    runId: "run_uc_ops_001",
    sender: "ops",
    recipient: "archivist",
    causationId: opsStarted.event_id,
    payload: {
        status: "warn",
        summary: "Queue latency elevated for 6 minutes",
        evidence_refs: ["metrics:queue_latency_p95"],
    },
});
bus.append(opsCompleted);
const opsDigest = createEvent({
    type: "run.summary.published",
    runId: "run_uc_ops_001",
    sender: "archivist",
    recipient: "mobile-overview",
    causationId: opsCompleted.event_id,
    payload: {
        status: "warn",
        mobile_digest: "[WARN] [ops] queue latency elevated; mitigation: reduce build fan-out",
        evidence_refs: ["metrics:queue_latency_p95"],
    },
});
bus.append(opsDigest);
// Usecase 3: failure/escalation flow
const failSeed = createEvent({
    type: "intake.requested",
    runId: "run_uc_fail_001",
    sender: "human-mobile",
    recipient: "triage",
    payload: { intent: "Patch hotfix under pressure", requested_by: "richard" },
});
bus.append(failSeed);
const triaged = orch.handle(failSeed)[0];
if (triaged) {
    bus.append(triaged);
    const dispatched = orch.handle(triaged)[0];
    if (dispatched) {
        bus.append(dispatched);
        const buildFail = createEvent({
            type: "build.failed",
            runId: "run_uc_fail_001",
            sender: "build",
            recipient: "control",
            causationId: dispatched.event_id,
            payload: {
                failure_class: "test_regression",
                summary: "unit tests failed on auth boundary",
            },
        });
        bus.append(buildFail);
        orch.handle(buildFail);
        const escalated = createEvent({
            type: "run.escalated",
            runId: "run_uc_fail_001",
            sender: "control",
            recipient: "mobile-overview",
            causationId: buildFail.event_id,
            payload: {
                severity: "critical",
                mobile_digest: "[CRITICAL] run_uc_fail_001 escalated after build failure",
            },
        });
        bus.append(escalated);
        orch.handle(escalated);
    }
}
console.log(`seeded_usecases=3 events_total=${bus.list().length} events_dir=${eventsDir}`);
