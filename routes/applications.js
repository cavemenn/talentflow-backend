const {
  createCrudRouter, validatePositiveInteger,
} = require("./createCrudRouter");
const { pool } = require("../db/supabase");

module.exports = createCrudRouter("talentflow_applications", {
  candidate_id: true, job_id: true,
}, (data) => {
  validatePositiveInteger(data, "candidate_id");
  validatePositiveInteger(data, "job_id");
}, ["status", "outreach_approved"], {
  create: async (data) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const application = await client.query(
        `INSERT INTO talentflow_applications (candidate_id, job_id)
         VALUES ($1, $2) RETURNING *`,
        [data.candidate_id, data.job_id],
      );
      await client.query(
        `INSERT INTO talentflow_pending_actions (action_type, target_id)
         VALUES ('application_review', $1)`,
        [application.rows[0].id],
      );
      await client.query("COMMIT");
      return application.rows[0];
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  },
});
