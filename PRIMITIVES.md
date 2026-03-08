# Primitives (Framework-agnostisch)

## 1) Agent

Ein Agent ist eine Ausfuehrungseinheit mit:
- `id`
- `role`
- `goal`
- `capabilities` (welche Tools/Skills)
- `limits` (was er nicht darf)
- `memory-scope` (welche Kontexte er lesen/schreiben darf)

## 2) Role

Eine Rolle definiert:
- Verantwortungsbereich
- Entscheidungskompetenz
- Qualitaetskriterien
- Eskalationsregeln

Rolle ist stabiler als eine konkrete Prompt-Implementierung.

## 3) Trigger

Ein Trigger startet einen Agent-Run:
- Event-basiert (Message, Webhook, Queue Event)
- Zeitbasiert (Cron, Intervall)
- Manuell (CLI/TUI/API)
- Zustandbasiert (Schwellwert, Alarm, SLA-Verletzung)

## 4) Workflow

Ein Workflow ist eine geordnete Folge von Rollen:
- Input Contract
- Verarbeitungsschritte
- Output Contract
- Gate/Review Punkte
- Stop Conditions

## 5) Guardrails

Guardrails definieren:
- Safety (z. B. keine externen Aktionen ohne Freigabe)
- Scope (z. B. nur bestimmtes Projekt)
- Quality Gates (Tests, Checks, Review)
- Fail-Fast/Retry-Policy

## 6) Evidence

Jeder relevante Schritt produziert Evidence:
- Command/Tool-Output
- Artifacts (Dateien, Diffs, Reports)
- Entscheidung + Begruendung

Ohne Evidence keine robuste Autonomie.
