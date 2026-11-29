# FolkPlay billing handoff

The implementation uses Stripe-hosted Checkout and the Customer Portal, REST API version `2026-11-18.endive`, the existing Google account, and the private `AUTH_DB` D1 database. There is no browser card collection. The user confirmed the Stripe merchant account is based in Hong Kong. Keep USD catalog prices; verify actual Hong Kong account settlement settings and fees rather than using US fee assumptions. This does not itself change the website operator information. Production purchases are disabled until the following configuration and real Stripe test-mode checks are complete.

## Catalog

| Environment variable | Stripe price | Currency | Recurrence | Entitlement |
| --- | --- | --- | --- | --- |
| STRIPE_PRICE_VIP_MONTHLY | 499 cents | USD | Monthly, interval_count=1 | FolkPlay Plus: free daily 50 + 100 extra = 150 coins per claimed UTC day |
| STRIPE_PRICE_COINS_300 | 199 cents | USD | One time | 300 coins |
| STRIPE_PRICE_COINS_900 | 499 cents | USD | One time | 900 coins |
| STRIPE_PRICE_COINS_2000 | 999 cents | USD | One time | 2,000 coins |

Create separate products and prices in Stripe test and live modes. Set tax behavior to exclusive and configure the appropriate product tax classification and Stripe Tax registrations for the actual business. Automatic tax is required in Checkout. Price totals including applicable tax are shown by Stripe before payment. Do not reuse test price IDs with live keys.

Configure the Customer Portal to allow invoice access, payment-method updates, and cancellation **at the end of the paid period**. Do not enable plan switching, arbitrary quantities, coupons, trials or additional catalog products for this first release.

## Server configuration

- `STRIPE_SECRET_KEY`: Stripe server secret; keep in Cloudflare Secrets or an ignored local `.dev.vars`. Never send it in chat or put it in Git.
- `STRIPE_WEBHOOK_SECRET`: signing secret for this environment's webhook endpoint; also a secret.
- `STRIPE_PORTAL_CONFIG` (optional): a dedicated `bpc_` Customer Portal configuration; recommended when the Stripe account is shared with other projects.
- The four `STRIPE_PRICE_*` values above: Price IDs, not Product IDs. Can be Cloudflare variables.
- `BILLING_READY=1`: only after applying `worker/billing-schema.sql` to the matching private account database.
- `STRIPE_MODE=disabled|test|live`: defaults to disabled. Test mode is deliberately refused on `folkplay.org`.

Production webhook URL: `https://folkplay.org/api/billing/webhook`. The signing secret is specific to the endpoint and environment. Subscribe to:

```
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
checkout.session.expired
customer.subscription.updated
customer.subscription.deleted
invoice.paid
invoice.payment_failed
charge.refunded
```

For real Stripe test-mode acceptance, use an isolated preview Worker and isolated AUTH_DB containing test accounts, keys, prices and webhook secret. Never point a test payment environment at the production account database. Local signed webhook fixtures test our code; they do not prove the merchant's actual Stripe setup works.

## API and money movement

- GET `/api/billing/status`: availability, current user's membership and up to 12 own orders; no-store. Guests see no account/order data.
- POST `/api/billing/checkout`: authenticated, same-origin, adult-confirmed user. Body `{product,id}` with stable `buy-<UUID>`. Only the server catalog and configured matching price are accepted. At most five new checkout requests per account/hour. The client retains the original ID after ambiguous failure.
- POST `/api/billing/check-order`: authenticated owner only. Body `{order}`. Fetches the original Stripe session and payment; a success URL alone never awards resources.
- POST `/api/billing/portal`: creates a short-lived portal session only for the logged-in user's Stripe customer.
- POST `/api/billing/webhook`: raw-body HMAC signature, five-minute tolerance, key rotation and matching environment. No session cookie required. Secrets, tokens and complete provider payloads are not logged or stored.

`billing_orders`, `billing_grants`, `billing_events`, `billing_subscriptions`, `billing_invoices` and `billing_refunds` store the minimum reconciliation records. D1 transactional batches update the latest wallet balance and revision; repeated session/event reconciliation cannot re-grant a purchase. Game commands continue to use optimistic revision checks, so a simultaneous purchase cannot be silently overwritten by an old game save.

Guest imports remain one-time promotional play resources. Imported VIP flags and elevated daily grants are stripped. Paid rights are created only by verified Stripe records; imports cannot create purchase ledger entries. The UI shows one combined coin balance. Historical legitimate guest coins are preserved.

FolkPlay Plus: 150 coins per claimed UTC day: the same free 50 plus an extra 100. Upgrade after a free claim grants the remaining 100. Task/share rewards remain available, up to 230 coins per day in total. Historical 100-coin daily grants remain readable and receive only the 50-coin difference under the corrected entitlement. Repeated login/rebuy/renewal on the same day cannot re-grant the daily amount. Missed days do not accumulate. Membership ends according to verified paid invoice periods; a failed renewal does not extend it. Normal cancellation preserves the paid period. This release sells daily coins only; unimplemented booth refreshes, ad removal and cosmetics are not promised.

Coin pack refunds revoke the corresponding proportion of the refunded order’s unspent purchased coins once. Promotional coins are spent first, then paid grants in purchase order; refunds do not remove subsequently earned free rewards. There is no negative balance or automatic deletion of scores/collections. A full VIP invoice refund removes that invoice's paid period. Refunds do not themselves cancel future subscription renewals: support must separately cancel when required by the agreed resolution. Partial VIP refunds require a support-reviewed entitlement decision. The deployed policy must match the actually approved handling before enabling live purchases.

## Acceptance and rollout

1. Run `npm test`, `npm run build:production` and the production HTTP checker.
2. Inspect desktop and narrow mobile pricing pages; test guest login return, disabled availability, order reconciliation and errors.
3. In isolated Stripe test mode, complete card Checkout, return without closing the order, duplicate/delayed signed events, renewal/failure, end-of-period cancellation, full and partial coin refunds, and a full VIP refund. Verify account isolation and real portal settings.
4. Review the actual merchant product eligibility, tax configuration and final purchase/refund wording. This checklist is not a statement of platform approval.
5. Push reviewed source to GitHub before Cloudflare deployment. Apply only the additive billing schema. Keep production `STRIPE_MODE=disabled` until the configured live catalog and test evidence are verified.
6. Enable live mode only with explicit production activation authorization. Do not make a real charge to test.

Rollback: set `STRIPE_MODE=disabled` to stop new checkout creation. Preserve orders and account records; do not drop billing tables. Keep a functioning webhook reconciliation path during an incident rather than discarding paid events. Refund/renewal reconciliation must continue under the appropriate mode once connectivity is restored.

2026-11-29 correction: public membership name is FolkPlay Plus. The stable internal product ID `vip-monthly`, price environment variable, and stored membership fields are retained for order compatibility; they do not represent a second plan. USD 4.99 monthly is unchanged. Production purchases remain disabled.
