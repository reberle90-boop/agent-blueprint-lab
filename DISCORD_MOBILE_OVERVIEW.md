# Discord Mobile Overview

## Ziel

Du bekommst mobil eine klare Lage ohne Log-Spam.

## Channel Layout (empfohlen)

1. `#agent-control`
- Eingabe-Kanal fuer dich
- Empfaenger: `control`

2. `#agent-mobile-overview`
- kurze Status-Digests aller wichtigen Runs
- Sender: `control` (aggregiert), `verify` (verdict), `ops` (warn/critical)

3. `#agent-ops-alerts`
- nur Warnungen/Incidents
- Sender: `ops`

4. `#agent-verify-reports`
- detailierte QA-Reports
- Sender: `verify`

## Nachrichtentemplates

## A) Mobile Digest

`[INFO] [RUN <id>] build->verify done`

- status: done
- verdict: pass
- next: optional deploy window
- refs: artifact/path, test log

## B) Ops Alert

`[CRITICAL] [ops] repeated failure class detected`

- impact: high
- first seen: timestamp
- mitigation: immediate rollback/restart suggestion
- refs: log file + metric query

## C) Verify Fail

`[FAIL] [verify] regression risk in module X`

- deviation: expected vs observed
- blocked: yes
- required fix: bullet list
- refs: diff + test suite

## Delivery Empfehlung

- Cron/isolated jobs mit `--announce --channel discord --to channel:<CHANNEL_ID>`
- nur terminale oder relevante Zwischenstates senden
- low-priority Status max. 1 digest pro 15 min
