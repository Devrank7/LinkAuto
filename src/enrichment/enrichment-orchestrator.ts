import { SerperClient } from "../services/serper.js";
import { GeminiClient } from "../services/gemini.js";
import {
  QualifiedLead,
  EnrichedLead,
  LeadEnrichment,
  EnrichmentConfig,
} from "../types/index.js";
import { parallelMap, BudgetTracker } from "../utils/concurrency.js";
import { computeScore, isHotLead } from "../processors/multi-scorer.js";
import { auditWebsite } from "./website-auditor.js";
import { analyzeReviews } from "./review-analyzer.js";
import { searchJobPostings } from "./job-signal-searcher.js";
import { log } from "../utils/logger.js";

async function searchPainByName(
  serper: SerperClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  gl?: string
): Promise<string[]> {
  if (!budget.canQuery()) return [];

  const searchTerm = lead.name || lead.company;
  if (!searchTerm || searchTerm === "Not found") return [];

  const query = `"${searchTerm}" need chatbot OR automate OR "AI assistant" OR "booking system" OR "too many calls"`;
  log.debug(`  [pain-search] Searching: ${query}`);

  try {
    const results = await serper.searchSingle(query, 5, gl);
    budget.record();

    return results
      .filter((r) => {
        const text = `${r.title} ${r.snippet}`.toLowerCase();
        return (
          text.includes("chatbot") ||
          text.includes("automate") ||
          text.includes("ai assistant") ||
          text.includes("booking") ||
          text.includes("too many calls") ||
          text.includes("whatsapp") ||
          text.includes("missed call")
        );
      })
      .map((r) => r.snippet);
  } catch {
    return [];
  }
}

export async function enrichLeads(
  leads: QualifiedLead[],
  serper: SerperClient,
  gemini: GeminiClient,
  config: EnrichmentConfig,
  gl?: string
): Promise<EnrichedLead[]> {
  const leadsToEnrich = leads.slice(0, config.maxLeadsToEnrich);
  const budget = new BudgetTracker(config.maxSerperQueries);

  log.info(
    `Enriching ${leadsToEnrich.length} leads (budget: ${config.maxSerperQueries} Serper queries, concurrency: ${config.concurrency})`
  );
  log.info(
    `Features: website=${config.features.websiteAudit}, reviews=${config.features.reviewAnalysis}, jobs=${config.features.jobSearch}, pain=${config.features.painSearch}`
  );

  const enrichedLeads = await parallelMap(
    leadsToEnrich,
    async (lead, index) => {
      log.info(
        `  Enriching lead ${index + 1}/${leadsToEnrich.length}: ${lead.name} (${lead.company}) [budget: ${budget.getRemaining()} queries left]`
      );

      const enrichment: LeadEnrichment = {
        website_audit: null,
        review_analysis: null,
        job_posting_signals: null,
        additional_pain_signals: [],
      };

      // Run all enrichment tasks in parallel for this lead
      const tasks: Promise<void>[] = [];

      if (config.features.websiteAudit) {
        tasks.push(
          auditWebsite(serper, lead, budget, config.websiteFetchTimeoutMs, gl).then(
            (r) => { enrichment.website_audit = r; }
          )
        );
      }

      if (config.features.reviewAnalysis) {
        tasks.push(
          analyzeReviews(serper, gemini, lead, budget, gl).then(
            (r) => { enrichment.review_analysis = r; }
          )
        );
      }

      if (config.features.jobSearch) {
        tasks.push(
          searchJobPostings(serper, lead, budget, gl).then(
            (r) => { enrichment.job_posting_signals = r; }
          )
        );
      }

      if (config.features.painSearch) {
        tasks.push(
          searchPainByName(serper, lead, budget, gl).then(
            (signals) => { enrichment.additional_pain_signals = signals; }
          )
        );
      }

      await Promise.allSettled(tasks);

      // Compute multi-dimensional score
      const scoring = computeScore(lead, enrichment);
      const hot = isHotLead(enrichment);

      const enrichedLead: EnrichedLead = {
        ...lead,
        enrichment,
        scoring,
        final_score: scoring.total,
        hot_lead: hot,
      };

      log.info(
        `  → ${lead.name}: score=${scoring.total.toFixed(2)} ${hot ? "🔥 HOT LEAD" : ""}`
      );

      return enrichedLead;
    },
    config.concurrency
  );

  // Sort by final_score descending
  enrichedLeads.sort((a, b) => b.final_score - a.final_score);

  const hotCount = enrichedLeads.filter((l) => l.hot_lead).length;
  log.info(
    `Enrichment complete: ${enrichedLeads.length} leads scored, ${hotCount} hot leads, ${budget.getUsed()} Serper queries used`
  );

  return enrichedLeads;
}
