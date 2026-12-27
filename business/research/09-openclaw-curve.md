# OpenClaw after the viral week: the spike was real, the business wasn't

_Research brief, captured verbatim._

# OpenClaw after the viral week: the spike was real, the business wasn't

**Answer.** OpenClaw never monetised — MIT licence, no paid tier, no pricing page, held by a 501(c)(3) foundation living on donations — and its creator's exit was an OpenAI acqui-hire, not revenue. The curve held about eight weeks, then decayed hard: stars went from ~13,500/day at peak to ~70/day, December npm installs are down 35% on November, and it is no longer the most-used open-source agent.

**Your premise is wrong in the other direction.** The viral-week download figure undercounts because two renames split the package across three npm names. Summed, `clawdbot` + `moltbot` + `openclaw` did **1,063,462 installs in the eight days 24–31 Jan 2026**, and ~4.6M in month one. One million in month one was not merely reachable in this class — the class's one breakout beat it fourfold. It still produced zero revenue.

## The curve

| Month 2026 | npm installs | Stars (end) | What moved it |
|---|---|---|---|
| Jan (24–31) | 1.06M (3 names) | 9k → 60k | viral week; Moltbook; Karpathy |
| Feb | 4.62M | 190k | OpenAI acqui-hire, 15 Feb |
| Mar | 9.04M | 346k | passed React at 250,829; 9 CVEs in 4 days |
| Apr | 5.77M | ~346k | Anthropic cuts subscriptions, 4 Apr (−36% MoM) |
| May | 5.81M | ~350k | Hermes overtakes it on OpenRouter tokens |
| Jun–Oct | 14.5M → 16.9M | 388k → 391.6k | Foundation (8 Jul); v2.0 (31 Aug); install peak |
| Nov | 13.14M | 395.4k | decline begins |
| Dec (1–25) | 6.90M (−34.9%) | 396.8k | decay |

Star velocity: ~13,500/day (first fortnight) → ~3,400/day (March) → ~70/day (Oct–Dec). HN stories mentioning it fell from 79 in February to 4 in December. Hermes Agent, launched 25 Feb, now adds ~9,300 stars/month to OpenClaw's ~2,000, and ranks #1 on OpenRouter daily tokens against OpenClaw's #9.

## Evidence
- npm API, every month and every legacy package name: api.npmjs.org/downloads/range/2026-01-01:2026-12-25/openclaw
- GitHub API, 26 Dec: 396,815 stars, 83,297 forks (github.com/openclaw/openclaw)
- github.blog/open-source/register-now-for-openclaw-after-hours-github — 350k stars, 4 May; second post, 388k, 27 Aug
- openclaw.ai/blog/introducing-openclaw-foundation — donors and staff, no product
- theverge.com/news/872091 — Moltbook, the MacStories demo, the Anthropic cutoff
- hn.algolia.com monthly story counts, points>5
- gradually.ai/en/openclaw-statistics — "no publicly traceable total" for active users

## What actually spread
The demo was a screenshot of a chat in WhatsApp, not a terminal. Moltbook — an agent-only social network, 30,000 agents in week one — carried the second wave. ClawCon meetups, a Mac Mini shortage and a queue outside Tencent in Shenzhen were the offline proof. Infrastructure tools have no equivalent: nobody screenshots a successful `npm install`.

## Monetisation
Nothing. No paid tier; openclaw.ai/pricing returns 404. Money came from donors (University of Michigan largest, plus OpenAI) and running it cost the founder $10–20k/month. Value was captured by wrappers: Kimi Claw $39/mo, OpenclawVPS $19/mo, Hostinger one-click, Monday.com. 180 wrapper startups share ~$320k/month; the leader does ~$50k.

## Could not verify
92% retention and 3.2M MAU (SEO sites, no source given); "4.5M new claws per week" (undefined unit); 27,471 direct GitHub downloads; the $116M deal price (officially undisclosed); Docker Hub pulls (rate-limited). No independent active-user figure exists.

## Install-to-active, honestly
npm downloads for a self-hosted agent are not people: single days hit 1.04M and the weekly rhythm is CI-shaped. Against ~9.4M monthly downloads, the only independent deployment counts are ~500k running instances (April) and 135k exposed (SecurityScorecard) — about 5% of download volume. Razorpay's own ratio (220 agents provisioned, 84 used on a typical day = 38%) puts daily-active near 2% of downloads. Assume 20–50x overstatement.

## 30-day ceiling for a solo launch in this class
Median well-executed launch: 10–30k installs, 3–10k stars (Hermes: 15.4k stars in month one with a known lab behind it; Nanobot, NanoClaw, ZeroClaw: 20–37k after two months). Realistic ceiling: ~100–250k installs and ~10–20k stars. One million needed three things a solo operator cannot manufacture: a pre-existing audience, a demo that screenshots itself inside an app the user already had open, and a trademark fight for free press.

**The one decision this should change:** put the paid tier on hosted convenience from day one, not on the harness — in this class the free thing collected 397k stars and $0, while the wrappers charging $19–39 a month kept the money.
