-- Safe upgrade for databases that already ran pending_actions.sql.
-- This file only updates approval constraints and queues pending applications.
ALTER TABLE talentflow_pending_actions
  DROP CONSTRAINT IF EXISTS talentflow_pending_actions_action_type_check;
ALTER TABLE talentflow_pending_actions
  DROP CONSTRAINT IF EXISTS talentflow_pending_actions_check;
ALTER TABLE talentflow_pending_actions
  ADD CONSTRAINT talentflow_pending_actions_action_type_check
  CHECK (action_type IN ('application_status_change', 'outreach_approval', 'application_review'));
ALTER TABLE talentflow_pending_actions
  ADD CONSTRAINT talentflow_pending_actions_check
  CHECK (
    (action_type = 'application_status_change' AND requested_status IS NOT NULL
      AND requested_status IN ('rejected', 'selected_for_interview'))
    OR (action_type = 'outreach_approval' AND requested_status IS NULL)
    OR (action_type = 'application_review' AND
      (requested_status IS NULL OR requested_status IN ('rejected', 'selected_for_interview')))
  );

INSERT INTO talentflow_pending_actions (action_type, target_id)
SELECT 'application_review', application.id
FROM talentflow_applications AS application
WHERE application.status = 'pending'
  AND NOT EXISTS (
    SELECT 1 FROM talentflow_pending_actions AS pending
    WHERE pending.target_id = application.id AND pending.status = 'pending'
  )
  AND NOT EXISTS (
    SELECT 1 FROM talentflow_pending_actions AS review
    WHERE review.action_type = 'application_review' AND review.target_id = application.id
  );
