import { AppConfig, EnrichmentConfig } from "./types/index.js";

export interface FullConfig extends AppConfig {
  enrichment: EnrichmentConfig;
}

function parseBool(val: string | undefined, defaultVal: boolean): boolean {
  if (!val) return defaultVal;
  return val.toLowerCase() !== "false" && val !== "0";
}

export function loadConfig(): FullConfig {
  const serperKeys = [
    process.env.SERPER_API_KEY_1,
    process.env.SERPER_API_KEY_2,
    process.env.SERPER_API_KEY_3,
    process.env.SERPER_API_KEY_4,
    process.env.SERPER_API_KEY_5,
    process.env.SERPER_API_KEY_6,
  ].filter((k): k is string => !!k);

  if (serperKeys.length === 0) {
    throw new Error("No SERPER_API_KEY_* found in .env");
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY not set in .env");
  }
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error("TELEGRAM_BOT_TOKEN not set in .env");
  }

  const enrichment: EnrichmentConfig = {
    enabled: parseBool(process.env.ENRICHMENT_ENABLED, true),
    maxLeadsToEnrich: parseInt(process.env.ENRICHMENT_MAX_LEADS || "30", 10),
    maxSerperQueries: parseInt(process.env.ENRICHMENT_MAX_SERPER_QUERIES || "150", 10),
    concurrency: parseInt(process.env.ENRICHMENT_CONCURRENCY || "3", 10),
    websiteFetchTimeoutMs: parseInt(process.env.ENRICHMENT_WEBSITE_TIMEOUT || "10000", 10),
    features: {
      websiteAudit: parseBool(process.env.ENRICHMENT_WEBSITE_AUDIT, true),
      reviewAnalysis: parseBool(process.env.ENRICHMENT_REVIEW_ANALYSIS, true),
      jobSearch: parseBool(process.env.ENRICHMENT_JOB_SEARCH, true),
      painSearch: parseBool(process.env.ENRICHMENT_PAIN_SEARCH, true),
      newsSignals: parseBool(process.env.ENRICHMENT_NEWS_SIGNALS, true),
      outreachGeneration: parseBool(process.env.ENRICHMENT_OUTREACH, true),
    },
  };

  return {
    serperApiKeys: serperKeys,
    geminiApiKey: process.env.GEMINI_API_KEY,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramChatIds: (process.env.TELEGRAM_CHAT_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    serperResultsPerQuery: 10,
    pagesPerQuery: 3,
    maxRetries: 3,
    retryDelayMs: 1000,
    enrichment,
  };
}
