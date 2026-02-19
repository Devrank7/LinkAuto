import { SerperOrganicResult } from "../types/index.js";

const CHAT_WIDGET_SIGNATURES: Record<string, string[]> = {
  tidio: ["tidio", "tidiochatcode", "code.tidio.co"],
  intercom: ["intercom", "intercomsettings", "widget.intercom.io"],
  drift: ["drift.com", "driftt", "js.driftt.com"],
  zendesk: ["zendesk", "zdassets.com", "zopim", "ze-snippet"],
  crisp: ["crisp.chat", "crisp_website_id", "client.crisp.chat"],
  tawk: ["tawk.to", "embed.tawk.to", "tawk_api"],
  livechat: ["livechatinc.com", "livechatwidget", "__lc_inited"],
  hubspot: ["js.hs-scripts.com", "hubspotconversations", "hs-script-loader"],
  freshdesk: ["freshdesk", "freshchat", "wchat.freshchat.com"],
  olark: ["olark", "static.olark.com"],
  chatra: ["chatra", "call.chatra.io"],
  smartsupp: ["smartsupp", "smartsuppchat"],
  jivochat: ["jivosite", "jivo", "code.jivosite.com"],
  whatsapp_widget: ["wa.me", "api.whatsapp.com", "whatsapp-widget"],
};

const BOOKING_SIGNATURES: Record<string, string[]> = {
  calendly: ["calendly.com", "calendly-inline-widget"],
  acuity: ["acuityscheduling.com"],
  booksy: ["booksy.com"],
  fresha: ["fresha.com", "shedul.com"],
  mindbody: ["mindbodyonline.com", "healcode.com"],
  setmore: ["setmore.com", "my.setmore.com"],
  zoho_bookings: ["zoho.com/bookings"],
  square_appointments: ["squareup.com/appointments"],
};

const SOCIAL_MEDIA_DOMAINS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "tiktok.com",
  "pinterest.com",
  "yelp.com",
  "tripadvisor.com",
  "google.com/maps",
];

export function detectChatWidgets(html: string): string[] {
  const lower = html.toLowerCase();
  const found: string[] = [];

  for (const [provider, signatures] of Object.entries(CHAT_WIDGET_SIGNATURES)) {
    for (const sig of signatures) {
      if (lower.includes(sig)) {
        found.push(provider);
        break;
      }
    }
  }

  return [...new Set(found)];
}

export function detectBookingSystems(html: string): string[] {
  const lower = html.toLowerCase();
  const found: string[] = [];

  for (const [provider, signatures] of Object.entries(BOOKING_SIGNATURES)) {
    for (const sig of signatures) {
      if (lower.includes(sig)) {
        found.push(provider);
        break;
      }
    }
  }

  // Generic booking detection
  if (found.length === 0) {
    const bookingPatterns = [
      "book-appointment",
      "book-now",
      "book-online",
      "online-booking",
      "schedule-appointment",
      "appointment-booking",
      'action="booking"',
      'class="booking',
      "id=\"booking",
    ];
    for (const p of bookingPatterns) {
      if (lower.includes(p)) {
        found.push("generic_booking");
        break;
      }
    }
  }

  return [...new Set(found)];
}

export function detectContactMethods(html: string): string[] {
  const lower = html.toLowerCase();
  const methods: string[] = [];

  // Phone
  if (/tel:\+?[\d\s-]+/.test(lower) || /href="tel:/.test(lower)) {
    methods.push("phone");
  }

  // Email
  if (/mailto:/.test(lower)) {
    methods.push("email");
  }

  // WhatsApp
  if (lower.includes("wa.me") || lower.includes("api.whatsapp.com") || lower.includes("whatsapp")) {
    methods.push("whatsapp");
  }

  // Contact form
  if (/<form[^>]*(?:contact|inquiry|message|feedback)/i.test(html)) {
    methods.push("contact_form");
  } else if (/<form/i.test(html) && /(?:name|email|message|phone|subject)/i.test(html)) {
    methods.push("contact_form");
  }

  return [...new Set(methods)];
}

export function extractBestWebsiteUrl(results: SerperOrganicResult[]): string | null {
  for (const r of results) {
    try {
      const url = new URL(r.link);
      const host = url.hostname.toLowerCase();
      const isSocial = SOCIAL_MEDIA_DOMAINS.some(
        (domain) => host.includes(domain) || r.link.toLowerCase().includes(domain)
      );
      if (!isSocial) {
        return r.link;
      }
    } catch {
      continue;
    }
  }
  return null;
}
