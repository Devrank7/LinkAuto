import "dotenv/config";
import { loadConfig } from "./config.js";
import { runPipeline } from "./pipeline.js";
import { log } from "./utils/logger.js";

async function main(): Promise<void> {
  const userPrompt = process.argv.slice(2).join(" ");

  if (!userPrompt) {
    console.log(`
╔═══════════════════════════════════════════════════╗
║      LinkedIn Lead Finder v2.0 (WinBix AI)       ║
╚═══════════════════════════════════════════════════╝

Usage:
  npx tsx src/index.ts "your search prompt here"

Examples:
  npx tsx src/index.ts "find 20 dental clinic owners in Dubai who need AI"
  npx tsx src/index.ts "найди 50 лидов которым нужен ИИ ассистент в Дубае"
  npx tsx src/index.ts "find 30 salon owners in Germany who need automation"

The tool will:
  1. Generate 5-stream search queries
  2. Search via Serper.dev (Google) across LinkedIn, Twitter, Reddit
  3. Analyze results with Gemini AI
  4. Enrich leads (website audit, reviews, job postings)
  5. Score leads with multi-dimensional formula
  6. Save JSON report to output/
  7. Send report to Telegram
`);
    process.exit(1);
  }

  log.info("╔═══════════════════════════════════════════════════╗");
  log.info("║      LinkedIn Lead Finder v2.0 (WinBix AI)       ║");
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
      `Enrichment: ${config.enrichment.enabled ? "ON" : "OFF"} (website=${config.enrichment.features.websiteAudit}, reviews=${config.enrichment.features.reviewAnalysis}, jobs=${config.enrichment.features.jobSearch}, pain=${config.enrichment.features.painSearch})`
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
