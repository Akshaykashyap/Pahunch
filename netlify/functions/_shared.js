// Shared helpers for PAHUNCH Netlify Functions (no dependencies; Node 18+).
const crypto = require("crypto");

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing environment variable: ${k}`);
  return v;
};
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) });

async function sb(path, { method = "GET", body, headers = {} } = {}) {
  const url = `${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${path}`;
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  // Legacy JWT keys (eyJ...) go in both headers; new "sb_secret_..." keys must only be sent as `apikey`.
  const auth = key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` };
  const res = await fetch(url, {
    method,
    headers: { apikey: key, ...auth, "Content-Type": "application/json", Prefer: "return=representation", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

// Verify the caller's Supabase access token and return the user (or null).
async function userFromRequest(event) {
  const auth = event.headers.authorization || event.headers.Authorization || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const res = await fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/auth/v1/user`, {
    headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s));

module.exports = { env, json, sb, userFromRequest, hmac, safeEqual, isUuid };
