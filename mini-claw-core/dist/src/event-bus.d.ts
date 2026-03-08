import type { EventEnvelope } from "./events.js";
export declare class JsonlEventBus {
    private readonly logPath;
    private readonly seenIds;
    constructor(baseDir: string, filename?: string);
    private reloadSeen;
    get path(): string;
    has(eventId: string): boolean;
    append(event: EventEnvelope): boolean;
    list(): EventEnvelope[];
}
