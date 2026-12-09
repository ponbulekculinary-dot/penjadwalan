DROP TRIGGER final_schedule_update;
DROP TRIGGER final_schedule_delete;
CREATE TRIGGER final_schedule_update BEFORE UPDATE ON schedules WHEN OLD.status='published' AND OLD.published_json IS NOT NULL BEGIN SELECT RAISE(ABORT,'SCHEDULE_FINAL_LOCKED'); END;
CREATE TRIGGER final_schedule_delete BEFORE DELETE ON schedules WHEN OLD.status='published' AND OLD.published_json IS NOT NULL BEGIN SELECT RAISE(ABORT,'SCHEDULE_FINAL_LOCKED'); END;
