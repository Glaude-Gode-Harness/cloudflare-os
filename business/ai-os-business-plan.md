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

## The north star

Targets, not prices. A hypothetical price is a moving target with no correct answer — unfalsifiable,
and impossible for anyone to mentally connect with. These are fixed points to steer toward, and
everything else in this plan is measured against them.

| Target | Value |
|---|---|
| **Gross profit margin** | **50%** |
| Margin improvement | **+15% per year**, from an affordable start |
| Distribution cost | **$0** |
| Marketing cost | **$0** |
| Growth mechanism | **Network effects** |
| Adoption | User growth, measured on activation |

The benchmark checks out: Amazon's gross margin runs ~48–49%, so 50% gross is "where Amazon is at."
The net-versus-gross question I raised was the thing needing correction, not the target.

**These are not five goals. They are one equation, and the two halves do different jobs:**

```
gross margin = 1 − (COGS / revenue)                 ← the target: 50%
net margin   = gross margin − (SG&A / revenue)      ← protected by the $0 targets
```

- **The cost ceiling per dispatch** bounds COGS. At 50% gross, COGS may be at most half of revenue.
- **$0 distribution** (npm, one line) and **$0 marketing** (share rate) hold SG&A near zero, so net
  margin approaches gross margin instead of leaking away in overhead.
- **Network effects** raise revenue per unit of COGS, because a shared blueprint, app or claim
  serves every additional buyer at no added cost.

So the whole pricing model reduces to one inequality:

> **price ≥ 2 × COGS per accepted dispatch**

That holds at any price point, which is why the plan does not need to decide a price. It needs to
hold the inequality while starting as affordable as possible — and affordability is a low multiple,
never a negative margin.

### The rule that makes 50% achievable: fixed cost stays flat

The Amazon lesson is not "spend more." It is **convert fixed cost into variable cost** — service
workers and rental trucks rather than trucks and employees — and **build only what does not
already exist.**

Applied here, three rules:

1. **Do not build what exists.** Cloudflare OS, DeepSeek Harness, Stripe, Cloudflare Access.
2. **Make everything variable.** No sales team, no marketing spend, no distribution cost, no owned
   infrastructure.
3. **Build only what does not exist.** The gate, the receipt, the claim graph, the boundary.

Every line item is either a variable cost or something nobody else has. That is what holds SG&A
near zero as revenue grows — and it is the only reason a 50% gross margin also becomes a high net
margin rather than a number on a slide.

### Why the margin target makes the instrumentation gap existential

A margin is a ratio, and **you cannot manage a ratio with one of its two terms unknown.** COGS per
accepted dispatch is currently unmeasured: the telemetry reports cost per *event*, and an event
aggregates many model calls. Gross margin is *defined* by COGS, so the missing join is not a
reporting nicety — it is half the target. Until it exists, "50% gross" is a slogan.

### One ambiguity worth settling now

"+15% annually" is either **15 percentage points** or **15% relative**:

| Reading | From an affordable start (~23% gross) |
|---|---|
| +15 pp per year | 38% → **53% in two years** |
| +15% relative per year | 26.5 → 30.4 → 35 → 40.2 → 46.3 → **~53% in six years** |

Two years and six years imply very different answers to "how affordable is the affordable start."
Decide which, rather than leaving it to interpretation.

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

## The stack is the capital strategy

Six layers. The question that matters about each is not what it does — it is **who pays to
maintain it.**

| # | Layer | Owner | Cost shape |
|---|---|---|---|
| 1 | Cloudflare base — Workers, Durable Objects, D1, runtime | **Rented** | variable, per usage |
| 2 | Stripe — licensing and subscriptions | **Rented** | ~2.9% variable |
| 3 | Cloudflare identity — login and security | **Rented** | variable, per seat |
| 4 | DeepSeek Harness — second UI layer | **Rented** (MIT) | $0 |
| 5 | AI OS Desktop — the customer-facing shell | **Ours** | fixed — our time |
| 6 | AI OS Apps API — the eight Chat+X surfaces | **Ours** | fixed — our time |

Four rented, two owned. Everything below the surface is somebody else's R&D budget, and every
improvement to it arrives without us paying for it.

### Why that is a capital decision, not a taste decision

Owning layers 1–4 means employing the people who build them: runtime engineers, SREs, security
engineers, payments engineers, auth engineers, model engineers. Fifteen to twenty-five people at
roughly $200k loaded is **$3–5M a year before infrastructure.** A $10M round buys about two years
of that.

Renting them costs ~2.9% on payments and metered usage on everything else, with **zero fixed cost**.
The same functional surface, at roughly a thousandth of the fixed cost.

> The wrong stack here is not an engineering mistake. It is a $10M mistake.

### The two things we own are the two things nobody else has

The desktop shell and the Apps API are the only layers that require building. Both are *surface*:
search, view, open, close, menus, voice, kernel and shell settings, and the eight Chat+X views.
Everything they call — identity, billing, execution, models — is rented.

So the answer to "are we fixing the underlying platform, or adding intelligence?" is neither.
**We add intelligence at the surface and rent the substrate.** Competing on the substrate is the
$10M path. Adding intelligence at the surface is the one-computer path.

### The ingenuity: both harnesses are apps, not dependencies

Cloudflare OS and DeepSeek Harness are both **installed as apps** inside the desktop, after the
Cloudflare login. That inverts the usual dependency, and it is the cleverest structural decision in
the whole design:

- A platform that is a *fork of its supplier* can be killed by the supplier's next release.
- A platform that **hosts** its suppliers cannot. If Cloudflare ships a better harness, that is a
  better app in our desktop. If DeepSeek breaks, we ship the previous version. Neither is
  load-bearing.

That is the platform move made properly: **be the layer others plug into, not the layer that does
the work.** It also retires the "don't bet on either harness" problem — not by picking one, but by
hosting both. A third harness later is just another app.

### The business runs on its own product

Every function this plan needs — market research, business models, documentation, deployment, the
claim graph — was produced by the system being sold. That is not a marketing story; **it is the
SG&A line.**

> **The company is a customer of its own product.**

So SG&A scales with the product's efficiency rather than with headcount. That is the only reason
$0 marketing and $0 distribution are targets rather than wishes, and it is why one person can stand
up the business: the marginal cost of a new business function is approximately the cost of asking
for it.

### The tension this exposes

The stack says rent the substrate. The `cloudflare-os` fork currently patches the kernel — the
disposition ledger stack, the Overseer alarm change, and more. That is **owned-layer work performed
at rented-layer prices**: every kernel commit is a rebase cost with no revenue attached, and it is
the one place this plan contradicts its own stack.

The stack is right. The repo has drifted from it. That is what chunk C2 in the northstar runbook
exists to measure and reduce.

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

## The boundary is the market

**The diagnosis: agents get boundaries in the wrong place.** Put them in prose and they are
ignored — 90.1% of runs obey a stale instruction file. Put them nowhere and you get an unreliable
agent with no market around it. The boundary belongs in the execution environment, where it is
structural rather than advisory — and where it can be sold.

**No boundary, no market.** A market needs a bounded choice set. If an agent can do anything,
there is nothing to buy: no ceiling to reach, no unlock worth paying for. The market is not
created by a product and a sign. It is created by **a limitation that bounds the agent to a
specific environment where it can only see what is possible** — what is not possible is hidden, and
what unlocks the next level is visible.

That is not a metaphor for the pricing page. It is the same object as the enforcement layer.

### The mechanism: three controllable dimensions

From the rally-stage specification, each dimension is independently controlled:

| Dimension | Controlled by | Mechanism |
|---|---|---|
| **Visibility** | Context and pace notes | Each call receives only the current sector's instructions, plus stamped evidence from passed upstream gates |
| **Capability** | Authorized lane and withheld shoulder | Exposed tool count sets the lane width; every out-of-sector capability stays off the road |
| **Progress** | Gate controller and human steward | Pre-checks clear a gate; only an explicit pass stamps evidence and advances the stage |

### Value exists only at the gate

**Progress is not a product line.** Progress is a property of the runbook that produces an
outcome. Selling progress with no attachment to an outcome is a human hamster wheel: a
subscription to motion, where the customer pays indefinitely and never arrives.

**Value is created only at a gate**, because a gate is the only point at which something exists
that did not exist before — a validated preflight, an acquired repo, a booted runtime. Between
gates there is motion, and motion is not a deliverable. Nobody can consume a step.

So of the three dimensions, two monetise and one competes:

| Dimension | Commercial role | Why |
|---|---|---|
| **Visibility** | **Sells reach** | You cannot produce an outcome whose evidence you cannot see |
| **Capability** | **Sells ability** | You cannot produce an outcome whose tools you do not have |
| **Progress** | **Competes — never sold** | Speed is a property of the offer, not a SKU. Charging for it is charging for the wheel |

Speed is given away because speed is what makes the outcome more attractive. Reach and ability are
sold because they are what make the outcome possible at all. **Charge for arrival, compete on
cadence.**

That is also the failure mode of most "AI productivity" products: they meter activity — messages,
runs, agents, tokens — because activity is easy to count and arrival is hard to define. A meter on
activity is a hamster wheel with a dashboard.

### The runbook is a sequence of outcomes, not a sequence of steps

Each sector's gate certifies an **outcome**, not progress toward one. The five sectors are five
deliverables: host runtime validated, repository acquired, dependencies installed, runtime booted,
instance verified. Selling "sector 3" means selling outcome 3 — a thing the customer now has.

That is what makes the free tier a market rather than a demo. Free completes **outcome one,
end-to-end** — narrow and complete, not 20% of everything — and the shoulder shows outcome two as
visible and locked. The customer is not buying acceleration toward a vague goal. They are buying
the next thing that will exist.

### Why this is not the decorative throttle

A config limit on an Apache-2.0 self-hosted product is deleted by the first motivated user, and
they publish the patch. **A tool that was never exposed cannot be called by any client**, because
the capability is composed server-side. The gate is capability, not permission — which is the only
gate that survives someone reading the source.

### The stamping rule

Even though progress is not sold, the controller will sometimes clear a gate without a human. The
receipt must always say so: every receipt records `stampedBy`, every ledger entry records `actor`.
A receipt may never claim stewardship it did not have. That is what keeps the guarantee — *one
price per completed dispatch, free if the gate later invalidates it* — worth anything, and it costs
nothing to honour because the spec already carries both fields.

## Platform economics: where the strength is

**Not price.** A platform that competes on price has already lost, because price is the one axis any
competitor can match and any buyer can measure. Four sources of strength instead:

1. **Leverage** — the platform does not do the work, it multiplies the work of participants. A
   builder who ships an app serves every buyer without adding cost to us.
2. **Friction removal** — the platform's job is to lower the cost of participating. This is why the
   free download is correct: it *is* the friction-removal mechanism.
3. **Business efficiency** — the logic layer makes each participant's business more efficient. That
   logic is the product, not a feature of the software.
4. **Risk and responsibility** — the hardest and most valuable. A platform is a risk-allocation
   mechanism before it is a price mechanism: who bears the cost when work fails, who is responsible
   when it is wrong.

### The guarantee is risk transfer, not pricing

*One price per completed dispatch, free if the gate later invalidates it* is not a discount and not
a price point. It **moves the risk of non-delivery from the buyer to the operator.** That is what a
buyer pays margin for, and it is credible only because the gate defines "completed" and the receipt
proves it.

Which resolves an axis confusion that ran through this whole plan:

| Axis | Question it answers | Our answer |
|---|---|---|
| **Value logic** | Why is this worth paying for? | Risk transfer, leverage, efficiency |
| **Scalability** | How does the input side grow? | Free download, one line, no friction |
| **Price** | What does it cost? | Per completed dispatch |

These are three questions, not three plans. The free download does not contradict platform
economics — it is the scalability answer to the platform-economics question. Leverage and friction
removal can be copied by a competitor; **risk allocation cannot, because it requires evidence, and
evidence requires the gate.**

## The measurement instrument

The concern-economics specification turns this plan's two central claims into arithmetic — that
value exists only at a gate, and that the guarantee is enforceable. Four things it settles:

**It forbids double counting.** Each stage holds at most one valid local unit per track; a return
or reopen removes prior credit; repeated acceptance replaces rather than multiplies; no agent may
award its own benefit. Progress cannot be farmed. That is the anti-hamster-wheel mechanism, in
code rather than in prose.

**It books risk exactly once.** A track opens with zero output, zero benefit, zero realised loss
and a documented opening forecast `R0`. The endpoint is `N = V − ΣC − A − R`, and
`ΣΔN = N + R0` when every input is known. Never credit `R0` twice. That identity *is* the
risk-transfer product: the opening forecast is the risk being moved, and it is booked once.

**It meters at boundaries, not tokens.** Tokens appear in exactly one place — inside `C_i`, as
"model input/output" alongside tool calls, D1 usage, review labour, failed attempts and recovery.
The spec's own instruction is to "emit work on metered boundaries and decisions, coalescing
provider usage by immutable receipt." **The meter is the gate; tokens are a cost line.** That
settles the question this plan spent four revisions failing to answer.

**It forbids causal claims without randomisation.** "A forecast change at review is not proof that
review caused a later saving." Gate contribution must be estimated by randomising the optional
intervention while required protections are held fixed. So the plan may not market gate benefits
as causal. The honest claim is the **recorded change**, not the reason for it — and that is a
weaker sentence in a pitch and a much stronger one in a procurement review.

### The primitive generalises

Two independent instantiations now exist: the five-sector rally stage, and the eight-stage concern
ledger. Both implement the same structure — bounded visibility, bounded capability, one unit per
gate, evidence stamped by someone other than the agent. **One is a demo. Two is a primitive**, and
a primitive is what you can build every app from.

### The two efficiency metrics we actually sell

Both come from the spec, and both are "improving the efficiency of the business" expressed as a
number:

- **Stage efficiency** = `ΣΔU / ΣC` — verified units per dollar spent.
- **Customer efficiency** = `Q_last / ΣC` — accepted output per dollar spent.

Everything else in the plan is a way of moving one of those two.

## What the system produces: verified market intelligence

The demonstration is not that the system can build an app. It is that **five public surfaces were
produced by the system** — the research site, the market case study, the product site and the
vertical deployments — from problem identification and market review. The output of this platform
is not software. It is **findings**.

A finding has a shape, and the shape is what makes it sellable: a claim graph where every claim
carries its source, version, locator, checked date, evidence quality, status (supported,
contradicted, unresolved, stale) and reviewer. Conflicting claims remain separate until
adjudicated. Prose is the customer-facing artefact; the graph is the authoritative state. The agent
cannot redefine success because it delivered a plausible document.

**The economic value is the cost of the wrong problem.** A business model pointed at the wrong
market costs the whole build, not a fraction of it. A finding that prevents that spend is worth the
avoided cost — which makes this a risk-transfer product again, on a different axis: the risk being
moved is *misdirected effort*.

**What accrues is the claim graph.** This is a better answer to "what accumulates" than blueprints.
Blueprints compound within one product surface; a claim graph compounds across every domain it is
pointed at, and it makes the next analysis cheaper than the last. It is also the only asset here a
competitor cannot copy by forking the software, because it is the accumulated, adjudicated record
of what turned out to be true.

**The discipline that makes it credible** is the one the analysis document applies to itself: every
finding is labelled by evidence class — founder plan, observed screenshot, published research,
calculated illustration, proposed test. A system that can say "this is an assertion and that is a
measurement" is producing truth in the only sense that survives scrutiny.

### The one instrumentation gap

The analysis names the join that would make cost-per-accepted-request computable, and it does not
yet exist: **request ID → approved scope → calls and retries → provider invoice → worker time →
gate → accepted outcome → refund → support time.**

Without it, contribution margin is a sensitivity table rather than a number. Note the trap in the
existing telemetry: break-even at a $49 / 50-request plan is **$0.7706 per accepted request**, while
observed cost is $0.157–$0.335 per *event* — and an event aggregates many model calls, so the two
are not comparable. The gap is not small and it is not closable by assumption.

This is the highest-value instrumentation left, and it is the same join the concern-economics
ledger was built to hold.

## Why not the alternatives

| Option | Why not |
|---|---|
| Meter tokens | 0–5.5% spread, below the payment rail's own fee. Pricing your own execution per request is a different business — see Pricing |
| Charge for the runtime only | A commodity with published prices ($91/mo for 1 vCPU/6 GiB at 24×7) |
| Sell the MCP server | Nobody pays a developer for one; every major one is free and bundled |
| Throttle the free tier | Decorative on Apache-2.0 self-hosted |
| Sell the harness | OpenClaw collected 397k stars and $0 |

## Pricing: request-based

**The billing unit is a request. Not a token.** Humans don't operate on tokens; they operate on
requests, and every consumer-facing AI product already bills that way — Cursor sells 500 fast
requests a month, Zapier sells tasks, Twilio sells messages. Token pricing is unintelligible to a
buyer: you cannot predict what a task will cost, so you cannot decide whether to do it.

This is **not** token resale, and brief 07's objection does not apply to it. That brief killed
selling someone else's tokens at a 0–5.5% spread. Pricing your own execution per request is a
different business — you are selling your compute and your structure, at a price you set.

| Component | Price |
|---|---|
| Hosted seat | $29–39/month |
| **Requests included** | **a monthly allowance per seat** |
| Overage | per-request, published rate |
| Included capacity | 1 vCPU / 6 GiB, 10 concurrent agents, backups, audit log, SSO, spend caps |
| Model | BYOK default; ours as a capped convenience tier |
| Self-hosted | Free, forever, full capability, unmetered |

### The one thing that makes it safe: a cost ceiling per request

A flat price per request is only profitable if the variance *within* a request is bounded. It
currently is not: the fat tail is real. One project's week ran at $0.157 per event on average, but
four events cost $159.85 — ~$40 each, against a $0.16 average. Charge a flat price per request and
those four requests lose more than a hundred normal ones earn.

The fix already exists in the architecture. The paper's §3.3 resource envelope specifies exactly
this: *"Authorized provider classes, cost ceiling, rate and concurrency budget, execution lease and
timeout."* **The per-node cost ceiling is what turns a request into a bounded unit of sale.** A
request that reaches its ceiling pauses for approval or degrades to a cheaper path; it never
silently becomes a $40 request sold for $0.02.

So: the customer buys requests, the harness enforces a ceiling per request, and the token layer
stays entirely behind the interface. Tokens remain a cost input and an internal control — never a
line on an invoice, never a word in the marketing.

### The arithmetic, as a constraint rather than a price list

Observed: **$0.0032 per request** on the 43.65B-token window; **$0.157–$0.335 per event** on the
Team dashboard window. Neither is COGS per accepted dispatch, because an event aggregates many
model calls — that is the instrumentation gap above, and it is the one number that matters.

The constraint, from the north star: **price ≥ 2 × COGS per accepted dispatch.** Starting
affordable means starting near the boundary, not below it. The rule is absolute:

> **Never sell a dispatch below its measured COGS.** Affordability is a low multiple, not a
> negative margin. A product that loses money on its best customers does not become profitable by
> acquiring more of them.

### Name the unit after the schema

The databases already have the word: `stint_dispatch`, `dispatch_receipts`. **Bill in dispatches.**
One dispatch = one unit of work handed to the fleet, which produces a receipt. That gives the
invoice a property no competitor has: **every line maps to a receipt the customer can open.** The
billing unit and the proof unit are the same unit.

### The commitment: price per completed dispatch

Request-based billing is the interface. The *unoccupied position* is one step further: **a
guaranteed price per completed task, with the refund if it doesn't pass.** Brief 10 found nobody
sells that for agent work. The nearest proof it works is Intercom Fin at **$0.99 per resolved
outcome, refunded if the conversation reopens** — same model, different category.

The reason this is available to us and not to a gateway: a guarantee needs two things, and we have
both.

- **A definition of "completed."** The paper's gate — claim, evidence, verdict — is what makes
  completion verifiable rather than asserted.
- **A bound on the cost of getting there.** The §3.3 cost ceiling per node is what makes the price
  of a completed unit knowable in advance.

And a third thing nobody else has: **durable receipts**, so the refund is credible. If a gate
receipt is later invalidated, the lineage shows it and the customer doesn't pay. Intercom can only
refund on a reopened conversation; we can refund on evidence.

So the offer is: *one price per completed dispatch, and if the gate later invalidates it, it's
free.* That is a promise no token vendor can make, because none of them can define "done."

### Marketing frame

Never compare to tokens — it prices you against a metric the buyer doesn't track and can't
interpret. Compare to the thing they already buy: an engineering hour, or a line of a contractor's
invoice. "One dispatch, one price, one receipt" is a sentence a buyer can act on. "99% cheaper than
tokens" is a sentence they have to go and research.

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

## The buyer, qualified

**$400/month is not a customer.** A 99% saving on $400/month is $4,752/year, against ~$19,200 of
integration effort (20 engineer-days at $120/hour loaded). Payback: 4 years at 99%, 6.7 years at
60%. **The buyer loses money at a price of zero.** Their rational move is to do nothing.

| Segment | Monthly token bill | 99% saved/yr | Payback vs $19.2k integration | Signable? |
|---|---|---|---|---|
| Solo developer | $150 | $1,782 | never | No |
| 10-person startup, all on agents | $5,000 | $59,400 | ~4 months | Marginal |
| 100-person company | $8,000 | $95,040 | ~2.5 months | Yes |
| Enterprise, 1,000+ | $100,000 | $1.19M | weeks | Yes |
| Uber-class, 5,000 engineers | $2.5M | $29.7M | builds in-house | No — they build it |

**The qualification line: $5,000/month of token spend** (~$60k/year). That is a 10–25 person
engineering org fully on agents, or an AI-native startup where inference is ~20% of revenue. Below
it, the product cannot pay for its own installation.

**And the pain is live, not hypothetical:**

- **79%** of firms with 1,000+ employees overran their AI budget in the past 12 months; mean
  overspend 30.9%.
- **83%** demand quantifiable ROI within 12 months, and 81% are adjusting AI spend now.
- Gartner expects **>40% of agentic projects to be cancelled by end-2027** for cost, value and risk.
- **Microsoft cancelled most internal Claude Code licences in May 2026. The reason was the bill.**
- Uber's CTO reported $500–$2,000 per engineer per month and burned its entire 2026 AI coding
  budget in four months.

**Which gives the guarantee its real job.** A fixed price per completed dispatch is not only a
pricing model — it *is* the ROI document that 83% of buyers say they need. The price is known
before the work starts, so the budget cannot overrun. That is a procurement answer, not a cost
saving, and it is the one thing a token-based competitor structurally cannot offer.

### What real contracts look like — and the corrected payback

Brief 11 sized the buyer from per-employee AI spend and concluded a four-year payback. That was
the right arithmetic on the wrong unit. The unit is the token contract:

| Segment | Average annual Anthropic contract | Monthly | 60% saved/yr | Payback vs $19.2k |
|---|---|---|---|---|
| SMB, 50–1,000 employees | **$111,364** | ~$9,280 | $66,818 | **~3.4 months** |
| Enterprise, 1,000+ | **$221,684** | ~$18,470 | $133,010 | **~1.7 months** |

So the $5,000/month qualification line is not a narrow niche — it is the *entry* to a segment
whose average deal is 2–4× that. Caveat: those figures are contract value (seats plus metered
tokens), not pure inference, so treat the payback as a range of 2–6 months rather than a point.

Reference rates for the arithmetic: cross-vendor average $2.65/M input and $13.31/M output;
Anthropic list $2/$10 (Sonnet 5.6), $4/$20 (Opus 5.6); market median across OpenRouter models
$0.14–$1.50/M input.

### The benchmark is the discount ceiling, not list price

This is the most useful number in the entire engagement for the sales conversation.

**The best discount an enterprise can negotiate from Anthropic is 30%** — and that requires
roughly $500,000+/year of committed spend. Prepaid and high-volume agreements otherwise land at
10–15%. So:

> A 60% reduction is **twice** the best discount procurement can negotiate, and a 99% reduction is
> **more than three times** it.

That reframes the comparison. The buyer's alternative is not list price — it is their negotiated
rate, which they worked to get and are proud of. The pitch is not "we are cheaper than Anthropic."
It is "**you cannot negotiate your way to this.**" No amount of procurement effort closes a 60–99%
gap when the vendor's own ceiling is 30%.

### The cap cliff — and why the renewal window is the only door

Anthropic enforces hard caps on discounted prepaid tokens: once an enterprise exhausts its
contracted pool, additional usage **immediately reverts to full list price** until a new commitment
is negotiated.

That cliff is the specific pain a fixed price per completed dispatch removes. There is no pool to
exhaust and no reversion, because the price is per completed dispatch and the dispatch has a cost
ceiling behind it.

It also tells us when to sell. **An enterprise that just signed a $500k commitment is the worst
prospect for twelve months** — switching means writing off the commitment, and the sunk cost is
psychologically louder than the saving. The best prospect is:

- approaching renewal, or
- already past its cap and paying list, or
- running a project that has to show ROI inside 12 months and cannot risk a variable bill.

Qualify on renewal date before qualifying on anything else.

### The two motions, and the trap between them

The free viral user and the signable buyer are **different people**. OpenClaw's millions of
installs produced $0; the wrappers' $19–39/month customers were a different population entirely.
Trying to serve both with one motion is how this plan fails.

- **Free tier:** bottom-up adoption. Its success metric is **not downloads** — it is the number of
  active users who sit inside an organisation above the $5,000/month line. A million installs of
  solo hobbyists is a vanity number with a support cost.
- **Paid tier:** the guarantee, sold to orgs that already blew a budget and now have to show ROI.

So the qualifying question on the free tier is not "did you install it" but "what is your monthly
token bill, and who signs it."

### One correction to our own telemetry

Brief 11 flagged that $0.015 for a 650K-token turn implies ~$0.023/M — below the published
$0.20/M cache-read rate — suggesting unbilled tokens. It reconciles: DeepSeek V4-Pro's off-peak
cache read is **$0.022/M**, which gives $0.0143 for 650K. So the 30× is real, and it is a
DeepSeek-rate phenomenon. On a frontier model the same architecture still yields ~20×, but the
absolute saving is measured against a much higher cache-read price.

## Platform economics: the growth model

**Recorded constraint: little to no marketing budget, and no human sales motion.** This is not a
scaling-down of a sales plan; it is a different machine. The growth engine is the network effect,
the only lever is share rate, and the team's focus is the velocity of that loop. A sales call is
what a company with a budget does. A platform acquires its first million users by making each one
worth more than the last.

### What has to accumulate

A network effect requires that **each new user makes the product more valuable to existing users.**
Downloads do not do that. OpenClaw reached 4.6M installs and created no network effect, because a
tool is not a network — nothing one user did made the product better for the next.

So the first question is not "how do we get users" but **"what accrues?"** Three candidates, in
order of strength:

1. **Blueprints** — an indirect effect. Every shared blueprint makes the next user's first hour
   more valuable. This is the WordPress-plugin and Shopify-theme effect, and it is the strongest
   available because it compounds without a central operator.
2. **Receipts and reputation** — a direct effect. A dispatch receipt is evidence; evidence
   accumulates into a track record that has value when hiring, contracting, or proving compliance.
3. **Group context** — the more of a team inside one workspace, the richer the context library and
   the higher the cost of leaving.

If none of these accumulate, there is no platform — only a product, and this section is decoration.

### The hook: the entrepreneur loop

**Download → interactive demo → build your first app → list it on the app market → earn.** The
first app is free, the demo fast-forwards the waiting, and the user leaves the first session as
somebody who owns a product for sale.

This is the strongest thing in the plan, and it is strong for a reason worth being precise about:
it answers *what accrues*. The accumulating asset is not blueprints in the abstract — it is
**apps with receipts**, in a two-sided market where the builder brings the buyer.

- **Supply:** builders list apps. Each listing carries its gate receipts — what it does, what it
  was validated against, what it cost.
- **Demand:** every workspace owner is a potential buyer of an app that already passed a gate.
- **The trust layer:** a marketplace of AI-built apps has an adverse-selection problem — the buyer
  cannot tell a good app from a plausible one. **Receipts solve exactly that.** You cannot get a
  verified listing on Gumroad or in the App Store; you can here.

So the entrepreneur is not a marketing device. The builder *is* the salesperson, which is what you
said, and the receipts are what make the buyer willing to pay them.

**Two economic conditions decide whether it works:**

1. **Market density, not app count.** A market with 1,000 apps and 100 buyers pays nobody. Density
   is why launching per-group matters: a group of 40,000 is a viable market; the internet is not,
   at launch.
2. **Payout is real work.** Paying builders means marketplace-facilitator tax handling, Stripe
   Connect, refunds and disputes. It is not a feature; it is a regulated money flow. Budget for it
   or the market is a leaderboard.

### The loop, and the one number that decides it

**K = i × c**, where *i* is shares sent per user per cycle and *c* is the fraction of shares that
convert into an active user.

- **K > 1:** exponential. The launch matters far less than it looks.
- **K < 1:** decay. No launch budget fixes it, which is why having none is not a disadvantage.

Share rate is therefore not a growth metric among others; it is the only existential one.
Instrument it before anything else in this plan.

**The loop must be a byproduct of use, not an ask.** Every dispatch already produces a receipt.
The receipt is the shareable object — which is why the receipt view is simultaneously the product's
proof and its distribution mechanism. Nothing needs to be "marketed"; something needs to be worth
passing on.

### Built in, not bolted on

Four product requirements that follow directly from the loop:

- **Every receipt has a public, read-only permalink.** No account, no login, no email capture.
- **Every blueprint has one-click "use this"** that works before signup.
- **Invitations are scoped to a group, not to a person** — you invite a team, not an individual.
- **The shared artefact must be useful to someone who never signs up.**

That last rule is the whole game. **Share to non-users.** A share whose value requires an account
converts near zero, and it is the most common way a "viral" product measures viral traffic and
converts none of it.

### Cold start: borrow density, don't manufacture it

Launching into ten existing AI groups totalling 15M+ users is the correct instinct — density
already exists there, and manufacturing density is the expensive way to solve the cold start.

But a group launch produces a **spike, not a network**, unless the group ends up sharing *inside*
the product. So the question to answer for each group is: **what can they do in AI OS that they
cannot do in the group?** The answer has to be: share a blueprint and a receipt set with each
other, in a place the group already trusts. Group → workspace conversion is the critical step, and
it is the metric that tells you whether the group strategy is working.

### Why hosted is where the network lives

This is the economic reason the free/paid split finally coheres.

A self-hosted instance is a **network of one**. Blueprints do not cross instances, receipts are not
comparable, reputation does not accumulate. The network effect is a property of the hosted tier —
which is what makes hosted worth paying for beyond convenience, and what survives someone forking
the code: **they can fork the software, not the network.**

That is a stronger answer than "we run it for you," and it is the one that holds up when a customer
says the base is free.

### Honest risks, stated as economics

| Risk | Why it bites |
|---|---|
| **Multi-homing** | A user can run Cloudflare OS and AI OS side by side. Multi-homing weakens network effects. Single-homing must come from accumulated context and reputation, never from lock-in. |
| **Fragmentation** | Apache-2.0 means forks. A fork that stays outside the network is harmless; a fork that splits shared blueprints destroys the indirect effect. |
| **Congestion** | More users means support load and model contention. Negative network effects are real and arrive before positive ones are visible. |
| **Channel burn** | Automated avatar video into message boards reads as spam if it lands before the product is useful there. You get one pass at ten groups. |
| **Sharing that requires an account** | The most common failure mode: shares that only work for members. Measures traffic, converts nothing. |

### Metrics, in priority order

1. **K (share rate)** — the existential number
2. **Cycle time** — hours from first use to first share
3. **Group → workspace conversion**
4. **Activated users per group** (first successful dispatch)
5. **Downloads** — last, and only as a denominator

Note what is absent: impressions, followers, views. Automated video into YouTube and Facebook buys
attention, and attention is necessary but not sufficient. It does not create a network effect, and
treating it as the growth engine is how a platform plan quietly becomes a content plan.

## The screenshot problem

OpenClaw's virality came from a screenshot of a chat inside WhatsApp — an app the user already had
open. Not a terminal. *"Nobody screenshots a successful `npm install`."*

A harness does not screenshot itself. This is the highest-risk unknown in the plan and it is a
product-design problem, not a marketing one: **the receipt view has to be the thing worth
screenshotting.** "Here is what my agent fleet did this week, and here is the proof" is a shareable
artefact in a way that a config file is not. If the receipt view isn't compelling, the free tier
will not spread, and nothing downstream in this plan matters.

## The moat is the promise, not the price

The uncomfortable finding, and the one that settles where value lives:

- **The architecture is published.** Anthropic's *Code execution with MCP* reports cutting context
  from 150,000 to 2,000 tokens — 98.7% — by presenting tools as code rather than model-visible
  definitions, and Cloudflare published the same idea as Code Mode. Our thesis is the vendor's
  reference architecture.
- **The caching is a free checkbox.** Anthropic, OpenAI, Gemini and DeepSeek all publish
  cached-input discounts of 90–98%, applied with one request field.
- **The cost reduction is given away.** OpenRouter takes a 5.5% purchase fee and passes prices
  through; Vercel and Cloudflare charge no markup; Cloudflare gives caching, rate limiting and
  analytics away free. No gateway publishes a savings percentage, because none of them create one.

What survives is not "we are 99% cheaper." It is:

> **Sustaining a 99.9% cache hit at 650K tokens is a skill, not a SKU — and a skill is only
> sellable as an output. The output is a guaranteed price per completed dispatch.**

Which inverts the earlier framing of the fat tail. The tail is not only a risk to manage; **it is
the product.** A customer's fear is exactly the thing the tail describes — that one task runs away
and costs 250× the average. Bounding it is what the cost ceiling does, and a bound is what a buyer
pays margin for. Nobody buys cheap execution from an unknown; they buy the absence of a surprise.

So: the gate defines "done," the ceiling bounds the cost of "done," the receipt proves it, and the
guarantee is what gets sold. The efficiency is how we can afford to promise it — not what we
advertise.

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

## Outcomes, not progress

A progress plan cannot be assessed, because by construction it defers its claims to unknowns. So
this plan is stated as **outcome conditions**: each one is either met or not, with a probability
attached and the evidence that anchors it.

The probabilities are judgement, anchored to the nine briefs — not data. They are stated so they
can be argued with and revised as measurement arrives.

| # | Outcome | Threshold that defines success | P | Anchor |
|---|---|---|---|---|
| O1 | The demo completes | ≥40% of demo opens finish and build a first app | 60% | Interactive demos are cheap to finish; the drop-off is at download, not inside the demo |
| O2 | The first app is shareable | ≥20% of first-app builders publish a public receipt permalink | 40% | Requires sharing to be one click and useful to a non-user |
| O3 | **The loop turns** | **K ≥ 1.0** (shares/user/cycle × conversion) | **15%** | Most launches never reach K≥1. A shareable artefact plus a group channel is the best available position, and it is still a minority outcome |
| O4 | The market seeds | ≥100 apps listed with receipts within 90 days of launch | 35% | Needs density inside groups; global launch gives none |
| O5 | Builder revenue is real | ≥$10,000 paid out to builders in six months | 20% | Two-sided markets starve on the demand side long before the supply side |
| O6 | The business | ≥100 paying seats (~$3.9k MRR) within 12 months | 50% | Consistent with n8n's 0.6% and a 20–50× download overstatement |
| O7 | **The floor** | ≥10 paying seats and ≥1,000 activated users within 12 months | **85%** | A useful tool with a few paying teams, reachable without any virality at all |

### How to read those together

The plan has a **floor** and an **upside**, and they are not the same bet.

- **O7 is the floor**, and it is likely: a genuinely useful harness, sold to ten teams who found it
  through groups and kept it. No network effect required. ~$4.7k ARR.
- **O3 is the upside**, and it is unlikely: a real network effect with a marketplace on top. If it
  happens, it dwarfs everything else.
- **Expected value = P(O7)×V(O7) + P(O3)×V(O3) + …** — and the plan is designed so that failing O3
  does not kill O7. That is what makes failure genuinely unlikely, rather than declared
  impossible.

**On "failure is not an option":** conviction doesn't exclude failure; structure does. The way to
make failure not an option is to make the floor near-certain and the downside survivable — one
person, no marketing budget, no inventory, no fixed costs beyond a laptop. Then the only thing that
can actually fail is the upside, which is the bet you want to be taking anyway.

**What would move O3 from 15% to something better** — the three things a solo operator cannot
manufacture, from brief 09: a pre-existing audience, a demo that screenshots itself inside an app
the user already has open, and a channel already fighting over the topic. The entrepreneur loop
supplies the second. Groups supply the third. The first is the gap.

**What would move it down:** a share that requires an account, a market with no buyers, or
automated video that burns the group channel before the product is useful there.

## What would have to be true for the upside

| Condition | Status today | Test |
|---|---|---|
| A share is useful to a non-user | Not built | Ship the receipt permalink; measure opens from non-members |
| A group converts into workspaces | Not measured | Group → workspace conversion per channel |
| Builders earn before buyers arrive | Unknown | Seed the first ten listings ourselves; if we can't sell ten, nobody can |
| The gate can't be bought | **Decided — see below** | Audit that no paid path skips validation |
| Payout is compliant | Not started | Marketplace-facilitator decision before the first sale |

### The gate must not be purchasable

The peer review of the demo settled a principle that turns out to be load-bearing for the entire
business model, not just for the demo: **subscription sets a ceiling; validated progress sets a
floor.** A paying user gets throughput, not permission. A Pro subscriber with unvalidated claims
gets Pro capacity and prospect-level restraint.

That is not a nicety. If a paid tier could skip the gate, then "completed" would be purchasable,
and the guarantee — *one price per completed dispatch, free if the gate later invalidates it* —
would be worthless, because the evidence behind it could be bought. **The receipts are the moat
only while the gate is unbuyable.** Any future pricing idea that lets money past the gate is not a
discount, it is the destruction of the product.

The same review makes a related point that matters for the network effect: two customers on
different Cloudflare accounts must still produce **comparable** receipt rows, or the shared
reputation layer stops working across accounts. Whose D1 and R2 hold the record may vary; the shape
of the record may not.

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
