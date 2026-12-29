const { createCrudRouter } = require("./createCrudRouter");

module.exports = createCrudRouter("talentflow_conversations", {
  messages: true,
}, (data, isUpdate) => {
  if (!Object.prototype.hasOwnProperty.call(data, "messages") && !isUpdate) return;
  if (Object.prototype.hasOwnProperty.call(data, "messages") &&
      (!Array.isArray(data.messages) && (data.messages === null || typeof data.messages !== "object"))) {
    throw new Error("messages must be a JSON array or object.");
  }
});
