# MCP as enforcement: the claim holds, the business model doesn't live there

_Research brief, captured verbatim._

# MCP as enforcement: the claim holds, the business model doesn't live there

**Answer.** Yes — the claim is true, and the evidence is harsher than the thesis assumes: agents obey written instructions even after they have explicitly noticed the instruction is wrong (90.1% of the time). But nobody sells an enforcement MCP server to developers; the data owners give MCP away free, and enforcement is sold to enterprise security buyers as a gateway or control plane.

## Part 1 — instruction-following vs. tool-constrained execution

The sharpest study is a 320-run experiment across 40 Python projects where the instruction file demands one convention and the code uses another (arxiv.org/abs/2610.30571). 90.1% of agent choices followed the stale file. Claude Code flagged the conflict in 79 of 80 runs and obeyed the file anyway; Codex CLI rewrote working code to match the stale file in 20 of 80. Detection is not compliance.

That is structural, not a long-prompt problem. Across 12 frontier models, rule-by-rule compliance runs 72.1–85.9%, but on rules opposing the model's default behaviour it falls to 66.1–78.6% (arxiv.org/abs/2608.11727). That paper's conflict pilot matters for your architecture: precedence does not track prompt depth, and **tool and skill descriptions rank last** — below system prompts, project files and user turns. A tool's *description* loses arguments. Only a tool's *absence* wins them.

Supporting: AgentIF finds real agentic instructions average 1,723 words and 11.9 constraints, with models weakest exactly on tool specifications (arxiv.org/abs/2505.16944). IFBench puts GPT-4.1 and Claude 3.7 Sonnet below 50% on unseen constraints (arxiv.org/abs/2507.02833). τ-bench: gpt-4o under 50% task success, pass^8 under 25% in retail (arxiv.org/abs/2406.12045). Multi-turn conversation costs 39% on average (arxiv.org/abs/2505.06120). AGENTS.md-style adherence is bimodal — instructions are either consistently followed or never respected (arxiv.org/abs/2611.13709).

Two caveats that should shape the build. JSON-Schema constraints compile to grammar masks and can make tool-call tokens unreachable, suppressing tool use entirely in some open-weight models (arxiv.org/abs/2606.25605). And tool-call guardrails miss any action that bypasses the tool layer — ActPlane's authors moved enforcement into the OS kernel for that reason (arxiv.org/abs/2606.25189). If your harness exposes a shell, the MCP surface is a checkpoint, not a boundary. The constructive result: autoformalizing prose plus MCP tool descriptions into Cedar policies beat hand-coded enforcement on specification coverage (arxiv.org/abs/2606.26649).

| Finding | Number | Source |
|---|---|---|
| Choices following a stale instruction file | 90.1% of 320 runs | 2610.30571 |
| Runs that flagged the conflict and obeyed anyway | 79 of 80 (Claude Code) | 2610.30571 |
| Rule compliance, 12 frontier models | 72.1–85.9% | 2608.11727 |
| Compliance on rules opposing defaults | 66.1–78.6% (mean gap 5.81 pts) | 2608.11727 |
| Real agentic instruction length | 1,723 words avg, 11.9 constraints | 2505.16944 |
| IFBench, GPT-4.1 / Claude 3.7 Sonnet | below 50% | 2507.02833 |
| τ-bench gpt-4o | <50% success, pass^8 <25% | 2406.12045 |
| Multi-turn performance drop | 39% | 2505.06120 |
| Runtime shield, AgentDojo attack success | 24.2% → 0.0% | 2612.23339 |

## Part 2 — who sells an MCP server as the product

Nobody sells the MCP server. Every major one is free and bundled; the subscription pays for the underlying product.

| MCP surface | Price | Bundled with | Exposes |
|---|---|---|---|
| Cloudflare's own servers | Free | Cloudflare account | Data + deploy actions |
| Cloudflare One MCP portals | Cloudflare One (SASE) tier | Yes | Tool curation, allowlists, aliases, per-user OAuth, Gateway inspection, log export |
| Sentry | No charge | Sentry account | Errors, perf, triage |
| Linear | Free to connect | Seat; managed/auto-connect auth needs Business/Enterprise | Issues, projects, comments |
| GitHub | Free, open source | Copilot seat; MCP policy controls need Business/Enterprise | Repo, PR, issue actions |
| Stripe | Free (public preview) | Stripe account | API actions + doc search |
| Atlassian | Free to start, 215+ tools | Jira/Confluence; IdP-managed auth | Work management actions |
| Notion | Free | Notion; enterprise-managed auth is Enterprise-only | Pages, databases |
| Bifrost / Metorial / Zuplo | OSS free; $250/mo; free ≤100K req | Gateway products | Policy, RBAC, audit, tool calls |

The pattern: **data access is free; governance is gated.** Linear and Notion charge nothing for the MCP server and put managed authorization behind Business/Enterprise. GitHub gates MCP policy at Copilot Business/Enterprise. Precedent for charging for enforcement exists — Bifrost Enterprise (federated MCP auth, RBAC, audit logs), Metorial at $250/month, Zuplo bundling an MCP gateway into every plan, and Palo Alto Networks reportedly paying ~$140M for Portkey's MCP gateway (economictimes.indiatimes.com, May 2026). But that buyer is an enterprise security team paying per seat or per request, not a developer paying for a server.

## Could not verify

- The Portkey figure and terms, from secondary reporting only.
- What tier of Cloudflare One is required for MCP portals; Logpush export is documented as Enterprise-only.
- Whether Sentry, Stripe or Atlassian gate any MCP capability by plan — none of their docs say so.
- Any paid developer-facing MCP server whose value proposition is enforcement. I found none.

## The one decision this should change

Stop planning to sell the enforcement layer to developers: keep the harness free, treat the MCP surface as the audited choke point while also enforcing at the sandbox boundary, and put the paid tier where enforcement already commands a price — a hosted policy control plane sold per seat to teams.
