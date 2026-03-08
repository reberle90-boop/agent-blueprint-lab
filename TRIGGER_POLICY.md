# Trigger Policy

## Trigger-Klassen

## 1) Event Trigger

- Beispiele: neue User-Nachricht, PR opened, Queue-Event.
- Nutzung: reaktive Aufgaben.
- Regel: deduplizieren, idempotent verarbeiten.

## 2) Time Trigger

- Beispiele: Cron (taeglich, stuendlich), Heartbeat.
- Nutzung: Monitoring, Pflegeaufgaben, Reports.
- Regel: jitter/stagger bei Lastspitzen.

## 3) State Trigger

- Beispiele: GPU util > X, queue depth > Y, error rate > Z.
- Nutzung: Incident und Auto-Mitigation.
- Regel: hysterese gegen Flattern.

## 4) Manual Trigger

- Beispiele: CLI/TUI "run workflow X".
- Nutzung: kontrollierte Eingriffe.
- Regel: Audit-Log zwingend.

## Routing-Regeln

- Ein Trigger hat genau einen primaeren Owner-Agent.
- Optionaler Fallback-Agent bei Timeout/Fehler.
- Kollisionen: Prioritaet `state > event > manual > time` (anpassbar).

## Stop Conditions

- Gleiches Fehlermuster 3x ohne neue Evidence.
- Safety-Grenze verletzt.
- Evidence unzureichend fuer sichere Fortsetzung.

## Eskalationsregeln

- `warn`: Verhalten degradiert, aber kontrollierbar.
- `critical`: potenzieller Daten-/Service-Schaden.
- `halt`: aktive Risiken > erwarteter Nutzen.

## Metriken pro Trigger

- Time-to-start
- Time-to-complete
- Success/Failure Rate
- Retry Count
- Mean Recovery Time
