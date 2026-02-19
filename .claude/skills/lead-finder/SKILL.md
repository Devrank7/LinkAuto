---
name: lead-finder
description: Find traditional business owners who need AI chat widget solutions. Searches LinkedIn, Twitter, Reddit and forums for business owners, analyzes their websites for missing chat widgets and booking systems, checks Google reviews for communication complaints, and scores leads using a multi-dimensional formula. Use when asked to find leads, prospects, or potential customers for AI/chatbot products.
metadata:
  author: winbix-ai
  version: "2.0"
---

# Lead Finder

Find hot leads for WinBix AI — traditional business owners who need AI chat widgets.

## When to use this skill

Use when the user asks to:
- Find leads or prospects for AI/chatbot products
- Search for business owners who need automation
- Find people who expressed pain with booking, communication, or admin tasks
- Generate a lead list for a specific industry and region

## How to run

```bash
npx tsx src/index.ts "your search prompt"
```

## Examples

```bash
# Find dental clinic owners in Dubai
npx tsx src/index.ts "find 20 dental clinic owners in Dubai who need AI"

# Find salon owners in UAE
npx tsx src/index.ts "find 30 salon owners in UAE who need chatbot"

# Russian language prompt
npx tsx src/index.ts "найди 50 стоматологов в Дубае которым нужен ИИ ассистент"
```

## What the pipeline does

1. Generates 5 streams of search queries via Gemini AI
2. Searches across LinkedIn, Twitter, Reddit, forums via Serper.dev
3. Deduplicates results
4. AI-qualifies leads (filters out AI companies, keeps traditional business owners)
5. Enriches each lead:
   - Website audit: checks for chat widgets and booking systems
   - Google reviews: looks for communication/booking complaints
   - Job postings: checks if hiring receptionists/admins
   - Pain signals: searches for explicit mentions of needing AI
6. Scores using weighted multi-dimensional formula
7. Saves JSON to `output/` directory
8. Sends to Telegram

## Output format

JSON file in `output/output_YYYY-MM-DD_HH-MM-SS.json` with:
- `leads[]` — enriched leads sorted by `final_score`
- `hot_lead: true` — leads with no chat widget AND no booking system
- `scoring` — breakdown of each scoring factor
- `enrichment` — raw data from website audit, reviews, job postings

## Enrichment standalone

To enrich an existing output file:
```bash
npx tsx skills/lead-finder/scripts/enrich.ts output/output_2026-02-19_14-15-47.json
```

## Configuration

Set in `.env`:
- `ENRICHMENT_ENABLED=true` — enable/disable enrichment
- `ENRICHMENT_MAX_LEADS=30` — max leads to enrich
- `ENRICHMENT_CONCURRENCY=3` — parallel enrichment workers
- `ENRICHMENT_WEBSITE_AUDIT=true` — website audit feature
- `ENRICHMENT_REVIEW_ANALYSIS=true` — review analysis feature
- `ENRICHMENT_JOB_SEARCH=true` — job posting search
- `ENRICHMENT_PAIN_SEARCH=true` — name-based pain search
