// POST { order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Verifies Razorpay's signature server-side, then marks the order paid.
const { env, json, sb, userFromRequest, hmac, safeEqual, isUuid } = require("./_shared");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  try {
    const user = await userFromRequest(event);
    if (!user) return json(401, { error: "Please log in again." });
    const b = JSON.parse(event.body || "{}");
    if (!isUuid(b.order_id) || !b.razorpay_order_id || !b.razorpay_payment_id || !b.razorpay_signature) return json(400, { error: "Invalid payment data." });

    const rows = await sb(`orders?id=eq.${b.order_id}&select=id,customer_id,razorpay_order_id,payment_status`);
    const order = rows && rows[0];
    if (!order || order.customer_id !== user.id) return json(404, { error: "Order not found." });
    if (order.razorpay_order_id !== b.razorpay_order_id) return json(400, { error: "Payment does not match this order." });

    const expected = hmac(env("RAZORPAY_KEY_SECRET"), `${b.razorpay_order_id}|${b.razorpay_payment_id}`);
    if (!safeEqual(expected, b.razorpay_signature)) {
      await sb(`orders?id=eq.${order.id}&payment_status=eq.pending`, { method: "PATCH", body: { payment_status: "failed" } });
      return json(400, { error: "Payment could not be verified." });
    }
    await sb(`orders?id=eq.${order.id}`, { method: "PATCH", body: { payment_status: "paid", razorpay_payment_id: b.razorpay_payment_id } });
    return json(200, { ok: true });
  } catch (e) {
    console.error("razorpay-verify", e);
    return json(500, { error: "Could not confirm the payment. If money was deducted, it will be reconciled — contact us." });
  }
};
