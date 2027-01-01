const {
  createCrudRouter, createDeleteHandler, validateArray, validatePositiveInteger, validateTextFields,
} = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_recommendations", {
  candidate_id: true, job_id: true, matched_skills: true, missing_skills: true,
  skill_match_score: true, relevant_experience: true, recommendation_reason: true,
  customized_outreach_message: true,
}, (data) => {
  validatePositiveInteger(data, "candidate_id");
  validatePositiveInteger(data, "job_id");
  validateArray(data, "matched_skills");
  validateArray(data, "missing_skills");
  if (Object.prototype.hasOwnProperty.call(data, "skill_match_score") &&
      (!Number.isInteger(data.skill_match_score) || data.skill_match_score < 0 || data.skill_match_score > 100)) {
    throw new Error("skill_match_score must be an integer from 0 to 100.");
  }
  validateTextFields(data, ["relevant_experience", "recommendation_reason", "customized_outreach_message"], true);
}, ["outreach_approved", "status"], {
  resetOutreachApprovalOnUpdate: true,
  remove: createDeleteHandler("talentflow_recommendations", (client, id) => client.query(
    "DELETE FROM talentflow_pending_actions WHERE action_type = 'outreach_approval' AND target_id = $1",
    [id],
  )),
});
