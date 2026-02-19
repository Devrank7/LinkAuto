import {
  AppConfig,
  SerperSearchRequest,
  SerperSearchResponse,
  SerperOrganicResult,
  SerperPlacesRequest,
  SerperPlaceResult,
  SerperPlacesResponse,
  SerperReviewsRequest,
  SerperReview,
  SerperReviewsResponse,
  SerperNewsResult,
  SerperNewsResponse,
  SerperScrapeResponse,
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

  private async rawPost<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    const apiKey = this.getNextKey();
    const keyIdx = this.currentKeyIndex === 0 ? this.keys.length : this.currentKeyIndex;
    const url = `https://google.serper.dev/${endpoint}`;

    log.debug(`Serper ${endpoint} [key #${keyIdx}]: ${JSON.stringify(body).substring(0, 100)}`);

    return retryWithBackoff(
      async () => {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "X-API-KEY": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });

        if (response.status === 429) {
          throw new Error("RATE_LIMITED");
        }
        if (response.status === 400) {
          const text = await response.text();
          log.warn(`  → ${endpoint} rejected (400): ${text}`);
          return {} as T;
        }
        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Serper ${endpoint} error: ${response.status} ${text}`);
        }

        return (await response.json()) as T;
      },
      this.config.maxRetries,
      this.config.retryDelayMs
    );
  }

  // ═══════════════════════════════════════════
  // Web Search (existing)
  // ═══════════════════════════════════════════

  async search(request: SerperSearchRequest): Promise<SerperOrganicResult[]> {
    const keyIdx = this.currentKeyIndex;
    log.info(
      `Searching Serper [key #${keyIdx + 1}]: "${request.q.substring(0, 80)}${request.q.length > 80 ? "..." : ""}"`
    );

    try {
      const result = await this.rawPost<SerperSearchResponse>("search", request as unknown as Record<string, unknown>);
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

  // ═══════════════════════════════════════════
  // Places Search (Google Maps)
  // ═══════════════════════════════════════════

  async searchPlaces(request: SerperPlacesRequest): Promise<SerperPlaceResult[]> {
    log.info(`Serper Places: "${request.q.substring(0, 80)}"`);

    try {
      const result = await this.rawPost<SerperPlacesResponse>("places", request as unknown as Record<string, unknown>);
      const places = result.places || [];
      log.info(`  → Got ${places.length} places`);
      return places;
    } catch (err) {
      log.warn(`  → Places search failed: ${err}`);
      return [];
    }
  }

  async searchAllPlaces(
    query: string,
    gl?: string,
    location?: string
  ): Promise<SerperPlaceResult[]> {
    const request: SerperPlacesRequest = { q: query, gl, location, num: 20 };
    return this.searchPlaces(request);
  }

  // ═══════════════════════════════════════════
  // Google Reviews
  // ═══════════════════════════════════════════

  async getReviews(cid: string, num: number = 10): Promise<SerperReview[]> {
    log.debug(`Serper Reviews: cid=${cid}`);

    try {
      const result = await this.rawPost<SerperReviewsResponse>("reviews", { cid, num });
      const reviews = result.reviews || [];
      log.debug(`  → Got ${reviews.length} reviews`);
      return reviews;
    } catch (err) {
      log.warn(`  → Reviews fetch failed: ${err}`);
      return [];
    }
  }

  // ═══════════════════════════════════════════
  // News Search
  // ═══════════════════════════════════════════

  async searchNews(query: string, gl?: string, num: number = 10): Promise<SerperNewsResult[]> {
    log.info(`Serper News: "${query.substring(0, 80)}"`);

    try {
      const result = await this.rawPost<SerperNewsResponse>("news", { q: query, gl, num });
      const news = result.news || [];
      log.info(`  → Got ${news.length} news articles`);
      return news;
    } catch (err) {
      log.warn(`  → News search failed: ${err}`);
      return [];
    }
  }

  // ═══════════════════════════════════════════
  // Webpage Scrape (bypasses Cloudflare)
  // ═══════════════════════════════════════════

  async scrapeWebpage(url: string): Promise<SerperScrapeResponse | null> {
    log.debug(`Serper Scrape: ${url.substring(0, 80)}`);

    try {
      const result = await this.rawPost<SerperScrapeResponse>("scrape", { url });
      if (result.text || result.html) {
        log.debug(`  → Scraped ${(result.html || result.text || "").length} chars`);
        return result;
      }
      return null;
    } catch (err) {
      log.warn(`  → Scrape failed: ${err}`);
      return null;
    }
  }

  // ═══════════════════════════════════════════
  // Stats
  // ═══════════════════════════════════════════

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
