import "dotenv/config";
import { loadConfig } from "../../../src/config.js";
import { SerperClient } from "../../../src/services/serper.js";
import { GeminiClient } from "../../../src/services/gemini.js";
import { QualifiedLead } from "../../../src/types/index.js";
import { analyzeReviews } from "../../../src/enrichment/review-analyzer.js";
import { BudgetTracker } from "../../../src/utils/concurrency.js";

async function main() {
  const company = process.argv[2];
  const location = process.argv[3] || "";

  if (!company) {
    console.log('Usage: npx tsx skills/review-analyzer/scripts/analyze.ts "Company Name" "Location"');
    process.exit(1);
  }

  const config = loadConfig();
  const serper = new SerperClient(config);
  const gemini = new GeminiClient(config);
  const budget = new BudgetTracker(10);

  const fakeLead: QualifiedLead = {
    name: "",
    linkedin_url: "",
    title: "",
    company,
    snippet: "",
    relevance_score: 0,
    source_type: "profile",
    why_needs_ai: "",
    evidence_sources: [],
  };

  console.log(`Analyzing reviews for: ${company} (${location || "global"})`);
  const result = await analyzeReviews(serper, gemini, fakeLead, budget);

  console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
