ALTER TABLE schedules ADD COLUMN evan_revision_pending INTEGER NOT NULL DEFAULT 0;
-- New approval-only account, explicitly requested by the owner. Never overwrite an existing password.
INSERT INTO users(name,password_hash,must_change_password,password_version,schedule_active) VALUES('YUSIFA','546b52060b6fdc384af76229254eb2d2:b44e733c8f4f53d8a1f3b700fbe80a3dbdbea90683773a16b7117cd24d363976',true,0,0) ON CONFLICT(name) DO NOTHING;
CREATE OR REPLACE FUNCTION frame_schedule_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous TEXT;
BEGIN
 PERFORM pg_advisory_xact_lock(740031);
 IF current_setting('frame.import',true)='on' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN previous:=json_build_object('status',OLD.status,'draft',OLD.draft_json::json,'published',OLD.published_json::json,'approvalNote',OLD.approval_note)::text; END IF;
 INSERT INTO schedule_history(month,revision,actor,action,created,before_json,after_json) VALUES(NEW.month,NEW.revision,COALESCE(NEW.updated_by,'SYSTEM'),COALESCE(NEW.action,'generate'),(extract(epoch from clock_timestamp())*1000)::bigint,previous,json_build_object('status',NEW.status,'draft',NEW.draft_json::json,'published',NEW.published_json::json,'approvalNote',NEW.approval_note)::text);
 IF NEW.draft_json IS NOT NULL THEN INSERT INTO schedule_month_locks VALUES(NEW.month,(extract(epoch from clock_timestamp())*1000)::bigint) ON CONFLICT DO NOTHING; END IF;
 RETURN NEW;
END $$;
