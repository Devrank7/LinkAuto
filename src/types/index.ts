export interface AppConfig {
  serperApiKeys: string[];
  geminiApiKey: string;
  telegramBotToken: string;
  telegramChatIds: string[];
  geminiModel: string;
  serperResultsPerQuery: number;
  pagesPerQuery: number;
  maxRetries: number;
  retryDelayMs: number;
}

export interface SerperSearchRequest {
  q: string;
  num: number;
  gl?: string;
  hl?: string;
  page?: number;
}

export interface SerperOrganicResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
}

export interface SerperSearchResponse {
  organic: SerperOrganicResult[];
  searchParameters: {
    q: string;
    gl?: string;
    hl?: string;
    num: number;
  };
}

// Search stream category
export type SearchStream = "owner" | "pain_point" | "multiplatform";

// Platform source
export type Platform = "linkedin" | "twitter" | "reddit" | "forum" | "other";

export interface RawSearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
  query: string;
  sourceType: "post" | "comment" | "profile";
  stream: SearchStream;
  platform: Platform;
}

export interface QualifiedLead {
  name: string;
  linkedin_url: string;
  title: string;
  company: string;
  snippet: string;
  relevance_score: number;
  source_type: "post" | "comment" | "profile";
  why_needs_ai: string;
  evidence_sources: string[];
}

export interface OutputReport {
  goal: string;
  search_parameters: {
    region: string;
    target_count: number;
    [key: string]: unknown;
  };
  created_at: string;
  leads: QualifiedLead[];
  total_found: number;
  search_queries_used: string[];
}

export interface GeneratedQueries {
  owner_queries: string[];
  pain_queries: string[];
  multiplatform_queries: string[];
  enhanced_pain_queries?: string[];
  job_posting_queries?: string[];
  region: string;
  targetCount: number;
  reasoning: string;
}

// ============================================================
// ENRICHMENT TYPES
// ============================================================

export interface WebsiteAuditResult {
  website_url: string | null;
  website_found: boolean;
  fetch_success: boolean;
  chat_widget_detected: boolean;
  chat_providers: string[];
  booking_system_detected: boolean;
  booking_providers: string[];
  contact_methods: string[];
  raw_signals: string[];
}

export interface ReviewAnalysisResult {
  reviews_found: boolean;
  total_snippets_analyzed: number;
  negative_communication_signals: string[];
  positive_signals: string[];
  has_booking_complaints: boolean;
  has_communication_complaints: boolean;
  sentiment_summary: string;
}

export interface JobPostingSignal {
  job_found: boolean;
  job_postings: Array<{
    title: string;
    source: string;
    link: string;
    snippet: string;
  }>;
  hiring_receptionist: boolean;
  hiring_admin: boolean;
  hiring_front_desk: boolean;
}

export interface LeadEnrichment {
  website_audit: WebsiteAuditResult | null;
  review_analysis: ReviewAnalysisResult | null;
  job_posting_signals: JobPostingSignal | null;
  additional_pain_signals: string[];
}

export interface ScoringBreakdown {
  no_chat_widget: number;
  no_booking_system: number;
  negative_reviews: number;
  explicit_pain: number;
  hiring_receptionist: number;
  base_industry_owner: number;
  multi_stream: number;
  total: number;
}

export interface EnrichedLead extends QualifiedLead {
  enrichment: LeadEnrichment | null;
  scoring: ScoringBreakdown | null;
  final_score: number;
  hot_lead: boolean;
}

export interface EnrichedOutputReport {
  goal: string;
  search_parameters: {
    region: string;
    target_count: number;
    [key: string]: unknown;
  };
  created_at: string;
  leads: EnrichedLead[];
  total_found: number;
  search_queries_used: string[];
  enrichment_stats: {
    leads_enriched: number;
    websites_audited: number;
    reviews_analyzed: number;
    job_postings_checked: number;
    hot_leads_found: number;
  };
  pipeline_version: string;
}

export interface EnrichmentConfig {
  enabled: boolean;
  maxLeadsToEnrich: number;
  maxSerperQueries: number;
  concurrency: number;
  websiteFetchTimeoutMs: number;
  features: {
    websiteAudit: boolean;
    reviewAnalysis: boolean;
    jobSearch: boolean;
    painSearch: boolean;
  };
}
