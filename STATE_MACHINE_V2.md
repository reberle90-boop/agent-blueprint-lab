# State Machine V2

## Run-Zustaende

1. `queued`
2. `running`
3. `blocked`
4. `awaiting_verify`
5. `done`
6. `failed`
7. `escalated`

## Transition-Regeln

1. `queued -> running`
- worker accepted + context valid

2. `running -> awaiting_verify`
- build artifact complete

3. `awaiting_verify -> done`
- verify verdict `pass`

4. `awaiting_verify -> blocked`
- verify verdict `partial` + fixes required

5. `awaiting_verify -> failed`
- verify verdict `fail`

6. `running|blocked -> escalated`
- repeated failures / policy breach / safety signal

## Pflichtfelder je Run

- `run_id`
- `trigger_source` (human|cron|event|manual)
- `owner_agent`
- `requested_by`
- `intent`
- `evidence_refs[]`
- `started_at` / `ended_at`

## Mobile Summary Event (bei jedem Terminal-Status)

- `run_id`
- `state`
- `agent`
- `summary`
- `next_action`
