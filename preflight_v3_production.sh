#!/usr/bin/env bash
set -euo pipefail

PROFILE="${1:-prod}"
VLLM_MODELS_URL="${OPENCLAW_VLLM_MODELS_URL:-http://127.0.0.1:18110/v1/models}"
ENABLE_DISCORD="${OPENCLAW_ENABLE_DISCORD:-0}"

need_cmd() {
  local c="$1"
  if ! command -v "$c" >/dev/null 2>&1; then
    echo "[error] missing command: $c"
    exit 1
  fi
}

need_cmd jq
need_cmd curl
need_cmd openclaw

if ! curl -fsS --max-time 5 "${VLLM_MODELS_URL}" >/tmp/openclaw_vllm_models.json; then
  echo "[error] vLLM /v1/models not reachable at ${VLLM_MODELS_URL}"
  exit 1
fi

MODEL_ID="$(jq -r '.data[0].id // empty' /tmp/openclaw_vllm_models.json)"
if [[ -z "${MODEL_ID}" ]]; then
  echo "[error] vLLM reachable but no model listed at ${VLLM_MODELS_URL}"
  exit 1
fi

echo "[ok] vLLM model detected: ${MODEL_ID}"

if [[ "${ENABLE_DISCORD}" == "1" ]]; then
  if [[ -z "${DISCORD_GUILD_ID:-}" ]]; then
    echo "[error] OPENCLAW_ENABLE_DISCORD=1 requires DISCORD_GUILD_ID"
    exit 1
  fi

  valid_roles=0
  for role in TRIAGE CONTROL OPS VERIFY ARCHIVIST; do
    token_var="DISCORD_BOT_TOKEN_${role}"
    channel_var="DISCORD_CHANNEL_${role}"
    token="${!token_var:-}"
    channel="${!channel_var:-}"
    if [[ -n "${token}" && -n "${channel}" ]]; then
      valid_roles=$((valid_roles + 1))
    fi
  done

  if [[ "${valid_roles}" -eq 0 ]]; then
    echo "[error] Discord enabled but no complete token+channel role pair provided"
    exit 1
  fi

  echo "[ok] Discord role pairs configured: ${valid_roles}"
fi

/home/richard/gb10-llm-stack/agent-blueprint-lab/apply_v3_production.sh "${PROFILE}" dry-run >/tmp/openclaw_prod_dryrun.diff

echo "[ok] production dry-run succeeded for profile=${PROFILE}"
echo "[next] apply with: /home/richard/gb10-llm-stack/agent-blueprint-lab/apply_v3_production.sh ${PROFILE} apply"
