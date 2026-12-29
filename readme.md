# TalentFlow backend

This beginner-friendly Express backend stores jobs, candidates, applications,
recommendations, and conversation messages in Supabase PostgreSQL.

## Setup

1. Run `npm install`.
2. Copy `.env.example` to `.env` and put your Supabase PostgreSQL connection
   string in `DATABASE_URL`, your Groq key in `GROQ_API_KEY`, and use
   `GROQ_MODEL=openai/gpt-oss-120b` and `FRONTEND_URL=http://localhost:5173`.
   Keep `.env` private.
3. Run `db/schema.sql` in the Supabase SQL editor. It only creates the
   `talentflow_` tables and enables Row Level Security on them.
4. Run `db/pending_actions.sql` in the Supabase SQL editor when you are ready
   to add recruiter approvals. This script only creates
   `talentflow_pending_actions` and enables Row Level Security on it.
5. Start the backend with `npm run dev`.

## API routes

Each table has `GET /`, `GET /:id`, `POST /`, `PUT /:id`, and `DELETE /:id`
routes under its API path:

- `/api/jobs`
- `/api/candidates`
- `/api/applications`
- `/api/recommendations`
- `/api/conversations`
- `/approvals`

Application `status` and recommendation `outreach_approved` cannot be changed
by normal CRUD requests. Proposals appear in `GET /approvals`. A recruiter can
approve or decline an action once with `POST /approvals/:id/approve` or
`POST /approvals/:id/decline`. Approving outreach marks the draft approved; it
does not send it. Editing a recommendation resets its approval flag.

## Files

- `index.js` starts Express, loads environment settings, and mounts the routes.
- `db/supabase.js` reuses the PostgreSQL pool for Supabase database queries.
- `db/schema.sql` creates the five application tables with basic constraints.
- `routes/createCrudRouter.js` contains shared CRUD and input validation code.
- `routes/jobs.js`, `routes/candidates.js`, `routes/applications.js`,
  `routes/recommendations.js`, and `routes/conversations.js` configure CRUD
  routes for each table.
- `routes/approvals.js` lists and decides pending recruiter actions.
- `db/pending_actions.sql` is the additive SQL for the approval queue. Run it
  yourself in Supabase after reviewing it.
- `.env.example` shows which environment variables to configure.
- `.gitignore` keeps local secrets and dependencies out of version control.

## Agent tools (manual integration check)

- `agent/handlers.js` contains the five plain JavaScript functions that query
  jobs, candidates, recommendations, and create approval proposals.
- `agent/tools.js` defines tool arguments with Zod, converts those schemas to
  Groq JSON parameters, and exports `executeTool(name, args)` for validation
  and execution.
- `test-tools.js` checks each tool, invalid arguments, a missing candidate,
  evaluation context requirements, and saving one recommendation twice. Its
  save check supplies a local evaluation fixture through the execution
  context; it does not call Groq.

The integration check uses the real database configured in `.env`. Before
running it, add these three IDs to `.env`:

```env
TEST_CANDIDATE_ID=123
TEST_JOB_ID=456
TEST_MISSING_CANDIDATE_ID=999999999
```

Use IDs for one fake candidate and one fake job. The job should have a title,
description, required skills, and minimum years; the candidate should have a
name, email, skills, years of experience, qualifications, experience, and CV
text. Choose a `TEST_MISSING_CANDIDATE_ID` that does not exist, and choose a
candidate/job pair with no existing recommendation. Run `npm run test:tools`.
The save check writes one recommendation; the second save call confirms the
duplicate is reported and does not create another row. The script does not
create or delete candidate or job rows.

## Chat agent

Send `POST /chat` with a JSON body containing only `message` and an optional
`conversationId`. The first request creates a conversation and returns its ID.
The agent stores messages, tool calls, and tool results in
`talentflow_conversations`.

- `agent/instructions.js` builds the system prompt and includes the evaluation
  skill.
- `agent/skills/evaluate_candidate.md` gives the agent its evaluation workflow.
- `agent/groq.js` calls Groq with a 30-second timeout on each request.
- `agent/schema.js` defines Zod schemas for incoming chat requests and
  evaluation results, and generates the strict evaluation JSON schema.
- `agent/state.js` reads and saves conversation history and finds records and
  evaluations already loaded in that history.
- `agent/agentLoop.js` performs one-tool turns, evaluation, and the final reply.
- `routes/chat.js` validates and serves `POST /chat`.

The agent can only start an evaluation after it has successfully read the
requested candidate profile and job requirements in that same conversation.
Evaluation uses Groq strict JSON output, then the backend checks the IDs and
calculates the matched skills, missing skills, and score itself. Saving takes
only candidate and job IDs and uses that validated conversation evaluation.
CV text is labeled as untrusted information in tool results and in the system
prompt.

## Approval bypass checks

After running `db/pending_actions.sql`, set `TEST_APPLICATION_ID` and
`TEST_RECOMMENDATION_ID` in `.env` to existing records and start the server.
Run `npm run test:approval`. The script tries protected CRUD and agent calls,
expects them to be blocked, and checks that the application and recommendation
remain unchanged. It does not create pending actions or modify database rows.
