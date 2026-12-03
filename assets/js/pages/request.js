(function () {
  var P = PAH, $ = P.$, esc = P.esc, type = P.qs("type") === "pickdrop" ? "pickdrop" : "express";
  var TXT = { express: ["Express Delivery", "Parcels, documents and packages", "Tell us where to collect and where to deliver. Our team confirms the delivery fee before pickup."], pickdrop: ["Local Pick & Drop", "Collect from one place, drop at another", "A collection from a nearby shop, an item left with a friend \u2014 share the details and we\u2019ll arrange it."] };
  $("#rq-eyebrow").textContent = TXT[type][0]; $("#rq-title").textContent = TXT[type][1]; $("#rq-lead").textContent = TXT[type][2]; document.title = TXT[type][0] + " \u2014 PAHUNCH";
  P.requireLogin().then(function (s) {
    var f = $("#rq-form"); f.elements.customer_name.value = (s.profile && s.profile.full_name) || ""; f.elements.phone.value = (s.profile && s.profile.phone) || "";
    $("#rq-loading").hidden = true; $("#rq-main").hidden = false;
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (!P.checkFields(f)) return; var btn = $("#rq-submit"), label = btn.textContent; btn.disabled = true; btn.textContent = "Sending\u2026";
      P.api.createRequest({ type: type, pickup_address: f.elements.pickup_address.value.trim(), drop_address: f.elements.drop_address.value.trim(), description: f.elements.description.value.trim(), customer_name: f.elements.customer_name.value.trim(), phone: f.elements.phone.value })
        .then(function (r) { $("#rq-main").innerHTML = '<div class="empty"><span class="icon-tile">' + P.icon("check") + '</span><h2>Request #' + r.request_no + ' received</h2><p>Our team will call you on ' + esc(r.phone) + ' with the delivery fee and rider details before pickup. You can follow the status in your account.</p><div class="btn-row" style="justify-content:center"><a class="btn btn--primary" href="account.html">View my requests</a><a class="btn btn--secondary" href="index.html">Back to home</a></div></div>'; window.scrollTo(0, 0); })
        .catch(function (err) { btn.disabled = false; btn.textContent = label; P.toast(err.message, "error"); });
    });
  });
})();
