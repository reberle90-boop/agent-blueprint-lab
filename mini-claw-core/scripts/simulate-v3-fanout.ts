import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ParallelDispatcher } from "../src/parallel-dispatcher.js";
import type { DispatchItem } from "../src/parallel-dispatcher.js";
import type { RuntimePack } from "../src/types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packPath = path.resolve(__dirname, "../examples/v3-pack.json");
const pack = JSON.parse(fs.readFileSync(packPath, "utf8")) as RuntimePack;

const items: Array<DispatchItem<{ delayMs: number }>> = [
  { id: "t1", agentId: "triage", payload: { delayMs: 400 } },
  { id: "t2", agentId: "triage", payload: { delayMs: 500 } },
  { id: "c1", agentId: "control", payload: { delayMs: 500 } },
  { id: "b1", agentId: "build", payload: { delayMs: 1200 } },
  { id: "b2", agentId: "build", payload: { delayMs: 1100 } },
  { id: "b3", agentId: "build", payload: { delayMs: 900 } },
  { id: "v1", agentId: "verify", payload: { delayMs: 800 } },
  { id: "v2", agentId: "verify", payload: { delayMs: 700 } },
  { id: "o1", agentId: "ops", payload: { delayMs: 600 } },
  { id: "a1", agentId: "archivist", payload: { delayMs: 500 } }
];

const dispatcher = new ParallelDispatcher<{ delayMs: number }, string>(pack, async (item) => {
  await sleep(item.payload.delayMs);
  return `ok:${item.id}`;
});

const started = Date.now();
const results = await dispatcher.run(items);
const elapsed = Date.now() - started;

console.log("v3_fanout_results:");
for (const r of results) {
  console.log(`- ${r.id} agent=${r.agentId} ok=${r.ok}`);
}
console.log(`elapsed_ms=${elapsed}`);
