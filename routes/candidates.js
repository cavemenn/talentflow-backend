const {
  createCrudRouter, createDeleteHandler, validateArray, validateNonNegativeInteger, validateTextFields,
} = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_candidates", {
  name: true, email: true, skills: true, years_experience: true,
  qualifications: true, experience: true, cv_text: true,
}, (data, isUpdate) => {
  validateTextFields(data, ["name", "email"], isUpdate);
  if (Object.prototype.hasOwnProperty.call(data, "email") && !/^\S+@\S+\.\S+$/.test(data.email)) {
    throw new Error("email must be a valid email address.");
  }
  validateArray(data, "skills");
  validateNonNegativeInteger(data, "years_experience");
  for (const field of ["qualifications", "experience", "cv_text"]) {
    if (Object.prototype.hasOwnProperty.call(data, field) && typeof data[field] !== "string") {
      throw new Error(`${field} must be a string.`);
    }
  }
}, [], {
  remove: createDeleteHandler("talentflow_candidates", (client, id) => client.query(
    `DELETE FROM talentflow_pending_actions
     WHERE (action_type IN ('application_review', 'application_status_change')
       AND target_id IN (SELECT id FROM talentflow_applications WHERE candidate_id = $1))
        OR (action_type = 'outreach_approval'
       AND target_id IN (SELECT id FROM talentflow_recommendations WHERE candidate_id = $1))`,
    [id],
  )),
});
