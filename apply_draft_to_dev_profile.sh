#!/usr/bin/env bash
set -euo pipefail

# Apply agent blueprint draft to an isolated OpenClaw profile config.
# Default profile is "dev" -> ~/.openclaw-dev/openclaw.json
# This script does NOT touch ~/.openclaw/openclaw.json.

PROFILE="${1:-dev}"
MODE="${2:-apply}" # apply | dry-run

if [[ "${MODE}" != "apply" && "${MODE}" != "dry-run" ]]; then
  echo "[error] mode must be 'apply' or 'dry-run'"
  echo "usage: $0 [profile] [apply|dry-run]"
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "[error] jq is required."
  echo "install: sudo apt install -y jq"
  exit 1
fi

ROOT_LIVE_STATE="${HOME}/.openclaw"
ROOT_LIVE_CONFIG="${ROOT_LIVE_STATE}/openclaw.json"
STATE_DIR="${HOME}/.openclaw-${PROFILE}"
DEV_CONFIG="${STATE_DIR}/openclaw.json"

if [[ ! -f "${ROOT_LIVE_CONFIG}" ]]; then
  echo "[error] live config not found: ${ROOT_LIVE_CONFIG}"
  exit 1
fi

mkdir -p "${STATE_DIR}"

if [[ ! -f "${DEV_CONFIG}" ]]; then
  cp "${ROOT_LIVE_CONFIG}" "${DEV_CONFIG}"
  echo "[info] seeded dev config from live config"
fi

mkdir -p "${HOME}/.openclaw/workspace-ops" "${HOME}/.openclaw/workspace-build" "${HOME}/.openclaw/workspace-verify"
for ws in "${HOME}/.openclaw/workspace-ops" "${HOME}/.openclaw/workspace-build" "${HOME}/.openclaw/workspace-verify"; do
  for f in AGENTS.md SOUL.md USER.md TOOLS.md HEARTBEAT.md IDENTITY.md; do
    src="${HOME}/.openclaw/workspace/${f}"
    dst="${ws}/${f}"
    if [[ -f "${src}" && ! -f "${dst}" ]]; then
      cp "${src}" "${dst}"
    fi
  done
done

TMP_OUT="$(mktemp)"

jq '
  .agents = (.agents // {}) |
  .agents.defaults = (.agents.defaults // {}) |
  .agents.defaults.model = (.agents.defaults.model // {"primary": "vllm/MiniMaxAI/MiniMax-M2.5"}) |
  .agents.defaults.maxConcurrent = (.agents.defaults.maxConcurrent // 4) |
  .agents.defaults.subagents = (.agents.defaults.subagents // {}) |
  .agents.defaults.subagents.maxConcurrent = (.agents.defaults.subagents.maxConcurrent // 8) |
  (.agents.list // []) as $list |
  ($list | map(select(.id == "main")) | .[0]) as $main |
  .agents.list = (
    [
      ($main // {
        "id": "main",
        "name": "Main Agent",
        "workspace": (.agents.defaults.workspace // (env.HOME + "/.openclaw/workspace")),
        "default": true
      }),
      {
        "id": "ops",
        "name": "Ops Sentinel",
        "workspace": (env.HOME + "/.openclaw/workspace-ops"),
        "model": {"primary": "vllm/MiniMaxAI/MiniMax-M2.5"},
        "skills": ["healthcheck", "session-logs", "tmux"]
      },
      {
        "id": "build",
        "name": "Builder",
        "workspace": (env.HOME + "/.openclaw/workspace-build"),
        "model": {"primary": "vllm/MiniMaxAI/MiniMax-M2.5"},
        "skills": ["coding-agent", "github", "session-logs"]
      },
      {
        "id": "verify",
        "name": "Verifier",
        "workspace": (env.HOME + "/.openclaw/workspace-verify"),
        "model": {"primary": "vllm/MiniMaxAI/MiniMax-M2.5"},
        "skills": ["session-logs", "github"]
      }
    ]
    + ($list | map(select(.id != "main" and .id != "ops" and .id != "build" and .id != "verify")))
  ) |
  .bindings = (.bindings // [])
' "${DEV_CONFIG}" > "${TMP_OUT}"

if [[ "${MODE}" == "dry-run" ]]; then
  echo "[info] dry-run only; no file changed"
  echo "[info] profile=${PROFILE}"
  echo "[info] state_dir=${STATE_DIR}"
  echo "[info] config=${DEV_CONFIG}"
  echo "--- DIFF START ---"
  diff -u "${DEV_CONFIG}" "${TMP_OUT}" || true
  echo "--- DIFF END ---"
  rm -f "${TMP_OUT}"
  exit 0
fi

STAMP="$(date +%Y%m%d_%H%M%S)"
cp "${DEV_CONFIG}" "${DEV_CONFIG}.bak.${STAMP}"
mv "${TMP_OUT}" "${DEV_CONFIG}"

echo "[ok] applied blueprint draft to dev profile"
echo "[info] backup: ${DEV_CONFIG}.bak.${STAMP}"
echo "[info] profile: ${PROFILE}"
echo "[info] state dir: ${STATE_DIR}"
echo "[info] config: ${DEV_CONFIG}"
echo
echo "Next:"
echo "  OPENCLAW_PROFILE=${PROFILE} openclaw agents list --bindings"
echo "  OPENCLAW_PROFILE=${PROFILE} openclaw cron list"
