# Prod UI (OpenClaw Control Plane)

Web UI for:
- system overview (vLLM, model, GPUs, OpenClaw status)
- health classification panel (infra saturation vs session contention)
- live session lock + event queue visibility
- correlation trace view for recent actions/tasks
- tabbed layout (`Observability`, `Operations`, `Parameterization`, `Workspace`, `Raw/Debug`)
- `Start Here` landing tab with quick actions and beginner guide
- process flow visibility (intake -> triage -> build -> verify -> archivist -> publish)
- control actions (send agent task, seed usecases, run replay, repo status)
- file management (list/read/write within repo root)
- prompt studio (discover/edit agent prompt and role files under OpenClaw home)
- prompt hub mode: central prompt source in repo (`agent-blueprint-lab/prompt-hub`) with sync to OpenClaw runtime workspaces
- live agent activity panel (running tasks, session tail, lock visibility)
- beginner-friendly panel notes and field hints/tooltips
- governance controls (pause dispatch, manual approval, approve/reject queued actions)
- prompt transparency (event-message preview before dispatch)
- correlation IDs propagate from UI actions to replay runner reports (`--correlation-id`)
- persistent task queue (SQLite) + audit trail (JSONL)
- throughput tuning (global/per-agent parallelity + profile safe/balanced/turbo)

## Start

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab/prod-ui
OPENCLAW_PROFILE=prod VLLM_BASE_URL=http://127.0.0.1:18110 python3 server.py
```

Optional for Spark-B GPU status:

```bash
SPARK_B_HOST=192.168.1.65 SPARK_B_USER=richard python3 server.py
```

Optional persistence paths:

```bash
PROD_UI_DB_PATH=/path/prod-ui-state.db \
PROD_UI_AUDIT_LOG_PATH=/path/audit-log.jsonl \
python3 server.py
```

Default URL:
- `http://127.0.0.1:8787`

Defaults:
- bind host is `127.0.0.1` (not public)
- set `PROD_UI_HOST=0.0.0.0` only if you intentionally expose it behind trusted network controls

## Open in Brave via SSH

From your local machine:

```bash
ssh -L 8787:127.0.0.1:8787 richard@<spark-a-ip>
```

Then open in Brave:
- `http://127.0.0.1:8787`

## Big-Picture Workflow

1. Repo + Auftrag enters via UI action (`Send To Agent`) or replay.
2. Triage classifies and routes.
3. Build executes change plan.
4. Verify checks/tests/smoke.
5. Archivist writes concise evidence and summary.
6. Publish sends status to control/mobile channels.

This flow is visible in the `Process Flow` panel with latest replay stats.

## Governance / Control

- `Governance / Routing` panel shows:
  - who may send to whom (route matrix)
  - UI sender policy (`ui_allowed_targets`)
  - orchestration switches
- `Manual Approval ON`:
  - actions are queued as `awaiting_approval`
  - approve/reject via task controls
- `Pause Dispatch`:
  - blocks new `agent_message` and `bridge_replay` actions until resumed
- orchestration flags are persisted in SQLite (`kv` table) across restarts
- task queue is persisted in SQLite (`tasks` table)
- every state transition is appended to `audit-log.jsonl`

## Throughput Tuning

- In UI panel `Parallelity / Throughput Tuning`:
  - `throughput_profile`: `safe | balanced | turbo`
  - `global_parallel`
  - per-agent: `triage/control/build/verify/ops/archivist`
  - `replay_timeout_seconds` (default 600)
  - replay retry controls:
    - `replay_max_retries` (default 2)
    - `replay_retry_backoff_ms` (default 2000)
    - `replay_retry_max_backoff_ms` (default 30000)
    - `replay_retry_jitter_ms` (default 300)
- Replay runs use a generated pack override (`--pack <override.json>`) so tuning is applied per run.
- Replay action maps these controls into:
  - `--max-retries`
  - `--retry-backoff-ms`
  - `--retry-max-backoff-ms`
  - `--retry-jitter-ms`

### Retry Behavior

- retries happen per failed bridge dispatch event
- backoff uses exponential growth capped by `replay_retry_max_backoff_ms`
- random jitter (`0..replay_retry_jitter_ms`) is added per retry
- failed events remain pending and can be replayed again later

## Tests

```bash
# Run all tests
python3 -m pytest

# Run specific test file
python3 -m pytest tests/test_auth.py

# Run with coverage
python3 -m pytest --cov=. --cov-report=term-missing
```

### Test Patterns

- Unit tests in `tests/` directory
- Use `pytest` as test runner
- Mock external dependencies (vLLM, SQLite)
- Follow naming: `test_<module>_<feature>.py`

## Safety

- File API is restricted to `PROD_UI_REPO_ROOT` (default `/home/richard/gb10-llm-stack`).
- Use SSH tunnel; do not expose port 8787 publicly.
- Optional API protection:
  - start with `PROD_UI_API_TOKEN=<secret> python3 server.py`
  - then enter the same token in the UI `API token` field.

## Prompt Hub (Central Source of Truth)

- Canonical agent prompt files are managed in:
  - `/home/richard/gb10-llm-stack/agent-blueprint-lab/prompt-hub/<agent>/...`
- Runtime execution reads workspace files under:
  - `~/.openclaw-<profile>/workspace-<agent>/...`
- Prompt Studio supports:
  - `Seed Agent From Runtime` (bootstrap hub from existing runtime files)
  - `Sync Agent To Runtime`
  - `Sync All Agents`
  - per-agent snapshots (create/restore)
