#!/usr/bin/env bash
set -euo pipefail

# Production-grade V3 apply.
# - No mandatory Discord env placeholders.
# - Model auto-detection from vLLM /v1/models.
# - Safe backups + dry-run support.
#
# Usage:
#   ./apply_v3_production.sh [profile] [dry-run|apply]
#
# Optional env:
#   OPENCLAW_SOURCE_PROFILE=dev
#   OPENCLAW_VLLM_MODELS_URL=http://127.0.0.1:18110/v1/models
#   OPENCLAW_VLLM_MODEL_ID=cyankiwi/MiniMax-M2.5-AWQ-4bit
#   OPENCLAW_AGENTS_MAX_CONCURRENT=8
#   OPENCLAW_SUBAGENTS_MAX_CONCURRENT=12
#   OPENCLAW_ENABLE_DISCORD=1
#   DISCORD_GUILD_ID=...
#   DISCORD_BOT_TOKEN_CONTROL=...
#   DISCORD_CHANNEL_CONTROL=...
#   DISCORD_BOT_TOKEN_TRIAGE=...
#   DISCORD_CHANNEL_TRIAGE=...
#   DISCORD_BOT_TOKEN_OPS=...
#   DISCORD_CHANNEL_OPS=...
#   DISCORD_BOT_TOKEN_VERIFY=...
#   DISCORD_CHANNEL_VERIFY=...
#   DISCORD_BOT_TOKEN_ARCHIVIST=...
#   DISCORD_CHANNEL_ARCHIVIST=...

PROFILE="${1:-prod}"
MODE="${2:-dry-run}" # dry-run | apply

if [[ "${MODE}" != "apply" && "${MODE}" != "dry-run" ]]; then
  echo "[error] mode must be 'apply' or 'dry-run'"
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "[error] jq is required. install: sudo apt install -y jq"
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "[error] curl is required."
  exit 1
fi

SOURCE_PROFILE="${OPENCLAW_SOURCE_PROFILE:-dev}"
ROOT_LIVE_CONFIG="${HOME}/.openclaw/openclaw.json"
SOURCE_CONFIG="${HOME}/.openclaw-${SOURCE_PROFILE}/openclaw.json"
STATE_DIR="${HOME}/.openclaw-${PROFILE}"
TARGET_CONFIG="${STATE_DIR}/openclaw.json"
VLLM_MODELS_URL="${OPENCLAW_VLLM_MODELS_URL:-http://127.0.0.1:18110/v1/models}"
AGENTS_MAX_CONCURRENT="${OPENCLAW_AGENTS_MAX_CONCURRENT:-8}"
SUBAGENTS_MAX_CONCURRENT="${OPENCLAW_SUBAGENTS_MAX_CONCURRENT:-12}"
ENABLE_DISCORD="${OPENCLAW_ENABLE_DISCORD:-0}"

if [[ ! -f "${ROOT_LIVE_CONFIG}" ]]; then
  echo "[error] live config not found: ${ROOT_LIVE_CONFIG}"
  exit 1
fi

mkdir -p "${STATE_DIR}"
if [[ ! -f "${TARGET_CONFIG}" ]]; then
  if [[ -f "${SOURCE_CONFIG}" ]]; then
    cp "${SOURCE_CONFIG}" "${TARGET_CONFIG}"
    echo "[info] seeded target config from source profile: ${SOURCE_PROFILE}"
  else
    cp "${ROOT_LIVE_CONFIG}" "${TARGET_CONFIG}"
    echo "[info] seeded target config from live config"
  fi
fi

for ws in \
  "${HOME}/.openclaw/workspace-triage" \
  "${HOME}/.openclaw/workspace-control" \
  "${HOME}/.openclaw/workspace-ops" \
  "${HOME}/.openclaw/workspace-build" \
  "${HOME}/.openclaw/workspace-verify" \
  "${HOME}/.openclaw/workspace-archivist"; do
  mkdir -p "${ws}"
done

resolve_model_id() {
  local configured="${OPENCLAW_VLLM_MODEL_ID:-}"
  if [[ -n "${configured}" ]]; then
    echo "${configured#vllm/}"
    return 0
  fi

  local detected=""
  detected="$(curl -fsS --max-time 3 "${VLLM_MODELS_URL}" 2>/dev/null | jq -r '.data[0].id // empty' || true)"
  if [[ -n "${detected}" ]]; then
    echo "${detected#vllm/}"
    return 0
  fi

  detected="$(jq -r '.agents.defaults.model.primary // (.agents.list[]? | select(.default == true) | .model.primary) // empty' "${TARGET_CONFIG}" | head -n 1 || true)"
  if [[ -n "${detected}" ]]; then
    echo "${detected#vllm/}"
    return 0
  fi

  echo "cyankiwi/MiniMax-M2.5-AWQ-4bit"
}

MODEL_ID="$(resolve_model_id)"
MODEL_PRIMARY="vllm/${MODEL_ID}"
echo "[info] model.primary=${MODEL_PRIMARY}"

TMP_OUT="$(mktemp)"

jq \
  --arg model_primary "${MODEL_PRIMARY}" \
  --argjson agents_max "${AGENTS_MAX_CONCURRENT}" \
  --argjson subagents_max "${SUBAGENTS_MAX_CONCURRENT}" \
  '
  .agents = (.agents // {}) |
  .agents.defaults = (.agents.defaults // {}) |
  .agents.defaults.model = (.agents.defaults.model // {"primary": $model_primary}) |
  .agents.defaults.model.primary = $model_primary |
  .agents.defaults.maxConcurrent = $agents_max |
  .agents.defaults.subagents = (.agents.defaults.subagents // {}) |
  .agents.defaults.subagents.maxConcurrent = $subagents_max |
  (.agents.list // []) as $list |
  ($list | map(select(.id == "main")) | .[0]) as $main |
  .agents.list = (
    [
      ($main // {
        "id": "main",
        "name": "Main Agent",
        "workspace": (.agents.defaults.workspace // (env.HOME + "/.openclaw/workspace")),
        "default": true
      } | .workspace = (env.HOME + "/.openclaw/workspace")),
      {
        "id": "triage",
        "name": "Triage",
        "workspace": (env.HOME + "/.openclaw/workspace-triage"),
        "model": {"primary": $model_primary},
        "skills": ["session-logs", "tmux"]
      },
      {
        "id": "control",
        "name": "Control Plane",
        "workspace": (env.HOME + "/.openclaw/workspace-control"),
        "model": {"primary": $model_primary},
        "skills": ["session-logs", "tmux"]
      },
      {
        "id": "ops",
        "name": "Ops Sentinel",
        "workspace": (env.HOME + "/.openclaw/workspace-ops"),
        "model": {"primary": $model_primary},
        "skills": ["healthcheck", "session-logs", "tmux"]
      },
      {
        "id": "build",
        "name": "Builder",
        "workspace": (env.HOME + "/.openclaw/workspace-build"),
        "model": {"primary": $model_primary},
        "skills": ["coding-agent", "github", "session-logs"]
      },
      {
        "id": "verify",
        "name": "Verifier",
        "workspace": (env.HOME + "/.openclaw/workspace-verify"),
        "model": {"primary": $model_primary},
        "skills": ["github", "session-logs"]
      },
      {
        "id": "archivist",
        "name": "Archivist",
        "workspace": (env.HOME + "/.openclaw/workspace-archivist"),
        "model": {"primary": $model_primary},
        "skills": ["session-logs", "github"]
      }
    ] + ($list | map(select(
      .id != "main" and
      .id != "triage" and
      .id != "control" and
      .id != "ops" and
      .id != "build" and
      .id != "verify" and
      .id != "archivist"
    )))
  ) |
  .bindings = (
    (.bindings // [])
    | map(select(
      (.agentId // "") != "control" and
      (.agentId // "") != "triage" and
      (.agentId // "") != "ops" and
      (.agentId // "") != "verify" and
      (.agentId // "") != "archivist"
    ))
  ) |
  .channels = (.channels // {}) |
  .channels.discord = (.channels.discord // {}) |
  .channels.discord.accounts = ((.channels.discord.accounts // {}) | del(.triage, .control, .ops, .verify, .archivist))
  ' "${TARGET_CONFIG}" > "${TMP_OUT}"

if [[ "${ENABLE_DISCORD}" == "1" ]]; then
  if [[ -z "${DISCORD_GUILD_ID:-}" ]]; then
    echo "[error] OPENCLAW_ENABLE_DISCORD=1 requires DISCORD_GUILD_ID"
    rm -f "${TMP_OUT}"
    exit 1
  fi

  ACCOUNTS_JSON="$(mktemp)"
  BINDINGS_JSON="$(mktemp)"
  echo '{}' > "${ACCOUNTS_JSON}"
  echo '[]' > "${BINDINGS_JSON}"

  add_role() {
    local role="$1"
    local token_var="$2"
    local channel_var="$3"
    local token="${!token_var:-}"
    local channel="${!channel_var:-}"

    if [[ -z "${token}" || -z "${channel}" ]]; then
      echo "[warn] skipping discord role=${role}; missing ${token_var} or ${channel_var}"
      return 0
    fi

    local t1
    t1="$(mktemp)"
    jq \
      --arg id "${role}" \
      --arg tok "${token}" \
      --arg gid "${DISCORD_GUILD_ID}" \
      --arg ch "${channel}" \
      '. + {
        ($id): {
          "token": $tok,
          "guilds": {
            ($gid): {
              "channels": {
                ($ch): {"allow": true, "requireMention": false}
              }
            }
          }
        }
      }' "${ACCOUNTS_JSON}" > "${t1}"
    mv "${t1}" "${ACCOUNTS_JSON}"

    local t2
    t2="$(mktemp)"
    jq --arg rid "${role}" '. + [{"agentId": $rid, "match": {"channel":"discord", "accountId": $rid}}]' "${BINDINGS_JSON}" > "${t2}"
    mv "${t2}" "${BINDINGS_JSON}"
  }

  add_role "triage" "DISCORD_BOT_TOKEN_TRIAGE" "DISCORD_CHANNEL_TRIAGE"
  add_role "control" "DISCORD_BOT_TOKEN_CONTROL" "DISCORD_CHANNEL_CONTROL"
  add_role "ops" "DISCORD_BOT_TOKEN_OPS" "DISCORD_CHANNEL_OPS"
  add_role "verify" "DISCORD_BOT_TOKEN_VERIFY" "DISCORD_CHANNEL_VERIFY"
  add_role "archivist" "DISCORD_BOT_TOKEN_ARCHIVIST" "DISCORD_CHANNEL_ARCHIVIST"

  if [[ "$(jq 'length' "${ACCOUNTS_JSON}")" -eq 0 ]]; then
    echo "[error] OPENCLAW_ENABLE_DISCORD=1 but no valid role token/channel pair provided"
    rm -f "${TMP_OUT}" "${ACCOUNTS_JSON}" "${BINDINGS_JSON}"
    exit 1
  fi

  TMP2="$(mktemp)"
  jq \
    --argjson accounts "$(cat "${ACCOUNTS_JSON}")" \
    --argjson bindings "$(cat "${BINDINGS_JSON}")" \
    '
    .channels.discord.groupPolicy = (.channels.discord.groupPolicy // "allowlist") |
    .channels.discord.accounts = ((.channels.discord.accounts // {}) + $accounts) |
    .bindings = ((.bindings // []) + $bindings)
    ' "${TMP_OUT}" > "${TMP2}"
  mv "${TMP2}" "${TMP_OUT}"

  rm -f "${ACCOUNTS_JSON}" "${BINDINGS_JSON}"
fi

if [[ "${MODE}" == "dry-run" ]]; then
  echo "[info] dry-run only; no file changed"
  echo "[info] profile=${PROFILE}"
  echo "[info] state_dir=${STATE_DIR}"
  echo "[info] config=${TARGET_CONFIG}"
  echo "[info] discord_enabled=${ENABLE_DISCORD}"
  echo "--- DIFF START ---"
  diff -u "${TARGET_CONFIG}" "${TMP_OUT}" || true
  echo "--- DIFF END ---"
  rm -f "${TMP_OUT}"
  exit 0
fi

STAMP="$(date +%Y%m%d_%H%M%S)"
cp "${TARGET_CONFIG}" "${TARGET_CONFIG}.bak.${STAMP}"
mv "${TMP_OUT}" "${TARGET_CONFIG}"

echo "[ok] applied V3 production profile patch"
echo "[info] profile=${PROFILE}"
echo "[info] backup=${TARGET_CONFIG}.bak.${STAMP}"
echo "[info] config=${TARGET_CONFIG}"
echo "[next] openclaw --profile ${PROFILE} agents list --bindings"
echo "[next] openclaw --profile ${PROFILE} channels status --probe"
