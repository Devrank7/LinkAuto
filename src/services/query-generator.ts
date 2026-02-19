import { GeminiClient } from "./gemini.js";
import { GeneratedQueries } from "../types/index.js";
import { log } from "../utils/logger.js";

const QUERY_GENERATION_PROMPT = `You are an expert at finding TRADITIONAL BUSINESS OWNERS who need AI but don't know it yet.

Generate NINE categories of Google search queries:

CATEGORY 1 — "owner_queries" (5-7 queries)
Find PROFILES of business owners in the specified industry and location.
NO AI keywords here — just find the owners themselves.
Patterns:
- site:linkedin.com/in [business type] owner [location]
- site:linkedin.com/in [business type] founder [location]
- site:linkedin.com/in [profession] [location] clinic OR practice OR agency

CATEGORY 2 — "pain_queries" (5-7 queries)
Find LinkedIn POSTS where people in this industry express PAIN POINTS that AI can solve.
Search for PROBLEMS, not solutions. Real business owners say things like:
- tired of answering same questions
- need to automate booking
- too many missed calls
- want chatbot for WhatsApp
- looking for way to automate
- spending too much time on admin
Patterns:
- site:linkedin.com/posts [business type] [location] automate booking
- site:linkedin.com/posts [profession] [location] too many calls
- site:linkedin.com/posts [profession] [location] need chatbot
- site:linkedin.com/posts [profession] [location] want automate WhatsApp

CATEGORY 3 — "multiplatform_queries" (4-6 queries)
Generic multi-platform pain points — Twitter/X, Reddit, forums combined.
Patterns:
- [profession] [location] how to automate booking forum
- [profession] [location] AI for my business
- [business type] [location] need help with customer service

CATEGORY 4 — "enhanced_pain_queries" (3-5 queries)
WinBix AI-specific pain signals. Find people who have EXACT problems our AI widget solves:
- answering WhatsApp messages at night
- patients or clients cant book online
- missing calls losing customers
- spending time answering repetitive questions
- need someone to respond after hours
Patterns:
- site:linkedin.com/posts [profession] [location] WhatsApp messages night
- site:linkedin.com/posts [business type] [location] missed calls patients
- site:linkedin.com/posts [profession] [location] respond after hours

CATEGORY 5 — "job_posting_queries" (2-3 queries)
Find job postings from this type of business — if they are hiring receptionists or admins, AI can help.
Patterns:
- site:linkedin.com/jobs [business type] [location] receptionist
- [business type] [location] hiring front desk administrator

CATEGORY 6 — "reddit_queries" (3-5 queries)
DEDICATED Reddit search. Find subreddits and posts where business owners discuss pain points.
Patterns:
- site:reddit.com [profession] booking system recommendation
- site:reddit.com [business type] missed calls clients
- site:reddit.com [profession] automate appointment scheduling
- site:reddit.com [business type] chatbot WhatsApp
- site:reddit.com [profession] tired answering same questions

CATEGORY 7 — "twitter_queries" (3-5 queries)
DEDICATED Twitter/X search. Find tweets about business pain points and needs.
Patterns:
- site:twitter.com [profession] [location] need chatbot
- site:x.com [profession] missed calls frustrated
- site:twitter.com [business type] [location] automate booking
- site:x.com [profession] hiring receptionist
- site:twitter.com [business type] customer service overwhelmed

CATEGORY 8 — "facebook_queries" (2-4 queries)
DEDICATED Facebook search. Find group posts and business pages with pain signals.
Patterns:
- site:facebook.com [profession] [location] booking system
- site:facebook.com [business type] [location] need help calls
- site:facebook.com/groups [profession] automate appointment

CATEGORY 9 — "news_queries" (2-3 queries)
Find news about growing businesses, new locations, expansions — these need automation.
Patterns:
- [business type] [location] opening new location
- [business type] [location] expanding hiring
- [profession] [location] growth 2025 2026

CRITICAL SYNTAX RULES:
- NEVER use trailing slash (site:linkedin.com/in NOT site:linkedin.com/in/)
- NEVER use parentheses ()
- NEVER use double quotes inside queries
- Keep queries SHORT: max 8 words after site:
- Each query = ONE specific angle

OUTPUT: Return ONLY valid JSON, no markdown fences:
{"owner_queries":["..."],"pain_queries":["..."],"multiplatform_queries":["..."],"enhanced_pain_queries":["..."],"job_posting_queries":["..."],"reddit_queries":["..."],"twitter_queries":["..."],"facebook_queries":["..."],"news_queries":["..."],"region":"Dubai","targetCount":20,"reasoning":"brief explanation"}

USER REQUEST: {USER_PROMPT}`;

export async function generateSearchQueries(
  gemini: GeminiClient,
  userPrompt: string
): Promise<GeneratedQueries> {
  log.info("Generating search queries (9 streams)...");

  const prompt = QUERY_GENERATION_PROMPT.replace("{USER_PROMPT}", userPrompt);
  const responseText = await gemini.generate(prompt);

  let cleaned = responseText
    .replace(/```json\n?/g, "")
    .replace(/```\n?/g, "")
    .trim();

  cleaned = cleaned.replace(/,\s*]/g, "]").replace(/,\s*}/g, "}");

  let parsed: GeneratedQueries;
  try {
    parsed = JSON.parse(cleaned) as GeneratedQueries;
  } catch {
    log.warn("JSON parse failed, attempting regex extraction...");
    const queryMatches = cleaned.match(/"([^"]{10,})"/g);
    if (queryMatches && queryMatches.length > 0) {
      const allQueries = queryMatches
        .map((m) => m.slice(1, -1))
        .filter(
          (q) =>
            q.includes("linkedin") ||
            q.includes("site:") ||
            q.includes("twitter") ||
            q.includes("reddit") ||
            q.includes("facebook") ||
            q.includes("x.com")
        );

      parsed = {
        owner_queries: allQueries.filter(
          (q) => q.includes("/in ") || q.includes("owner") || q.includes("founder")
        ),
        pain_queries: allQueries.filter(
          (q) =>
            q.includes("/posts") ||
            q.includes("automate") ||
            q.includes("chatbot") ||
            q.includes("need")
        ),
        multiplatform_queries: allQueries.filter(
          (q) => q.includes("forum") || (!q.includes("site:") && q.includes("automate"))
        ),
        reddit_queries: allQueries.filter((q) => q.includes("reddit.com")),
        twitter_queries: allQueries.filter((q) => q.includes("twitter.com") || q.includes("x.com")),
        facebook_queries: allQueries.filter((q) => q.includes("facebook.com")),
        region: "global",
        targetCount: 50,
        reasoning: "Extracted via fallback regex",
      };
    } else {
      log.error(
        `Failed to parse Gemini response: ${cleaned.substring(0, 300)}`
      );
      throw new Error("Gemini returned invalid JSON for query generation");
    }
  }

  // Sanitize all queries
  const sanitize = (queries: string[]) =>
    (queries || []).map((q) =>
      q
        .replace(/site:linkedin\.com\/in\//g, "site:linkedin.com/in ")
        .replace(/site:linkedin\.com\/posts\//g, "site:linkedin.com/posts ")
        .replace(/site:linkedin\.com\/pulse\//g, "site:linkedin.com/pulse ")
    );

  parsed.owner_queries = sanitize(parsed.owner_queries);
  parsed.pain_queries = sanitize(parsed.pain_queries);
  parsed.multiplatform_queries = sanitize(parsed.multiplatform_queries);
  parsed.enhanced_pain_queries = sanitize(parsed.enhanced_pain_queries || []);
  parsed.job_posting_queries = sanitize(parsed.job_posting_queries || []);
  parsed.reddit_queries = sanitize(parsed.reddit_queries || []);
  parsed.twitter_queries = sanitize(parsed.twitter_queries || []);
  parsed.facebook_queries = sanitize(parsed.facebook_queries || []);
  parsed.news_queries = sanitize(parsed.news_queries || []);

  const total =
    parsed.owner_queries.length +
    parsed.pain_queries.length +
    parsed.multiplatform_queries.length +
    (parsed.enhanced_pain_queries?.length || 0) +
    (parsed.job_posting_queries?.length || 0) +
    (parsed.reddit_queries?.length || 0) +
    (parsed.twitter_queries?.length || 0) +
    (parsed.facebook_queries?.length || 0) +
    (parsed.news_queries?.length || 0);

  log.info(`Generated ${total} queries for region "${parsed.region}":`);
  log.info(`  Stream 1 (owners):         ${parsed.owner_queries.length} queries`);
  log.info(`  Stream 2 (pain points):    ${parsed.pain_queries.length} queries`);
  log.info(`  Stream 3 (multi-platform): ${parsed.multiplatform_queries.length} queries`);
  log.info(`  Stream 4 (WinBix pain):    ${parsed.enhanced_pain_queries?.length || 0} queries`);
  log.info(`  Stream 5 (job postings):   ${parsed.job_posting_queries?.length || 0} queries`);
  log.info(`  Stream 6 (Reddit):         ${parsed.reddit_queries?.length || 0} queries`);
  log.info(`  Stream 7 (Twitter/X):      ${parsed.twitter_queries?.length || 0} queries`);
  log.info(`  Stream 8 (Facebook):       ${parsed.facebook_queries?.length || 0} queries`);
  log.info(`  Stream 9 (News):           ${parsed.news_queries?.length || 0} queries`);

  return parsed;
}
