import "dotenv/config";
import { loadConfig } from "./config.js";
import { runPipeline } from "./pipeline.js";
import { log } from "./utils/logger.js";

async function main(): Promise<void> {
  const userPrompt = process.argv.slice(2).join(" ");

  if (!userPrompt) {
    console.log(`
╔═══════════════════════════════════════════════════╗
║         LinkedIn Lead Finder v1.0                 ║
╚═══════════════════════════════════════════════════╝

Usage:
  npx tsx src/index.ts "your search prompt here"

Examples:
  npx tsx src/index.ts "find 100 leads who need AI assistants in UAE"
  npx tsx src/index.ts "найди 50 лидов которым нужен ИИ ассистент в Дубае"
  npx tsx src/index.ts "find 30 startup founders in Germany who need automation"

The tool will:
  1. Generate optimal LinkedIn search queries
  2. Search via Serper.dev (Google)
  3. Analyze results with Gemini AI
  4. Save JSON report to output/
  5. Send report to Telegram
`);
    process.exit(1);
  }

  log.info("╔═══════════════════════════════════════════════════╗");
  log.info("║         LinkedIn Lead Finder v1.0                 ║");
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
    log.info("");

    const outputPath = await runPipeline(userPrompt, config);
    log.info(`\nDone! Report: ${outputPath}`);
  } catch (err) {
    log.error(`Pipeline failed: ${err}`);
    process.exit(1);
  }
}

main();
