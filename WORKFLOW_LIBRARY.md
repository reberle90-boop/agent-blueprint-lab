# Workflow Library

## WF-01: Delivery Loop (Plan -> Build -> Verify)

1. Orchestrator formuliert ein kleines, testbares Loop-Ziel.
2. Builder implementiert genau dieses Ziel.
3. Verifier prueft gegen Definition of Done.
4. Entscheidung:
   - `continue`: naechster Loop
   - `revise`: Plan korrigieren
   - `complete`: Mission abgeschlossen

### Artefakte

- Mission Brief
- Execution Package
- Reconciliation Note
- Verdict

## WF-02: Incident Response (Detect -> Diagnose -> Mitigate)

1. Ops Sentinel erkennt Abweichung (z. B. OOM, 5xx, Timeouts).
2. Diagnose mit minimal-invasiven Checks.
3. Sofortmassnahmen nach Runbook.
4. Verifier bestaetigt Stabilisierung.

### Stop-Regel

- Wenn gleiche Failure Class 3x wiederkehrt -> Eskalation.

## WF-03: Knowledge Consolidation

1. Memory Curator sammelt Tages-/Loop-Notizen.
2. Duplikate und veraltete Annahmen entfernen.
3. Workflow Librarian aktualisiert Templates/Policies.

### Ziel

- Hoehere Wiederholbarkeit, weniger "tribal knowledge".

## WF-04: New Capability Onboarding

1. Orchestrator definiert Capability + Risiken.
2. Builder integriert minimalen Pilot.
3. Verifier testet Edge Cases.
4. Rollout in Stufen (Canary -> partial -> full).

### Beispiel

- Neue Tool-Integration oder neuer Sub-Agent.

## WF-05: Parallel Delivery Fan-Out

1. `triage` nimmt Request an und zerlegt ihn in unabhaengige Teilaufgaben.
2. `control` dispatcht Teilaufgaben parallel an `build`.
3. `build` liefert Teilartefakte (pro Teilaufgabe).
4. `verify` prueft parallel nach Domainen (code/runtime/policy).
5. `archivist` erstellt konsolidierten Abschlussreport.

### Ziel

- Hoeherer Durchsatz ohne Verlust an Nachvollziehbarkeit.

## WF-06: Async Evidence Pipeline

1. Fach-Agents liefern rohe Evidence.
2. `archivist` normiert, dedupliziert und verlinkt Evidence-Refs.
3. `verify` konsumiert kuratierte Evidence statt Rohstreams.

### Ziel

- `verify` und `control` entlasten, bessere Parallelitaet in QA-Loops.
