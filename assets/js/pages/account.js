(function () {
  var P = PAH, $ = P.$, esc = P.esc, orders = [], session = null;
  var ROLE = { customer: "Customer", shop_owner: "Shop owner", rider: "Delivery partner", admin: "Admin" };
  var AREAS = (window.PAHUNCH_CONFIG && PAHUNCH_CONFIG.AREAS) || [];
  function itemsLine(o) { var it = o.items || [], first = it.slice(0, 2).map(function (l) { return esc(l.name) + " \u00d7 " + l.qty; }).join(", "); return first + (it.length > 2 ? " +" + (it.length - 2) + " more" : ""); }
  function orderCard(o) {
    var live = ["delivered", "cancelled"].indexOf(o.status) < 0;
    return '<li class="list-card"><div class="list-card__in list-card__in--col"><div class="list-card__row"><div><strong>#' + o.order_no + " \u00b7 " + esc(o.shop ? o.shop.name : "Order") + '</strong><span class="muted">' + P.fmtDate(o.created_at) + ' \u00b7 ' + P.rupee(o.total) + (o.payment_method === "cod" ? " \u00b7 COD" : " \u00b7 Online (" + esc(o.payment_status) + ")") + '</span></div><span class="chip chip--' + (o.status === "cancelled" ? "closed" : o.status === "delivered" ? "open" : "info") + '">' + esc(P.STATUS[o.status]) + '</span></div><p class="muted" style="font-size:.875rem">' + itemsLine(o) + '</p><div class="btn-row"><a class="btn btn--' + (live ? "teal" : "secondary") + ' btn--sm" href="order.html?id=' + encodeURIComponent(o.id) + '">' + (live ? "Track order" : "View details") + '</a><button class="btn btn--secondary btn--sm" type="button" data-reorder="' + esc(o.id) + '">Order again</button></div></div></li>';
  }
  function renderOrders() {
    var f = $("#ord-filter").value, list = orders.filter(function (o) { var live = ["delivered", "cancelled"].indexOf(o.status) < 0; return f === "all" || (f === "active" ? live : !live); });
    $("#orders-list").innerHTML = list.length ? list.map(orderCard).join("") : '<li class="empty">' + (orders.length ? "No orders in this view." : 'No orders yet. <a class="link-arrow" href="shops.html">Browse shops</a>') + "</li>";
  }
  function stats() {
    var valid = orders.filter(function (o) { return o.status !== "cancelled"; }), active = orders.filter(function (o) { return ["delivered", "cancelled"].indexOf(o.status) < 0; });
    var card = function (n, l) { return '<div class="stat stat--static"><strong>' + n + "</strong><span>" + l + "</span></div>"; };
    $("#dash-stats").innerHTML = card(orders.length, "Total orders") + card(active.length, "Active now") + card(orders.filter(function (o) { return o.status === "delivered"; }).length, "Delivered") + card(P.rupee(valid.reduce(function (n, o) { return n + o.total; }, 0)), "Total spent");
  }
  function actions(role) {
    var a = '<a class="dash-action" href="shops.html?cat=grocery">' + P.icon("bag") + "<span>Grocery</span></a><a class=\"dash-action\" href=\"shops.html?cat=food\">" + P.icon("cloche") + "<span>Food</span></a><a class=\"dash-action\" href=\"shops.html?cat=pharmacy\">" + P.icon("cross") + "<span>Pharmacy</span></a><a class=\"dash-action\" href=\"request.html?type=express\">" + P.icon("package") + "<span>Send a parcel</span></a><a class=\"dash-action\" href=\"request.html?type=pickdrop\">" + P.icon("swap") + "<span>Pick &amp; Drop</span></a>";
    $("#dash-actions").innerHTML = a;
  }
  function tab(t) {
    P.$$("[data-dtab]").forEach(function (b) { var on = b.getAttribute("data-dtab") === t; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on); });
    ["orders", "requests", "profile", "security"].forEach(function (x) { $("#pane-" + x).hidden = x !== t; });
  }
  P.requireLogin().then(function (s) {
    session = s; var pr = s.profile || {}, name = pr.full_name || (s.user.email || "there").split("@")[0], role = pr.role || "customer";
    $("#acc-avatar").textContent = name.trim().charAt(0).toUpperCase(); $("#acc-hello").textContent = "Hello, " + name.split(" ")[0] + "!"; $("#acc-email").textContent = s.user.email || "";
    $("#acc-role").textContent = ROLE[role] || role; if (pr.created_at) $("#acc-since").textContent = "Member since " + new Date(pr.created_at).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    if (["admin", "shop_owner", "rider"].indexOf(role) >= 0) { var a = $("#staff-link"); a.hidden = false; a.textContent = role === "admin" ? "Open admin panel" : role === "rider" ? "My deliveries" : "Manage my shop"; }
    var f = $("#profile-form"); f.elements.full_name.value = pr.full_name || ""; f.elements.phone.value = pr.phone || ""; f.elements.address.value = pr.address || ""; $("#pf-email").value = s.user.email || "";
    f.elements.area.innerHTML = '<option value="">Select your area</option>' + AREAS.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join(""); f.elements.area.value = pr.area || ""; f.elements.area.classList.toggle("has-value", !!f.elements.area.value);
    f.elements.area.addEventListener("change", function () { f.elements.area.classList.toggle("has-value", !!f.elements.area.value); });
    actions(role); tab(P.qs("tab") || "orders");
    P.$$("[data-dtab]").forEach(function (b) { b.addEventListener("click", function () { tab(b.getAttribute("data-dtab")); }); });
    $("#ord-filter").addEventListener("change", renderOrders);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (!P.checkFields(f)) return;
      P.api.updateProfile({ full_name: f.elements.full_name.value.trim(), phone: f.elements.phone.value, address: f.elements.address.value.trim(), area: f.elements.area.value }).then(function () { P.toast("Profile saved."); $("#acc-hello").textContent = "Hello, " + f.elements.full_name.value.trim().split(" ")[0] + "!"; }).catch(function (err) { P.toast(err.message, err.info ? "" : "error"); });
    });
    var pf = $("#pass-form"); pf.addEventListener("submit", function (e) {
      e.preventDefault(); if (!P.checkFields(pf)) return; if (pf.elements.password.value !== pf.elements.password2.value) { P.setError(pf.elements.password2, "Passwords don\u2019t match."); return; }
      P.api.updatePassword(pf.elements.password.value).then(function () { P.toast("Password updated."); pf.reset(); }).catch(function (err) { P.toast(err.message, "error"); });
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-reorder]"); if (!b) return; var o = orders.filter(function (x) { return x.id === b.getAttribute("data-reorder"); })[0]; if (!o || !o.shop) return;
      b.disabled = true;
      P.api.getShop(o.shop.id).then(function (r) {
        if (!r.shop.is_open) throw new Error(r.shop.name + " is closed right now."); var map = {}; r.items.forEach(function (i) { map[i.id] = i; }); var added = 0, skipped = 0;
        (o.items || []).forEach(function (l) { var it = map[l.item_id]; if (it && it.is_available) { if (P.cart.add(r.shop, it)) { P.cart.setQty(it.id, l.qty); added++; } } else skipped++; });
        if (!added) throw new Error("None of these items are available right now."); location.href = "checkout.html" + (skipped ? "?note=" + skipped : "");
      }).catch(function (err) { b.disabled = false; P.toast(err.message, "error"); });
    });
    P.api.myOrders().then(function (list) { orders = list; $("#orders-loading").hidden = true; stats(); renderOrders(); }).catch(function (e) { $("#orders-loading").hidden = true; $("#orders-list").innerHTML = '<li class="empty">' + esc(e.message) + "</li>"; });
    P.api.myRequests().then(function (list) {
      $("#requests-empty").hidden = !!list.length;
      $("#requests-list").innerHTML = list.map(function (r) { return '<li class="list-card"><div class="list-card__in"><div><strong>#' + r.request_no + " \u00b7 " + (r.type === "express" ? "Express Delivery" : "Local Pick & Drop") + '</strong><span class="muted">' + P.fmtDate(r.created_at) + " \u00b7 " + esc(r.pickup_address) + " \u2192 " + esc(r.drop_address) + (r.quote ? " \u00b7 Quote " + P.rupee(r.quote) : "") + '</span></div><span class="chip chip--info">' + esc(P.REQ_STATUS[r.status]) + "</span></div></li>"; }).join("");
    }).catch(function () {});
    $("#acc-loading").hidden = true; $("#acc-main").hidden = false;
  }).catch(function (e) { $("#acc-loading").textContent = e.message; });
})();
