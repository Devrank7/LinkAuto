---
name: review-analyzer
description: Analyze Google reviews for a business to find communication and booking complaints. Searches for reviews mentioning missed calls, hard to reach, booking problems, slow response. Use when checking if a business has customer complaints about communication or booking.
metadata:
  author: winbix-ai
  version: "1.0"
---

# Review Analyzer

Searches for and analyzes Google reviews of a business to find:
- Communication complaints (hard to reach, no answer, slow response)
- Booking complaints (can't book online, confusing process, had to call)
- Positive signals (easy to book, responsive, quick reply)

## When to use

- Check if a business has customer complaints about communication
- Find evidence that a business needs an AI assistant
- Validate a lead's pain points through third-party reviews

## How to run

```bash
npx tsx skills/review-analyzer/scripts/analyze.ts "Company Name" "Location"
```

## Examples

```bash
npx tsx skills/review-analyzer/scripts/analyze.ts "Pearl Dental Clinic" "Dubai"
npx tsx skills/review-analyzer/scripts/analyze.ts "IRIS DENTAL CLINIC" "Dubai"
```

## Output

JSON with:
- `reviews_found` — whether review snippets were found
- `has_booking_complaints` — boolean
- `has_communication_complaints` — boolean
- `negative_communication_signals` — extracted complaint quotes
- `sentiment_summary` — AI-generated summary
