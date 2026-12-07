(function () {
  var P = PAH, $ = P.$, esc = P.esc, role = "customer", me = null, tab = null, riders = [], shops = [], lastCount = null, poll = null;
  var NEXT_OWNER = ["placed", "accepted", "preparing", "out_for_delivery", "delivered", "cancelled"], NEXT_RIDER = ["out_for_delivery", "delivered"];
  var TABS = { admin: [["overview", "Overview"], ["orders", "Orders"], ["requests", "Requests"], ["leads", "Leads & messages"], ["shops", "Shops"], ["menu", "Menu"], ["users", "Users"]], shop_owner: [["orders", "Orders"], ["shops", "My shop"], ["menu", "Menu"]], rider: [["orders", "My deliveries"]] };
  var pane = function () { return $("#adm-pane"); };
  var opt = function (v, label, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(label) + "</option>"; };
  var fail = function (e) { P.toast(e.message || "Something went wrong.", "error"); };
  var chip = function (s) { return '<span class="chip chip--' + (s === "cancelled" ? "closed" : s === "delivered" ? "open" : "info") + '">' + esc(P.STATUS[s] || P.REQ_STATUS[s] || s) + "</span>"; };

  /* ---------- Orders ---------- */
  var oFilter = "active", orders = [];
  function orderRow(o) {
    var allowed = role === "rider" ? NEXT_RIDER : NEXT_OWNER, st = allowed.indexOf(o.status) < 0 && role !== "admin" ? [o.status].concat(allowed) : (role === "admin" ? NEXT_OWNER : allowed);
    var paySel = role === "admin" ? '<label class="sr-only" for="p-' + esc(o.id) + '">Payment</label><select class="select select--sm has-value" id="p-' + esc(o.id) + '" data-pay="' + esc(o.id) + '">' + ["pending", "paid", "failed", "refunded"].map(function (x) { return opt(x, "Payment: " + x, x === o.payment_status); }).join("") + "</select>" : "";
    var riderSel = role === "admin" ? '<label class="sr-only" for="r-' + esc(o.id) + '">Rider</label><select class="select select--sm" id="r-' + esc(o.id) + '" data-rider="' + esc(o.id) + '">' + opt("", "Assign rider", !o.rider_id) + riders.map(function (r) { return opt(r.id, r.full_name || r.id, r.id === o.rider_id); }).join("") + "</select>" : "";
    var locked = (role === "rider" && ["out_for_delivery", "placed", "accepted", "preparing"].indexOf(o.status) < 0 && o.status !== "out_for_delivery") || o.status === "cancelled";
    return '<li class="adm-card"><div class="adm-card__top"><div><strong>#' + o.order_no + "</strong> \u00b7 " + esc(o.shop ? o.shop.name : "") + '<br><span class="muted">' + P.fmtDate(o.created_at) + " \u00b7 " + esc(o.customer_name) + ' \u00b7 <a href="tel:+91' + esc(o.phone) + '">' + esc(o.phone) + '</a></span></div><div class="adm-card__right"><strong>' + P.rupee(o.total) + '</strong><span class="chip chip--' + (o.payment_status === "paid" ? "open" : o.payment_status === "failed" ? "closed" : "info") + '">' + (o.payment_method === "cod" ? "COD" : "Online \u00b7 " + esc(o.payment_status)) + "</span></div></div>" +
      '<details><summary>Items &amp; address</summary><ul class="cart-lines">' + (o.items || []).map(function (l) { return "<li><div><strong>" + esc(l.name) + '</strong><span class="muted">' + P.rupee(l.price) + " \u00d7 " + l.qty + "</span></div><span class=\"cart-lines__amt\">" + P.rupee(l.price * l.qty) + "</span></li>"; }).join("") + "</ul><p>" + esc(o.address) + (o.area ? ", " + esc(o.area) : "") + "</p>" + (o.notes ? '<p class="note">Note: ' + esc(o.notes) + "</p>" : "") + "</details>" +
      '<div class="adm-card__ctl">' + (o.status === "cancelled" ? chip("cancelled") : '<label class="sr-only" for="s-' + esc(o.id) + '">Status</label><select class="select select--sm has-value" id="s-' + esc(o.id) + '" data-status="' + esc(o.id) + '"' + (locked ? " disabled" : "") + ">" + st.map(function (s) { return opt(s, P.STATUS[s], s === o.status); }).join("") + "</select>") + riderSel + paySel + "</div></li>";
  }
  function renderOrders() {
    var list = orders.filter(function (o) { return oFilter === "all" || (oFilter === "active" ? ["delivered", "cancelled"].indexOf(o.status) < 0 : o.status === oFilter); });
    $("#o-list").innerHTML = list.length ? list.map(orderRow).join("") : '<li class="empty">No orders here yet.</li>';
  }
  function loadOrders(quiet) {
    return Promise.all([P.api.adminOrders(), role === "admin" ? P.api.riders() : Promise.resolve([])]).then(function (r) {
      orders = r[0]; riders = r[1]; var n = orders.length;
      if (lastCount !== null && n > lastCount) P.toast("New order received!");
      lastCount = n; if (tab === "orders" && !(quiet && document.activeElement && /SELECT|DETAILS|SUMMARY/.test(document.activeElement.tagName))) renderOrders();
    }).catch(function (e) { if (!quiet) fail(e); });
  }
  function ordersPane() {
    pane().innerHTML = '<div class="adm-toolbar"><label class="sr-only" for="o-filter">Show</label><select class="select select--sm has-value" id="o-filter">' + [["active", "Active orders"], ["all", "All orders"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]].map(function (x) { return opt(x[0], x[1], x[0] === oFilter); }).join("") + '</select><button class="btn btn--secondary btn--sm" type="button" id="o-refresh">Refresh</button></div><ul class="adm-list" id="o-list"></ul>';
    $("#o-filter").addEventListener("change", function (e) { oFilter = e.target.value; renderOrders(); }); $("#o-refresh").addEventListener("click", function () { loadOrders(); });
    loadOrders().then(function () { renderOrders(); });
  }

  /* ---------- Overview (admin) ---------- */
  function overviewPane() {
    pane().innerHTML = '<p class="muted">Loading\u2026</p>';
    Promise.all([P.api.adminOrders(), P.api.adminShops(), P.api.adminLeads(), P.api.adminRequests()]).then(function (r) {
      var o = r[0], sh = r[1], ld = r[2], rq = r[3], today = new Date().toDateString();
      var td = o.filter(function (x) { return new Date(x.created_at).toDateString() === today && x.status !== "cancelled"; });
      var sales = td.reduce(function (n, x) { return n + x.total; }, 0);
      var card = function (n, label, tab) { return '<button type="button" class="stat" data-tab="' + tab + '"><strong>' + n + "</strong><span>" + label + "</span></button>"; };
      pane().innerHTML = '<div class="stats">' + card(o.filter(function (x) { return x.status === "placed"; }).length, "New orders waiting", "orders") + card(o.filter(function (x) { return ["delivered", "cancelled", "placed"].indexOf(x.status) < 0; }).length, "Orders in progress", "orders") + card(td.length, "Orders today", "orders") + card(P.rupee(sales), "Sales today (excl. cancelled)", "orders") +
        card(sh.filter(function (x) { return x.is_open && x.is_active; }).length + " / " + sh.length, "Shops open", "shops") + card(rq.filter(function (x) { return x.status === "received"; }).length, "New delivery requests", "requests") + card(ld.filter(function (x) { return x.status === "new"; }).length, "New leads & messages", "leads") + card(o.filter(function (x) { return x.payment_method === "online" && x.payment_status === "pending" && x.status !== "cancelled"; }).length, "Online payments pending", "orders") + "</div>";
    }).catch(fail);
  }

  /* ---------- Leads (admin) ---------- */
  var lFilter = "all", LKIND = { partner: "Business partner", rider: "Delivery partner", contact: "Message" };
  function leadsPane() {
    pane().innerHTML = '<div class="adm-toolbar"><label class="sr-only" for="l-filter">Type</label><select class="select select--sm has-value" id="l-filter">' + [["all", "All"], ["partner", "Business partners"], ["rider", "Delivery partners"], ["contact", "Messages"]].map(function (x) { return opt(x[0], x[1], x[0] === lFilter); }).join("") + '</select></div><ul class="adm-list" id="l-list"><li class="muted">Loading\u2026</li></ul>';
    $("#l-filter").addEventListener("change", function (e) { lFilter = e.target.value; leadsPane(); });
    P.api.adminLeads().then(function (list) {
      list = list.filter(function (l) { return lFilter === "all" || l.kind === lFilter; });
      $("#l-list").innerHTML = list.length ? list.map(function (l) {
        var det = Object.keys(l.details || {}).map(function (k) { return "<strong>" + esc(k.replace(/[-_]/g, " ")) + ":</strong> " + esc(l.details[k]); }).join("<br>");
        return '<li class="adm-card" data-lead="' + esc(l.id) + '"><div class="adm-card__top"><div><strong>' + esc(LKIND[l.kind] || l.kind) + " \u00b7 " + esc(l.name) + '</strong><br><span class="muted">' + P.fmtDate(l.created_at) + (l.phone ? ' \u00b7 <a href="tel:+91' + esc(String(l.phone).replace(/\D/g, "").slice(-10)) + '">' + esc(l.phone) + "</a>" : "") + (l.email ? ' \u00b7 <a href="mailto:' + esc(l.email) + '">' + esc(l.email) + "</a>" : "") + '</span></div><span class="chip chip--' + (l.status === "new" ? "info" : l.status === "rejected" ? "closed" : "open") + '">' + esc(l.status) + "</span></div><p>" + det + '</p><div class="adm-card__ctl"><select class="select select--sm has-value" data-f="status" aria-label="Status">' + ["new", "contacted", "approved", "rejected", "closed"].map(function (x) { return opt(x, x, x === l.status); }).join("") + '</select><input class="input input--sm" data-f="admin_note" placeholder="Internal note" aria-label="Internal note" value="' + esc(l.admin_note || "") + '" style="flex:1;min-width:160px"><button class="btn btn--teal btn--sm" type="button" data-save-lead>Save</button></div></li>';
      }).join("") : '<li class="empty">Nothing here yet.</li>';
    }).catch(fail);
  }

  /* ---------- Requests (admin) ---------- */
  function requestsPane() {
    pane().innerHTML = '<ul class="adm-list" id="rq-list"><li class="muted">Loading\u2026</li></ul>';
    Promise.all([P.api.adminRequests(), P.api.riders()]).then(function (r) {
      var list = r[0], rd = r[1];
      $("#rq-list").innerHTML = list.length ? list.map(function (q) {
        return '<li class="adm-card" data-req="' + esc(q.id) + '"><div class="adm-card__top"><div><strong>#' + q.request_no + " \u00b7 " + (q.type === "express" ? "Express" : "Pick & Drop") + '</strong><br><span class="muted">' + P.fmtDate(q.created_at) + " \u00b7 " + esc(q.customer_name) + ' \u00b7 <a href="tel:+91' + esc(q.phone) + '">' + esc(q.phone) + '</a></span></div>' + chip(q.status) + '</div><p><strong>From:</strong> ' + esc(q.pickup_address) + "<br><strong>To:</strong> " + esc(q.drop_address) + "<br>" + esc(q.description) + '</p><div class="adm-card__ctl"><select class="select select--sm has-value" data-f="status" aria-label="Status">' + Object.keys(P.REQ_STATUS).map(function (s) { return opt(s, P.REQ_STATUS[s], s === q.status); }).join("") + '</select><input class="input input--sm" data-f="quote" type="number" min="0" placeholder="Quote \u20b9" aria-label="Quote in rupees" value="' + (q.quote || "") + '"><select class="select select--sm" data-f="rider_id" aria-label="Rider">' + opt("", "Assign rider", !q.rider_id) + rd.map(function (x) { return opt(x.id, x.full_name || x.id, x.id === q.rider_id); }).join("") + '</select><button class="btn btn--teal btn--sm" type="button" data-save-req>Save</button></div></li>';
      }).join("") : '<li class="empty">No requests yet.</li>';
    }).catch(fail);
  }

  /* ---------- Shops ---------- */
  var SHOP_FIELDS = [["name", "Shop name", "text", 1], ["tagline", "Tagline", "text"], ["address", "Address", "text"], ["area", "Area", "text", 1], ["phone", "Shop phone (10 digits)", "tel"], ["image_url", "Image URL or path", "text"], ["opening_hours", "Opening hours", "text"], ["min_order", "Minimum order (\u20b9)", "number"], ["delivery_fee", "Delivery fee (\u20b9)", "number"], ["prep_minutes", "Prep time (minutes)", "number"]];
  function shopForm(s) {
    s = s || { category: "grocery", area: "Dharamshala", min_order: 0, delivery_fee: 30, prep_minutes: 30, is_open: true, is_active: true, opening_hours: "9:00 AM \u2013 9:00 PM" };
    return '<form class="card adm-form" id="shop-form" novalidate><h3>' + (s.id ? "Edit shop" : "Add a shop") + '</h3><input type="hidden" name="id" value="' + esc(s.id || "") + '"><div class="fields">' +
      '<div class="field"><label for="sf-category">Category *</label><select class="select has-value" id="sf-category" name="category"' + (role !== "admin" && s.id ? " disabled" : "") + ">" + Object.keys(P.CATS).map(function (c) { return opt(c, P.CATS[c], c === s.category); }).join("") + "</select></div>" +
      SHOP_FIELDS.map(function (f) { return '<div class="field"><label for="sf-' + f[0] + '">' + f[1] + (f[3] ? " *" : "") + '</label><input class="input" id="sf-' + f[0] + '" name="' + f[0] + '" type="' + f[2] + '"' + (f[3] ? " required" : "") + (f[2] === "number" ? ' min="0"' : "") + ' value="' + esc(s[f[0]] == null ? "" : s[f[0]]) + '"></div>'; }).join("") +
      '<div class="field field--full"><label for="sf-description">Description</label><textarea class="textarea" id="sf-description" name="description">' + esc(s.description || "") + '</textarea></div>' +
      '<div class="field"><label class="check"><input type="checkbox" name="is_open"' + (s.is_open ? " checked" : "") + '> Open for orders right now</label></div>' +
      (role === "admin" ? '<div class="field"><label class="check"><input type="checkbox" name="is_active"' + (s.is_active ? " checked" : "") + '> Visible on the website</label></div>' : "") +
      '</div><div class="btn-row"><button class="btn btn--primary" type="submit">Save shop</button><button class="btn btn--secondary" type="button" id="shop-cancel">Cancel</button></div></form>';
  }
  function shopsPane() {
    P.api.adminShops().then(function (list) {
      shops = list;
      pane().innerHTML = (role === "admin" ? '<div class="adm-toolbar"><button class="btn btn--teal btn--sm" type="button" id="shop-new">+ Add shop</button></div>' : "") + '<div id="shop-form-host"></div><ul class="adm-list">' + (list.length ? list.map(function (s) {
        return '<li class="adm-card"><div class="adm-card__top"><div><strong>' + esc(s.name) + '</strong><br><span class="muted">' + esc(P.CATS[s.category]) + " \u00b7 " + esc(s.area) + '</span></div><div class="adm-card__right"><span class="chip chip--' + (s.is_open ? "open" : "closed") + '">' + (s.is_open ? "Open" : "Closed") + "</span>" + (s.is_active ? "" : '<span class="chip chip--closed">Hidden</span>') + '</div></div><div class="adm-card__ctl"><button class="btn btn--secondary btn--sm" type="button" data-edit-shop="' + esc(s.id) + '">Edit</button><button class="btn btn--secondary btn--sm" type="button" data-toggle-open="' + esc(s.id) + '">' + (s.is_open ? "Close shop" : "Open shop") + "</button></div></li>";
      }).join("") : '<li class="empty">No shops yet.</li>') + "</ul>";
    }).catch(fail);
  }
  function openShopForm(s) { $("#shop-form-host").innerHTML = shopForm(s); $("#shop-form-host").scrollIntoView({ behavior: "smooth", block: "start" }); }

  /* ---------- Menu ---------- */
  var menuShop = null;
  function itemRow(it) {
    return '<li class="adm-item" data-item="' + esc(it.id || "") + '"><input class="input input--sm" data-f="name" value="' + esc(it.name || "") + '" placeholder="Item name" aria-label="Item name"><input class="input input--sm" data-f="section" value="' + esc(it.section || "Popular") + '" placeholder="Section" aria-label="Section"><input class="input input--sm" data-f="price" type="number" min="0" value="' + (it.price == null ? "" : it.price) + '" placeholder="\u20b9" aria-label="Price"><input class="input input--sm" data-f="unit" value="' + esc(it.unit || "") + '" placeholder="Unit" aria-label="Unit"><select class="select select--sm has-value" data-f="is_veg" aria-label="Veg">' + opt("", "Veg?", it.is_veg == null) + opt("true", "Veg", it.is_veg === true) + opt("false", "Non-veg", it.is_veg === false) + '</select><label class="check"><input type="checkbox" data-f="is_available"' + (it.is_available !== false ? " checked" : "") + '> In stock</label><button class="btn btn--teal btn--sm" type="button" data-save-item>' + (it.id ? "Save" : "Add") + "</button>" + (it.id ? '<button class="btn btn--secondary btn--sm" type="button" data-del-item aria-label="Delete ' + esc(it.name) + '">' + P.icon("trash") + "</button>" : "") + "</li>";
  }
  function loadItems() { P.api.adminItems(menuShop).then(function (list) { $("#menu-items").innerHTML = list.map(itemRow).join("") + '<li class="adm-add"><strong>Add a new item</strong></li>' + itemRow({}); }).catch(fail); }
  function menuPane() {
    P.api.adminShops().then(function (list) {
      shops = list; if (!list.length) { pane().innerHTML = '<p class="empty">No shop to manage yet.</p>'; return; }
      menuShop = menuShop && list.some(function (s) { return s.id === menuShop; }) ? menuShop : list[0].id;
      pane().innerHTML = '<div class="adm-toolbar"><label for="menu-shop" class="sr-only">Shop</label><select class="select has-value" id="menu-shop">' + list.map(function (s) { return opt(s.id, s.name, s.id === menuShop); }).join("") + '</select></div><ul class="adm-list adm-items" id="menu-items"><li class="muted">Loading\u2026</li></ul>';
      $("#menu-shop").addEventListener("change", function (e) { menuShop = e.target.value; loadItems(); }); loadItems();
    }).catch(fail);
  }

  /* ---------- Users (admin) ---------- */
  function usersPane() {
    P.api.adminShops().then(function (list) {
      pane().innerHTML = '<div class="adm-grid"><form class="card adm-form" id="role-form" novalidate><h3>Change a user\u2019s role</h3><p class="note">The person must sign up on the website first.</p><div class="field"><label for="u-email">Email *</label><input class="input" id="u-email" name="email" type="email" required></div><div class="field"><label for="u-role">Role *</label><select class="select has-value" id="u-role" name="role">' + [["customer", "Customer"], ["shop_owner", "Shop owner"], ["rider", "Rider"], ["admin", "Admin"]].map(function (r) { return opt(r[0], r[1]); }).join("") + '</select></div><button class="btn btn--primary" type="submit">Update role</button></form>' +
        '<form class="card adm-form" id="owner-form" novalidate><h3>Assign a shop owner</h3><p class="note">Owners can manage their own shop, menu and orders.</p><div class="field"><label for="o-shop">Shop *</label><select class="select has-value" id="o-shop" name="shop">' + list.map(function (s) { return opt(s.id, s.name); }).join("") + '</select></div><div class="field"><label for="o-email">Owner\u2019s email *</label><input class="input" id="o-email" name="email" type="email" required></div><button class="btn btn--primary" type="submit">Assign owner</button></form></div>';
    }).catch(fail);
  }

  /* ---------- events ---------- */
  document.addEventListener("change", function (e) {
    var el = e.target, id;
    if ((id = el.getAttribute("data-status"))) { var patch = { status: el.value }; if (el.value === "cancelled") patch.cancel_reason = "Cancelled by shop"; P.api.updateOrder(id, patch).then(function () { P.toast("Order updated."); return loadOrders(); }).then(function () { renderOrders(); }).catch(function (er) { fail(er); loadOrders().then(renderOrders); }); }
    if ((id = el.getAttribute("data-pay"))) P.api.updateOrder(id, { payment_status: el.value }).then(function () { P.toast("Payment status updated."); }).catch(fail);
    if ((id = el.getAttribute("data-rider"))) P.api.updateOrder(id, { rider_id: el.value || null }).then(function () { P.toast("Rider assigned."); }).catch(fail);
    if (el.classList && el.classList.contains("select")) el.classList.toggle("has-value", !!el.value);
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.id === "shop-new") openShopForm(); if (b.id === "shop-cancel") $("#shop-form-host").innerHTML = "";
    var id;
    if ((id = b.getAttribute("data-edit-shop"))) openShopForm(shops.filter(function (s) { return s.id === id; })[0]);
    if ((id = b.getAttribute("data-toggle-open"))) { var s = shops.filter(function (x) { return x.id === id; })[0]; P.api.saveShop({ id: id, is_open: !s.is_open }).then(function () { P.toast(s.is_open ? "Shop closed." : "Shop opened."); shopsPane(); }).catch(fail); }
    var lrow = b.closest("[data-lead]");
    if (b.hasAttribute("data-save-lead") && lrow) { P.api.updateLead(lrow.getAttribute("data-lead"), { status: $('[data-f="status"]', lrow).value, admin_note: $('[data-f="admin_note"]', lrow).value.trim() || null }).then(function () { P.toast("Saved."); }).catch(fail); }
    var row = b.closest("[data-req]");
    if (b.hasAttribute("data-save-req") && row) { var g = function (f) { return $('[data-f="' + f + '"]', row).value; }; P.api.updateRequest(row.getAttribute("data-req"), { status: g("status"), quote: g("quote") ? parseInt(g("quote"), 10) : null, rider_id: g("rider_id") || null }).then(function () { P.toast("Request updated."); }).catch(fail); }
    var ir = b.closest("[data-item]");
    if (b.hasAttribute("data-save-item") && ir) {
      var v = function (f) { return $('[data-f="' + f + '"]', ir); }, vegv = v("is_veg").value;
      var it = { shop_id: menuShop, name: v("name").value.trim(), section: v("section").value.trim() || "Popular", price: parseInt(v("price").value, 10), unit: v("unit").value.trim() || null, is_veg: vegv === "" ? null : vegv === "true", is_available: v("is_available").checked };
      if (ir.getAttribute("data-item")) it.id = ir.getAttribute("data-item");
      if (!it.name || isNaN(it.price) || it.price < 0) return P.toast("Enter an item name and a valid price.", "error");
      P.api.saveItem(it).then(function () { P.toast("Item saved."); loadItems(); }).catch(fail);
    }
    if (b.hasAttribute("data-del-item") && ir && confirm("Delete this item?")) P.api.deleteItem(ir.getAttribute("data-item")).then(function () { P.toast("Item deleted."); loadItems(); }).catch(fail);
    var tb = b.getAttribute("data-tab"); if (tb) goTab(tb);
  });
  document.addEventListener("submit", function (e) {
    var f = e.target, fid = f.getAttribute("id"); e.preventDefault();
    if (fid === "shop-form") {
      if (!P.checkFields(f)) return; var d = {}; Array.prototype.forEach.call(f.elements, function (el) { if (!el.name) return; d[el.name] = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? 0 : parseInt(el.value, 10)) : el.value.trim(); });
      if (!d.id) delete d.id; if (d.phone) d.phone = P.validPhone(d.phone) ? d.phone.replace(/\D/g, "").slice(-10) : null; if (role !== "admin") delete d.is_active; if (f.elements.category.disabled) delete d.category;
      P.api.saveShop(d).then(function () { P.toast("Shop saved."); shopsPane(); }).catch(fail);
    }
    if (fid === "role-form") { if (!P.checkFields(f)) return; P.api.setRole(f.elements.email.value, f.elements.role.value).then(function () { P.toast("Role updated."); f.reset(); }).catch(fail); }
    if (fid === "owner-form") { if (!P.checkFields(f)) return; P.api.assignOwner(f.elements.shop.value, f.elements.email.value).then(function () { P.toast("Owner assigned."); f.elements.email.value = ""; }).catch(fail); }
  });

  function goTab(t) {
    tab = t; clearInterval(poll);
    P.$$("[data-tab]").forEach(function (b) { var on = b.getAttribute("data-tab") === t; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on); });
    ({ overview: overviewPane, orders: ordersPane, leads: leadsPane, requests: requestsPane, shops: shopsPane, menu: menuPane, users: usersPane })[t]();
    if (t === "orders") poll = setInterval(function () { if (!document.hidden) loadOrders(true); }, 15000);
  }
  P.requireLogin().then(function (s) {
    me = s; role = (s.profile && s.profile.role) || "customer";
    if (!TABS[role]) { $("#adm-loading").hidden = true; $("#adm-denied").hidden = false; return; }
    $("#adm-title").textContent = role === "admin" ? "Admin panel" : role === "rider" ? "My deliveries" : "Shop dashboard";
    $("#adm-tabs").innerHTML = TABS[role].map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    $("#adm-loading").hidden = true; $("#adm-main").hidden = false; goTab(TABS[role][0][0]);
  });
})();
