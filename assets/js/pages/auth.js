(function () {
  var P = PAH, $ = P.$, mode = "login";
  var next = P.qs("next"); next = next && /^[\w-]+\.html(\?[\w=&%.\-]*)?$/.test(next) ? next : null;
  function setMode(m) {
    mode = m; $("#auth-title").textContent = m === "login" ? "Welcome back" : "Create your account";
    $("#auth-sub").textContent = m === "login" ? "Log in to order, track deliveries and manage your account." : "Sign up to order from local shops across Dharamshala.";
    P.$$("[data-auth-tab]").forEach(function (t) { var on = t.getAttribute("data-auth-tab") === m; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", on); });
    P.$$(".signup-only").forEach(function (e) { e.hidden = m === "login"; P.$$("input", e).forEach(function (i) { if (m === "login") i.removeAttribute("required"); else i.setAttribute("required", ""); }); });
    $("#auth-submit").textContent = m === "login" ? "Log in" : "Create account";
    $("#auth-form").elements.password.autocomplete = m === "login" ? "current-password" : "new-password";
  }
  P.$$("[data-auth-tab]").forEach(function (t) { t.addEventListener("click", function () { setMode(t.getAttribute("data-auth-tab")); }); });
  setMode(P.qs("mode") === "signup" ? "signup" : "login");
  if (!P.LIVE) { var h = $("#demo-hint"); h.hidden = false; }
  P.getSession().then(function (s) { if (s) location.replace(next || "account.html"); });
  $("#auth-form").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target; if (!P.checkFields(f)) return;
    var btn = $("#auth-submit"), label = btn.textContent; btn.disabled = true; btn.textContent = "Please wait\u2026"; $("#auth-error").hidden = true;
    var p = mode === "login" ? P.api.signIn(f.elements.email.value, f.elements.password.value) : P.api.signUp({ email: f.elements.email.value, password: f.elements.password.value, name: f.elements.full_name.value, phone: f.elements.phone.value });
    p.then(function () { location.href = next || "account.html"; }).catch(function (err) { btn.disabled = false; btn.textContent = label; var b = $("#auth-error"); b.textContent = err.message; b.hidden = false; });
  });
})();
