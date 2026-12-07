(function () {
  "use strict";
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };

  /* ---------- Mobile menu ---------- */
  var menu = $("#mobile-menu");
  var toggles = $$("[data-menu-toggle]");
  function setMenu(open) {
    if (!menu) return;
    menu.hidden = !open;
    doc.body.classList.toggle("is-locked", open);
    toggles.forEach(function (t) { t.setAttribute("aria-expanded", String(open)); });
    if (open) { var c = $("[data-menu-close]", menu); if (c) c.focus(); }
  }
  toggles.forEach(function (t) {
    t.addEventListener("click", function () { setMenu(t.hasAttribute("data-menu-close") ? false : true); });
  });
  if (menu) {
    $$("a", menu).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    $$("[data-modal-open]", menu).forEach(function (b) { b.addEventListener("click", function () { setMenu(false); }); });
  }
  window.addEventListener("resize", function () { if (window.innerWidth >= 1100 && menu && !menu.hidden) setMenu(false); });

  /* ---------- Modals ---------- */
  var layer = $("#modal-layer");
  var lastFocus = null;
  function openModal(name) {
    if (!layer) return;
    var card = $('[data-modal-card="' + name + '"]', layer);
    if (!card) return;
    lastFocus = doc.activeElement;
    $$("[data-modal-card]", layer).forEach(function (c) { c.hidden = c !== card; });
    layer.hidden = false;
    doc.body.classList.add("is-locked");
    var focusTarget = $(".btn", card) || $(".modal-close", card);
    if (focusTarget) focusTarget.focus();
    layer.setAttribute("aria-labelledby", card.getAttribute("data-title-id"));
  }
  function closeModal() {
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    if (!menu || menu.hidden) doc.body.classList.remove("is-locked");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.PAHUNCH = { openModal: openModal, closeModal: closeModal };
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; });
  window.addEventListener("appinstalled", function () { deferredInstall = null; });
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) { window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); }); }
  doc.addEventListener("click", function (e) {
    var soc = e.target.closest("[data-social]");
    if (soc) { var urls = (window.PAHUNCH_CONFIG && window.PAHUNCH_CONFIG.SOCIAL) || {}, u = urls[soc.getAttribute("data-social")]; if (u) { window.open(u, "_blank", "noopener"); } else openModal("info"); return; }
    var opener = e.target.closest("[data-modal-open]");
    if (opener) {
      e.preventDefault();
      if (opener.getAttribute("data-modal-open") === "launch" && deferredInstall) {
        var dp = deferredInstall; deferredInstall = null; dp.prompt(); dp.userChoice.finally(function () {}); return;
      }
      openModal(opener.getAttribute("data-modal-open")); return;
    }
    if (e.target.closest("[data-modal-close]")) { closeModal(); return; }
    if (layer && e.target === layer) closeModal();
  });
  doc.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (layer && !layer.hidden) closeModal(); else if (menu && !menu.hidden) setMenu(false); }
    if (e.key === "Tab" && layer && !layer.hidden) {
      var card = $("[data-modal-card]:not([hidden])", layer);
      var f = $$("a[href], button:not([disabled])", card);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- FAQ accordion ---------- */
  $$(".faq__item").forEach(function (item) {
    var btn = $(".faq__q", item), ans = $(".faq__a", item);
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      item.classList.toggle("is-open", !open);
      ans.hidden = open;
    });
  });

  /* ---------- Selects: show value colour ---------- */
  $$(".select").forEach(function (s) {
    var sync = function () { s.classList.toggle("has-value", !!s.value); };
    s.addEventListener("change", sync); sync();
  });

  /* ---------- Forms ---------- */
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function digits(v) { return v.replace(/[^\d]/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, ""); }
  function fieldWrap(el) { return el.closest(".field"); }
  function setError(el, msg) {
    var w = fieldWrap(el); if (!w) return;
    w.classList.toggle("is-invalid", !!msg);
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    var err = $(".field__error", w);
    if (msg) {
      if (!err) { err = doc.createElement("p"); err.className = "field__error"; err.id = el.id + "-error"; w.appendChild(err); el.setAttribute("aria-describedby", err.id); }
      err.textContent = msg;
    } else if (err) { err.remove(); el.removeAttribute("aria-describedby"); }
  }
  function validate(el) {
    var v = (el.value || "").trim();
    if (el.hasAttribute("required") && !v) { setError(el, el.tagName === "SELECT" ? "Please select an option." : "This field is required."); return false; }
    if (v && el.type === "email" && !EMAIL.test(v)) { setError(el, "Enter a valid email address."); return false; }
    if (v && el.type === "tel" && !/^[6-9]\d{9}$/.test(digits(v))) { setError(el, "Enter a valid 10-digit mobile number."); return false; }
    setError(el, ""); return true;
  }
  $$("form[data-form]").forEach(function (form) {
    var fields = $$("input.input, select.select, textarea.textarea", form);
    fields.forEach(function (f) {
      f.addEventListener("blur", function () { if (f.value || fieldWrap(f).classList.contains("is-invalid")) validate(f); });
      f.addEventListener("input", function () { if (fieldWrap(f).classList.contains("is-invalid")) validate(f); });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true, firstBad = null;
      fields.forEach(function (f) { if (!validate(f)) { ok = false; if (!firstBad) firstBad = f; } });
      if (!ok) { openModal("validation"); layer.setAttribute("data-return-focus", firstBad.id); return; }
      var btn = $('button[type="submit"]', form), label = btn.textContent;
      btn.disabled = true; btn.textContent = "Sending…";
      var done = function (success) {
        btn.disabled = false; btn.textContent = label;
        if (success) { form.reset(); fields.forEach(function (f) { f.classList.remove("has-value"); }); openModal("success"); } else { openModal("error"); }
      };
      if (window.PAHUNCH_PREVIEW) { setTimeout(function () { done(true); }, 450); return; }
      var fd = new FormData(form), obj = {}; fd.forEach(function (v, k) { obj[k] = String(v).trim(); });
      if (obj["bot-field"]) { done(true); return; }
      if (window.PAH && window.PAH.LIVE && window.PAH.api) {
        var kind = { "partner-registration": "partner", "delivery-partner-registration": "rider", "contact": "contact" }[obj["form-name"]];
        var det = {}; Object.keys(obj).forEach(function (k) { if (["form-name", "bot-field", "owner-name", "full-name", "phone", "email"].indexOf(k) < 0 && obj[k]) det[k] = obj[k]; });
        window.PAH.api.ready().then(function () { return window.PAH.api.submitLead({ kind: kind, name: obj["owner-name"] || obj["full-name"] || "", phone: obj.phone || null, email: obj.email || null, details: det }); })
          .then(function () { done(true); }).catch(function () { done(false); });
        return;
      }
      var body = new URLSearchParams(new FormData(form)).toString();
      fetch(form.getAttribute("action") || "/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body })
        .then(function (r) { done(r.ok); })
        .catch(function () { done(false); });
    });
  });
  // Return focus to first invalid field after the validation popup closes
  doc.addEventListener("click", function (e) {
    var closer = e.target.closest("[data-modal-close]");
    if (closer && layer && layer.getAttribute("data-return-focus")) {
      var id = layer.getAttribute("data-return-focus"); layer.removeAttribute("data-return-focus");
      setTimeout(function () { var t = doc.getElementById(id); if (t) t.focus(); }, 0);
    }
  });

  var y = $$("[data-year]"); y.forEach(function (n) { n.textContent = new Date().getFullYear(); });
})();
