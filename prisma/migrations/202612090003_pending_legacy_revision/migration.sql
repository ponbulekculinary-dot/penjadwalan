-- Existing pending revisions may retain a previous published snapshot.
-- They must still be reviewable; only a currently finalized schedule is immutable.
CREATE OR REPLACE FUNCTION frame_final_schedule_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(740031);
 IF OLD.status='published' AND OLD.published_json IS NOT NULL THEN RAISE EXCEPTION 'SCHEDULE_FINAL_LOCKED'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
