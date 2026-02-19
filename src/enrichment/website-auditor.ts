import { SerperClient } from "../services/serper.js";
import { QualifiedLead, WebsiteAuditResult, TechDetectionResult } from "../types/index.js";
import {
  detectChatWidgets,
  detectBookingSystems,
  detectContactMethods,
  extractBestWebsiteUrl,
} from "../utils/html-analyzer.js";
import { detectTechnologies } from "../utils/tech-detector.js";
import { BudgetTracker } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

export interface WebsiteAuditFullResult {
  audit: WebsiteAuditResult;
  techDetection: TechDetectionResult | null;
}

export async function auditWebsite(
  serper: SerperClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  timeoutMs: number,
  gl?: string
): Promise<WebsiteAuditFullResult> {
  const audit: WebsiteAuditResult = {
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

  let techDetection: TechDetectionResult | null = null;

  if (!budget.canQuery()) {
    audit.raw_signals.push("Skipped: Serper budget exhausted");
    return { audit, techDetection };
  }

  // Step 1: Find the company website
  const companyName = lead.company && lead.company !== "Not found" ? lead.company : "";
  if (!companyName) {
    audit.raw_signals.push("Skipped: No company name available");
    return { audit, techDetection };
  }

  const query = `"${companyName}" official website`;
  log.debug(`  [website-audit] Searching for website: ${query}`);

  try {
    const searchResults = await serper.searchSingle(query, 5, gl);
    budget.record();

    const websiteUrl = extractBestWebsiteUrl(searchResults);
    if (!websiteUrl) {
      audit.raw_signals.push("No non-social website found in search results");
      return { audit, techDetection };
    }

    audit.website_url = websiteUrl;
    audit.website_found = true;
    log.debug(`  [website-audit] Found website: ${websiteUrl}`);

    // Step 2: Try direct fetch first, then Serper Scrape as fallback
    let html: string | null = null;

    // Attempt 1: Direct fetch
    html = await directFetch(websiteUrl, timeoutMs);

    // Attempt 2: Serper Scrape (bypasses Cloudflare)
    if (!html && budget.canQuery()) {
      log.debug(`  [website-audit] Direct fetch failed, trying Serper Scrape...`);
      const scraped = await serper.scrapeWebpage(websiteUrl);
      budget.record();
      if (scraped?.html) {
        html = scraped.html;
      } else if (scraped?.text) {
        html = scraped.text;
      }
    }

    if (!html) {
      audit.raw_signals.push("Website fetch failed (direct + scrape)");
      return { audit, techDetection };
    }

    audit.fetch_success = true;

    // Step 3: Analyze with legacy HTML analyzer (fast, pattern-based)
    const chatProviders = detectChatWidgets(html);
    const bookingProviders = detectBookingSystems(html);
    const contactMethods = detectContactMethods(html);

    // Step 4: Analyze with Wappalyzer (comprehensive, 3000+ technologies)
    try {
      techDetection = detectTechnologies(html, websiteUrl);

      // Merge Wappalyzer results with HTML analyzer results
      const allChatProviders = [...new Set([...chatProviders, ...techDetection.chat_widget_names])];
      const allBookingProviders = [...new Set([...bookingProviders, ...techDetection.booking_system_names])];

      audit.chat_providers = allChatProviders;
      audit.chat_widget_detected = allChatProviders.length > 0;
      audit.booking_providers = allBookingProviders;
      audit.booking_system_detected = allBookingProviders.length > 0;
    } catch {
      // Wappalyzer failed — use only HTML analyzer results
      audit.chat_providers = chatProviders;
      audit.chat_widget_detected = chatProviders.length > 0;
      audit.booking_providers = bookingProviders;
      audit.booking_system_detected = bookingProviders.length > 0;
    }

    audit.contact_methods = contactMethods;

    // Build signals log
    if (audit.chat_widget_detected) {
      audit.raw_signals.push(`Chat widget found: ${audit.chat_providers.join(", ")}`);
    } else {
      audit.raw_signals.push("No chat widget detected");
    }

    if (audit.booking_system_detected) {
      audit.raw_signals.push(`Booking system found: ${audit.booking_providers.join(", ")}`);
    } else {
      audit.raw_signals.push("No online booking system detected");
    }

    if (contactMethods.length > 0) {
      audit.raw_signals.push(`Contact methods: ${contactMethods.join(", ")}`);
    }

    if (techDetection?.cms_name) {
      audit.raw_signals.push(`CMS: ${techDetection.cms_name}`);
    }

    if (techDetection?.has_crm) {
      audit.raw_signals.push(`CRM: ${techDetection.crm_names.join(", ")}`);
    }

    log.debug(
      `  [website-audit] ${lead.company}: chat=${audit.chat_widget_detected}, booking=${audit.booking_system_detected}, techs=${techDetection?.technologies.length || 0}`
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    audit.raw_signals.push(`Search failed: ${msg}`);
  }

  return { audit, techDetection };
}

async function directFetch(url: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });

    clearTimeout(timeout);

    if (!response.ok) return null;
    return await response.text();
  } catch {
    clearTimeout(timeout);
    return null;
  }
}
