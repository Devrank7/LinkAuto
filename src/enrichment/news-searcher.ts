import { SerperClient } from "../services/serper.js";
import { QualifiedLead, NewsSignal } from "../types/index.js";
import { BudgetTracker } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

const EXPANSION_KEYWORDS = [
  "opening", "new location", "new branch", "expanding",
  "expansion", "grand opening", "launched", "open new",
  "second location", "third location", "franchise",
];

const HIRING_KEYWORDS = [
  "hiring", "recruiting", "looking for", "job opening",
  "we are hiring", "join our team", "vacancy",
];

const FUNDING_KEYWORDS = [
  "funding", "investment", "raised", "seed round",
  "series a", "series b", "backed by", "investor",
];

export async function searchNewsSignals(
  serper: SerperClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  gl?: string
): Promise<NewsSignal> {
  const result: NewsSignal = {
    news_found: false,
    articles: [],
    is_expanding: false,
    is_hiring: false,
    recent_funding: false,
  };

  if (!budget.canQuery()) return result;

  const companyName = lead.company && lead.company !== "Not found" ? lead.company : "";
  if (!companyName) return result;

  const query = `"${companyName}" opening OR expanding OR hiring OR new location`;
  log.debug(`  [news-search] Searching news: ${query}`);

  try {
    const newsResults = await serper.searchNews(query, gl, 10);
    budget.record();

    if (newsResults.length === 0) return result;

    result.news_found = true;

    for (const article of newsResults) {
      const text = `${article.title} ${article.snippet}`.toLowerCase();

      result.articles.push({
        title: article.title,
        snippet: article.snippet,
        source: article.source,
        date: article.date,
        link: article.link,
      });

      // Check expansion signals
      if (!result.is_expanding) {
        result.is_expanding = EXPANSION_KEYWORDS.some((kw) => text.includes(kw));
      }

      // Check hiring signals
      if (!result.is_hiring) {
        result.is_hiring = HIRING_KEYWORDS.some((kw) => text.includes(kw));
      }

      // Check funding signals
      if (!result.recent_funding) {
        result.recent_funding = FUNDING_KEYWORDS.some((kw) => text.includes(kw));
      }
    }

    log.debug(
      `  [news-search] ${companyName}: news=${result.articles.length}, expanding=${result.is_expanding}, hiring=${result.is_hiring}, funding=${result.recent_funding}`
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.debug(`  [news-search] Failed for ${companyName}: ${msg}`);
  }

  return result;
}
