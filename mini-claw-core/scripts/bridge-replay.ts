import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JsonlEventBus } from "../src/event-bus.js";
import { ParallelDispatcher, type DispatchResult } from "../src/parallel-dispatcher.js";
import { OpenClawBridge } from "../src/openclaw-bridge.js";
import type { EventEnvelope } from "../src/events.js";
import type { RuntimePack } from "../src/types.js";

function parseArg(name: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function parseIntArg(name: string, fallback: number): number {
  const raw = parseArg(name);
  if (!raw) {
    return fallback;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return n;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tail(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  return text.slice(text.length - maxChars);
}

function loadProcessed(filePath: string): Set<string> {
  if (!fs.existsSync(filePath)) {
    return new Set<string>();
  }
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) {
    return new Set<string>();
  }
  const arr = JSON.parse(raw) as string[];
  return new Set(arr);
}

function saveProcessed(filePath: string, ids: Set<string>): void {
  fs.writeFileSync(filePath, JSON.stringify([...ids], null, 2), "utf8");
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

async function main(): Promise<void> {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const root = path.resolve(__dirname, "..");

  const profile = parseArg("--profile", "dev") ?? "dev";
  const eventsDir = path.resolve(parseArg("--events-dir", path.join(root, "runtime-events")) ?? ".");
  const packPath = path.resolve(parseArg("--pack", path.join(root, "examples/v3-pack.json")) ?? ".");
  const processedPath = path.resolve(
    parseArg("--processed", path.join(eventsDir, "processed-event-ids.json")) ?? ".",
  );
  const execute = hasFlag("--execute");
  const local = hasFlag("--local");
  const mobileChannel = parseArg("--mobile-channel");
  const mobileTarget = parseArg("--mobile-target");
  const replayCorrelationId = parseArg("--correlation-id", "") ?? "";
  const reportPath = path.resolve(parseArg("--report", path.join(eventsDir, "bridge-replay-report.json")) ?? ".");
  const maxRetries = Math.max(0, parseIntArg("--max-retries", 0));
  const retryBackoffMs = Math.max(1, parseIntArg("--retry-backoff-ms", 2000));
  const retryMaxBackoffMs = Math.max(retryBackoffMs, parseIntArg("--retry-max-backoff-ms", 30000));
  const retryJitterMs = Math.max(0, parseIntArg("--retry-jitter-ms", 300));
  const dispatchTimeoutMs = Math.max(1000, parseIntArg("--dispatch-timeout-ms", 180000));

  const pack = JSON.parse(fs.readFileSync(packPath, "utf8")) as RuntimePack;
  const bus = new JsonlEventBus(eventsDir);
  const processed = loadProcessed(processedPath);
  const bridge = new OpenClawBridge({
    profile,
    execute,
    local,
    commandTimeoutMs: dispatchTimeoutMs,
    mobileOverview:
      mobileChannel && mobileTarget
        ? {
            channel: mobileChannel,
            target: mobileTarget,
          }
        : undefined,
  });

  const all = bus.list();
  const pending = all.filter((e) => !processed.has(e.event_id));
  console.log(
    `events_total=${all.length} pending=${pending.length} mode=${execute ? "execute" : "dry-run"} replay_correlation_id=${replayCorrelationId || "-"}`,
  );

  const durationMs: number[] = [];
  const byRecipient: Record<string, { ok: number; fail: number; durations: number[] }> = {};
  const failureDetails: Array<Record<string, unknown>> = [];
  let okCount = 0;
  let failCount = 0;
  let terminationReason = "";

  function buildReport(status: "in_progress" | "completed" | "interrupted"): Record<string, unknown> {
    return {
      generated_at: new Date().toISOString(),
      status,
      mode: execute ? "execute" : "dry-run",
      replay_correlation_id: replayCorrelationId || null,
      retry: {
        max_retries: maxRetries,
        retry_backoff_ms: retryBackoffMs,
        retry_max_backoff_ms: retryMaxBackoffMs,
        retry_jitter_ms: retryJitterMs,
        dispatch_timeout_ms: dispatchTimeoutMs,
      },
      profile,
      events_total: all.length,
      pending_before: pending.length,
      completed_results: okCount + failCount,
      pending_remaining: Math.max(0, pending.length - (okCount + failCount)),
      processed_ok: okCount,
      processed_fail: failCount,
      termination_reason: terminationReason || null,
      latency_ms: {
        p50: percentile(durationMs, 50),
        p95: percentile(durationMs, 95),
        max: durationMs.length > 0 ? Math.max(...durationMs) : 0,
      },
      by_recipient: Object.fromEntries(
        Object.entries(byRecipient).map(([k, v]) => [
          k,
          {
            ok: v.ok,
            fail: v.fail,
            p50_ms: percentile(v.durations, 50),
            p95_ms: percentile(v.durations, 95),
            max_ms: v.durations.length > 0 ? Math.max(...v.durations) : 0,
          },
        ]),
      ),
      failures: failureDetails,
    };
  }

  function writeCheckpoint(status: "in_progress" | "completed" | "interrupted"): void {
    saveProcessed(processedPath, processed);
    fs.writeFileSync(reportPath, JSON.stringify(buildReport(status), null, 2), "utf8");
  }

  function applyResult(r: DispatchResult<{ eventId: string; ok: boolean }>): void {
    const d = Date.parse(r.endedAt) - Date.parse(r.startedAt);
    const dur = Number.isFinite(d) ? d : 0;
    durationMs.push(dur);
    const k = String(r.agentId);
    byRecipient[k] = byRecipient[k] ?? { ok: 0, fail: 0, durations: [] };
    byRecipient[k].durations.push(dur);
    if (r.ok) {
      okCount += 1;
      processed.add(r.id);
      byRecipient[k].ok += 1;
    } else {
      failCount += 1;
      byRecipient[k].fail += 1;
      failureDetails.push({
        event_id: r.id,
        recipient: r.agentId,
        replay_correlation_id: replayCorrelationId || null,
        event_correlation_id: r.errorDetails?.event_correlation_id ?? null,
        error: r.error ?? "unknown error",
        ...(r.errorDetails ?? {}),
      });
    }
  }

  const onSignal = (signal: NodeJS.Signals): void => {
    terminationReason = `signal:${signal}`;
    console.log(`interrupt signal=${signal} writing checkpoint report=${reportPath}`);
    try {
      writeCheckpoint("interrupted");
    } catch (err) {
      console.error(`checkpoint write failed on signal=${signal}: ${String(err)}`);
    }
    process.exit(signal === "SIGINT" ? 130 : 143);
  };

  const onSigTerm = (): void => onSignal("SIGTERM");
  const onSigInt = (): void => onSignal("SIGINT");
  process.once("SIGTERM", onSigTerm);
  process.once("SIGINT", onSigInt);

  const dispatcher = new ParallelDispatcher<EventEnvelope, { eventId: string; ok: boolean }>(
    pack,
    async (item) => {
      let lastErr = "";
      let lastTimedOut = false;
      let lastCode = -1;
      let lastSignal: string | null = null;
      let lastDurationMs = 0;
      let lastStderrTail = "";
      console.log(`dispatch_start event=${item.id} recipient=${item.agentId}`);
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        console.log(
          `dispatch_attempt_start event=${item.id} recipient=${item.agentId} attempt=${attempt + 1}/${maxRetries + 1}`,
        );
        const res = await bridge.dispatch(item.payload);
        if (res.ok) {
          console.log(
            `dispatch_attempt_ok event=${item.id} recipient=${item.agentId} attempt=${attempt + 1}/${maxRetries + 1} code=${res.code} duration_ms=${res.durationMs ?? 0}`,
          );
          return { eventId: item.id, ok: true };
        }
        lastTimedOut = Boolean(res.timedOut);
        lastCode = res.code;
        lastSignal = res.signal ?? null;
        lastDurationMs = Number(res.durationMs ?? 0);
        lastStderrTail = tail(String(res.stderr ?? ""), 800);
        lastErr = `bridge command failed code=${res.code} timed_out=${lastTimedOut} signal=${lastSignal ?? "none"} duration_ms=${lastDurationMs} stderr_tail=${JSON.stringify(lastStderrTail)}`;
        console.log(
          `dispatch_attempt_fail event=${item.id} recipient=${item.agentId} attempt=${attempt + 1}/${maxRetries + 1} code=${res.code} timed_out=${lastTimedOut} signal=${lastSignal ?? "none"} duration_ms=${lastDurationMs}`,
        );
        if (attempt < maxRetries) {
          const base = Math.min(retryMaxBackoffMs, retryBackoffMs * 2 ** attempt);
          const jitter = retryJitterMs > 0 ? Math.floor(Math.random() * retryJitterMs) : 0;
          const waitMs = base + jitter;
          console.log(
            `retry event=${item.id} recipient=${item.agentId} attempt=${attempt + 1}/${maxRetries + 1} wait_ms=${waitMs}`,
          );
          await sleep(waitMs);
        }
      }
      const err = new Error(
        `dispatch failed after attempts=${maxRetries + 1} event=${item.id} recipient=${item.agentId}: ${lastErr}`,
      ) as Error & {
        details?: Record<string, unknown>;
      };
      err.details = {
        event_id: item.id,
        recipient: item.agentId,
        replay_correlation_id: replayCorrelationId || null,
        event_correlation_id: item.payload.meta?.correlation_id ?? null,
        attempts: maxRetries + 1,
        timed_out: lastTimedOut,
        code: lastCode,
        signal: lastSignal,
        duration_ms: lastDurationMs,
        stderr_tail: lastStderrTail,
      };
      throw err;
    },
    (result) => {
      applyResult(result);
      writeCheckpoint("in_progress");
    },
  );

  const items = pending.map((e) => ({
    id: e.event_id,
    agentId: String(e.recipient),
    payload: e,
  }));

  await dispatcher.run(items);
  process.removeListener("SIGTERM", onSigTerm);
  process.removeListener("SIGINT", onSigInt);
  writeCheckpoint("completed");
  const report = buildReport("completed");
  console.log(`processed_ok=${okCount} processed_fail=${failCount} checkpoint=${processedPath}`);
  const latency = report.latency_ms as { p50: number; p95: number };
  console.log(`latency_p50_ms=${latency.p50} latency_p95_ms=${latency.p95}`);
  console.log(`report=${reportPath}`);
}

await main();
