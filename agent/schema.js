const evaluationJsonSchema = {
  type: "object",
  properties: {
    candidate_id: { type: "integer" },
    job_id: { type: "integer" },
    matched_skills: { type: "array", items: { type: "string" } },
    missing_skills: { type: "array", items: { type: "string" } },
    skill_match_score: { type: "integer", minimum: 0, maximum: 100 },
    relevant_experience: { type: "string" },
    recommendation_reason: { type: "string" },
    customized_outreach_message: { type: "string" },
  },
  required: [
    "candidate_id", "job_id", "matched_skills", "missing_skills",
    "skill_match_score", "relevant_experience", "recommendation_reason",
    "customized_outreach_message",
  ],
  additionalProperties: false,
};

function validateChatRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Request body must be a JSON object.");
  }
  const extraKeys = Object.keys(body).filter((key) => !["conversationId", "message"].includes(key));
  if (extraKeys.length > 0) throw new Error("Only conversationId and message are accepted.");
  if (typeof body.message !== "string" || body.message.trim() === "") {
    throw new Error("message must be a non-empty string.");
  }
  if (body.conversationId !== undefined && body.conversationId !== null &&
      !(typeof body.conversationId === "string" && /^\d+$/.test(body.conversationId) && Number(body.conversationId) > 0) &&
      !(Number.isSafeInteger(body.conversationId) && body.conversationId > 0)) {
    throw new Error("conversationId must be a positive integer.");
  }
  return {
    conversationId: body.conversationId === null ? undefined : body.conversationId,
    message: body.message.trim(),
  };
}

function validateEvaluation(value, candidateId, jobId, scoreSkills, candidateSkills, requiredSkills) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The evaluation response must be a JSON object.");
  }
  const expectedKeys = evaluationJsonSchema.required;
  if (Object.keys(value).some((key) => !expectedKeys.includes(key)) ||
      expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(value, key))) {
    throw new Error("The evaluation response has missing or unexpected fields.");
  }
  if (value.candidate_id !== candidateId || value.job_id !== jobId) {
    throw new Error("The evaluation returned IDs that do not match the requested candidate and job.");
  }
  for (const name of ["matched_skills", "missing_skills"]) {
    if (!Array.isArray(value[name]) || value[name].some((skill) => typeof skill !== "string")) {
      throw new Error(`${name} must be an array of strings.`);
    }
  }
  if (!Number.isInteger(value.skill_match_score) || value.skill_match_score < 0 || value.skill_match_score > 100) {
    throw new Error("skill_match_score must be an integer from 0 to 100.");
  }
  for (const name of ["relevant_experience", "recommendation_reason", "customized_outreach_message"]) {
    if (typeof value[name] !== "string") throw new Error(`${name} must be a string.`);
  }
  const skillResult = scoreSkills(candidateSkills, requiredSkills);
  return {
    candidate_id: candidateId,
    job_id: jobId,
    ...skillResult,
    relevant_experience: value.relevant_experience,
    recommendation_reason: value.recommendation_reason,
    customized_outreach_message: value.customized_outreach_message,
  };
}

module.exports = { evaluationJsonSchema, validateChatRequest, validateEvaluation };
