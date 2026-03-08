import type { OpenClawDraft } from "./openclaw-draft.js";
export interface ValidationIssue {
    level: "error" | "warn";
    code: string;
    message: string;
}
export interface ValidationReport {
    ok: boolean;
    issues: ValidationIssue[];
    summary: {
        agents: string[];
        bindings: number;
        discordAccounts: string[];
    };
}
export declare function validateOpenClawDraft(draft: OpenClawDraft): ValidationReport;
