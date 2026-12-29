const express = require("express");
const { handleMessage } = require("../agent/agentLoop");
const { validateChatRequest } = require("../agent/schema");

const router = express.Router();

router.post("/", async (req, res) => {
  let input;
  try {
    input = validateChatRequest(req.body);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const result = await handleMessage(input);
  if (result.error) {
    const status = result.reply === "Conversation not found." ? 404 : 502;
    return res.status(status).json(result);
  }
  res.json(result);
});

module.exports = router;
