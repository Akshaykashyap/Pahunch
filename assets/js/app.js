/* PAHUNCH app core — data layer (Supabase "live" mode or localStorage "demo" mode), cart, UI helpers. */
(function () {
  "use strict";
  var cfg = window.PAHUNCH_CONFIG || {};
  var LIVE = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var rupee = function (n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); };
  var icon = function (n, c) { return '<svg class="' + (c || "icon") + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ((window.PAH_ICONS || {})[n] || "") + "</svg>"; };
  var qs = function (k) { return new URLSearchParams(location.search).get(k); };
  var STATUS = { placed: "Order placed", accepted: "Accepted", preparing: "Being prepared", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" };
  var REQ_STATUS = { received: "Received", quoted: "Quote sent", assigned: "Rider assigned", picked_up: "Picked up", delivered: "Delivered", cancelled: "Cancelled" };
  var CATS = { grocery: "Grocery & Essentials", food: "Food Delivery", pharmacy: "Pharmacy Delivery" };
  var uid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var validPhone = function (p) { return /^(91)?[6-9]\d{9}$/.test(String(p || "").replace(/\D/g, "")); };
  var cleanPhone = function (p) { return String(p || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""); };
  var fmtDate = function (iso) { try { return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } };

  function shopCard(s) {
    var open = s.is_open;
    return '<li class="shop-card' + (open ? "" : " is-closed") + '"><a href="shop.html?id=' + encodeURIComponent(s.id) + '" aria-label="' + esc(s.name) + (open ? "" : " (closed)") + '">' +
      '<div class="shop-card__img"><img src="' + esc(s.image_url || "assets/img/grocery.jpg") + '" alt="" loading="lazy" width="565" height="360"><span class="chip ' + (open ? "chip--open" : "chip--closed") + '">' + (open ? "Open" : "Closed") + '</span></div>' +
      '<div class="shop-card__body"><span class="shop-card__cat">' + esc(CATS[s.category] || s.category) + '</span><h3>' + esc(s.name) + '</h3><p class="shop-card__tag">' + esc(s.tagline || "") + '</p>' +
      '<ul class="shop-meta"><li>' + icon("pin") + esc(s.area) + '</li><li>' + icon("clock") + '~' + (s.prep_minutes + 20) + ' min</li><li>' + icon("truck") + (s.delivery_fee ? rupee(s.delivery_fee) : "Free") + '</li></ul>' +
      '<p class="note">' + (s.min_order ? "Min order " + rupee(s.min_order) + " \u00b7 " : "") + esc(s.opening_hours || "") + '</p></div></a></li>';
  }

  /* ---------------- toast ---------------- */
  function toast(msg, type) {
    var host = $("#toast-host");
    if (!host) { host = document.createElement("div"); host.id = "toast-host"; host.setAttribute("role", "status"); host.setAttribute("aria-live", "polite"); document.body.appendChild(host); }
    var t = document.createElement("div"); t.className = "toast" + (type ? " toast--" + type : ""); t.textContent = msg; host.appendChild(t);
    setTimeout(function () { t.classList.add("is-out"); setTimeout(function () { t.remove(); }, 300); }, 3800);
  }

  /* ---------------- cart ---------------- */
  var CART_KEY = "pah_cart";
  var Cart = {
    get: function () { try { var c = JSON.parse(localStorage.getItem(CART_KEY)); if (c && c.shop && Array.isArray(c.lines)) return c; } catch (e) {} return { shop: null, lines: [] }; },
    save: function (c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {} Cart.badge(); document.dispatchEvent(new CustomEvent("cart:change")); },
    clear: function () { Cart.save({ shop: null, lines: [] }); },
    count: function () { return Cart.get().lines.reduce(function (n, l) { return n + l.qty; }, 0); },
    subtotal: function () { return Cart.get().lines.reduce(function (n, l) { return n + l.qty * l.price; }, 0); },
    qty: function (id) { var l = Cart.get().lines.filter(function (x) { return x.id === id; })[0]; return l ? l.qty : 0; },
    add: function (shop, item) {
      var c = Cart.get();
      if (c.shop && c.shop.id !== shop.id && c.lines.length) {
        if (!window.confirm("Your cart has items from " + c.shop.name + ". Start a new cart with " + shop.name + "?")) return false;
        c = { shop: null, lines: [] };
      }
      c.shop = { id: shop.id, name: shop.name, delivery_fee: shop.delivery_fee, min_order: shop.min_order, area: shop.area, category: shop.category };
      var l = c.lines.filter(function (x) { return x.id === item.id; })[0];
      if (l) l.qty = Math.min(l.qty + 1, 25); else c.lines.push({ id: item.id, name: item.name, price: item.price, qty: 1, unit: item.unit || "" });
      Cart.save(c); return true;
    },
    setQty: function (id, qty) {
      var c = Cart.get(); c.lines = c.lines.map(function (l) { if (l.id === id) l.qty = Math.min(qty, 25); return l; }).filter(function (l) { return l.qty > 0; });
      if (!c.lines.length) c.shop = null; Cart.save(c);
    },
    badge: function () { var n = Cart.count(); $$("[data-cart-count]").forEach(function (b) { b.textContent = n; b.hidden = !n; }); }
  };

  /* ---------------- shared helpers for both adapters ---------------- */
  function validateOrderInput(o) {
    if (!o.customer_name || !o.customer_name.trim()) throw new Error("Name and address are required.");
    if (!o.address || !o.address.trim()) throw new Error("Name and address are required.");
    if (!validPhone(o.phone)) throw new Error("Enter a valid 10-digit mobile number.");
    if (!o.lines || !o.lines.length) throw new Error("Your cart is empty.");
  }

  /* ===================================================================
     DEMO ADAPTER (localStorage) — same shapes as the live adapter
     =================================================================== */
  var Demo = (function () {
    var DB = "pah_demo_db_v1", SES = "pah_demo_session";
    function load() {
      var d = null; try { d = JSON.parse(localStorage.getItem(DB)); } catch (e) {}
      if (!d) {
        var seed = window.PAHUNCH_SEED || { shops: [], items: [] };
        d = { shops: clone(seed.shops), items: clone(seed.items), orders: [], requests: [], seq: 1001, rseq: 5001,
          users: [{ id: "demo-admin", email: "admin@pahunch.demo", password: "admin123", full_name: "Demo Admin", phone: "", role: "admin" },
                  { id: "demo-rider", email: "rider@pahunch.demo", password: "rider123", full_name: "Demo Rider", phone: "9800000099", role: "rider" }] };
        save(d);
      }
      return d;
    }
    function save(d) { try { localStorage.setItem(DB, JSON.stringify(d)); } catch (e) {} }
    function me(d) { var id = localStorage.getItem(SES); return d.users.filter(function (u) { return u.id === id; })[0] || null; }
    function need(d) { var u = me(d); if (!u) throw new Error("Please log in."); return u; }
    function staff(d) { var u = need(d); if (u.role !== "admin") throw new Error("Not allowed."); return u; }
    function pub(u) { return u ? { user: { id: u.id, email: u.email }, profile: { id: u.id, full_name: u.full_name, phone: u.phone, role: u.role, address: u.address || "", area: u.area || "", created_at: u.created_at || null } } : null; }
    function withShop(d, o) { var s = d.shops.filter(function (x) { return x.id === o.shop_id; })[0]; var c = clone(o); c.shop = s ? { id: s.id, name: s.name, phone: s.phone, address: s.address, area: s.area } : null; return c; }
    var delay = function (v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 120); }); };

    return {
      mode: "demo",
      ready: function () { load(); return Promise.resolve(); },
      session: function () { return delay(pub(me(load()))); },
      signUp: function (p) {
        var d = load(); var email = p.email.trim().toLowerCase();
        if (d.users.some(function (u) { return u.email === email; })) return Promise.reject(new Error("An account with this email already exists."));
        if (p.password.length < 6) return Promise.reject(new Error("Password must be at least 6 characters."));
        var u = { id: uid(), email: email, password: p.password, full_name: p.name, phone: cleanPhone(p.phone), role: "customer", created_at: new Date().toISOString() };
        d.users.push(u); save(d); localStorage.setItem(SES, u.id); return delay(pub(u));
      },
      signIn: function (email, password) {
        var d = load(); var u = d.users.filter(function (x) { return x.email === email.trim().toLowerCase() && x.password === password; })[0];
        if (!u) return Promise.reject(new Error("Invalid email or password.")); localStorage.setItem(SES, u.id); return delay(pub(u));
      },
      signOut: function () { localStorage.removeItem(SES); return delay(); },
      updateProfile: function (p) { var d = load(), u = need(d); u.full_name = p.full_name; u.phone = cleanPhone(p.phone); if (p.address !== undefined) { u.address = p.address; u.area = p.area; } save(d); return delay(pub(u)); },
      updatePassword: function (pw) { var d = load(), u = need(d); if (String(pw).length < 6) throw new Error("Use at least 6 characters."); u.password = pw; save(d); return delay(); },
      resendConfirmation: function () { return Promise.reject(new Error("Not needed in demo mode.")); },
      resetPassword: function () { return Promise.reject(new Error("Password reset works on the live site (after Supabase is connected).")); },
      listShops: function (cat) { var d = load(); return delay(d.shops.filter(function (s) { return s.is_active && (!cat || cat === "all" || s.category === cat); }).map(clone)); },
      getShop: function (id) {
        var d = load(); var s = d.shops.filter(function (x) { return x.id === id && x.is_active; })[0]; if (!s) return Promise.reject(new Error("Shop not found."));
        return delay({ shop: clone(s), items: d.items.filter(function (i) { return i.shop_id === id; }).sort(function (a, b) { return a.sort_order - b.sort_order; }).map(clone) });
      },
      placeOrder: function (o) {
        var d = load(), u = need(d); validateOrderInput(o);
        if (["cod", "online"].indexOf(o.payment_method) < 0) throw new Error("Invalid payment method.");
        var shop = d.shops.filter(function (s) { return s.id === o.shop_id && s.is_active; })[0];
        if (!shop) throw new Error("This shop is not available."); if (!shop.is_open) throw new Error("This shop is currently closed.");
        var lines = [], sub = 0;
        o.lines.forEach(function (l) {
          var it = d.items.filter(function (i) { return i.id === l.id; })[0]; var q = Math.max(0, Math.min(l.qty | 0, 25));
          if (!it || it.shop_id !== shop.id) throw new Error("Cart contains an item from another shop.");
          if (!it.is_available) throw new Error(it.name + " is currently unavailable.");
          if (q) { lines.push({ id: uid(), item_id: it.id, name: it.name, price: it.price, qty: q }); sub += it.price * q; }
        });
        if (!lines.length) throw new Error("Your cart is empty.");
        if (sub < shop.min_order) throw new Error("Minimum order for this shop is " + rupee(shop.min_order) + ".");
        var ord = { id: uid(), order_no: d.seq++, customer_id: u.id, shop_id: shop.id, rider_id: null, status: "placed", subtotal: sub, delivery_fee: shop.delivery_fee,
          total: sub + shop.delivery_fee, payment_method: o.payment_method, payment_status: "pending", customer_name: o.customer_name.trim(), phone: cleanPhone(o.phone),
          address: o.address.trim(), area: o.area || null, notes: o.notes || null, items: lines, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        d.orders.push(ord); save(d); return delay(withShop(d, ord));
      },
      getOrder: function (id) {
        var d = load(), u = need(d); var o = d.orders.filter(function (x) { return x.id === id; })[0];
        var shopOwned = o && d.shops.some(function (s) { return s.id === o.shop_id && s.owner_id === u.id; });
        if (!o || !(o.customer_id === u.id || o.rider_id === u.id || u.role === "admin" || shopOwned)) return Promise.reject(new Error("Order not found."));
        return delay(withShop(d, o));
      },
      myOrders: function () { var d = load(), u = need(d); return delay(d.orders.filter(function (o) { return o.customer_id === u.id; }).sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }).map(function (o) { return withShop(d, o); })); },
      cancelOrder: function (id) {
        var d = load(), u = need(d); var o = d.orders.filter(function (x) { return x.id === id && x.customer_id === u.id; })[0];
        if (!o || o.status !== "placed") return Promise.reject(new Error("This order can no longer be cancelled."));
        o.status = "cancelled"; o.cancel_reason = "Cancelled by customer"; save(d); return delay(withShop(d, o));
      },
      payOnline: function (order) {
        if (!window.confirm("DEMO PAYMENT of " + rupee(order.total) + "\n\nOK = simulate a successful payment\nCancel = payment fails")) return Promise.reject(new Error("Payment cancelled"));
        var d = load(); var o = d.orders.filter(function (x) { return x.id === order.id; })[0]; o.payment_status = "paid"; o.razorpay_payment_id = "demo_" + Date.now(); save(d); return delay();
      },
      createRequest: function (r) {
        var d = load(), u = need(d); if (!validPhone(r.phone)) throw new Error("Enter a valid 10-digit mobile number.");
        var row = { id: uid(), request_no: d.rseq++, customer_id: u.id, type: r.type, pickup_address: r.pickup_address, drop_address: r.drop_address, description: r.description,
          customer_name: r.customer_name, phone: cleanPhone(r.phone), status: "received", quote: null, rider_id: null, admin_note: null, created_at: new Date().toISOString() };
        d.requests.push(row); save(d); return delay(clone(row));
      },
      myRequests: function () { var d = load(), u = need(d); return delay(d.requests.filter(function (r) { return r.customer_id === u.id; }).sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }).map(clone)); },
      /* staff */
      adminOrders: function () {
        var d = load(), u = need(d);
        var list = d.orders.filter(function (o) { return u.role === "admin" || (u.role === "rider" && o.rider_id === u.id) || d.shops.some(function (s) { return s.id === o.shop_id && s.owner_id === u.id; }); });
        return delay(list.sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }).map(function (o) { return withShop(d, o); }));
      },
      updateOrder: function (id, patch) {
        var d = load(), u = need(d); var o = d.orders.filter(function (x) { return x.id === id; })[0]; if (!o) throw new Error("Order not found.");
        if (patch.rider_id !== undefined && u.role !== "admin") throw new Error("Only admin can assign riders.");
        if (patch.payment_status !== undefined && u.role !== "admin") throw new Error("Not allowed to change payment details.");
        Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
        if (patch.rider_id !== undefined) { var rd = d.users.filter(function (x) { return x.id === patch.rider_id; })[0]; o.rider_name = rd ? rd.full_name : null; o.rider_phone = rd ? rd.phone : null; }
        if (o.status === "delivered" && o.payment_method === "cod" && o.payment_status === "pending") o.payment_status = "paid";
        o.updated_at = new Date().toISOString(); save(d); return delay(withShop(d, o));
      },
      adminShops: function () { var d = load(), u = need(d); return delay(d.shops.filter(function (s) { return u.role === "admin" || s.owner_id === u.id; }).map(clone)); },
      saveShop: function (s) {
        var d = load(), u = need(d); var i = d.shops.findIndex(function (x) { return x.id === s.id; });
        if (i < 0) { staff(d); s.id = uid(); s.is_active = s.is_active !== false; d.shops.push(s); } else { if (u.role !== "admin" && d.shops[i].owner_id !== u.id) throw new Error("Not allowed."); d.shops[i] = Object.assign(d.shops[i], s); }
        save(d); return delay(clone(s));
      },
      adminItems: function (shopId) { var d = load(); need(d); return delay(d.items.filter(function (i) { return i.shop_id === shopId; }).sort(function (a, b) { return a.sort_order - b.sort_order; }).map(clone)); },
      saveItem: function (it) {
        var d = load(); need(d); var i = d.items.findIndex(function (x) { return x.id === it.id; });
        if (i < 0) { it.id = uid(); it.sort_order = it.sort_order || d.items.length + 1; d.items.push(it); } else d.items[i] = Object.assign(d.items[i], it);
        save(d); return delay(clone(it));
      },
      deleteItem: function (id) { var d = load(); need(d); d.items = d.items.filter(function (i) { return i.id !== id; }); save(d); return delay(); },
      adminRequests: function () { var d = load(); staff(d); return delay(d.requests.slice().sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }).map(clone)); },
      updateRequest: function (id, patch) { var d = load(); staff(d); var r = d.requests.filter(function (x) { return x.id === id; })[0]; Object.assign(r, patch); save(d); return delay(clone(r)); },
      riders: function () { var d = load(); staff(d); return delay(d.users.filter(function (u) { return u.role === "rider"; }).map(function (u) { return { id: u.id, full_name: u.full_name, phone: u.phone }; })); },
      setRole: function (email, role) { var d = load(); staff(d); var u = d.users.filter(function (x) { return x.email === email.trim().toLowerCase(); })[0]; if (!u) throw new Error("No user with that email."); u.role = role; save(d); return delay(); },
      assignOwner: function (shopId, email) { var d = load(); staff(d); var u = d.users.filter(function (x) { return x.email === email.trim().toLowerCase(); })[0]; if (!u) throw new Error("No user with that email."); u.role = u.role === "admin" ? "admin" : "shop_owner"; d.shops.filter(function (s) { return s.id === shopId; })[0].owner_id = u.id; save(d); return delay(); },
      submitLead: function (kind, data) {
        var d = load(); d.leads = d.leads || { partner: [], rider: [], contact: [] };
        if (data.phone && !validPhone(data.phone)) throw new Error("Enter a valid 10-digit mobile number.");
        var row = Object.assign({ id: uid(), status: "new", admin_note: null, created_at: new Date().toISOString() }, data); if (row.phone) row.phone = cleanPhone(row.phone);
        d.leads[kind].push(row); save(d);
        try { if (/netlify\.app$/.test(location.hostname)) fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(Object.assign({ "form-name": data.__form || "" }, data)).toString() }); } catch (e) {}
        return delay();
      },
      adminLeads: function (kind) { var d = load(); staff(d); return delay(((d.leads || {})[kind] || []).slice().sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }).map(clone)); },
      updateLead: function (kind, id, patch) { var d = load(); staff(d); var r = ((d.leads || {})[kind] || []).filter(function (x) { return x.id === id; })[0]; if (!r) throw new Error("Not found."); Object.assign(r, patch); save(d); return delay(clone(r)); },
      forgotPassword: function () { return Promise.reject(new Error("Password reset by email works on the live site. In demo mode, use Sign up with a new email.")); },
      onRecovery: function () {},
      updatePassword: function () { return Promise.reject(new Error("Not available in demo mode.")); },
      submitLead: function (l) {
        var d = load(); d.leads = d.leads || []; d.leadSeq = d.leadSeq || 1;
        d.leads.push({ id: uid(), lead_no: d.leadSeq++, kind: l.kind, name: l.name, phone: l.phone || null, email: l.email || null, details: l.details || {}, status: "new", admin_note: null, created_at: new Date().toISOString() });
        save(d); return delay();
      },
      adminLeads: function () { var d = load(); staff(d); return delay(clone((d.leads || []).slice().sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }))); },
      updateLead: function (id, patch) { var d = load(); staff(d); var l = (d.leads || []).filter(function (x) { return x.id === id; })[0]; Object.assign(l, patch); save(d); return delay(clone(l)); },
      resetDemo: function () { localStorage.removeItem(DB); localStorage.removeItem(SES); localStorage.removeItem(CART_KEY); }
    };
  })();

  /* ===================================================================
     LIVE ADAPTER (Supabase)
     =================================================================== */
  var Live = (function () {
    var sb = null;
    function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Could not load " + src)); }; document.head.appendChild(s); }); }
    function ok(r) {
      if (r.error) {
        var m = r.error.message || "Something went wrong.", c = r.error.code || "";
        if (c === "PGRST205" || c === "42P01" || /schema cache|does not exist/i.test(m)) m = "The database tables are missing or outdated. Run supabase/schema.sql (and update-001) in the Supabase SQL Editor. Open /diagnose.html for details.";
        var e = new Error(m); e.code = c; throw e;
      }
      return r.data;
    }
    function decodeJwt(t) { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return null; } }
    function cleanConfig() {
      var url = String(cfg.SUPABASE_URL || "").trim(), key = String(cfg.SUPABASE_ANON_KEY || "").trim().replace(/^["']|["']$/g, "");
      var u; try { u = new URL(url); } catch (e) { throw new Error("SUPABASE_URL in assets/js/config.js is not a valid link. It must look like https://xxxxxxxx.supabase.co \u2014 open /diagnose.html."); }
      if (/(^|\.)supabase\.com$/.test(u.hostname)) throw new Error("SUPABASE_URL is the dashboard link. Use the Project URL from Project Settings \u2192 API (https://xxxxxxxx.supabase.co).");
      var jwt = key.indexOf("eyJ") === 0 ? decodeJwt(key) : null;
      if (key.indexOf("sb_secret_") === 0 || (jwt && jwt.role === "service_role")) throw new Error("The SECRET (service_role) key was pasted in config.js. Remove it now and use the anon / publishable key. Never expose the secret key in the browser.");
      if (!key) throw new Error("SUPABASE_ANON_KEY is empty in assets/js/config.js.");
      return { url: u.origin, key: key };
    }
    function authMsg(e) {
      var m = (e && e.message) || "";
      if (/invalid login credentials/i.test(m)) return "Email or password is incorrect. If you haven\u2019t created an account on this live site yet, tap Sign up. Forgot your password? Use \u201cForgot password?\u201d.";
      if (/already registered|already been registered|user_already_exists/i.test(m)) return "An account with this email already exists. Please log in instead.";
      if (/rate limit|too many/i.test(m)) return "Too many attempts. Please wait a few minutes and try again.";
      return m || "Something went wrong.";
    }
    async function profile(uid) {
      var r = await sb.from("profiles").select("id, full_name, phone, role, address, area, created_at").eq("id", uid).maybeSingle();
      if (r.error && (r.error.code === "42703" || /address|area/i.test(r.error.message || ""))) r = await sb.from("profiles").select("id, full_name, phone, role, created_at").eq("id", uid).maybeSingle();
      return ok(r);
    }
    var ORDER_SEL = "*, shop:shops(id, name, phone, address, area), items:order_items(id, item_id, name, price, qty)";
    return {
      mode: "live",
      ready: async function () {
        if (sb) return;
        var c = cleanConfig();
        await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js");
        sb = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      },
      session: async function () {
        var s = (await sb.auth.getSession()).data.session; if (!s) return null;
        var p = await profile(s.user.id); return { user: { id: s.user.id, email: s.user.email }, profile: p || { id: s.user.id, role: "customer" } };
      },
      signUp: async function (p) {
        var r = await sb.auth.signUp({ email: p.email.trim(), password: p.password, options: { data: { full_name: p.name, phone: cleanPhone(p.phone) } } });
        if (r.error) throw new Error(authMsg(r.error));
        if (r.data.user && r.data.user.identities && !r.data.user.identities.length) throw new Error("An account with this email already exists. Please log in instead.");
        if (!r.data.session) { var inf = new Error("Account created! We sent a confirmation link to " + p.email.trim() + ". Open it (check spam too), then log in."); inf.info = true; throw inf; }
        return Live.session();
      },
      signIn: async function (email, password) {
        var r = await sb.auth.signInWithPassword({ email: email.trim(), password: password });
        if (r.error) { var e = new Error(/not confirmed/i.test(r.error.message) ? "Please confirm your email first \u2014 open the link we sent you (check spam too)." : authMsg(r.error)); e.needsConfirm = /not confirmed/i.test(r.error.message); throw e; }
        return Live.session();
      },
      resendConfirmation: async function (email) { var r = await sb.auth.resend({ type: "signup", email: email.trim() }); if (r.error) throw new Error(authMsg(r.error)); },
      resetPassword: async function (email) { var base = location.href.split("#")[0].split("?")[0].replace(/[^/]*$/, ""); var r = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: base + "auth.html?mode=reset" }); if (r.error) throw new Error(authMsg(r.error)); },
      updatePassword: async function (pw) { if (String(pw).length < 6) throw new Error("Use at least 6 characters."); var r = await sb.auth.updateUser({ password: pw }); if (r.error) throw new Error(authMsg(r.error)); },
      signOut: async function () { await sb.auth.signOut(); },
      updateProfile: async function (p) {
        var s = await Live.session(), row = { full_name: p.full_name, phone: cleanPhone(p.phone) };
        if (p.address !== undefined) { row.address = p.address || null; row.area = p.area || null; }
        var r = await sb.from("profiles").update(row).eq("id", s.user.id);
        if (r.error && row.address !== undefined && (r.error.code === "42703" || /address|area/i.test(r.error.message || ""))) { delete row.address; delete row.area; r = await sb.from("profiles").update(row).eq("id", s.user.id); if (!r.error) { var w = new Error("Name and phone saved. To save your address too, run supabase/update-001-profile-address.sql in Supabase."); w.info = true; throw w; } }
        ok(r); return Live.session();
      },
      listShops: async function (cat) { var q = sb.from("shops").select("*").eq("is_active", true).order("name"); if (cat && cat !== "all") q = q.eq("category", cat); return ok(await q); },
      getShop: async function (id) {
        var s = ok(await sb.from("shops").select("*").eq("id", id).eq("is_active", true).maybeSingle()); if (!s) throw new Error("Shop not found.");
        return { shop: s, items: ok(await sb.from("items").select("*").eq("shop_id", id).order("sort_order")) };
      },
      placeOrder: async function (o) {
        validateOrderInput(o);
        var r = await sb.rpc("place_order", { p_shop_id: o.shop_id, p_items: o.lines.map(function (l) { return { item_id: l.id, qty: l.qty }; }), p_name: o.customer_name, p_phone: o.phone, p_address: o.address, p_area: o.area || "", p_notes: o.notes || "", p_payment_method: o.payment_method });
        return ok(r);
      },
      getOrder: async function (id) { var o = ok(await sb.from("orders").select(ORDER_SEL).eq("id", id).maybeSingle()); if (!o) throw new Error("Order not found."); return o; },
      myOrders: async function () { var s = await Live.session(); return ok(await sb.from("orders").select(ORDER_SEL).eq("customer_id", s.user.id).order("created_at", { ascending: false })); },
      cancelOrder: async function (id) { return ok(await sb.rpc("cancel_my_order", { p_order_id: id })); },
      payOnline: async function (order) {
        var tok = (await sb.auth.getSession()).data.session.access_token;
        var hdr = { "Content-Type": "application/json", Authorization: "Bearer " + tok };
        var r = await fetch("/.netlify/functions/razorpay-order", { method: "POST", headers: hdr, body: JSON.stringify({ order_id: order.id }) });
        var d = await r.json().catch(function () { return {}; }); if (!r.ok) throw new Error(d.error || "Online payment is not available right now.");
        await loadScript("https://checkout.razorpay.com/v1/checkout.js");
        return new Promise(function (resolve, reject) {
          var rz = new window.Razorpay({ key: d.key_id, amount: d.amount, currency: d.currency, name: "PAHUNCH", description: "Order #" + d.order_no, order_id: d.razorpay_order_id,
            prefill: { name: order.customer_name, contact: order.phone }, theme: { color: "#16B8A6" },
            modal: { ondismiss: function () { reject(new Error("Payment cancelled")); } },
            handler: function (resp) {
              fetch("/.netlify/functions/razorpay-verify", { method: "POST", headers: hdr, body: JSON.stringify({ order_id: order.id, razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature }) })
                .then(function (v) { return v.json().then(function (vd) { v.ok ? resolve() : reject(new Error(vd.error || "Payment could not be verified.")); }); }).catch(reject);
            } });
          rz.on("payment.failed", function (e) { reject(new Error((e.error && e.error.description) || "Payment failed")); }); rz.open();
        });
      },
      createRequest: async function (r) {
        if (!validPhone(r.phone)) throw new Error("Enter a valid 10-digit mobile number.");
        var s = await Live.session(); return ok(await sb.from("delivery_requests").insert({ customer_id: s.user.id, type: r.type, pickup_address: r.pickup_address, drop_address: r.drop_address, description: r.description, customer_name: r.customer_name, phone: cleanPhone(r.phone) }).select().single());
      },
      myRequests: async function () { var s = await Live.session(); return ok(await sb.from("delivery_requests").select("*").eq("customer_id", s.user.id).order("created_at", { ascending: false })); },
      adminOrders: async function () { return ok(await sb.from("orders").select(ORDER_SEL).order("created_at", { ascending: false }).limit(300)); },
      updateOrder: async function (id, patch) { return ok(await sb.from("orders").update(patch).eq("id", id).select(ORDER_SEL).single()); },
      adminShops: async function () { var ses = await Live.session(), q = sb.from("shops").select("*").order("name"); if (ses && ses.profile.role !== "admin") q = q.eq("owner_id", ses.user.id); return ok(await q); },
      saveShop: async function (s) { var row = Object.assign({}, s), id = row.id; delete row.id; return ok(id ? await sb.from("shops").update(row).eq("id", id).select().single() : await sb.from("shops").insert(row).select().single()); },
      adminItems: async function (shopId) { return ok(await sb.from("items").select("*").eq("shop_id", shopId).order("sort_order")); },
      saveItem: async function (it) { var row = Object.assign({}, it), id = row.id; delete row.id; return ok(id ? await sb.from("items").update(row).eq("id", id).select().single() : await sb.from("items").insert(row).select().single()); },
      deleteItem: async function (id) { ok(await sb.from("items").delete().eq("id", id)); },
      adminRequests: async function () { return ok(await sb.from("delivery_requests").select("*").order("created_at", { ascending: false }).limit(300)); },
      updateRequest: async function (id, patch) { return ok(await sb.from("delivery_requests").update(patch).eq("id", id).select().single()); },
      submitLead: async function (kind, data) {
        var table = { partner: "partner_leads", rider: "rider_leads", contact: "contact_messages" }[kind], row = Object.assign({}, data); delete row.__form;
        if (row.phone) { if (!validPhone(row.phone)) throw new Error("Enter a valid 10-digit mobile number."); row.phone = cleanPhone(row.phone); } else delete row.phone;
        Object.keys(row).forEach(function (k) { if (typeof row[k] === "string") row[k] = row[k].trim(); if (row[k] === "") delete row[k]; });
        ok(await sb.from(table).insert(row));
      },
      adminLeads: async function (kind) { var t = { partner: "partner_leads", rider: "rider_leads", contact: "contact_messages" }[kind]; return ok(await sb.from(t).select("*").order("created_at", { ascending: false }).limit(300)); },
      updateLead: async function (kind, id, patch) { var t = { partner: "partner_leads", rider: "rider_leads", contact: "contact_messages" }[kind]; return ok(await sb.from(t).update(patch).eq("id", id).select().single()); },
      forgotPassword: async function (email) { var r = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "auth.html?mode=reset" }); if (r.error) throw new Error(r.error.message); },
      onRecovery: function (cb) { sb.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") cb(); }); },
      updatePassword: async function (pw) { var r = await sb.auth.updateUser({ password: pw }); if (r.error) throw new Error(r.error.message); },
      riders: async function () { return ok(await sb.rpc("list_riders")) || []; },
      submitLead: async function (l) { ok(await sb.from("leads").insert({ kind: l.kind, name: l.name, phone: l.phone || null, email: l.email || null, details: l.details || {} })); },
      adminLeads: async function () { return ok(await sb.from("leads").select("*").order("created_at", { ascending: false }).limit(300)); },
      updateLead: async function (id, patch) { return ok(await sb.from("leads").update(patch).eq("id", id).select().single()); },
      setRole: async function (email, role) { ok(await sb.rpc("admin_set_role", { p_email: email, p_role: role })); },
      assignOwner: async function (shopId, email) { ok(await sb.rpc("admin_assign_shop_owner", { p_shop: shopId, p_email: email })); }
    };
  })();

  function friendly(e) {
    var m = (e && e.message) || "";
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) { var n = new Error("Can\u2019t reach the database. Check your internet connection. If this keeps happening, the SUPABASE_URL in assets/js/config.js may be wrong \u2014 open /diagnose.html."); n.network = true; return n; }
    if (/^Could not load https?:/i.test(m)) { var n2 = new Error("Could not load a required script (blocked or offline). Please check your connection and refresh."); return n2; }
    return e;
  }
  var API = LIVE ? Live : Demo;
  // wrap sync throws from demo adapter into rejected promises
  Object.keys(API).forEach(function (k) {
    if (typeof API[k] === "function" && k !== "resetDemo") { var f = API[k]; API[k] = function () { try { return Promise.resolve(f.apply(API, arguments)).catch(function (e) { throw friendly(e); }); } catch (e) { return Promise.reject(friendly(e)); } }; }
  });

  /* ---------------- session helpers ---------------- */
  var _session; // cached per page
  async function getSession(force) { if (_session === undefined || force) { await API.ready(); _session = await API.session(); } return _session; }
  async function requireLogin() {
    var s = await getSession();
    if (!s) { location.replace("auth.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search)); return new Promise(function () {}); }
    return s;
  }
  function demoBanner() {
    if (LIVE || $("#demo-banner") || !document.body.hasAttribute("data-app")) return;
    var b = document.createElement("div"); b.id = "demo-banner"; b.className = "demo-banner";
    b.innerHTML = '<span><strong>Demo mode</strong> — data is saved only in this browser. Connect Supabase in <code>assets/js/config.js</code> to go live.</span><button type="button" data-demo-reset>Reset demo</button>';
    document.body.insertBefore(b, document.body.firstChild);
    b.querySelector("[data-demo-reset]").addEventListener("click", function () { if (confirm("Reset all demo data (orders, accounts, cart)?")) { Demo.resetDemo(); location.href = "index.html"; } });
  }
  function setError(el, msg) {
    var w = el.closest(".field"); if (!w) return; w.classList.toggle("is-invalid", !!msg); el.setAttribute("aria-invalid", msg ? "true" : "false");
    var err = w.querySelector(".field__error");
    if (msg) { if (!err) { err = document.createElement("p"); err.className = "field__error"; err.id = (el.id || uid()) + "-error"; w.appendChild(err); el.setAttribute("aria-describedby", err.id); } err.textContent = msg; }
    else if (err) { err.remove(); el.removeAttribute("aria-describedby"); }
  }
  function checkFields(form) {
    var first = null;
    $$("[required]", form).forEach(function (el) {
      var v = (el.value || "").trim(), m = "";
      if (!v) m = "This field is required."; else if (el.type === "tel" && !validPhone(v)) m = "Enter a valid 10-digit mobile number."; else if (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) m = "Enter a valid email address."; else if (el.type === "password" && v.length < 6) m = "Use at least 6 characters.";
      setError(el, m); if (m && !first) first = el;
    });
    if (first) first.focus(); return !first;
  }
  function isAppPage() { return true; }

  document.addEventListener("input", function (e) { var el = e.target; if (el.closest && el.closest(".field.is-invalid") && String(el.value || "").trim()) setError(el, ""); });
  function quickUser() {
    try {
      if (LIVE) {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) { var v = JSON.parse(localStorage.getItem(k)), u = v && (v.user || (v.currentSession && v.currentSession.user)); if (u) return { name: (u.user_metadata && u.user_metadata.full_name) || u.email || "Account", email: u.email }; }
        }
      } else {
        var d = JSON.parse(localStorage.getItem("pah_demo_db_v1")), id = localStorage.getItem("pah_demo_session");
        var du = d && d.users.filter(function (x) { return x.id === id; })[0]; if (du) return { name: du.full_name || du.email, email: du.email };
      }
    } catch (e) {}
    return null;
  }
  function headerAuth() {
    var u = quickUser(); if (!u) return;
    $$('a.icon-btn[aria-label="My account"]').forEach(function (a) { a.classList.add("has-user"); a.setAttribute("aria-label", "My dashboard (" + u.name + ")"); a.title = u.name; a.innerHTML = '<span class="avatar avatar--sm" aria-hidden="true">' + esc((u.name || "?").trim().charAt(0).toUpperCase()) + "</span>"; });
    $$('#mobile-menu a[href="account.html"]').forEach(function (a) { a.textContent = "My dashboard"; });
  }
  document.addEventListener("DOMContentLoaded", function () {
    Cart.badge(); headerAuth(); demoBanner();
    document.addEventListener("click", function (e) { var b = e.target.closest("[data-logout]"); if (b) { e.preventDefault(); API.ready().then(function () { return API.signOut(); }).then(function () { Cart.badge(); location.href = "index.html"; }); } });
  });

  window.PAH = { LIVE: LIVE, api: API, cart: Cart, $: $, $$: $$, esc: esc, rupee: rupee, icon: icon, qs: qs, toast: toast, STATUS: STATUS, REQ_STATUS: REQ_STATUS, CATS: CATS,
    getSession: getSession, requireLogin: requireLogin, shopCard: shopCard, setError: setError, checkFields: checkFields, uid: uid, validPhone: validPhone, fmtDate: fmtDate, isAppPage: isAppPage };
})();
