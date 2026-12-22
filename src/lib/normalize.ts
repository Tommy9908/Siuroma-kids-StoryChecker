export function normalizeForMatch(input: string): string {
  return input
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\u00a0]+/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function containsNormalized(haystack: string, needle: string): boolean {
  const h = normalizeForMatch(haystack);
  const n = normalizeForMatch(needle);
  if (!n) return false;
  return h.includes(n);
}
