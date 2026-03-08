import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadOpenClawDraft } from "../src/openclaw-draft.js";
import { validateOpenClawDraft } from "../src/validation.js";
function toMarkdown(inputPath, report) {
    const now = new Date().toISOString();
    const errors = report.issues.filter((i) => i.level === "error");
    const warns = report.issues.filter((i) => i.level === "warn");
    const lines = [];
    lines.push("# V2 Dry-Run Report");
    lines.push("");
    lines.push(`- generated_at: ${now}`);
    lines.push(`- source: ${inputPath}`);
    lines.push(`- status: ${report.ok ? "OK" : "NOT_OK"}`);
    lines.push("");
    lines.push("## Summary");
    lines.push("");
    lines.push(`- agents: ${report.summary.agents.join(", ") || "(none)"}`);
    lines.push(`- bindings: ${report.summary.bindings}`);
    lines.push(`- discord_accounts: ${report.summary.discordAccounts.join(", ") || "(none)"}`);
    lines.push("");
    lines.push("## Errors");
    lines.push("");
    if (errors.length === 0) {
        lines.push("- none");
    }
    else {
        for (const e of errors) {
            lines.push(`- [${e.code}] ${e.message}`);
        }
    }
    lines.push("");
    lines.push("## Warnings");
    lines.push("");
    if (warns.length === 0) {
        lines.push("- none");
    }
    else {
        for (const w of warns) {
            lines.push(`- [${w.code}] ${w.message}`);
        }
    }
    lines.push("");
    lines.push("## Recommendation");
    lines.push("");
    lines.push(report.ok
        ? "- safe_to_continue: yes (resolve warnings before production)"
        : "- safe_to_continue: no (fix errors first)");
    return lines.join("\n");
}
function main() {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const argPath = process.argv[2];
    const defaultInput = path.resolve(__dirname, "../../OPENCLAW_PATCH_DRAFT_V2.jsonc");
    const input = path.resolve(argPath ?? defaultInput);
    const draft = loadOpenClawDraft(input);
    const report = validateOpenClawDraft(draft);
    const md = toMarkdown(input, report);
    const outDir = path.resolve(__dirname, "../reports");
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "v2-dry-run-report.md");
    fs.writeFileSync(outPath, md, "utf8");
    console.log(md);
    console.log("");
    console.log(`report_written: ${outPath}`);
}
main();
