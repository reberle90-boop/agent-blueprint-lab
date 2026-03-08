#!/usr/bin/env bash
set -euo pipefail

PROFILE="${1:-dev}"
MODE="${2:-apply}" # apply | dry-run

if [[ "${MODE}" != "apply" && "${MODE}" != "dry-run" ]]; then
  echo "[error] mode must be 'apply' or 'dry-run'"
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "[error] jq is required. install: sudo apt install -y jq"
  exit 1
fi

ROOT_LIVE_CONFIG="${HOME}/.openclaw/openclaw.json"
STATE_DIR="${HOME}/.openclaw-${PROFILE}"
DEV_CONFIG="${STATE_DIR}/openclaw.json"
VLLM_MODELS_URL="${OPENCLAW_VLLM_MODELS_URL:-http://127.0.0.1:18110/v1/models}"

if [[ ! -f "${ROOT_LIVE_CONFIG}" ]]; then
  echo "[error] live config not found: ${ROOT_LIVE_CONFIG}"
  exit 1
fi

mkdir -p "${STATE_DIR}"
if [[ ! -f "${DEV_CONFIG}" ]]; then
  cp "${ROOT_LIVE_CONFIG}" "${DEV_CONFIG}"
  echo "[info] seeded dev config from live config"
fi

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

  detected="$(jq -r '.agents.defaults.model.primary // (.agents.list[]? | select(.default == true) | .model.primary) // empty' "${DEV_CONFIG}" | head -n 1 || true)"
  if [[ -n "${detected}" ]]; then
    echo "${detected#vllm/}"
    return 0
  fi

  echo "cyankiwi/MiniMax-M2.5-AWQ-4bit"
}

MODEL_ID="$(resolve_model_id)"
MODEL_PRIMARY="vllm/${MODEL_ID}"
echo "[info] model.primary=${MODEL_PRIMARY}"

for ws in \
  "${HOME}/.openclaw/workspace-triage" \
  "${HOME}/.openclaw/workspace-control" \
  "${HOME}/.openclaw/workspace-ops" \
  "${HOME}/.openclaw/workspace-build" \
  "${HOME}/.openclaw/workspace-verify" \
  "${HOME}/.openclaw/workspace-archivist"; do
  mkdir -p "${ws}"
  for f in AGENTS.md SOUL.md USER.md TOOLS.md HEARTBEAT.md IDENTITY.md; do
    src="${HOME}/.openclaw/workspace/${f}"
    dst="${ws}/${f}"
    if [[ -f "${src}" && ! -f "${dst}" ]]; then
      cp "${src}" "${dst}"
    fi
  done
done

TMP_OUT="$(mktemp)"

jq --arg model_primary "${MODEL_PRIMARY}" '
  .agents = (.agents // {}) |
  .agents.defaults = (.agents.defaults // {}) |
  .agents.defaults.model = (.agents.defaults.model // {"primary": $model_primary}) |
  .agents.defaults.model.primary = $model_primary |
  .agents.defaults.maxConcurrent = 8 |
  .agents.defaults.subagents = (.agents.defaults.subagents // {}) |
  .agents.defaults.subagents.maxConcurrent = 12 |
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
    + [
      {"agentId":"triage","match":{"channel":"discord","accountId":"triage"}},
      {"agentId":"control","match":{"channel":"discord","accountId":"control"}},
      {"agentId":"ops","match":{"channel":"discord","accountId":"ops"}},
      {"agentId":"verify","match":{"channel":"discord","accountId":"verify"}},
      {"agentId":"archivist","match":{"channel":"discord","accountId":"archivist"}}
    ]
  ) |
  .channels = (.channels // {}) |
  .channels.discord = (.channels.discord // {}) |
  .channels.discord.groupPolicy = (.channels.discord.groupPolicy // "allowlist") |
  .channels.discord.accounts = ((.channels.discord.accounts // {}) + {
    "triage": {
      "token": "${DISCORD_BOT_TOKEN_TRIAGE}",
      "guilds": {
        "YOUR_GUILD_ID": {
          "channels": {
            "YOUR_CONTROL_CHANNEL_ID": {"allow": true, "requireMention": false}
          }
        }
      }
    },
    "control": {
      "token": "${DISCORD_BOT_TOKEN_CONTROL}",
      "guilds": {
        "YOUR_GUILD_ID": {
          "channels": {
            "YOUR_CONTROL_PLANE_CHANNEL_ID": {"allow": true, "requireMention": false}
          }
        }
      }
    },
    "ops": {
      "token": "${DISCORD_BOT_TOKEN_OPS}",
      "guilds": {
        "YOUR_GUILD_ID": {
          "channels": {
            "YOUR_OPS_ALERTS_CHANNEL_ID": {"allow": true, "requireMention": false}
          }
        }
      }
    },
    "verify": {
      "token": "${DISCORD_BOT_TOKEN_VERIFY}",
      "guilds": {
        "YOUR_GUILD_ID": {
          "channels": {
            "YOUR_VERIFY_REPORTS_CHANNEL_ID": {"allow": true, "requireMention": false}
          }
        }
      }
    },
    "archivist": {
      "token": "${DISCORD_BOT_TOKEN_ARCHIVIST}",
      "guilds": {
        "YOUR_GUILD_ID": {
          "channels": {
            "YOUR_MOBILE_OVERVIEW_CHANNEL_ID": {"allow": true, "requireMention": false}
          }
        }
      }
    }
  })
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

echo "[ok] applied V3 draft to profile ${PROFILE}"
echo "[info] backup: ${DEV_CONFIG}.bak.${STAMP}"
echo "[info] config: ${DEV_CONFIG}"
echo "[next] openclaw --profile ${PROFILE} agents list --bindings"
