# mini-claw-core

Minimal workflow-first orchestration core for your autonomous agent setup.

## Scope

- Framework-agnostic core (state machine, routing, policy gates)
- OpenClaw adapter surface (mapping layer, not runtime replacement)
- Typed contracts for runs, work items, verdicts, and evidence

## Layout

- `src/types.ts`: core contracts
- `src/state-machine.ts`: run state transitions
- `src/router.ts`: sender->agent routing
- `src/policy.ts`: guardrail enforcement
- `src/events.ts`: event envelope + taxonomy helpers
- `src/event-bus.ts`: jsonl event store (idempotent append/replay)
- `src/orchestrator.ts`: event-driven workflow chain engine
- `src/openclaw-bridge.ts`: bridge that maps events to OpenClaw CLI actions
- `src/adapters/openclaw.ts`: conversion helpers for OpenClaw config
- `schemas/`: JSON schemas for external validation
- `examples/v2-pack.json`: initial runtime pack
- `examples/v3-pack.json`: parallel-first runtime pack (triage + archivist)
- `scripts/simulate.ts`: small end-to-end simulation

## Quick Start

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab/mini-claw-core
npm install
npm run demo
npm run report:v2
npm run report:v3
npm run demo:v3
npm run demo:orchestrator
npm run seed:load -- --count 30 --events-dir /tmp/mini-events
npm run seed:usecases -- --events-dir /tmp/mini-usecases
npm run bridge:replay -- --events-dir /tmp/mini-events --profile dev
npm run status:reflect -- --events-dir /tmp/mini-events
npm run bench:throughput -- --profile dev --execute --local --sizes 2,5,10
```

`report:v2` parses `../OPENCLAW_PATCH_DRAFT_V2.jsonc`, validates required agents/bindings/accounts, and writes:

- `reports/v2-dry-run-report.md`

## Design Notes

- Keep control flow deterministic.
- Keep policy checks code-level, not prompt-only.
- Keep evidence mandatory at terminal states.


V3 report output:

- `reports/v3-dry-run-report.md`

## Bridge Notes

- `bridge:replay` defaults to dry-run.
- Add `--execute` to run real OpenClaw commands.
- Use `--mobile-channel discord --mobile-target channel:<id>` to enable mobile overview delivery for `mobile-overview` events.
- Retry and timeout controls:
  - `--max-retries <n>`
  - `--retry-backoff-ms <ms>`
  - `--retry-max-backoff-ms <ms>`
  - `--retry-jitter-ms <ms>`
  - `--dispatch-timeout-ms <ms>` (kills hanging OpenClaw subprocesses)
- Correlation:
  - `--correlation-id <id>` adds replay-level trace id into logs and report.
- Replay logs now emit structured lines per event/attempt:
  - `dispatch_start`
  - `dispatch_attempt_start`
  - `dispatch_attempt_ok`
  - `dispatch_attempt_fail`
- Replay report now includes `failures[]` with per-event diagnostics.
- Replay writes checkpoint reports continuously:
  - status `in_progress` during run
  - status `completed` on success
  - status `interrupted` on `SIGTERM`/`SIGINT` (best-effort partial evidence)


## Self-Reflection

Use `status:reflect` to inspect open/pending events per recipient and the latest event per run.


## Real Mini Usecases

- `seed:usecases` creates three realistic flows:
  1) feature delivery happy-path
  2) ops warning digest
  3) build-failure escalation
- Replay with `bridge:replay -- --events-dir /tmp/mini-usecases --profile dev --execute --local`
- Reflect with `status:reflect -- --events-dir /tmp/mini-usecases`


Replay report output:

- `<events-dir>/bridge-replay-report.json`

Benchmark report output:

- `reports/benchmark-throughput.md`
