# Event Routing V2

## Routing-Prinzip

- Sender und Empfaenger sind explizit.
- Keine versteckten Side-Routes.
- Jede Route hat Zweck, Prioritaet und Fallback.

## Sender

1. `human-mobile`
- Discord DM oder dedizierter Control-Channel

2. `scheduler`
- Cron Jobs (ops/verify)

3. `runtime-watcher`
- Fehler-/SLA-Events (OOM, repeated failures, queue spikes)

4. `build-pipeline`
- interne Build-Ergebnisse

## Empfaenger

1. `control` (primary ingress)
2. `build` (implementation work)
3. `verify` (quality decisions)
4. `ops` (health + incidents)
5. `mobile-overview` (Discord channel fuer dich)

## Konkrete Routen (V2)

1. User Request Route
- sender: `human-mobile`
- to: `control`
- condition: Discord account `control` oder control-channel

2. Build Dispatch Route
- sender: `control`
- to: `build`
- condition: work item type `implementation`

3. Verification Route
- sender: `build`
- to: `verify`
- condition: build result vorhanden

4. Outcome Publish Route
- sender: `verify`
- to: `control` -> `mobile-overview`
- condition: verdict erstellt

5. Health Route
- sender: `scheduler`
- to: `ops`
- condition: cron tick

6. Incident Route
- sender: `runtime-watcher`
- to: `ops` (primary), `control` (secondary)
- condition: severity `warn|critical`

## Discord Mobile Uebersicht

Empfohlene Channels:
- `#agent-control` (du -> control)
- `#agent-mobile-overview` (nur Status/Outcomes)
- `#agent-ops-alerts` (warn/critical)

Format fuer mobile Updates:
- `[SEVERITY] [AGENT] title`
- `status`
- `next action`
- `evidence refs`
