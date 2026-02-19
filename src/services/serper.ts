import {
  AppConfig,
  SerperSearchRequest,
  SerperSearchResponse,
  SerperOrganicResult,
} from "../types/index.js";
import { retryWithBackoff } from "../utils/retry.js";
import { log } from "../utils/logger.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SerperClient {
  private keys: string[];
  private currentKeyIndex: number = 0;
  private keyUsage: Map<string, number> = new Map();

  constructor(private config: AppConfig) {
    this.keys = config.serperApiKeys;
    for (const key of this.keys) {
      this.keyUsage.set(key, 0);
    }
  }

  private getNextKey(): string {
    const key = this.keys[this.currentKeyIndex];
    this.currentKeyIndex = (this.currentKeyIndex + 1) % this.keys.length;
    this.keyUsage.set(key, (this.keyUsage.get(key) || 0) + 1);
    return key;
  }

  async search(request: SerperSearchRequest): Promise<SerperOrganicResult[]> {
    const apiKey = this.getNextKey();
    const keyIdx = this.currentKeyIndex === 0 ? this.keys.length : this.currentKeyIndex;
    log.info(
      `Searching Serper [key #${keyIdx}]: "${request.q.substring(0, 80)}${request.q.length > 80 ? "..." : ""}"`
    );

    try {
      const result = await retryWithBackoff(
        async () => {
          const response = await fetch("https://google.serper.dev/search", {
            method: "POST",
            headers: {
              "X-API-KEY": apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(request),
          });

          if (response.status === 429) {
            throw new Error("RATE_LIMITED");
          }
          if (response.status === 400) {
            // Query syntax rejected by Serper — skip, don't retry
            const body = await response.text();
            log.warn(`  → Query rejected (400): ${body}`);
            return { organic: [], searchParameters: { q: request.q, num: request.num } } as SerperSearchResponse;
          }
          if (!response.ok) {
            const body = await response.text();
            throw new Error(`Serper API error: ${response.status} ${body}`);
          }

          return (await response.json()) as SerperSearchResponse;
        },
        this.config.maxRetries,
        this.config.retryDelayMs
      );

      const organic = result.organic || [];
      log.info(`  → Got ${organic.length} results`);
      return organic;
    } catch (err) {
      log.warn(`  → Search failed, skipping: ${err}`);
      return [];
    }
  }

  async searchAll(
    queries: string[],
    gl?: string,
    _hl?: string
  ): Promise<{ query: string; results: SerperOrganicResult[] }[]> {
    const allResults: { query: string; results: SerperOrganicResult[] }[] = [];
    const pagesPerQuery = this.config.pagesPerQuery;

    for (const q of queries) {
      const queryResults: SerperOrganicResult[] = [];

      for (let page = 1; page <= pagesPerQuery; page++) {
        const results = await this.search({
          q,
          num: 10,
          gl,
          page,
        });
        queryResults.push(...results);

        if (results.length < 10) break; // No more pages
        if (page < pagesPerQuery) await sleep(200);
      }

      allResults.push({ query: q, results: queryResults });
      await sleep(300);
    }

    return allResults;
  }

  async searchSingle(
    query: string,
    num: number = 5,
    gl?: string
  ): Promise<SerperOrganicResult[]> {
    return this.search({ q: query, num, gl });
  }

  getUsageStats(): Record<string, number> {
    const stats: Record<string, number> = {};
    let i = 1;
    for (const [_key, count] of this.keyUsage) {
      stats[`key_${i}`] = count;
      i++;
    }
    return stats;
  }
}
