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
export declare class ParallelDispatcher<T, R> {
    private readonly pack;
    private readonly handler;
    private readonly onResult?;
    private readonly globalLimit;
    private globalActive;
    private readonly perAgentActive;
    constructor(pack: RuntimePack, handler: Handler<T, R>, onResult?: OnResult<T, R> | undefined);
    private canRun;
    private markStart;
    private markDone;
    run(items: Array<DispatchItem<T>>): Promise<Array<DispatchResult<R>>>;
}
export {};
