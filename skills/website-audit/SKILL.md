---
name: website-audit
description: Audit a company website for chat widgets, online booking systems, and contact methods. Detects providers like Tidio, Intercom, Drift, Zendesk, Calendly, Fresha, and more. Use when you need to check if a business has a chat widget or booking system on their website.
metadata:
  author: winbix-ai
  version: "1.0"
---

# Website Audit

Checks a company website for:
- Chat widgets (Tidio, Intercom, Drift, Zendesk, Crisp, Tawk, LiveChat, HubSpot, Freshdesk, etc.)
- Online booking systems (Calendly, Acuity, Booksy, Fresha, Mindbody, Setmore, etc.)
- Contact methods (phone, email, WhatsApp, contact form)

## When to use

- Check if a business has a chat widget on their website
- Determine if a business needs WinBix AI (no chat + no booking = hot lead)
- Audit competitor websites for chat/booking tools

## How to run

```bash
npx tsx skills/website-audit/scripts/audit.ts "Company Name" "Location"
```

## Examples

```bash
npx tsx skills/website-audit/scripts/audit.ts "Pearl Dental Clinic" "Dubai"
npx tsx skills/website-audit/scripts/audit.ts "Dr Joy Dental Clinics" "Dubai"
```

## Output

JSON with:
- `website_url` — found website URL
- `chat_widget_detected` — boolean
- `chat_providers` — list of detected chat providers
- `booking_system_detected` — boolean
- `booking_providers` — list of detected booking providers
- `contact_methods` — list of contact methods found
