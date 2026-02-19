import { SerperClient } from "../services/serper.js";
import { GeminiClient } from "../services/gemini.js";
import {
  QualifiedLead,
  EnrichedLead,
  ExtendedLeadEnrichment,
  EnrichmentConfig,
} from "../types/index.js";
import { parallelMap, BudgetTracker } from "../utils/concurrency.js";
import { computeScore, isHotLead } from "../processors/multi-scorer.js";
import { auditWebsite } from "./website-auditor.js";
import { analyzeReviews } from "./review-analyzer.js";
import { searchJobPostings } from "./job-signal-searcher.js";
import { searchNewsSignals } from "./news-searcher.js";
import { generateOutreach } from "./outreach-generator.js";
import { cacheBusiness, getCachedBusiness, trackLead } from "../utils/cache.js";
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
  gl?: string,
  region?: string
): Promise<EnrichedLead[]> {
  const leadsToEnrich = leads.slice(0, config.maxLeadsToEnrich);
  const budget = new BudgetTracker(config.maxSerperQueries);

  log.info(
    `Enriching ${leadsToEnrich.length} leads (budget: ${config.maxSerperQueries} Serper queries, concurrency: ${config.concurrency})`
  );
  log.info(
    `Features: website=${config.features.websiteAudit}, reviews=${config.features.reviewAnalysis}, jobs=${config.features.jobSearch}, pain=${config.features.painSearch}, news=${config.features.newsSignals}, outreach=${config.features.outreachGeneration}`
  );

  const enrichedLeads = await parallelMap(
    leadsToEnrich,
    async (lead, index) => {
      log.info(
        `  Enriching lead ${index + 1}/${leadsToEnrich.length}: ${lead.name} (${lead.company}) [budget: ${budget.getRemaining()} queries left]`
      );

      // Check cache first
      const cached = getCachedBusiness(lead.company || "", region || "");
      if (cached && cached.enrichment_json) {
        try {
          const cachedEnrichment = JSON.parse(cached.enrichment_json as string) as ExtendedLeadEnrichment;
          const scoring = computeScore(lead, cachedEnrichment);
          const hot = isHotLead(cachedEnrichment);
          log.info(`  → ${lead.name}: CACHED score=${scoring.total.toFixed(2)} ${hot ? "HOT" : ""}`);
          return {
            ...lead,
            enrichment: cachedEnrichment,
            scoring,
            final_score: scoring.total,
            hot_lead: hot,
          } as EnrichedLead;
        } catch {
          // Cache parse failed, proceed with fresh enrichment
        }
      }

      const enrichment: ExtendedLeadEnrichment = {
        website_audit: null,
        review_analysis: null,
        job_posting_signals: null,
        additional_pain_signals: [],
        news_signals: null,
        tech_detection: null,
        outreach_message: null,
      };

      // Run all enrichment tasks in parallel for this lead
      const tasks: Promise<void>[] = [];

      if (config.features.websiteAudit) {
        tasks.push(
          auditWebsite(serper, lead, budget, config.websiteFetchTimeoutMs, gl).then(
            (r) => {
              enrichment.website_audit = r.audit;
              enrichment.tech_detection = r.techDetection;
            }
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

      if (config.features.newsSignals) {
        tasks.push(
          searchNewsSignals(serper, lead, budget, gl).then(
            (r) => { enrichment.news_signals = r; }
          )
        );
      }

      await Promise.allSettled(tasks);

      // Compute multi-dimensional score
      const scoring = computeScore(lead, enrichment);
      const hot = isHotLead(enrichment);

      // Generate outreach message for hot leads or high-scoring leads
      if (config.features.outreachGeneration && (hot || scoring.total >= 0.5)) {
        const enrichedForOutreach: EnrichedLead = {
          ...lead,
          enrichment,
          scoring,
          final_score: scoring.total,
          hot_lead: hot,
        };
        try {
          enrichment.outreach_message = await generateOutreach(gemini, enrichedForOutreach, region || "global");
        } catch {
          // Outreach generation is non-critical
        }
      }

      // Save to cache
      try {
        cacheBusiness({
          company_name: lead.company || "",
          location: region || "",
          website_url: enrichment.website_audit?.website_url,
          has_chat_widget: enrichment.website_audit?.chat_widget_detected,
          has_booking_system: enrichment.website_audit?.booking_system_detected,
          enrichment_json: JSON.stringify(enrichment),
        });
        trackLead({
          linkedin_url: lead.linkedin_url,
          company: lead.company || "",
          name: lead.name || "",
          score: scoring.total,
          is_hot: hot,
        });
      } catch {
        // Cache write is non-critical
      }

      const enrichedLead: EnrichedLead = {
        ...lead,
        enrichment,
        scoring,
        final_score: scoring.total,
        hot_lead: hot,
        outreach_message: enrichment.outreach_message,
      };

      log.info(
        `  → ${lead.name}: score=${scoring.total.toFixed(2)} ${hot ? "HOT LEAD" : ""}`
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
