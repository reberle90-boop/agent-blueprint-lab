import fs from "node:fs";
import path from "node:path";
import JSON5 from "json5";
export function loadOpenClawDraft(filePath) {
    const abs = path.resolve(filePath);
    const raw = fs.readFileSync(abs, "utf8");
    const parsed = JSON5.parse(raw);
    return parsed;
}
