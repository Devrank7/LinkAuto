import { RawSearchResult } from "../types/index.js";
import { log } from "../utils/logger.js";

export function deduplicateResults(
  results: RawSearchResult[]
): RawSearchResult[] {
  const seen = new Set<string>();
  const deduplicated: RawSearchResult[] = [];

  for (const result of results) {
    const normalizedUrl = normalizeLinkedInUrl(result.link);

    if (!seen.has(normalizedUrl)) {
      seen.add(normalizedUrl);
      deduplicated.push(result);
    }
  }

  const removed = results.length - deduplicated.length;
  log.info(
    `Deduplicated: ${results.length} → ${deduplicated.length} (removed ${removed} duplicates)`
  );
  return deduplicated;
}

function normalizeLinkedInUrl(url: string): string {
  try {
    const parsed = new URL(url);
    let path = parsed.pathname.toLowerCase();
    path = path.replace(/\/+$/, "");
    return `${parsed.hostname}${path}`;
  } catch {
    return url.toLowerCase().trim();
  }
}
