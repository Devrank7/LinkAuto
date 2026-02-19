import {
  RawSearchResult,
  OutputReport,
  SearchStream,
  Platform,
  EnrichedLead,
  EnrichedOutputReport,
  ExtendedLeadEnrichment,
} from "./types/index.js";
import { FullConfig } from "./config.js";
import { GeminiClient } from "./services/gemini.js";
import { SerperClient } from "./services/serper.js";
import { TelegramSender } from "./services/telegram.js";
import { generateSearchQueries } from "./services/query-generator.js";
import { deduplicateResults } from "./processors/deduplicator.js";
import { analyzeLeads } from "./processors/lead-analyzer.js";
import { enrichLeads } from "./enrichment/enrichment-orchestrator.js";
import { writeOutputReport } from "./utils/file.js";
import { getCacheStats, recordRun, closeCache } from "./utils/cache.js";
import { log } from "./utils/logger.js";
import * as path from "node:path";

const REGION_GL_MAP: Record<string, string> = {
  uae: "ae",
  "united arab emirates": "ae",
  emirates: "ae",
  dubai: "ae",
  "abu dhabi": "ae",
  оаэ: "ae",
  дубай: "ae",
  эмираты: "ae",
  usa: "us",
  "united states": "us",
  сша: "us",
  uk: "gb",
  "united kingdom": "gb",
  germany: "de",
  германия: "de",
  france: "fr",
  франция: "fr",
  india: "in",
  индия: "in",
  "saudi arabia": "sa",
  qatar: "qa",
  bahrain: "bh",
  kuwait: "kw",
  oman: "om",
  global: "",
};

function regionToGlCode(region: string): string | undefined {
  const lower = region.toLowerCase().trim();
  return REGION_GL_MAP[lower] || undefined;
}

function classifySourceType(url: string): "post" | "comment" | "profile" {
  if (
    url.includes("/posts/") ||
    url.includes("/pulse/") ||
    url.includes("/status/") ||
    url.includes("/comments/")
  )
    return "post";
  if (url.includes("/feed/") || url.includes("comment")) return "comment";
  return "profile";
}

function detectPlatform(url: string): Platform {
  if (url.includes("linkedin.com")) return "linkedin";
  if (url.includes("twitter.com") || url.includes("x.com")) return "twitter";
  if (url.includes("reddit.com")) return "reddit";
  if (url.includes("facebook.com") || url.includes("fb.com")) return "facebook";
  if (
    url.includes("forum") ||
    url.includes("quora.com") ||
    url.includes("stackexchange")
  )
    return "forum";
  return "other";
}

async function runStream(
  serper: SerperClient,
  queries: string[],
  stream: SearchStream,
  streamLabel: string,
  glCode?: string
): Promise<RawSearchResult[]> {
  if (!queries || queries.length === 0) return [];
  log.info(`--- Stream: ${streamLabel} (${queries.length} queries) ---`);

  const searchResults = await serper.searchAll(queries, glCode);

  const results = searchResults.flatMap(({ query, results: r }) =>
    r.map((item) => ({
      title: item.title,
      link: item.link,
      snippet: item.snippet,
      position: item.position,
      query,
      sourceType: classifySourceType(item.link),
      stream,
      platform: detectPlatform(item.link),
    }))
  );

  log.info(`  → ${streamLabel}: ${results.length} results`);
  return results;
}

export async function runPipeline(
  userPrompt: string,
  config: FullConfig
): Promise<string> {
  const startTime = Date.now();
  const totalSteps = config.enrichment.enabled ? 8 : 6;
  const gemini = new GeminiClient(config);
  const serper = new SerperClient(config);
  const telegram = new TelegramSender(config);

  // Show cache stats
  try {
    const cacheStats = getCacheStats();
    log.info(`Cache: ${cacheStats.businesses} businesses, ${cacheStats.leads} leads tracked, ${cacheStats.runs} previous runs`);
  } catch {
    log.debug("Cache stats unavailable (first run)");
  }

  // ═══════════════════════════════════════════
  // Step 1: Generate 9 streams of queries
  // ═══════════════════════════════════════════
  log.info(`═══ Step 1/${totalSteps}: Generating search queries (9 streams) ═══`);
  const gq = await generateSearchQueries(gemini, userPrompt);
  log.info(`Region: ${gq.region} | Target: ${gq.targetCount} leads`);
  log.info(`Strategy: ${gq.reasoning}`);

  const glCode = regionToGlCode(gq.region);

  // ═══════════════════════════════════════════
  // Step 2: Execute all search streams
  // ═══════════════════════════════════════════
  log.info(`═══ Step 2/${totalSteps}: Multi-stream search (9 streams) ═══`);

  const ownerResults = await runStream(
    serper,
    gq.owner_queries,
    "owner",
    "Business owners",
    glCode
  );

  const painResults = await runStream(
    serper,
    gq.pain_queries,
    "pain_point",
    "Pain points",
    glCode
  );

  const multiResults = await runStream(
    serper,
    gq.multiplatform_queries,
    "multiplatform",
    "Multi-platform"
  );

  const enhancedPainResults = await runStream(
    serper,
    gq.enhanced_pain_queries || [],
    "pain_point",
    "WinBix pain signals",
    glCode
  );

  const jobResults = await runStream(
    serper,
    gq.job_posting_queries || [],
    "pain_point",
    "Job postings",
    glCode
  );

  // New streams: Reddit, Twitter/X, Facebook, News
  const redditResults = await runStream(
    serper,
    gq.reddit_queries || [],
    "reddit",
    "Reddit",
  );

  const twitterResults = await runStream(
    serper,
    gq.twitter_queries || [],
    "twitter",
    "Twitter/X",
  );

  const facebookResults = await runStream(
    serper,
    gq.facebook_queries || [],
    "facebook",
    "Facebook",
  );

  const newsResults = await runStream(
    serper,
    gq.news_queries || [],
    "news",
    "News/Growth signals",
    glCode
  );

  const allRawResults = [
    ...ownerResults,
    ...painResults,
    ...multiResults,
    ...enhancedPainResults,
    ...jobResults,
    ...redditResults,
    ...twitterResults,
    ...facebookResults,
    ...newsResults,
  ];
  log.info(`Total raw results: ${allRawResults.length}`);

  if (allRawResults.length === 0) {
    log.warn("No search results found. Try broader search terms.");
    throw new Error("No search results found");
  }

  // Platform breakdown
  const platformCounts = allRawResults.reduce(
    (acc, r) => {
      acc[r.platform] = (acc[r.platform] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  log.info(`Platforms: ${JSON.stringify(platformCounts)}`);

  // ═══════════════════════════════════════════
  // Step 3: Deduplicate
  // ═══════════════════════════════════════════
  log.info(`═══ Step 3/${totalSteps}: Deduplicating results ═══`);
  const deduped = deduplicateResults(allRawResults);

  // ═══════════════════════════════════════════
  // Step 4: AI-powered lead analysis
  // ═══════════════════════════════════════════
  log.info(`═══ Step 4/${totalSteps}: AI-powered lead analysis ═══`);
  const qualifiedLeads = await analyzeLeads(gemini, deduped, gq.targetCount);
  log.info(`Qualified leads: ${qualifiedLeads.length}`);

  // Build all used queries list
  const allQueries = [
    ...gq.owner_queries,
    ...gq.pain_queries,
    ...gq.multiplatform_queries,
    ...(gq.enhanced_pain_queries || []),
    ...(gq.job_posting_queries || []),
    ...(gq.reddit_queries || []),
    ...(gq.twitter_queries || []),
    ...(gq.facebook_queries || []),
    ...(gq.news_queries || []),
  ];

  let finalLeads: EnrichedLead[];
  let enrichmentStats = {
    leads_enriched: 0,
    websites_audited: 0,
    reviews_analyzed: 0,
    job_postings_checked: 0,
    news_signals_found: 0,
    hot_leads_found: 0,
    outreach_messages_generated: 0,
    cached_businesses: 0,
  };

  if (config.enrichment.enabled) {
    // ═══════════════════════════════════════════
    // Step 5: Multi-signal enrichment
    // ═══════════════════════════════════════════
    log.info(`═══ Step 5/${totalSteps}: Multi-signal enrichment ═══`);
    finalLeads = await enrichLeads(
      qualifiedLeads,
      serper,
      gemini,
      config.enrichment,
      glCode,
      gq.region
    );

    // ═══════════════════════════════════════════
    // Step 6: Scoring summary
    // ═══════════════════════════════════════════
    log.info(`═══ Step 6/${totalSteps}: Scoring summary ═══`);

    const hotLeads = finalLeads.filter((l) => l.hot_lead);
    const avgScore =
      finalLeads.length > 0
        ? finalLeads.reduce((sum, l) => sum + l.final_score, 0) / finalLeads.length
        : 0;

    enrichmentStats = {
      leads_enriched: finalLeads.length,
      websites_audited: finalLeads.filter(
        (l) => l.enrichment?.website_audit?.website_found
      ).length,
      reviews_analyzed: finalLeads.filter(
        (l) => l.enrichment?.review_analysis?.reviews_found
      ).length,
      job_postings_checked: finalLeads.filter(
        (l) => l.enrichment?.job_posting_signals?.job_found
      ).length,
      news_signals_found: finalLeads.filter(
        (l) => (l.enrichment as ExtendedLeadEnrichment)?.news_signals?.news_found
      ).length,
      hot_leads_found: hotLeads.length,
      outreach_messages_generated: finalLeads.filter(
        (l) => l.outreach_message
      ).length,
      cached_businesses: 0,
    };

    try {
      const cs = getCacheStats();
      enrichmentStats.cached_businesses = cs.businesses;
    } catch { /* ignore */ }

    log.info(`  Hot leads: ${hotLeads.length}`);
    log.info(`  Average score: ${avgScore.toFixed(2)}`);
    log.info(`  Websites audited: ${enrichmentStats.websites_audited}`);
    log.info(`  Reviews analyzed: ${enrichmentStats.reviews_analyzed}`);
    log.info(`  News signals: ${enrichmentStats.news_signals_found}`);
    log.info(`  Outreach messages: ${enrichmentStats.outreach_messages_generated}`);
  } else {
    // No enrichment — wrap leads with default enrichment fields
    finalLeads = qualifiedLeads.map((lead) => ({
      ...lead,
      enrichment: null,
      scoring: null,
      final_score: lead.relevance_score,
      hot_lead: false,
    }));
  }

  // ═══════════════════════════════════════════
  // Step 7: Write output JSON
  // ═══════════════════════════════════════════
  const writeStep = config.enrichment.enabled ? 7 : 5;
  log.info(`═══ Step ${writeStep}/${totalSteps}: Writing output report ═══`);

  const report: EnrichedOutputReport = {
    goal: userPrompt,
    search_parameters: {
      region: gq.region,
      target_count: gq.targetCount,
      streams: {
        owner_queries: gq.owner_queries.length,
        pain_queries: gq.pain_queries.length,
        multiplatform_queries: gq.multiplatform_queries.length,
        enhanced_pain_queries: gq.enhanced_pain_queries?.length || 0,
        job_posting_queries: gq.job_posting_queries?.length || 0,
        reddit_queries: gq.reddit_queries?.length || 0,
        twitter_queries: gq.twitter_queries?.length || 0,
        facebook_queries: gq.facebook_queries?.length || 0,
        news_queries: gq.news_queries?.length || 0,
      },
      platforms_searched: Object.keys(platformCounts),
    },
    created_at: new Date().toISOString(),
    leads: finalLeads,
    total_found: finalLeads.length,
    search_queries_used: allQueries,
    enrichment_stats: enrichmentStats,
    pipeline_version: "3.0",
  };

  const outputDir = path.resolve(process.cwd(), "output");
  const filePath = writeOutputReport(report as unknown as OutputReport, outputDir);
  log.info(`Report saved: ${filePath}`);

  // Record run in cache
  try {
    recordRun({
      prompt: userPrompt,
      region: gq.region,
      total_leads: finalLeads.length,
      hot_leads: enrichmentStats.hot_leads_found,
      serper_queries: Object.values(serper.getUsageStats()).reduce((a, b) => a + b, 0),
      output_file: filePath,
    });
  } catch { /* cache is non-critical */ }

  // ═══════════════════════════════════════════
  // Step 8: Send to Telegram
  // ═══════════════════════════════════════════
  const telegramStep = config.enrichment.enabled ? 8 : 6;
  log.info(`═══ Step ${telegramStep}/${totalSteps}: Sending to Telegram ═══`);

  const captionLines = [
    `Lead Report v3.0`,
    `${userPrompt.substring(0, 120)}`,
    `Leads: ${finalLeads.length} | Region: ${gq.region}`,
  ];

  if (config.enrichment.enabled) {
    const hotCount = enrichmentStats.hot_leads_found;
    captionLines.push(
      `Hot leads: ${hotCount} | Avg score: ${(finalLeads.reduce((s, l) => s + l.final_score, 0) / (finalLeads.length || 1)).toFixed(2)}`
    );
    captionLines.push(
      `Outreach messages: ${enrichmentStats.outreach_messages_generated}`
    );
  }

  captionLines.push(
    `Streams: 9 | Platforms: ${Object.keys(platformCounts).join(", ")}`
  );

  try {
    await telegram.sendJsonFile(filePath, captionLines.join("\n"));
    log.info("Telegram delivery complete");
  } catch (err) {
    log.error(`Telegram delivery failed: ${err}`);
  }

  // ═══════════════════════════════════════════
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  log.info("═══════════════════════════════════════════");
  log.info("Pipeline complete!");
  log.info(`  Time: ${elapsed}s`);
  log.info(`  Queries: ${allQueries.length}`);
  log.info(`  Raw results: ${allRawResults.length}`);
  log.info(`  After dedup: ${deduped.length}`);
  log.info(`  Qualified leads: ${qualifiedLeads.length}`);
  if (config.enrichment.enabled) {
    log.info(`  Enriched leads: ${finalLeads.length}`);
    log.info(`  Hot leads: ${enrichmentStats.hot_leads_found}`);
    log.info(`  Outreach messages: ${enrichmentStats.outreach_messages_generated}`);
  }
  log.info(`  Serper usage: ${JSON.stringify(serper.getUsageStats())}`);
  log.info(`  Output: ${filePath}`);
  log.info("═══════════════════════════════════════════");

  closeCache();
  return filePath;
}
