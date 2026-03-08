import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveRoute } from "../src/router.js";
import { transitionRun } from "../src/state-machine.js";
import { checkTerminalEvidence } from "../src/policy.js";
import type { RunRecord, RuntimePack, WorkItem } from "../src/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packPath = path.resolve(__dirname, "../examples/v2-pack.json");
const pack = JSON.parse(fs.readFileSync(packPath, "utf8")) as RuntimePack;

const item: WorkItem = {
  id: "wi-001",
  type: "implementation",
  requestedBy: "richard",
  triggerSource: "human",
  intent: "Implement small feature",
  payload: { repo: "gb10-llm-stack" },
  createdAt: new Date().toISOString(),
};

const firstTarget = resolveRoute("human-mobile", item, pack.routes);
console.log("route human-mobile ->", firstTarget);

let run: RunRecord = {
  runId: "run-001",
  workItemId: item.id,
  ownerAgent: firstTarget,
  state: "queued",
  triggerSource: item.triggerSource,
  intent: item.intent,
  evidence: [],
  startedAt: new Date().toISOString(),
};

run = transitionRun(run, "running");
run = transitionRun(run, "awaiting_verify");
run = transitionRun(run, "done");

const policy = checkTerminalEvidence(run, pack);
console.log("terminal evidence policy:", policy);

run.evidence.push({ kind: "file", ref: "artifacts/run-001/report.md" });
const policy2 = checkTerminalEvidence(run, pack);
console.log("terminal evidence policy (after evidence):", policy2);
