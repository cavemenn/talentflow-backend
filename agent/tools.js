const { z } = require("zod");
const handlers = require("./handlers");

const positiveId = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

const argumentSchemas = {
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

  save_recommendation: z.object({
    candidate_id: positiveId,
    job_id: positiveId,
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
  read_candidate_profile: "Read a candidate's skills, qualifications, experience, and CV text.",
  get_job_requirements: "Read a job's title, description, required skills, and minimum experience.",
  search_candidates: "Search candidates by a job title, required skills, and/or minimum years of experience. At least one argument is required. A job title uses that job's stored requirements.",
  get_past_recommendations: "Find prior recommendations for a candidate, a job, or both.",
  propose_status_change: "Create a pending recruiter-approval request for an application status change. This does not change the application.",
  propose_outreach_approval: "Create a pending recruiter-approval request for a drafted outreach message. This does not approve or send it.",
  start_evaluation: "Evaluate a candidate against a job after both records have been read in this conversation.",
  save_recommendation: "Save the validated evaluation already stored in this conversation for a candidate and job. Existing pairs are returned without creating a duplicate.",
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
    if (name === "save_recommendation") {
      return await handlers.save_recommendation(
        parsedArgs.candidate_id,
        parsedArgs.job_id,
        context.evaluation,
      );
    }
    if (name === "propose_status_change") {
      return await handlers.propose_status_change(parsedArgs.application_id, parsedArgs.status);
    }
    if (name === "propose_outreach_approval") {
      return await handlers.propose_outreach_approval(parsedArgs.recommendation_id);
    }
    if (name === "search_candidates") {
      return await handlers.search_candidates(
        parsedArgs.job_title,
        parsedArgs.required_skills,
        parsedArgs.min_years,
      );
    }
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
