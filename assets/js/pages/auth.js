(function () {
  var P = PAH, $ = P.$, mode = "login";
  var next = P.qs("next"); next = next && /^[\w-]+\.html(\?[\w=&%.\-]*)?$/.test(next) ? next : null;
  var TXT = {
    login: ["Welcome back", "Log in to order, track deliveries and manage your account.", "Log in"],
    signup: ["Create your account", "Sign up to order from local shops across Dharamshala.", "Create account"],
    forgot: ["Reset your password", "Enter your email and we\u2019ll send you a link to choose a new password.", "Send reset link"],
    reset: ["Choose a new password", "Enter a new password for your account.", "Update password"]
  };
  function showErr(msg, info) { var e = $("#auth-error"), i = $("#auth-info"); e.hidden = true; i.hidden = true; if (!msg) return; var box = info ? i : e; box.textContent = msg; box.hidden = false; }
  function setMode(m) {
    mode = m; $("#auth-title").textContent = TXT[m][0]; $("#auth-sub").textContent = TXT[m][1]; $("#auth-submit").textContent = TXT[m][2]; showErr(""); $("#resend-wrap").hidden = true;
    P.$$("[data-modes]").forEach(function (el) {
      var on = el.getAttribute("data-modes").split(" ").indexOf(m) >= 0; el.hidden = !on;
      P.$$("input", el).forEach(function (i) { if (on && i.hasAttribute("data-req")) i.setAttribute("required", ""); else i.removeAttribute("required"); P.setError(i, ""); });
    });
    $("#auth-tabs").hidden = m === "forgot" || m === "reset";
    P.$$("[data-auth-tab]").forEach(function (t) { var on = t.getAttribute("data-auth-tab") === m; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", on); });
    $("#au-pass-label").textContent = m === "reset" ? "New password *" : "Password *";
    $("#auth-form").elements.password.autocomplete = m === "login" ? "current-password" : "new-password";
  }
  P.$$("[data-auth-tab]").forEach(function (t) { t.addEventListener("click", function () { setMode(t.getAttribute("data-auth-tab")); }); });
  $("#forgot-link").addEventListener("click", function () { setMode("forgot"); }); $("#back-login").addEventListener("click", function () { history.replaceState(null, "", "auth.html"); setMode("login"); });
  if (!P.LIVE) { $("#demo-hint").hidden = false; }
  var wantReset = P.qs("mode") === "reset";
  setMode(wantReset ? "reset" : P.qs("mode") === "signup" ? "signup" : "login");
  P.getSession().then(function (s) {
    if (wantReset) { if (!s) { setMode("forgot"); showErr("This reset link has expired or was already used. Enter your email to get a new one."); } return; }
    if (s) location.replace(next || "account.html");
  }).catch(function (e) { showErr(e.message); });
  $("#resend-btn").addEventListener("click", function () {
    var em = $("#auth-form").elements.email.value; if (!em) return showErr("Enter your email above first.");
    P.api.resendConfirmation(em).then(function () { showErr("Confirmation email sent to " + em + ". Check your inbox and spam folder.", true); }).catch(function (e) { showErr(e.message); });
  });
  $("#auth-form").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target; if (!P.checkFields(f)) return;
    var btn = $("#auth-submit"), label = btn.textContent; btn.disabled = true; btn.textContent = "Please wait\u2026"; showErr(""); $("#resend-wrap").hidden = true;
    var p;
    if (mode === "login") p = P.api.signIn(f.elements.email.value, f.elements.password.value);
    else if (mode === "signup") p = P.api.signUp({ email: f.elements.email.value, password: f.elements.password.value, name: f.elements.full_name.value, phone: f.elements.phone.value });
    else if (mode === "forgot") p = P.api.resetPassword(f.elements.email.value).then(function () { var x = new Error("If an account exists for " + f.elements.email.value.trim() + ", a password reset link is on its way. Check your inbox and spam folder."); x.info = true; throw x; });
    else p = P.api.updatePassword(f.elements.password.value).then(function () { P.toast("Password updated."); return null; });
    p.then(function () { location.href = mode === "reset" ? "account.html" : (next || "account.html"); })
      .catch(function (err) { btn.disabled = false; btn.textContent = label; showErr(err.message, !!err.info); if (err.needsConfirm) $("#resend-wrap").hidden = false; });
  });
})();
