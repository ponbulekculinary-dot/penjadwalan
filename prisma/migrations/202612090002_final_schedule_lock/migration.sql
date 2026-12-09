-- Published schedules are final. Existing history, assignments and credentials are unchanged.
CREATE FUNCTION frame_final_schedule_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(740031);
 IF OLD.published_json IS NOT NULL THEN RAISE EXCEPTION 'SCHEDULE_FINAL_LOCKED'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER final_schedule_lock BEFORE UPDATE OR DELETE ON schedules FOR EACH ROW EXECUTE FUNCTION frame_final_schedule_lock();
