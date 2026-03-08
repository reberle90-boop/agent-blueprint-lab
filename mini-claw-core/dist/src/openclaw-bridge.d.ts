import type { EventEnvelope } from "./events.js";
export interface BridgeOptions {
    profile: string;
    execute: boolean;
    local?: boolean;
    cwd?: string;
    commandTimeoutMs?: number;
    envOverrides?: NodeJS.ProcessEnv;
    mobileOverview?: {
        channel: string;
        target: string;
    };
}
export interface BridgeExecResult {
    ok: boolean;
    command: string[];
    stdout: string;
    stderr: string;
    code: number;
    signal?: NodeJS.Signals | null;
    timedOut?: boolean;
    durationMs?: number;
}
export declare class OpenClawBridge {
    private readonly options;
    constructor(options: BridgeOptions);
    dispatch(event: EventEnvelope): Promise<BridgeExecResult>;
}
