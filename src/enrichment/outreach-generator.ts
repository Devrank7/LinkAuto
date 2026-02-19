import { GeminiClient } from "../services/gemini.js";
import {
  EnrichedLead,
  OutreachMessage,
  ExtendedLeadEnrichment,
} from "../types/index.js";
import { log } from "../utils/logger.js";

const OUTREACH_PROMPT = `You are a sales copywriter for WinBix AI — an AI assistant widget that:
- Books appointments into CRM automatically
- Answers FAQs 24/7
- Checks calendars and schedules
- Replaces managers in WhatsApp/Instagram/Telegram at night
- Works in multiple languages

Generate a SHORT, personalized outreach message for this lead.

LEAD INFO:
- Name: {NAME}
- Title: {TITLE}
- Company: {COMPANY}
- Pain signals found: {PAIN_SIGNALS}
- Why they need AI: {WHY_NEEDS_AI}

IMPORTANT RULES:
1. Start with their specific pain point (from signals above)
2. Keep it under 100 words
3. Be conversational, not salesy
4. Reference their specific situation
5. End with a simple question, not a hard sell
6. Write in the language that matches the lead's region: {LANGUAGE}

Return ONLY valid JSON, no markdown fences:
{
  "subject": "short subject line",
  "body": "the message body",
  "personalization_points": ["list of specific pain points used"],
  "language": "en or ru or ar"
}`;

function collectPainSignals(lead: EnrichedLead): string[] {
  const signals: string[] = [];
  const enrichment = lead.enrichment as ExtendedLeadEnrichment | null;

  if (!enrichment) return [lead.why_needs_ai];

  // Website audit signals
  const wa = enrichment.website_audit;
  if (wa?.website_found && wa.fetch_success) {
    if (!wa.chat_widget_detected) signals.push("No chat widget on website");
    if (!wa.booking_system_detected) signals.push("No online booking system");
  }

  // Review signals
  const ra = enrichment.review_analysis;
  if (ra?.has_booking_complaints) signals.push("Customers complain about booking difficulties");
  if (ra?.has_communication_complaints) signals.push("Customers report communication issues");
  if (ra?.negative_communication_signals?.length) {
    signals.push(`Review quote: "${ra.negative_communication_signals[0]}"`);
  }

  // Job posting signals
  const jp = enrichment.job_posting_signals;
  if (jp?.hiring_receptionist) signals.push("Currently hiring receptionist");
  if (jp?.hiring_admin) signals.push("Currently hiring admin staff");

  // News signals
  const ns = enrichment.news_signals;
  if (ns?.is_expanding) signals.push("Business is expanding/opening new locations");
  if (ns?.is_hiring) signals.push("Actively hiring (growth signal)");

  // Pain search signals
  if (enrichment.additional_pain_signals?.length) {
    signals.push(...enrichment.additional_pain_signals.slice(0, 2));
  }

  if (signals.length === 0) {
    signals.push(lead.why_needs_ai);
  }

  return signals;
}

function detectLanguage(lead: EnrichedLead, region: string): string {
  const regionLower = region.toLowerCase();
  if (regionLower.includes("uae") || regionLower.includes("dubai") || regionLower.includes("saudi") ||
      regionLower.includes("qatar") || regionLower.includes("bahrain") || regionLower.includes("оаэ") ||
      regionLower.includes("дубай")) {
    return "en"; // Business language in Gulf is English
  }
  if (regionLower.includes("russia") || regionLower.includes("россия") || regionLower.includes("москва")) {
    return "ru";
  }
  return "en";
}

export async function generateOutreach(
  gemini: GeminiClient,
  lead: EnrichedLead,
  region: string
): Promise<OutreachMessage | null> {
  try {
    const painSignals = collectPainSignals(lead);
    const language = detectLanguage(lead, region);

    const prompt = OUTREACH_PROMPT
      .replace("{NAME}", lead.name || "there")
      .replace("{TITLE}", lead.title || "Business Owner")
      .replace("{COMPANY}", lead.company || "your company")
      .replace("{PAIN_SIGNALS}", painSignals.join("; "))
      .replace("{WHY_NEEDS_AI}", lead.why_needs_ai || "Traditional business that could benefit from AI")
      .replace("{LANGUAGE}", language);

    const responseText = await gemini.generate(prompt);
    const cleaned = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    const message: OutreachMessage = {
      subject: parsed.subject || "",
      body: parsed.body || "",
      personalization_points: parsed.personalization_points || painSignals,
      language: parsed.language || language,
    };

    log.debug(`  [outreach] Generated message for ${lead.name}: "${message.subject}"`);
    return message;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.debug(`  [outreach] Failed for ${lead.name}: ${msg}`);
    return null;
  }
}
