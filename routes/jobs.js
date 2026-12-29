const {
  createCrudRouter, validateArray, validateNonNegativeInteger, validateTextFields,
} = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_jobs", {
  title: true, description: true, required_skills: true, min_years: true,
}, (data, isUpdate) => {
  validateTextFields(data, ["title", "description"], isUpdate);
  validateArray(data, "required_skills");
  validateNonNegativeInteger(data, "min_years");
});
