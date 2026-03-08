import { ParallelDispatcher } from "../src/parallel-dispatcher.js";
import type { DispatchItem } from "../src/parallel-dispatcher.js";
import type { RuntimePack } from "../src/types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const pack: RuntimePack = {
  version: "v2",
  agents: [
    { id: "control", role: "Control", enabled: true },
    { id: "build", role: "Build", enabled: true },
    { id: "verify", role: "Verify", enabled: true },
    { id: "ops", role: "Ops", enabled: true },
  ],
  routes: [],
  concurrency: {
    globalMaxParallel: 4,
    perAgentMaxParallel: {
      build: 2,
      verify: 1,
      ops: 2,
      control: 1,
    },
  },
  policies: {
    requireEvidenceOnTerminal: true,
    maxRepeatedFailureClass: 3,
  },
};

const items: Array<DispatchItem<{ delayMs: number }>> = [
  { id: "b1", agentId: "build", payload: { delayMs: 1200 } },
  { id: "b2", agentId: "build", payload: { delayMs: 1300 } },
  { id: "b3", agentId: "build", payload: { delayMs: 500 } },
  { id: "v1", agentId: "verify", payload: { delayMs: 900 } },
  { id: "v2", agentId: "verify", payload: { delayMs: 700 } },
  { id: "o1", agentId: "ops", payload: { delayMs: 800 } },
  { id: "o2", agentId: "ops", payload: { delayMs: 600 } },
];

const dispatcher = new ParallelDispatcher<{ delayMs: number }, string>(pack, async (item) => {
  await sleep(item.payload.delayMs);
  return `done:${item.id}`;
});

const started = Date.now();
const results = await dispatcher.run(items);
const elapsedMs = Date.now() - started;

console.log("parallel_dispatch_results:");
for (const r of results) {
  console.log(`- ${r.id} agent=${r.agentId} ok=${r.ok} start=${r.startedAt} end=${r.endedAt}`);
}
console.log(`elapsed_ms=${elapsedMs}`);
