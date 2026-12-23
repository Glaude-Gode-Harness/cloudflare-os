# www.glaudegode.com — marketing site

A standalone Worker for the GlaudeGode public site. It serves one static page and accepts
waitlist signups. It is deliberately **not** part of the Cloudflare OS monorepo build: its own
`wrangler.jsonc`, its own deploy, no pnpm workspace entry.

## What it is

- `public/index.html` — the page: a static rendering of the GlaudeGode site (design and copy from
  the "GlaudeGode — AI OS Harness" gadget in the Workshop). All CSS is inline in that file.
- `public/app.js` — the waitlist form: posts to `/api/waitlist` and reports the result in place.
- `worker.js` — serves the assets, handles `POST /api/waitlist` and `GET /api/waitlist`
  (returns the count), and sets security headers (CSP, nosniff, referrer policy).
- `wrangler.jsonc` — Worker config: assets binding, `run_worker_first` for `/api/*`, KV namespace.

Leads are stored in KV, one key per address (`lead:<email>`), so a repeat signup is idempotent
rather than a duplicate row. `GET /api/waitlist` counts them by listing the prefix — fine at
waitlist volumes; move to a Durable Object or D1 if the list grows large.

## Deploy

```sh
cd www-glaudegode
npm i -D wrangler            # or use npx

npx wrangler kv namespace create WAITLIST
# paste the returned id into wrangler.jsonc (replacing <WAITLIST_KV_NAMESPACE_ID>)

npx wrangler deploy          # first deploy lands on <name>.<subdomain>.workers.dev
```

Check it on the `workers.dev` URL before attaching a domain. `POST /api/waitlist` from the page
should return `{"ok":true,...}`.

## Attaching the domain

1. **DNS.** `www.glaudegode.com` (and the apex) must point at Cloudflare. If an old `www` record
   still exists — a CNAME to a previous host, or a Worker route on a Worker that no longer serves
   the site — remove it first, or the new Worker will not receive traffic.
2. **Custom domain.** Uncomment the `routes` block in `wrangler.jsonc` and redeploy:

   ```jsonc
   "routes": [
     { "pattern": "www.glaudegode.com", "custom_domain": true },
     { "pattern": "glaudegode.com", "custom_domain": true }
   ]
   ```

   `custom_domain: true` makes Cloudflare create the DNS record and issue the certificate. An apex
   domain needs the zone on Cloudflare's nameservers (it cannot be a plain CNAME).

## Not in here, on purpose

- **No Stripe.** Checkout and the billing portal belong on the app domain, not the marketing
  domain: the existing `pidea-web` pattern (customer creation, checkout sessions, billing portal,
  subscription upsert) is the right code to reuse, with `LICENSE_TENANT = "glaudegode"` and
  `glaudegode.com` return URLs — but running it here would put a second copy of the billing app,
  and its Stripe keys, behind `www`.
- **No signup/login.** The page captures intent; the app at `os.glaudegode.com` owns accounts.

## Known limitation: the page is a rendering, not source

`public/index.html` is a static capture of the gadget's DOM with its CSS. That makes it faithful
and cheap, but the markup is minified into a few very long lines, so editing copy by hand is
unpleasant. Two interactive bits from the gadget are frozen at their rendered values:

- the savings calculator (spend/seats sliders),
- the monthly/annual pricing toggle.

The audit feed in the governance section is decorative either way. To bring those back, port the
gadget's modules (`sections/savings.js`, `sections/pricing.js`, `lib/ui.js`, `styles*.js`) into
`public/` as real files and drive the page from them — the design is already modular there.

## Roadmap for this Worker

1. Replace the rendered page with the ported modules above (real source, live calculator).
2. Add `/dashboard` → redirect to the app, and a `/signup` → app signup, so the funnel is one click.
3. Move leads out of KV into the same store the product uses, once accounts exist.
