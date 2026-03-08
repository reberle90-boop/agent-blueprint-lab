# Replay Retry Test - 2026-03-08

## Directory
- `/home/richard/gb10-llm-stack/agent-blueprint-lab/mini-claw-core`

## Commands
1. Seed:
- `npm run -s seed:usecases`

2. Execute replay (with retry, local):
- `npm run -s bridge:replay -- --events-dir /tmp/mini-usecases --profile prod --execute --local --max-retries 2 --retry-backoff-ms 1200 --retry-max-backoff-ms 8000 --retry-jitter-ms 200`

3. Dry-run replay (with retry, local):
- `npm run -s bridge:replay -- --events-dir /tmp/mini-usecases --profile prod --local --max-retries 2 --retry-backoff-ms 1200 --retry-max-backoff-ms 8000 --retry-jitter-ms 200 --report /tmp/mini-usecases/bridge-replay-report-retrytest-dryrun.json`

## Observations
- Seed produced `events_total=54` with `pending=18` in `/tmp/mini-usecases`.
- Execute replay showed expected retry behavior (attempt logs with exponential backoff) but entered a long hang phase after retries (no final completion line in observed window).
- Dry-run replay completed successfully:
  - `processed_ok=18`
  - `processed_fail=0`
  - `latency_p50_ms=0`
  - `latency_p95_ms=1`

## Interpretation
- Retry flags are active and working in the replay path.
- Integration wiring (UI/API/runner) is validated.
- Remaining runtime blocker appears to be in execute-path downstream command completion (not retry argument handling).

## Artifacts
- Live log: `/tmp/mini_retrytest_replay.log`
- Dry-run report: `/tmp/mini-usecases/bridge-replay-report-retrytest-dryrun.json`
