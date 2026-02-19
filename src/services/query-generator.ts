import { GeminiClient } from "./gemini.js";
import { GeneratedQueries } from "../types/index.js";
import { log } from "../utils/logger.js";

const QUERY_GENERATION_PROMPT = `You are an expert at finding TRADITIONAL BUSINESS OWNERS who need AI but don't know it yet.

Generate FIVE categories of Google search queries:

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
Same pain points but on OTHER platforms — Twitter/X, Reddit, forums.
Find people discussing these problems outside LinkedIn.
Patterns:
- site:twitter.com [profession] [location] need chatbot
- site:reddit.com [business type] [location] automate
- [profession] [location] how to automate booking forum
- site:x.com [profession] [location] AI for my business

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

CRITICAL SYNTAX RULES:
- NEVER use trailing slash (site:linkedin.com/in NOT site:linkedin.com/in/)
- NEVER use parentheses ()
- NEVER use double quotes inside queries
- Keep queries SHORT: max 8 words after site:
- Each query = ONE specific angle

OUTPUT: Return ONLY valid JSON, no markdown fences:
{"owner_queries":["..."],"pain_queries":["..."],"multiplatform_queries":["..."],"enhanced_pain_queries":["..."],"job_posting_queries":["..."],"region":"Dubai","targetCount":20,"reasoning":"brief explanation"}

USER REQUEST: {USER_PROMPT}`;

export async function generateSearchQueries(
  gemini: GeminiClient,
  userPrompt: string
): Promise<GeneratedQueries> {
  log.info("Generating search queries (5 streams)...");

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
            q.includes("reddit")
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
          (q) =>
            q.includes("twitter") ||
            q.includes("reddit") ||
            q.includes("x.com") ||
            q.includes("forum")
        ),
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

  const total =
    parsed.owner_queries.length +
    parsed.pain_queries.length +
    parsed.multiplatform_queries.length +
    (parsed.enhanced_pain_queries?.length || 0) +
    (parsed.job_posting_queries?.length || 0);

  log.info(`Generated ${total} queries for region "${parsed.region}":`);
  log.info(`  Stream 1 (owners):         ${parsed.owner_queries.length} queries`);
  log.info(`  Stream 2 (pain points):    ${parsed.pain_queries.length} queries`);
  log.info(`  Stream 3 (multi-platform): ${parsed.multiplatform_queries.length} queries`);
  log.info(`  Stream 4 (WinBix pain):    ${parsed.enhanced_pain_queries?.length || 0} queries`);
  log.info(`  Stream 5 (job postings):   ${parsed.job_posting_queries?.length || 0} queries`);

  return parsed;
}
