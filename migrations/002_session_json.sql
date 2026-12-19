-- postgres.js 4 inferred the target JSONB type and serialized pre-encoded
-- session strings a second time. Only repair matching relay aggregates.
UPDATE sr_sessions
SET state = (state #>> '{}')::jsonb
WHERE CASE WHEN jsonb_typeof(state) = 'string'
  THEN (state #>> '{}')::jsonb ->> 'id' = id::text
  ELSE false END;
