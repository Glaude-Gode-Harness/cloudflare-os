# What to charge for a per-customer AI agent workspace

_Research brief, captured verbatim._

**Charge $40 per seat per month with a 10-seat minimum ($400/month floor), plus a $3,500 one-time onboarding fee for the branded instance.** Per-seat is the only axis a 10–100 person team benchmarks you on in 2026; the setup fee is where you get paid for the part Cloudflare gives away free.

## Evidence

Per-seat pricing with a usage meter layered on top is now universal — pure usage pricing is not standard, and per-workspace pricing appears only at the single-tenant tier.

- Notion Business: $20/seat/mo, including 1,500 "standard" + 500 "select" AI credits per seat; extra credits sold separately. https://www.notion.com/pricing
- ChatGPT Business: $20/seat/mo annual ($25 monthly); premium seat $100 ($125 monthly). https://openai.com/business/pricing
- Claude Team: $20/seat standard, $100 premium (annual); Enterprise is $20/seat/mo **plus usage at API rates**, 20-seat minimum. https://claude.com/pricing
- Dust: Pro €24/seat/mo annual (€30 monthly), Max €120/€150, credits per seat. https://dust.tt/home/pricing
- Retool: splits builder ($10 Team / $50 Business, annual) from internal user ($5/$15) — the closest thing to a "per-seat, but not everyone builds" model. https://retool.com/pricing
- ToolJet: $23 Basic → $199 Team per builder; white-labelling and custom domain start at the $199 tier. https://tooljet.com/pricing

White-label and single-tenant deployment command a separate fee, and almost nobody publishes it. Dust gates "single-tenant deployment" and "white-labelled Frames" behind Enterprise/contact-sales; Retool gates self-hosted, air-gapped and "full white-labeling" behind Enterprise/contact-sales. The only published white-label prices are SMB-flat: CustomGPT.ai charges $499/mo (5 seats) for branding removal (https://customgpt.ai/pricing). **No reference price exists for white-label enterprise deployment — you set it and defend it with scope.**

The structural problem: cloudflare-os is Apache-2.0, ~12.2k stars, free one-click deploy, and upstream does not want outside contributions. You cannot charge for the software. You charge for operated, rebranded, wired-to-their-data, supported. That is front-loaded work, which is why it belongs in a setup fee rather than a higher recurring price.

| Product | Axis | Per seat / month |
|---|---|---|
| Notion Business | seat + credits | $20 |
| ChatGPT Business | seat, 2 tiers | $20 / $100 (annual) |
| Claude Team / Enterprise | seat, 2 tiers | $20 / $100; Ent. $20 + API usage |
| Dust Business | seat + credits | €24 / €120 (annual) |
| Retool Business | builder / internal user | $50 / $15 (annual) |
| ToolJet Team | builder | $199 |
| M365 Copilot | seat | $30 (unverified — see below) |
| Glean | custom | not published |
| CustomGPT.ai Premium | flat, white-label | $499/mo, 5 seats |
| **Recommended** | **seat + setup** | **$40, 10-seat min, + $3,500 once** |

Resulting contracts: 10 seats ≈ $8.3k year one; 25 seats ≈ $15.5k; 50 seats ≈ $27.5k. Design partners: $2,000 onboarding + $25/seat for six months, converting to list — opinion, not evidence.

## Could not verify

- **Glean's price.** No public pricing page exists (glean.com/pricing resolves to the homepage). Searched for a credible published figure; found none. Do not quote one.
- **Microsoft 365 Copilot's $30/seat.** microsoft.com returned 404 to every automated fetch attempt. $30 is press-reported, not confirmed live here.
- **Design partner norms.** No published data on what a first contract pays. My figure above is judgement.
- **Any paid comparable to a rebranded cloudflare-os instance.** I found none. You are pricing into a gap, which cuts both ways.

## The one decision this should change

Publish a per-seat price inside the band buyers already know ($40, not $150) and move the white-label/platform premium into a one-time onboarding fee — do not try to fund the instance work out of recurring per-seat revenue, and do not publish a free tier, because Cloudflare's free deploy already is yours.

What would change it: if three of your first five prospects ask to self-deploy or push back with "cloudflare-os is free", drop to $25/seat with no floor and compete on support alone; if agent and Workers costs exceed ~15% of revenue, add a metered credit pool the way Notion, Dust and Retool all do; if prospects sign at $40 without negotiating, the price is too low.
