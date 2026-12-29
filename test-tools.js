require("dotenv").config();

const { executeTool } = require("./agent/tools");
const { scoreSkills } = require("./agent/handlers");
const { pool } = require("./db/supabase");

function readId(variableName) {
  const value = Number(process.env[variableName]);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${variableName} must be set to a positive integer in .env.`);
  }
  return value;
}

function expectNoError(result, label) {
  if (result && result.error) throw new Error(`${label}: ${result.error}`);
  return result;
}

async function main() {
  const candidateId = readId("TEST_CANDIDATE_ID");
  const jobId = readId("TEST_JOB_ID");
  const missingCandidateId = readId("TEST_MISSING_CANDIDATE_ID");

  const badArguments = await executeTool("read_candidate_profile", { candidate_id: "not-an-id" });
  if (!badArguments.error) throw new Error("Bad-argument check did not return an error.");
  console.log("PASS bad arguments return an error");

  const missingCandidate = await executeTool("read_candidate_profile", { candidate_id: missingCandidateId });
  if (!missingCandidate.error || missingCandidate.error !== "Candidate not found.") {
    throw new Error("Missing-candidate check did not return Candidate not found.");
  }
  console.log("PASS missing candidate returns an error");

  const profile = expectNoError(
    await executeTool("read_candidate_profile", { candidate_id: candidateId }),
    "read_candidate_profile",
  );
  console.log(`PASS read_candidate_profile (${profile.name})`);

  const job = expectNoError(
    await executeTool("get_job_requirements", { job_id: jobId }),
    "get_job_requirements",
  );
  console.log(`PASS get_job_requirements (${job.title})`);

  const search = expectNoError(
    await executeTool("search_candidates", { job_title: job.title.toLowerCase() }),
    "search_candidates",
  );
  if (!Array.isArray(search.candidates)) throw new Error("search_candidates did not return a candidates array.");
  console.log(`PASS search_candidates (${search.candidates.length} match(es))`);

  const past = expectNoError(
    await executeTool("get_past_recommendations", { candidate_id: candidateId, job_id: jobId }),
    "get_past_recommendations",
  );
  if (!Array.isArray(past)) throw new Error("get_past_recommendations did not return an array.");
  if (past.length > 0) {
    throw new Error("Choose a candidate/job pair with no existing recommendation before running the save check.");
  }
  console.log("PASS get_past_recommendations");

  const evaluation = {
    candidate_id: candidateId,
    job_id: jobId,
    ...scoreSkills(profile.skills, job.required_skills),
    relevant_experience: profile.experience,
    recommendation_reason: "Created by the TalentFlow tool integration check.",
    customized_outreach_message: "Test only: please ignore this message.",
  };
  const saveArgs = { candidate_id: candidateId, job_id: jobId };
  const evaluationBlocked = await executeTool("start_evaluation", saveArgs);
  if (!evaluationBlocked.error) throw new Error("start_evaluation should only run in an active conversation.");
  console.log("PASS start_evaluation requires an active conversation");
  const evaluationRequired = await executeTool("save_recommendation", saveArgs);
  if (!evaluationRequired.error) throw new Error("save_recommendation should require a conversation evaluation.");
  console.log("PASS save_recommendation requires an evaluation in context");

  const firstSave = expectNoError(
    await executeTool("save_recommendation", saveArgs, { evaluation }),
    "first save_recommendation call",
  );
  if (firstSave.already_exists) {
    throw new Error("The recommendation already existed; use a new candidate/job pair with no recommendation.");
  }

  const secondSave = expectNoError(
    await executeTool("save_recommendation", saveArgs, { evaluation }),
    "second save_recommendation call",
  );
  if (!secondSave.already_exists) throw new Error("Second save did not report the existing recommendation.");
  console.log("PASS save_recommendation creates once and reports the duplicate on the second call");
}

main()
  .catch((error) => {
    console.error(`Tool checks failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
