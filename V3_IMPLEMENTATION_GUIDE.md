# V3 Implementation Guide

V3 erweitert V2 um `triage` und `archivist` fuer mehr Parallelitaet und saubere Evidence-Pipelines.

## Was ist neu in V3

1. Neue Rollen:
- `triage`: Intake, Priorisierung, Fan-out Vorbereitung
- `archivist`: Evidence-Konsolidierung, Abschlussreports

2. Erweiterte Routing-Topologie:
- Human ingress -> `triage`
- `triage` -> `control` -> `build`
- `build` -> `verify`
- `verify` + `ops` -> `archivist`

3. Hoehere Parallelitaet:
- `agents.defaults.maxConcurrent = 8`
- `subagents.maxConcurrent = 12`

## Artefakte

- Draft: `OPENCLAW_PATCH_DRAFT_V3.jsonc`
- Apply: `apply_v3_to_dev_profile.sh`
- Checked apply: `apply_v3_checked.sh`
- Validation report: `mini-claw-core/reports/v3-dry-run-report.md`

## Setup (dev Profil)

## 1) V3 Validator laufen lassen

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab/mini-claw-core
npm run report:v3
```

## 2) Checked Dry-Run

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_v3_checked.sh dev dry-run
```

## 3) Anwenden

```bash
./apply_v3_checked.sh dev apply
```

## 4) Verifizieren

```bash
openclaw --profile dev agents list --bindings
openclaw --profile dev channels status --probe
openclaw --profile dev cron list
```

## Discord Tokens/IDs (ersetzen)

Im dev-config placeholders ersetzen:
- `YOUR_GUILD_ID`
- `YOUR_CONTROL_CHANNEL_ID`
- `YOUR_CONTROL_PLANE_CHANNEL_ID`
- `YOUR_OPS_ALERTS_CHANNEL_ID`
- `YOUR_VERIFY_REPORTS_CHANNEL_ID`
- `YOUR_MOBILE_OVERVIEW_CHANNEL_ID`

Env tokens:
- `DISCORD_BOT_TOKEN_TRIAGE`
- `DISCORD_BOT_TOKEN_CONTROL`
- `DISCORD_BOT_TOKEN_OPS`
- `DISCORD_BOT_TOKEN_VERIFY`
- `DISCORD_BOT_TOKEN_ARCHIVIST`

## Canary Plan

1. Phase A (24h):
- nur `ops` + `archivist` beobachten
- Spam/Signal ratio kalibrieren

2. Phase B:
- `triage -> control -> build` mit kleinen WorkItems

3. Phase C:
- `build -> verify -> archivist` end-to-end

## Rollback

```bash
cp ~/.openclaw-dev/openclaw.json.bak.<timestamp> ~/.openclaw-dev/openclaw.json
```
