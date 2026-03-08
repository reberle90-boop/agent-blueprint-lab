# Runtime Architecture V2

## Zielbild

Ein autonomes, aber kontrolliertes Multi-Agent-System mit klarer Trennung:
- Control Plane (Auftragsannahme, Routing, Freigaben)
- Work Plane (Build/Verify/Ops)
- Observability Plane (Discord Mobile Inbox + Logs + Metrics)

## Agenten (V2)

1. `main`
- Human-facing default
- keine autonomen Side-Effects ohne expliziten Auftrag

2. `control`
- Eingangstor fuer Jobs/Commands
- normalisiert Intents zu strukturierten Work Items
- routet gezielt an `build`, `verify`, `ops`

3. `build`
- implementiert Work Items
- liefert Artifacts + Test Evidence

4. `verify`
- zwingendes Qualitaetsgate
- liefert `pass|partial|fail` mit Abweichungsreport

5. `ops`
- Laufzeit-Health + Incident-Triage
- periodisch + eventbasiert

## Datenfluss

1. User/Channel Event -> `control`
2. `control` erzeugt Work Item
3. Work Item -> `build`
4. Build Result -> `verify`
5. Verify Verdict -> `control`
6. `control` publiziert Outcome in Discord `#mobile-overview`

## Warum diese Form?

- Kein direkter User-Traffic auf produktive Worker.
- Jeder Schritt hat Owner + Evidence.
- Mobile Sicht fuer dich bleibt schlank und operational.
