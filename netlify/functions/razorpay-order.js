// POST { order_id }  (Authorization: Bearer <supabase access token>)
// Creates a Razorpay order for an existing PAHUNCH order that the caller owns.
const { env, json, sb, userFromRequest, isUuid } = require("./_shared");

function friendlyRazorpay(desc) {
  if (/access denied/i.test(desc)) return "Razorpay blocked this request: an IP whitelist is set on your Razorpay account. In Razorpay go to Account & Settings \u2192 API keys and remove the whitelisted IPs (Test and Live).";
  if (/api key provided is invalid|authentication failed/i.test(desc)) return "The Razorpay keys saved in Netlify are wrong, or belong to the other mode. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.";
  return desc || "Could not start the payment.";
}

exports.handler = async (event) => {
  // Setup check used by /diagnose.html: reports which variables exist (never their values) and whether Razorpay accepts the keys.
  if (event.httpMethod === "GET" && event.queryStringParameters && event.queryStringParameters.check) {
    const has = (k) => !!process.env[k];
    const out = { env: { SUPABASE_URL: has("SUPABASE_URL"), SUPABASE_SERVICE_ROLE_KEY: has("SUPABASE_SERVICE_ROLE_KEY"), RAZORPAY_KEY_ID: has("RAZORPAY_KEY_ID"), RAZORPAY_KEY_SECRET: has("RAZORPAY_KEY_SECRET"), RAZORPAY_WEBHOOK_SECRET: has("RAZORPAY_WEBHOOK_SECRET") }, razorpay: null };
    if (out.env.RAZORPAY_KEY_ID && out.env.RAZORPAY_KEY_SECRET) {
      const id = process.env.RAZORPAY_KEY_ID;
      try {
        const r = await fetch("https://api.razorpay.com/v1/orders?count=1", { headers: { Authorization: "Basic " + Buffer.from(`${id}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64") } });
        const b = await r.json().catch(() => ({}));
        out.razorpay = { ok: r.ok, status: r.status, mode: id.startsWith("rzp_test_") ? "test" : id.startsWith("rzp_live_") ? "live" : "unknown", message: r.ok ? null : friendlyRazorpay(b.error && b.error.description) };
      } catch (e) { out.razorpay = { ok: false, status: 0, mode: "unknown", message: "Could not reach Razorpay from Netlify." }; }
    }
    return json(200, out);
  }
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
    if (!res.ok) return json(502, { error: friendlyRazorpay(rz.error && rz.error.description) });

    await sb(`orders?id=eq.${order.id}`, { method: "PATCH", body: { razorpay_order_id: rz.id } });
    return json(200, { key_id: keyId, razorpay_order_id: rz.id, amount: rz.amount, currency: rz.currency, order_no: order.order_no });
  } catch (e) {
    console.error("razorpay-order", e);
    return json(500, { error: "Payment setup failed. Please try again or choose cash on delivery." });
  }
};
