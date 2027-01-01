const {
  createCrudRouter, createDeleteHandler, validateArray, validateNonNegativeInteger, validateTextFields,
} = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_jobs", {
  title: true, description: true, required_skills: true, min_years: true,
}, (data, isUpdate) => {
  validateTextFields(data, ["title", "description"], isUpdate);
  validateArray(data, "required_skills");
  validateNonNegativeInteger(data, "min_years");
}, [], {
  remove: createDeleteHandler("talentflow_jobs", (client, id) => client.query(
    `DELETE FROM talentflow_pending_actions
     WHERE (action_type IN ('application_review', 'application_status_change')
       AND target_id IN (SELECT id FROM talentflow_applications WHERE job_id = $1))
        OR (action_type = 'outreach_approval'
       AND target_id IN (SELECT id FROM talentflow_recommendations WHERE job_id = $1))`,
    [id],
  )),
});
