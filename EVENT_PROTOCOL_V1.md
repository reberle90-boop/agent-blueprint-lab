# Event Protocol V1

Pragmatisches Protokoll fuer internen Nachrichtenaustausch zwischen Rollen.

## Envelope

```json
{
  "event_id": "evt_20260308_000001",
  "event_type": "build.completed",
  "schema_version": "1.0",
  "run_id": "run_abc123",
  "sender": "build",
  "recipient": "verify",
  "priority": "normal",
  "created_at": "2026-03-08T00:00:00Z",
  "payload": {},
  "meta": {
    "correlation_id": "corr_abc123",
    "causation_id": "evt_prev"
  }
}
```

## Prioritaeten

- `low`
- `normal`
- `high`
- `critical`

## Delivery Semantik

- at-least-once
- idempotent consumer required

## Ack Modell

1. `event.received`
2. `event.processed`
3. `event.failed`

Fehlerhafte Events landen in Dead-Letter mit Fehlerklasse.

## Payload Contracts (Auszug)

### `intake.triaged`

```json
{
  "intent": "...",
  "work_items": [
    { "id": "wi_1", "type": "implementation", "priority": "high" }
  ],
  "risk_level": "medium"
}
```

### `build.completed`

```json
{
  "artifact_refs": ["artifacts/run_abc123/build_report.md"],
  "test_refs": ["artifacts/run_abc123/test_output.log"],
  "summary": "..."
}
```

### `verify.completed`

```json
{
  "verdict": "pass",
  "deviations": [],
  "residual_risks": []
}
```

### `run.summary.published`

```json
{
  "status": "done",
  "mobile_digest": "[INFO] run_abc123 done ...",
  "evidence_refs": ["..."]
}
```

## Naming Regeln

- `domain.action` (z. B. `build.completed`)
- past tense fuer abgeschlossene Schritte
- keine freien ad-hoc event names in runtime


## Transport / Versand

In unserem aktuellen Setup werden Events in drei Schritten versendet:

1. **Event erzeugen** (`createEvent`)
- normalisierte Envelope-Felder

2. **Persistieren im Event-Bus** (`JsonlEventBus`)
- append in `events.jsonl`
- idempotenz ueber `event_id`

3. **Bridge Dispatch** (`OpenClawBridge`)
- fuer Agent-Empfaenger: `openclaw --profile <p> agent [--local] --agent <id> --message <event-message>`
- fuer mobile-overview: `openclaw --profile <p> message send --channel <c> --target <t> --message <digest>`

### Event-Message Inhalt fuer `openclaw agent`

Die Bridge serialisiert derzeit mindestens:

```text
event_type=<...>
run_id=<...>
sender=<...>
payload=<json>
```

Damit kann jede Rolle ihren Kontext aus Event-Metadaten deterministisch rekonstruieren.
