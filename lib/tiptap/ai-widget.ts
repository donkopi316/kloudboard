/**
 * Strip aiWidget nodes from editor JSON before saving.
 * Kept for backward compatibility with documents that may contain old AI widget nodes.
 */
export function stripAiWidgetNodes(json: any): any {
  if (!json) return json;
  if (json.type === "aiWidget") return null;
  if (json.content) {
    return {
      ...json,
      content: json.content.map(stripAiWidgetNodes).filter(Boolean),
    };
  }
  return json;
}
