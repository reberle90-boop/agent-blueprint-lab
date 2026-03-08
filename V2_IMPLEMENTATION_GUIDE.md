# V2 Implementation Guide

Diese Doku beschreibt, wie du das V2-Agentensystem im `dev`-Profil aufsetzt und betreibst.

## Ziel

Ein kontrolliertes Multi-Agent-System mit:
- klarer Control Plane
- nachvollziehbarem Event Routing
- mobiler Discord-Uebersicht

## Bestandteile

- Architektur: `RUNTIME_ARCH_V2.md`
- Event Routing: `EVENT_ROUTING_V2.md`
- Guardrails: `GUARDRAILS_V2.md`
- State Machine: `STATE_MACHINE_V2.md`
- OpenClaw Draft: `OPENCLAW_PATCH_DRAFT_V2.jsonc`
- Apply Script: `apply_v2_to_dev_profile.sh`
- Discord Cron Bootstrap: `cron_bootstrap_v2_discord.sh`

## Agenten (V2)

1. `main`
- standardmaessiger Human-facing Agent

2. `control`
- Eingang fuer Auftraege
- routet Workloads weiter

3. `build`
- implementiert Aufgaben

4. `verify`
- Qualitaetsgate (`pass|partial|fail`)

5. `ops`
- runtime health/incident monitoring

## Event Routing (Kurzform)

1. Human -> `control`
2. `control` -> `build`
3. `build` -> `verify`
4. `verify` -> `control` -> Discord `mobile-overview`
5. Scheduler -> `ops` / `verify`

## Discord Mobile Layout (empfohlen)

1. `#agent-control`
- deine Befehle an `control`

2. `#agent-mobile-overview`
- komprimierte Status-Digests

3. `#agent-ops-alerts`
- warn/critical incidents

4. `#agent-verify-reports`
- QA/Regression Reports

## Voraussetzungen

1. OpenClaw CLI ist lauffaehig.
2. `jq` ist installiert.
3. Discord Bot Tokens vorhanden.
4. Guild/Channel IDs bekannt.

## Setup (dev Profil)

## 1) Dry-Run

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab
./apply_v2_to_dev_profile.sh dev dry-run
```

## 2) Anwenden

```bash
./apply_v2_to_dev_profile.sh dev apply
```

## 3) Platzhalter in `~/.openclaw-dev/openclaw.json` ersetzen

Ersetze:
- `YOUR_GUILD_ID`
- `YOUR_CONTROL_CHANNEL_ID`
- `YOUR_MOBILE_OVERVIEW_CHANNEL_ID`
- `YOUR_OPS_ALERTS_CHANNEL_ID`
- `YOUR_VERIFY_REPORTS_CHANNEL_ID`

und setze Tokens via Env oder SecretRefs:
- `DISCORD_BOT_TOKEN_CONTROL`
- `DISCORD_BOT_TOKEN_OPS`
- `DISCORD_BOT_TOKEN_VERIFY`

## 4) Verifizieren

```bash
openclaw --profile dev agents list --bindings
openclaw --profile dev channels status --probe
```

## 5) Discord-Cron-Jobs anlegen

```bash
export OPENCLAW_PROFILE=dev
export DISCORD_MOBILE_OVERVIEW_CHANNEL_ID=<channel_id>
export DISCORD_OPS_ALERTS_CHANNEL_ID=<channel_id>
export DISCORD_VERIFY_REPORTS_CHANNEL_ID=<channel_id>

/home/richard/gb10-llm-stack/agent-blueprint-lab/cron_bootstrap_v2_discord.sh
openclaw --profile dev cron list
```

## Canary Betrieb (empfohlen)

Phase A (24h):
- nur `ops` Jobs beobachten
- auf false positives/Spam pruefen

Phase B:
- `control` routing aktiv testen
- ein kleiner `build -> verify` loop

Phase C:
- mobile overview finalisieren
- Frequenz/Format tunen

## Betriebsregeln

1. Keine Live-`~/.openclaw/openclaw.json` Aenderungen waehrend Canary.
2. Kritische Aktionen nur mit `control` + `verify` Gate.
3. Jeder wichtige Run braucht Evidence Referenzen.

## Rollback

Backup-Datei aus Apply-Ausgabe zurueckkopieren, z. B.:

```bash
cp ~/.openclaw-dev/openclaw.json.bak.<timestamp> ~/.openclaw-dev/openclaw.json
```

Optional Cron clean:

```bash
openclaw --profile dev cron list
openclaw --profile dev cron remove <job-id>
```

## Troubleshooting

1. `Missing env var ...`:
- fehlende Token/Env-Variablen setzen.

2. Discord antwortet nicht:
- Bot-Intents pruefen (Message Content).
- Guild/Channel allowlist + `requireMention` pruefen.
- `openclaw --profile dev channels status --probe`.

3. Unerwartetes Routing:
- `openclaw --profile dev agents list --bindings` pruefen.
- auf kollidierende Bindings achten.
