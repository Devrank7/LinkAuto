import { QualifiedLead, LeadEnrichment, ScoringBreakdown, ExtendedLeadEnrichment } from "../types/index.js";

const WEIGHTS = {
  NO_CHAT_WIDGET: 0.15,
  NO_BOOKING_SYSTEM: 0.10,
  NEGATIVE_REVIEWS: 0.18,
  EXPLICIT_PAIN: 0.18,
  HIRING_RECEPTIONIST: 0.12,
  BASE_INDUSTRY_OWNER: 0.07,
  MULTI_STREAM: 0.10,
  NEWS_GROWTH: 0.10,
};

export function computeScore(
  lead: QualifiedLead,
  enrichment: LeadEnrichment | ExtendedLeadEnrichment | null
): ScoringBreakdown {
  const breakdown: ScoringBreakdown = {
    no_chat_widget: 0,
    no_booking_system: 0,
    negative_reviews: 0,
    explicit_pain: 0,
    hiring_receptionist: 0,
    base_industry_owner: 0,
    multi_stream: 0,
    news_growth_signal: 0,
    total: 0,
  };

  // Base score: passed initial AI qualification = right industry + owner
  breakdown.base_industry_owner = WEIGHTS.BASE_INDUSTRY_OWNER;

  // Multi-stream bonus
  if (lead.evidence_sources && lead.evidence_sources.length > 1) {
    breakdown.multi_stream = WEIGHTS.MULTI_STREAM;
  }

  if (enrichment) {
    // Website audit signals
    const wa = enrichment.website_audit;
    if (wa && wa.website_found && wa.fetch_success) {
      if (!wa.chat_widget_detected) {
        breakdown.no_chat_widget = WEIGHTS.NO_CHAT_WIDGET;
      }
      if (!wa.booking_system_detected) {
        breakdown.no_booking_system = WEIGHTS.NO_BOOKING_SYSTEM;
      }
    }

    // Review analysis signals
    const ra = enrichment.review_analysis;
    if (ra && ra.reviews_found) {
      if (ra.has_booking_complaints || ra.has_communication_complaints) {
        breakdown.negative_reviews = WEIGHTS.NEGATIVE_REVIEWS;
      }
    }

    // Explicit pain signals
    const hasPainFromStream =
      lead.evidence_sources &&
      (lead.evidence_sources.includes("pain_point") ||
        lead.evidence_sources.includes("multiplatform"));
    const hasPainFromEnrichment =
      enrichment.additional_pain_signals &&
      enrichment.additional_pain_signals.length > 0;

    if (hasPainFromStream || hasPainFromEnrichment) {
      breakdown.explicit_pain = WEIGHTS.EXPLICIT_PAIN;
    }

    // Job posting signals
    const jp = enrichment.job_posting_signals;
    if (jp && (jp.hiring_receptionist || jp.hiring_admin || jp.hiring_front_desk)) {
      breakdown.hiring_receptionist = WEIGHTS.HIRING_RECEPTIONIST;
    }

    // News / Growth signals
    const extended = enrichment as ExtendedLeadEnrichment;
    if (extended.news_signals) {
      const ns = extended.news_signals;
      if (ns.is_expanding || ns.is_hiring || ns.recent_funding) {
        breakdown.news_growth_signal = WEIGHTS.NEWS_GROWTH;
      }
    }
  }

  // Calculate total, cap at 1.0
  breakdown.total = Math.min(
    1.0,
    breakdown.no_chat_widget +
      breakdown.no_booking_system +
      breakdown.negative_reviews +
      breakdown.explicit_pain +
      breakdown.hiring_receptionist +
      breakdown.base_industry_owner +
      breakdown.multi_stream +
      breakdown.news_growth_signal
  );

  return breakdown;
}

export function isHotLead(enrichment: LeadEnrichment | ExtendedLeadEnrichment | null): boolean {
  if (!enrichment || !enrichment.website_audit) return false;
  const wa = enrichment.website_audit;
  return (
    wa.website_found &&
    wa.fetch_success &&
    !wa.chat_widget_detected &&
    !wa.booking_system_detected
  );
}
