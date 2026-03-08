import { spawn } from "node:child_process";
function stringifyPayload(payload) {
    try {
        return JSON.stringify(payload);
    }
    catch {
        return "{}";
    }
}
function buildAgentMessage(event) {
    return [
        `event_type=${event.event_type}`,
        `run_id=${event.run_id}`,
        `sender=${event.sender}`,
        `correlation_id=${event.meta?.correlation_id ?? event.run_id}`,
        `payload=${stringifyPayload(event.payload)}`,
    ].join("\n");
}
function isAgentRecipient(recipient) {
    return ["triage", "control", "build", "verify", "ops", "archivist", "main"].includes(recipient);
}
async function execCommand(command, options) {
    return await new Promise((resolve) => {
        const [bin, ...args] = command;
        const startedAt = Date.now();
        const child = spawn(bin, args, {
            cwd: options.cwd,
            env: options.env,
            stdio: ["ignore", "pipe", "pipe"],
        });
        const timeoutMs = Math.max(1000, Number(options.timeoutMs ?? 180000));
        const killAfterMs = 5000;
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        let killedForcefully = false;
        let killTimer;
        const timer = setTimeout(() => {
            timedOut = true;
            child.kill("SIGTERM");
            killTimer = setTimeout(() => {
                killedForcefully = true;
                child.kill("SIGKILL");
            }, killAfterMs);
        }, timeoutMs);
        child.stdout.on("data", (d) => {
            stdout += String(d);
        });
        child.stderr.on("data", (d) => {
            stderr += String(d);
        });
        child.on("close", (code, signal) => {
            clearTimeout(timer);
            if (killTimer) {
                clearTimeout(killTimer);
            }
            if (killedForcefully) {
                stderr += "\n[bridge-timeout] process required SIGKILL after SIGTERM grace period";
            }
            resolve({
                ok: code === 0 && !timedOut,
                command,
                stdout,
                stderr,
                code: code ?? -1,
                signal,
                timedOut,
                durationMs: Date.now() - startedAt,
            });
        });
    });
}
function withDefaultDiscordEnv(base, profile) {
    const out = { ...base };
    if (profile === "dev") {
        const required = [
            "DISCORD_BOT_TOKEN_TRIAGE",
            "DISCORD_BOT_TOKEN_CONTROL",
            "DISCORD_BOT_TOKEN_OPS",
            "DISCORD_BOT_TOKEN_VERIFY",
            "DISCORD_BOT_TOKEN_ARCHIVIST",
        ];
        for (const key of required) {
            if (!out[key]) {
                out[key] = "dummy";
            }
        }
    }
    return out;
}
export class OpenClawBridge {
    options;
    constructor(options) {
        this.options = options;
    }
    async dispatch(event) {
        const recipient = String(event.recipient);
        if (isAgentRecipient(recipient)) {
            const cmd = [
                "openclaw",
                "--profile",
                this.options.profile,
                "agent",
                ...(this.options.local ? ["--local"] : []),
                "--agent",
                recipient,
                "--message",
                buildAgentMessage(event),
            ];
            if (!this.options.execute) {
                return {
                    ok: true,
                    command: cmd,
                    stdout: "[dry-run]",
                    stderr: "",
                    code: 0,
                };
            }
            return await execCommand(cmd, {
                cwd: this.options.cwd,
                timeoutMs: this.options.commandTimeoutMs,
                env: withDefaultDiscordEnv({ ...process.env, ...(this.options.envOverrides ?? {}) }, this.options.profile),
            });
        }
        if (recipient === "mobile-overview") {
            if (!this.options.mobileOverview) {
                return {
                    ok: true,
                    command: [],
                    stdout: "[skip] mobile-overview target not configured",
                    stderr: "",
                    code: 0,
                };
            }
            const text = String(event.payload.mobile_digest ??
                `[${event.event_type}] run=${event.run_id} sender=${event.sender} recipient=${event.recipient}`);
            const cmd = [
                "openclaw",
                "--profile",
                this.options.profile,
                "message",
                "send",
                "--channel",
                this.options.mobileOverview.channel,
                "--target",
                this.options.mobileOverview.target,
                "--message",
                text,
            ];
            if (!this.options.execute) {
                return {
                    ok: true,
                    command: cmd,
                    stdout: "[dry-run]",
                    stderr: "",
                    code: 0,
                };
            }
            return await execCommand(cmd, {
                cwd: this.options.cwd,
                timeoutMs: this.options.commandTimeoutMs,
                env: withDefaultDiscordEnv({ ...process.env, ...(this.options.envOverrides ?? {}) }, this.options.profile),
            });
        }
        return {
            ok: true,
            command: [],
            stdout: `[skip] unsupported recipient=${recipient}`,
            stderr: "",
            code: 0,
        };
    }
}
