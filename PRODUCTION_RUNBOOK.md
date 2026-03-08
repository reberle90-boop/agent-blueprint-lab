# Production Runbook (V3)

This runbook hardens the V3 agent setup into a dedicated `prod` profile.

## 1) Preflight

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./preflight_v3_production.sh prod
```

Checks:
- required binaries (`jq`, `curl`, `openclaw`)
- vLLM `/v1/models` reachable
- model auto-detection works
- dry-run patch succeeds

## 2) Apply to prod profile

```bash
./apply_v3_production.sh prod apply
```

Result:
- writes `~/.openclaw-prod/openclaw.json`
- creates timestamped backup
- sets all V3 role models to detected served model
- keeps Discord optional (no forced env placeholders)

## 3) Verify

```bash
openclaw --profile prod agents list --bindings
openclaw --profile prod channels status --probe
```

## 4) Optional: enable Discord routing

```bash
export OPENCLAW_ENABLE_DISCORD=1
export DISCORD_GUILD_ID=...
export DISCORD_BOT_TOKEN_CONTROL=...
export DISCORD_CHANNEL_CONTROL=...
# add more role pairs as needed:
# DISCORD_BOT_TOKEN_TRIAGE + DISCORD_CHANNEL_TRIAGE
# DISCORD_BOT_TOKEN_OPS + DISCORD_CHANNEL_OPS
# DISCORD_BOT_TOKEN_VERIFY + DISCORD_CHANNEL_VERIFY
# DISCORD_BOT_TOKEN_ARCHIVIST + DISCORD_CHANNEL_ARCHIVIST

./preflight_v3_production.sh prod
./apply_v3_production.sh prod apply
```

## 5) Rollback

```bash
./rollback_profile.sh prod
```

Restores latest `~/.openclaw-prod/openclaw.json.bak.*`.

## 6) Notes

- Override model explicitly if needed:
  - `OPENCLAW_VLLM_MODEL_ID=cyankiwi/MiniMax-M2.5-AWQ-4bit`
- Override model endpoint:
  - `OPENCLAW_VLLM_MODELS_URL=http://127.0.0.1:18110/v1/models`
