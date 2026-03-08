export function checkTerminalEvidence(run, pack) {
    const terminal = run.state === "archived" ||
        run.state === "done" ||
        run.state === "failed" ||
        run.state === "escalated";
    if (!terminal || !pack.policies.requireEvidenceOnTerminal) {
        return { allowed: true };
    }
    if (run.evidence.length > 0) {
        return { allowed: true };
    }
    return { allowed: false, reason: "Terminal run requires evidence refs" };
}
export function checkFailureEscalation(failureClass, existing, pack) {
    const repeats = existing.filter((r) => r.failureClass === failureClass).length;
    if (repeats >= pack.policies.maxRepeatedFailureClass) {
        return {
            allowed: false,
            reason: `Failure class '${failureClass}' exceeded threshold ${pack.policies.maxRepeatedFailureClass}`,
        };
    }
    return { allowed: true };
}
