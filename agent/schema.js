const { z } = require("zod");

const chatRequestSchema = z.object({
  conversationId: z.union([
    z.string().regex(/^[1-9]\d*$/, "conversationId must be a positive integer."),
    z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  ]).nullable().optional(),
  message: z.string().trim().min(1, "message must be a non-empty string."),
}).strict();

const evaluationSchema = z.object({
  candidate_id: z.number().int(),
  job_id: z.number().int(),
  matched_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  skill_match_score: z.number().int().min(0).max(100),
  relevant_experience: z.string(),
  recommendation_reason: z.string(),
  customized_outreach_message: z.string(),
}).strict();

const { $schema, ...evaluationJsonSchema } = z.toJSONSchema(evaluationSchema);

function parseOrThrow(schema, value, fallbackMessage) {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(result.error.issues[0].message || fallbackMessage);
  }
  return result.data;
}

function validateChatRequest(body) {
  const parsed = parseOrThrow(chatRequestSchema, body, "Chat request is invalid.");
  return {
    conversationId: parsed.conversationId === null ? undefined : parsed.conversationId,
    message: parsed.message,
  };
}

function validateEvaluation(value, candidateId, jobId, scoreSkills, candidateSkills, requiredSkills) {
  const parsed = parseOrThrow(evaluationSchema, value, "The evaluation response is invalid.");
  if (parsed.candidate_id !== candidateId || parsed.job_id !== jobId) {
    throw new Error("The evaluation returned IDs that do not match the requested candidate and job.");
  }
  const skillResult = scoreSkills(candidateSkills, requiredSkills);
  return {
    candidate_id: candidateId,
    job_id: jobId,
    ...skillResult,
    relevant_experience: parsed.relevant_experience,
    recommendation_reason: parsed.recommendation_reason,
    customized_outreach_message: parsed.customized_outreach_message,
  };
}

module.exports = {
  evaluationJsonSchema,
  validateChatRequest,
  validateEvaluation,
  chatRequestSchema,
  evaluationSchema,
};
