import Database from "better-sqlite3";
import * as path from "node:path";
import * as fs from "node:fs";
import { log } from "./logger.js";

const DB_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "leads_cache.db");

let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (db) return db;

  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");

  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      location TEXT DEFAULT '',
      website_url TEXT,
      phone TEXT,
      rating REAL,
      rating_count INTEGER,
      category TEXT,
      has_chat_widget INTEGER,
      has_booking_system INTEGER,
      last_checked TEXT NOT NULL,
      enrichment_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_businesses_name ON businesses(company_name);
    CREATE INDEX IF NOT EXISTS idx_businesses_location ON businesses(location);
    CREATE INDEX IF NOT EXISTS idx_businesses_widget ON businesses(has_chat_widget);

    CREATE TABLE IF NOT EXISTS seen_leads (
      linkedin_url TEXT PRIMARY KEY,
      company TEXT,
      name TEXT,
      first_seen TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen TEXT NOT NULL DEFAULT (datetime('now')),
      run_count INTEGER DEFAULT 1,
      best_score REAL DEFAULT 0,
      is_hot_lead INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS run_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_date TEXT NOT NULL DEFAULT (datetime('now')),
      prompt TEXT,
      region TEXT,
      total_leads INTEGER,
      hot_leads INTEGER,
      serper_queries_used INTEGER,
      output_file TEXT
    );
  `);

  log.debug(`Cache DB initialized: ${DB_PATH}`);
  return db;
}

// ═══════════════════════════════════════════
// Business Cache
// ═══════════════════════════════════════════

export function getCachedBusiness(companyName: string, location: string): Record<string, unknown> | null {
  const d = getDb();
  const id = makeBusinessId(companyName, location);
  const row = d.prepare("SELECT * FROM businesses WHERE id = ?").get(id) as Record<string, unknown> | undefined;

  if (!row) return null;

  // Check freshness (7 days)
  const lastChecked = new Date(row.last_checked as string);
  const daysSince = (Date.now() - lastChecked.getTime()) / (1000 * 60 * 60 * 24);
  if (daysSince > 7) {
    log.debug(`  [cache] Stale entry for ${companyName} (${daysSince.toFixed(0)}d old)`);
    return null;
  }

  log.debug(`  [cache] HIT for ${companyName}`);
  return row;
}

export function cacheBusiness(data: {
  company_name: string;
  location: string;
  website_url?: string | null;
  phone?: string | null;
  rating?: number | null;
  rating_count?: number | null;
  category?: string | null;
  has_chat_widget?: boolean | null;
  has_booking_system?: boolean | null;
  enrichment_json?: string | null;
}): void {
  const d = getDb();
  const id = makeBusinessId(data.company_name, data.location);

  d.prepare(`
    INSERT OR REPLACE INTO businesses
    (id, company_name, location, website_url, phone, rating, rating_count, category, has_chat_widget, has_booking_system, last_checked, enrichment_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
  `).run(
    id,
    data.company_name,
    data.location,
    data.website_url || null,
    data.phone || null,
    data.rating || null,
    data.rating_count || null,
    data.category || null,
    data.has_chat_widget != null ? (data.has_chat_widget ? 1 : 0) : null,
    data.has_booking_system != null ? (data.has_booking_system ? 1 : 0) : null,
    data.enrichment_json || null,
  );
}

// ═══════════════════════════════════════════
// Lead Dedup / Tracking
// ═══════════════════════════════════════════

export function isLeadSeen(linkedinUrl: string): boolean {
  const d = getDb();
  const row = d.prepare("SELECT linkedin_url FROM seen_leads WHERE linkedin_url = ?").get(linkedinUrl);
  return !!row;
}

export function trackLead(data: {
  linkedin_url: string;
  company: string;
  name: string;
  score: number;
  is_hot: boolean;
}): void {
  const d = getDb();
  d.prepare(`
    INSERT INTO seen_leads (linkedin_url, company, name, best_score, is_hot_lead)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(linkedin_url) DO UPDATE SET
      last_seen = datetime('now'),
      run_count = run_count + 1,
      best_score = MAX(best_score, ?),
      is_hot_lead = MAX(is_hot_lead, ?)
  `).run(
    data.linkedin_url,
    data.company,
    data.name,
    data.score,
    data.is_hot ? 1 : 0,
    data.score,
    data.is_hot ? 1 : 0,
  );
}

// ═══════════════════════════════════════════
// Run History
// ═══════════════════════════════════════════

export function recordRun(data: {
  prompt: string;
  region: string;
  total_leads: number;
  hot_leads: number;
  serper_queries: number;
  output_file: string;
}): void {
  const d = getDb();
  d.prepare(`
    INSERT INTO run_history (prompt, region, total_leads, hot_leads, serper_queries_used, output_file)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    data.prompt,
    data.region,
    data.total_leads,
    data.hot_leads,
    data.serper_queries,
    data.output_file,
  );
}

export function getCacheStats(): { businesses: number; leads: number; runs: number } {
  const d = getDb();
  const biz = d.prepare("SELECT COUNT(*) as c FROM businesses").get() as { c: number };
  const leads = d.prepare("SELECT COUNT(*) as c FROM seen_leads").get() as { c: number };
  const runs = d.prepare("SELECT COUNT(*) as c FROM run_history").get() as { c: number };
  return { businesses: biz.c, leads: leads.c, runs: runs.c };
}

function makeBusinessId(name: string, location: string): string {
  return `${name.toLowerCase().trim()}::${location.toLowerCase().trim()}`;
}

export function closeCache(): void {
  if (db) {
    db.close();
    db = null;
  }
}
