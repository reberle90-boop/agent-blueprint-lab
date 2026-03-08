export interface OpenClawDraft {
    agents?: {
        defaults?: Record<string, unknown>;
        list?: Array<{
            id: string;
            name?: string;
            workspace?: string;
            model?: {
                primary?: string;
            };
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
            accounts?: Record<string, {
                token?: string;
                guilds?: Record<string, {
                    channels?: Record<string, {
                        allow?: boolean;
                        requireMention?: boolean;
                    }>;
                }>;
            }>;
        };
    };
}
export declare function loadOpenClawDraft(filePath: string): OpenClawDraft;
