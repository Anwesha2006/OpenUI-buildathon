-- Identity and permanent investigator records, separate from guest saves.
CREATE TABLE IF NOT EXISTS sr_users (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, verified boolean NOT NULL DEFAULT false, image text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sr_auth_sessions (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES sr_users ON DELETE CASCADE,
 token text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, ip text, agent text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sr_auth_by_user ON sr_auth_sessions(user_id);
CREATE TABLE IF NOT EXISTS sr_accounts (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES sr_users ON DELETE CASCADE,
 account_id text NOT NULL, provider text NOT NULL, access_token text, refresh_token text, id_token text,
 access_expires timestamptz, refresh_expires timestamptz, scope text, password text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(provider,account_id)
);
CREATE INDEX IF NOT EXISTS sr_accounts_by_user ON sr_accounts(user_id);
CREATE TABLE IF NOT EXISTS sr_verifications (
 id text PRIMARY KEY, identifier text NOT NULL, value text NOT NULL, expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sr_verification_lookup ON sr_verifications(identifier);
CREATE TABLE IF NOT EXISTS sr_auth_limits (
 id text PRIMARY KEY, key text UNIQUE NOT NULL, count int NOT NULL, last_request bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS sr_profiles (
 user_id text PRIMARY KEY REFERENCES sr_users ON DELETE CASCADE, owner_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 cycle int NOT NULL DEFAULT 1, imported uuid UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sr_rewards (
 owner_id uuid REFERENCES sr_profiles(owner_id) ON DELETE CASCADE, reward text NOT NULL,
 mission uuid UNIQUE NOT NULL, xp int NOT NULL CHECK (xp >= 0), badge text, created_at timestamptz DEFAULT now(),
 PRIMARY KEY(owner_id,reward)
);
CREATE TABLE IF NOT EXISTS sr_campaign (
 owner_id uuid REFERENCES sr_profiles(owner_id) ON DELETE CASCADE, cycle int NOT NULL, chapter int NOT NULL,
 mission uuid UNIQUE NOT NULL REFERENCES sr_sessions, decision text, finding text NOT NULL, ending text,
 PRIMARY KEY (owner_id,cycle,chapter)
);
CREATE UNIQUE INDEX IF NOT EXISTS sr_single_story ON sr_sessions(owner_id)
 WHERE state->>'mode'='story' AND state->>'status' IN ('playing','ready');
CREATE TABLE IF NOT EXISTS sr_sources (
 query text PRIMARY KEY, evidence jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now()
);
