# Who actually pays for a 60–99% inference saving

_Research brief, captured verbatim._

## Who actually pays for a 60–99% inference saving

**The buyer is real but narrow: an inference-cost cut becomes a signable budget line at roughly $5,000/month of token spend (~$60K/year), and $400/month is not a customer.** At $400/month a 99% saving is worth $4,752/year — less than the engineering time to install the harness — so that buyer's rational move is to do nothing.

### What organisations spend, and how concentrated it is

Enterprise AI deployment spend reached **$176.8B** by September 2026, 5.4x year on year, with $99.5B of it infrastructure including frontier inference ([Menlo Ventures, Nov 2026](https://menlovc.com/perspective/2026-the-state-of-enterprise-ai/)). It is a fat head: Menlo finds average enterprise spend grew **4.7x** against a **2.2x** median, and the three frontier labs took **69%** of deployment dollars ($122.7B) — Anthropic alone 55% of enterprise LLM API spend. Coding is $34.0B of the $77.3B app market.

The real unit of purchase is the engineer's monthly token bill. Uber's CTO reported **$500–$2,000 per engineer per month** across ~5,000 engineers and burned its entire 2026 AI coding budget in four months ([AI Magazine](https://aimagazine.com/news/why-uber-has-already-burned-through-its-ai-budget)). Gartner puts coding bills at **$2,000–$5,000 per developer per month**, extremes at $20,000, heading past average developer salary by 2028 ([Gartner via EasySAM](https://easysam.co.uk/news/ai-coding-agents-could-soon-cost-more-than-the-developers-using-them/)). At firm level, US private firms average **$2,068 of AI spend per employee** ([Atlanta Fed](https://www.atlantafed.org/research-and-data/publications/policy-hub-macroblog/2026/05/06/how-much-firms-spending-on-ai-and-what-will-happen-to-headcounts)) — a 10-person firm's total AI spend is ~$20.7K/year, about $1,700/month, of which inference is a slice.

### Cost is already killing projects

**79%** of firms with 1,000+ employees overran their AI budget in the past 12 months (Sapio/DoiT, n=500, Feb 2026), mean overspend 30.9%; **83%** demand quantifiable ROI within 12 months and 81% are adjusting AI spend now ([DoiT](https://www.doit.com/blog/ai-spending-survey)). Gartner expects 25% of planned 2026 AI budget to slip into 2027 as proofs of concept die ([TNW](https://thenextweb.com/news/microsoft-claude-code-retreat-ai-cost)), and **>40% of agentic projects to be cancelled by end-2027** for cost, value and risk ([Gartner](https://cioaxis.com/industry/gartner-40-of-agentic-ai-projects-could-be-canceled-by-2027)). Microsoft cancelled most internal Claude Code licences in May 2026 — the reason was the bill.

Two things undercut the 99% pitch. Cache reads are already priced ~95% below fresh input ($0.20 vs $4.00/M on Opus 5.5), so much of the saving is the vendor's existing discount. And Databricks published a 90% unit-cost cut from routing, budgets and cache tuning — then gave the tooling away ([case study](https://www.b2bnn.com/2026/08/databricks-cut-ai-coding-costs-by-up-to-90-the-case-study/)).

### Numbers

| Segment | Monthly token bill | Annual | 99% saved/yr | 60% saved/yr | Signable? |
|---|---|---|---|---|---|
| Solo developer | $150 | $1,800 | $1,782 | $1,080 | No |
| 10-person startup, all on agents | $5,000 | $60,000 | $59,400 | $36,000 | Marginal |
| 100-person company | $8,000 | $96,000 | $95,040 | $57,600 | Yes |
| Enterprise, 1,000+ staff | $100,000 | $1.2M | $1.19M | $720K | Yes |
| Uber-class, 5,000 engineers | $2.5M | $30M | $29.7M | $18M | Builds in-house |

Rows 3–4 derived from $2,068/employee with inference at 45–60% of AI spend; rows 2 and 5 from per-engineer token bills.

### The $400/month answer, with arithmetic

$400 × 12 = **$4,800/year**. A 99% cut = $4,752/year ($396/month); a 60% cut = $2,880/year. Adoption is not a toggle: 20 engineer-days at $120/hour loaded = **$19,200 one-time**. Payback is 4 years on the 99% case and 6.7 years on the 60% case — before you charge a subscription. The buyer loses money at a price of zero.

Smallest compelling customer: solve 0.42A ≥ $19,200 (60% saving, 30% of it paid to you, integration included) → A ≥ $45,700/year ≈ **$3,800/month**, rounded to **$5,000/month** for subscription and disruption. That is a 10–25 person engineering org fully on agents, or an AI-native startup where inference is ~20% of revenue. If Gartner's per-developer range is the going rate, a 10-person team is already a $20K–$50K/month account and the floor drops to a 3-person team.

### Could not verify

No published survey states the dollar threshold at which a saving becomes a signed budget line; $5,000/month is my arithmetic on a 12-month payback bar, not a benchmark. No public histogram of inference spend by firm size exists — Menlo's average-vs-median gap and Uber's per-engineer figure are the only anchors. Solo and small-team bills are derived from list prices. Gartner's per-developer figures reach me via trade press, not the primary note. And the premise's own telemetry does not reconcile with list prices: $0.015 for a 650K-token turn implies ~$0.023/M, below the published $0.20/M cache-read rate — either a cheaper model is in play or some tokens are unbilled.

### The one decision this should change

Stop selling to "developers and teams with token spend" and qualify only on $5,000+/month token bills — 25–50 person engineering orgs and inference-heavy AI startups — because below that line the product cannot pay for its own installation.
