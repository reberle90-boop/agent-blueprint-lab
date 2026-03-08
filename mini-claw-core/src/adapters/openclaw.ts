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

export function runtimePackToOpenClawBindings(pack: RuntimePack): OpenClawBinding[] {
  const out: OpenClawBinding[] = [];
  for (const route of pack.routes) {
    if (route.sender === "human-mobile") {
      out.push({
        agentId: String(route.targetAgent),
        match: { channel: "discord", accountId: "control" },
      });
    }
  }
  return out;
}

export function runtimePackToAgentList(pack: RuntimePack): OpenClawAgentConfig[] {
  return pack.agents.filter((a) => a.enabled).map((a) => ({ id: String(a.id), name: a.role }));
}
