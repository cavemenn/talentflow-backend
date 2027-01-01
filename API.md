# TalentFlow Backend API

Base URL for local development: `http://localhost:3000`

All JSON requests should use `Content-Type: application/json`. PostgreSQL
`BIGINT` IDs are returned as strings by `pg`; numeric ID fields in request
bodies must be JSON numbers, for example `"candidate_id": 12` in a response
becomes `"candidate_id": 12` (without quotes) in a request.

## Root

### `GET /`

Request JSON: none. Success `200` sends the existing `index.html` file (currently
the plain text `Express starter`). If the file cannot be read, Express returns
its server error response.

## Common CRUD behavior

The jobs, candidates, applications, recommendations, and conversations routes
below share these responses:

- Collection `GET`: `200` with an array of rows. Example: `[]`.
- Item `GET`: `200` with one row.
- `POST`: `201` with the inserted row.
- `PUT`: `200` with the updated row.
- `DELETE`: `204` with no response body.
- Invalid IDs or invalid input: `400` with `{ "error": "..." }`.
- Missing item: `404` with `{ "error": "Record not found." }`.
- Database error: `500` with `{ "error": "A database error occurred." }`.
- A referenced candidate or job that does not exist: `400` with
  `{ "error": "A referenced candidate or job does not exist." }`.
- A duplicate recommendation for the same candidate and job: `409` with
  `{ "error": "A record with those values already exists." }`.
- Attempts to set a protected `status` or `outreach_approved` field: `403`
  with a message that it can only be changed through recruiter approval.

Unknown, non-protected body fields are ignored. A create or update body with
no recognized allowed fields returns `400`.

## Jobs

### `GET /api/jobs`

Request JSON: none.

Success `200` example:

```json
[
  {
    "id": "12",
    "title": "Software Engineer",
    "description": "Build backend services.",
    "required_skills": ["Node.js", "SQL"],
    "min_years": 2,
    "created_at": "2026-01-01T10:00:00.000Z"
  }
]
```

Errors: common CRUD errors (database errors apply).

### `GET /api/jobs/:id`

Request JSON: none. Example path: `/api/jobs/12`.

Success `200`: one job row as shown above. Errors: invalid ID `400`, missing
job `404`, or database error `500`.

### `POST /api/jobs`

Request JSON:

```json
{
  "title": "Software Engineer",
  "description": "Build backend services.",
  "required_skills": ["Node.js", "SQL"],
  "min_years": 2
}
```

Success `201`: the created job row, including generated `id` and `created_at`.
Errors: missing/invalid title or description, wrong field types, or negative
`min_years` return `400`; database error returns `500`.

### `PUT /api/jobs/:id`

Request JSON (any non-empty subset of job fields):

```json
{ "min_years": 3 }
```

Success `200`: the updated job row. Errors: invalid ID/input `400`, missing job
`404`, or database error `500`.

### `DELETE /api/jobs/:id`

Request JSON: none. Success `204`, no body. Deleting a job also deletes its
applications and recommendations, and removes pending approval actions that
target those records. Errors: invalid ID `400`, missing job `404`, or database
error `500`.

## Candidates

### `GET /api/candidates`

Request JSON: none. Success `200` with an array of candidate rows. Example:

```json
[
  {
    "id": "21",
    "name": "Taylor Candidate",
    "email": "taylor@example.com",
    "skills": ["Node.js", "SQL"],
    "years_experience": 3,
    "qualifications": "BSc Computer Science",
    "experience": "Backend development experience.",
    "cv_text": "Candidate CV text.",
    "created_at": "2026-01-01T10:00:00.000Z"
  }
]
```

Errors: database error `500`.

### `GET /api/candidates/:id`

Request JSON: none. Example path: `/api/candidates/21`. Success `200`: one
candidate row as shown above. Errors: invalid ID `400`, missing candidate `404`,
or database error `500`.

### `POST /api/candidates`

Request JSON (name and email are required; other fields have defaults):

```json
{
  "name": "Taylor Candidate",
  "email": "taylor@example.com",
  "skills": ["Node.js", "SQL"],
  "years_experience": 3,
  "qualifications": "BSc Computer Science",
  "experience": "Backend development experience.",
  "cv_text": "Candidate CV text."
}
```

Success `201`: the created candidate row. Errors: missing/invalid name or
email, invalid email format, incorrect array/text types, or negative years
return `400`; database error returns `500`.

### `PUT /api/candidates/:id`

Request JSON (any non-empty subset of candidate fields):

```json
{ "skills": ["Node.js", "PostgreSQL"] }
```

Success `200`: the updated candidate row. Errors: invalid ID/input `400`,
missing candidate `404`, or database error `500`.

### `DELETE /api/candidates/:id`

Request JSON: none. Success `204`, no body. Deleting a candidate also deletes
their applications and recommendations, and removes pending approval actions
that target those records. Errors: invalid ID `400`, missing candidate `404`,
or database error `500`.

## Applications

### `GET /api/applications`

Request JSON: none. Success `200` with an array of application rows. Example:

```json
[
  {
    "id": "31",
    "candidate_id": "21",
    "job_id": "12",
    "status": "pending",
    "created_at": "2026-01-01T10:00:00.000Z"
  }
]
```

Errors: database error `500`.

### `GET /api/applications/:id`

Request JSON: none. Example path: `/api/applications/31`. Success `200`: one
application row. Errors: invalid ID `400`, missing application `404`, or
database error `500`.

### `POST /api/applications`

Request JSON:

```json
{ "candidate_id": 21, "job_id": 12 }
```

Success `201`: the created row; `status` defaults to `pending`. The backend
also creates a pending application-review action in the same database
transaction. Errors:
invalid/missing IDs `400`, missing referenced candidate/job `400`, an attempted
`status` or `outreach_approved` field `403`, or database error `500`.

### `PUT /api/applications/:id`

Request JSON (candidate and/or job ID):

```json
{ "job_id": 13 }
```

Success `200`: the updated application row. Errors: invalid ID/input `400`,
missing application `404`, missing referenced candidate/job `400`, protected
`status` or `outreach_approved` field `403`, or database error `500`.

### `DELETE /api/applications/:id`

Request JSON: none. Success `204`, no body. Any pending application-review or
status-change approval for this application is removed with it. Errors: invalid
ID `400`, missing application `404`, or database error `500`.

## Recommendations

### `GET /api/recommendations`

Request JSON: none. Success `200` with an array of recommendation rows.
Example:

```json
[
  {
    "id": "42",
    "candidate_id": "21",
    "job_id": "12",
    "matched_skills": ["Node.js"],
    "missing_skills": ["SQL"],
    "skill_match_score": 50,
    "relevant_experience": "Backend development experience.",
    "recommendation_reason": "Relevant skills and experience.",
    "customized_outreach_message": "Hello Taylor...",
    "outreach_approved": false,
    "created_at": "2026-01-01T10:00:00.000Z"
  }
]
```

Errors: database error `500`.

### `GET /api/recommendations/:id`

Request JSON: none. Example path: `/api/recommendations/42`. Success `200`:
one recommendation row as shown above. Errors: invalid ID `400`, missing
recommendation `404`, or database error `500`.

### `POST /api/recommendations`

Request JSON (candidate and job IDs are required; other fields have defaults):

```json
{
  "candidate_id": 21,
  "job_id": 12,
  "matched_skills": ["Node.js"],
  "missing_skills": ["SQL"],
  "skill_match_score": 50,
  "relevant_experience": "Backend development experience.",
  "recommendation_reason": "Relevant skills and experience.",
  "customized_outreach_message": "Hello Taylor..."
}
```

Success `201`: the created row; `outreach_approved` defaults to `false`.
Errors: invalid IDs/input `400`, missing referenced candidate/job `400`,
duplicate candidate/job pair `409`, attempted `outreach_approved` or `status`
field `403`, or database error `500`.

### `PUT /api/recommendations/:id`

Request JSON (any non-empty subset of recommendation fields):

```json
{ "recommendation_reason": "Updated reason." }
```

Success `200`: the updated row. Any successful edit resets
`outreach_approved` to `false`. Errors: invalid ID/input `400`, missing
recommendation `404`, missing referenced candidate/job `400`, attempted
`outreach_approved` or `status` field `403`, or database error `500`.

### `DELETE /api/recommendations/:id`

Request JSON: none. Success `204`, no body. Pending outreach approvals for the
recommendation are removed with it. Errors: invalid ID `400`, missing
recommendation `404`, or database error `500`.

## Conversations

### `GET /api/conversations`

Request JSON: none. Success `200` with an array of rows. Example:

```json
[{ "id": "7", "messages": [], "created_at": "2026-01-01T10:00:00.000Z" }]
```

Errors: database error `500`.

### `GET /api/conversations/:id`

Request JSON: none. Example path: `/api/conversations/7`. Success `200`: one
conversation row. Errors: invalid ID `400`, missing conversation `404`, or
database error `500`.

### `POST /api/conversations`

Request JSON:

```json
{ "messages": [] }
```

Success `201`: the created conversation row. `messages` must be an array or
object. Errors: invalid/missing body or message type `400`, or database error
`500`.

### `PUT /api/conversations/:id`

Request JSON:

```json
{ "messages": [{ "role": "user", "content": "Hello" }] }
```

Success `200`: the updated conversation row. Errors: invalid ID/body/messages
`400`, missing conversation `404`, or database error `500`.

### `DELETE /api/conversations/:id`

Request JSON: none. Success `204`, no body. Errors: invalid ID `400`, missing
conversation `404`, or database error `500`.

## Chat

### `POST /chat`

Request JSON (only these properties are accepted; omit `conversationId` to
start a new conversation):

```json
{ "conversationId": "7", "message": "Show me candidate 21." }
```

The first message can be sent as `{ "message": "..." }`. `conversationId`
must be a positive integer, sent as a string or number. The chat endpoint is
`/chat` (it is not mounted under `/api`).

Success `200`:

```json
{ "conversationId": "7", "reply": "Here is the candidate profile...", "error": false }
```

Errors:

- Invalid body, empty message, extra body property, or invalid
  `conversationId`: `400` with `{ "error": "..." }`.
- Unknown conversation: `404` with a response containing `conversationId`,
  `reply`, and `error: true`.
- Groq or other chat execution failure: `502`, for example:

```json
{
  "conversationId": "7",
  "reply": "I couldn't complete the response: Groq request failed (HTTP 400).",
  "error": true
}
```

A failed response may include a `conversationId` if a new conversation was
created before the failure. The `reply` field contains the readable failure;
`error` is a boolean flag.

### Chat assistant capabilities

The assistant uses internal tools to read records and perform evaluations.
These are not separate HTTP routes. Tool results are saved in the conversation
messages returned by `GET /api/conversations/:id`.

- `list_candidates` and `list_jobs` return all current records without needing
  IDs.
- `find_candidates` accepts `{ "query": "name or part of a name" }`.
- `find_jobs` accepts `{ "query": "title or part of a title" }`.
- `evaluate_named_pair` accepts `{ "candidate_name": "...", "job_title": "..." }`.
  It evaluates the pair only when each search has one match; otherwise its tool
  result includes `needs_selection: true` and the matching `candidates` and
  `jobs` arrays.
- `evaluate_all_matches` accepts `{}` and evaluates every current candidate
  against every current job. Its tool result includes `candidate_count`,
  `job_count`, an `evaluations` array, and a `failures` array. This only
  produces evaluations; it does not save recommendations.
- `start_evaluation` still accepts numeric `candidate_id` and `job_id` after
  those records have been loaded in the conversation.
- `save_recommendation` still accepts numeric `candidate_id` and `job_id`. It
  saves the validated evaluation for that exact pair from the conversation;
  an existing candidate/job recommendation is returned without inserting a
  duplicate.

Conversation history can contain assistant tool-call messages and `tool`
messages in addition to user and assistant text. Tool-call and tool messages
are internal data; clients should not display them as chat text. A UI may use
the structured tool result to render candidate, job, or evaluation cards.

## Recruiter approvals

These endpoints require the additive `db/pending_actions.sql` table to have
been run in Supabase.

### `GET /approvals`

Request JSON: none. Success `200` with an array of actions. Each result includes
`id`, `action_type`, `target_id`, `requested_status`, action `status`,
`created_at`, and a `target` object containing the application or
recommendation. `action_type` is `application_review`,
`application_status_change`, or `outreach_approval`. Application review
targets contain the application row.

Errors: database error `500`.

### `POST /approvals/:id/approve`

Request JSON: none. Example path: `/approvals/9/approve`.

Success `200` for an application status proposal:

```json
{
  "action": { "id": "9", "action_type": "application_status_change", "target_id": "31", "requested_status": "selected_for_interview", "status": "approved" },
  "target": { "id": "31", "status": "selected_for_interview" },
  "message": "Action approved."
}
```

For outreach, the target result contains `outreach_approved: true`; approval
does not send the message. Errors: invalid action ID `400`, missing action or
target `404`, action already decided `409`, invalid action data `400`, or
database error `500`.

### `POST /approvals/:id/decline`

Request JSON: none. Example path: `/approvals/9/decline`.

Success `200`:

```json
{ "action": { "id": "9", "status": "declined" }, "message": "Action declined." }
```

Errors: invalid action ID `400`, missing action `404`, action already decided
`409`, or database error `500`.

### `POST /approvals/:id/resolve`

Resolve an `application_review` action by choosing the application's final
status. This route is used for manually linked applications awaiting review.

Request JSON:

```json
{ "status": "selected_for_interview" }
```

`status` must be `selected_for_interview` or `rejected`. Success `200` updates
the application and marks the review action approved. Errors: invalid action
ID or status `400`, missing action `404`, action already decided or
application no longer pending `409`, or database error `500`.

### `POST /approvals/outreach`

Create a pending outreach approval for an existing recommendation. Approval
marks the outreach as approved; it does not send the message.

Request JSON:

```json
{ "recommendation_id": 42 }
```

Success `201` returns the new pending action and a message. Errors: invalid
recommendation ID `400`, missing recommendation `404`, already approved or
already pending `409`, or database error `500`.

## Database setup and upgrade

For a new database, run `db/pending_actions.sql` in Supabase. If the original
pending-actions script has already been run, run only
`db/application_reviews.sql`; it updates the approval constraints and queues
existing applications whose status is `pending` and which do not already have
another pending action. New applications created through
`POST /api/applications` receive a review action automatically.

## CORS

The server allows the origin in `FRONTEND_URL`. The default is
`http://localhost:5173`. CORS preflight `OPTIONS` requests are handled by the
CORS middleware.
