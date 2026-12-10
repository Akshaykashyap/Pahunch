(function () {
  var cfg = window.PAHUNCH_CONFIG || {}, list = document.getElementById("diag-list");
  var items = [];
  function add(state, title, detail) { items.push('<li class="' + state + '"><strong>' + (state === "ok" ? "\u2705 " : state === "bad" ? "\u274c " : "\u26a0\ufe0f ") + title + "</strong>" + (detail ? "<span>" + detail + "</span>" : "") + "</li>"); list.innerHTML = items.join(""); }
  var mask = function (s) { s = String(s || ""); return s.length > 14 ? s.slice(0, 8) + "\u2026" + s.slice(-4) : s; };
  function jwt(t) { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return null; } }
  async function run() {
    var url = String(cfg.SUPABASE_URL || "").trim(), key = String(cfg.SUPABASE_ANON_KEY || "").trim().replace(/^["']|["']$/g, "");
    if (!url && !key) { add("warn", "Demo mode", "Both values in <code>assets/js/config.js</code> are empty, so the site runs in demo mode (data only in each visitor\u2019s own browser). Fill <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code>, commit and deploy."); return fnCheck(); }
    var u; try { u = new URL(url); } catch (e) { add("bad", "SUPABASE_URL is not a valid link", "You have: <code>" + (url || "(empty)") + "</code>. It must look like <code>https://abcdefghijklmnop.supabase.co</code> (Supabase \u2192 Project Settings \u2192 API \u2192 Project URL)."); return fnCheck(); }
    if (/(^|\.)supabase\.com$/.test(u.hostname)) { add("bad", "SUPABASE_URL is the dashboard link", "Use the <b>Project URL</b> from Project Settings \u2192 API, not the browser address of the dashboard."); return fnCheck(); }
    if (u.pathname.length > 1 || u.search) add("warn", "SUPABASE_URL has extra text", "Using only <code>" + u.origin + "</code>. Remove anything after <code>.supabase.co</code> in config.js.");
    add("ok", "Project URL looks right", "<code>" + u.origin + "</code>");
    var jp = key.indexOf("eyJ") === 0 ? jwt(key) : null;
    if (!key) { add("bad", "SUPABASE_ANON_KEY is empty", "Paste the <b>anon / public</b> key (or the <b>publishable</b> key) from Project Settings \u2192 API."); return fnCheck(); }
    if (key.indexOf("sb_secret_") === 0 || (jp && jp.role === "service_role")) { add("bad", "SECRET key pasted in config.js \u2014 remove it now!", "That key gives full database access to anyone who views your site. Delete it from config.js, use the <b>anon</b> key instead, and in Supabase regenerate the secret key (it has been exposed)."); return fnCheck(); }
    add("ok", "Key type: " + (jp ? "anon (legacy JWT)" : key.indexOf("sb_publishable_") === 0 ? "publishable" : "unknown format"), "<code>" + mask(key) + "</code>" + (jp && jp.role !== "anon" ? " \u2014 role is <b>" + jp.role + "</b>, expected anon." : ""));
    var H = { apikey: key }; if (jp) H.Authorization = "Bearer " + key;
    try {
      var r = await fetch(u.origin + "/auth/v1/settings", { headers: H });
      if (r.ok) { var st = await r.json(); add("ok", "Supabase is reachable (auth)", "Email sign-up: <b>" + (st.external && st.external.email === false ? "disabled \u2014 enable Email provider" : "enabled") + "</b>. Confirm email: <b>" + (st.mailer_autoconfirm ? "OFF (customers can log in right after signing up)" : "ON (customers must click an email link before logging in)") + "</b>." + (st.disable_signup ? " <b>New sign-ups are disabled!</b>" : "")); if (!st.mailer_autoconfirm) add("warn", "\u201cConfirm email\u201d is ON", "For launch you may want it OFF: Supabase \u2192 Authentication \u2192 Sign In / Providers \u2192 Email \u2192 turn off \u201cConfirm email\u201d. Users who signed up while it was ON must confirm their email (or be deleted and sign up again)."); }
      else add("bad", "Supabase answered with an error (" + r.status + ")", "Check the URL and key above. A wrong key gives 401; a paused project gives 5xx.");
    } catch (e) { add("bad", "Cannot reach " + u.origin, "This is the \u201cFailed to fetch\u201d error. Usual causes: a typo in <code>SUPABASE_URL</code> (copy it again), the project is paused/deleted (open the Supabase dashboard), or you are offline."); return fnCheck(); }
    try {
      var hr = await fetch(u.origin + "/rest/v1/rpc/pahunch_health", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, H), body: "{}" });
      if (hr.ok) {
        var h = await hr.json();
        add(h.place_order ? "ok" : "bad", "Ordering functions installed", h.place_order ? "" : "Run <code>supabase/schema.sql</code> in the SQL Editor.");
        add(h.active_shops > 0 ? "ok" : "warn", "Shops in database", h.active_shops > 0 ? h.active_shops + " active shop(s)." : "No shops yet \u2014 run <code>supabase/seed.sql</code> for samples, or add shops in the admin panel.");
        add(h.leads ? "ok" : "bad", "Website-forms table exists", h.leads ? "" : "Run the latest <code>supabase/schema.sql</code>.");
        add(h.rider_info ? "ok" : "warn", "Order workflow update installed", h.rider_info ? "" : "Run <code>supabase/update-002-order-workflow.sql</code> in the SQL Editor (shows the rider\u2019s name and phone on the customer\u2019s order page).");
        add(h.profile_address ? "ok" : "bad", "Profile address column exists", h.profile_address ? "" : "Run <code>supabase/update-001-profile-address.sql</code> in the SQL Editor (needed to save the address on the dashboard).");
      } else {
        var sr = await fetch(u.origin + "/rest/v1/shops?select=id&limit=1", { headers: H });
        if (sr.ok) add("bad", "Database is older than this website", "Run <code>supabase/update-001-profile-address.sql</code> (and the latest <code>schema.sql</code>) in the Supabase SQL Editor.");
        else add("bad", "Database tables are missing (" + sr.status + ")", "Run <code>supabase/schema.sql</code>, then <code>seed.sql</code>, in Supabase \u2192 SQL Editor.");
      }
    } catch (e) { add("bad", "Database request failed", String(e && e.message || e)); }
    await fnCheck();
  }
  async function fnCheck() {
    try {
      var r = await fetch("/.netlify/functions/razorpay-order?check=1"), t = await r.text(), j = null; try { j = JSON.parse(t); } catch (e) {}
      if (r.status === 404) add("warn", "Payment functions not found", "Online payments need the site to be deployed from GitHub with the <code>netlify/functions</code> folder (drag-and-drop deploys don\u2019t run functions). Cash on delivery works without them.");
      else if (j && j.env) {
        var miss = Object.keys(j.env).filter(function (k) { return !j.env[k]; });
        add("ok", "Payment functions are deployed", "Netlify Functions respond.");
        add(miss.length ? "bad" : "ok", miss.length ? "Missing Netlify variables" : "All 5 Netlify variables are set", miss.length ? "Add: <code>" + miss.join("</code>, <code>") + "</code> in Netlify \u2192 Project configuration \u2192 Environment variables, then redeploy." : "");
        if (j.razorpay) add(j.razorpay.ok ? "ok" : "bad", j.razorpay.ok ? "Razorpay accepts your keys (" + j.razorpay.mode + " mode)" : "Razorpay rejected the request (" + j.razorpay.status + ")", j.razorpay.ok ? "Online payments should work." : (j.razorpay.message || ""));
      } else add("ok", "Payment functions are deployed", "Netlify Functions respond (redeploy with the latest files to see the Razorpay key check).");
    } catch (e) { add("warn", "Could not check payment functions", "Open this page on your Netlify site (not from a local file)."); }
    add("ok", "Done", "Fix any \u274c above, redeploy, and refresh this page.");
  }
  run().catch(function (e) { add("bad", "Unexpected error", String(e && e.message || e)); });
})();
