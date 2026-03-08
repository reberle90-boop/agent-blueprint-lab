import type { RuntimePack } from "../types.js";
export interface OpenClawBinding {
    agentId: string;
    match: {
        channel: string;
        accountId?: string;
    };
}
export interface OpenClawAgentConfig {
    id: string;
    name?: string;
    workspace?: string;
    skills?: string[];
}
export declare function runtimePackToOpenClawBindings(pack: RuntimePack): OpenClawBinding[];
export declare function runtimePackToAgentList(pack: RuntimePack): OpenClawAgentConfig[];
