const express = require("express");
const { pool } = require("../db/supabase");

const router = express.Router();

function validId(value) {
  return /^\d+$/.test(value) && BigInt(value) > 0n;
}

router.get("/", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pending.id, pending.action_type, pending.target_id, pending.requested_status,
              pending.status, pending.created_at,
              CASE
                WHEN pending.action_type = 'application_status_change' THEN to_jsonb(application)
                WHEN pending.action_type = 'outreach_approval' THEN to_jsonb(recommendation)
              END AS target
       FROM talentflow_pending_actions AS pending
       LEFT JOIN talentflow_applications AS application
         ON pending.action_type = 'application_status_change' AND application.id = pending.target_id
       LEFT JOIN talentflow_recommendations AS recommendation
         ON pending.action_type = 'outreach_approval' AND recommendation.id = pending.target_id
       ORDER BY pending.created_at DESC, pending.id DESC`,
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

router.post("/:id/approve", async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: "id must be a positive integer." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const actionResult = await client.query(
      "SELECT * FROM talentflow_pending_actions WHERE id = $1 FOR UPDATE",
      [req.params.id],
    );
    if (actionResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Approval action not found." });
    }
    const action = actionResult.rows[0];
    if (action.status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This action has already been decided." });
    }

    let targetResult;
    if (action.action_type === "application_status_change") {
      if (!["rejected", "selected_for_interview"].includes(action.requested_status)) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "The requested application status is invalid." });
      }
      targetResult = await client.query(
        "UPDATE talentflow_applications SET status = $1 WHERE id = $2 RETURNING id, status",
        [action.requested_status, action.target_id],
      );
    } else if (action.action_type === "outreach_approval") {
      targetResult = await client.query(
        "UPDATE talentflow_recommendations SET outreach_approved = TRUE WHERE id = $1 RETURNING id, outreach_approved",
        [action.target_id],
      );
    } else {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "The action type is not supported." });
    }

    if (targetResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "The target record no longer exists." });
    }
    const decided = await client.query(
      `UPDATE talentflow_pending_actions SET status = 'approved'
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [req.params.id],
    );
    if (decided.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This action has already been decided." });
    }
    await client.query("COMMIT");
    res.json({ action: decided.rows[0], target: targetResult.rows[0], message: "Action approved." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

router.post("/:id/decline", async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: "id must be a positive integer." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const actionResult = await client.query(
      "SELECT * FROM talentflow_pending_actions WHERE id = $1 FOR UPDATE",
      [req.params.id],
    );
    if (actionResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Approval action not found." });
    }
    if (actionResult.rows[0].status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This action has already been decided." });
    }
    const declined = await client.query(
      `UPDATE talentflow_pending_actions SET status = 'declined'
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [req.params.id],
    );
    if (declined.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This action has already been decided." });
    }
    await client.query("COMMIT");
    res.json({ action: declined.rows[0], message: "Action declined." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

module.exports = router;
