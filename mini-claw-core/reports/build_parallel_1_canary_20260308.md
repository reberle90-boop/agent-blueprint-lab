# Build Parallel = 1 Canary - 2026-03-08

## Applied fix
- `examples/v3-pack.json`: `concurrency.perAgentMaxParallel.build = 1`
- `prod-ui/server.py` default tuning updated to `build_parallel = 1`
- prod-ui persisted tuning (`prod-ui-state.db`) updated to `build_parallel = 1`

## Canary
- 5-event execute canary with:
  - `--execute --local`
  - `--max-retries 0`
  - `--dispatch-timeout-ms 20000`
  - `--pack examples/v3-pack.json`

## Result
- Still interrupted by outer timeout, but with preserved checkpoint report.
- Failures captured:
  - `verify` timed out -> `signal=SIGKILL`
  - `build` timed out -> `signal=SIGKILL`
- No `session file locked` message in this run.

## Interpretation
- Serializing build lane removes one contention class, but does not fully resolve execute-path instability.
- Remaining issue is broader command completion/hang behavior affecting multiple agents.

## Evidence
- `/tmp/mini-canary-build1-20260308_222754/report.json`
- `/tmp/mini_canary_build1.log`
