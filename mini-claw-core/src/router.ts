import type { AgentId, RouteRule, WorkItem } from "./types.js";

export function resolveRoute(sender: string, item: WorkItem, rules: RouteRule[]): AgentId {
  const matches = rules
    .filter((r) => r.sender === sender)
    .filter((r) => (r.matchType ? r.matchType === item.type : true))
    .sort((a, b) => b.priority - a.priority);

  if (matches.length === 0) {
    throw new Error(`No route found for sender=${sender} type=${item.type}`);
  }

  return matches[0].targetAgent;
}
