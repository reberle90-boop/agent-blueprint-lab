import fs from "node:fs";
import path from "node:path";
import { JsonlEventBus } from "../src/event-bus.js";
import type { EventEnvelope } from "../src/events.js";

function parseArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1] ?? fallback;
  }
  return fallback;
}

function loadProcessed(filePath: string): Set<string> {
  if (!fs.existsSync(filePath)) {
    return new Set<string>();
  }
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) {
    return new Set<string>();
  }
  return new Set(JSON.parse(raw) as string[]);
}

function summarizePendingByRecipient(events: EventEnvelope[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of events) {
    const k = String(e.recipient);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function latestEventByRun(events: EventEnvelope[]): Record<string, EventEnvelope> {
  const map: Record<string, EventEnvelope> = {};
  for (const e of events) {
    const existing = map[e.run_id];
    if (!existing || existing.created_at <= e.created_at) {
      map[e.run_id] = e;
    }
  }
  return map;
}

const eventsDir = path.resolve(parseArg("--events-dir", "/tmp/mini-events-canary"));
const processedPath = path.resolve(
  parseArg("--processed", path.join(eventsDir, "processed-event-ids.json")),
);

const bus = new JsonlEventBus(eventsDir);
const all = bus.list();
const processed = loadProcessed(processedPath);
const pending = all.filter((e) => !processed.has(e.event_id));
const byRecipient = summarizePendingByRecipient(pending);
const byRunLatest = latestEventByRun(all);

console.log("# Reflection Status");
console.log("");
console.log(`events_dir: ${eventsDir}`);
console.log(`events_total: ${all.length}`);
console.log(`events_processed: ${processed.size}`);
console.log(`events_pending: ${pending.length}`);
console.log("");
console.log("## Pending By Recipient");
if (Object.keys(byRecipient).length === 0) {
  console.log("- none");
} else {
  for (const [recipient, count] of Object.entries(byRecipient).sort((a, b) => b[1] - a[1])) {
    console.log(`- ${recipient}: ${count}`);
  }
}

console.log("");
console.log("## Latest Event By Run");
const runs = Object.keys(byRunLatest).sort();
if (runs.length === 0) {
  console.log("- none");
} else {
  for (const runId of runs) {
    const e = byRunLatest[runId];
    console.log(`- ${runId}: ${e.event_type} sender=${e.sender} recipient=${e.recipient} at=${e.created_at}`);
  }
}
