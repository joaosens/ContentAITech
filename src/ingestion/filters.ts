export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchesKeyword(text: string, keyword: string): boolean {
  const trimmed = keyword.trim().toLowerCase();
  if (!trimmed || !text) return false;
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(trimmed)}([^a-z0-9]|$)`, 'i');
  return pattern.test(text);
}

export function matchesAnyKeyword(text: string, keywords: string[]): boolean {
  if (!text || keywords.length === 0) return false;
  return keywords.some((kw) => matchesKeyword(text, kw));
}
