const express = require("express");
const { pool } = require("../db/supabase");

function createDeleteHandler(table, cleanup) {
  return async (id) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(`SELECT id FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
      if (existing.rowCount === 0) {
        await client.query("ROLLBACK");
        return false;
      }
      if (cleanup) await cleanup(client, id);
      const result = await client.query(`DELETE FROM ${table} WHERE id = $1 RETURNING id`, [id]);
      await client.query("COMMIT");
      return result.rowCount > 0;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };
}

function createCrudRouter(table, fields, validate, blockedFields = [], options = {}) {
  const router = express.Router();
  const allowedFields = Object.keys(fields);

  function readInput(body, isUpdate) {
    try {
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Request body must be a JSON object.");
      }
      for (const field of blockedFields) {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
          const error = new Error(`${field} can only be changed through recruiter approval.`);
          error.status = 403;
          throw error;
        }
      }
      const data = {};
      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(body, field)) data[field] = body[field];
      }
      if (Object.keys(data).length === 0) throw new Error("Provide at least one allowed field.");
      validate(data, isUpdate);
      return data;
    } catch (error) {
      if (!error.status) error.status = 400;
      throw error;
    }
  }

  function validId(value) {
    return /^\d+$/.test(value) && Number(value) > 0;
  }

  router.get("/", async (req, res, next) => {
    try {
      const result = await pool.query(`SELECT * FROM ${table} ORDER BY id`);
      res.json(result.rows);
    } catch (error) { next(error); }
  });

  router.get("/:id", async (req, res, next) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: "id must be a positive integer." });
    try {
      const result = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [req.params.id]);
      if (result.rowCount === 0) return res.status(404).json({ error: "Record not found." });
      res.json(result.rows[0]);
    } catch (error) { next(error); }
  });

  router.post("/", async (req, res, next) => {
    try {
      const data = readInput(req.body, false);
      if (options.create) {
        const row = await options.create(data);
        return res.status(201).json(row);
      }
      const columns = Object.keys(data);
      const values = columns.map((column) => data[column]);
      const placeholders = values.map((_, index) => `$${index + 1}`);
      const result = await pool.query(
        `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING *`,
        values,
      );
      res.status(201).json(result.rows[0]);
    } catch (error) { next(error); }
  });

  router.put("/:id", async (req, res, next) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: "id must be a positive integer." });
    try {
      const data = readInput(req.body, true);
      const columns = Object.keys(data);
      const assignments = columns.map((column, index) => `${column} = $${index + 1}`);
      if (options.resetOutreachApprovalOnUpdate) assignments.push("outreach_approved = FALSE");
      const values = columns.map((column) => data[column]);
      values.push(req.params.id);
      const result = await pool.query(
        `UPDATE ${table} SET ${assignments.join(", ")} WHERE id = $${values.length} RETURNING *`,
        values,
      );
      if (result.rowCount === 0) return res.status(404).json({ error: "Record not found." });
      res.json(result.rows[0]);
    } catch (error) { next(error); }
  });

  router.delete("/:id", async (req, res, next) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: "id must be a positive integer." });
    try {
      if (options.remove) {
        const deleted = await options.remove(req.params.id);
        if (!deleted) return res.status(404).json({ error: "Record not found." });
        return res.status(204).end();
      }
      const result = await pool.query(`DELETE FROM ${table} WHERE id = $1 RETURNING id`, [req.params.id]);
      if (result.rowCount === 0) return res.status(404).json({ error: "Record not found." });
      res.status(204).end();
    } catch (error) { next(error); }
  });

  return router;
}

function requireText(data, field, isUpdate) {
  if ((Object.prototype.hasOwnProperty.call(data, field) || !isUpdate) &&
      (typeof data[field] !== "string" || data[field].trim() === "")) {
    throw new Error(`${field} must be a non-empty string.`);
  }
}

function validateArray(data, field) {
  if (Object.prototype.hasOwnProperty.call(data, field) &&
      (!Array.isArray(data[field]) || data[field].some((item) => typeof item !== "string"))) {
    throw new Error(`${field} must be an array of strings.`);
  }
}

function validateNonNegativeInteger(data, field) {
  if (Object.prototype.hasOwnProperty.call(data, field) &&
      (!Number.isInteger(data[field]) || data[field] < 0)) {
    throw new Error(`${field} must be a non-negative integer.`);
  }
}

function validatePositiveInteger(data, field) {
  if (!Object.prototype.hasOwnProperty.call(data, field) ||
      !Number.isInteger(data[field]) || data[field] < 1) {
    throw new Error(`${field} must be a positive integer.`);
  }
}

function validateTextFields(data, fields, isUpdate) {
  for (const field of fields) requireText(data, field, isUpdate);
}

module.exports = {
  createCrudRouter,
  createDeleteHandler,
  validateArray,
  validateNonNegativeInteger,
  validatePositiveInteger,
  validateTextFields,
};
