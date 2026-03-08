# Execute Canary - 2026-03-08

## Setup
- Run directory: `/home/richard/gb10-llm-stack/agent-blueprint-lab/mini-claw-core`
- Canary set A: 5 events
- Canary set B: 2 events
- Replay settings:
  - `--execute --local`
  - `--max-retries 1` (set A) / `0` (set B)
  - `--dispatch-timeout-ms 20000` (set A) / `15000` (set B)

## Observed
- Both canaries entered execute-path stalls and required outer timeout termination.
- Structured logs now show concrete failure signatures before stall:
  - `dispatch_attempt_fail ... recipient=build ... timed_out=true`
  - additional timeouts on `verify` and `control`
- One non-timeout error observed before timeout cascade:
  - `recipient=build attempt=1` with `code=1` (fast fail)

## Key evidence
- `/tmp/canary_execute.log`
- `/tmp/canary2_execute.log`

## Interpretation
- Replay infrastructure and retry/backoff are working.
- Execute-path instability is reproducible and concentrated in downstream OpenClaw agent command execution.
- New instrumentation reduces ambiguity: failures are now attributable by recipient + timeout classification.

## Recommended next step
- Add hard subprocess kill escalation (`SIGTERM` -> wait -> `SIGKILL`) and write partial report checkpoints so evidence survives outer timeout.
