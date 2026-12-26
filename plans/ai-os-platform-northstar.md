# Plan: AI OS platform — northstar, boundaries, and the repo that holds them

Status: proposed. Nothing here is implemented; chunks are sequenced so each one can start
without waiting on the ones after it.

## Summary

We are standing up AI OS as a product: a per-customer instance of an agent workspace, with
our own integrations, our own apps, and a second agent harness alongside the first.

Today that work lives inside a fork of `cloudflare/cloudflare-os` that has grown real kernel
changes. That is the thing to fix first, because everything else inherits its cost.

The northstar is a **new umbrella repo** that holds the plan, the architecture, and the map of
where every component lives — plus a policy for what we change in each upstream and what we
do not. The umbrella repo owns documents and decisions. Code stays in the repos that ship it.

Three boundaries come out of the research below, and they are the substance of this plan:

1. **We do not patch the kernel.** `packages/workshop-backend` and `packages/workshop-shared`
   are where Cloudflare OS's maintainers read every line and where our rebase cost compounds.
   Our work belongs in gatekeepers, blueprints, and deployment config — the surfaces the
   project actually exposes for extension.
2. **We do not contribute upstream.** Cloudflare's CONTRIBUTING says, in as many words, that
   they are not seeking outside contribution and will close PRs over a dozen lines. "Keeping
   our contributions within sensible boundaries" resolves to: fork, rebrand, extend at the
   seams, and stop there. Trying to upstream is not a strategy, it is a queue.
3. **We do not bet the product on either harness.** Cloudflare OS and DeepSeek Harness are
   both moving fast, and one of them is a developer preview that promises breaking changes.
   The durable asset is the layer both consume: our MCP servers, our data model, our
   gatekeepers. That is what we own, and it is what stays valuable if either harness is
   replaced.

## Scope

**In scope:** the umbrella repo and its contents; the boundary policy; the component map; the
runbook that gets the platform to a deployable v1.

**Out of scope, deliberately:** pricing and go-to-market detail (in the business plan), and
any kernel change. A chunk that turns out to need a kernel change is a chunk that needs to be
redesigned, and the plan says so where that is likely.

## What the research found

Facts, checked rather than assumed:

- **`cloudflare/cloudflare-os` is real and permissive.** Apache-2.0, ~12.2k stars, ~1.6k
  forks, 1,322 commits on `main`. The README states the intent explicitly: "The idea is not
  that your company uses Cloudflare OS, but rather that you make it *Your Company* OS."
- **It is explicitly not open to contributions.** CONTRIBUTING: "At this time, we are not
  seeking outside contribution… external code contributions are 'donating' the easy part of
  the job." Small, trivially-verifiable PRs only; "a dozen or so lines" is the stated ceiling.
- **Its extension surfaces are named.** Gatekeepers are separate Workers, "deployed and
  maintained independently from OS instances" in their own words; blueprints are packaged
  apps; `cloudflare.config.ts` drives deployment. The kernel is not among them.
- **Apache-2.0 has a trademark clause.** We may fork, modify, and redistribute, but we may not
  imply endorsement, and the `cloudflare-os` name and logo are not ours to ship. Rebranding is
  a licence obligation, not a marketing preference.
- **`deepseek-ai/deepseek-harness` is real and permissive.** MIT, ~300k stars, 32.9k commits.
  Architecture is "everything is a plugin" on Cordis, with a published plugin topic
  (`dsh-plugin`). It is a **developer preview** and says: "THERE WILL BE
  COMPATIBILITY-BREAKING CHANGES."
- **Our repo is a derivative, not a thin wrapper.** Root package is still `cloudflare-os`
  @ 1.0.0; 4,905 files; 38 files in `plans/`; additions include `www-glaudegode/`, a
  `gatekeeper-mcp-portal`, `gatekeeper-scheduler`, `gatekeeper-gitlab`, `gatekeeper-linear`,
  and kernel commits ("Only arm the Overseer alarm when the disposition projection has work
  queued", the disposition ledger stack).

The last point is the one with a bill attached. Every kernel commit in that list is a commit
we re-apply by hand on every upstream release, forever, or a commit we abandon.

## Decisions

Settled by this plan:

- **D1. The umbrella repo holds documents, not code.** It is the map and the policy. Shipping
  code lives where it ships. A doc that duplicates a code fact is worse than no doc.
- **D2. Upstream stays a real git remote.** `cloudflare/cloudflare-os` is tracked at a tag we
  choose, and rebasing onto the next tag is a scheduled chore, not a rescue.
- **D3. Kernel divergence is inventoried and then reduced.** Chunk C2 produces the number.
  Anything that can be a gatekeeper or a blueprint becomes one; what remains is declared and
  costed in public, in the repo.
- **D4. DeepSeek Harness ships as plugins, not as a fork.** MIT and a plugin loader make
  plugins the cheap surface; a preview-stage fork is the expensive one.
- **D5. Our MCP layer is the product's durable asset.** It is what both harnesses consume and
  what a customer cannot get by deploying Cloudflare's own flow.

To confirm with the owner — each is argued where it appears:

- **C1. Rebrand before building.** Do the naming and licence work first, so nothing gets built
  on a name we cannot ship.
- **C2. Ship one harness in v1.** Two harnesses in a first release doubles the support surface
  for a feature no customer has asked for yet.
- **C3. Identity stays Cloudflare-native.** Cloudflare OS already has an auth system
  (`AUTH_GATEKEEPERS`, `DISABLE_PASSWORD_AUTH`, `docs/oauth-signin.md`). We integrate with it
  rather than putting a second login in front of it.

## Architecture: the layers

```
┌──────────────────────────────────────────────────────────────────┐
│  AI OS Desktop (Glaude Gode)          our UI surface             │
│  desktop shell · menus · voice · kernel + shell settings         │
├──────────────────────────────────────────────────────────────────┤
│  AI OS Apps API                      our apps, as blueprints     │
│  Chat+Desktop · Projects · WatchDog · Browser · Canvas ·         │
│  Telemetry · Docs                                                │
├──────────────────────────────────────────────────────────────────┤
│  Harness layer                       upstream, rebranded         │
│  Cloudflare OS (kernel + Workshop)   ← v1 ships this one         │
│  DeepSeek Harness (plugins)          ← v1.1, plugins only        │
├──────────────────────────────────────────────────────────────────┤
│  Gatekeepers                         our moat                    │
│  gg-d1 · docs-mcp · watchdog · scheduler · vendor gatekeepers    │
├──────────────────────────────────────────────────────────────────┤
│  Data + intelligence                 ours                        │
│  10 D1 databases · MCP servers · Gateway LLM                     │
├──────────────────────────────────────────────────────────────────┤
│  Commerce + identity                 ours to integrate           │
│  Stripe (licensing) · Cloudflare Access (login)                  │
└──────────────────────────────────────────────────────────────────┘
```

The rule the diagram encodes: **the top two layers are ours to change freely; the harness
layer is upstream's and we only configure it.** Everything interesting happens at the gatekeeper
seam, which is exactly where the upstream project wants it.

## Where everything goes

| Component | Repo | Path | Owned by |
|---|---|---|---|
| Plan, architecture, decisions | **`ai-os` (new)** | `docs/`, `adr/` | us |
| Business plan | `ai-os` | `business/` | us |
| Kernel, Workshop, gatekeeper kit | `cloudflare-os` fork | `packages/workshop-*` | **upstream** |
| Vendor gatekeepers | `cloudflare-os` fork | `packages/gatekeeper-*` | upstream, configured |
| Our gatekeepers | `ai-os-gatekeepers` (new) | one Worker per gatekeeper | us |
| Blueprints / apps | `ai-os-apps` (exists) | `packages/` | us |
| Desktop shell | `ai-os-desktop` (new) | — | us |
| Database MCP server | `ai-os-apps` (exists) | `packages/d1-mcp` | us |
| Docs site + docs MCP | `ai-os-apps` (exists) | `packages/docs` | us |
| Marketing site | `cloudflare-os` fork | `www-glaudegode/` | us — **should move** |

Two notes on that table. `www-glaudegode/` currently sits inside the fork, which means the
marketing site gets rebased whenever upstream moves; it belongs in its own Worker. And the
`packages/docs` + `packages/d1-mcp` work already on our branches is the first concrete piece of
the moat, not a side quest.

## Runbook

Seven chunks. Each is sized for one agent, has one deliverable, and can be reviewed by reading
that deliverable. C0 and C2 are the two that must not be skipped; everything else can be
reordered.

Every agent reads `AGENTS.md` and `REVIEW.md` in the `cloudflare-os` fork before touching
anything, and the package guide for any directory it enters. That is not boilerplate here —
`REVIEW.md` encodes capability-security invariants that a well-meaning agent will otherwise
break.

### C0 — Licence, trademark, and naming audit

**Why first:** everything downstream gets named, and names are the one thing that is expensive
to change late. Apache-2.0 permits the fork and forbids the implication of endorsement.

**Agent brief.** Read the Apache-2.0 and MIT texts in full, plus Cloudflare's trademark policy.
Produce: what we must carry in `NOTICE`/`LICENSE`; what the rebrand must remove; whether
"Cloudflare OS" may appear in customer-facing copy at all (answer: as a factual dependency
statement, not as a product name); whether a modified kernel must be published (it must, and
that is fine — our fork is public).

**Deliverable:** `docs/boundaries/licence-audit.md`, with a checklist a non-lawyer can execute
and a list of questions worth an actual lawyer's hour.

**Done when:** we know exactly what ships in `NOTICE`, and the product has a name that is not
someone else's.

### C1 — Umbrella repo scaffold

**Why:** the northstar is a place to put the map.

**Agent brief.** Create `ai-os` with: `README.md` (the map), `docs/architecture.md`,
`docs/boundaries.md`, `adr/` (numbered decision records), `business/`, and CI that lints
Markdown links and nothing else. No code, no build system, no monorepo tooling — a repo that
tries to be a monorepo and a document store fails at both.

**Deliverable:** the repo, plus this document migrated into it as `docs/00-northstar.md`.

**Done when:** a new contributor can read three files and know where every component lives.

### C2 — Kernel divergence inventory

**Why:** this is the chunk that turns an unknown maintenance cost into a number. Until it
exists, every estimate about the fork is a guess.

**Agent brief.** Add `cloudflare/cloudflare-os` as a remote, fetch, and diff our `main` against
the upstream tag we forked from. Classify every hunk into exactly one bucket:

| Bucket | Meaning | Action |
|---|---|---|
| `kernel` | changes `workshop-backend` / `workshop-shared` | costed, minimised, declared |
| `gatekeeper` | should be its own Worker | extract |
| `blueprint` | should be a packaged app | extract |
| `config` | deployment / `cloudflare.config.ts` | keep |
| `brand` | naming, logo, `www-glaudegode` | move out |

For each `kernel` hunk, record: what it does, why it cannot be a gatekeeper or a blueprint,
and what breaks on the next upstream release if we keep it.

**Deliverable:** `docs/kernel-divergence.md` with the table and a count per bucket. The number
of `kernel` rows is the fork's price.

**Done when:** we can say "we carry N kernel patches, and here is what each one buys."

### C3 — Gatekeeper strategy

**Agent brief.** Inventory all 25 `gatekeeper-*` packages: which we ship enabled, which we
configure per customer, which we write ourselves, which we drop. For our own, confirm each
against the observer contract in `.agents/skills/write-gatekeeper/SKILL.md` — explicit
`subresources`, access checks in `verifyObserverAccess()`, read-only
`getHistoricalSubresources()`, no-op `addObserver()`/`removeObserver()`.

**Deliverable:** `docs/gatekeeper-matrix.md` — one row per gatekeeper: owner, enabled-by-default,
OAuth credentials needed, customer-visible or internal.

**Done when:** we know what a customer's instance can connect to on day one, and what it costs
us in OAuth app registrations.

### C4 — Identity and licensing integration

**Agent brief.** Two integrations, both of which already have a home. **Identity:** Cloudflare
Access in front of the router Worker for the customer login layer, handing off to Cloudflare
OS's own auth — read `docs/oauth-signin.md` and `auth/config.ts` first; `AUTH_GATEKEEPERS` and
`DISABLE_PASSWORD_AUTH` are env-driven on purpose and must stay there (see `REVIEW.md`).
**Licensing:** Stripe subscriptions → an entitlement that gates gatekeepers and blueprints. The
entitlement must be checked server-side, in the kernel's own configuration path, not in the UI.

**Deliverable:** `docs/integration/identity-and-licensing.md`, plus an ADR on where the
entitlement check lives.

**Done when:** we can describe, in one paragraph, what happens when a subscription lapses —
without hand-waving.

### C5 — Desktop shell and Apps API

**Agent brief.** The product surface: search, view, open, close, interact; menus; voice; kernel
and shell settings. Plus the eight `Chat + X` combinations from the plan (Desktop, Project
Manager, Project Details, WatchDog, Browser, Canvas, Telemetry, Docs). Map each to a blueprint,
a gatekeeper, or a frontend surface — and say which of the two frontends
(`workshop-frontend` vs `workshop-frontend-experimental`) it belongs to, since upstream is
mid-rework and building against the wrong one is a wasted quarter.

**Deliverable:** `docs/product/surfaces.md` — one section per surface, with its owner package
and whether it is a blueprint, a gatekeeper, or a kernel-adjacent UI.

**Done when:** every surface in the plan has a home, and no surface requires a kernel patch.

### C6 — DeepSeek Harness spike (time-boxed, one week)

**Agent brief.** Answer one question: can a DSH plugin expose our MCP servers and blueprints to
a user with a pre-configured install, without forking the harness? Read `docs/architecture.md`
and the plugin topic in the DSH repo; build the smallest plugin that calls one of our MCP
servers. Do not attempt a UI layer.

**Deliverable:** a spike report with a go/no-go and a build estimate, and the plugin itself if
it works.

**Done when:** we know whether DSH is a v1.1 feature or a 2027 bet — and either answer is fine,
because we are not depending on it.

### C7 — Publish the intelligence layer

**Agent brief.** Already started on our branches: finish `packages/docs` (generate the
reference, then build and deploy) and add the docs MCP route to the same Worker. Then make
`gg-d1` and the docs server the two servers every blueprint and every harness can rely on.

**Deliverable:** `docs.glaudegode.com` live, `llms.txt` published, `/mcp` answering.

**Done when:** an agent with no other context can find the databases and the rules from one URL.

## Risks

| Risk | Why it bites | Mitigation |
|---|---|---|
| **Cloudflare ships the same product** | They give Cloudflare OS away free, with a one-click deploy flow. "Hosted Cloudflare OS" has no price. | Sell the layer they do not ship: our integrations, our data model, our blueprints, our second harness. Never sell hosting. |
| **Upstream churn** | 1,322 commits and an "early access" warning. A kernel patch is a permanent tax. | D3. Keep the divergence number visible; rebase on a schedule. |
| **DSH breaking changes** | Developer preview, stated in the README. | Plugins only (D4), behind a flag, not in v1's critical path. |
| **Capability-security regressions** | `REVIEW.md` is long because the invariants are subtle. An agent that skips it will mint a capability it should not. | Every agent reads `REVIEW.md`; kernel diffs get human review regardless of who wrote them. |
| **Two frontends** | Upstream is mid-rework; work on the wrong one is wasted. | C5 decides per surface, in writing, before code. |

## Open questions for the owner

1. **The product name.** The audit will constrain it; the decision is yours. "Glaude Gode" is
   the brand in the plan, and "AI OS" appears as both product and platform — which is which?
2. **One harness or two in v1?** This plan says one, with DSH at v1.1. Confirm, because it is
   the single biggest scope lever.
3. **Who is the first customer?** If it is us, v1 can be rough and internal. If it is a paying
   design partner, C0 through C4 all get a deadline.
