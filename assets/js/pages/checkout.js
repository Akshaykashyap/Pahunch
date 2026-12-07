(function () {
  var P = PAH, $ = P.$, esc = P.esc, cart = P.cart, session = null, busy = false;
  var AREAS = (window.PAHUNCH_CONFIG && PAHUNCH_CONFIG.AREAS) || [];
  function summary() {
    var c = cart.get(), fee = c.shop ? c.shop.delivery_fee : 0, sub = cart.subtotal(), short = c.shop ? Math.max(0, c.shop.min_order - sub) : 0;
    $("#co-summary").innerHTML = '<h2 class="form-title">Your order</h2><p class="muted">from <a class="link-arrow" href="shop.html?id=' + esc(c.shop.id) + '">' + esc(c.shop.name) + '</a></p><ul class="cart-lines">' + c.lines.map(function (l) {
      return '<li><div><strong>' + esc(l.name) + '</strong><span class="muted">' + P.rupee(l.price) + '</span></div><div class="stepper stepper--sm"><button type="button" data-dec="' + esc(l.id) + '" aria-label="Decrease ' + esc(l.name) + '">' + P.icon("minus") + '</button><span>' + l.qty + '</span><button type="button" data-inc="' + esc(l.id) + '" aria-label="Increase ' + esc(l.name) + '">' + P.icon("plus") + '</button></div><span class="cart-lines__amt">' + P.rupee(l.price * l.qty) + '</span></li>';
    }).join("") + '</ul><dl class="totals"><div><dt>Subtotal</dt><dd>' + P.rupee(sub) + '</dd></div><div><dt>Delivery fee</dt><dd>' + (fee ? P.rupee(fee) : "Free") + '</dd></div><div class="totals__sum"><dt>Total</dt><dd>' + P.rupee(sub + fee) + '</dd></div></dl>' +
      (short ? '<p class="note note--warn">Add ' + P.rupee(short) + ' more to reach this shop\u2019s minimum order of ' + P.rupee(c.shop.min_order) + '.</p>' : "");
  }
  function show() {
    var c = cart.get(), empty = !c.shop || !c.lines.length;
    $("#co-empty").hidden = !empty; $("#co-main").hidden = empty; if (!empty) summary();
  }
  P.requireLogin().then(function (s) {
    session = s; var f = $("#co-form");
    f.elements.customer_name.value = (s.profile && s.profile.full_name) || ""; f.elements.phone.value = (s.profile && s.profile.phone) || "";
    f.elements.area.innerHTML = '<option value="">Select your area</option>' + AREAS.map(function (a) { return "<option>" + esc(a) + "</option>"; }).join("");
    var c = cart.get(); var pr = s.profile || {}; if (pr.address) f.elements.address.value = pr.address; if (pr.area && AREAS.indexOf(pr.area) >= 0) f.elements.area.value = pr.area; else if (c.shop && AREAS.indexOf(c.shop.area) >= 0) f.elements.area.value = c.shop.area; f.elements.area.classList.toggle("has-value", !!f.elements.area.value);
    f.elements.area.addEventListener("change", function () { f.elements.area.classList.toggle("has-value", !!f.elements.area.value); });
    $("#co-loading").hidden = true; show();
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-inc],[data-dec]"); if (!b) return; var id = b.getAttribute("data-inc") || b.getAttribute("data-dec");
      cart.setQty(id, cart.qty(id) + (b.hasAttribute("data-inc") ? 1 : -1)); show();
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (busy) return;
      if (!P.checkFields(f)) { P.toast("Please fill in the highlighted fields.", "error"); return; }
      var c = cart.get(); if (!c.shop || !c.lines.length) return show();
      var btn = $("#co-submit"), label = btn.textContent; busy = true; btn.disabled = true; btn.textContent = "Placing order\u2026";
      var method = f.elements.payment_method.value, order;
      P.api.placeOrder({ shop_id: c.shop.id, lines: c.lines, customer_name: f.elements.customer_name.value, phone: f.elements.phone.value, address: f.elements.address.value, area: f.elements.area.value, notes: f.elements.notes.value, payment_method: method })
        .then(function (o) { order = o; cart.clear(); if (method !== "online") return null; btn.textContent = "Opening payment\u2026"; return P.api.payOnline(o).then(function () { return "paid"; }, function (err) { return "failed:" + err.message; }); })
        .then(function (res) {
          var q = "order.html?id=" + encodeURIComponent(order.id) + "&new=1" + (res && res.indexOf("failed") === 0 ? "&pay=failed" : "");
          location.href = q;
        })
        .catch(function (err) { busy = false; btn.disabled = false; btn.textContent = label; P.toast(err.message || "Could not place the order.", "error"); });
    });
  });
})();
