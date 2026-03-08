# Live Agent Pack V1

This file defines the first production-sensible autonomous setup.
Scope: `ops`, `build`, `verify`.
Policy: no direct live changes yet.

## Agent Set

## 1) ops

- id: `ops`
- purpose: runtime health and incident triage
- workspace: `~/.openclaw/workspace-ops`
- model: `vllm/MiniMaxAI/MiniMax-M2.5`
- skills allowlist (initial):
  - `healthcheck`
  - `session-logs`
  - `tmux`
- hard limits:
  - no destructive commands
  - no external messaging unless alert severity is `critical`

Triggers:
- time trigger A: every 15 min, isolated cron run
- time trigger B: every 60 min, deep check run
- manual trigger: `openclaw cron run <job-id>` or direct agent command
- event trigger (optional phase 2): bind ops control channel/account

Success signal:
- emits health summary with status `ok|warn|critical`

## 2) build

- id: `build`
- purpose: scoped implementation loops
- workspace: `~/.openclaw/workspace-build`
- model: `vllm/MiniMaxAI/MiniMax-M2.5`
- skills allowlist (initial):
  - `coding-agent`
  - `github`
  - `session-logs`
- hard limits:
  - cannot self-approve deploy
  - must produce test evidence

Triggers:
- manual trigger: explicit operator request only (phase 1)
- event trigger (phase 2): dedicated build channel/account binding
- time trigger: none in phase 1

Success signal:
- emits implementation artifact package + test output

## 3) verify

- id: `verify`
- purpose: quality gate and regression defense
- workspace: `~/.openclaw/workspace-verify`
- model: `vllm/MiniMaxAI/MiniMax-M2.5`
- skills allowlist (initial):
  - `session-logs`
  - `github`
- hard limits:
  - cannot edit production config
  - verdict required: `pass|partial|fail`

Triggers:
- manual trigger: review on demand (phase 1)
- time trigger: daily review sweep (optional)
- event trigger (phase 2): run after build artifact registration

Success signal:
- emits deviation report + verdict + next action

## Shared Guardrails

- all agents run isolated by default for autonomous tasks
- no silent scope expansion
- all decisions need evidence pointers (log, file, command output)
- 3x repeated failure class => escalate and halt loop

## Rollout Order

1. activate `ops` only
2. validate cron + routing stability for 24h
3. activate `build` (manual only)
4. activate `verify` as mandatory gate for build loops
