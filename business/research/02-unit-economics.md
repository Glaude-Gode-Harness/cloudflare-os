# Cost per active workspace per month

_Research brief, captured verbatim._

# The tokens are the product cost; Cloudflare is a rounding error

**Answer:** Third-party LLM tokens are 94–99% of the marginal cost of an active workspace. Every Cloudflare metered service combined costs **$1.54 per workspace-month at 10 light seats and $97 at 200 heavy seats**; at 200 seats, Cloudflare Access seats alone add **$1,050**. Fully loaded: **$7.92 / $31.31 / $98.98 per seat per month** across the three scenarios.

## Published unit prices (retrieved Dec 2026)

| Item | Rate | Source |
|---|---|---|
| Workers requests / CPU | $0.30/M after 10M/mo; $0.02/M CPU-ms after 30M | https://developers.cloudflare.com/workers/platform/pricing/ |
| DO requests / duration | $0.15/M after 1M; $12.50/M GB-s after 400k (= **$0.0056 per active hour** at 128 MB) | https://developers.cloudflare.com/durable-objects/platform/pricing/ |
| DO SQLite reads / writes / storage | $0.001/M rows · $1.00/M rows · $0.20/GB-mo | same as above |
| D1 reads / writes | $0.001/M · $1.00/M rows | https://developers.cloudflare.com/d1/platform/pricing/ |
| R2 | $0.0185/GB-mo; $4.50/M Class A; $0.36/M Class B (rises from $0.015 on 1 Jan 2027) | https://developers.cloudflare.com/r2/pricing/ |
| Workers AI | $0.011/1,000 neurons (bge-base ≈ $0.067/M tokens; llama-guard-3-8b ≈ $0.484/M in) | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| AI Gateway | Core free; **5% fee** on Unified Billing credits only | https://developers.cloudflare.com/ai-gateway/reference/pricing/ |
| Claude Sonnet 5.6 / gpt-6.2-sol | $2 in / $0.10 cached / $10 out per MTok | https://platform.claude.com/docs/en/about-claude/pricing · https://developers.openai.com/api/docs/pricing |
| DeepSeek V4-Pro (off-peak) | $0.66 / $0.022 / $1.98 | https://api-docs.deepseek.com/quick_start/pricing/ |
| Claude Opus 5.6 | $4 / $0.20 / $20 | Anthropic, as above |
| Cloudflare Access | Free ≤50 users, then **$7/user/mo** | https://www.cloudflare.com/plans/zero-trust-services/ |
| Stripe | 2.9% + $0.30 per charge | https://stripe.com/pricing |

## Assumptions

Per seat per day: **60 / 200 / 600** workspace+gatekeeper requests; **5 / 20 / 60** agent turns. Workspace DO active wall-clock **120 / 300 / 540 h/mo** (light/moderate/heavy). Per turn: 40k input tokens with a 70% prompt-cache hit (12k uncached + 28k cached), 2.5k output; 5,000 DO rows read, 200 written; 2 read-only D1 MCP queries reading 4,000 rows. Storage per workspace: DO SQLite 0.2/2/10 GB, R2 1/10/50 GB. Embeddings 20k tokens/user/day. Gadget facets run inside the workspace DO, so their compute bills as DO duration, not Workers CPU. Figures are **gross of included allowances** (allowances are account-level, so at fleet scale they don't lower per-workspace cost); at 10 seats the whole Cloudflare bill is below the $5 Workers Paid minimum.

## Cost per active workspace per month (USD)

| Line item | (a) 10 light | (b) 50 moderate | (c) 200 heavy |
|---|---|---|---|
| Workers requests + CPU | 0.01 | 0.12 | 1.44 |
| DO requests | 0.00 | 0.04 | 0.54 |
| DO duration | 0.68 | 1.69 | 3.04 |
| DO rows read / written | 0.01 / 0.30 | 0.15 / 6.00 | 1.80 / 72.00 |
| DO storage + D1 + R2 | 0.15 | 1.51 | 10.21 |
| Workers AI | 0.40 | 2.01 | 8.04 |
| **Cloudflare metered subtotal** | **1.54** | **11.53** | **97.07** |
| Cloudflare Access seats | 0 | 0 | 1,050 |
| LLM tokens | 77.70 | 1,554 | 18,648 |
| **Total per workspace** | **79** | **1,566** | **19,795** |
| **Per seat** | **7.92** | **31.31** | **98.98** |

Model choice moves it more than architecture does — per seat, per month:

| Model | (a) light | (b) moderate | (c) heavy |
|---|---|---|---|
| Frontier mid-tier ($2/$10) | $7.77 | $31.08 | $93.24 |
| DeepSeek V4-Pro off-peak | $2.02 | $8.09 | $24.27 |
| Claude Opus 5.6 | $15.54 | $62.16 | $186.48 |

Losing prompt caching doubles the mid-tier per-turn cost ($0.052 → $0.105). Each extra 10k uncached input tokens per turn adds ~$3/seat-month at light use and ~$36 at heavy.

## Gross margin below 70%

COGS includes Stripe (2.9% + $0.30), and a 70% margin implies COGS ≤ 30% of price, so the price floor is (COGS + 0.30) / 0.271:

| Scenario | COGS/seat | Price needed for 70% GM |
|---|---|---|
| 10 light | $7.92 | **$30/seat/mo** |
| 50 moderate | $31.31 | **$117** |
| 200 heavy | $98.98 | **$366** |

At a flat $50/seat: light use ≈ 84% margin, moderate ≈ 36%, heavy is negative. At $20/seat, light use is already ~59%.

## Could not verify

No published figure for cloudflare-os's real DO active-hours per workspace, tokens per agent turn, or DO rows written per turn — the three inputs that swing this model most; these need your own telemetry. Whether Dynamic Worker facets bill as DO duration or separately as Workers CPU is not documented (I assumed the former, which is cheaper). No standalone "Access-only" per-seat SKU found; only the $7/user Cloudflare One tier. Whether a 200-seat customer instance sits in its own Cloudflare account (its own 50 free Access seats) or shares yours changes Access cost by $350/mo. Workers AI guardrails on every turn would add ~$0.001/turn (≈$36/seat-month at heavy) — excluded.

## The one decision this should change

Sell token-metered plans with a hard per-seat budget rather than flat unlimited seats, because no plausible flat price holds 70% margin once a user is moderately active.
