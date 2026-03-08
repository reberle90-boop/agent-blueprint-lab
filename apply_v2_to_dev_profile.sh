#!/usr/bin/env bash
set -euo pipefail

# Apply V2 agent routing draft to an isolated OpenClaw profile config.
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

ROOT_LIVE_CONFIG="${HOME}/.openclaw/openclaw.json"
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

# Ensure workspaces exist and are bootstrapped from base workspace.
for ws in \
  "${HOME}/.openclaw/workspace-control" \
  "${HOME}/.openclaw/workspace-ops" \
  "${HOME}/.openclaw/workspace-build" \
  "${HOME}/.openclaw/workspace-verify"; do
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
        "id": "control",
        "name": "Control Plane",
        "workspace": (env.HOME + "/.openclaw/workspace-control"),
        "model": {"primary": "vllm/MiniMaxAI/MiniMax-M2.5"},
        "skills": ["session-logs", "tmux"]
      },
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
    + ($list | map(select(
      .id != "main" and
      .id != "control" and
      .id != "ops" and
      .id != "build" and
      .id != "verify"
    )))
  ) |
  .bindings = (
    (.bindings // [])
    | map(select(
      (.agentId // "") != "control" and
      (.agentId // "") != "ops" and
      (.agentId // "") != "verify"
    ))
    + [
      {"agentId":"control","match":{"channel":"discord","accountId":"control"}},
      {"agentId":"ops","match":{"channel":"discord","accountId":"ops"}},
      {"agentId":"verify","match":{"channel":"discord","accountId":"verify"}}
    ]
  ) |
  .channels = (.channels // {}) |
  .channels.discord = (.channels.discord // {}) |
  .channels.discord.groupPolicy = (.channels.discord.groupPolicy // "allowlist") |
  .channels.discord.accounts = (
    (.channels.discord.accounts // {})
    + {
      "control": {
        "token": "${DISCORD_BOT_TOKEN_CONTROL}",
        "guilds": {
          "YOUR_GUILD_ID": {
            "channels": {
              "YOUR_CONTROL_CHANNEL_ID": {"allow": true, "requireMention": false},
              "YOUR_MOBILE_OVERVIEW_CHANNEL_ID": {"allow": true, "requireMention": false}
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
      }
    }
  )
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

echo "[ok] applied V2 draft to profile ${PROFILE}"
echo "[info] backup: ${DEV_CONFIG}.bak.${STAMP}"
echo "[info] config: ${DEV_CONFIG}"
echo
echo "Next:"
echo "  openclaw --profile ${PROFILE} agents list --bindings"
echo "  openclaw --profile ${PROFILE} channels status --probe"
