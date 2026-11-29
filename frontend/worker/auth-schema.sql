CREATE TABLE IF NOT EXISTS account_users (
 id TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL,
 progress TEXT, revision INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS account_sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES account_users(id), expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_session_expiry ON account_sessions(expires);
CREATE TABLE IF NOT EXISTS oauth_attempts (
 state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL, nonce TEXT NOT NULL, expires INTEGER NOT NULL, network TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_attempt_expiry ON oauth_attempts(expires);
CREATE INDEX IF NOT EXISTS oauth_attempt_network ON oauth_attempts(network,expires);
