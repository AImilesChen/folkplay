CREATE TABLE IF NOT EXISTS share_cards (
 id TEXT PRIMARY KEY,
 mode TEXT NOT NULL CHECK(mode IN ('classic','clear','shower','magic')),
 score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 1000000),
 image BLOB NOT NULL CHECK(length(image)<=250000),
 width INTEGER NOT NULL,
 height INTEGER NOT NULL,
 created INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 network TEXT
);
CREATE INDEX IF NOT EXISTS share_created ON share_cards(created);
CREATE INDEX IF NOT EXISTS share_expires ON share_cards(expires);
CREATE INDEX IF NOT EXISTS share_network ON share_cards(network,created);
