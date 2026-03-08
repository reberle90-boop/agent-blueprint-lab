import fs from "node:fs";
import path from "node:path";
export class JsonlEventBus {
    logPath;
    seenIds = new Set();
    constructor(baseDir, filename = "events.jsonl") {
        fs.mkdirSync(baseDir, { recursive: true });
        this.logPath = path.join(baseDir, filename);
        if (!fs.existsSync(this.logPath)) {
            fs.writeFileSync(this.logPath, "", "utf8");
        }
        this.reloadSeen();
    }
    reloadSeen() {
        const content = fs.readFileSync(this.logPath, "utf8");
        if (!content.trim()) {
            return;
        }
        for (const line of content.split("\n")) {
            if (!line.trim()) {
                continue;
            }
            try {
                const ev = JSON.parse(line);
                if (ev.event_id) {
                    this.seenIds.add(ev.event_id);
                }
            }
            catch {
                // ignore invalid historic lines in this lightweight implementation
            }
        }
    }
    get path() {
        return this.logPath;
    }
    has(eventId) {
        return this.seenIds.has(eventId);
    }
    append(event) {
        if (this.has(event.event_id)) {
            return false;
        }
        fs.appendFileSync(this.logPath, JSON.stringify(event) + "\n", "utf8");
        this.seenIds.add(event.event_id);
        return true;
    }
    list() {
        const out = [];
        const content = fs.readFileSync(this.logPath, "utf8");
        for (const line of content.split("\n")) {
            if (!line.trim()) {
                continue;
            }
            out.push(JSON.parse(line));
        }
        return out;
    }
}
