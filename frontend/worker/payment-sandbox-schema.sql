-- Only for the isolated payment sandbox database, never the production account database.
CREATE TABLE IF NOT EXISTS sandbox_visits (network TEXT PRIMARY KEY, count INTEGER NOT NULL);
