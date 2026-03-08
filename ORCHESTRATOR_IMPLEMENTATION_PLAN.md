# Orchestrator Implementation Plan (Event-Centric)

Dieses Dokument ist der konkrete Bauplan fuer den V3 Workflow-Orchestrator.

## North Star

Ein transparentes, event-getriebenes System, in dem jederzeit klar ist:
1. wer der Sender ist,
2. was genau gesendet wurde,
3. wer Empfaenger ist,
4. wann es ausgeliefert wurde,
5. welche Wirkung es hatte.

## 1) Event-First Modell

Alle Automation basiert auf Events, nicht auf impliziten Seiteneffekten.

### Event Contract (minimal)

```json
{
  "event_id": "evt_...",
  "event_type": "run.created",
  "run_id": "run_...",
  "sender": "triage",
  "recipient": "control",
  "created_at": "2026-03-08T00:00:00Z",
  "payload": {},
  "correlation_id": "corr_...",
  "causation_id": "evt_prev..."
}
```

### Pflichtfelder

- `event_id`: eindeutig
- `event_type`: normalisiert (namespace)
- `run_id`: zugehoeriger Workflow-Run
- `sender` / `recipient`: explizit
- `created_at`: UTC timestamp
- `payload`: strukturierter Inhalt
- `correlation_id`: ganze Kette
- `causation_id`: direkte Ursache

## 2) Sender->Empfaenger Matrix (V3)

1. `human-mobile` -> `triage`
- Event: `intake.requested`
- Wann: neuer User-Auftrag

2. `triage` -> `control`
- Event: `intake.triaged`
- Wann: nach Klassifikation/Priorisierung

3. `control` -> `build`
- Event: `build.dispatched`
- Wann: WorkItem freigegeben

4. `build` -> `verify`
- Event: `build.completed`
- Wann: Artefakte + Tests vorhanden

5. `verify` -> `archivist`
- Event: `verify.completed`
- Wann: Verdict erstellt

6. `ops` -> `archivist`
- Event: `ops.incident.closed|ops.snapshot`
- Wann: Incident/Health-Run abgeschlossen

7. `archivist` -> `mobile-overview`
- Event: `run.summary.published`
- Wann: finale Konsolidierung fertig

## 3) Event Taxonomy (V1)

### Intake
- `intake.requested`
- `intake.triaged`
- `intake.rejected`

### Build
- `build.dispatched`
- `build.started`
- `build.completed`
- `build.failed`

### Verify
- `verify.started`
- `verify.completed`
- `verify.failed`

### Ops
- `ops.check.started`
- `ops.check.completed`
- `ops.alert.raised`

### Archive/Publish
- `archive.started`
- `archive.completed`
- `run.summary.published`

### Control
- `run.escalated`
- `run.retried`
- `run.cancelled`

## 4) Routing Engine Regeln

1. Deterministisch: gleiche Inputs => gleiches Routing.
2. Prioritaet pro Route.
3. Idempotenz: gleiches `event_id` nur einmal wirksam.
4. Dead-letter queue fuer nicht zustellbare Events.
5. Retry mit Backoff (nur fuer transient failure classes).

## 5) State Machine und Event-Kopplung

State-Wechsel nur durch erlaubte Events:

- `queued` + `intake.triaged` -> `triaged`
- `triaged` + `build.dispatched` -> `dispatched`
- `dispatched` + `build.completed` -> `build_done`
- `build_done` + `verify.completed` -> `verify_done`
- `verify_done` + `archive.completed` -> `archived`
- any + `*.failed` -> `failed`
- any + `run.escalated` -> `escalated`

## 6) Benutzerfreundlichkeit (UX Regeln)

1. "One Run, One Timeline": alle Events eines Runs in einer Ansicht.
2. Standardansicht zeigt nur semantische Events (kein Log-Rauschen).
3. Technische Details aufklappbar pro Event.
4. Mobile Digest nur bei:
- statuswechsel
- warn/critical
- final verdict

## 7) UI Vorschlag (minimal)

## A) Runs Board

- Karten mit: `run_id`, `state`, `owner`, `last_event`, `age`
- Filter: state, severity, owner

## B) Run Timeline

- Event-chronologisch
- Pro Event: sender, recipient, payload summary, evidence refs

## C) Routing Graph

- Knoten: Agents + External senders
- Kanten: aktive event routes
- Health: green/yellow/red

## D) Policy Panel

- Concurrency-Limits
- Retry/Backoff
- Escalation threshold

## 8) Implementationsschritte

### Step 1: Event Contracts + Bus

- `mini-claw-core/src/events.ts`
- file-based event store (`events/*.jsonl`)
- idempotent append + replay

### Step 2: Orchestrator Runtime

- `orchestrator start`
- event consumer loop
- route resolution + dispatch calls

### Step 3: OpenClaw Bridge

- Adapter fuer CLI trigger/send/status
- Mapping OpenClaw output -> normalized events

### Step 4: Timeline + Digest

- run timeline builder
- Discord digest publisher (templated)

### Step 5: UI Shell

- read-only board + timeline zuerst
- write-actions (retry/escalate) danach

## 9) Done-Kriterien

1. Jeder Run hat lueckenlose Event-Timeline.
2. Jeder State-Wechsel ist auf Event zurückfuehrbar.
3. Bei Fehlern existiert ein klarer event trail + escalation event.
4. Mobile Overview zeigt nur relevante Uebergangsevents.


## 10) Self-Reflection pro Rolle/Node

Jede Rolle soll ihren offenen Stand selbst lesen koennen:

1. pending events fuer den eigenen Empfaenger
2. letzte Events pro `run_id`
3. eigene failure classes in letzter Zeit

### Praktischer Mechanismus

- Event-Bus + processed-checkpoint sind die Ground Truth.
- Reflection-View wird aus `events.jsonl` minus `processed-event-ids.json` berechnet.
- Tooling: `mini-claw-core` Script `status:reflect`.

### Warum wichtig

- Rollen koennen autonom entscheiden, ob sie backlog abbauen oder eskalieren muessen.
- Operator sieht sofort, wo Queue-Druck entsteht (z. B. bei `verify`).
