# Current State

## Verfuegbare Quellen (bereits vorhanden)

- OpenClaw Basis-Workspace:
  - `~/.openclaw/workspace/AGENTS.md`
  - `~/.openclaw/workspace/SOUL.md`
  - `~/.openclaw/workspace/USER.md`
  - `~/.openclaw/workspace/TOOLS.md`
  - `~/.openclaw/workspace/HEARTBEAT.md`
- Detail-Projekt mit vorbereiteten Denkstrukturen:
  - `~/.openclaw-dev/workspace/info-classification-framework_detail/skills.md`
  - `~/.openclaw-dev/workspace/info-classification-framework_detail/TASK_ANALYSIS.md`
  - `~/.openclaw-dev/workspace/info-classification-framework_detail/README.md`

## Bereits sichtbare Rollen-Ideen

Aus `skills.md` im `_detail`-Projekt:
- `orchestrator-brain` (Planung/Steuerung)
- `builder` (Implementierung)
- `verifier-reviewer` (Qualitaetsgate)

Diese 3er-Teilung ist ein starkes Kernmuster fuer autonome Arbeitsschleifen.

## Aktuelle Constraints

- Laufende TUI/Runtime soll nicht destabilisiert werden.
- Live-Konfiguration unter `~/.openclaw/openclaw.json` bleibt vorerst unveraendert.
- Konzept soll nicht nur fuer OpenClaw gelten (agentframework-agnostisch).

## Beobachtete Luecken

- Rollen sind vorhanden, aber noch nicht als universelles Rollenmodell formalisiert.
- Trigger/Stop-Regeln sind verteilt dokumentiert, aber nicht zentral versioniert.
- Workflow-Bausteine sind noch nicht als wiederverwendbare "Library" strukturiert.

## Ergebnis dieses Labs

Ein stabiler Blueprint, der:
- Rollen + Trigger + Workflows formal beschreibt,
- OpenClaw-kompatibel abbildbar ist,
- und spaeter auf andere Agent-Frameworks portiert werden kann.
