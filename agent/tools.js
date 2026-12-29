const handlers = require("./handlers");

const tools = [
  {
    type: "function",
    function: {
      name: "read_candidate_profile",
      description: "Read a candidate's skills, qualifications, experience, and CV text.",
      parameters: {
        type: "object",
        properties: { candidate_id: { type: "integer", minimum: 1, description: "Candidate database ID." } },
        required: ["candidate_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_job_requirements",
      description: "Read a job's title, description, required skills, and minimum experience.",
      parameters: {
        type: "object",
        properties: { job_id: { type: "integer", minimum: 1, description: "Job database ID." } },
        required: ["job_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_candidates",
      description: "Search candidates by a job title, required skills, and/or minimum years of experience. At least one argument is required. A job title uses that job's stored requirements.",
      parameters: {
        type: "object",
        properties: {
          job_title: { type: "string", description: "Exact job title to look up, ignoring letter case." },
          required_skills: { type: "array", items: { type: "string" }, description: "Skills to match, ignoring letter case." },
          min_years: { type: "integer", minimum: 0, description: "Minimum candidate years of experience." },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_past_recommendations",
      description: "Find prior recommendations for a candidate, a job, or both.",
      parameters: {
        type: "object",
        properties: {
          candidate_id: { type: "integer", minimum: 1 },
          job_id: { type: "integer", minimum: 1 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_recommendation",
      description: "Save one recommendation for a candidate and job. Existing candidate/job pairs are returned without creating a duplicate. Approval fields cannot be set.",
      parameters: {
        type: "object",
        properties: {
          candidate_id: { type: "integer", minimum: 1 },
          job_id: { type: "integer", minimum: 1 },
          matched_skills: { type: "array", items: { type: "string" } },
          missing_skills: { type: "array", items: { type: "string" } },
          skill_match_score: { type: "integer", minimum: 0, maximum: 100 },
          relevant_experience: { type: "string" },
          recommendation_reason: { type: "string" },
          customized_outreach_message: { type: "string" },
        },
        required: ["candidate_id", "job_id"],
        additionalProperties: false,
      },
    },
  },
];

function validateArguments(name, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("Arguments must be a JSON object.");
  }

  const allowed = {
    read_candidate_profile: ["candidate_id"],
    get_job_requirements: ["job_id"],
    search_candidates: ["job_title", "required_skills", "min_years"],
    get_past_recommendations: ["candidate_id", "job_id"],
    save_recommendation: ["candidate_id", "job_id", "matched_skills", "missing_skills",
      "skill_match_score", "relevant_experience", "recommendation_reason", "customized_outreach_message"],
  }[name];

  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) throw new Error(`Unknown argument: ${key}.`);
  }
  if (["read_candidate_profile", "get_job_requirements"].includes(name)) {
    const requiredName = name === "read_candidate_profile" ? "candidate_id" : "job_id";
    if (!Number.isSafeInteger(args[requiredName]) || args[requiredName] < 1) {
      throw new Error(`${requiredName} must be a positive integer.`);
    }
  }
  if (name === "search_candidates" && Object.keys(args).length === 0) {
    throw new Error("Provide job_title, required_skills, or min_years.");
  }
  if (name === "get_past_recommendations" && args.candidate_id === undefined && args.job_id === undefined) {
    throw new Error("Provide candidate_id, job_id, or both.");
  }
  if (name === "save_recommendation" && (args.candidate_id === undefined || args.job_id === undefined)) {
    throw new Error("candidate_id and job_id are required.");
  }
}

async function executeTool(name, args) {
  try {
    if (!Object.prototype.hasOwnProperty.call(handlers, name)) {
      throw new Error(`Unknown tool: ${name}.`);
    }
    validateArguments(name, args);
    return await handlers[name](...(name === "search_candidates"
      ? [args.job_title, args.required_skills, args.min_years]
      : name === "get_past_recommendations"
        ? [args.candidate_id, args.job_id]
        : name === "save_recommendation"
          ? [args]
          : [args[name === "read_candidate_profile" ? "candidate_id" : "job_id"]]));
  } catch (error) {
    return { error: error.message || "Tool execution failed." };
  }
}

module.exports = { tools, executeTool };
