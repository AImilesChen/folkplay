CREATE TABLE IF NOT EXISTS billing_customers (
 user_id TEXT PRIMARY KEY REFERENCES account_users(id), stripe_customer TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS billing_orders (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES account_users(id), product TEXT NOT NULL,
 cents INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'usd', coins INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', stripe_session TEXT UNIQUE, stripe_payment TEXT,
 created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS billing_order_owner ON billing_orders(user_id,created);
CREATE UNIQUE INDEX IF NOT EXISTS billing_one_pending_vip ON billing_orders(user_id) WHERE product='vip-monthly' AND status='pending';
CREATE TABLE IF NOT EXISTS billing_grants (
 order_id TEXT PRIMARY KEY REFERENCES billing_orders(id), user_id TEXT NOT NULL, coins INTEGER NOT NULL, remaining INTEGER NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS billing_events (
 id TEXT PRIMARY KEY, type TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS billing_grants_owner ON billing_grants(user_id,created,order_id);
CREATE TABLE IF NOT EXISTS billing_subscriptions (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES account_users(id), paid_until INTEGER NOT NULL DEFAULT 0,
 cancel_at_period_end INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS billing_invoices (
 id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL, user_id TEXT NOT NULL, paid_until INTEGER NOT NULL,
 refunded INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS billing_refunds (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, coins INTEGER NOT NULL, created INTEGER NOT NULL
);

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
