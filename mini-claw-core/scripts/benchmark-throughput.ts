import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonlEventBus } from "../src/event-bus.js";
import { createEvent, type EventEnvelope } from "../src/events.js";
import { Orchestrator } from "../src/orchestrator.js";
import { ParallelDispatcher } from "../src/parallel-dispatcher.js";
import { OpenClawBridge } from "../src/openclaw-bridge.js";
import type { RuntimePack } from "../src/types.js";

function parseArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1] ?? fallback;
  }
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

function seedRuns(eventsDir: string, count: number): number {
  const bus = new JsonlEventBus(eventsDir);
  const orch = new Orchestrator(true);
  for (let i = 1; i <= count; i += 1) {
    const runId = `run_bench_${String(i).padStart(4, "0")}`;
    const seed = createEvent({
      type: "intake.requested",
      runId,
      sender: "human-mobile",
      recipient: "triage",
      payload: { intent: `Benchmark work item ${i}`, requested_by: "bench" },
    });
    const q = [seed];
    while (q.length > 0) {
      const e = q.shift();
      if (!e) continue;
      bus.append(e);
      q.push(...orch.handle(e));
    }
  }
  return bus.list().length;
}

async function replay(
  eventsDir: string,
  pack: RuntimePack,
  profile: string,
  execute: boolean,
  local: boolean,
): Promise<{ ok: number; fail: number; p50: number; p95: number; max: number }> {
  const bus = new JsonlEventBus(eventsDir);
  const events = bus.list();
  const bridge = new OpenClawBridge({ profile, execute, local });
  const dispatcher = new ParallelDispatcher<EventEnvelope, boolean>(pack, async (item) => {
    const res = await bridge.dispatch(item.payload);
    if (!res.ok) {
      throw new Error(res.stderr || "bridge failed");
    }
    return true;
  });
  const items = events.map((e) => ({ id: e.event_id, agentId: String(e.recipient), payload: e }));
  const results = await dispatcher.run(items);
  const durations = results.map((r) => Math.max(0, Date.parse(r.endedAt) - Date.parse(r.startedAt)));
  return {
    ok: results.filter((r) => r.ok).length,
    fail: results.filter((r) => !r.ok).length,
    p50: percentile(durations, 50),
    p95: percentile(durations, 95),
    max: durations.length > 0 ? Math.max(...durations) : 0,
  };
}

async function main(): Promise<void> {
  const profile = parseArg("--profile", "dev");
  const execute = hasFlag("--execute");
  const local = hasFlag("--local");
  const sizesRaw = parseArg("--sizes", "2,5,10");
  const sizes = sizesRaw
    .split(",")
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  const outPath = path.resolve(parseArg("--out", path.join(process.cwd(), "reports/benchmark-throughput.md")));

  const packPath = path.resolve(parseArg("--pack", path.join(process.cwd(), "examples/v3-pack.json")));
  const pack = JSON.parse(fs.readFileSync(packPath, "utf8")) as RuntimePack;

  const rows: Array<{
    size: number;
    events: number;
    elapsedMs: number;
    ok: number;
    fail: number;
    p50: number;
    p95: number;
    max: number;
  }> = [];

  for (const size of sizes) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `mini-bench-${size}-`));
    const totalEvents = seedRuns(dir, size);
    const started = Date.now();
    const replayStats = await replay(dir, pack, profile, execute, local);
    const elapsedMs = Date.now() - started;
    rows.push({
      size,
      events: totalEvents,
      elapsedMs,
      ok: replayStats.ok,
      fail: replayStats.fail,
      p50: replayStats.p50,
      p95: replayStats.p95,
      max: replayStats.max,
    });
  }

  const lines: string[] = [];
  lines.push("# Throughput Benchmark");
  lines.push("");
  lines.push(`- generated_at: ${new Date().toISOString()}`);
  lines.push(`- mode: ${execute ? "execute" : "dry-run"}${local ? " + local" : ""}`);
  lines.push(`- profile: ${profile}`);
  lines.push("");
  lines.push("| runs | events | elapsed_ms | ok | fail | p50_ms | p95_ms | max_ms |");
  lines.push("|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of rows) {
    lines.push(
      `| ${r.size} | ${r.events} | ${r.elapsedMs} | ${r.ok} | ${r.fail} | ${r.p50} | ${r.p95} | ${r.max} |`,
    );
  }
  lines.push("");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(lines.join("\n"));
  console.log(`\nreport_written: ${outPath}`);
}

await main();

