import fs from "node:fs";
import path from "node:path";
import type { EventEnvelope } from "./events.js";

export class JsonlEventBus {
  private readonly logPath: string;
  private readonly seenIds = new Set<string>();

  constructor(baseDir: string, filename = "events.jsonl") {
    fs.mkdirSync(baseDir, { recursive: true });
    this.logPath = path.join(baseDir, filename);
    if (!fs.existsSync(this.logPath)) {
      fs.writeFileSync(this.logPath, "", "utf8");
    }
    this.reloadSeen();
  }

  private reloadSeen(): void {
    const content = fs.readFileSync(this.logPath, "utf8");
    if (!content.trim()) {
      return;
    }
    for (const line of content.split("\n")) {
      if (!line.trim()) {
        continue;
      }
      try {
        const ev = JSON.parse(line) as EventEnvelope;
        if (ev.event_id) {
          this.seenIds.add(ev.event_id);
        }
      } catch {
        // ignore invalid historic lines in this lightweight implementation
      }
    }
  }

  get path(): string {
    return this.logPath;
  }

  has(eventId: string): boolean {
    return this.seenIds.has(eventId);
  }

  append(event: EventEnvelope): boolean {
    if (this.has(event.event_id)) {
      return false;
    }
    fs.appendFileSync(this.logPath, JSON.stringify(event) + "\n", "utf8");
    this.seenIds.add(event.event_id);
    return true;
  }

  list(): EventEnvelope[] {
    const out: EventEnvelope[] = [];
    const content = fs.readFileSync(this.logPath, "utf8");
    for (const line of content.split("\n")) {
      if (!line.trim()) {
        continue;
      }
      out.push(JSON.parse(line) as EventEnvelope);
    }
    return out;
  }
}

