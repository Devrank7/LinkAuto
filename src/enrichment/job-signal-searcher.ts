import { SerperClient } from "../services/serper.js";
import { QualifiedLead, JobPostingSignal } from "../types/index.js";
import { BudgetTracker } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

const RECEPTION_KEYWORDS = [
  "receptionist",
  "front desk",
  "patient coordinator",
  "appointment coordinator",
  "dental assistant",
  "office manager",
  "clinic coordinator",
];

const ADMIN_KEYWORDS = [
  "administrator",
  "admin assistant",
  "office administrator",
  "medical secretary",
  "clinic administrator",
];

export async function searchJobPostings(
  serper: SerperClient,
  lead: QualifiedLead,
  budget: BudgetTracker,
  gl?: string
): Promise<JobPostingSignal> {
  const result: JobPostingSignal = {
    job_found: false,
    job_postings: [],
    hiring_receptionist: false,
    hiring_admin: false,
    hiring_front_desk: false,
  };

  if (!budget.canQuery()) return result;

  const companyName = lead.company && lead.company !== "Not found" ? lead.company : "";
  if (!companyName) return result;

  // Search for job postings
  const query = `"${companyName}" hiring receptionist OR administrator OR "front desk"`;
  log.debug(`  [job-search] Searching jobs: ${query}`);

  try {
    const searchResults = await serper.searchSingle(query, 5, gl);
    budget.record();

    for (const r of searchResults) {
      const text = `${r.title} ${r.snippet}`.toLowerCase();

      const isJobRelated =
        text.includes("hiring") ||
        text.includes("job") ||
        text.includes("vacancy") ||
        text.includes("position") ||
        text.includes("career") ||
        text.includes("apply") ||
        r.link.includes("/jobs/") ||
        r.link.includes("bayt.com") ||
        r.link.includes("indeed.com");

      if (!isJobRelated) continue;

      const source = r.link.includes("linkedin.com")
        ? "linkedin_jobs"
        : r.link.includes("bayt.com")
          ? "bayt"
          : r.link.includes("indeed.com")
            ? "indeed"
            : "other";

      result.job_postings.push({
        title: r.title,
        source,
        link: r.link,
        snippet: r.snippet,
      });

      // Check what they're hiring for
      for (const kw of RECEPTION_KEYWORDS) {
        if (text.includes(kw)) {
          result.hiring_receptionist = true;
          break;
        }
      }
      for (const kw of ADMIN_KEYWORDS) {
        if (text.includes(kw)) {
          result.hiring_admin = true;
          break;
        }
      }
      if (text.includes("front desk")) {
        result.hiring_front_desk = true;
      }
    }

    result.job_found = result.job_postings.length > 0;
    log.debug(
      `  [job-search] ${companyName}: found=${result.job_found}, receptionist=${result.hiring_receptionist}, admin=${result.hiring_admin}`
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.debug(`  [job-search] Failed for ${companyName}: ${msg}`);
  }

  return result;
}
