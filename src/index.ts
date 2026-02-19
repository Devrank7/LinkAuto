import "dotenv/config";
import { loadConfig } from "./config.js";
import { runPipeline } from "./pipeline.js";
import { log } from "./utils/logger.js";

async function main(): Promise<void> {
  const userPrompt = process.argv.slice(2).join(" ");

  if (!userPrompt) {
    console.log(`
╔═══════════════════════════════════════════════════╗
║      LinkedIn Lead Finder v3.0 (WinBix AI)       ║
╚═══════════════════════════════════════════════════╝

Usage:
  npx tsx src/index.ts "your search prompt here"

Examples:
  npx tsx src/index.ts "find 20 dental clinic owners in Dubai who need AI"
  npx tsx src/index.ts "найди 50 лидов которым нужен ИИ ассистент в Дубае"
  npx tsx src/index.ts "find 30 salon owners in Germany who need automation"

The tool will:
  1. Generate 9-stream search queries (LinkedIn, Reddit, X, Facebook, News)
  2. Search via Serper.dev across all platforms
  3. Analyze results with Gemini AI
  4. Enrich leads (website+Wappalyzer, reviews, jobs, news)
  5. Score leads with multi-dimensional formula (8 factors)
  6. Generate personalized outreach messages for hot leads
  7. Cache results in SQLite for future runs
  8. Save JSON report to output/
  9. Send report to Telegram
`);
    process.exit(1);
  }

  log.info("╔═══════════════════════════════════════════════════╗");
  log.info("║      LinkedIn Lead Finder v3.0 (WinBix AI)       ║");
  log.info("╚═══════════════════════════════════════════════════╝");
  log.info(`Prompt: "${userPrompt}"`);
  log.info("");

  try {
    const config = loadConfig();
    log.info(
      `Config: ${config.serperApiKeys.length} Serper keys, Gemini model: ${config.geminiModel}`
    );
    log.info(
      `Telegram: ${config.telegramChatIds.length} chat(s) configured`
    );
    log.info(
      `Enrichment: ${config.enrichment.enabled ? "ON" : "OFF"} (website=${config.enrichment.features.websiteAudit}, reviews=${config.enrichment.features.reviewAnalysis}, jobs=${config.enrichment.features.jobSearch}, pain=${config.enrichment.features.painSearch}, news=${config.enrichment.features.newsSignals}, outreach=${config.enrichment.features.outreachGeneration})`
    );
    log.info("");

    const outputPath = await runPipeline(userPrompt, config);
    log.info(`\nDone! Report: ${outputPath}`);
  } catch (err) {
    log.error(`Pipeline failed: ${err}`);
    process.exit(1);
  }
}

main();
