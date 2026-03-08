# Async Throughput Tuning

Ziel: mehr Last verarbeiten ohne Kontrollverlust.

## 1) Orchestrator-Ebene

## A) Parallelitaetslimits stufenweise erhoehen

Start (bereits gesetzt in V3-Pack):
- global: 8
- build: 4
- verify: 2
- ops: 2
- triage/control/archivist: 2

Erhoehen nur in kleinen Schritten (z. B. +1 pro Lane), dann 30-60 min beobachten.

## B) Priorisierte Queues

- `critical`: incidents / blocking regressions
- `high`: verify verdicts
- `normal`: build jobs
- `low`: archive/background

Empfehlung: `critical` immer reservierte Slots geben.

## C) Idempotenz + Retry

- Event-ID dedupe ist Pflicht (bereits im Bus).
- Retries nur fuer transient failures.
- Harte Fehler sofort `escalated`.

## 2) Prompt-/Agent-Ebene

## A) Kleine Work Items

Lange Monolith-Prompts in Teilaufgaben splitten:
- triage -> N kleine build tasks
- verify parallel nach concern (code/runtime/policy)

## B) Token-Budget Guard

Vor jedem LLM-Call:
- `allowed_output = max(128, context_limit - input_tokens - safety_margin)`
- `safety_margin` z. B. 512-2048

So vermeidest du harte 128k-Overflow Fehler.

## C) Adaptive `max_tokens`

- Großer Input -> kleines `max_tokens`
- Kleiner Input -> größeres `max_tokens`

## 3) vLLM/MiniMax-Ebene

## A) Concurrency realistisch halten

- `max-num-seqs` nicht blind hochziehen
- lieber stabile Durchsatzkurve als OOM/Instabilitaet

## B) Batching dosiert

- `max-num-batched-tokens` schrittweise steigern
- auf p95 latency + queue waiting achten

## C) Kontextfenster diszipliniert nutzen

Lange Kontexte nur wenn wirklich noetig.
Standard-Workflows sollten mit kleineren Prompt-Fenstern laufen.

## 4) Bridge-Ebene

## A) Dry-Run zuerst

`bridge:replay` erst im dry-run messen, dann mit `--execute`.

## B) Checkpointing

`processed-event-ids.json` ermoeglicht sichere Wiederaufnahme ohne Doppelverarbeitung.

## C) Mobile Digest throttling

Nur statuswechsel/warn/critical posten, sonst spammt Discord und verlangsamt Ops.

## 5) Messpunkte (minimum)

1. Events/s im Bus
2. Queue-Tiefe pro Agent
3. End-to-end Run-Dauer (p50/p95)
4. Failure-Class Rate
5. vLLM prompt TPS / generation TPS / waiting requests

## 6) Empfohlene Reihenfolge

1. Orchestrator concurrency feinjustieren
2. Prompt-Splitting + adaptive max_tokens
3. vLLM batching tunen
4. Erst dann weitere Feature-Komplexitaet erhoehen


## 7) Praktischer Benchmark Loop

```bash
cd /home/richard/gb10-llm-stack/agent-blueprint-lab/mini-claw-core
npm run bench:throughput -- --profile dev --execute --local --sizes 2,5,10
```

Danach `reports/benchmark-throughput.md` vergleichen und Limits feinjustieren.
