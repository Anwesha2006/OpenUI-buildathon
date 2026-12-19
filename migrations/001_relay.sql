CREATE TABLE IF NOT EXISTS sr_sessions (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL, request_id uuid NOT NULL,
 revision int NOT NULL, state jsonb NOT NULL, expires_at timestamptz,
 created_at timestamptz DEFAULT now(), UNIQUE(owner_id,request_id)
);
CREATE INDEX IF NOT EXISTS sr_by_owner ON sr_sessions(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS sr_expiry ON sr_sessions(expires_at);
CREATE TABLE IF NOT EXISTS sr_actions (
 session_id uuid REFERENCES sr_sessions ON DELETE CASCADE,
 request_id uuid NOT NULL, result_revision int NOT NULL,
 PRIMARY KEY(session_id,request_id)
);
CREATE TABLE IF NOT EXISTS sr_limits (bucket text PRIMARY KEY, amount bigint NOT NULL, created_at timestamptz DEFAULT now());
