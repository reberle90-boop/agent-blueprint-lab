# Guardrails V2

## Sicherheitsregeln

1. Externe Aktionen nur ueber `control`-Freigabe.
2. `build` darf nicht selbst deployen/freigeben.
3. `verify` ist Pflichtgate fuer kritische Changes.
4. 3x gleiche Failure-Class ohne neue Evidence => halt + escalate.

## Scope-Regeln

1. Jeder Run hat eine `run_intent` und `allowed_scope`.
2. Kein stilles Scope-Upgrade.
3. Bei Scope-Konflikt: `control` muss neu entscheiden.

## Qualitaetsregeln

1. Jeder Build braucht:
- diff/artifact
- test output
- risk note

2. Jeder Verify-Lauf braucht:
- verdict
- deviations
- residual risk

## Kommunikationsregeln

1. `mobile-overview` bleibt kurz (operational digest).
2. Detail-Logs nur in dedizierten Debug-Channels/Artefaktdateien.
3. Bei `critical`: sofortige Alert-Message + naechster Schritt.
