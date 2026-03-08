#!/usr/bin/env bash
set -euo pipefail

PROFILE="${1:-prod}"
STATE_DIR="${HOME}/.openclaw-${PROFILE}"
CONFIG="${STATE_DIR}/openclaw.json"

if [[ ! -d "${STATE_DIR}" ]]; then
  echo "[error] profile state dir missing: ${STATE_DIR}"
  exit 1
fi

latest_backup="$(ls -1t "${CONFIG}.bak."* 2>/dev/null | head -n 1 || true)"
if [[ -z "${latest_backup}" ]]; then
  echo "[error] no backup found for ${CONFIG}"
  exit 1
fi

cp "${latest_backup}" "${CONFIG}"
echo "[ok] restored ${CONFIG} from ${latest_backup}"
echo "[next] openclaw --profile ${PROFILE} agents list --bindings"
