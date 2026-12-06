-- Preserve audit and schedule history when a workspace or schedule is removed.
-- Runtime users cannot delete these records; foreign keys also prevent parent cascades.
ALTER TABLE audit_events
  DROP CONSTRAINT audit_events_workspace_id_fkey,
  ADD CONSTRAINT audit_events_workspace_id_fkey
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT;

ALTER TABLE schedule_events
  DROP CONSTRAINT schedule_event_job_fk,
  ADD CONSTRAINT schedule_event_job_fk
    FOREIGN KEY (workspace_id, schedule_id)
    REFERENCES schedule_jobs(workspace_id, id) ON DELETE RESTRICT;
