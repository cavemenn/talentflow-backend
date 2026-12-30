const { pool } = require("../db/supabase");

function normalizeConversationId(value) {
  const id = String(value);
  if (!/^\d+$/.test(id) || BigInt(id) < 1n) throw new Error("conversationId must be a positive integer.");
  return id;
}

async function createConversation() {
  const result = await pool.query(
    "INSERT INTO talentflow_conversations (messages) VALUES ($1::jsonb) RETURNING id, messages",
    [JSON.stringify([])],
  );
  return result.rows[0];
}

async function loadConversation(conversationId) {
  const id = normalizeConversationId(conversationId);
  const result = await pool.query(
    "SELECT id, messages FROM talentflow_conversations WHERE id = $1",
    [id],
  );
  if (result.rowCount === 0) throw new Error("Conversation not found.");
  return result.rows[0];
}

async function saveConversation(conversationId, messages) {
  const id = normalizeConversationId(conversationId);
  await pool.query(
    "UPDATE talentflow_conversations SET messages = $1::jsonb WHERE id = $2",
    [JSON.stringify(messages), id],
  );
}

function asMessages(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  return [];
}

function getCompletedToolCalls(messages) {
  const calls = new Map();
  const results = new Map();
  for (const message of asMessages(messages)) {
    if (message.role === "assistant" && Array.isArray(message.tool_calls)) {
      for (const call of message.tool_calls) {
        let args = {};
        try { args = JSON.parse(call.function.arguments || "{}"); } catch { args = {}; }
        calls.set(call.id, { name: call.function.name, args });
      }
    }
    if (message.role === "tool" && message.tool_call_id) {
      try { results.set(message.tool_call_id, JSON.parse(message.content)); } catch { results.set(message.tool_call_id, { error: "Invalid saved tool result." }); }
    }
  }
  return [...calls.entries()]
    .filter(([callId]) => results.has(callId))
    .map(([callId, call]) => ({ ...call, result: results.get(callId) }));
}

function getLoadedRecord(messages, toolName, id) {
  const idText = String(id);
  const matching = getCompletedToolCalls(messages)
    .filter((call) => call.name === toolName && String(call.args[toolName === "read_candidate_profile" ? "candidate_id" : "job_id"]) === idText &&
      call.result && !call.result.error);
  return matching.length ? matching[matching.length - 1].result : null;
}

function getValidatedEvaluation(messages, candidateId, jobId) {
  const evaluations = [];
  for (const call of getCompletedToolCalls(messages)) {
    if (call.name === "start_evaluation" && call.result && !call.result.error) {
      evaluations.push({
        candidate_id: call.args.candidate_id,
        job_id: call.args.job_id,
        evaluation: call.result,
      });
    }
    if (call.name === "evaluate_named_pair" && call.result && !call.result.needs_selection && !call.result.error) {
      evaluations.push({
        candidate_id: call.result.candidate_id,
        job_id: call.result.job_id,
        evaluation: call.result,
      });
    }
    if (call.name === "evaluate_all_matches" && call.result && Array.isArray(call.result.evaluations)) {
      for (const evaluation of call.result.evaluations) {
        evaluations.push({
          candidate_id: evaluation.candidate_id,
          job_id: evaluation.job_id,
          evaluation,
        });
      }
    }
  }
  const matching = evaluations.filter((item) =>
    (candidateId === undefined || String(item.candidate_id) === String(candidateId)) &&
    (jobId === undefined || String(item.job_id) === String(jobId)) &&
    item.evaluation && !item.evaluation.error,
  );
  return matching.length ? matching[matching.length - 1].evaluation : null;
}

module.exports = {
  createConversation,
  loadConversation,
  saveConversation,
  asMessages,
  getLoadedRecord,
  getValidatedEvaluation,
};
