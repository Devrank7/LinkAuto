import {
  AppConfig,
  RawSearchResult,
  OutputReport,
  SearchStream,
  Platform,
} from "./types/index.js";
import { GeminiClient } from "./services/gemini.js";
import { SerperClient } from "./services/serper.js";
import { TelegramSender } from "./services/telegram.js";
import { generateSearchQueries } from "./services/query-generator.js";
import { deduplicateResults } from "./processors/deduplicator.js";
import { analyzeLeads } from "./processors/lead-analyzer.js";
import { writeOutputReport } from "./utils/file.js";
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
  config: AppConfig
): Promise<string> {
  const startTime = Date.now();
  const gemini = new GeminiClient(config);
  const serper = new SerperClient(config);
  const telegram = new TelegramSender(config);

  // ═══════════════════════════════════════════
  // Step 1: Generate 3 streams of queries
  // ═══════════════════════════════════════════
  log.info("═══ Step 1/6: Generating search queries (3 streams) ═══");
  const gq = await generateSearchQueries(gemini, userPrompt);
  log.info(`Region: ${gq.region} | Target: ${gq.targetCount} leads`);
  log.info(`Strategy: ${gq.reasoning}`);

  const glCode = regionToGlCode(gq.region);

  // ═══════════════════════════════════════════
  // Step 2: Execute all 3 search streams
  // ═══════════════════════════════════════════
  log.info("═══ Step 2/6: Multi-stream search ═══");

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
    // No glCode — global search for multi-platform
  );

  const allRawResults = [...ownerResults, ...painResults, ...multiResults];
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
  log.info("═══ Step 3/6: Deduplicating results ═══");
  const deduped = deduplicateResults(allRawResults);

  // ═══════════════════════════════════════════
  // Step 4: AI-powered lead analysis
  // ═══════════════════════════════════════════
  log.info("═══ Step 4/6: AI-powered lead analysis ═══");
  const qualifiedLeads = await analyzeLeads(gemini, deduped, gq.targetCount);
  log.info(`Qualified leads: ${qualifiedLeads.length}`);

  // ═══════════════════════════════════════════
  // Step 5: Write output JSON
  // ═══════════════════════════════════════════
  log.info("═══ Step 5/6: Writing output report ═══");

  const allQueries = [
    ...gq.owner_queries,
    ...gq.pain_queries,
    ...gq.multiplatform_queries,
  ];

  const report: OutputReport = {
    goal: userPrompt,
    search_parameters: {
      region: gq.region,
      target_count: gq.targetCount,
      streams: {
        owner_queries: gq.owner_queries.length,
        pain_queries: gq.pain_queries.length,
        multiplatform_queries: gq.multiplatform_queries.length,
      },
      platforms_searched: Object.keys(platformCounts),
    },
    created_at: new Date().toISOString(),
    leads: qualifiedLeads,
    total_found: qualifiedLeads.length,
    search_queries_used: allQueries,
  };

  const outputDir = path.resolve(process.cwd(), "output");
  const filePath = writeOutputReport(report, outputDir);
  log.info(`Report saved: ${filePath}`);

  // ═══════════════════════════════════════════
  // Step 6: Send to Telegram
  // ═══════════════════════════════════════════
  log.info("═══ Step 6/6: Sending to Telegram ═══");
  const caption = [
    `Lead Report`,
    `${userPrompt.substring(0, 150)}`,
    `Leads: ${qualifiedLeads.length} | Region: ${gq.region}`,
    `Streams: owners(${gq.owner_queries.length}) + pain(${gq.pain_queries.length}) + multi(${gq.multiplatform_queries.length})`,
    `Platforms: ${Object.keys(platformCounts).join(", ")}`,
  ].join("\n");

  try {
    await telegram.sendJsonFile(filePath, caption);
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
  log.info(`  Serper usage: ${JSON.stringify(serper.getUsageStats())}`);
  log.info(`  Output: ${filePath}`);
  log.info("═══════════════════════════════════════════");

  return filePath;
}
