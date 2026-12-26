# Licence and trademark: a commercial SaaS on a fork of Cloudflare OS + DeepSeek Harness

_Research brief, captured verbatim._

# Licence and trademark: a commercial SaaS on a fork of Cloudflare OS + DeepSeek Harness

**Direct answer.** Sell it closed-source at any price, publishing nothing: Apache-2.0 and MIT are permissive, and Apache-2.0 has no network clause, so serving modified code creates no copyleft duty. Your real constraints are trademark — no "Cloudflare" in the product name — and one bundled dependency under a commercial contract.

## 1. Apache-2.0 (§4, https://www.apache.org/licenses/LICENSE-2.0)

**§4(a)** give recipients the licence; **§4(b)** mark modified files with change notices; **§4(c)** retain all copyright, patent, trademark and attribution notices; **§4(d)** propagate a NOTICE file — **not triggered**, as cloudflare-os ships none (22 root entries, LICENSE only).

§4's closing paragraph lets you "provide additional or different license terms" for the derivative as a whole — the clause keeping your desktop shell, apps API and MCP servers proprietary. Licence text goes at the fork root and in anything given a recipient. A public fork is still a distribution, so §4(a)-(c) bind your repo even without a binary.

## 2. Network serving adds nothing

§4's only trigger is "You may reproduce and distribute copies of the Work". In its 11,358 bytes, "network" appears **0 times**, "remote" **0**, "SaaS" **0**. Unlike AGPL-3.0 §13 (https://www.gnu.org/licenses/agpl-3.0.en.html), there is no source-to-network-users clause. No copies, no duty.

## 3. Trademark is the binding constraint

§6 grants no right to "the trade names, trademarks, service marks, or product names of the Licensor"; Cloudflare's rules (https://www.cloudflare.com/trademark/) go further:

- **Product name — no.** You may not "incorporate Cloudflare trademarks or branding into your own product name, service names, trademarks, logos, or company names."
- **Marketing copy — yes, word marks only**, with ® or ™ on first use and an attribution line at the foot of the page. Logos need written permission — drop `logo.svg`.
- **Compatibility statement — yes**, in their approved phrasings ("runs on", "for use with", "compatible with"): "compatible with Cloudflare® OS" is clean, "Cloudflare OS for X" is not.
- **No implied endorsement.** "Cloudflare OS" is absent from their 54-mark list — itself "illustrative, non-exhaustive" — but **"Cloudflare Gatekeeper™" is listed** and the fork ships **22 `gatekeeper-*` packages**.

## 4. MIT — plus one component that isn't

MIT (https://github.com/deepseek-ai/deepseek-harness/blob/master/LICENSE, 1,065 bytes) requires only that the notice travel with "all copies or substantial portions", and permits sublicensing and proprietary combination. DeepSeek's THIRD_PARTY_NOTICES.md lists the only copyleft-adjacent items — `eslint-plugin-sonarjs` (LGPL-3.0-only), `lightningcss` (MPL-2.0) — both "development tooling … not linked into or distributed with any DeepSeek Harness artifact."

But `@anthropic-ai/claude-agent-sdk` is "SEE LICENSE IN README.md", whose README says use "is governed by Anthropic's Commercial Terms of Service, including when you use it to power products and services you make available to your own customers" (https://www.anthropic.com/legal/commercial-terms).

## 5. Three questions, one billable hour

1. Do Anthropic's Commercial Terms let us bundle the Claude Code payload into a paid product — and if not, is "harness without the SDK" the fix?
2. Here is our landing page: is "AI OS — compatible with Cloudflare® OS" plus our attribution line enough, or do we need permission?
3. Does our fork plus an in-app notices page discharge §4(a)-(c) — and do the 22 `gatekeeper-*` names expose us on the Gatekeeper mark?

## Numbers

| Item | Verified value |
| --- | --- |
| Apache-2.0 text | 11,358 bytes; "network"/"remote"/"SaaS" = 0/0/0 |
| cloudflare-os LICENSE | 10,174 bytes; no copyright line |
| NOTICE files in cloudflare-os | 0 (22 root entries) |
| Cloudflare word marks published | 54; "Cloudflare OS": no |
| deepseek-harness notices | LGPL-3.0: 1, MPL-2.0: 1 (both dev-only) |
| Non-permissive bundled deps | 1 (`@anthropic-ai/claude-agent-sdk`) |

## Could not verify

- **Whether "Cloudflare OS" is registered** anywhere; none found, list non-exhaustive.
- **Cloudflare's stance on commercial forks.** CONTRIBUTING says "not seeking outside contribution" but is silent on resale.
- **Every DeepSeek notice entry** (238 MIT, 30 Apache-2.0); the vendored Cordis framework and Python-wheel libraries are unaudited.

## The one decision this should change

Ship as "AI OS" with one attributed "compatible with Cloudflare® OS" line and no Cloudflare marks in the product, and settle the Anthropic bundling question before your first invoice — that, not Apache-2.0, can stop you charging.
