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
  region: string;
  targetCount: number;
  reasoning: string;
}
