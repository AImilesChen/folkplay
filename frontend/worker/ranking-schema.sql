CREATE TABLE IF NOT EXISTS ranking_profiles (
 user_id TEXT PRIMARY KEY REFERENCES account_users(id), public_id TEXT NOT NULL UNIQUE,
 nickname TEXT NOT NULL, nickname_key TEXT NOT NULL UNIQUE, country TEXT NOT NULL,
 avatar TEXT NOT NULL, listed INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS account_countries (
 user_id TEXT PRIMARY KEY REFERENCES account_users(id), country TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN ('registration','first-observed')), created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ranking_rounds (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES account_users(id), kind TEXT NOT NULL CHECK(kind IN ('classic','daily')),
 day TEXT NOT NULL, physics_version TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'prepared',
 first_at INTEGER, deadline INTEGER, throws INTEGER NOT NULL DEFAULT 0,
 score INTEGER NOT NULL DEFAULT 0, hits INTEGER NOT NULL DEFAULT 0, hard_hits INTEGER NOT NULL DEFAULT 0,
 streak INTEGER NOT NULL DEFAULT 0, vendor_hits INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_daily_attempt ON ranking_rounds(user_id,day) WHERE kind='daily' AND first_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS ranking_round_user ON ranking_rounds(user_id,kind,created);
CREATE INDEX IF NOT EXISTS ranking_round_period ON ranking_rounds(kind,day,user_id);
CREATE TABLE IF NOT EXISTS ranking_shots (
 round_id TEXT NOT NULL REFERENCES ranking_rounds(id), shot TEXT NOT NULL, seq INTEGER NOT NULL,
 input TEXT NOT NULL, result TEXT NOT NULL, accepted INTEGER NOT NULL,
 settled INTEGER, points INTEGER NOT NULL DEFAULT 0, hit INTEGER NOT NULL DEFAULT 0, hard_hit INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(round_id,shot), UNIQUE(round_id,seq)
);
