# Cheaper agent execution: crowded, not empty — and the one unoccupied claim

_Research brief, captured verbatim._

**The market is not empty. It is crowded at the layer you would sell into, and the technique at the centre of your harness is already published for free by Anthropic and Cloudflare.** The genuinely unoccupied claim is narrower than "99% cheaper LLM work": it is *outcome-priced agent execution* — a guaranteed price per completed task — which nobody currently sells.

## Evidence

**Token-price reduction is commoditised to zero margin.** [OpenRouter](https://openrouter.ai/docs/faq) passes provider pricing through with no markup and monetises a 5.5% purchase fee. [Vercel AI Gateway](https://vercel.com/docs/ai-gateway/pricing) charges "no markup and no platform fee on tokens." [Cloudflare AI Gateway](https://developers.cloudflare.com/ai-gateway/reference/pricing/) gives caching, rate limiting and analytics away free. [Portkey is now Prisma AIRS AI Gateway](https://www.portkey.ai/) under Palo Alto Networks (GA July 2026) and sells governance, not savings. No gateway publishes a savings percentage, because none of them create one.

**Provider caching already delivers most of your 96%.** Anthropic, OpenAI, Gemini and DeepSeek all publish cached-input discounts of 90–98%, applied with one request field. Your 30x is real but largely purchasable for free; the durable asset is the slicing that sustains a 99.9% hit rate at 650K tokens, which is a skill, not a SKU.

**The harness idea itself is public.** Anthropic's [Code execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp) reports cutting context from 150,000 to 2,000 tokens — 98.7% — by presenting tools as code rather than model-visible definitions, and Cloudflare published the same insight as "Code Mode." Your architectural thesis is the vendor's reference architecture.

**Cost observability is a funded category.** [Finout](https://www.finout.io/finops-for-ai) sells "FinOps for AI" across four AI billing layers and already markets *cost per outcome* — cost-per-commit, per-request, per-resolved-ticket — as a dashboard metric. [Vantage](https://www.vantage.sh/pricing) and [CloudZero](https://www.cloudzero.com/pricing/) sell the same control plane; [Helicone](https://www.helicone.ai/pricing), [Langfuse](https://langfuse.com/pricing), [LangSmith](https://www.langchain.com/pricing) and [LiteLLM](https://docs.litellm.ai/docs/enterprise) cover tracing and gateway spend.

**Outcome pricing exists — but only in customer service.** [Intercom Fin](https://www.intercom.com/pricing) charges $0.99 per outcome, refunded if the conversation reopens. That is the pricing model you'd want, already proven, in a different category.

## Numbers

| Provider | Cached read vs base input | Write cost |
|---|---|---|
| Anthropic | 0.10x (-90%); 0.05x Opus 5.6/Sonnet 5.6; 0.025x Fable/Mythos 5.2 | 1.25x (5 min), 2x (1 hr) |
| OpenAI | 0.10x (-90%); 0.05x on GPT-6.1/6.2/6.3 Astra, Sol, Terra | 1.25x (30 min), 2.5x (12 hr) |
| Gemini | 0.05x (-95%) Gemini 4; 0.10x (-90%) Gemini 3.x | free now; 1.25x from 12 Jan 2027 |
| DeepSeek Flash | $0.003 vs $0.15 per Mtok off-peak (-98%) | n/a |
| DeepSeek V4 Pro | $0.022 vs $0.66 per Mtok off-peak (-96.7%) | n/a |

| Vendor | Price model | Published savings |
|---|---|---|
| OpenRouter | 5.5% purchase fee ($0.80 min) | none |
| Vercel / Cloudflare gateways | $0 markup; 5% on Cloudflare credits | none |
| LiteLLM / Portkey | OSS free / enterprise quote | none |
| Helicone | $79, $799 per month + usage | none first-party |
| Langfuse | $29 / $199 / $2,499 per month | none |
| LangSmith | $39 per seat + $1 per LSU | none |
| Finout / Vantage / CloudZero | free tier, then quote | none audited |
| Intercom Fin | $0.99 per resolved outcome | 79% resolution (customer-quoted) |

## Could not verify

No vendor publishes audited, reproducible savings on named customer workloads; every figure above is self-reported list pricing or a vendor blog. Portkey, LiteLLM, Finout and CloudZero are quote-only, so their real cost is unknown. I found no credible sizing for "agent cost reduction" as a category, and no independent audit of your own 43.65B-token, $407.49 telemetry. Intercom's 79% resolution rate is a testimonial, not a filing.

## The one decision this should change

Sell a guaranteed price per completed task — with a public cost-per-successful-task benchmark — rather than a cheaper harness, because the 96% you are proud of is a free checkbox and the only thing a buyer will pay margin for is someone else carrying the cost risk.
