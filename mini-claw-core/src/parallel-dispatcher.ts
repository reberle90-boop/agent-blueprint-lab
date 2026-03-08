import type { AgentId, RuntimePack } from "./types.js";

export interface DispatchItem<T> {
  id: string;
  agentId: AgentId;
  payload: T;
}

export interface DispatchResult<R> {
  id: string;
  agentId: AgentId;
  ok: boolean;
  startedAt: string;
  endedAt: string;
  result?: R;
  error?: string;
  errorDetails?: Record<string, unknown>;
}

type Handler<T, R> = (item: DispatchItem<T>) => Promise<R>;
type OnResult<T, R> = (result: DispatchResult<R>, item: DispatchItem<T>) => void;

function nowIso(): string {
  return new Date().toISOString();
}

function getAgentLimit(pack: RuntimePack, agentId: AgentId): number {
  const perAgent = pack.concurrency?.perAgentMaxParallel ?? {};
  const fromPack = perAgent[String(agentId)];
  if (typeof fromPack === "number" && fromPack > 0) {
    return Math.floor(fromPack);
  }
  return 1;
}

function getGlobalLimit(pack: RuntimePack): number {
  const v = pack.concurrency?.globalMaxParallel;
  if (typeof v === "number" && v > 0) {
    return Math.floor(v);
  }
  return 1;
}

export class ParallelDispatcher<T, R> {
  private readonly globalLimit: number;
  private globalActive = 0;
  private readonly perAgentActive = new Map<string, number>();

  constructor(
    private readonly pack: RuntimePack,
    private readonly handler: Handler<T, R>,
    private readonly onResult?: OnResult<T, R>,
  ) {
    this.globalLimit = getGlobalLimit(pack);
  }

  private canRun(agentId: AgentId): boolean {
    if (this.globalActive >= this.globalLimit) {
      return false;
    }
    const current = this.perAgentActive.get(String(agentId)) ?? 0;
    const limit = getAgentLimit(this.pack, agentId);
    return current < limit;
  }

  private markStart(agentId: AgentId): void {
    this.globalActive += 1;
    this.perAgentActive.set(String(agentId), (this.perAgentActive.get(String(agentId)) ?? 0) + 1);
  }

  private markDone(agentId: AgentId): void {
    this.globalActive = Math.max(0, this.globalActive - 1);
    const next = Math.max(0, (this.perAgentActive.get(String(agentId)) ?? 1) - 1);
    this.perAgentActive.set(String(agentId), next);
  }

  async run(items: Array<DispatchItem<T>>): Promise<Array<DispatchResult<R>>> {
    const pending = [...items];
    const results: Array<DispatchResult<R>> = [];
    const inflight = new Set<Promise<void>>();

    const schedule = (): void => {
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
              const out: DispatchResult<R> = {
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
            .catch((err: unknown) => {
              const details =
                err && typeof err === "object" && "details" in err
                  ? (err as { details?: Record<string, unknown> }).details
                  : undefined;
              const out: DispatchResult<R> = {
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
