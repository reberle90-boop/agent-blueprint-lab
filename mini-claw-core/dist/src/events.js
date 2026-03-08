let seq = 0;
export function newEventId(prefix = "evt") {
    seq += 1;
    const ts = new Date().toISOString().replace(/[-:.TZ]/g, "");
    return `${prefix}_${ts}_${String(seq).padStart(6, "0")}`;
}
export function createEvent(params) {
    return {
        event_id: newEventId(),
        event_type: params.type,
        schema_version: "1.0",
        run_id: params.runId,
        sender: params.sender,
        recipient: params.recipient,
        priority: params.priority ?? "normal",
        created_at: new Date().toISOString(),
        payload: params.payload ?? {},
        meta: {
            correlation_id: params.correlationId ?? params.runId,
            ...(params.causationId ? { causation_id: params.causationId } : {}),
        },
    };
}
