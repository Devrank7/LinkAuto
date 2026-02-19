import "dotenv/config";
import * as fs from "node:fs";
import * as path from "node:path";
import { loadConfig } from "../../../src/config.js";
import { SerperClient } from "../../../src/services/serper.js";
import { GeminiClient } from "../../../src/services/gemini.js";
import { QualifiedLead, EnrichedOutputReport, ExtendedLeadEnrichment } from "../../../src/types/index.js";
import { enrichLeads } from "../../../src/enrichment/enrichment-orchestrator.js";
import { log } from "../../../src/utils/logger.js";

async function main() {
  const inputFile = process.argv[2];

  if (!inputFile) {
    console.log("Usage: npx tsx skills/lead-finder/scripts/enrich.ts <output-json-file>");
    console.log("Example: npx tsx skills/lead-finder/scripts/enrich.ts output/output_2026-02-19_14-15-47.json");
    process.exit(1);
  }

  const filePath = path.resolve(inputFile);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  const leads: QualifiedLead[] = data.leads || [];

  if (leads.length === 0) {
    console.error("No leads found in the input file");
    process.exit(1);
  }

  log.info(`Loaded ${leads.length} leads from ${filePath}`);

  const config = loadConfig();
  const serper = new SerperClient(config);
  const gemini = new GeminiClient(config);

  const enrichedLeads = await enrichLeads(
    leads,
    serper,
    gemini,
    config.enrichment
  );

  // Write enriched output
  const enrichedReport: EnrichedOutputReport = {
    ...data,
    leads: enrichedLeads,
    enrichment_stats: {
      leads_enriched: enrichedLeads.length,
      websites_audited: enrichedLeads.filter(
        (l) => l.enrichment?.website_audit?.website_found
      ).length,
      reviews_analyzed: enrichedLeads.filter(
        (l) => l.enrichment?.review_analysis?.reviews_found
      ).length,
      job_postings_checked: enrichedLeads.filter(
        (l) => l.enrichment?.job_posting_signals?.job_found
      ).length,
      news_signals_found: enrichedLeads.filter(
        (l) => (l.enrichment as ExtendedLeadEnrichment)?.news_signals?.news_found
      ).length,
      hot_leads_found: enrichedLeads.filter((l) => l.hot_lead).length,
      outreach_messages_generated: enrichedLeads.filter((l) => l.outreach_message).length,
      cached_businesses: 0,
    },
    pipeline_version: "3.0",
  };

  const outName = path.basename(filePath, ".json") + "_enriched.json";
  const outPath = path.join(path.dirname(filePath), outName);
  fs.writeFileSync(outPath, JSON.stringify(enrichedReport, null, 2));

  log.info(`Enriched report saved: ${outPath}`);
  log.info(`Hot leads: ${enrichedReport.enrichment_stats.hot_leads_found}`);
}

main().catch(console.error);
