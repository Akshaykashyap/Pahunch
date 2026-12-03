// Razorpay webhook (Dashboard → Settings → Webhooks). Event: payment.captured (and payment.failed).
// URL: https://<your-site>/.netlify/functions/razorpay-webhook   Secret: RAZORPAY_WEBHOOK_SECRET
// Marks the order paid even if the customer closes the tab before returning to the site.
const { env, json, sb, hmac, safeEqual, isUuid } = require("./_shared");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  try {
    const sig = event.headers["x-razorpay-signature"] || "";
    const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body || "";
    if (!safeEqual(hmac(env("RAZORPAY_WEBHOOK_SECRET"), raw), sig)) return json(401, { error: "Bad signature" });
    const evt = JSON.parse(raw);
    const p = evt.payload && evt.payload.payment && evt.payload.payment.entity;
    const orderId = p && p.notes && p.notes.order_id;
    if (!p || !isUuid(orderId)) return json(200, { ignored: true });
    if (evt.event === "payment.captured") {
      await sb(`orders?id=eq.${orderId}&razorpay_order_id=eq.${p.order_id}`, { method: "PATCH", body: { payment_status: "paid", razorpay_payment_id: p.id } });
    } else if (evt.event === "payment.failed") {
      await sb(`orders?id=eq.${orderId}&payment_status=eq.pending`, { method: "PATCH", body: { payment_status: "failed" } });
    }
    return json(200, { ok: true });
  } catch (e) {
    console.error("razorpay-webhook", e);
    return json(500, { error: "error" });
  }
};
