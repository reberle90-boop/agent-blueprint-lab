# Roadmap

## Phase 0 - Blueprint Freeze (jetzt)

- Konsens ueber Rollen, Trigger, Workflows.
- Keine Runtime-Aenderung.
- Output: diese Blueprint-Dokumente.

## Phase 1 - Canary (1 Agent)

- Neuer Agent: `ops`
- Nur read-only Monitoring + Reporting
- Erfolgskriterium:
  - stabile Trigger-Ausfuehrung
  - keine Stoerung von `main`

## Phase 2 - Controlled Build Loop

- Neuer Agent: `build`
- Begrenzte Aufgaben mit kleinem Scope
- Verifier-Gate bleibt manuell (du entscheidest)

## Phase 3 - Formal Verification

- Neuer Agent: `verify`
- Definierte Verdict-Outputs (`pass|partial|fail`)
- Pflichtgate fuer ausgewaehlte Workflows

## Phase 4 - Autonomous Packs

- Workflow-Pakete als wiederverwendbare Sets:
  - Delivery Loop
  - Incident Loop
  - Knowledge Loop
- Ziel: halbautonom -> autonom mit klaren Guardrails

## Definition of Ready (je Phase)

- Scope klar
- Trigger klar
- Stop-Regeln klar
- Evidence-Pfad klar
- Rollback definiert

## Definition of Done (gesamt)

- Rollen klar getrennt und reproduzierbar
- Trigger-Routing stabil
- Workflows dokumentiert und testbar
- OpenClaw-Umsetzung vorhanden, aber nicht lock-in
