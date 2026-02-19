import { SerperClient } from "../services/serper.js";
import { QualifiedLead, WebsiteAuditResult } from "../types/index.js";
import {
  detectChatWidgets,
  detectBookingSystems,
  detectContactMethods,
  extractBestWebsiteUrl,
} from "../utils/html-analyzer.js";
import { BudgetTracker } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

export async function auditWebsite(
  serper: SerperClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  timeoutMs: number,
  gl?: string
): Promise<WebsiteAuditResult> {
  const result: WebsiteAuditResult = {
    website_url: null,
    website_found: false,
    fetch_success: false,
    chat_widget_detected: false,
    chat_providers: [],
    booking_system_detected: false,
    booking_providers: [],
    contact_methods: [],
    raw_signals: [],
  };

  if (!budget.canQuery()) {
    result.raw_signals.push("Skipped: Serper budget exhausted");
    return result;
  }

  // Step 1: Find the company website
  const companyName = lead.company && lead.company !== "Not found" ? lead.company : "";
  if (!companyName) {
    result.raw_signals.push("Skipped: No company name available");
    return result;
  }

  const query = `"${companyName}" official website`;
  log.debug(`  [website-audit] Searching for website: ${query}`);

  try {
    const searchResults = await serper.searchSingle(query, 5, gl);
    budget.record();

    const websiteUrl = extractBestWebsiteUrl(searchResults);
    if (!websiteUrl) {
      result.raw_signals.push("No non-social website found in search results");
      return result;
    }

    result.website_url = websiteUrl;
    result.website_found = true;
    log.debug(`  [website-audit] Found website: ${websiteUrl}`);

    // Step 2: Fetch the website HTML
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(websiteUrl, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "follow",
      });

      clearTimeout(timeout);

      if (!response.ok) {
        result.raw_signals.push(`Website returned HTTP ${response.status}`);
        return result;
      }

      const html = await response.text();
      result.fetch_success = true;

      // Step 3: Analyze HTML
      const chatProviders = detectChatWidgets(html);
      const bookingProviders = detectBookingSystems(html);
      const contactMethods = detectContactMethods(html);

      result.chat_providers = chatProviders;
      result.chat_widget_detected = chatProviders.length > 0;
      result.booking_providers = bookingProviders;
      result.booking_system_detected = bookingProviders.length > 0;
      result.contact_methods = contactMethods;

      if (chatProviders.length > 0) {
        result.raw_signals.push(`Chat widget found: ${chatProviders.join(", ")}`);
      } else {
        result.raw_signals.push("No chat widget detected");
      }

      if (bookingProviders.length > 0) {
        result.raw_signals.push(`Booking system found: ${bookingProviders.join(", ")}`);
      } else {
        result.raw_signals.push("No online booking system detected");
      }

      if (contactMethods.length > 0) {
        result.raw_signals.push(`Contact methods: ${contactMethods.join(", ")}`);
      }

      log.debug(
        `  [website-audit] ${lead.company}: chat=${result.chat_widget_detected}, booking=${result.booking_system_detected}`
      );
    } catch (fetchErr: unknown) {
      clearTimeout(timeout);
      const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
      result.raw_signals.push(`Website fetch failed: ${msg}`);
      log.debug(`  [website-audit] Fetch failed for ${websiteUrl}: ${msg}`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    result.raw_signals.push(`Search failed: ${msg}`);
  }

  return result;
}
