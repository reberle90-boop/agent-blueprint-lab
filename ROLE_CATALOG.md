# Role Catalog

## Kernrollen (aus vorhandenem Material abgeleitet)

### 1. Orchestrator

- Zweck: Mission in Loops steuern.
- Input: Briefing, Constraints, aktuelle Resultate.
- Output: naechstes Execution Package.
- Darf: planen, priorisieren, eskalieren.
- Darf nicht: ungeprueft "fertig" melden.

### 2. Builder

- Zweck: konkrete Umsetzung liefern.
- Input: Execution Package.
- Output: Code/Config/Artefakte + Testnachweis.
- Darf: implementieren, kleine Designentscheidungen treffen.
- Darf nicht: Scope stillschweigend erweitern.

### 3. Verifier

- Zweck: Qualitaetsgate, Regression-Risiken finden.
- Input: Plan + Ergebnis + Testevidence.
- Output: `pass | partial | fail` + Gap Report.
- Darf: Loop zurueckweisen.
- Darf nicht: fehlende Evidence ignorieren.

## Erweiterungsrollen fuer autonome Systeme

### 4. Ops Sentinel

- Zweck: Laufzeitgesundheit, OOM/Crash/Latency beobachten.
- Trigger: Zeitbasiert + Alarmbasiert.
- Output: Incident Note, Eskalation, Runbook-Aktion.

### 5. Memory Curator

- Zweck: Kurzzeitwissen in langlebige Struktur ueberfuehren.
- Trigger: periodisch.
- Output: konsolidierte Notizen, deprecated Wissen markieren.

### 6. Workflow Librarian

- Zweck: wiederverwendbare Playbooks pflegen.
- Trigger: nach abgeschlossenen Loops.
- Output: aktualisierte Workflow-Templates.

### 7. Triage

- Zweck: eingehende Requests priorisieren, clustern und klassifizieren.
- Trigger: neue Human/Event Inputs.
- Output: strukturierte Work Items mit Prioritaet und Zielworkflow.

### 8. Archivist

- Zweck: Evidence, Run-Outputs und Entscheidungen konsolidieren.
- Trigger: terminale Runs (`done|failed|escalated`).
- Output: komprimierte Reports, Dedupe, Langzeitablage.

## RACI (vereinfacht)

- Orchestrator: A (Accountable) fuer Missionsfortschritt
- Builder: R (Responsible) fuer Umsetzung
- Verifier: A fuer Qualitaetsfreigabe
- Ops Sentinel: R fuer Runtime-Stabilitaet
- Memory Curator: R fuer Wissenskonsistenz
- Workflow Librarian: R fuer Standardisierung
- Triage: R fuer Intake-Qualitaet und Queue-Hygiene
- Archivist: R fuer Evidence-Qualitaet und Wissenspersistenz
