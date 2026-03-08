import fs from "node:fs";
import os from "node:os";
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
function parseNum(name, fallback) {
    const raw = parseArg(name, String(fallback));
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : fallback;
}
const count = parseNum("--count", 20);
const eventsDir = path.resolve(parseArg("--events-dir", path.join(os.tmpdir(), "mini-claw-runtime-events")));
const bus = new JsonlEventBus(eventsDir);
const orchestrator = new Orchestrator(true);
for (let i = 1; i <= count; i += 1) {
    const runId = `run_load_${String(i).padStart(4, "0")}`;
    const seed = createEvent({
        type: "intake.requested",
        runId,
        sender: "human-mobile",
        recipient: "triage",
        payload: {
            intent: `Load scenario item ${i}`,
            requested_by: "loadgen",
        },
    });
    const queue = [seed];
    while (queue.length > 0) {
        const event = queue.shift();
        if (!event) {
            continue;
        }
        bus.append(event);
        const follow = orchestrator.handle(event);
        queue.push(...follow);
    }
}
const total = bus.list().length;
fs.writeFileSync(path.join(eventsDir, "README.txt"), `events_total=${total}\n`, "utf8");
console.log(`seeded_runs=${count} events_total=${total} events_dir=${eventsDir}`);
