# AI OS — business plan (v0.1)

Status: draft, synthesised from five research briefs in `business/research/`. One brief
(licence/trademark) is still outstanding; the compliance section is marked pending. Everything
else is sourced. Estimates are labelled as estimates.

## The one-paragraph version

AI OS is not a hosting business. Cloudflare is building the managed product in its own
dashboard and has named two partners for customisation, so the two obvious businesses — managed
tenancy, and "we'll customise it for you" — are already taken. What survives is narrow and
unglamorous: **a vertical integration business, deployed into the customer's own Cloudflare
account, sold as a fixed-fee rollout with software attached.** Inference runs on the customer's
own AI Gateway, which is what makes a flat per-seat price survivable at all.

## What changed from the original plan

Worth stating plainly, because the original plan was coherent and one research finding broke it.

| Original assumption | What the research found | Consequence |
|---|---|---|
| Sell a per-customer hosted instance | Cloudflare: "We're working on bringing Cloudflare OS to the Cloudflare dashboard as a fully managed product" | The tenancy is not ours to sell |
| Charge for branding and white-label | The `/admin` surface already does site name, logo, accent colour, announcements, agent instructions, featured blueprints, connector toggles — no redeploy | A "branded instance" fee has nothing behind it |
| We do the customisation | Cloudflare named Presidio and Happy Cog as partners for exactly this; Presidio already sells a "Workforce AI Productivity" line | Customisation alone is a commodity with incumbents |
| Flat per-seat pricing works | Tokens are 94–99% of marginal cost; heavy use at $40/seat is negative margin | Inference must not be ours to carry |

The business plan below is what is left after those four.

## Position

Three facts constrain every option:

1. **The base is free and stays free.** Apache-2.0, no resale restriction, one-click deploy, and
   a starter repo with pinned releases, custom domain, custom gatekeepers and
   `npx cf-os@latest update`. Fourteen gatekeepers ship in the box — GitHub, Google, Slack,
   Notion, Microsoft 365, Confluence, Supabase, PagerDuty, ZoomInfo, Spotify, Home Assistant, X,
   Email, Cloudflare API.
2. **No licence or ecosystem moat.** Unlike n8n, there is no clause barring a competing hosted
   service — and unlike n8n, we cannot become the licensed product, because upstream does not
   accept contributions and owns the roadmap.
3. **Infrastructure is not a cost line.** A 20-seat customer running ~500 gadgets costs roughly
   $5–15/month in Workers, Durable Objects and Dynamic Workers. You cannot build margin on
   infrastructure you do not spend.

## What we actually sell

**The vertical.** Not the workspace — the thing that makes the workspace useful on day one for
one industry. Concretely, three deliverables per customer:

- **Gatekeepers for their systems.** Our MCP servers and integrations, wired to their data. The
  read-only D1 MCP server and docs server already built are the first two of these.
- **A context library and blueprints** for the work they repeat weekly, not a generic template
  pack.
- **A fixed-fee rollout** into their own Cloudflare account, plus ongoing support and upgrade
  handling — the upgrade treadmill we inherit by pinning a fork is a service we can sell,
  because the customer does not want to run it either.

**Not the tenancy.** Their account, their data, their bill. We are the integrator, not the
landlord.

## The wedge is already in the databases

This is the part I would not have seen without reading the schema, and it is the strongest
asset in the plan.

The ten databases describe a product that already exists in data form. `glaude-gode-v2-control`
is an **agent workforce control plane**: `agents`, `agent_seats`, `stints`, `stint_dispatch`,
`goals`, `contracts`, `grants`, `gate_results`, `review_rounds`, `findings`, `prints`,
`paddock_passes`, `dispatch_receipts`, `agent_events`, `task_events`. `race-team-findings` is
its archive. `watchdog-email` and the `watchdog_relay_*` tables are its audit trail.

That is not a generic AI workspace. It is **an auditable AI engineering organisation**: work is
dispatched to agents, gated, reviewed, and receipted, with contracts and grants recording what
each agent was permitted to do.

Nobody else ships that as a data model. Cloudflare OS gives you a workspace where an agent can
build a gadget; it does not give you a gate, a review round, a dispatch receipt, or a grant. The
proposed vertical follows directly:

> **AI engineering teams that can be audited** — sell the control plane, the gates, and the
> watchdog, to organisations that need to prove what their agents did and were allowed to do.

Buyers with that need: regulated engineering orgs, agencies delivering client work with AI, and
anyone whose security team has already asked "who approved this?". That buyer exists, has
budget, and is not served by a free workspace.

## Pricing

A synthesis of three briefs that disagreed.

| Component | Price | Rationale |
|---|---|---|
| Deployment (fixed fee) | $3,500–$15,000 depending on integrations | Pays for front-loaded integration work, which is the only thing here that is genuinely ours |
| Per seat | $40/month, 10-seat minimum | Inside the band buyers already benchmark: Notion $20, ChatGPT Business $20, Claude Team $20, Dust €24, Retool $50 builder / $15 user |
| Inference | **Customer's own AI Gateway and keys** | Not ours to carry. See below. |
| Overage, only if we ever carry inference | Prepaid token top-ups, not metered | A metered subscription item breaks the Customer Portal, so customers could not self-serve seats |

**Why flat per-seat works now, when brief 2 said it could not.** Brief 2 found tokens were
94–99% of marginal cost, and it was right — for a product that pays for inference. Brief 5 found
the answer: route inference through the customer's own AI Gateway, and the cost we carry collapses
to Cloudflare metered services alone.

| | Light | Moderate | Heavy |
|---|---|---|---|
| Our COGS/seat if we carry inference | $7.92 | $31.31 | $98.98 |
| Our COGS/seat with customer inference | ~$0.15 | ~$0.23 | ~$0.49 |
| Margin at $40/seat | ~99% | ~99% | ~99% |

The customer still pays for tokens — just to their provider, on their account, at their
negotiated rate. That is the honest trade: they keep the variable cost and the visibility, we
keep a predictable price and a defensible margin.

**If a customer insists we carry inference** (some will, for simplicity), the only survivable
shape is a per-seat included budget with prepaid top-ups. At a flat $50/seat: light use is ~84%
margin, moderate ~36%, heavy is negative. That is not a business, it is a subsidy with a
dashboard.

## Unit economics

Per seat per month, at a $40 seat price with customer-carried inference:

| Scenario | Our cost | Revenue | Gross margin |
|---|---|---|---|
| 10 light | ~$0.15 | $40 | ~99.6% |
| 50 moderate | ~$0.23 | $40 | ~99.4% |
| 200 heavy | ~$0.49 | $40 | ~98.8% |

Which is almost too clean, and it is worth saying why: **this business has no infrastructure
margin and no software margin. It has services margin.** The money is in the deployment fee and
in the number of customers, not in the spread between cost and price. A plan that shows 99%
gross margin on a $40 seat is really showing that the seat price is payment for support and
upgrades, not for compute.

The two levers that actually move money:

- **Deployment fee × customers per quarter.** At $7,500 average, four customers is $30k.
- **Retention.** At $40/seat and near-zero COGS, a 20-seat customer is $9.6k/year of almost pure
  margin after year one. Churn is the only thing that hurts.

## Model routing is a margin decision

Only relevant if we ever carry inference, but worth recording: DeepSeek V4-Pro off-peak lands at
$2.02/$8.09/$24.27 per seat against $7.77/$31.08/$93.24 for a frontier mid-tier — roughly 4× on
the heaviest scenario. Prompt caching halves per-turn cost; losing it doubles it. If we do carry
tokens, model routing and cache hit rate are worth more than any infrastructure optimisation.

## What we refuse to build

- **A hosted tenancy.** Cloudflare is building it, it is free to self-deploy, and it would put us
  in a price war with a company that owns the runtime.
- **Kernel patches.** Gatekeepers, blueprints and deployment config are the extension surfaces.
  Every kernel change is a permanent rebase tax, and `REVIEW.md` holds that code to a standard a
  small team cannot sustain.
- **A second harness in v1.** DeepSeek Harness is MIT and plugin-friendly, but it is a developer
  preview that promises breaking changes. Plugins at v1.1, not a fork now.
- **An upstream contribution strategy.** Cloudflare's CONTRIBUTING says they are not seeking
  outside contribution. Standing in that queue is not a plan.
- **A free tier.** Cloudflare's free deploy already is one.

## Risks

| Risk | Severity | Why | Response |
|---|---|---|---|
| **Cloudflare ships the vertical too** | High | They shipped 14 gatekeepers and a managed product. The next step is opinionated templates. | Own a vertical they will not: regulated, auditable agent work. Their generic product will not encode a gate or a dispatch receipt. |
| **"It's free, why pay you?"** | High | It is free, and the buyer will say so. | Never sell the software. Sell the integration, the rollout, and the upgrade handling. Have the answer ready in one sentence. |
| **Presidio and Happy Cog** | Medium | Named partners, one already selling Workforce AI Productivity. | They sell horizontal workforce rollout. We sell one vertical with an audit model. Do not compete on breadth. |
| **Fork maintenance** | Medium | Pinning a fork inherits upstream churn with no upstream support. | Sell the upgrade as a service. Keep kernel divergence at zero. |
| **Single-founder concentration** | Medium | Services businesses are founder-shaped. | Productise the deployment: repeatable gatekeepers and blueprints, not bespoke work. |
| **Bundled Claude Agent SDK under commercial terms** | Medium | One dependency in the harness routes to Anthropic's Commercial Terms, "including when you use it to power products and services you make available to your own customers". | Settle before the first invoice. Fallback: ship the harness without the SDK. |
| **`Cloudflare Gatekeeper™` mark vs 22 gatekeeper packages** | Low | The fork ships packages named after a mark Cloudflare lists. | Rename ours; get a one-hour legal read on the rest. |

## 90 days

1. **Weeks 1–2.** Finish the licence/trademark audit and pick the name. Nothing ships under a
   name we cannot own.
2. **Weeks 2–4.** Publish the intelligence layer: `docs.glaudegode.com` live, `gg-d1` and the docs
   MCP server deployed and documented. This is the first sellable integration.
3. **Weeks 3–6.** Build the vertical demo: the control-plane gatekeepers (dispatch, gate, review,
   receipt) over `glaude-gode-v2-control`, with the watchdog as the audit view.
4. **Weeks 6–10.** Two design partners at $2,000 onboarding plus $25/seat for six months,
   converting to list. One vertical, not two.
5. **Weeks 10–13.** Turn the deployment into a repeatable playbook. If it is not repeatable by
   week 13, the wedge is wrong, not the execution.

## Open decisions

1. **Which vertical, exactly?** This plan proposes auditable AI engineering. It is the schema's
   own suggestion, but it is still a choice, and it excludes other buyers.
2. **The product name — resolved to "AI OS",** with "compatible with Cloudflare® OS" as the one
   attributed reference. Outstanding: a legal read on the Gatekeeper mark and the Anthropic SDK.
   "Glaude Gode" becomes the company or the desktop shell, not the platform.
3. **One harness or two in v1.** Recommended: one. This is the biggest scope lever.
4. **Do we ever carry inference?** Recommended: no, except as prepaid top-ups for customers who
   insist. The moment we carry it, the unit economics of brief 2 come back.

## Licence and naming

The short answer, which is better than expected: **sell it closed-source at any price, publishing
nothing.** Apache-2.0 and MIT are permissive, and Apache-2.0 has no network clause — in its
11,358 bytes the words "network", "remote" and "SaaS" appear zero times. That clause is AGPL's
§13, not Apache's. Serving modified code creates no copyleft duty.

**What does bind us:**

- §4(a) give recipients the licence, §4(b) mark modified files with change notices, §4(c) retain
  copyright and attribution notices. §4(d) NOTICE propagation is **not** triggered, because
  `cloudflare-os` ships no NOTICE file.
- Licence text at the fork root and in anything handed to a recipient. A public fork is a
  distribution even with no binary shipped.

**Trademark is the real constraint**, and it is a naming problem, not a licensing one:

- **No Cloudflare mark in the product name.** "AI OS" is clean. "Cloudflare OS for X" is not.
- **"Compatible with Cloudflare® OS"** with a ® and an attribution line at the page foot is their
  approved phrasing. Logos need written permission — drop `logo.svg`.
- **`Cloudflare Gatekeeper™` is a listed mark, and the fork ships 22 `gatekeeper-*` packages.**
  Worth a lawyer's eye; renaming our own gatekeepers is cheap insurance either way.
- No implied endorsement, anywhere.

**The sleeper, and the only item that can stop us charging:** `@anthropic-ai/claude-agent-sdk`
is licensed "SEE LICENSE IN README.md", and that README routes use to Anthropic's Commercial
Terms — "including when you use it to power products and services you make available to your own
customers". Settle this before the first invoice, not after.

Three questions worth one billable hour: (1) can we bundle the Claude Code payload into a paid
product, and if not is "harness without the SDK" the fix; (2) is our landing page's phrasing plus
attribution line sufficient, or do we need permission; (3) does the fork plus an in-app notices
page discharge §4(a)–(c), and do the 22 gatekeeper package names expose us on the Gatekeeper
mark.

## Naming, resolved

**"AI OS" as the product name, with one attributed line: "compatible with Cloudflare® OS."** No
Cloudflare marks in the product, no logo, no "for X" constructions. Pending a legal read on the
Gatekeeper mark and the Anthropic SDK, this is shippable.
