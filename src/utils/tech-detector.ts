import { createRequire } from "node:module";
import { TechDetectionResult } from "../types/index.js";
import { log } from "./logger.js";

const require = createRequire(import.meta.url);

// Load wapalyzer-core via CJS to avoid ESM import assertion issues
const { Wappalyzer, technologies, categories } = require("wapalyzer-core");

// Chat widget category IDs in Wappalyzer
const LIVE_CHAT_CATEGORY_IDS = [52]; // "Live chat"
const BOOKING_CATEGORY_IDS = [72]; // "Appointment scheduling"
const CRM_CATEGORY_IDS = [53]; // "CRM"
const ANALYTICS_CATEGORY_IDS = [10]; // "Analytics"
const CMS_CATEGORY_IDS = [1]; // "CMS"

// Additional names to match beyond Wappalyzer categories
const CHAT_WIDGET_NAMES = [
  "tidio", "intercom", "drift", "zendesk", "crisp", "tawk.to",
  "livechat", "hubspot", "freshdesk", "freshchat", "olark",
  "chatra", "smartsupp", "jivochat", "jivosite", "live chat",
  "chatwoot", "kommunicate", "chatbot", "manychat", "userlike",
  "gorgias", "front", "helpscout", "help scout",
];

const BOOKING_SYSTEM_NAMES = [
  "calendly", "acuity", "booksy", "fresha", "mindbody",
  "setmore", "zoho bookings", "square appointments", "simplybook",
  "appointy", "bookafy", "timely", "genbook", "vagaro",
  "schedulicity", "booker", "meevo",
];

let initialized = false;

function ensureInitialized(): void {
  if (initialized) return;
  try {
    Wappalyzer.setTechnologies(technologies);
    Wappalyzer.setCategories(categories);
    initialized = true;
  } catch (err) {
    log.warn(`Wappalyzer init failed: ${err}`);
  }
}

function matchesCategory(tech: { categories: Array<{ id: number }> }, categoryIds: number[]): boolean {
  return tech.categories?.some((cat: { id: number }) => categoryIds.includes(cat.id)) || false;
}

function matchesName(techName: string, nameList: string[]): boolean {
  const lower = techName.toLowerCase();
  return nameList.some((n) => lower.includes(n));
}

export function detectTechnologies(html: string, url?: string, headers?: Record<string, string[]>): TechDetectionResult {
  const result: TechDetectionResult = {
    technologies: [],
    has_chat_widget: false,
    chat_widget_names: [],
    has_booking_system: false,
    booking_system_names: [],
    has_crm: false,
    crm_names: [],
    has_analytics: false,
    cms_name: null,
  };

  try {
    ensureInitialized();

    const items: Record<string, unknown> = {};
    if (html) items.html = html;
    if (url) items.url = url;
    if (headers) items.headers = headers;

    // Extract script src from HTML for better detection
    if (html) {
      const scriptSrcs: string[] = [];
      const scriptRegex = /<script[^>]+src=["']([^"']+)["']/gi;
      let match;
      while ((match = scriptRegex.exec(html)) !== null) {
        scriptSrcs.push(match[1]);
      }
      if (scriptSrcs.length > 0) {
        items.scriptSrc = scriptSrcs;
      }

      // Extract meta tags
      const metaTags: Record<string, string[]> = {};
      const metaRegex = /<meta[^>]+name=["']([^"']+)["'][^>]+content=["']([^"']+)["']/gi;
      while ((match = metaRegex.exec(html)) !== null) {
        const name = match[1].toLowerCase();
        if (!metaTags[name]) metaTags[name] = [];
        metaTags[name].push(match[2]);
      }
      if (Object.keys(metaTags).length > 0) {
        items.meta = metaTags;
      }
    }

    const detections = Wappalyzer.analyze(items);
    const resolved = Wappalyzer.resolve(detections);

    for (const tech of resolved) {
      result.technologies.push({
        name: tech.name,
        categories: tech.categories?.map((c: { name: string }) => c.name) || [],
        confidence: tech.confidence,
      });

      // Check for chat widgets
      if (matchesCategory(tech, LIVE_CHAT_CATEGORY_IDS) || matchesName(tech.name, CHAT_WIDGET_NAMES)) {
        result.has_chat_widget = true;
        result.chat_widget_names.push(tech.name);
      }

      // Check for booking systems
      if (matchesCategory(tech, BOOKING_CATEGORY_IDS) || matchesName(tech.name, BOOKING_SYSTEM_NAMES)) {
        result.has_booking_system = true;
        result.booking_system_names.push(tech.name);
      }

      // Check for CRM
      if (matchesCategory(tech, CRM_CATEGORY_IDS)) {
        result.has_crm = true;
        result.crm_names.push(tech.name);
      }

      // Check for analytics
      if (matchesCategory(tech, ANALYTICS_CATEGORY_IDS)) {
        result.has_analytics = true;
      }

      // Check for CMS
      if (matchesCategory(tech, CMS_CATEGORY_IDS) && !result.cms_name) {
        result.cms_name = tech.name;
      }
    }

    // Deduplicate
    result.chat_widget_names = [...new Set(result.chat_widget_names)];
    result.booking_system_names = [...new Set(result.booking_system_names)];
    result.crm_names = [...new Set(result.crm_names)];

    log.debug(
      `[tech-detect] Found ${result.technologies.length} technologies, chat=${result.has_chat_widget}, booking=${result.has_booking_system}`
    );
  } catch (err) {
    log.warn(`Tech detection failed: ${err}`);
  }

  return result;
}
