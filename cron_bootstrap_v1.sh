#!/usr/bin/env bash
set -euo pipefail

# Draft bootstrap for cron jobs.
# Safe by design: no config mutation outside openclaw cron APIs.

PROFILE="${OPENCLAW_PROFILE:-dev}"
OPENCLAW_CMD=(openclaw --profile "${PROFILE}")

# OPS quick health every 15m
"${OPENCLAW_CMD[@]}" cron add \
  --name "ops-quick-health" \
  --cron "*/15 * * * *" \
  --session isolated \
  --agent ops \
  --message "Run quick health checks: gateway, model endpoints, queue depth. Output status ok/warn/critical with evidence." \
  --wake now

# OPS deep health hourly
"${OPENCLAW_CMD[@]}" cron add \
  --name "ops-deep-health" \
  --cron "5 * * * *" \
  --session isolated \
  --agent ops \
  --message "Run deep health checks: failures in last hour, repeated error classes, trend summary, mitigation recommendation." \
  --wake next-heartbeat

# VERIFY daily quality sweep (optional)
"${OPENCLAW_CMD[@]}" cron add \
  --name "verify-daily-sweep" \
  --cron "30 6 * * *" \
  --session isolated \
  --agent verify \
  --message "Review latest build artifacts and tests. Emit verdict pass|partial|fail with top 3 risks." \
  --wake next-heartbeat

echo "Created cron jobs for profile=${PROFILE}. Review with: openclaw --profile ${PROFILE} cron list"
