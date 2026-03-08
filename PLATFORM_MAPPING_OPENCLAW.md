# Platform Mapping: OpenClaw

Dieses Dokument mappt die agnostischen Primitives auf OpenClaw-Konzepte.

## Primitive -> OpenClaw

- Agent -> `agents.list[]`
- Role -> Workspace-Instruktionen (`AGENTS.md`, `SOUL.md`, Skills)
- Trigger (event) -> `bindings[]`
- Trigger (time) -> `openclaw cron add ... --agent <id>`
- Guardrails -> Workspace-Regeln + Runtime Policies
- Evidence -> Logs, Cron-Runs, Artifacts im Workspace/Repo

## Empfohlene Agent-IDs (Start)

- `main` (default, bestehend)
- `ops` (Monitoring/Incidents)
- `build` (Implementierung)
- `verify` (Review/Gates)

## Bindings-Prinzip

- Routing moeglichst explizit per channel/account/peer.
- Keine impliziten Wildcards in kritischen Kanaelen.
- Ein Fallback auf `main` nur fuer unkritische Kontexte.

## Cron-Prinzip

- Isolierte Jobs fuer Background-Arbeit:
  - `--session isolated`
  - `--agent <id>`
- Wake-Modus bewusst waehlen:
  - `now` fuer incident/schnelle Reaktion
  - `next-heartbeat` fuer low-priority Tasks

## Safety beim Rollout

1. Zuerst nur `ops` als neuer Agent, read-only Aufgaben.
2. Danach `build` fuer klar begrenzte Workflows.
3. `verify` zuletzt als verpflichtendes Gate fuer kritische Loops.

## Noch offen vor Live-Umsetzung

- Exakte Trigger-Bindings je Kanal/Account
- Konkrete Cron-Zeitplaene (lokale Zeitzone + stagger)
- Skill-Allowlist je Agent
- Abbruch-/Eskalationsmatrix finalisieren
