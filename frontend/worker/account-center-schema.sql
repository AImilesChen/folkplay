CREATE TABLE IF NOT EXISTS coin_activity (
 user_id TEXT NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
 operation TEXT NOT NULL,
 kind TEXT NOT NULL,
 delta_coins INTEGER NOT NULL,
 coins_after INTEGER NOT NULL CHECK(coins_after >= 0),
 created INTEGER NOT NULL,
 PRIMARY KEY(user_id,operation)
);
CREATE INDEX IF NOT EXISTS coin_activity_recent ON coin_activity(user_id,created DESC);
