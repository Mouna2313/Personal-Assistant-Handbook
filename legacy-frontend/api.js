/* Connects the app's screens to the Daybook backend: sign-in, saved records and photos.
   It exposes the small storage interface app.js already uses (window.claude.use), backed by the REST API. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);

  let markSignedIn;
  const signedIn = new Promise((resolve) => { markSignedIn = resolve; });

  async function api(path, opts) {
    opts = opts || {};
    const headers = opts.body && !(opts.body instanceof FormData) ? { "content-type": "application/json" } : {};
    let res;
    try { res = await fetch("/api" + path, { credentials: "same-origin", ...opts, headers }); }
    catch (e) { throw { code: "unavailable", message: "The server could not be reached" }; }
    if (res.status === 401) { showLogin(); throw { code: "unavailable", message: "Signed out" }; }
    if (!res.ok) throw { code: res.status === 413 ? "quota_exceeded" : res.status === 400 ? "invalid_argument" : "unavailable", message: "HTTP " + res.status };
    return res.status === 204 ? null : res.json();
  }

  /* ---- records ---- */
  const cache = {}, listeners = {};
  const snapshot = (c) => ({ docs: Object.keys(cache[c] || {}).sort().map((id) => ({ id, exists: true, data: () => cache[c][id] })) });
  const notify = (c) => (listeners[c] || []).forEach((fn) => fn(snapshot(c)));
  async function load(c) {
    const rows = await api("/docs/" + c);
    cache[c] = {};
    rows.forEach((r) => { cache[c][r.id] = r.data; });
    notify(c);
  }
  const db = {
    doc(path) {
      const [c, id] = path.split("/"), url = "/docs/" + c + "/" + encodeURIComponent(id);
      return {
        async set(data) { await api(url, { method: "PUT", body: JSON.stringify({ data }) }); (cache[c] = cache[c] || {})[id] = data; notify(c); },
        async delete() { await api(url, { method: "DELETE" }); if (cache[c]) delete cache[c][id]; notify(c); },
      };
    },
    collection(c) {
      return {
        onSnapshot(next, onError) {
          (listeners[c] = listeners[c] || []).push(next);
          load(c).catch((e) => { if (onError) onError(e); });
          return () => { listeners[c] = (listeners[c] || []).filter((fn) => fn !== next); };
        },
      };
    },
  };
  // Coming back to the tab picks up changes made on another device.
  let lastRefresh = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - lastRefresh < 30000) return;
    lastRefresh = Date.now();
    Object.keys(listeners).forEach((c) => load(c).catch(() => {}));
  });

  /* ---- photos ---- */
  const assets = {
    async upload(blob) {
      const form = new FormData();
      form.append("file", blob, "photo.jpg");
      try { const r = await api("/files", { method: "POST", body: form }); return { id: r.id, url: r.url, sizeBytes: r.sizeBytes, contentType: r.contentType }; }
      catch (e) { throw { code: e.code === "quota_exceeded" ? "too_large" : e.code === "invalid_argument" ? "unsupported_type" : "upstream_error", message: e.message }; }
    },
    async delete(id) { await api("/files/" + encodeURIComponent(id), { method: "DELETE" }); return { deleted: true }; },
  };

  window.claude = {
    async use(name) {
      await signedIn;
      return name === "db" ? db : name === "assets" ? assets : null;
    },
  };

  /* ---- small helpers ---- */
  // The server answers with { message } on a refused request; validation errors come as a list.
  async function post(path, body) {
    let res;
    try { res = await fetch("/api/auth/" + path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) }); }
    catch (e) { return { ok: false, message: "The server could not be reached. Try again." }; }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data };
    const message = res.status === 429 ? "Too many tries. Wait a minute and try again."
      : Array.isArray(data.message) ? data.message[0] : data.message || "That did not work. Try again.";
    return { ok: false, message: message.charAt(0).toUpperCase() + message.slice(1) };
  }
  function say(text, ok) { const m = $("#login-msg"); m.textContent = text; m.classList.toggle("ok", !!ok); }
  function toast(text) {
    let t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = text; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 6000);
  }

  /* ---- sign-in screen ---- */
  // "in" sign in, "up" create account, "forgot" ask for a reset link, "reset" choose a new password from an emailed link.
  let authMode = "in", resetToken = "", registrationOpen = true;
  function setAuthMode(mode) {
    authMode = mode;
    const linkFlow = mode === "forgot" || mode === "reset";
    document.querySelectorAll("#lf-tabs [data-auth]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.auth === mode)));
    $("#lf-tabs").hidden = linkFlow;
    $("#login-uptab").hidden = !registrationOpen;
    $("#lf-title").hidden = !linkFlow;
    $("#lf-title").textContent = mode === "forgot" ? "Enter your email and we will send you a link to choose a new password."
      : mode === "reset" ? "Choose a new password for your account." : "";
    $("#lf-namef").hidden = mode !== "up";
    $("#lf-emailf").hidden = mode === "reset";
    $("#lf-passf").hidden = mode === "forgot";
    $("#lf-passlabel").textContent = mode === "reset" ? "New password" : "Password";
    $("#lf-hint").hidden = mode !== "up" && mode !== "reset";
    $("#lf-pass").autocomplete = mode === "up" || mode === "reset" ? "new-password" : "current-password";
    $("#lf-submit").textContent = { in: "Sign in", up: "Create account", forgot: "Send reset link", reset: "Save new password" }[mode];
    $("#lf-forgot").hidden = mode !== "in";
    $("#lf-back").hidden = !linkFlow;
    say("");
  }

  async function showLogin(mode) {
    const el = $("#login");
    if (!el.hidden) return;
    el.hidden = false;
    let cfg = { google: false, registration: true };
    try { cfg = await (await fetch("/api/auth/config")).json(); } catch (e) { /* optional buttons stay hidden */ }
    registrationOpen = cfg.registration;
    $("#login-google").hidden = !cfg.google;
    $("#login-or").hidden = !cfg.google;
    setAuthMode(mode || "in");
    const why = new URLSearchParams(location.search).get("signin");
    if (why) say(why === "denied" ? "That Google account is not allowed to use this app."
      : why === "cancelled" ? "Sign-in was cancelled." : "Sign-in did not go through. Try again.");
  }

  /* ---- account: password and email confirmation ---- */
  let me = null;
  function openPasswordDialog() {
    const el = $("#modal");
    el.innerHTML = '<div class="sheetbox modalbox" role="dialog" aria-modal="true" aria-label="Password">'
      + '<div class="sheethead"><b>' + (me.hasPassword ? "Change password" : "Set a password") + '</b><button type="button" class="btn icon ghost" data-act="pcancel" aria-label="Close">✕</button></div>'
      + '<form id="pwform" class="stack" novalidate>'
      + (me.hasPassword ? '<div class="field"><label for="pw-cur">Current password</label><input id="pw-cur" type="password" autocomplete="current-password" maxlength="128" required></div>'
        : '<p class="small muted">You signed in with Google. Adding a password lets you also sign in with <span id="pw-email"></span> and that password.</p>')
      + '<div class="field"><label for="pw-new">New password</label><input id="pw-new" type="password" autocomplete="new-password" maxlength="128" required><span class="small muted">At least 8 characters.</span></div>'
      + '<p class="small" id="pw-msg" role="status"></p>'
      + '<button class="btn primary" type="submit">Save password</button></form></div>';
    const emailSlot = $("#pw-email");
    if (emailSlot) emailSlot.textContent = me.email;
    el.hidden = false;
    $("#drawer").hidden = true;
  }
  // These buttons hold an icon and a label once the app has drawn them, so only the label is replaced.
  function setLabel(id, text) { const btn = $(id); (btn.querySelector("span") || btn).textContent = text; }
  function paintAccount() {
    setLabel("#pwbtn", me.hasPassword ? "Change password" : "Set a password");
    $("#verifybtn").hidden = me.emailVerified;
    $("#acct-email").textContent = me.email + (me.emailVerified ? "" : " (not confirmed)");
  }

  document.addEventListener("click", async (e) => {
    const tab = e.target.closest("[data-auth]");
    if (tab) setAuthMode(tab.dataset.auth);
    if (e.target.closest("#pwbtn") && me) openPasswordDialog();
    if (e.target.closest("#verifybtn") && me) {
      const r = await post("verify/resend");
      $("#drawer").hidden = true;
      toast(!r.ok ? r.message : r.data.sent ? "Confirmation email sent to " + me.email + "." : "A confirmation email was sent a moment ago. Check your inbox.");
    }
    if (e.target.closest("#signout")) {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
      location.href = "/";
    }
  });

  document.addEventListener("submit", async (e) => {
    if (e.target.id === "login-form") {
      e.preventDefault();
      const email = $("#lf-email").value.trim(), password = $("#lf-pass").value, btn = $("#lf-submit");
      if (authMode !== "reset" && !email) { say("Enter your email."); return; }
      if (authMode !== "forgot" && !password) { say("Enter your password."); return; }
      if ((authMode === "up" || authMode === "reset") && password.length < 8) { say("Password must be at least 8 characters."); return; }
      btn.disabled = true; say("");
      const r = authMode === "up" ? await post("register", { name: $("#lf-name").value.trim() || undefined, email, password })
        : authMode === "forgot" ? await post("forgot", { email })
        : authMode === "reset" ? await post("reset", { token: resetToken, newPassword: password })
        : await post("login", { email, password });
      btn.disabled = false;
      if (!r.ok) { say(r.message); return; }
      if (authMode === "forgot") { say("If that email has an account, a reset link is on its way. It works for one hour.", true); return; }
      location.href = "/";
    }
    if (e.target.id === "pwform") {
      e.preventDefault();
      const cur = $("#pw-cur"), next = $("#pw-new").value, msg = $("#pw-msg");
      if (next.length < 8) { msg.textContent = "Password must be at least 8 characters."; return; }
      const r = await post("password", { currentPassword: cur ? cur.value : undefined, newPassword: next });
      if (!r.ok) { msg.textContent = r.message; return; }
      me.hasPassword = true; paintAccount();
      const el = $("#modal"); el.hidden = true; el.innerHTML = "";
      toast("Password saved. Other devices have been signed out.");
    }
  });

  window.addEventListener("hashchange", () => { if (/^#(reset|verify)=/.test(location.hash)) location.reload(); });

  (async function start() {
    // Emailed links carry their secret after the # so it is never sent to the server in a page address or a log.
    const hash = new URLSearchParams(location.hash.slice(1)), verifyToken = hash.get("verify");
    resetToken = hash.get("reset") || "";
    if (resetToken || verifyToken) history.replaceState(null, "", location.pathname + location.search);
    if (resetToken) { showLogin("reset"); return; }
    const verified = verifyToken ? await post("verify", { token: verifyToken }) : null;

    let res = null;
    try { res = await fetch("/api/auth/me", { credentials: "same-origin" }); } catch (e) { /* treated as signed out */ }
    if (!res || !res.ok) {
      await showLogin();
      if (verified) say(verified.ok ? "Email confirmed. You can sign in." : verified.message, verified.ok);
      return;
    }
    me = await res.json();
    if (verified) toast(verified.ok ? "Email confirmed." : verified.message);
    paintAccount();
    const first = (me.name || "").trim().split(/\s+/)[0] || "";
    window.USER_FIRST = first;
    const title = first ? first + "’s Daybook" : "Daybook";
    document.title = title;
    $("#apptitle").textContent = title;
    $("#drawertitle").textContent = title;
    if (new URLSearchParams(location.search).has("signin")) history.replaceState(null, "", "/");
    markSignedIn();
  })();
})();
