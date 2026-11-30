-- Operator-issued test access. Never represents a Stripe invoice or real payment.
-- No public API can create grants; expiry is bounded by the verified test subscription.
CREATE TABLE IF NOT EXISTS account_membership_grants (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES account_users(id),
 source TEXT NOT NULL CHECK(source='verified-test-subscription'),
 source_reference TEXT NOT NULL UNIQUE,
 expires INTEGER NOT NULL,
 revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)),
 created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS membership_grant_owner ON account_membership_grants(user_id,expires);
