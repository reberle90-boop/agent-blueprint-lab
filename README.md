# Agent Blueprint Lab

Dedizierter Denkraum fuer autonome Agents, Rollen und Workflows.
Ziel: framework-agnostische Architektur zuerst, konkrete Plattform-Mappings danach.

## Ziele

- Gemeinsames Vokabular fuer Agent-Systeme (Rolle, Trigger, Workflow, Guardrail).
- Wiederverwendbare Rollen- und Workflow-Blueprints.
- Saubere Trennung zwischen:
  - konzeptueller Agent-Architektur
  - OpenClaw-spezifischer Implementierung
  - spaeteren Mappings fuer andere Frameworks

## Nicht-Ziele

- Keine direkten Live-Aenderungen an `~/.openclaw/openclaw.json`.
- Keine hardcoded Vendor-Abhaengigkeit im Kernmodell.

## Struktur

- `CURRENT_STATE.md`: Was bereits vorhanden ist (Quellen, Constraints, Ist-Lage)
- `PRIMITIVES.md`: Framework-agnostische Grundbausteine
- `ROLE_CATALOG.md`: Rollenmodell inkl. Verantwortungen und Grenzen
- `WORKFLOW_LIBRARY.md`: Wiederverwendbare Workflow-Muster
- `TRIGGER_POLICY.md`: Trigger, Scheduling, Stop-Regeln, Eskalation
- `PLATFORM_MAPPING_OPENCLAW.md`: Konkretes Mapping auf OpenClaw
- `ROADMAP.md`: Iterative Einfuehrung (Canary -> Production)
- `V2_IMPLEMENTATION_GUIDE.md`: End-to-end Anleitung fuer V2 im dev-Profil

## Arbeitsmodus

1. Konzepte zuerst in diesem Ordner scharf definieren.
2. Dann als "Config Patch Plan" fuer OpenClaw ableiten.
3. Erst nach Review schrittweise in Runtime uebernehmen.

- `V3_IMPLEMENTATION_GUIDE.md`: V3 Guide (triage + archivist + checked apply)
- `PRODUCTION_RUNBOOK.md`: hardened prod profile rollout with preflight, apply, verify, rollback

- `OPENCLAW_PATCH_DRAFT_V3.jsonc`: V3 draft (triage + archivist + parallel routing)
- `V3_IMPLEMENTATION_GUIDE.md`: V3 guide incl. checked apply and canary
- `apply_v3_to_dev_profile.sh` / `apply_v3_checked.sh`: V3 apply scripts
- `apply_v3_production.sh`: production-safe apply script (optional Discord, dynamic model detection)
- `preflight_v3_production.sh`: production preflight checks
- `rollback_profile.sh`: restore latest profile backup
- `ORCHESTRATOR_IMPLEMENTATION_PLAN.md`: Event-zentrierter Bauplan fuer die V3 Chain
- `EVENT_PROTOCOL_V1.md`: Sender/Empfaenger Event-Protokoll inkl. Payload Contracts
- `ASYNC_THROUGHPUT_TUNING.md`: konkrete Tuning-Strategien fuer asynchrone Last/Tempo

- `mini-claw-core` includes `status:reflect` for open-event self-reflection per recipient
- `EVENT_PROTOCOL_V1.md` now documents concrete transport/dispatch flow to OpenClaw bridge
