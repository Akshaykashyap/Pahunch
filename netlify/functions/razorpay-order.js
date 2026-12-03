// POST { order_id }  (Authorization: Bearer <supabase access token>)
// Creates a Razorpay order for an existing PAHUNCH order that the caller owns.
const { env, json, sb, userFromRequest, isUuid } = require("./_shared");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  try {
    const user = await userFromRequest(event);
    if (!user) return json(401, { error: "Please log in again." });
    const { order_id } = JSON.parse(event.body || "{}");
    if (!isUuid(order_id)) return json(400, { error: "Invalid order." });

    const rows = await sb(`orders?id=eq.${order_id}&select=id,order_no,customer_id,total,payment_method,payment_status,status`);
    const order = rows && rows[0];
    if (!order || order.customer_id !== user.id) return json(404, { error: "Order not found." });
    if (order.payment_method !== "online") return json(400, { error: "This order is cash on delivery." });
    if (order.payment_status === "paid") return json(400, { error: "This order is already paid." });
    if (order.status === "cancelled") return json(400, { error: "This order was cancelled." });

    const keyId = env("RAZORPAY_KEY_ID"), keySecret = env("RAZORPAY_KEY_SECRET");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64") },
      body: JSON.stringify({ amount: order.total * 100, currency: "INR", receipt: `PAH${order.order_no}`, notes: { order_id: order.id, order_no: String(order.order_no) } }),
    });
    const rz = await res.json();
    if (!res.ok) return json(502, { error: rz.error?.description || "Could not start the payment." });

    await sb(`orders?id=eq.${order.id}`, { method: "PATCH", body: { razorpay_order_id: rz.id } });
    return json(200, { key_id: keyId, razorpay_order_id: rz.id, amount: rz.amount, currency: rz.currency, order_no: order.order_no });
  } catch (e) {
    console.error("razorpay-order", e);
    return json(500, { error: "Payment setup failed. Please try again or choose cash on delivery." });
  }
};
