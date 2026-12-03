(function () {
  var P = PAH, $ = P.$, esc = P.esc;
  function orderCard(o) {
    return '<li class="list-card"><a href="order.html?id=' + encodeURIComponent(o.id) + '"><div><strong>#' + o.order_no + ' \u00b7 ' + esc(o.shop ? o.shop.name : "Order") + '</strong><span class="muted">' + P.fmtDate(o.created_at) + ' \u00b7 ' + (o.items || []).reduce(function (n, l) { return n + l.qty; }, 0) + ' items \u00b7 ' + P.rupee(o.total) + '</span></div><span class="chip chip--' + (o.status === "cancelled" ? "closed" : o.status === "delivered" ? "open" : "info") + '">' + esc(P.STATUS[o.status]) + '</span></a></li>';
  }
  P.requireLogin().then(function (s) {
    var f = $("#profile-form"), pr = s.profile || {};
    f.elements.full_name.value = pr.full_name || ""; f.elements.phone.value = pr.phone || ""; $("#acc-email").textContent = s.user.email || "";
    $("#acc-hello").textContent = "Hello, " + ((pr.full_name || "there").split(" ")[0]);
    if (["admin", "shop_owner", "rider"].indexOf(pr.role) >= 0) { var a = $("#staff-link"); a.hidden = false; a.textContent = pr.role === "admin" ? "Open admin panel" : pr.role === "rider" ? "My deliveries" : "Manage my shop"; }
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (!P.checkFields(f)) return;
      P.api.updateProfile({ full_name: f.elements.full_name.value, phone: f.elements.phone.value }).then(function () { P.toast("Profile saved."); }).catch(function (err) { P.toast(err.message, "error"); });
    });
    P.api.myOrders().then(function (list) { $("#orders-loading").hidden = true; $("#orders-list").innerHTML = list.length ? list.map(orderCard).join("") : '<li class="empty">No orders yet. <a class="link-arrow" href="shops.html">Browse shops</a></li>'; }).catch(function (e) { $("#orders-loading").hidden = true; $("#orders-list").innerHTML = '<li class="empty">' + esc(e.message) + '</li>'; });
    P.api.myRequests().then(function (list) {
      if (!list.length) return; $("#requests-wrap").hidden = false;
      $("#requests-list").innerHTML = list.map(function (r) { return '<li class="list-card"><div class="list-card__in"><div><strong>#' + r.request_no + ' \u00b7 ' + (r.type === "express" ? "Express Delivery" : "Local Pick & Drop") + '</strong><span class="muted">' + P.fmtDate(r.created_at) + ' \u00b7 ' + esc(r.pickup_address) + ' \u2192 ' + esc(r.drop_address) + (r.quote ? ' \u00b7 Quote ' + P.rupee(r.quote) : "") + '</span></div><span class="chip chip--info">' + esc(P.REQ_STATUS[r.status]) + '</span></div></li>'; }).join("");
    }).catch(function () {});
    $("#acc-loading").hidden = true; $("#acc-main").hidden = false;
  });
})();
