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

## No hosting: a license, not a SaaS

**Hosting is a solved problem, so it is not ours.** Cloudflare, hyperscalers and VM marketplaces
already do it well. Building it would mean fixed cost, on-call rotation and an SRE function — the
exact opposite of everything the stack is arranged to avoid. And it is not a broken solution in
need of fixing.

What we sell instead:

| Revenue | What it is | Who runs the infrastructure |
|---|---|---|
| **Software license** | The max/local tier, on the customer's compute | The customer |
| **Marketplace commission** | Per active connection, per app sale | The supplier |
| **Agent-assisted onboarding** | The product onboards itself into the customer's Cloudflare account | The customer |

Customer-hosted options: their own Cloudflare account (Workers), or a VM they spin up. **We never
host.** The agents walk a new user through creating the Cloudflare account and deploying, which is
friction removal — the platform strength — rather than a sales motion.

### The consequence for billing: capacity, not usage

**You can only meter what you operate.** No hosting means no request metering. A usage limit
enforced inside software the customer controls is decorative — the same finding as the Apache-2.0
throttle. So the license grants **capacity**: seats, concurrent agents, panels, marketplace rights.
Usage is the customer's business, because the compute and the tokens are theirs.

This also retires the instrumentation gap as an existential item. Cost per accepted dispatch stops
being half of the margin ratio, because we no longer carry the cost of the dispatch.

### Which moves the COGS line — and the real constraint

In a license business, **support is the COGS.** A 50% gross margin means support must stay under
half of revenue, and the only lever is that the product installs itself.

Which it already does. **The rally-stage runbook *is* the installer** — preflight, acquire
repository, install dependencies, boot runtime, verify: five sectors, five gates, agent-executed and
human-stewarded, with a retry cost shown for each. The support-burden risk the analysis flagged as
"free distribution overwhelms the team" is answered by something already built.

### The trade, stated plainly

- **Gross margin goes up** — no hosting, no metered compute, no infrastructure risk.
- **Revenue stops recurring by default.** A license renews or it does not. **Renewal rate becomes
  existential** in a way it never is in SaaS, and it should displace downloads on the metric list.
- **No metered upside.** We give up revenue from a customer's heavy usage — and the risk that comes
  with it. That is the trade, and it is the right way round for one person.

### One design constraint the promise forces

The local tier promises offline, local-only operation. **A license check that phones home breaks
that promise.** So the license must be a signed artefact, verifiable offline, carrying an expiry —
never a call to a licensing server. Anything else makes the sovereignty claim false on the first
plane journey.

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
