# What holds margin: charge for the runtime, not the tokens

_Research brief, captured verbatim._

# What actually holds margin in a free, self-hosted agent workspace

**Direct answer.** Per-request pricing on third-party models is not a margin business: the market price for routing someone else's tokens is 0–5.5% of spend, and a 2.9% + $0.30 card fee is already 4.4% of a $20 charge — your cut is smaller than the payment rail. The margin is in what you own — containers, concurrency, seats — where cost is $2–9 per account-month and the going price $20–79.

## Evidence

The adapter is already free. Cloudflare AI Gateway passes provider token prices through with no markup and charges 5% only on credits bought through Unified Billing ([pricing](https://developers.cloudflare.com/ai-gateway/reference/pricing/)). Vercel AI Gateway charges "no markup and no platform fee on tokens," BYOK included ([pricing](https://vercel.com/docs/ai-gateway/pricing)). OpenRouter — the closest thing to a pure reseller — charges 5.5% Standard and 8% Business, waives fees on BYOK below $25,000/month of list-price inference, then takes 5% ([pricing](https://openrouter.ai/pricing)). The moment a customer can paste their own key, your per-request price collapses to a 0–5% convenience fee, with list price their alternative.

The upstream seller's margin bounds yours: analyst estimates put frontier-lab API gross margins at ~50–65% in 2026, down from ~70–80% in 2023 ([Presenc](https://presenc.ai/research/cheap-ai-token-pricing-cliff-2026)). A reseller buying at list starts at 0%, before unpublished volume discounts. The layers that earn charge per seat: Helicone $79/mo Pro, $799/mo Team ([pricing](https://www.helicone.ai/pricing)); LiteLLM Enterprise as a self-hosted licence key ([docs](https://docs.litellm.ai/docs/enterprise)). Neither sells tokens by the request.

Velocity is the only axis with an auditable cost basis. Cloudflare Containers bill $0.000020/vCPU-second and $0.0000025/GiB-second: 1 vCPU / 6 GiB is ~$91/month at 24×7, ~$9/month at 10% duty ([pricing](https://developers.cloudflare.com/containers/pricing/)). E2B shows the going price for that primitive — $150/mo for 100 concurrent sandboxes, +$500/mo per extra 500 ([pricing](https://e2b.dev/pricing)).

The download premise needs checking. n8n, the category winner, does 695,682 npm downloads a month after seven years and ~$100M ARR (Sacra estimate, [summary](https://www.startupriders.com/p/n8n-growth-playbook)); cloudflare-os has 12,225 stars and 1,550 forks eight months in. Implied free-to-paid ratios are brutal: Grafana ~0.05% (20M+ [users](https://grafana.com/about/press/2023/06/13/grafana-ships-v10-on-10-year-anniversary-as-it-surpasses-20-million-users/), 10,000+ [customers](https://grafana.com/about/)); n8n ~0.6% (250k+ community, 1,400+ enterprise customers).

| What | Number | Source |
|---|---|---|
| Gateway spread on third-party tokens | Cloudflare 5% of credits; OpenRouter 5.5% / 8%; Vercel 0% | linked above |
| BYOK floor | 0% to $25k list-price/mo, then 5% (OpenRouter); 0% (Vercel) | linked above |
| Card fee on a $20 charge | $0.88 = 4.4% | stripe.com/pricing |
| Container, 1 vCPU / 6 GiB | $91/mo at 24×7; ~$9/mo at 10% duty | Cloudflare Containers |
| Concurrency market price | $150/mo per 100; +$500/mo per +500 | E2B |
| Own-model token cost basis | $0.011 per 1,000 neurons | Cloudflare Workers AI |
| n8n npm downloads / month | 695,682 | api.npmjs.org |
| cloudflare-os stars / forks | 12,225 / 1,550 | api.github.com |
| Implied free→paid: Grafana | ~0.05% | arithmetic |
| Implied free→paid: n8n | ~0.6% | arithmetic |

## Could not verify

No published free-to-paid conversion rate exists for n8n, Supabase, Grafana, GitLab, Sentry, PostHog or Cal.com — checked pricing, press and investor pages: none. The ratios above are my arithmetic on separately published numbers, not disclosed conversion. LiteLLM Enterprise list pricing is sales-gated; Portkey's per-request price is gone (page 404s; now Prisma AIRS AI Gateway). No evidence any reseller buys tokens below list, and OpenRouter's real credit-spread margin is undisclosed. Sentry and Cal.com: nothing.

## What to charge for instead (opinion)

Sell the runtime, not the tokens: a flat per-seat price including a container size and a concurrency allowance, BYOK the default, your key a paid convenience. Bundle what a solo operator cannot self-host well: backups, audit logs, SSO, spend caps, DLP. Inference then never touches your P&L.

Realistic gross margin per paid account: 60–70% on a $29–39 seat (~$18–27) if inference is BYOK or hard-capped; 35–45% if you include generous inference at cost. At 1,000 paying accounts that is ~$20k/month gross profit. Plan on that, not downloads.

## The one decision this should change

Stop metering LLM requests and meter the containers and concurrency you actually pay for, because a 5% spread on someone else's tokens is smaller than the fee you pay to collect it.
