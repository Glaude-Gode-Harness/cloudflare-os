# AI OS — business plan (v1.0)

Supersedes v0.1 (services/vertical). Synthesised from seven research briefs in `business/research/`,
the *Governed Velocity* research paper, and the harness's own production telemetry. Where the
paper and the briefs disagree, the paper wins on economics and the telemetry wins on facts.

## Thesis

**Inference is now too cheap to be a revenue line and too variable to be a cost line.** So: give
the harness away, let the customer bring their own model key, and charge for the runtime — seats,
container size, concurrency. The 30× inference reduction the slicing engine delivers is the reason
to choose this harness over the free upstream fork; it is not the meter.

## What the evidence changed

| Original assumption | Finding | Source |
|---|---|---|
| Host a per-customer instance | Cloudflare is building managed hosting; named Presidio and Happy Cog for customisation | brief 05 |
| Charge for branding | `/admin` already does name, logo, accent, announcements, blueprints, connectors | brief 05 |
| 1,000,000 downloads in month 1 | Off by 26× at best. Ollama's first month: 37,753. Its first 1M month was month nine | brief 06 |
| Charge per request on the LLM | Routing someone else's tokens is a 0–5.5% business; the card fee is 4.4% of a $20 charge | brief 07 |
| Throttle the free tier by container/agent count | Apache-2.0 self-hosted: the limit is a config value the first motivated user deletes and publishes | brief 06 |
| Tokens are 94–99% of cost, so flat pricing dies | True at 70% cache hit and 40k context. Observed: 99.9% hit, 650K context, **$0.0032/request** | telemetry |

## What we sell

**The runtime.** A flat per-seat price that includes a container size and a concurrency allowance.
The customer's model key by default; ours as a paid convenience for people who do not want to
manage one.

**The reason to buy it rather than the free fork** is the slicing engine: the same 650K-token
context costs ~**$0.43** uncached at published rates and ~**$0.015** at the observed 99.9% cache
hit. That ~30× is real, it is architectural, and a customer cannot reproduce it by pasting a key
into upstream. It is the product's one genuine differentiator.

**Not the tokens.** See below.

## Why not per-request tokens

Three independent reasons, and each alone is enough:

1. **The market price for routing tokens is 0–5.5%.** Cloudflare AI Gateway passes provider prices
   through and charges 5% only on credits bought through Unified Billing. Vercel AI Gateway charges
   0%. OpenRouter — a pure reseller — takes 5.5%. The moment a customer can paste their own key,
   your per-request price collapses to a convenience fee.
2. **The payment rail costs more than the spread.** 2.9% + $0.30 on a $20 charge is 4.4%. Metering
   tokens means collecting a fee smaller than the fee you pay to collect it.
3. **The cost distribution is fat-tailed.** One project's week: 1,545 events, 2.46B tokens, $242.34
   — $0.157 average. But 4 events on 2026-12-19 consumed 1.02B tokens and $159.85: 66% of the
   week's cost in 0.26% of its events, at ~$40 each against a $0.16 average. Price on the average
   and the tail eats you; bill the customer on it and their bill becomes as unpredictable as your
   cost.

The paper says the same thing in principle: *"Commercial incentives should reward accepted value,
not token consumption."*

## Pricing

| Component | v1 | Notes |
|---|---|---|
| Seat | $29–39/month | Inside the benchmark band: Notion $20, ChatGPT Business $20, Claude Team $20, Dust €24 |
| Included container | 1 vCPU / 6 GiB | Our cost: ~$91/month at 24×7, ~$9/month at 10% duty |
| Included concurrency | 10 concurrent agents | Market price for the primitive: E2B charges $150/month per 100 sandboxes |
| Model | **BYOK, default** | Inference never touches our P&L |
| Our model key | Optional, hard-capped | Convenience tier; capped, never unlimited |
| Bundled | Backups, audit log, SSO, spend caps, DLP | The things a solo operator cannot self-host well |

**The gate is capability, not a throttle.** Free is the full harness with the slicing engine
disabled — it works, it is just expensive. Paid is the engine enabled, running server-side. You
cannot delete a limit you do not have; you can only fail to reproduce a computation you cannot see.
A config-file throttle on an Apache-2.0 product is decorative, and the first motivated user will
prove it.

## Unit economics

Observed, from the harness's own telemetry (December 2026):

| Measure | Observed |
|---|---|
| Cache hit rate | 99.9% sustained; 99% overall on 342M tokens |
| Context per turn | 650K–720K tokens |
| Cost per request | $0.0032 |
| Cost per billion tokens | $9.34 blended ($9–100 by model mix) |
| 30 days | 43.65B tokens for $407.49 across 126,851 requests |
| One active project | ~$1,000/month at observed rates |

Per paid account at $39 with BYOK:

| Line | Amount |
|---|---|
| Revenue | $39.00 |
| Container + Cloudflare metered | ~$9.00 |
| Payment fee | ~$1.43 |
| **Gross profit** | **~$28.50 (73%)** |

Brief 07's independent estimate: 60–70% gross margin on a $29–39 seat with inference BYOK or hard
capped; 35–45% if generous inference is included. **At 1,000 paying accounts, ~$20k/month gross
profit.** Plan on that, not on downloads.

## Distribution reality

| Metric | Value |
|---|---|
| Realistic month-1 installs | 1,000–10,000; ~40,000 if it front-pages HN and tops r/LocalLLaMA the same day |
| Ollama, first month | 37,753 |
| Ollama, first 1M month | month nine (2,779,062) |
| `create-cloudflare`, monthly | 55,592 |
| `wrangler` vs `create-cloudflare` | 4,824:1 — downloads overstate human initiations by 3–4 orders of magnitude |
| cloudflare-os stars / forks | 12,225 / 1,550 |
| cloudflare-os-starter forks in 4.8 months | 145 (~1.2 attempted deploys per 100 stargazers) |
| Free→paid, Grafana | ~0.05% |
| Free→paid, n8n | ~0.6% |

**The honest funnel.** At 0.6% conversion, 1,000 paying accounts needs ~167,000 installs. At a
realistic 1,000–10,000 installs in month one and compounding, that is a **two-year** target, not a
launch quarter. Year one, from a strong launch: **6–60 paying accounts.**

That is not a reason to stop. It is a reason to price for it, staff for it, and not to spend
against a million.

## What must be true

| Assumption | How to test it | If false |
|---|---|---|
| The 99.9% cache hit survives real workloads | Ship the instrumented free harness; measure hit rate by workload class | The differentiator is not real, and there is no paid product |
| Customers will pay for runtime rather than run it themselves | 10 design-partner conversations before building billing | The business is services, not product |
| BYOK is acceptable to buyers | Ask in the same conversations | We carry inference; margin drops to 35–45% |
| Activation, not installs, tracks revenue | Instrument first-successful-agent-run from day one | Every growth metric is vanity |

## Risks

| Risk | Severity | Response |
|---|---|---|
| **The margin is rented from a provider's cache policy** | High | Cache writes are zero, so the discount is the provider's implicit caching with the provider's TTL and price list. A pricing change moves the whole product. Own the cache: persist and rehydrate prefixes ourselves where possible. |
| **Cloudflare ships the efficiency** | High | They own the runtime and give the base away. Compete on the engine and on the vertical receipts, not on hosting. |
| **Fat-tail cost events** | Medium | Cache expiry on idle projects is the likely cause (hypothesis, unverified). Test whether $40 events correlate with activity gaps; if so, pre-warm on session start. |
| **0.6% conversion** | Medium | 167k installs per 1,000 accounts. Budget for two years. |
| **Founder-shaped services drift** | Medium | The plan is a product plan. If the first revenue is bespoke deployment, say so and price it separately — do not let it become the business. |

## 90 days

1. **Weeks 1–2.** Instrument the free harness: cache-hit distribution, cold-start events,
   first-successful-agent-run. This is the experiment *and* the funnel, and it must ship in the
   free tier.
2. **Weeks 3–5.** Publish the intelligence layer: `docs.glaudegode.com`, `gg-d1`, the docs MCP
   server. First proof the engine is real to a stranger.
3. **Weeks 4–8.** Ten design-partner conversations. Ask three questions: would you pay $39 for
   this runtime, is BYOK acceptable, and what would you need to stop running the free fork.
4. **Weeks 8–12.** Build billing only for what the conversations confirm: seat + container +
   concurrency, BYOK. Stripe: one licensed per-seat Price per tier, entitlement enforced in the
   workspace Durable Object, never in the UI.
5. **Week 12.** Decide: product, or services. Both are fine. Drifting between them is not.

## Open decisions

1. **Product name** — "AI OS", with "compatible with Cloudflare® OS" as the single attributed
   reference. Pending a legal read on the Gatekeeper mark and on `@anthropic-ai/claude-agent-sdk`,
   which routes to Anthropic's Commercial Terms "including when you use it to power products and
   services you make available to your own customers".
2. **Is $39 the number, or is $29 with a tighter container the number?** Both clear 60% margin;
   the difference is who you attract.
3. **Do we carry inference at all?** Every model in this plan says no. The convenience tier is the
   thin end of a wedge that ends in brief 07's 35–45%.

## What this plan refuses

- A hosted tenancy (Cloudflare is building it; the base is free to self-deploy).
- Metering tokens as revenue (0–5.5% spread, below the payment rail).
- A throttle on the free tier (Apache-2.0 self-hosted makes it decorative).
- Kernel patches (gatekeepers, blueprints and deploy config are the extension surfaces).
- A second harness in v1 (DeepSeek Harness is a developer preview; plugins at v1.1).
- An upstream contribution strategy (Cloudflare is not seeking outside contribution).
- Any spend or timeline premised on a million downloads.
