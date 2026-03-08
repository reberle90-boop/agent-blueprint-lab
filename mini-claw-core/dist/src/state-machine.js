const ALLOWED = {
    queued: ["triaged", "running", "failed", "escalated"],
    triaged: ["dispatched", "failed", "escalated"],
    dispatched: ["running", "failed", "escalated"],
    running: ["build_done", "awaiting_verify", "blocked", "failed", "escalated", "done"],
    build_done: ["awaiting_verify", "verify_done", "failed", "escalated"],
    blocked: ["running", "failed", "escalated"],
    awaiting_verify: ["verify_done", "done", "blocked", "failed", "escalated"],
    verify_done: ["archived", "done", "failed", "escalated"],
    archived: [],
    done: [],
    failed: [],
    escalated: [],
};
export function canTransition(from, to) {
    return ALLOWED[from].includes(to);
}
export function transitionRun(run, next) {
    if (!canTransition(run.state, next)) {
        throw new Error(`Invalid transition: ${run.state} -> ${next}`);
    }
    return {
        ...run,
        state: next,
        endedAt: next === "archived" || next === "done" || next === "failed" || next === "escalated"
            ? new Date().toISOString()
            : run.endedAt,
    };
}
