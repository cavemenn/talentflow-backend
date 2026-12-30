const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 30_000;

function getSettings() {
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured in .env.");
  if (!model) throw new Error("GROQ_MODEL is not configured in .env.");
  return { apiKey, model };
}

async function groqChat(messages, options = {}) {
  const { apiKey, model } = getSettings();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model, messages, ...options }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        const error = new Error("Groq rejected the API key. Check GROQ_API_KEY in .env.");
        error.status = response.status;
        throw error;
      }
      const providerMessage = data.error && typeof data.error.message === "string"
        ? data.error.message
        : "";
      const error = new Error(`Groq request failed (HTTP ${response.status})${providerMessage ? `: ${providerMessage}` : "."}`);
      error.status = response.status;
      throw error;
    }
    const message = data.choices && data.choices[0] && data.choices[0].message;
    if (!message) throw new Error("Groq returned an empty response.");
    return message;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Groq request timed out after 30 seconds.");
    if (error.message && (error.message.startsWith("Groq ") || error.message.startsWith("GROQ_"))) throw error;
    throw new Error("Could not connect to Groq. Check the network and try again.");
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { groqChat, REQUEST_TIMEOUT_MS };
