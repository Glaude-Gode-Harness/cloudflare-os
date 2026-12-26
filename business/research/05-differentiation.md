# Where an independent operator can build on Cloudflare OS — and where they cannot

_Research brief, captured verbatim._

# Where an independent operator can build on Cloudflare OS

**The two obvious businesses are already taken. Managed hosting is being built by Cloudflare itself, and "we'll customise it for your company" has been handed to two named partners (Presidio, Happy Cog) in the launch post. The wedge that survives is narrow and unglamorous: deep, vertical integrations plus onboarding for one industry, sold as a fixed-fee deployment into the customer's own Cloudflare account — services revenue with software attached, not a platform business.**

## Evidence

**Cloudflare is building the managed product, and said so.** The 5 Aug 2026 launch post: *"We're working on bringing Cloudflare OS to the Cloudflare dashboard as a fully managed product."* Same post: *"Cloudflare's strategic partners, Presidio and Happy Cog, will work with you to customize Cloudflare OS around how your organization operates and roll it out across your workforce."* Presidio already sells a "Workforce AI Productivity" line — the exact pitch a small operator would make. https://blog.cloudflare.com/cloudflare-os/

**What is free, and therefore unsellable.** The one-click flow at https://os.cloudflare.app/deploy deploys the same upstream release into the customer's own account, configures Cloudflare Access sign-in and admin emails, and leaves the entire `/admin` surface live with no redeploy: site name, logo, accent colour, announcements, agent instructions, featured blueprints, connector toggles. https://github.com/cloudflare/cloudflare-os-starter adds pinned releases, custom domain, custom Gatekeepers, own Worker names, observability, and `npx cf-os@latest update` upgrades. Hosting, TLS, scaling, uptime, SSO and white-labelling are all included. Fourteen Gatekeepers ship in the box (GitHub, Google, Slack, Notion, Microsoft 365, Confluence, Supabase, PagerDuty, ZoomInfo, Spotify, Home Assistant, X, Email, Cloudflare API).

**No licence moat.** Cloudflare OS is Apache-2.0 with no Commons Clause and no Sustainable Use License. Compare n8n, which bars reselling it as a competing hosted service — and note n8n's answer was to become a licensed product with implementation partners (Deutsche Telekom sells n8n licences, implementation and training), not a hosting company. https://en.wikipedia.org/wiki/N8n

**No ecosystem moat.** *"At this time, we are not seeking outside contribution."* No roadmap influence, no co-ownership. The repo was updated minutes before this was written, is explicitly "early access", and v2 was a full rewrite. A solo operator pinning a fork inherits a permanent upgrade treadmill with no upstream support.

**Nobody is selling hosted Cloudflare OS yet** — 107 GitHub repos match the name; the only self-hosted effort is an unofficial Docker Compose project (15 stars). The gap is real but it is a gap Cloudflare has publicly claimed.

## Numbers

| Item | Value | Source |
|---|---|---|
| Upstream stars / forks | 12.2k / ~1.6k | github.com/cloudflare/cloudflare-os |
| Starter repo stars | 365 | github.com/cloudflare/cloudflare-os-starter |
| Licence | Apache-2.0, no resale restriction | repo LICENSE |
| Workers Paid floor | $5/mo per account | developers.cloudflare.com/workers/platform/pricing |
| Dynamic Workers (paid plan only) | 1,000 unique/mo incl., then $0.002 per worker per day | developers.cloudflare.com/dynamic-workers/pricing |
| Durable Objects | 1M req/mo incl., +$0.15/M; 400k GB-s incl., +$12.50/M GB-s | developers.cloudflare.com/durable-objects/platform/pricing |
| Workers AI | 10k neurons/day free, then $0.011/1k | developers.cloudflare.com/workers-ai/platform/pricing |
| n8n benchmark | ARR >$40M, ~$5.2B valuation | en.wikipedia.org/wiki/N8n |

**Unit economics (my estimate):** a 20-seat customer running ~500 gadgets costs roughly $5–15/month in Workers, Durable Objects and Dynamic Workers combined. Infrastructure is not the cost line and cannot be the margin. Inference is the only material variable — route it through the customer's own AI Gateway so you never carry it.

## Could not verify

Any third party currently selling hosted or managed Cloudflare OS (no commercial offering found; general web search was unavailable to me, so absence is weakly evidenced). Cloudflare's timeline or price for the managed product. Presidio/Happy Cog engagement pricing. Cloudflare's internal seat count. Revenue figures for Automattic, WP Engine, Supabase, Cal.com. Whether upstream stays Apache-2.0.

## The one decision this should change

Stop pricing the deployment and price the outcome: pick one vertical, own its Gatekeepers and context library, and sell a fixed-fee rollout into the customer's own Cloudflare account — never a hosted tenancy.
