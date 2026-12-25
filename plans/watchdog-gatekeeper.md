# Plan: Watchdog gatekeeper — one pipeline for the chain-of-work watchdog

## Goal

Ship `packages/gatekeeper-watchdog`: an **ambient** gatekeeper that exposes the chain-of-work
watchdog to agents and gadgets, one session per repository, and reports a verdict as a GitHub check
run. It replaces the out-of-tree harness watchdog for everything the Workshop needs, so there is
**one build, one CI, one deploy path** — no second pipeline to keep in step.

This document is the API proposal the [write-gatekeeper skill](../.agents/skills/write-gatekeeper/SKILL.md)
asks for before implementation (Phase 1, step 3: "STOP — present API for review"). Nothing is
implemented until the open questions at the end are answered.

## Revision after reading `Glaude-Gode-Harness/AI-OS-Governance`

The first draft above assumed the watchdog would be *built* here. Reading the governance repository
changes that: the authority already exists, and re-implementing it here is the parallel workflow this
plan set out to avoid.

What is already deployed in the same Cloudflare account (`6ebd6fd4…`):

- **`race-team-findings`** — the Host. D1 `race-team-findings` with 48 migrations, the 416 governance
  rules (`governance_rules`), `memory_settings` / `memory_requests` / `memory_events` behind
  `handleMemoryApi` and `handleWatchdogApi`, approval routing with plan envelopes, decisions and
  receipts, and `watchdog_relay_messages` for agent ↔ watchdog conversations.
- **`race-team-mcp-auth`** — OAuth 2.1 for the Host's `/mcp` surface.
- **`platform-economics-bi`** — the BI knowledge graph, read through `/api/bi/read/*`.

So `packages/gatekeeper-watchdog` is a **client**, not an authority: it fronts the Host's API for
agents and gadgets in the Workshop, and the rules, roles and receipts stay in the governance D1.
That keeps one implementation of the rules, one place they are versioned, and one deploy each.

The narrow surface it should expose, in place of the wide API sketched below:

- `requestOperation(...)` → Host approval request, routed by the existing policy
- `getDecision(id)` / `listPending()` → what waits on a person
- `getReceipt(ref)` → the receipted proof of what happened
- `getChainOfWork(project)` → verdict/state read from the board and work record
- `listRules(document)` / `explainRule(id)` → the 416 rules, read-only
- **not** `setMode` / `setStrictness` — Host-only writes, refused here; the Supervisor keeps them

## Why a gatekeeper, and why ambient

The agent-facing half of a watchdog is a gatekeeper in this codebase's terms: a vendor entrypoint, a
per-account user, and a per-resource session that agents reach through a binding, with every
side-effecting call going through the approval queue and every read authorized as an observation.

What makes it *ambient* rather than a normal connected account is that the account is not a person's
OAuth grant: it is the deployment's own **GitHub App installation**. The repo already has that shape
(auth-less account plus management UI, as the preinstalled gatekeepers use), so the watchdog needs no
per-user connect flow and no token store of its own.

Registration is automatic, which is the point of moving it here:

> `run-dev-server.ts` binds every `packages/gatekeeper-*` that has a `wrangler.jsonc` to the backend
> as `GATEKEEPER_<NAME>`, and the deploy service does the same for installed gatekeepers. The backend
> auto-discovers vendors from `GATEKEEPER_`-prefixed bindings.

So the package inherits `pnpm lint` (config generation, script types, workspace build), the release
manifest, the deploy service, and the CI test matrix. Nothing about it needs its own workflow.

## Separation of duties

The watchdog observes; it does not act. Its credentials say so:

| Role | GitHub permissions | Can do |
| --- | --- | --- |
| `gatekeeper-watchdog` | `contents: read`, `pull_requests: read`, `checks: write`, `statuses: write` | read the chain, report a verdict |
| `supervisor` (later, separate package) | `contents: write`, `pull_requests: write`, `deployments: write` | merge, tag, publish, deploy |

The supervisor is not publicly routable and is reached only by a service binding from the watchdog,
refusing any action that does not carry a verdict id it can resolve. The lock is a repository
setting, not code: **`chain-of-work` is a required status check on `main`**. With that in place the
watchdog cannot merge and the supervisor cannot merge without the watchdog — separation enforced by
the platform rather than by an agent's promise to follow the rules.

## Resource granularity

One session per repository: subresource id `repo/<owner>/<name>`, resolved to GitHub's numeric
repository id and pinned on first use (the `gatekeeper-github` approach, so a freed name cannot
retarget reads). A whole-installation grant is the coarse grain; a repository is the fine one. A
"project" in the harness is a repository's chain of work, so this is the only granularity that means
anything to the caller.

## Proposed API — for review

```ts
/** One repository's chain of work, as the watchdog sees it. */
interface WatchdogRepo {
  /** The rule set in force, its version, and what a merge requires. */
  getPolicy(): Promise<Policy>;

  /** Open work: pull requests and pushed branches, each with its current verdict state. */
  listWork(): Promise<WorkItemSummary[]>;

  /** One work item in full: commits, reviews, checks, verdict, breaches. */
  getWorkItem(id: WorkItemId): Promise<WorkItem>;

  /** The current verdict for a work item, as last computed. */
  getVerdict(id: WorkItemId): Promise<Verdict>;

  /** Recompute a verdict now. Read-only: reports a check run, changes no work. */
  revalidate(id: WorkItemId): Promise<Verdict>;

  /** Rule breaches that need a person, across the repository. */
  listBreaches(): Promise<Breach[]>;

  /** Ask the supervisor to publish a validated work item. Queued for approval. */
  requestPublish(id: WorkItemId, target: PublishTarget): Promise<PendingAction>;

  /** Record a human decision to accept a known breach, with a reason. Never auto-approved. */
  waive(breachId: string, reason: string): Promise<PendingAction>;
}

type Verdict = {
  workItem: WorkItemId;
  /** The head commit the verdict is about: a verdict never carries over to a new head. */
  commitId: string;
  /** The policy version it was computed under, so a rule change invalidates it. */
  policyVersion: number;
  outcome: "pass" | "fail" | "pending";
  breaches: Breach[];
  computedAt: string;
};

type Breach = {
  id: string;
  rule: string;                 // e.g. "review.required", "ci.required", "chain.linear"
  detail: string;               // what is wrong, with the evidence ids
  severity: "blocking" | "advisory";
};
```

**Actions and approvals.** `requestPublish` submits a `publish` action, `autoApprovable` only when
the verdict is `pass` for that exact head and the target matches policy; otherwise it is a manual
approval. `waive` is never auto-approvable. Every externally visible effect happens in
`applyAction()`, never on submit.

**Reads.** Every read authorizes through `verifyObserverAccess()` and reports the repository as its
`subresources` entry; `getHistoricalSubresources()` returns `[]`; `addObserver()` / `removeObserver()`
are compatibility-only no-ops. This is the new-gatekeeper observer contract, not a migration.

**Hooks.** The Worker's `fetch` receives the GitHub App webhook. A delivery becomes a hook event
(`push`, `pullRequest`, `review`, `comment`), which enqueues a revalidation of the affected work item.
`gatekeeper-github`'s hook plumbing is the reference implementation.

## State

Per repository, a Durable Object holds:

- an append-only `verdicts` ledger — work item, head commit, policy version, outcome, breaches, time;
- an `outbox` of check-run reports still owed to GitHub.

Both follow the pattern this repository already runs for the disposition ledger: the DO storage is
the system of record, an outbox carries what must reach the outside, and a projector retries it. A
verdict is never edited; a new head gets a new row, which is what makes the chain auditable and
replayable.

## What lands in the monorepo

```
packages/gatekeeper-watchdog/
  cloudflare.config.ts        # source of truth (name, bindings, DO migrations, D1/KV)
  wrangler.jsonc              # generated by `pnpm configs:generate`, never hand-edited
  package.json, tsconfig.json
  src/watchdog.ts             # vendor, user, session
  src/types.d.ts, types.txt   # agent-facing declarations (types.txt is the symlink)
  __tests__/                  # unit + the kit's conformance cases
```

`pnpm configs:generate` then `pnpm lint` — `configs:check` fails on a stale or hand-written
`wrangler.jsonc`, which is why the config is generated rather than copied.

## Phases

1. **Read-only watchdog.** This package: verdicts, check runs, breaches, no publish. Agents read a
   repository's chain of work through the Workshop, and `main` starts requiring `chain-of-work`.
2. **Supervisor.** Separate package holding the write credential, reached by service binding, plus
   the required-check and merge settings.
3. **Retire the duplicate.** The harness's own GitHub polling stops for repositories this gatekeeper
   covers, so there is one authority over the chain.

## Open questions — blocking implementation

1. **The rules.** What is the chain of work, precisely, as the watchdog validates it today? Required
   reviewers, commit trailers, linear history, CI, branch naming, linked issues — which are blocking
   and which advisory? The API above is agnostic; the implementation is not.
2. **The GitHub App.** Does one exist already, and is it installed org-wide or per repository? Its
   client id and secret belong in Worker secrets, never in the repo.
3. **Publish.** Does "publish" mean tag plus release, a deploy trigger, both — and against which
   Cloudflare environment? This decides the supervisor's credential and the shape of
   `PublishTarget`.
4. **The source.** Where the current watchdog lives, so this is a port rather than a rewrite. It is
   not in this repository: the shell only links to it (`dsh://open`, `aios.glaudegode.com`), and
   `docs/workspace-artifacts.md` refers to a checkout at `C:\Apps\GGharness`.
