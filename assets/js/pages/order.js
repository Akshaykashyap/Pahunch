(function () {
  var P = PAH, $ = P.$, esc = P.esc, id = P.qs("id"), timer = null, order = null;
  var STEPS = ["placed", "accepted", "preparing", "out_for_delivery", "delivered"];
  function payChip(o) { var m = o.payment_method === "cod" ? "Cash on delivery" : "Online payment"; var st = o.payment_method === "cod" ? "Pay " + P.rupee(o.total) + " on delivery" : ({ paid: "Paid", pending: "Payment pending", failed: "Payment failed", refunded: "Refunded" }[o.payment_status]); return m + " \u00b7 " + st; }
  function render(o) {
    order = o; document.title = "Order #" + o.order_no + " \u2014 PAHUNCH";
    var cancelled = o.status === "cancelled", idx = STEPS.indexOf(o.status), eta = new Date(new Date(o.created_at).getTime() + ((o.shop && 0) || 0) + 50 * 60000);
    var banner = "";
    if (P.qs("new") && !cancelled) banner = P.qs("pay") === "failed" ? '<div class="alert alert--warn"><strong>Order placed, but the payment did not complete.</strong> You can pay now below, or the order will stay unpaid.</div>' : '<div class="alert alert--ok"><strong>Thank you! Your order has been placed.</strong> The shop will confirm it shortly.</div>';
    var tl = cancelled ? '<div class="alert alert--warn"><strong>This order was cancelled.</strong> ' + esc(o.cancel_reason || "") + '</div>' :
      '<ol class="timeline">' + STEPS.map(function (s, i) { return '<li class="' + (i < idx ? "is-done" : i === idx ? "is-current" : "") + '"><span class="timeline__dot">' + (i < idx ? P.icon("check") : "") + '</span><span>' + esc(P.STATUS[s]) + '</span></li>'; }).join("") + '</ol>';
    var pay = o.payment_method === "online" && o.payment_status !== "paid" && !cancelled ? '<button class="btn btn--primary" type="button" id="pay-now">Pay ' + P.rupee(o.total) + ' now</button>' : "";
    var cancel = o.status === "placed" ? '<button class="btn btn--secondary" type="button" id="cancel-order">Cancel order</button>' : "";
    $("#order-view").innerHTML = banner +
      '<div class="order-head"><div><span class="eyebrow">Order #' + o.order_no + '</span><h1>' + (cancelled ? "Order cancelled" : o.status === "delivered" ? "Delivered" : esc(P.STATUS[o.status])) + '</h1><p class="muted">Placed ' + P.fmtDate(o.created_at) + (o.shop ? " from " + esc(o.shop.name) : "") + '</p></div><span class="chip chip--' + (cancelled ? "closed" : o.status === "delivered" ? "open" : "info") + '">' + esc(P.STATUS[o.status]) + '</span></div>' +
      '<div class="order-grid"><div class="card">' + tl + (cancelled || o.status === "delivered" ? "" : '<p class="note">Estimated delivery around ' + eta.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) + '. This page updates automatically.</p>') +
      '<div class="btn-row" style="margin-top:20px">' + pay + cancel + (o.shop && o.shop.phone ? '<a class="btn btn--secondary" href="tel:+91' + esc(o.shop.phone) + '">' + P.icon("tel") + 'Call shop</a>' : "") + '</div></div>' +
      '<div class="card"><h2 class="form-title">Order details</h2><ul class="cart-lines">' + (o.items || []).map(function (l) { return '<li><div><strong>' + esc(l.name) + '</strong><span class="muted">' + P.rupee(l.price) + ' \u00d7 ' + l.qty + '</span></div><span class="cart-lines__amt">' + P.rupee(l.price * l.qty) + '</span></li>'; }).join("") + '</ul>' +
      '<dl class="totals"><div><dt>Subtotal</dt><dd>' + P.rupee(o.subtotal) + '</dd></div><div><dt>Delivery fee</dt><dd>' + (o.delivery_fee ? P.rupee(o.delivery_fee) : "Free") + '</dd></div><div class="totals__sum"><dt>Total</dt><dd>' + P.rupee(o.total) + '</dd></div></dl>' +
      '<p class="note">' + esc(payChip(o)) + '</p><hr><h3 class="mini-h">Delivering to</h3><p>' + esc(o.customer_name) + '<br>' + esc(o.address) + (o.area ? ", " + esc(o.area) : "") + '<br>' + esc(o.phone) + '</p>' + (o.notes ? '<h3 class="mini-h">Note</h3><p>' + esc(o.notes) + '</p>' : "") + '</div></div>';
    var pn = $("#pay-now"); if (pn) pn.addEventListener("click", function () { pn.disabled = true; P.api.payOnline(o).then(function () { P.toast("Payment received. Thank you!"); return load(); }).catch(function (e) { pn.disabled = false; P.toast(e.message, "error"); }); });
    var co = $("#cancel-order"); if (co) co.addEventListener("click", function () { if (!confirm("Cancel this order?")) return; co.disabled = true; P.api.cancelOrder(o.id).then(function () { P.toast("Order cancelled."); return load(); }).catch(function (e) { co.disabled = false; P.toast(e.message, "error"); }); });
    clearTimeout(timer); if (!cancelled && o.status !== "delivered") timer = setTimeout(function () { load(true); }, 8000);
  }
  function load(quiet) { return P.api.getOrder(id).then(render).catch(function (e) { if (!quiet) { $("#order-loading").hidden = true; $("#order-view").innerHTML = '<div class="empty"><h2>Order not found</h2><p>We couldn\u2019t find this order. It may belong to a different account.</p><a class="btn btn--primary" href="account.html">My orders</a></div>'; } }).then(function () { $("#order-loading").hidden = true; }); }
  P.requireLogin().then(function () { if (!id) { $("#order-loading").hidden = true; $("#order-view").innerHTML = '<div class="empty"><h2>No order selected</h2><a class="btn btn--primary" href="account.html">My orders</a></div>'; return; } load(); });
})();
