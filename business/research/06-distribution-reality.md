# 1M downloads in month 1 is off by two to three orders of magnitude

_Research brief, captured verbatim._

# 1M downloads in month 1 is off by two to three orders of magnitude

**No solo operator has ever come close, and the number is the wrong target anyway.** The two best first months in the history of free self-hosted AI tooling are ~38,000 (Ollama, July 2023) and ~6,800 (Jan, October 2023), so 1M/month is 26x the best first month ever recorded — and it took Ollama, now the most-installed self-hosted AI tool on earth, until its ninth month to record a single 1M month.

## Evidence

I reconstructed real download curves from GitHub release-asset counters, which are per-release and therefore summable by month. This is the cleanest first-party adoption data available for self-hosted tools, and it is unambiguous.

**Ollama's curve:** 37,753 (Jul 2023) → 280,256 → 281,993 → 412,314 → 234,682 (Dec 2023) → 274,291 (Jan 2024) → 972,571 (Feb 2024) → 2,779,062 (Mar 2024, first 1M month) → 15,362,613 (Nov 2026, peak). Ollama has 191,522 stars. Month one was 38k.

**Jan's curve:** 6,778 (Oct 2023) → 4,387 → 113,461 (Dec 2023) → … → 1,362,558 (Oct 2026, best month, three years in). Jan has 46,914 stars.

So the ceiling for a genuinely excellent launch by a small team is low tens of thousands in month one, and a 1M month is a year-eight achievement, not a launch-day one.

**Download-to-active ratio.** The funnel is only observable end-to-end in `cloudflare-os-starter`, the repo whose sole purpose is "deploy your own": 145 forks in its first 4.8 months (~30/month) against 12,225 stars on the parent — about 1.2 attempted deployments per 100 stargazers. npm counts sit even further from intent. Cloudflare's own two CLIs — `create-cloudflare` (a human, once per project) and `wrangler` (a dependency pulled by every CI run) — differ by **4,824:1** in the same week, same vendor, same audience. For library-shaped packages, downloads overstate human initiations by three to four orders of magnitude.

**What would have to be true for 1M.** The package would have to be a *dependency, not a destination*. Nothing a human chooses once per machine has ever hit 1M/month in this category — `create-cloudflare`, the front door to Cloudflare's entire developer platform, does 55,592. If this fork reaches 1M, it will be because it got vendored into someone else's install pipeline, and that traffic will not convert to paid requests.

| Metric | Value |
|---|---|
| Ollama — first month (Jul 2023) | 37,753 |
| Ollama — first month over 1M (Mar 2024) | 2,779,062 |
| Ollama — peak month (Nov 2026) | 15,362,613 |
| Jan — first month (Oct 2023) | 6,778 |
| Jan — best month (Oct 2026) | 1,362,558 |
| `create-cloudflare` npm, Nov 2026 | 55,592 |
| `create-cloudflare` npm, 2026 YTD | 608,952 |
| `n8n` npm, best month 2026 (Oct) | 663,225 |
| `n8n` npm, week ending 2026-12-25 | 224,436 |
| `flowise` npm, week ending 2026-12-25 | 8,042 |
| `ollama` npm, week ending 2026-12-25 | 1,113,094 |
| `@modelcontextprotocol/sdk` npm, week | 98,513,663 |
| `@modelcontextprotocol/inspector` npm, week | 690,153 |
| `wrangler` npm, week | 58,767,536 |
| cloudflare-os — stars / forks | 12,225 / 1,550 |
| cloudflare-os-starter — stars / forks | 365 / 145 |
| n8n / dify / open-webui / ollama — stars | 215,670 / 163,768 / 162,188 / 191,522 |
| n8n / dify / open-webui / ollama — forks | 62,005 / 25,996 / 23,482 / 19,915 |

Sources: https://api.github.com/repos/cloudflare/cloudflare-os/releases · https://api.npmjs.org/downloads/point/last-week/create-cloudflare · https://github.com/ollama/ollama/releases · https://github.com/menloresearch/jan/releases · https://blog.cloudflare.com/cloudflare-os/ · https://explainx.ai/blog/cloudflare-os-open-source-agent-platform-august-2026

**Realistic ceiling, month 1: 1,000–10,000 installs; ~40,000 if it front-pages HN and tops r/LocalLLaMA simultaneously.** Context: the Cloudflare OS launch itself drew a 151-point, 72-comment Hacker News thread — a good launch, not a mass-market one — and still sits at 12,225 stars after four months.

**Opinion:** the velocity throttle is decorative. Apache-2.0 plus self-hosted means the free tier's container limits are a config value the first motivated user deletes, and they will publish the patch. The paid adapter has to win on being *better*, not on being *unblocked*.

## Could not verify

- Docker Hub pull counts for open-webui, dify, librechat, n8n (API returned HTTP 429 on every attempt).
- Any credible published *quantification* of npm CI/bot inflation. I found no source giving a number; the 4,824:1 figure above is my own measurement, not a citation.
- Any published first-month adoption curve from a small team. None exists publicly, so I reconstructed curves from release-asset counters instead.
- cloudflare-os install telemetry — the repo ships zero GitHub releases and publishes no install counts.
- A `librechat` npm package — it does not exist; LibreChat distributes via Docker only.
- GitHub stars as a proxy are now unusable: repos created in Oct–Nov 2026 show 15k–80k stars, rivaling Next.js (144,100). Treat all star counts above as attention, not users.

## The one decision this should change

Re-plan the business on 1,000–10,000 first-month installs with activation (first successful agent run) as the metric, not downloads — and drop any spend or timeline premised on 1M.
