#!/usr/bin/env bash
set -euo pipefail

PROFILE="${OPENCLAW_PROFILE:-dev}"
OPENCLAW_CMD=(openclaw --profile "${PROFILE}")

# Required Discord targets (channel IDs only, without "channel:" prefix).
# Example:
# export DISCORD_MOBILE_OVERVIEW_CHANNEL_ID=123456789012345678
# export DISCORD_OPS_ALERTS_CHANNEL_ID=234567890123456789
# export DISCORD_VERIFY_REPORTS_CHANNEL_ID=345678901234567890

: "${DISCORD_MOBILE_OVERVIEW_CHANNEL_ID:?missing DISCORD_MOBILE_OVERVIEW_CHANNEL_ID}"
: "${DISCORD_OPS_ALERTS_CHANNEL_ID:?missing DISCORD_OPS_ALERTS_CHANNEL_ID}"
: "${DISCORD_VERIFY_REPORTS_CHANNEL_ID:?missing DISCORD_VERIFY_REPORTS_CHANNEL_ID}"

TARGET_MOBILE="channel:${DISCORD_MOBILE_OVERVIEW_CHANNEL_ID}"
TARGET_OPS="channel:${DISCORD_OPS_ALERTS_CHANNEL_ID}"
TARGET_VERIFY="channel:${DISCORD_VERIFY_REPORTS_CHANNEL_ID}"

"${OPENCLAW_CMD[@]}" cron add \
  --name "ops-quick-health-v2" \
  --cron "*/15 * * * *" \
  --session isolated \
  --agent ops \
  --message "Run quick health checks and emit concise digest with status/evidence/next-action." \
  --announce \
  --channel discord \
  --to "${TARGET_MOBILE}"

"${OPENCLAW_CMD[@]}" cron add \
  --name "ops-deep-health-v2" \
  --cron "5 * * * *" \
  --session isolated \
  --agent ops \
  --message "Run deep incident scan. If warn/critical, include mitigation recommendation and evidence refs." \
  --announce \
  --channel discord \
  --to "${TARGET_OPS}"

"${OPENCLAW_CMD[@]}" cron add \
  --name "verify-daily-sweep-v2" \
  --cron "30 6 * * *" \
  --session isolated \
  --agent verify \
  --message "Review latest build outputs and publish verdict pass|partial|fail with top risks." \
  --announce \
  --channel discord \
  --to "${TARGET_VERIFY}"

echo "[ok] V2 discord cron jobs created for profile=${PROFILE}"
echo "[next] openclaw --profile ${PROFILE} cron list"
