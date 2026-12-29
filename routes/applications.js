const {
  createCrudRouter, validatePositiveInteger,
} = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_applications", {
  candidate_id: true, job_id: true,
}, (data) => {
  validatePositiveInteger(data, "candidate_id");
  validatePositiveInteger(data, "job_id");
}, ["status", "outreach_approved"]);
