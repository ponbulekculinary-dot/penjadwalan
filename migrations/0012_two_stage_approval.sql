ALTER TABLE schedules ADD COLUMN evan_revision_pending INTEGER NOT NULL DEFAULT 0;
INSERT OR IGNORE INTO users(name,schedule_active) VALUES('YUSIFA',0);
DROP TRIGGER schedule_insert_history;
DROP TRIGGER schedule_update_history;
CREATE TRIGGER schedule_insert_history AFTER INSERT ON schedules BEGIN
 INSERT INTO schedule_history(month,revision,actor,action,created,after_json) VALUES(NEW.month,NEW.revision,COALESCE(NEW.updated_by,'SYSTEM'),COALESCE(NEW.action,'generate'),unixepoch()*1000,json_object('status',NEW.status,'draft',json(NEW.draft_json),'published',json(NEW.published_json),'approvalNote',NEW.approval_note)); END;
CREATE TRIGGER schedule_update_history AFTER UPDATE ON schedules BEGIN
 INSERT INTO schedule_history(month,revision,actor,action,created,before_json,after_json) VALUES(NEW.month,NEW.revision,COALESCE(NEW.updated_by,'SYSTEM'),COALESCE(NEW.action,'update'),unixepoch()*1000,json_object('status',OLD.status,'draft',json(OLD.draft_json),'published',json(OLD.published_json),'approvalNote',OLD.approval_note),json_object('status',NEW.status,'draft',json(NEW.draft_json),'published',json(NEW.published_json),'approvalNote',NEW.approval_note)); END;
