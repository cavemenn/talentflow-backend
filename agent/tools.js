const { z } = require("zod");
const handlers = require("./handlers");

const positiveId = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

const argumentSchemas = {
  list_candidates: z.object({}).strict(),
  find_candidates: z.object({
    query: z.string().trim().min(1).describe("Candidate name or part of a candidate name."),
  }).strict(),
  list_jobs: z.object({}).strict(),
  find_jobs: z.object({
    query: z.string().trim().min(1).describe("Job title or part of a job title."),
  }).strict(),
  evaluate_named_pair: z.object({
    candidate_name: z.string().trim().min(1).describe("Full or partial candidate name."),
    job_title: z.string().trim().min(1).describe("Full or partial job title."),
  }).strict(),

  read_candidate_profile: z.object({
    candidate_id: positiveId.describe("Candidate database ID."),
  }).strict(),

  get_job_requirements: z.object({
    job_id: positiveId.describe("Job database ID."),
  }).strict(),

  search_candidates: z.object({
    job_title: z.string().trim().min(1).optional().describe("Exact job title to look up, ignoring letter case."),
    required_skills: z.array(z.string()).optional().describe("Skills to match, ignoring letter case."),
    min_years: z.number().int().min(0).optional().describe("Minimum candidate years of experience."),
  }).strict(),

  get_past_recommendations: z.object({
    candidate_id: positiveId.optional(),
    job_id: positiveId.optional(),
  }).strict(),

  propose_status_change: z.object({
    application_id: positiveId.describe("Application database ID."),
    status: z.enum(["rejected", "selected_for_interview"]),
  }).strict(),

  propose_outreach_approval: z.object({
    recommendation_id: positiveId.describe("Recommendation database ID."),
  }).strict(),

  start_evaluation: z.object({
    candidate_id: positiveId,
    job_id: positiveId,
  }).strict(),

  evaluate_all_matches: z.object({}).strict(),

  save_recommendation: z.object({
    candidate_id: positiveId,
    job_id: positiveId,
  }).strict(),
  search_job_openings: z.object({
    keywords: z.string().trim().min(1).describe("Job title or search keywords."),
    location: z.string().trim().min(1).describe("Country, city, or region to search."),
    limit: z.number().int().min(1).max(10).default(5).describe("Maximum listings to return, from 1 to 10. Defaults to 5."),
  }).strict(),
  verify_new_job_posting: z.object({
    job_id: z.string().trim().min(1).describe("Job ID returned by search_job_openings."),
  }).strict(),
};

const runtimeSchemas = {
  ...argumentSchemas,
  search_candidates: argumentSchemas.search_candidates.refine(
    (args) => args.job_title !== undefined || args.required_skills !== undefined || args.min_years !== undefined,
    { message: "Provide job_title, required_skills, or min_years." },
  ),
  get_past_recommendations: argumentSchemas.get_past_recommendations.refine(
    (args) => args.candidate_id !== undefined || args.job_id !== undefined,
    { message: "Provide candidate_id, job_id, or both." },
  ),
};

const descriptions = {
  list_candidates: "List all candidate profiles with names, skills, and experience. Use for requests to see all available candidates.",
  find_candidates: "Find candidate profiles by a full or partial name. Return all matches so the recruiter can disambiguate similar names.",
  list_jobs: "List all job openings with titles, requirements, skills, and minimum experience. Use for requests to see available jobs.",
  find_jobs: "Find job openings by a full or partial title. Return all matches so the recruiter can disambiguate similar titles.",
  evaluate_named_pair: "Resolve one candidate and one job from their names/titles, then evaluate the pair. If either search is ambiguous, return choices for the recruiter instead of guessing.",
  read_candidate_profile: "Read a candidate's skills, qualifications, experience, and CV text.",
  get_job_requirements: "Read a job's title, description, required skills, and minimum experience.",
  search_candidates: "Search candidates by a job title, required skills, and/or minimum years of experience. At least one argument is required. A job title uses that job's stored requirements.",
  get_past_recommendations: "Find prior recommendations for a candidate, a job, or both.",
  propose_status_change: "Create a pending recruiter-approval request for an application status change. This does not change the application.",
  propose_outreach_approval: "Create a pending recruiter-approval request for a drafted outreach message. This does not approve or send it.",
  start_evaluation: "Evaluate a candidate against a job after both records have been read in this conversation.",
  evaluate_all_matches: "Evaluate every current candidate against every current job and return fit results grouped by candidate. This only creates evaluation results; it does not save recommendations.",
  save_recommendation: "Save the validated evaluation already stored in this conversation for a candidate and job. Existing pairs are returned without creating a duplicate.",
  search_job_openings: "Search external job listings using required keywords and location. Returns up to 10 listings with IDs that can be passed to verify_new_job_posting.",
  verify_new_job_posting: "Verify a job listing returned by search_job_openings. A posting within the last five days is new; missing dates are unknown.",
};

function toGroqParameters(schema) {
  const { $schema, ...parameters } = z.toJSONSchema(schema);
  return parameters;
}

const tools = Object.entries(argumentSchemas).map(([name, schema]) => ({
  type: "function",
  function: {
    name,
    description: descriptions[name],
    parameters: toGroqParameters(schema),
  },
}));

function validateArguments(name, args) {
  const schema = runtimeSchemas[name];
  if (!schema) throw new Error(`Unknown tool: ${name}.`);
  const result = schema.safeParse(args);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(issue.message || "Tool arguments are invalid.");
  }
  return result.data;
}

async function executeTool(name, args, context = {}) {
  try {
    const parsedArgs = validateArguments(name, args);
    if (name === "start_evaluation") {
      if (typeof context.startEvaluation !== "function") {
        throw new Error("start_evaluation is only available during an active conversation.");
      }
      return await context.startEvaluation(parsedArgs.candidate_id, parsedArgs.job_id);
    }
    if (name === "evaluate_all_matches") {
      if (typeof context.evaluateAllMatches !== "function") {
        throw new Error("evaluate_all_matches is only available during an active conversation.");
      }
      return await context.evaluateAllMatches();
    }
    if (name === "evaluate_named_pair") {
      if (typeof context.evaluateNamedPair !== "function") {
        throw new Error("evaluate_named_pair is only available during an active conversation.");
      }
      return await context.evaluateNamedPair(parsedArgs.candidate_name, parsedArgs.job_title);
    }
    if (name === "save_recommendation") {
      const evaluation = typeof context.getEvaluation === "function"
        ? context.getEvaluation(parsedArgs.candidate_id, parsedArgs.job_id)
        : context.evaluation;
      return await handlers.save_recommendation(
        parsedArgs.candidate_id,
        parsedArgs.job_id,
        evaluation,
      );
    }
    if (name === "propose_status_change") {
      return await handlers.propose_status_change(parsedArgs.application_id, parsedArgs.status);
    }
    if (name === "propose_outreach_approval") {
      return await handlers.propose_outreach_approval(parsedArgs.recommendation_id);
    }
    if (name === "search_job_openings") {
      return await handlers.search_job_openings(parsedArgs.keywords, parsedArgs.location, parsedArgs.limit);
    }
    if (name === "verify_new_job_posting") {
      return await handlers.verify_new_job_posting(parsedArgs.job_id);
    }
    if (name === "search_candidates") {
      return await handlers.search_candidates(
        parsedArgs.job_title,
        parsedArgs.required_skills,
        parsedArgs.min_years,
      );
    }
    if (name === "list_candidates") return await handlers.list_candidates();
    if (name === "find_candidates") return await handlers.find_candidates(parsedArgs.query);
    if (name === "list_jobs") return await handlers.list_jobs();
    if (name === "find_jobs") return await handlers.find_jobs(parsedArgs.query);
    if (name === "get_past_recommendations") {
      return await handlers.get_past_recommendations(parsedArgs.candidate_id, parsedArgs.job_id);
    }
    if (name === "read_candidate_profile") {
      return await handlers.read_candidate_profile(parsedArgs.candidate_id);
    }
    return await handlers.get_job_requirements(parsedArgs.job_id);
  } catch (error) {
    return { error: error.message || "Tool execution failed." };
  }
}

module.exports = { tools, executeTool, argumentSchemas };
