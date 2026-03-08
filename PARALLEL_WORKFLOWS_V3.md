# Parallel Workflows V3

Ziel: hoeherer Durchsatz bei kontrollierter Qualitaet.

## Neue Rollen

1. `triage`
- Eingang filtern/priorisieren
- Work Items in parallele Chunks splitten

2. `archivist`
- terminale Run-Evidence konsolidieren
- Reports fuer mobile overview + audits erzeugen

## Parallelitaetsmuster

## Pattern A: Intake Fan-In, Build Fan-Out

1. Viele Inputs -> `triage`
2. `triage` -> normalisierte Work Items
3. `control` -> parallel dispatch an `build`
4. `verify` Domain-Splits parallel
5. `archivist` sammelt Ergebnisse async

## Pattern B: Verify Split by Concern

- `verify-code`
- `verify-runtime`
- `verify-policy`

In V3 initial als ein Agent `verify` modelliert, intern aber als 3 Subqueues gedacht.

## Pattern C: Ops Dual Lane

- fast lane: health pings (kurze jobs)
- deep lane: incident forensics (lange jobs)

## Empfohlene Limits (Startwerte)

- global: 8
- triage: 2
- control: 2
- build: 4
- verify: 2
- ops: 2
- archivist: 2

## Backpressure Regeln

1. `triage` stoppt neue Fan-Outs bei hoher Queue-Tiefe.
2. `archivist` darf batchen (time-window), um I/O-Spitzen zu glätten.
3. `verify` priorisiert `critical` vor `info`.
