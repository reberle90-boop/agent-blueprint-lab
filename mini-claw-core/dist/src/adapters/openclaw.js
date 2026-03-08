export function runtimePackToOpenClawBindings(pack) {
    const out = [];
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
export function runtimePackToAgentList(pack) {
    return pack.agents.filter((a) => a.enabled).map((a) => ({ id: String(a.id), name: a.role }));
}
