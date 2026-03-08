# Execute Canary + Checkpoint Validation - 2026-03-08

## Goal
Validate that interrupted execute runs still persist actionable diagnostics.

## What was added
- Bridge subprocess timeout escalation: SIGTERM then SIGKILL grace escalation.
- Replay checkpointing on every completed dispatch result.
- Signal trap (`SIGTERM`/`SIGINT`) writes `status=interrupted` report before exit.

## Canary A (2 events)
- Command timed out intentionally via outer `timeout`.
- Report persisted at interruption:
  - `status=interrupted`
  - `completed_results=0`
  - `pending_remaining=2`

## Canary B (5 events)
- Command timed out intentionally via outer `timeout`.
- Report persisted with partial failure evidence:
  - `status=interrupted`
  - `completed_results=1`
  - `processed_fail=1`
  - `failures_count=1`
- Captured root cause in `failures[0].stderr_tail`:
  - `FailoverError: session file locked ... ~/.openclaw-prod/agents/build/sessions/...jsonl.lock`

## Interpretation
- Timeout/interruption transparency now works as intended.
- We can now distinguish infrastructure hangs from concrete downstream lock/contention errors.
- Current first concrete execute blocker: OpenClaw build-agent session lock contention.

## Artifacts
- `/tmp/mini-canary-interrupt-20260308_222301/report.json`
- `/tmp/mini-canary-interrupt-fail-20260308_222355/report.json`
- `/tmp/mini_canary_interrupt.log`
- `/tmp/mini_canary_interrupt_fail.log`
