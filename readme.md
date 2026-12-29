# TalentFlow backend

This beginner-friendly Express backend stores jobs, candidates, applications,
recommendations, and conversation messages in Supabase PostgreSQL.

## Setup

1. Run `npm install`.
2. Copy `.env.example` to `.env` and put your Supabase PostgreSQL connection
   string in `DATABASE_URL`. Keep `.env` private.
3. Run `db/schema.sql` in the Supabase SQL editor. It only creates the
   `talentflow_` tables and enables Row Level Security on them.
4. Start the backend with `npm run dev`.

## API routes

Each table has `GET /`, `GET /:id`, `POST /`, `PUT /:id`, and `DELETE /:id`
routes under its API path:

- `/api/jobs`
- `/api/candidates`
- `/api/applications`
- `/api/recommendations`
- `/api/conversations`

Application `status` and recommendation `outreach_approved` use their database
defaults in normal create requests and cannot be changed by normal create or
update requests. A separate approval route can be added in a later step.

## Files

- `index.js` starts Express, loads environment settings, and mounts the routes.
- `db/supabase.js` reuses the PostgreSQL pool for Supabase database queries.
- `db/schema.sql` creates the five application tables with basic constraints.
- `routes/createCrudRouter.js` contains shared CRUD and input validation code.
- `routes/jobs.js`, `routes/candidates.js`, `routes/applications.js`,
  `routes/recommendations.js`, and `routes/conversations.js` configure CRUD
  routes for each table.
- `.env.example` shows which environment variables to configure.
- `.gitignore` keeps local secrets and dependencies out of version control.
