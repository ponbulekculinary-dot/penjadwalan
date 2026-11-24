CREATE TABLE users(name TEXT PRIMARY KEY,password_hash TEXT,schedule_active INTEGER NOT NULL DEFAULT 1 CHECK(schedule_active IN (0,1)));
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,member TEXT NOT NULL REFERENCES users(name),expires BIGINT NOT NULL);
CREATE TABLE availability(id SERIAL PRIMARY KEY,member TEXT NOT NULL REFERENCES users(name),kind TEXT NOT NULL,day TEXT,month TEXT,location TEXT,note TEXT NOT NULL DEFAULT '',created BIGINT NOT NULL,services_json TEXT NOT NULL DEFAULT '[]');
CREATE UNIQUE INDEX availability_month_services ON availability(member,month) WHERE kind='month_services';
CREATE TABLE requests(id SERIAL PRIMARY KEY,member TEXT NOT NULL REFERENCES users(name),day TEXT NOT NULL,location TEXT NOT NULL,service TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',created BIGINT NOT NULL);
CREATE TABLE cash(month TEXT NOT NULL,member TEXT NOT NULL REFERENCES users(name),status TEXT NOT NULL CHECK(status IN ('paid','unpaid')),updated_by TEXT NOT NULL REFERENCES users(name),updated_at BIGINT,PRIMARY KEY(month,member));
CREATE TABLE schedules(month TEXT PRIMARY KEY,draft_json TEXT,published_json TEXT,generated_at BIGINT,published_at BIGINT,revision INTEGER NOT NULL DEFAULT 0,updated_by TEXT,action TEXT,status TEXT NOT NULL DEFAULT 'draft',approval_note TEXT,approved_by TEXT);
CREATE TABLE app_meta(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
INSERT INTO app_meta VALUES('availability_revision',0);
CREATE TABLE schedule_history(id SERIAL PRIMARY KEY,month TEXT NOT NULL,revision INTEGER NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,created BIGINT NOT NULL,before_json TEXT,after_json TEXT NOT NULL,UNIQUE(month,revision));
CREATE INDEX schedule_history_month ON schedule_history(month,revision);
CREATE TABLE schedule_month_locks(month TEXT PRIMARY KEY,created BIGINT NOT NULL);
CREATE TABLE exchange_requests(id SERIAL PRIMARY KEY,member TEXT NOT NULL REFERENCES users(name),day TEXT NOT NULL,note TEXT NOT NULL,created BIGINT NOT NULL);
-- Verified original account IDs. Passwords are never seeded or reset.
INSERT INTO users(name) VALUES ('EMEN'),('DEDY'),('AYU'),('BOWO'),('ANDRE'),('BILLY'),('OWEN'),('MELVERN'),('DAUD'),('EVAN'),('TIMI'),('EVELYN'),('AGUS'),('DEMAS');
CREATE FUNCTION frame_lock_availability() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m TEXT; oldmonth TEXT;
BEGIN
 PERFORM pg_advisory_xact_lock(740031);
 IF current_setting('frame.import',true)='on' THEN IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;
 IF TG_OP<>'INSERT' THEN oldmonth:=COALESCE(NULLIF(to_jsonb(OLD)->>'month',''),substr(to_jsonb(OLD)->>'day',1,7)); END IF;
 IF TG_OP<>'DELETE' THEN m:=COALESCE(NULLIF(to_jsonb(NEW)->>'month',''),substr(to_jsonb(NEW)->>'day',1,7)); END IF;
 IF EXISTS(SELECT 1 FROM schedule_month_locks WHERE month=m OR month=oldmonth) THEN RAISE EXCEPTION 'SCHEDULE_MONTH_LOCKED'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER availability_lock BEFORE INSERT OR UPDATE OR DELETE ON availability FOR EACH ROW EXECUTE FUNCTION frame_lock_availability();
CREATE TRIGGER requests_lock BEFORE INSERT OR UPDATE OR DELETE ON requests FOR EACH ROW EXECUTE FUNCTION frame_lock_availability();
CREATE FUNCTION frame_availability_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF current_setting('frame.import',true) IS DISTINCT FROM 'on' THEN UPDATE app_meta SET value=value+1 WHERE key='availability_revision'; END IF; RETURN NULL; END $$;
CREATE TRIGGER availability_epoch AFTER INSERT OR UPDATE OR DELETE ON availability FOR EACH ROW EXECUTE FUNCTION frame_availability_epoch();
CREATE FUNCTION frame_schedule_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous TEXT;
BEGIN
 PERFORM pg_advisory_xact_lock(740031);
 IF current_setting('frame.import',true)='on' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN previous:=json_build_object('status',OLD.status,'draft',OLD.draft_json::json,'published',OLD.published_json::json)::text; END IF;
 INSERT INTO schedule_history(month,revision,actor,action,created,before_json,after_json) VALUES(NEW.month,NEW.revision,COALESCE(NEW.updated_by,'SYSTEM'),COALESCE(NEW.action,'generate'),(extract(epoch from clock_timestamp())*1000)::bigint,previous,json_build_object('status',NEW.status,'draft',NEW.draft_json::json,'published',NEW.published_json::json)::text);
 IF NEW.draft_json IS NOT NULL THEN INSERT INTO schedule_month_locks VALUES(NEW.month,(extract(epoch from clock_timestamp())*1000)::bigint) ON CONFLICT DO NOTHING; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER schedule_audit AFTER INSERT OR UPDATE ON schedules FOR EACH ROW EXECUTE FUNCTION frame_schedule_audit();
