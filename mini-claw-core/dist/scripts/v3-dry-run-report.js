import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadOpenClawDraft } from "../src/openclaw-draft.js";
import { validateOpenClawDraft } from "../src/validation.js";
function now() {
    return new Date().toISOString();
}
function main() {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const input = path.resolve(process.argv[2] ?? path.resolve(__dirname, "../../OPENCLAW_PATCH_DRAFT_V3.jsonc"));
    const draft = loadOpenClawDraft(input);
    const base = validateOpenClawDraft(draft);
    const issues = [...base.issues];
    const agentIds = (draft.agents?.list ?? []).map((a) => a.id);
    for (const required of ["triage", "archivist"]) {
        if (!agentIds.includes(required)) {
            issues.push({
                level: "error",
                code: "MISSING_V3_AGENT",
                message: `required V3 agent missing: ${required}`,
            });
        }
    }
    const accountIds = Object.keys(draft.channels?.discord?.accounts ?? {});
    for (const required of ["triage", "archivist"]) {
        if (!accountIds.includes(required)) {
            issues.push({
                level: "warn",
                code: "MISSING_V3_DISCORD_ACCOUNT",
                message: `recommended V3 discord account missing: ${required}`,
            });
        }
    }
    const ok = issues.every((i) => i.level !== "error");
    const lines = [];
    lines.push("# V3 Dry-Run Report");
    lines.push("");
    lines.push(`- generated_at: ${now()}`);
    lines.push(`- source: ${input}`);
    lines.push(`- status: ${ok ? "OK" : "NOT_OK"}`);
    lines.push("");
    lines.push("## Summary");
    lines.push("");
    lines.push(`- agents: ${(draft.agents?.list ?? []).map((a) => a.id).join(", ") || "(none)"}`);
    lines.push(`- bindings: ${(draft.bindings ?? []).length}`);
    lines.push(`- discord_accounts: ${accountIds.join(", ") || "(none)"}`);
    lines.push("");
    lines.push("## Issues");
    lines.push("");
    if (issues.length === 0) {
        lines.push("- none");
    }
    else {
        for (const i of issues) {
            lines.push(`- [${i.level.toUpperCase()}] [${i.code}] ${i.message}`);
        }
    }
    lines.push("");
    lines.push("## Recommendation");
    lines.push("");
    lines.push(ok ? "- safe_to_continue: yes (resolve warnings before production)" : "- safe_to_continue: no (fix errors first)");
    const outDir = path.resolve(__dirname, "../reports");
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "v3-dry-run-report.md");
    fs.writeFileSync(outPath, lines.join("\n"), "utf8");
    console.log(lines.join("\n"));
    console.log("");
    console.log(`report_written: ${outPath}`);
}
main();
