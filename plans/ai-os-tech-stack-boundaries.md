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
| 4 | DeepSeek Harness — second UI layer | Rented (MIT) | A **bundle**: `dsh.bundle` in `package.json`, stacked into a profile | `$DSH_HOME/profiles/`, `cordis.patch.yml` |
| 5 | Cloudflare OS — substrate *and* app | Rented | **Gatekeepers** (separate Workers), **blueprints** (packaged apps), the RPC API | `workshop-shared/src/gatekeeper.ts`, `bundled-blueprints/blueprints/workspace-*`, `workshop-shared/src/api.ts` |
| 6 | AI OS Desktop + Apps API | **Ours** | Everything above it, through each layer's own seam | New packages. This is the only place we write product code |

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
