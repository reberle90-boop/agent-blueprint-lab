export function resolveRoute(sender, item, rules) {
    const matches = rules
        .filter((r) => r.sender === sender)
        .filter((r) => (r.matchType ? r.matchType === item.type : true))
        .sort((a, b) => b.priority - a.priority);
    if (matches.length === 0) {
        throw new Error(`No route found for sender=${sender} type=${item.type}`);
    }
    return matches[0].targetAgent;
}
