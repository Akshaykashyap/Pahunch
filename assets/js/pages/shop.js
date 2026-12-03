(function () {
  var P = PAH, $ = P.$, esc = P.esc, cart = P.cart, shop = null, items = [];
  var id = P.qs("id");
  function ctl(it) {
    if (!shop.is_open) return '<span class="note">Shop closed</span>';
    if (!it.is_available) return '<span class="note">Unavailable</span>';
    var q = cart.qty(it.id);
    if (!q) return '<button class="btn btn--teal btn--sm" type="button" data-add="' + esc(it.id) + '" aria-label="Add ' + esc(it.name) + ' to cart">Add</button>';
    return '<div class="stepper" role="group" aria-label="Quantity of ' + esc(it.name) + '"><button type="button" data-dec="' + esc(it.id) + '" aria-label="Decrease">' + P.icon("minus") + '</button><span aria-live="polite">' + q + '</span><button type="button" data-inc="' + esc(it.id) + '" aria-label="Increase">' + P.icon("plus") + '</button></div>';
  }
  function itemRow(it) {
    var veg = it.is_veg === null || it.is_veg === undefined ? "" : '<span class="veg ' + (it.is_veg ? "veg--v" : "veg--n") + '" title="' + (it.is_veg ? "Vegetarian" : "Non-vegetarian") + '"></span>';
    return '<li class="menu-item' + (it.is_available ? "" : " is-off") + '"><div class="menu-item__info">' + veg + '<h4>' + esc(it.name) + '</h4>' + (it.description ? '<p class="note">' + esc(it.description) + '</p>' : "") +
      '<p class="menu-item__price">' + P.rupee(it.price) + (it.unit ? ' <span class="muted">/ ' + esc(it.unit) + '</span>' : "") + '</p></div><div class="menu-item__ctl" data-ctl="' + esc(it.id) + '">' + ctl(it) + '</div></li>';
  }
  function renderMenu() {
    var q = ($("#m-search").value || "").trim().toLowerCase(), secs = [], map = {};
    items.forEach(function (it) { if (q && (it.name + " " + (it.description || "")).toLowerCase().indexOf(q) < 0) return; if (!map[it.section]) { map[it.section] = []; secs.push(it.section); } map[it.section].push(it); });
    $("#section-nav").innerHTML = secs.map(function (s, i) { return '<a href="#sec-' + i + '">' + esc(s) + '</a>'; }).join("");
    $("#menu").innerHTML = secs.length ? secs.map(function (s, i) { return '<section id="sec-' + i + '" class="menu-section"><h3>' + esc(s) + '</h3><ul>' + map[s].map(itemRow).join("") + '</ul></section>'; }).join("") : '<p class="empty">No items match your search.</p>';
  }
  function renderCart() {
    var c = cart.get(), same = c.shop && c.shop.id === shop.id && c.lines.length, panel = $("#cart-panel"), bar = $("#cartbar");
    if (!same) {
      panel.innerHTML = '<h3>Your cart</h3>' + (c.lines.length ? '<p class="note">Your cart has items from <strong>' + esc(c.shop.name) + '</strong>. Adding from this shop will start a new cart.</p><a class="link-arrow" href="shop.html?id=' + esc(c.shop.id) + '">Go to ' + esc(c.shop.name) + '</a>' : '<p class="muted">Your cart is empty. Add items to get started.</p>');
      bar.hidden = true; return;
    }
    var sub = cart.subtotal(), short = Math.max(0, shop.min_order - sub);
    panel.innerHTML = '<h3>Your cart</h3><ul class="cart-lines">' + c.lines.map(function (l) {
      return '<li><div><strong>' + esc(l.name) + '</strong><span class="muted">' + P.rupee(l.price) + (l.unit ? " / " + esc(l.unit) : "") + '</span></div><div class="stepper stepper--sm"><button type="button" data-dec="' + esc(l.id) + '" aria-label="Decrease ' + esc(l.name) + '">' + P.icon("minus") + '</button><span>' + l.qty + '</span><button type="button" data-inc="' + esc(l.id) + '" aria-label="Increase ' + esc(l.name) + '">' + P.icon("plus") + '</button></div><span class="cart-lines__amt">' + P.rupee(l.price * l.qty) + '</span></li>';
    }).join("") + '</ul><dl class="totals"><div><dt>Subtotal</dt><dd>' + P.rupee(sub) + '</dd></div><div><dt>Delivery fee</dt><dd>' + (shop.delivery_fee ? P.rupee(shop.delivery_fee) : "Free") + '</dd></div><div class="totals__sum"><dt>Total</dt><dd>' + P.rupee(sub + shop.delivery_fee) + '</dd></div></dl>' +
      (short ? '<p class="note note--warn">Add ' + P.rupee(short) + ' more to reach the minimum order of ' + P.rupee(shop.min_order) + '.</p>' : "") +
      '<a class="btn btn--primary btn--block' + (short ? " is-disabled" : "") + '" href="checkout.html"' + (short ? ' aria-disabled="true" tabindex="-1"' : "") + '>Checkout</a>';
    bar.hidden = false; bar.innerHTML = '<a href="checkout.html"><span>' + P.icon("cart") + cart.count() + ' item' + (cart.count() > 1 ? "s" : "") + '</span><strong>View cart \u00b7 ' + P.rupee(sub) + '</strong></a>';
  }
  function bind() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("[data-add],[data-inc],[data-dec]"); if (a) {
        var itemId = a.getAttribute("data-add") || a.getAttribute("data-inc") || a.getAttribute("data-dec"), it = items.filter(function (x) { return x.id === itemId; })[0];
        if (a.hasAttribute("data-add") || a.hasAttribute("data-inc")) { if (!cart.add(shop, it || { id: itemId })) return; } else cart.setQty(itemId, cart.qty(itemId) - 1);
        var cell = $('[data-ctl="' + itemId + '"]'); if (cell && it) cell.innerHTML = ctl(it); renderCart();
      }
      var dis = e.target.closest("a.is-disabled"); if (dis) e.preventDefault();
    });
    $("#m-search").addEventListener("input", renderMenu);
    document.addEventListener("cart:change", function () { P.$$("[data-ctl]").forEach(function (c) { var it = items.filter(function (x) { return x.id === c.getAttribute("data-ctl"); })[0]; if (it) c.innerHTML = ctl(it); }); renderCart(); });
  }
  if (!id) { $("#shop-loading").hidden = true; $("#shop-error").hidden = false; return; }
  P.api.ready().then(function () { return P.api.getShop(id); }).then(function (r) {
    shop = r.shop; items = r.items; document.title = shop.name + " \u2014 PAHUNCH";
    $("#shop-hero").innerHTML = '<img src="' + esc(shop.image_url || "assets/img/grocery.jpg") + '" alt="" width="1200" height="400"><div class="shop-hero__shade"></div><div class="container shop-hero__in"><a class="back-link" href="shops.html?cat=' + esc(shop.category) + '">' + P.icon("chevron-left") + (P.CATS[shop.category] || "Shops") + '</a><span class="chip ' + (shop.is_open ? "chip--open" : "chip--closed") + '">' + (shop.is_open ? "Open now" : "Closed") + '</span><h1>' + esc(shop.name) + '</h1><p>' + esc(shop.tagline || "") + '</p></div>';
    $("#shop-info").innerHTML = '<ul class="shop-meta shop-meta--lg"><li>' + P.icon("pin") + esc(shop.address || shop.area) + '</li><li>' + P.icon("clock") + esc(shop.opening_hours || "") + '</li><li>' + P.icon("truck") + 'Delivery ' + (shop.delivery_fee ? P.rupee(shop.delivery_fee) : "free") + ' \u00b7 ~' + (shop.prep_minutes + 20) + ' min</li>' + (shop.min_order ? '<li>' + P.icon("receipt") + 'Min order ' + P.rupee(shop.min_order) + '</li>' : "") + '</ul>' +
      (shop.category === "pharmacy" ? '<p class="note note--info">Valid prescription required where applicable \u2014 keep it ready, the pharmacy may call to confirm. Subject to availability. Not an emergency service.</p>' : "") +
      (shop.is_open ? "" : '<p class="note note--warn">This shop is closed right now. You can browse the menu, but ordering is paused.</p>');
    $("#shop-loading").hidden = true; $("#shop-body").hidden = false; renderMenu(); renderCart(); bind(); document.getElementById("main").focus && 0;
  }).catch(function (e) { $("#shop-loading").hidden = true; $("#shop-error").hidden = false; });
})();
