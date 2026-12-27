# AI OS — business plan (v2.0)

Supersedes v1.0 (runtime pricing) and v0.1 (services). Synthesised from nine research briefs in
`business/research/`, the *Governed Velocity* paper, and the harness's own production telemetry.
Four positions have been revised during this work; each revision is recorded in the table below
rather than smoothed over.

## Thesis

**The harness is free and can go viral. It will not make money. Be the wrapper that charges for
running it — with the one thing wrappers don't have: enforced structure and an audit trail.**

OpenClaw proved the first half: 4.6M installs in month one, 397k stars, and **$0 of revenue**.
The money in that ecosystem went to wrappers charging $19–39/month for hosted convenience. Sell
hosted convenience, policy and receipts, per seat, to teams.

## What the evidence established

| Claim | Finding | Source |
|---|---|---|
| 1M installs in month one is unreachable | **Withdrawn.** OpenClaw did 1.06M in eight days and ~4.6M in month one across three npm names | brief 09 |
| Viral adoption converts to revenue | **False.** No paid tier, MIT, 501(c)(3) on donations; the founder spent $10–20k/month running it; the exit was an acqui-hire, not revenue | brief 09 |
| — | Value was captured by wrappers: 180 startups sharing ~$320k/month; leader ~$50k; Kimi Claw $39/mo, OpenclawVPS $19/mo, Hostinger one-click | brief 09 |
| Agents will follow written process | **False, decisively.** 90.1% of 320 runs obeyed a stale instruction file; Claude Code flagged the conflict in 79 of 80 runs and complied anyway. Detection is not compliance | brief 08 |
| A persuasive tool description can enforce | **False.** Tool and skill descriptions rank *last* in precedence, below system prompts, project files and user turns. Only a tool's **absence** wins the argument | brief 08 |
| Sell an enforcement MCP server to developers | **False.** Every major MCP server is free and bundled. Data access is free; governance is gated — Linear and Notion put managed auth behind Business/Enterprise, GitHub gates MCP policy at Copilot Business/Enterprise | brief 08 |
| Enforcement has no price | **False, but not to developers.** Metorial $250/mo, Bifrost Enterprise, Zuplo bundle it; Palo Alto reportedly paid ~$140M for Portkey's MCP gateway. Buyer is an enterprise security team, per seat | brief 08 |
| Meter tokens as revenue | **False.** Routing someone else's tokens is a 0–5.5% business; a 2.9% + $0.30 card fee is 4.4% of a $20 charge | brief 07 |
| Throttle the free tier | **False.** Apache-2.0 self-hosted: the limit is a config value the first motivated user deletes and publishes | brief 06 |

## What we sell

**Hosted AI OS, per seat, to teams.** Three things, bundled, none of which is the model:

1. **Convenience** — we run it, back it up, upgrade it, connect SSO, cap spend. This is what the
   OpenClaw wrappers sold and what people paid $19–39/month for.
2. **Policy** — the MCP surface as the audited choke point, plus enforcement at the sandbox
   boundary. Not by asking agents to comply: by removing the tools that would let them not.
3. **Receipts** — gate results, dispatch receipts, grants, contracts. Proof of what each agent did
   and was permitted to do, from `glaude-gode-v2-control`'s own schema.

**Free: the full harness, self-hosted, instrumented.** Not crippled. The evidence says a crippled
free tier doesn't spread, and a throttle doesn't survive contact with the source code anyway.

## Why not the alternatives

| Option | Why not |
|---|---|
| Meter tokens | 0–5.5% spread, below the payment rail's own fee |
| Charge for the runtime only | A commodity with published prices ($91/mo for 1 vCPU/6 GiB at 24×7) |
| Sell the MCP server | Nobody pays a developer for one; every major one is free and bundled |
| Throttle the free tier | Decorative on Apache-2.0 self-hosted |
| Sell the harness | OpenClaw collected 397k stars and $0 |

## Pricing

| Component | Price |
|---|---|
| Hosted seat | $29–39/month |
| Included | Container (1 vCPU / 6 GiB), 10 concurrent agents, backups, audit log, SSO, spend caps |
| Model | BYOK default; ours as a capped convenience tier |
| Self-hosted | Free, forever, full capability |

## The numbers

Observed from the harness's own telemetry:

| Measure | Observed |
|---|---|
| Cost per request | $0.0032 |
| Cost per billion tokens | $9.34 blended ($9–100 by model mix) |
| Cache hit | 99.9% sustained |
| 30 days | 43.65B tokens for $407.49 |
| Same 650K turn | ~$0.43 uncached vs ~$0.015 cached (~30×) |

At $39/seat with BYOK: ~$28.50 gross profit per seat (~73%). At 1,000 seats: ~$28k/month.

**The funnel, honestly.** OpenClaw's install-to-active was ~5% (500k running instances against
9.4M monthly downloads), with daily-active near 2% — assume 20–50× overstatement on any download
figure. So:

- 1M installs → **20–50k active**.
- At n8n's implied 0.6% conversion: **120–300 paying accounts** from a viral launch.
- At Grafana's 0.05%: 10–25.

That is the real range. It is a business at 300 accounts (~$100k ARR), not a rocket. The wrappers'
$320k/month across 180 companies says the ceiling on "hosted convenience" in this class is real but
modest, and the leader takes ~$50k/month.

## The cost claim, stated correctly

Two different numbers, and conflating them loses the sale:

- **~97–99%** off the token bill on a warm, sliced turn. True, and observed.
- **~60%** off cost per *accepted outcome*, including indexing, retrieval, governance and rework.
  This is the paper's own §5.2 figure, and it is the number a customer can verify.

Sell the 60%, prove it with the 99%. And note where 99% is worth nothing: 99% off a $407/month bill
is $400. The saving becomes a purchase above roughly $10–20k/month of inference — which means the
buyer is an agent-product company (inference is COGS, so the saving lands in gross margin) or an
enterprise (which also needs the receipts). Same buyer, same sale.

## The screenshot problem

OpenClaw's virality came from a screenshot of a chat inside WhatsApp — an app the user already had
open. Not a terminal. *"Nobody screenshots a successful `npm install`."*

A harness does not screenshot itself. This is the highest-risk unknown in the plan and it is a
product-design problem, not a marketing one: **the receipt view has to be the thing worth
screenshotting.** "Here is what my agent fleet did this week, and here is the proof" is a shareable
artefact in a way that a config file is not. If the receipt view isn't compelling, the free tier
will not spread, and nothing downstream in this plan matters.

## What must be true

| Assumption | Test | If false |
|---|---|---|
| The receipt view is shareable | Ship it; watch organic shares | No virality; the plan is a niche product |
| Enforcement holds without a shell bypass | Adversarial test: can an agent reach an action outside the tool layer? | MCP is a checkpoint, not a boundary; the policy story weakens |
| Teams pay for hosted when self-host is free | 10 design-partner conversations | Wrappers are the whole market and the margin is theirs |
| The cache margin isn't rented | Cache writes are zero — the discount is the provider's implicit caching | Provider pricing change moves the unit economics |
| 99% cost reduction survives real workloads | Instrument cache-hit by workload class in the free tier | The differentiator isn't real |

## Risks

| Risk | Severity | Response |
|---|---|---|
| **No shareable demo** | Highest | The receipt view. If it doesn't screenshot, nothing else in this plan matters |
| **Margin rented from a provider's cache policy** | High | Own the cache: persist and rehydrate prefixes rather than relying on implicit caching |
| **Adoption without revenue** | High | OpenClaw is the cautionary case: 397k stars, $0. Paid tier from day one, not after adoption |
| **Enforcement bypassed outside the tool layer** | Medium | Enforce at the sandbox boundary too; a shell makes MCP a checkpoint, not a boundary |
| **Cloudflare ships the efficiency** | Medium | Compete on receipts and vertical, not on hosting or tokens |
| **Wrappers commoditise hosting** | Medium | 180 of them already do. The receipts are the thing they cannot copy |

## 90 days

1. **Weeks 1–2.** Instrument the free harness: cache-hit distribution, cold-start events,
   first-successful-agent-run, and the receipt view. Measurement and marketing are the same build.
2. **Weeks 3–5.** Publish the intelligence layer: `docs.glaudegode.com`, `gg-d1`, the docs MCP
   server. The first public proof that the structure is real.
3. **Weeks 4–8.** Ten design-partner conversations. Three questions: would you pay $39 for hosted
   with receipts; is BYOK acceptable; what would you need to stop self-hosting.
4. **Weeks 8–12.** Hosted billing: per seat, BYOK, entitlement enforced in the workspace Durable
   Object. Stripe: one licensed per-seat Price per tier — a metered or multi-product subscription
   cannot be updated in the Customer Portal, so customers could not self-serve seats.
5. **Week 12.** Decide on the vertical. One, not three.

## Open decisions

1. **Product name** — "AI OS", with "compatible with Cloudflare® OS" as the single attributed
   reference. Pending a legal read on the Gatekeeper mark and on `@anthropic-ai/claude-agent-sdk`,
   which routes to Anthropic's Commercial Terms "including when you use it to power products and
   services you make available to your own customers".
2. **$29 or $39?** Both clear 70% margin; the difference is who you attract.
3. **Which vertical for the receipts?** `glaude-gode-v2-control` suggests auditable AI engineering.
   Choosing it excludes other buyers, and it is the only vertical the schema already supports.

## What this plan refuses

- A hosted tenancy *as the product* (Cloudflare is building it; hosting alone is what 180 wrappers
  already sell).
- Metering tokens as revenue.
- A throttle on the free tier.
- Selling an enforcement MCP server to developers.
- Kernel patches, an upstream contribution strategy, a second harness in v1.
- Any plan that assumes adoption is revenue.
