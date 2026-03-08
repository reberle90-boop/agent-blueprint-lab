import type { AgentId, RouteRule, WorkItem } from "./types.js";
export declare function resolveRoute(sender: string, item: WorkItem, rules: RouteRule[]): AgentId;
