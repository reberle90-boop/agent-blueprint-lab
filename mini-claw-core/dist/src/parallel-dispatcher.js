function nowIso() {
    return new Date().toISOString();
}
function getAgentLimit(pack, agentId) {
    const perAgent = pack.concurrency?.perAgentMaxParallel ?? {};
    const fromPack = perAgent[String(agentId)];
    if (typeof fromPack === "number" && fromPack > 0) {
        return Math.floor(fromPack);
    }
    return 1;
}
function getGlobalLimit(pack) {
    const v = pack.concurrency?.globalMaxParallel;
    if (typeof v === "number" && v > 0) {
        return Math.floor(v);
    }
    return 1;
}
export class ParallelDispatcher {
    pack;
    handler;
    onResult;
    globalLimit;
    globalActive = 0;
    perAgentActive = new Map();
    constructor(pack, handler, onResult) {
        this.pack = pack;
        this.handler = handler;
        this.onResult = onResult;
        this.globalLimit = getGlobalLimit(pack);
    }
    canRun(agentId) {
        if (this.globalActive >= this.globalLimit) {
            return false;
        }
        const current = this.perAgentActive.get(String(agentId)) ?? 0;
        const limit = getAgentLimit(this.pack, agentId);
        return current < limit;
    }
    markStart(agentId) {
        this.globalActive += 1;
        this.perAgentActive.set(String(agentId), (this.perAgentActive.get(String(agentId)) ?? 0) + 1);
    }
    markDone(agentId) {
        this.globalActive = Math.max(0, this.globalActive - 1);
        const next = Math.max(0, (this.perAgentActive.get(String(agentId)) ?? 1) - 1);
        this.perAgentActive.set(String(agentId), next);
    }
    async run(items) {
        const pending = [...items];
        const results = [];
        const inflight = new Set();
        const schedule = () => {
            let scheduled = true;
            while (scheduled) {
                scheduled = false;
                for (let i = 0; i < pending.length; i += 1) {
                    const item = pending[i];
                    if (!item || !this.canRun(item.agentId)) {
                        continue;
                    }
                    pending.splice(i, 1);
                    this.markStart(item.agentId);
                    scheduled = true;
                    const startedAt = nowIso();
                    const p = this.handler(item)
                        .then((result) => {
                        const out = {
                            id: item.id,
                            agentId: item.agentId,
                            ok: true,
                            startedAt,
                            endedAt: nowIso(),
                            result,
                        };
                        results.push(out);
                        this.onResult?.(out, item);
                    })
                        .catch((err) => {
                        const details = err && typeof err === "object" && "details" in err
                            ? err.details
                            : undefined;
                        const out = {
                            id: item.id,
                            agentId: item.agentId,
                            ok: false,
                            startedAt,
                            endedAt: nowIso(),
                            error: err instanceof Error ? err.message : String(err),
                            errorDetails: details,
                        };
                        results.push(out);
                        this.onResult?.(out, item);
                    })
                        .finally(() => {
                        this.markDone(item.agentId);
                        inflight.delete(p);
                        schedule();
                    });
                    inflight.add(p);
                    break;
                }
            }
        };
        schedule();
        while (inflight.size > 0) {
            await Promise.race(inflight);
        }
        return results;
    }
}
