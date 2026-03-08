const REQUIRED_AGENTS = ["main", "control", "build", "verify", "ops"];
const REQUIRED_DISCORD_ACCOUNTS = ["control", "ops", "verify"];
function isPlaceholder(value) {
    return (value.startsWith("YOUR_") ||
        /^\$\{[A-Z0-9_]+\}$/.test(value) ||
        value.includes("YOUR_GUILD_ID") ||
        value.includes("YOUR_"));
}
export function validateOpenClawDraft(draft) {
    const issues = [];
    const agents = (draft.agents?.list ?? []).map((a) => a.id);
    const bindings = draft.bindings ?? [];
    const discordAccounts = Object.keys(draft.channels?.discord?.accounts ?? {});
    for (const id of REQUIRED_AGENTS) {
        if (!agents.includes(id)) {
            issues.push({
                level: "error",
                code: "MISSING_AGENT",
                message: `required agent missing: ${id}`,
            });
        }
    }
    for (const id of REQUIRED_DISCORD_ACCOUNTS) {
        if (!discordAccounts.includes(id)) {
            issues.push({
                level: "warn",
                code: "MISSING_DISCORD_ACCOUNT",
                message: `recommended discord account missing: ${id}`,
            });
        }
    }
    const byAgent = new Set(bindings.map((b) => b.agentId));
    for (const id of ["control", "ops", "verify"]) {
        if (!byAgent.has(id)) {
            issues.push({
                level: "warn",
                code: "MISSING_BINDING",
                message: `no binding found for agent: ${id}`,
            });
        }
    }
    const accounts = draft.channels?.discord?.accounts ?? {};
    for (const [accountId, cfg] of Object.entries(accounts)) {
        const token = cfg.token ?? "";
        if (!token) {
            issues.push({
                level: "warn",
                code: "MISSING_TOKEN",
                message: `discord account '${accountId}' has no token field`,
            });
        }
        if (token && isPlaceholder(token)) {
            issues.push({
                level: "warn",
                code: "PLACEHOLDER_TOKEN",
                message: `discord account '${accountId}' token is placeholder/env-template`,
            });
        }
        for (const guildId of Object.keys(cfg.guilds ?? {})) {
            if (isPlaceholder(guildId)) {
                issues.push({
                    level: "warn",
                    code: "PLACEHOLDER_GUILD_ID",
                    message: `discord account '${accountId}' has placeholder guild id`,
                });
            }
            const channels = cfg.guilds?.[guildId]?.channels ?? {};
            for (const channelId of Object.keys(channels)) {
                if (isPlaceholder(channelId)) {
                    issues.push({
                        level: "warn",
                        code: "PLACEHOLDER_CHANNEL_ID",
                        message: `discord account '${accountId}' has placeholder channel id`,
                    });
                }
            }
        }
    }
    return {
        ok: issues.every((i) => i.level !== "error"),
        issues,
        summary: {
            agents,
            bindings: bindings.length,
            discordAccounts,
        },
    };
}
