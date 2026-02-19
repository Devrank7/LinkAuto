import { GeminiClient } from "../services/gemini.js";
import { RawSearchResult, QualifiedLead } from "../types/index.js";
import { log } from "../utils/logger.js";

const BATCH_SIZE = 25;

const ANALYSIS_PROMPT = `You are an expert B2B lead qualification analyst. Your task is to find TRADITIONAL BUSINESS OWNERS who need AI — NOT people who work in AI/tech.

CONTEXT: You will receive search results from multiple streams:
- "owner" stream: LinkedIn profiles of business owners (these are candidates)
- "pain_point" stream: LinkedIn posts where people express problems AI can solve
- "multiplatform" stream: Posts from Twitter, Reddit, forums about AI needs

CRITICAL DISTINCTION:
INCLUDE: Dentist who owns a clinic and wrote "I wish I had a chatbot on my website"
EXCLUDE: AI startup founder who builds chatbots for dental clinics
INCLUDE: Real estate agency owner who said "I need to automate my lead follow-ups"
EXCLUDE: AI consultant who helps realtors with automation

MUST EXCLUDE (score 0, do not return):
- People who work at AI companies, AI startups, AI agencies
- AI consultants, AI engineers, AI specialists, ML engineers
- Companies that BUILD or SELL AI products/services
- Tech companies, SaaS companies, software companies
- Digital marketing agencies that offer AI services
- Generic corporate pages without a specific person

MUST INCLUDE (ideal leads):
- Owners/founders of traditional businesses (clinics, salons, restaurants, agencies, shops)
- People in non-tech roles who EXPRESSED interest or need for AI/automation
- Business owners who mentioned wanting chatbots, automation, better booking systems
- People who posted about being overwhelmed with admin tasks, calls, messages

SCORING CRITERIA:
- 0.9-1.0: Traditional business owner who EXPLICITLY said they need/want AI/automation/chatbot
- 0.7-0.89: Business owner who expressed pain points that AI can solve (too many calls, manual scheduling, etc.)
- 0.5-0.69: Business owner profile found in the right industry/location — potential AI need based on business type
- Below 0.5: EXCLUDE

RULES:
- ONLY return leads with relevance_score >= 0.5
- Extract the person's REAL NAME (not company name)
- For multi-platform results, try to link back to their LinkedIn if mentioned
- In evidence_sources list which search streams found this person
- Write why_needs_ai with a SPECIFIC AI solution suggestion for their business

INPUT RESULTS:
{RESULTS_JSON}

OUTPUT FORMAT — Return ONLY a valid JSON array, no markdown fences:
[
  {
    "name": "Person Name",
    "linkedin_url": "their LinkedIn URL or the result URL",
    "title": "Owner of dental clinic",
    "company": "Bright Smile Dental",
    "snippet": "original text",
    "relevance_score": 0.85,
    "source_type": "profile",
    "why_needs_ai": "This dental clinic owner could benefit from an AI chatbot to handle appointment bookings via WhatsApp and website, reducing missed calls by 60%",
    "evidence_sources": ["owner", "pain_point"]
  }
]

If none qualify, return: []`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

export async function analyzeLeads(
  gemini: GeminiClient,
  results: RawSearchResult[],
  targetCount: number
): Promise<QualifiedLead[]> {
  const allLeads: QualifiedLead[] = [];
  const batches = chunkArray(results, BATCH_SIZE);

  log.info(
    `Analyzing ${results.length} results in ${batches.length} batches of up to ${BATCH_SIZE}`
  );

  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    log.info(
      `Processing batch ${i + 1}/${batches.length} (${batch.length} results)...`
    );

    const resultsJson = JSON.stringify(
      batch.map((r) => ({
        title: r.title,
        link: r.link,
        snippet: r.snippet,
        source_type: r.sourceType,
        stream: r.stream,
        platform: r.platform,
      }))
    );

    const prompt = ANALYSIS_PROMPT.replace("{RESULTS_JSON}", resultsJson);

    try {
      const responseText = await gemini.generate(prompt);
      const cleaned = responseText
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();

      const leads = JSON.parse(cleaned) as QualifiedLead[];

      if (Array.isArray(leads)) {
        // Ensure evidence_sources exists
        for (const lead of leads) {
          if (!lead.evidence_sources) {
            lead.evidence_sources = [];
          }
        }
        allLeads.push(...leads);
        log.info(
          `  → Batch ${i + 1}: found ${leads.length} qualified leads (total: ${allLeads.length})`
        );
      }
    } catch (err) {
      log.warn(`  → Batch ${i + 1} failed, skipping: ${err}`);
    }

    if (allLeads.length >= targetCount * 1.2) {
      log.info(
        `Reached ${allLeads.length} leads (target: ${targetCount}), stopping analysis early`
      );
      break;
    }

    if (i < batches.length - 1) {
      await sleep(500);
    }
  }

  // Sort: prioritize leads found in multiple streams, then by score
  return allLeads
    .sort((a, b) => {
      const aMulti = (a.evidence_sources?.length || 0) > 1 ? 1 : 0;
      const bMulti = (b.evidence_sources?.length || 0) > 1 ? 1 : 0;
      if (aMulti !== bMulti) return bMulti - aMulti;
      return b.relevance_score - a.relevance_score;
    })
    .slice(0, targetCount);
}
