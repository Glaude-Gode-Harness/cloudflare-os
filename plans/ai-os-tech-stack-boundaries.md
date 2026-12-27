# Tech stack and boundaries

Status: proposed. Defines where our technology begins and ends, and where each seam physically
exists, from the two upstream APIs rather than from preference.

## The rule

> **Configure where an API exists. Build where it doesn't. Never patch a core that publishes one.**

A boundary is not a policy statement — it is a file. If the seam has a path, an interface and a
format, we use it. If it doesn't, we either build the layer or we don't build it at all.

## The six layers, and where each seam lives

| # | Layer | Owner | The seam we use | Where it exists |
|---|---|---|---|---|
| 1 | Cloudflare base — Workers, Durable Objects, D1, runtime | Rented | Bindings, declared per Worker | `cloudflare.config.ts` → generated `wrangler.jsonc` |
| 2 | Stripe — licensing and subscriptions | Rented | Products, Prices, Entitlements, webhooks | `stripe_*` tables in the billing DB; one webhook Worker |
| 3 | Cloudflare identity — login and security | Rented | Access policy on the router Worker, then the OS's own auth | `packages/workshop-backend/src/auth/config.ts`, `docs/oauth-signin.md` |
| 4 | DeepSeek Harness — second UI layer **and the desktop shell** | Rented (MIT) | A **bundle**: `dsh.bundle` in `package.json`, stacked into a profile. Its Electron app owns `$DSH_HOME/profiles/desktop` | `$DSH_HOME/profiles/`, `cordis.patch.yml` |
| 5 | Cloudflare OS — workspace host, run as an app | Rented (Apache-2.0) | **Gatekeepers** (separate Workers), **blueprints** (packaged apps), the RPC API | `workshop-shared/src/gatekeeper.ts`, `bundled-blueprints/blueprints/workspace-*`, `workshop-shared/src/api.ts` |
| 6 | AI OS Desktop panels + Apps API | **Ours** | DSH plugins for the panels; our MCP servers for intelligence | New packages. The only place we write product code |

**Correction to an earlier assumption: the desktop shell is rented, not owned.** Cloudflare OS has
no desktop application — no `apps/` directory, no Electron or Tauri dependency anywhere in the
workspace; it is browser-only, a router Worker plus the `workshop-frontend` SPA. DeepSeek Harness
ships one, and its architecture doc states the Electron application "ships its exact dsh production
runtime in signed resources and owns the reserved `$DSH_HOME/profiles/desktop`."

So the shell comes from DSH, and that is not a compromise — it is the only one of the two that has a
shell at all. Which leaves **one owned layer, not two**: the panels and the Apps API. Everything
else is rented, including the window the product lives in.

## Supervision: Gatekeeper and Watchdog are different jobs

The two get conflated. They answer different questions, and collapsing them is how supervision
fails.

| | **Gatekeeper** | **Watchdog** |
|---|---|---|
| Question | *May you?* | *What are you doing?* |
| Object | Resources — accounts, repos, files, actions | Agents — behaviour, direction, tempo |
| Function | Access control: grants, scopes, approvals | Behaviour control: pause, steer, stop, protect the machine |
| Boundary it enforces | **Capability** | **Progress** |
| Where it lives | A separate Worker per integration | A plugin in the host shell |

An access list cannot notice an agent going in circles. A supervisor cannot enumerate every resource
an agent might reach. You need both, and they belong in different layers.

**The placement rule: the supervisor must live above what it supervises.** The Watchdog runs in the
host shell, not inside the tenant. If it lived inside Cloudflare OS, an agent that confused or
escaped its workspace would be supervised by something it can reach. Because the Watchdog is a host
plugin, it sits above every tenant — Cloudflare OS included — and can pause, steer or kill them
without their cooperation.

That is the same principle as the audit rule from the concern-economics work: **the thing being
watched must not hold authority over the watcher.**

It also completes the mapping to the three controllable dimensions:

| Dimension | Controlled by |
|---|---|
| **Visibility** | Context assembly — what the agent is told |
| **Capability** | **Gatekeeper** — what the agent can reach |
| **Progress** | **Watchdog** — whether the agent may continue |

## Where Cloudflare OS runs — and why Windows is the interesting case

Because Cloudflare OS is a **tenant** and not the shell, its location is a configuration rather than
an architectural decision. The desktop points at it either way, and the same panels sit on top.

| Tier | Where the tenant runs | Windows | COGS | What it can reach |
|---|---|---|---|---|
| Free / default | The user's Cloudflare account (Workers) | nothing to install | metered usage | everything except the local machine |
| Max / local | `workerd` on the machine | **WSL2** | the customer's electricity | everything, including the local machine |
| Max / local, macOS + Linux | `workerd` natively | n/a | the customer's electricity | as above |

### Windows: WSL2, for two reasons

**1. It preserves the boundary.** Cloudflare OS's local stack assumes POSIX: `scripts/run-local.ts`,
pnpm, git, and literal paths like `/workspace/cloudflare-os` in its own sector specs. Making it run
natively on Windows means path and process patches — upstream kernel work, which our own rule
forbids. WSL2 provides a real Linux host and keeps us out of the kernel. (Native `workerd` on
Windows does exist as a binary, so an upstream Windows path is plausible later. It is not ours to
build.)

**2. It is a better sandbox.** A WSL2 instance can be configured with `[automount] enabled=false`,
so the agent's runtime cannot see the user's Windows files unless a specific path is mounted. That
is exactly the isolation boundary the Watchdog supervises, and it arrives with the topology instead
of being built.

### The economic consequence

The local tier carries **no inference and no hosting on our P&L** — COGS is the customer's
electricity and hardware. It is therefore the highest gross-margin tier we can sell, which is why it
belongs in the plan as a product line rather than as a power-user option.

### The capability consequence, which is the real reason it exists

A cloud-hosted tenant cannot see the user's machine. So **"protect their computer" — the Watchdog's
core job — is only possible in the local topology.** The max tier is not a premium nicety. It is the
only place that promise can be kept.

## No hosting — of the workspace. We operate the gateway.

**We do not host the workspace. We host the gateway.** That distinction is the entire business
model, and I had it wrong in the previous version of this document: I read "no hosting" as "no
server-side presence," and concluded the revenue had to be a non-recurring license with capacity
limits. Wrong scope.

| | Who runs it | What it is |
|---|---|---|
| Workspace — Cloudflare OS, DeepSeek Harness | **The customer** | Their Cloudflare account, or a VM they spin up |
| **Gateway** | **Us** | **The logic**: routing, intelligence, entitlements, metering |

The gateway is the smallest server-side surface that still cannot be forked. It routes model calls,
exposes the intelligence through our MCP servers, decides which capabilities are unlocked, meters
the subscription, and applies the logic — which is the product.

### Why the gateway is both the boundary and the billing point

A capability limit enforced inside software the customer controls is decorative — the same finding
as the Apache-2.0 throttle. A capability limit enforced **at the gateway** is real, because the
customer does not have that code.

So the same component that enforces the boundary meters it. **One component, one chokepoint, one
invoice.** That is why the entitlement story and the revenue story are the same story, and why
neither needs us to run anyone's infrastructure.

### The revenue shape

**A recurring subscription for gateway access, with upsell to unlock the capabilities the logic
binds.**

- **Recurring**, because the gateway is a service the customer reaches every time their agents run.
- **Enforceable**, because it is ours.
- **No workspace hosting**, so no SRE, no tenant support, no infrastructure risk.

And the upsell axis is **capability, not consumption**: a customer upgrades when they need the next
unlocked capability, not because they used more. That is better than metering on both counts — it
scales with the customer's success rather than their usage, and it does not punish them for
succeeding.

### What the gateway must not become

The risk is scope creep: a gateway that starts storing customer data, proxying their files, or
holding their credentials quietly becomes the hosting business under another name, with the same
fixed cost and the same on-call.

Hard rules, so the boundary holds:

- **No customer data at rest** beyond entitlement state.
- **Inference is routed, not stored.**
- **Credentials stay in the customer's account.**
- If a feature needs to hold their data, it belongs in the workspace — not the gateway.

### The COGS line

The gateway's own compute, payment fees, and support. Inference is the customer's, either on their
own account or BYOK. So COGS is small and predictable, which is what makes a 50% gross margin
achievable *and* recurring at the same time.

### One design constraint the promise forces

The local tier promises offline, local-only operation. **A gateway that must be reachable for the
product to work breaks that promise.** So offline operation runs on a signed, offline-verifiable
entitlement that carries an expiry, and the gateway is required only for the capabilities that are
inherently online — routing, intelligence, marketplace. Anything else makes the sovereignty claim
false on the first plane journey.

## The gateway's two jobs: activating tools and models

The gateway activates exactly two resources, and both are the upsell axis:

1. **MCP access** — which servers and tools a subscriber can reach at all.
2. **The MoE pool on Cloudflare** — which models are available, and how a task is routed between
   them. ("MoE" here means a managed pool of specialist models selected per task, not a single
   model's internal architecture.)

Both are capability gates. Neither is a usage meter.

### Activation, not provision — the rule that keeps COGS at zero

**The model runs on the customer's Cloudflare account or their own key. The gateway activates and
routes it; it never pays for the tokens.**

The moment the gateway buys inference and resells it, it becomes an inference reseller: a 0–5.5%
spread, COGS back on our P&L, and metered risk returned to the business we deliberately left. The
boundary is one word — **activate, not provision.**

The free tier falls out of this for nothing. Cloudflare's Workers AI includes **10,000 neurons per
day free per account**. On the customer's account, that is the free tier of our intelligence —
subsidised by Cloudflare rather than by us. Which is the rent-the-substrate rule applied to the
free tier itself: we do not pay for the thing that makes the product free to try.

### Coarse and fine capability boundaries

The gateway and the Gatekeeper both bound capability, at different resolutions — and conflating
them is how a limit ends up in the wrong place:

| | **Gateway** | **Gatekeeper** |
|---|---|---|
| Resolution | **Coarse** | **Fine** |
| Question | Is this capability available to this subscriber at all? | What may this agent reach, specifically? |
| Scope | MCP servers, model pool, tier | One repository, account, file, action |
| Enforced in | **Our code** — the customer does not have it | A separate Worker per integration |
| Sold as | The subscription tier | Bundled with the connection |

**The gateway decides which capabilities exist for you. The Gatekeeper decides which resources they
touch.** One is a subscription decision made in code we own; the other is a capability decision made
in code the customer can inspect. That separation is what lets the coarse gate be commercial and the
fine gate be auditable.

Which completes the three dimensions with three owners:

| Dimension | Owner |
|---|---|
| **Visibility** | Context assembly — the harness |
| **Capability** | **Gateway** (coarse) and **Gatekeeper** (fine) |
| **Progress** | **Watchdog** |

### The MoE is a selector, not an intelligence

Correcting my own description: the MoE is **not an LLM, not an orchestrator, and not a reasoning
layer.** It selects one model for the task and does nothing else.

| Route | Model |
|---|---|
| Fast / cheap cloud | DeepSeek V4 Flash |
| Heavy cloud | DeepSeek V4 Pro |
| Microsoft-side | MAE 2.0 |
| Microsoft-side, fast | MAE 2.0 Flash |
| **Local / offline** | **Qwen, on the user's own hardware** |

That is the whole function: five options, one choice. It does not plan, synthesise, summarise or
decide anything beyond which of those five runs.

**Cloudflare provisions all of it.** We use what they built to deliver it and do not touch
provisioning, quotas or billing for inference. That is the "activate, not provision" rule taken to
its conclusion — we do not even administer it.

Three things follow, and all three are improvements:

**1. The value proposition gets honest and tight.** We are not selling intelligence. We sell two
things: **the right model for the task, chosen for you**, and **a boundary around what it can
reach.** A user with five API keys and no idea which to use is the customer, and that is a real
problem with a real answer.

**2. The local Qwen route is what makes offline real.** The selector can choose a model on the
user's own hardware, so that route needs no gateway and no network. The offline promise is not a
licence artefact — it is a routing decision.

**3. The selection belongs in the receipt.** Because the choice is a routing policy over five
known models rather than an opaque judgement, every dispatch can record *which* model ran and why.
"Why did this cost more than the last one" then has an answer the customer can read — and a
selector is testable in a way a reasoning layer never is: five routes, five tests.

## The two harnesses are opposites, which is why hosting both works

This is the finding that makes the stack coherent rather than convenient.

**Cloudflare OS has a privileged core.** `packages/workshop-backend` and
`packages/workshop-shared/src/api.ts` are the kernel. Its own AGENTS.md holds that code to a higher
bar, reviewers read every line, and its CONTRIBUTING refuses outside contribution. Extension
happens at the edges — a gatekeeper is a separate Worker, a blueprint is a packaged app, and
neither touches the kernel.

**DeepSeek Harness has no privileged core, by design.** From its architecture doc:

> *"Every part of the product is a plugin, including the model adapter, the tool registry, the
> session log, and the agent loop itself… **There is no privileged core to patch:** you extend dsh
> by mounting a plugin beside the others, and registrations are effects that unwind when their
> plugin unloads."*

So the two demand opposite behaviour from us:

| | Cloudflare OS | DeepSeek Harness |
|---|---|---|
| Core | privileged; do not patch | none; replace anything |
| Extend by | separate Worker, packaged blueprint | bundle mounted beside |
| Our seam | gatekeeper contract, blueprint format | `dsh.bundle` + profile row |
| Failure mode | kernel divergence → permanent rebase tax | pre-stable APIs → churn, but no rebase |
| Licence | Apache-2.0, no outside contribution | MIT, plugin ecosystem |

**The desktop sits above both**, so it can depend on the one thing they share — that each can be
launched and composed — and reach everything else through that harness's own declared seam. That is
why hosting both as apps is correct and not merely convenient: we never need a common abstraction,
because we never touch either core.

## The structural oddity worth naming

Cloudflare OS is **both layer 1 and an app**. It is the substrate we host *and* a tenant that
launches inside our desktop after the Cloudflare login.

That is not confusion in the stack; it is the inversion that makes the business possible. As
substrate it gives us a runtime and 1,322 commits of someone else's R&D. As a tenant it can be
replaced, upgraded or swapped without touching our shell. The same product occupies two layers, and
that is exactly why neither harness is load-bearing.

## Boundary violations to fix

1. **Kernel patches in `workshop-backend`.** The disposition ledger stack, the Overseer alarm change
   and others are owned-layer work performed at rented-layer prices. Every kernel commit is a
   rebase cost with no revenue attached. Either extract them as gatekeepers and blueprints, or
   declare them permanently and cost them (chunk C2 in the northstar runbook).
2. **`www-glaudegode/` inside the fork.** A marketing site rebased on every upstream release. It
   belongs in its own Worker.
3. **Any future "small patch" to the kernel.** The rule above exists so this is a decision rather
   than a habit.

## What the API docs publish — and what they don't

This is the part that ties the docs to the boundary. **Documentation is how a boundary becomes
legible**, and it is also how you decide where the boundary is: you cannot write API docs for a
surface you do not own.

**Publish:**

- The **Apps API** — the eight Chat+X surfaces, and how a third-party app is built against them.
- The **blueprint format** — how a packaged app ships, so builders can supply their own.
- The **gatekeeper contract** — how an integration connects, and what it must declare.
- The **bundle format** — how a DeepSeek Harness extension is packaged for the desktop.
- The **claim and receipt shape** — what a finding and a completion look like, because that is the
  trust layer the marketplace rests on.

**Do not publish:**

- Internal D1 schemas and table maps. These are an asset, not a surface. (The earlier docs work
  documented the ten databases; that is internal reference, not the platform API.)

## The correction this settles

"Yes to API docs" and "here is the tech stack, we need a plan" were one instruction, not two. The
stack defines which surface is ours; the docs publish that surface. Writing API docs first is
impossible, because until the boundary is drawn there is no API to document — only an inventory of
things we happen to have built.

The earlier docs site documented the databases, which is an internal asset. What was asked for is
the surface a builder plugs into: the Apps API, the blueprint format, the gatekeeper contract and
the bundle format. That is a different document, and this is the boundary it publishes.
