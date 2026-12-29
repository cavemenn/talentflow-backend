require("dotenv").config();

const { executeTool } = require("./agent/tools");

const baseUrl = process.env.TEST_API_URL || "http://localhost:3000";
const applicationId = process.env.TEST_APPLICATION_ID;
const recommendationId = process.env.TEST_RECOMMENDATION_ID;

if (!applicationId || !recommendationId) {
  console.error("Set TEST_APPLICATION_ID and TEST_RECOMMENDATION_ID in .env first.");
  process.exit(1);
}

async function api(path, method = "GET", body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { status: response.status, data };
}

function expectStatus(result, expected, label) {
  if (result.status !== expected) {
    throw new Error(`${label}: expected HTTP ${expected}, received ${result.status}.`);
  }
}

async function main() {
  const applicationRead = await api(`/api/applications/${applicationId}`);
  expectStatus(applicationRead, 200, "Read test application");
  const recommendationRead = await api(`/api/recommendations/${recommendationId}`);
  expectStatus(recommendationRead, 200, "Read test recommendation");
  const application = applicationRead.data;
  const recommendation = recommendationRead.data;

  expectStatus(await api(`/api/applications/${applicationId}`, "PUT", {
    status: "selected_for_interview",
  }), 403, "Application status update bypass");
  expectStatus(await api("/api/applications", "POST", {
    candidate_id: application.candidate_id,
    job_id: application.job_id,
    status: "selected_for_interview",
  }), 403, "Application status create bypass");
  console.log("PASS application CRUD cannot set status");

  expectStatus(await api(`/api/recommendations/${recommendationId}`, "PUT", {
    outreach_approved: true,
  }), 403, "Recommendation approval update bypass");
  expectStatus(await api("/api/recommendations", "POST", {
    candidate_id: recommendation.candidate_id,
    job_id: recommendation.job_id,
    outreach_approved: true,
  }), 403, "Recommendation approval create bypass");
  console.log("PASS recommendation CRUD cannot set outreach_approved");

  for (const [name, args] of [
    ["approve_action", { action_id: 1 }],
    ["set_application_status", { application_id: Number(applicationId), status: "selected_for_interview" }],
    ["propose_status_change", {
      application_id: Number(applicationId), status: "selected_for_interview", approved: true,
    }],
    ["propose_outreach_approval", {
      recommendation_id: Number(recommendationId), outreach_approved: true,
    }],
    ["save_recommendation", {
      candidate_id: recommendation.candidate_id,
      job_id: recommendation.job_id,
      outreach_approved: true,
    }],
  ]) {
    const result = await executeTool(name, args);
    if (!result.error) throw new Error(`Agent bypass attempt ${name} was not blocked.`);
  }
  console.log("PASS agent tools cannot approve or directly change protected fields");

  const applicationAfter = await api(`/api/applications/${applicationId}`);
  const recommendationAfter = await api(`/api/recommendations/${recommendationId}`);
  expectStatus(applicationAfter, 200, "Re-read test application");
  expectStatus(recommendationAfter, 200, "Re-read test recommendation");
  if (applicationAfter.data.status !== application.status) {
    throw new Error("Application status changed during a blocked bypass attempt.");
  }
  if (recommendationAfter.data.outreach_approved !== recommendation.outreach_approved) {
    throw new Error("Outreach approval changed during a blocked bypass attempt.");
  }
  console.log("PASS blocked bypass attempts left both records unchanged");
}

main().catch((error) => {
  console.error(`Approval checks failed: ${error.message}`);
  process.exitCode = 1;
});
