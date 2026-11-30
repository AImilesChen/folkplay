# Online payment testing

The public site's real-money checkout remains closed until live Stripe configuration is approved. Its pricing buttons can link to the separately deployed online sandbox using `BILLING_TEST_CHECKOUT_URL`.

The sandbox runs `worker/payment-sandbox.ts` with `wrangler.payment-sandbox.jsonc`. It accepts only `sk_test_` credentials and `SANDBOX_ONLY=1`, and refuses the production hostname. Its D1 binding is the dedicated `folkplay-payment-sandbox` database, never `folkplay-accounts`. The production Worker never imports the sandbox entry point.

Visitors receive a random sandbox identity in a Secure, HttpOnly, host-only cookie. No Google account or production save is imported. New sessions are limited per hashed network/hour; checkout requests retain the regular per-account rate limit and age confirmation. Test balances, orders and membership stay in this database. Google login is unavailable in the sandbox.

All sandbox responses carry `noindex, nofollow`; robots disallows crawling and no sitemap is published. The page clearly labels test mode, provides Stripe's test card and links back to the live site. Never enter a real card. A successful return reconciles the original Checkout against Stripe; a signed Stripe webhook also processes payment and subscription updates. Both paths retain the existing idempotent grants and invoice verification.

The product selected on the public pricing page continues into test Checkout after the sandbox session and billing status are ready. First-time age confirmation appears in a focused dialog and resumes that purchase immediately after confirmation. Live mode never starts Checkout from a URL parameter. Failed purchases show feedback next to the selected button and as a toast. A new tab resumes the same owner's pending Plus order instead of creating a second subscription order. Test card details are expandable inside pricing, with no banner above navigation.

The sandbox serves its own account, game, collection and ranking pages against its isolated database. Account center and ranking bindings are enabled there so a paid test member can see orders, claim rewards, edit an avatar/profile and equip a Plus frame without entering the live account. Account pages explicitly identify test data. The primary active-membership link opens `/account/#membership`; billing and renewal is a separately named Stripe action whose return URL leads back to that account membership section.

Deploy the schema only to the sandbox binding. Install the real Stripe sandbox key, four sandbox prices and the signing secret of the sandbox webhook as Worker secrets. Never use the local fixture signing secret or publish a mock login/payment handler. Keep generated credentials and release evidence ignored.

To close online testing, remove `BILLING_TEST_CHECKOUT_URL` from production and redeploy, then disable the separate sandbox Worker. This does not modify production balances or existing live payment handling.
