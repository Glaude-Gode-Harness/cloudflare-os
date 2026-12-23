// Waitlist form for the GlaudeGode marketing site.
//
// The page itself is a static rendering (see README.md), so this script does the one thing a
// static page can't: submit the form to /api/waitlist and report the result in place.

const form = document.querySelector("form.form");

if (form) {
  const message = form.querySelector(".form-msg");
  const button = form.querySelector('button[type="submit"]');

  // The page's own stylesheet styles .form-msg.ok and .form-msg.err.
  const say = (text, kind) => {
    if (!message) return;
    message.textContent = text;
    message.className = kind ? `form-msg ${kind}` : "form-msg";
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      say("Enter a valid work email.", "err");
      form.querySelector("#gg-email")?.focus();
      return;
    }

    button?.setAttribute("disabled", "");
    say("", "");

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          company: data.get("company") || "",
          size: data.get("size") || "",
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        say(result.error || "That didn't go through. Please try again.", "err");
        return;
      }

      form.reset();
      say(
        result.duplicate
          ? "You're already on the list — we'll be in touch."
          : "You're on the list. Check your inbox for the setup guide.",
        "ok",
      );
    } catch {
      say("Network hiccup — please try again.", "err");
    } finally {
      button?.removeAttribute("disabled");
    }
  });
}
