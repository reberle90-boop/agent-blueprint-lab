# Dev Profile Runbook

This runbook applies the agent blueprint to an isolated OpenClaw profile.
It keeps your live config untouched.

## 1) Preview changes (dry-run)

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_draft_to_dev_profile.sh dev dry-run
```

## 2) Apply to dev profile

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_draft_to_dev_profile.sh dev apply
```

## 2b) Apply V2 routing/control draft (optional)

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_v2_to_dev_profile.sh dev dry-run
./apply_v2_to_dev_profile.sh dev apply
```

## 3) Verify profile config + agents

```bash
OPENCLAW_PROFILE=dev openclaw agents list --bindings
```

## 4) Bootstrap cron jobs for ops/verify

```bash
OPENCLAW_PROFILE=dev /home/richard/gb10-llm-stack/agent-blueprint-lab/cron_bootstrap_v1.sh
OPENCLAW_PROFILE=dev openclaw cron list
```

## 5) Optional rollback

Restore from the backup printed by `apply_draft_to_dev_profile.sh`, for example:

```bash
cp ~/.openclaw-dev/openclaw.json.bak.20260308_181500 ~/.openclaw-dev/openclaw.json
```

## Notes

- Profile `dev` resolves to `~/.openclaw-dev/openclaw.json`.
- Live config remains `~/.openclaw/openclaw.json`.
- Phase 1 uses manual + cron triggering; routing bindings stay unchanged.
- V2 draft adds `control` and Discord account bindings (`control`, `ops`, `verify`) with placeholder IDs/tokens.

## 2c) Apply V3 routing + parallel roles (triage + archivist)

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_v3_checked.sh dev dry-run
./apply_v3_checked.sh dev apply
```
