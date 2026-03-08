import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonlEventBus } from "../src/event-bus.js";
import { createEvent } from "../src/events.js";
import { Orchestrator } from "../src/orchestrator.js";
function printHeader(title) {
    console.log(`\n=== ${title} ===`);
}
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mini-claw-orch-"));
const bus = new JsonlEventBus(tempDir);
const orch = new Orchestrator(true);
const seed = createEvent({
    type: "intake.requested",
    runId: "run_demo_001",
    sender: "human-mobile",
    recipient: "triage",
    payload: {
        intent: "Implement event-centric orchestrator chain",
        requested_by: "richard",
    },
});
const queue = [seed];
while (queue.length > 0) {
    const event = queue.shift();
    if (!event) {
        continue;
    }
    if (!bus.append(event)) {
        continue;
    }
    const followUps = orch.handle(event);
    queue.push(...followUps);
}
printHeader("Run State");
console.log(JSON.stringify(orch.getRun("run_demo_001"), null, 2));
printHeader("Event Timeline");
for (const e of bus.list()) {
    console.log(`- ${e.created_at} ${e.event_type} sender=${e.sender} recipient=${e.recipient}`);
}
printHeader("Event Log Path");
console.log(bus.path);
