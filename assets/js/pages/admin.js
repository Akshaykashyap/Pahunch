(function () {
  var P = PAH, $ = P.$, esc = P.esc, role = "customer", me = null, tab = null, riders = [], shops = [], lastCount = null, poll = null;
  var NEXT_OWNER = ["placed", "accepted", "preparing", "out_for_delivery", "delivered", "cancelled"], NEXT_RIDER = ["out_for_delivery", "delivered"];
  var TABS = { admin: [["overview", "Overview"], ["orders", "Orders"], ["requests", "Requests"], ["leads", "Leads & messages"], ["shops", "Shops"], ["menu", "Menu"], ["users", "Users"]], shop_owner: [["orders", "Orders"], ["shops", "My shop"], ["menu", "Menu"]], rider: [["orders", "My deliveries"]] };
  var pane = function () { return $("#adm-pane"); };
  var opt = function (v, label, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(label) + "</option>"; };
  var fail = function (e) { P.toast(e.message || "Something went wrong.", "error"); };
  var chip = function (s) { return '<span class="chip chip--' + (s === "cancelled" ? "closed" : s === "delivered" ? "open" : "info") + '">' + esc(P.STATUS[s] || P.REQ_STATUS[s] || s) + "</span>"; };

  /* ---------- Orders (one-tap workflow) ---------- */
  var oTab = null, orders = [], known = null, soundOn = false, audioCtx = null, baseTitle = document.title;
  var GROUPS = { new: ["placed"], progress: ["accepted", "preparing", "out_for_delivery"], done: ["delivered"], cancelled: ["cancelled"] };
  var OTABS = { rider: [["progress", "To deliver"], ["done", "Delivered"]], other: [["new", "New"], ["progress", "In progress"], ["done", "Delivered"], ["cancelled", "Cancelled"], ["all", "All"]] };
  var ago = function (iso) { var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
  var digits10 = function (p) { return String(p || "").replace(/\D/g, "").slice(-10); };
  function nextAction(o) {
    if (role === "rider") { if (["accepted", "preparing"].indexOf(o.status) >= 0) return { label: "Picked up \u2014 start delivery", status: "out_for_delivery" }; if (o.status === "out_for_delivery") return { label: "Mark as delivered", status: "delivered" }; return null; }
    return ({ placed: { label: "Accept order", status: "accepted" }, accepted: { label: "Start preparing", status: "preparing" }, preparing: { label: "Ready \u2014 out for delivery", status: "out_for_delivery" }, out_for_delivery: { label: "Mark as delivered", status: "delivered" } })[o.status] || null;
  }
  function orderRow(o) {
    var act = nextAction(o), open = ["delivered", "cancelled"].indexOf(o.status) < 0, c = digits10(o.phone);
    var online = o.payment_method === "online", unpaid = online && o.payment_status !== "paid";
    var items = (o.items || []).map(function (l) { return "<li><span>" + l.qty + " \u00d7 " + esc(l.name) + "</span><span>" + P.rupee(l.price * l.qty) + "</span></li>"; }).join("");
    var maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([o.address, o.area, "Dharamshala"].filter(Boolean).join(", "));
    var wa = "https://wa.me/91" + c + "?text=" + encodeURIComponent("Hi " + o.customer_name + ", this is PAHUNCH regarding your order #" + o.order_no + ".");
    var riderSel = role === "admin" && open ? '<label class="sr-only" for="r-' + esc(o.id) + '">Rider</label><select class="select select--sm" id="r-' + esc(o.id) + '" data-rider="' + esc(o.id) + '">' + opt("", "Assign rider\u2026", !o.rider_id) + riders.map(function (r) { return opt(r.id, r.full_name || r.id, r.id === o.rider_id); }).join("") + "</select>" : "";
    var allowed = role === "rider" ? ["out_for_delivery", "delivered"] : NEXT_OWNER;
    var more = role === "rider" ? "" : '<details class="ord__more"><summary>More options</summary><div class="adm-card__ctl"><label class="sr-only" for="s-' + esc(o.id) + '">Change status</label><select class="select select--sm has-value" id="s-' + esc(o.id) + '" data-status="' + esc(o.id) + '">' + allowed.map(function (s) { return opt(s, P.STATUS[s], s === o.status); }).join("") + "</select>" + (role === "admin" ? '<label class="sr-only" for="p-' + esc(o.id) + '">Payment</label><select class="select select--sm has-value" id="p-' + esc(o.id) + '" data-pay="' + esc(o.id) + '">' + ["pending", "paid", "failed", "refunded"].map(function (x) { return opt(x, "Payment: " + x, x === o.payment_status); }).join("") + "</select>" : "") + "</div></details>";
    return '<li class="adm-card ord ord--' + esc(o.status) + '" data-order="' + esc(o.id) + '"><div class="ord__head"><div><strong>#' + o.order_no + "</strong> " + chip(o.status) + ' <span class="muted">' + ago(o.created_at) + '</span></div><div class="adm-card__right"><strong>' + P.rupee(o.total) + '</strong><span class="chip chip--' + (o.payment_status === "paid" ? "open" : o.payment_status === "failed" ? "closed" : "info") + '">' + (online ? "Online \u00b7 " + esc(o.payment_status) : "Cash on delivery") + "</span></div></div>" +
      '<p class="ord__shop">' + esc(o.shop ? o.shop.name : "") + '</p><ul class="ord__items">' + items + '<li class="ord__fee"><span>Delivery fee</span><span>' + (o.delivery_fee ? P.rupee(o.delivery_fee) : "Free") + "</span></li></ul>" +
      '<p class="ord__cust"><strong>' + esc(o.customer_name) + '</strong> \u00b7 <a href="tel:+91' + c + '">' + esc(c) + '</a> \u00b7 <a href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a></p>' +
      '<p class="ord__addr">' + P.icon("pin") + "<span>" + esc(o.address) + (o.area ? ", " + esc(o.area) : "") + ' \u00b7 <a href="' + maps + '" target="_blank" rel="noopener">Open in Maps</a></span></p>' +
      (o.notes ? '<p class="ord__note">\u201c' + esc(o.notes) + "\u201d</p>" : "") + (unpaid && open ? '<p class="note note--warn">Online payment not received yet \u2014 check before preparing.</p>' : "") +
      (o.rider_name || o.rider_id ? '<p class="note">Rider: <strong>' + esc(o.rider_name || "assigned") + "</strong></p>" : (role === "admin" && ["preparing", "out_for_delivery"].indexOf(o.status) >= 0 ? '<p class="note note--warn">No rider assigned yet.</p>' : "")) +
      '<div class="ord__actions">' + (act ? '<button class="btn btn--primary" type="button" data-next="' + esc(o.id) + '" data-to="' + act.status + '">' + act.label + "</button>" : "") + (o.status === "placed" && role !== "rider" ? '<button class="btn btn--secondary" type="button" data-reject="' + esc(o.id) + '">Reject</button>' : "") + riderSel + "</div>" + more + "</li>";
  }
  function counts() { var c = { all: orders.length }; Object.keys(GROUPS).forEach(function (g) { c[g] = orders.filter(function (o) { return GROUPS[g].indexOf(o.status) >= 0; }).length; }); return c; }
  function renderTabs() { var c = counts(), list = role === "rider" ? OTABS.rider : OTABS.other; $("#o-tabs").innerHTML = list.map(function (t) { return '<button type="button" role="tab" data-otab="' + t[0] + '" class="' + (t[0] === oTab ? "is-active" : "") + '" aria-selected="' + (t[0] === oTab) + '">' + t[1] + ' <span class="count' + (t[0] === "new" && c.new ? " count--hot" : "") + '">' + (c[t[0]] || 0) + "</span></button>"; }).join(""); }
  function renderOrders() {
    renderTabs();
    var list = orders.filter(function (o) { return oTab === "all" || (GROUPS[oTab] || []).indexOf(o.status) >= 0; });
    if (oTab === "progress" || oTab === "new") list = list.slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    $("#o-list").innerHTML = list.length ? list.map(orderRow).join("") : '<li class="empty">' + (oTab === "new" ? "No new orders right now. This page checks every 10 seconds." : "Nothing here.") + "</li>";
  }
  function beep() {
    try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); var t = audioCtx.currentTime;[0, 0.22].forEach(function (d, k) { var o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = "sine"; o.frequency.value = k ? 1046 : 784; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2); o.connect(g); g.connect(audioCtx.destination); o.start(t + d); o.stop(t + d + 0.22); }); } catch (e) {}
  }
  function updateTitle() { var n = orders.filter(function (o) { return o.status === "placed"; }).length; document.title = (n ? "(" + n + ") New order" + (n > 1 ? "s" : "") + " \u2014 " : "") + baseTitle; }
  function loadOrders(quiet) {
    return Promise.all([P.api.adminOrders(), role === "admin" ? P.api.riders() : Promise.resolve([])]).then(function (r) {
      orders = r[0]; riders = r[1];
      var fresh = known ? orders.filter(function (o) { return known.indexOf(o.id) < 0 && o.status === "placed"; }) : [];
      known = orders.map(function (o) { return o.id; });
      if (fresh.length) { P.toast(fresh.length + " new order" + (fresh.length > 1 ? "s" : "") + " received!"); if (soundOn) beep(); }
      updateTitle();
      if (tab === "orders" && !(quiet && document.activeElement && /SELECT|SUMMARY|INPUT/.test(document.activeElement.tagName))) renderOrders();
    }).catch(function (e) { if (!quiet) fail(e); });
  }
  function ordersPane() {
    var first = role === "rider" ? "progress" : "new"; if (!oTab) oTab = first;
    pane().innerHTML = '<div class="adm-toolbar"><button class="btn btn--secondary btn--sm" type="button" id="sound-btn">' + (soundOn ? "\uD83D\uDD14 Sound alerts: ON" : "\uD83D\uDD15 Sound alerts: OFF") + '</button><button class="btn btn--secondary btn--sm" type="button" id="o-refresh">Refresh</button><span class="note">Updates automatically every 10 seconds.</span></div><div class="tabs tabs--scroll" id="o-tabs" role="tablist" aria-label="Order status"></div><ul class="adm-list" id="o-list"></ul>';
    $("#o-refresh").addEventListener("click", function () { loadOrders().then(renderOrders); });
    $("#sound-btn").addEventListener("click", function () { soundOn = !soundOn; $("#sound-btn").textContent = soundOn ? "\uD83D\uDD14 Sound alerts: ON" : "\uD83D\uDD15 Sound alerts: OFF"; if (soundOn) beep(); });
    loadOrders().then(function () { if (!orders.filter(function (o) { return GROUPS[oTab] && GROUPS[oTab].indexOf(o.status) >= 0; }).length && oTab === "new" && counts().progress) oTab = "progress"; renderOrders(); });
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
    var ot = b.getAttribute("data-otab"); if (ot) { oTab = ot; renderOrders(); return; }
    var nx = b.getAttribute("data-next");
    if (nx) { b.disabled = true; P.api.updateOrder(nx, { status: b.getAttribute("data-to") }).then(function () { P.toast("Order updated."); return loadOrders(); }).then(renderOrders).catch(function (er) { fail(er); b.disabled = false; }); return; }
    var rj = b.getAttribute("data-reject");
    if (rj) { var why = window.prompt("Reason for rejecting (the customer will see this):", "Sorry, some items are not available right now."); if (why === null) return; P.api.updateOrder(rj, { status: "cancelled", cancel_reason: why.trim() || "Rejected by the shop" }).then(function () { P.toast("Order rejected."); return loadOrders(); }).then(renderOrders).catch(fail); return; }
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
    if (t === "orders") poll = setInterval(function () { if (!document.hidden) loadOrders(true); }, 10000);
  }
  P.requireLogin().then(function (s) {
    me = s; role = (s.profile && s.profile.role) || "customer";
    if (!TABS[role]) { $("#adm-loading").hidden = true; $("#adm-denied").hidden = false; return; }
    $("#adm-title").textContent = role === "admin" ? "Admin panel" : role === "rider" ? "My deliveries" : "Shop dashboard";
    $("#adm-tabs").innerHTML = TABS[role].map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '">' + t[1] + "</button>"; }).join("");
    $("#adm-loading").hidden = true; $("#adm-main").hidden = false; goTab(TABS[role][0][0]);
  });
})();
