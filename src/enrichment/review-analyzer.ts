import { SerperClient } from "../services/serper.js";
import { GeminiClient } from "../services/gemini.js";
import { QualifiedLead, ReviewAnalysisResult } from "../types/index.js";
import { BudgetTracker } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

const REVIEW_ANALYSIS_PROMPT = `Analyze these review snippets for the business "{COMPANY}".
Look specifically for:
1. NEGATIVE signals about communication (hard to reach, no answer, slow response, left voicemail, never called back)
2. NEGATIVE signals about booking (can't book online, must call, confusing process, long wait for appointment)
3. POSITIVE signals (easy to book, responsive, quick reply, great communication)

Review snippets:
{SNIPPETS}

Return ONLY valid JSON, no markdown fences:
{
  "negative_communication_signals": ["exact quote or paraphrase from reviews"],
  "positive_signals": ["exact quote or paraphrase"],
  "has_booking_complaints": true/false,
  "has_communication_complaints": true/false,
  "sentiment_summary": "one sentence summary of communication/booking experience"
}

If no relevant signals found, return empty arrays and false for both booleans.`;

export async function analyzeReviews(
  serper: SerperClient,
  gemini: GeminiClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  gl?: string
): Promise<ReviewAnalysisResult> {
  const result: ReviewAnalysisResult = {
    reviews_found: false,
    total_snippets_analyzed: 0,
    negative_communication_signals: [],
    positive_signals: [],
    has_booking_complaints: false,
    has_communication_complaints: false,
    sentiment_summary: "",
  };

  if (!budget.canQuery()) return result;

  const companyName = lead.company && lead.company !== "Not found" ? lead.company : "";
  if (!companyName) return result;

  // Search for reviews
  const query = `"${companyName}" reviews`;
  log.debug(`  [review-analyzer] Searching reviews: ${query}`);

  try {
    const searchResults = await serper.searchSingle(query, 5, gl);
    budget.record();

    const snippets = searchResults
      .map((r) => r.snippet)
      .filter((s) => s && s.length > 20);

    if (snippets.length === 0) {
      log.debug(`  [review-analyzer] No review snippets found for ${companyName}`);
      return result;
    }

    result.reviews_found = true;
    result.total_snippets_analyzed = snippets.length;

    // Analyze with Gemini
    const prompt = REVIEW_ANALYSIS_PROMPT
      .replace("{COMPANY}", companyName)
      .replace("{SNIPPETS}", JSON.stringify(snippets));

    const responseText = await gemini.generate(prompt);
    const cleaned = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    result.negative_communication_signals = parsed.negative_communication_signals || [];
    result.positive_signals = parsed.positive_signals || [];
    result.has_booking_complaints = !!parsed.has_booking_complaints;
    result.has_communication_complaints = !!parsed.has_communication_complaints;
    result.sentiment_summary = parsed.sentiment_summary || "";

    log.debug(
      `  [review-analyzer] ${companyName}: booking_complaints=${result.has_booking_complaints}, comm_complaints=${result.has_communication_complaints}`
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.debug(`  [review-analyzer] Failed for ${companyName}: ${msg}`);
  }

  return result;
}
