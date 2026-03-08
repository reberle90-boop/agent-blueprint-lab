#!/usr/bin/env bash
set -euo pipefail

# Validate V2 draft first, then apply to target profile.
# Usage:
#   ./apply_v2_checked.sh [profile] [dry-run|apply]

PROFILE="${1:-dev}"
MODE="${2:-apply}"

if [[ "${MODE}" != "dry-run" && "${MODE}" != "apply" ]]; then
  echo "[error] mode must be dry-run or apply"
  exit 1
fi

LAB_DIR="/home/richard/gb10-llm-stack/agent-blueprint-lab"
CORE_DIR="${LAB_DIR}/mini-claw-core"
REPORT_PATH="${CORE_DIR}/reports/v2-dry-run-report.md"

echo "[info] validating V2 draft..."
(
  cd "${CORE_DIR}"
  npm run -s report:v2 >/dev/null
)

if [[ ! -f "${REPORT_PATH}" ]]; then
  echo "[error] report not generated: ${REPORT_PATH}"
  exit 1
fi

if ! grep -q "status: OK" "${REPORT_PATH}"; then
  echo "[error] validator did not return status OK"
  echo "[hint] inspect report: ${REPORT_PATH}"
  exit 1
fi

if [[ "${MODE}" == "dry-run" ]]; then
  echo "[ok] validation passed; running profile dry-run"
  "${LAB_DIR}/apply_v2_to_dev_profile.sh" "${PROFILE}" dry-run
  exit 0
fi

echo "[ok] validation passed; applying V2 to profile=${PROFILE}"
"${LAB_DIR}/apply_v2_to_dev_profile.sh" "${PROFILE}" apply

echo "[next] verify:"
echo "  openclaw --profile ${PROFILE} agents list --bindings"
echo "  openclaw --profile ${PROFILE} cron list"
