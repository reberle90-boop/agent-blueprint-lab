import fs from "node:fs";
import path from "node:path";
import JSON5 from "json5";

export interface OpenClawDraft {
  agents?: {
    defaults?: Record<string, unknown>;
    list?: Array<{
      id: string;
      name?: string;
      workspace?: string;
      model?: { primary?: string };
      skills?: string[];
      default?: boolean;
    }>;
  };
  bindings?: Array<{
    agentId: string;
    match: {
      channel: string;
      accountId?: string;
    };
  }>;
  channels?: {
    discord?: {
      groupPolicy?: string;
      accounts?: Record<
        string,
        {
          token?: string;
          guilds?: Record<
            string,
            {
              channels?: Record<
                string,
                {
                  allow?: boolean;
                  requireMention?: boolean;
                }
              >;
            }
          >;
        }
      >;
    };
  };
}

export function loadOpenClawDraft(filePath: string): OpenClawDraft {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, "utf8");
  const parsed = JSON5.parse(raw) as OpenClawDraft;
  return parsed;
}

