CREATE TABLE IF NOT EXISTS account_countries (
 user_id TEXT PRIMARY KEY REFERENCES account_users(id),
 country TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('registration','first-observed')),
 created INTEGER NOT NULL
);
