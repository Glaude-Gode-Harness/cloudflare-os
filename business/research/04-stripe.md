# Stripe subscription + entitlement model for AI OS

_Research brief, captured verbatim._

# Stripe subscription + entitlement model for AI OS

**Answer.** One Stripe Customer per workspace, one subscription per customer, and exactly one recurring Price on that subscription: a flat, licensed, per-seat price on a tier Product. Integrations (gatekeepers) and app templates (blueprints) are gated by Stripe Entitlements lookup keys, and the authoritative check happens inside the workspace's own Durable Object — never in the UI, never by calling Stripe at request time. Ignore Meters and Metronome for v1.

## Object model

- **Product = tier** (Starter / Pro / Scale). Distinct products, because a pricing-page row must be its own Product and product-attached Features are how Entitlements work ([how products and prices work](https://docs.stripe.com/products-prices/how-products-and-prices-work)).
- **Feature = one capability**, with a stable `lookup_key`: `gk.github`, `gk.d1-readonly`, `bp.inbox-triage`. Attach to products via `POST /v1/products/{id}/features` ([Entitlements](https://docs.stripe.com/billing/entitlements)). This is the payoff: moving an integration between tiers becomes a Stripe call, not a deploy.
- **Price = per-seat monthly + annual**, `recurring.usage_type=licensed`, `quantity` = seats ([per-seat pricing](https://docs.stripe.com/subscriptions/pricing-models/per-seat-pricing)).
- **Flat vs metered: everything flat in v1.** Metered (agent runs, tokens, D1 rows) is a real future need, but Stripe now steers all new usage-based work to Metronome rather than Billing Meters ([how usage-based billing works](https://docs.stripe.com/billing/subscriptions/usage-based/how-it-works)) — and a subscription containing **usage-based items or multiple products cannot be updated in the Customer Portal** ([portal limitations](https://docs.stripe.com/customer-management)). That one limitation forces the single-price rule: it is the only way customers can self-serve seats.

## Entitlement check, end to end

1. Workspace DO creates the Customer, stores `stripe_customer_id`, writes `workspace_id` into Customer metadata.
2. Hosted Checkout, `mode=subscription`, `client_reference_id=workspace_id`, `subscription_data.metadata.workspace_id` ([Checkout subscriptions](https://docs.stripe.com/payments/checkout/build-subscriptions)).
3. One webhook Worker (signature-verified, idempotent on event id) handles `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid|payment_failed`, `entitlements.active_entitlement_summary.updated`. It writes one record into the workspace DO: `{status, features[], seat_limit, past_due_since, current_period_end}`.
4. **Authoritative check = the workspace DO**, at gadget install and on every gatekeeper RPC. Gatekeepers receive a short-lived signed capability from the DO; they never call Stripe.
5. Daily cron calls `GET /v1/entitlements/active_entitlements?customer=` to reconcile drift.

## Lapse ladder

| When | Stripe state | Workspace behaviour |
|---|---|---|
| Day 0 | `past_due` | Full access; banner + portal deep link; Smart Retries run |
| Day 7 | still `past_due` | No new installs, no new gatekeeper connections, no invites; existing gadgets run |
| Day 30 | `canceled` | Suspended: facets stopped, integrations disconnected, data retained, login only to pay |

Set the Dashboard outcome to **cancel** (not "leave past_due"). Drive the day-7 step off `past_due_since` recorded on the first `invoice.payment_failed` ([webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)). Emails: one [Billing Automation](https://docs.stripe.com/billing/automations) on "subscription payment fails" with 7-day delay, then cancel.

| Number | Value | Source |
|---|---|---|
| Smart Retries default | 8 retries / 2 weeks | smart-retries |
| Retry window options | 1wk–2 months | smart-retries |
| Entitlements in webhook summary | 10 max | entitlements |
| Portal subscription items updatable | 1 product, no usage-based | customer-management |
| Portal plan choices per config | 10 | customer-management |
| `incomplete` → expired | 23 hours | webhooks |
| Subscription items | 20 classic / 100 flexible | quantities |

## Minimum v1 vs defer

**Build now:** 3 Products × (monthly, annual) licensed per-seat Prices; ~20 Features; hosted Checkout; one webhook Worker; entitlement record in the DO; Portal with *update quantities* + payment method + cancel; one dunning Automation; daily reconcile.
**Defer:** metered/overage (Metronome), tiered volume pricing, per-seat *user assignment*, multi-currency, trial-offer API, Connect.

## What Entitlements does NOT cover (you build it)

Seat counts — Features are binary, the number lives on `subscription.items[0].quantity`. Numeric limits (max gadgets, runs, tokens). Time-based grace, since revocation only happens at cancellation. Per-workspace overrides/comps and grandfathering. Enforcement itself. And note: **feature changes only reach existing subscriptions at the next billing period**, so a tier reshuffle is never instant.

## Could not verify

Whether `past_due` retains active entitlements (documented revocations are cancellation/auto-cancel only). Any published cap on features per Product. Whether [Managed Payments](https://docs.stripe.com/payments/managed-payments) — attractive for a solo operator carrying VAT in 80+ countries — permits quantity updates, given it already forbids creating subscriptions outside Checkout and attaching invoice items. Metronome pricing.

## The one decision this should change

Ship v1 as a single licensed per-seat Price per tier and put every enforcement in the workspace DO — because the Portal's inability to update multi-product or usage-based subscriptions, not price modelling, is what will actually break self-serve seats.
