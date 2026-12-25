/**
 * www.glaudegode.com — the GlaudeGode marketing site.
 *
 * Serves the static page from ./public and accepts waitlist signups at POST /api/waitlist.
 * There is deliberately no billing code here: checkout belongs on the app domain
 * (os.glaudegode.com), not on the marketing domain.
 *
 * Bindings (see wrangler.jsonc):
 *   ASSETS   — static assets, directory ./public
 *   WAITLIST — KV namespace holding one key per lead: "lead:<email>"
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_LEADS = 20000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/waitlist") {
      if (request.method === "POST") return addLead(request, env);
      if (request.method === "GET") return json({ count: await countLeads(env) });
      return json({ error: "Method not allowed" }, 405);
    }

    const response = await env.ASSETS.fetch(request);
    return withHeaders(response, url.pathname);
  },
};

async function addLead(request, env) {
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json({ error: "Couldn't read that form. Please try again." }, 400);
  }

  const email = String(body.email || "").trim().toLowerCase();
  const company = String(body.company || "").trim().slice(0, 120);
  const size = String(body.size || "").trim().slice(0, 24);

  if (!EMAIL_RE.test(email) || email.length > 200) {
    return json({ error: "Enter a valid work email." }, 400);
  }

  const key = `lead:${email}`;
  const existing = await env.WAITLIST.get(key);
  if (existing) {
    return json({ ok: true, duplicate: true, count: await countLeads(env) });
  }

  const count = await countLeads(env);
  if (count >= MAX_LEADS) {
    return json({ error: "The list is full — email team@glaudegode.com." }, 409);
  }

  await env.WAITLIST.put(
    key,
    JSON.stringify({ email, company, size, at: new Date().toISOString(), ua: request.headers.get("user-agent") || "" }),
  );

  return json({ ok: true, duplicate: false, count: count + 1 });
}

async function readBody(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) return await request.json();
  const form = await request.formData();
  return Object.fromEntries(form.entries());
}

async function countLeads(env) {
  let count = 0;
  let cursor;
  do {
    const page = await env.WAITLIST.list({ prefix: "lead:", cursor });
    count += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return count;
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function withHeaders(response, pathname) {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  if (pathname === "/" || pathname.endsWith(".html")) {
    headers.set(
      "content-security-policy",
      [
        "default-src 'none'",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "form-action 'self'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
    );
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
