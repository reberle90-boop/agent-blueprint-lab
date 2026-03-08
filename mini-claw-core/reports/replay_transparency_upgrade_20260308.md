# Replay Transparency Upgrade - 2026-03-08

## Implemented

- Added per-dispatch subprocess timeout in bridge layer:
  - `--dispatch-timeout-ms` (default 180000)
  - timeout sends SIGTERM and marks result as `timedOut=true`
- Added structured replay logs for observability:
  - `dispatch_start`
  - `dispatch_attempt_start`
  - `dispatch_attempt_ok`
  - `dispatch_attempt_fail`
- Extended replay report diagnostics:
  - `retry.dispatch_timeout_ms`
  - `failures[]` with per-event details (event/recipient/attempts/code/signal/timed_out/duration/stderr_tail)
- Preserved existing retry behavior:
  - `--max-retries`
  - `--retry-backoff-ms`
  - `--retry-max-backoff-ms`
  - `--retry-jitter-ms`

## Files

- `src/openclaw-bridge.ts`
- `src/parallel-dispatcher.ts`
- `scripts/bridge-replay.ts`
- `README.md`

## Validation

- `npm run -s build` passed.
- Dry-run replay with transparency settings passed and generated report:
  - `/tmp/mini-usecases/bridge-replay-report-transparency-check.json`
- Structured event/attempt lines confirmed in:
  - `/tmp/mini_transparency_check.log`

## Current Interpretation

- Retry + backoff + timeout instrumentation is now functioning.
- Remaining execute-path hangs are now better classifiable (timeout, exit code, signal, stderr tail) instead of opaque stalls.
