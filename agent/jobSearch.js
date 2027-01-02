const jobListingsById = new Map();
const countryCodes = new Map([
  ["australia", "AU"], ["canada", "CA"], ["india", "IN"], ["ireland", "IE"],
  ["malaysia", "MY"], ["new zealand", "NZ"], ["singapore", "SG"],
  ["united kingdom", "GB"], ["uk", "GB"], ["united states", "US"], ["us", "US"],
]);

const mockJobs = [
  {
    job_id: "mock-software-eng-my-001",
    employer_name: "Example Technology Sdn. Bhd.",
    job_title: "Software Engineer",
    job_location: "Kuala Lumpur, Malaysia",
    job_apply_link: "https://example.test/jobs/software-engineer-001",
    job_publisher: "TalentFlow Mock Data",
    job_posted_at_datetime_utc: new Date().toISOString(),
  },
  {
    job_id: "mock-backend-eng-my-002",
    employer_name: "Example Cloud Systems",
    job_title: "Backend Software Engineer",
    job_location: "Petaling Jaya, Malaysia",
    job_apply_link: "https://example.test/jobs/backend-engineer-002",
    job_publisher: "TalentFlow Mock Data",
    job_posted_at_datetime_utc: null,
  },
];

function parsePostedDate(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return null;
  const relative = value.trim().toLowerCase().match(/^(\d+)\s+(day|hour|minute)s?\s+ago$/);
  if (relative) {
    const amount = Number(relative[1]);
    const multiplier = relative[2] === "day" ? 86400000 : relative[2] === "hour" ? 3600000 : 60000;
    return new Date(Date.now() - amount * multiplier).toISOString();
  }
  if (/^today$/i.test(value.trim())) return new Date().toISOString();
  if (/^yesterday$/i.test(value.trim())) return new Date(Date.now() - 86400000).toISOString();
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
}

function normalizeLocation(job) {
  if (typeof job.job_location === "string" && job.job_location.trim()) return job.job_location.trim();
  const parts = [job.job_city, job.job_state, job.job_country].filter((part) => typeof part === "string" && part.trim());
  return parts.join(", ") || (job.job_is_remote ? "Remote" : "Location not specified");
}

function normalizeJob(job) {
  if (!job || typeof job !== "object" || !job.job_id) {
    throw new Error("JSearch returned a job listing without a job ID.");
  }
  const normalized = {
    job_id: String(job.job_id),
    company_name: typeof job.employer_name === "string" ? job.employer_name : "Unknown company",
    job_title: typeof job.job_title === "string" ? job.job_title : "Untitled job",
    location: normalizeLocation(job),
    job_url: job.job_apply_link || job.job_google_link || null,
    source_name: job.job_publisher || "JSearch",
    posted_date: parsePostedDate(job.job_posted_at_datetime_utc || job.job_posted_at),
  };
  jobListingsById.set(normalized.job_id, normalized);
  return normalized;
}

async function fetchJSearchJobs(keywords, location) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) throw new Error("RAPIDAPI_KEY is required when MOCK_JSEARCH is not enabled.");
  const url = new URL("https://jsearch.p.rapidapi.com/search-v2");
  url.searchParams.set("query", `${keywords} jobs in ${location}`);
  url.searchParams.set("num_pages", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("date_posted", "all");
  const normalizedLocation = location.trim().toLowerCase();
  const matchingCountry = [...countryCodes.entries()]
    .find(([name]) => normalizedLocation === name || normalizedLocation.endsWith(`, ${name}`));
  const countryCode = matchingCountry?.[1] || (/^[a-z]{2}$/i.test(location.trim()) ? location.trim().toUpperCase() : null);
  if (countryCode) url.searchParams.set("country", countryCode.toLowerCase());

  const response = await fetch(url, {
    headers: {
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const errorText = await response.text();
    let providerMessage = "";
    try {
      const errorPayload = JSON.parse(errorText);
      providerMessage = errorPayload.message || errorPayload.error?.message || "";
    } catch {
      providerMessage = errorText;
    }
    const safeMessage = String(providerMessage).replaceAll(apiKey, "[redacted]").trim().slice(0, 240);
    throw new Error(`JSearch request failed with HTTP ${response.status}${safeMessage ? `: ${safeMessage}` : "."}`);
  }
  const payload = await response.json();
  if (payload.status === "ERROR" || payload.error) {
    throw new Error("JSearch reported that the job search could not be completed.");
  }
  const jobs = Array.isArray(payload.data) ? payload.data : payload.data?.jobs;
  if (!Array.isArray(jobs)) throw new Error("JSearch returned an unexpected response format.");
  return jobs;
}

async function searchJobOpenings({ keywords, location, limit = 5 }) {
  // Default to fixtures so an unset environment variable never spends API credits.
  const useMock = process.env.MOCK_JSEARCH !== "false";
  const sourceJobs = useMock
    ? mockJobs.filter((job) => `${job.job_title} ${job.job_location}`.toLowerCase().includes(keywords.toLowerCase()) ||
      job.job_location.toLowerCase().includes(location.toLowerCase()))
    : await fetchJSearchJobs(keywords, location);
  return sourceJobs.slice(0, limit).map(normalizeJob);
}

function verifyNewJobPosting(jobId) {
  const job = jobListingsById.get(String(jobId));
  if (!job) throw new Error("Unknown job_id. Search for this listing before verifying it.");
  if (!job.posted_date) {
    return { job_id: job.job_id, posted_date: null, days_since_posted: null, verification_status: "unknown" };
  }
  const ageMs = Date.now() - Date.parse(job.posted_date);
  const daysSincePosted = Math.max(0, Math.floor(ageMs / 86400000));
  return {
    job_id: job.job_id,
    posted_date: job.posted_date,
    days_since_posted: daysSincePosted,
    verification_status: ageMs <= 5 * 86400000 ? "new" : "not_new",
  };
}

module.exports = { searchJobOpenings, verifyNewJobPosting };
