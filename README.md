# PAHUNCH — website + ordering platform (Phase 1)

Static website (HTML/CSS/JS) + Supabase (database, login) + Netlify Functions (Razorpay payments).

## What works
Services → shop listings (Grocery / Food / Pharmacy) → shop detail with menu → cart → checkout (COD or Razorpay) →
order tracking. Express and Pick & Drop requests. Customer accounts. Admin / shop-owner / rider dashboard.

## Run it with NO setup (demo mode)
Open `index.html` through any static server (or deploy as-is). While `assets/js/config.js` has empty Supabase values the site runs in
**demo mode**: data lives only in the visitor's browser. Demo logins: `admin@pahunch.demo / admin123`, `rider@pahunch.demo / rider123`.

## Go live (≈ 30 minutes)

### 1. Supabase (free)
1. supabase.com → New project (region: Mumbai / `ap-south-1`). Save the database password.
2. **SQL Editor → New query** → paste `supabase/schema.sql` → Run. Then paste `supabase/seed.sql` → Run (sample shops; delete/replace later from the admin panel).
3. **Authentication → Providers → Email**: for launch, turn **off "Confirm email"** (or keep it on and customers confirm by email).
4. **Project Settings → API**: copy *Project URL* and the *anon public* key into `assets/js/config.js`.
5. Sign up on your website with your own email, then in SQL Editor run:
   `update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR_EMAIL');`
   → open `/admin.html`. From there add shops, items, riders and shop owners (Users tab).

### 2. Netlify (deploy from Git — needed for payment functions)
Netlify "drag & drop" does **not** run functions. Use GitHub + Netlify (free):
1. Push this folder to a GitHub repo → Netlify → *Add new site → Import from Git*. No build command; publish directory `.`
2. **Site settings → Environment variables** add:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (**secret** — Supabase → Settings → API → service_role),
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
3. Razorpay Dashboard → Settings → Webhooks → add `https://YOUR-SITE/.netlify/functions/razorpay-webhook`, events `payment.captured`, `payment.failed`, same secret as above. Start with **Test mode** keys.
4. Partner / Delivery Partner / Contact forms: once Supabase is configured they are saved in the database (admin panel → *Leads & messages*). Until then they fall back to Netlify Forms (Netlify → Forms).

> Never put the service_role key or Razorpay secret in `config.js` or any browser file.

## Order workflow (who does what)
Order status is **not automatic** — a person moves it forward from `/admin.html`:
1. Customer places order → **Order placed**
2. Shop owner (or admin) taps **Accept order** → **Accepted** → **Start preparing** → **Ready — out for delivery**
3. Admin assigns a rider (dropdown on the order). The customer then sees the rider's name and a Call button.
4. Rider (or admin) taps **Picked up — start delivery** → **Mark as delivered**. Cash-on-delivery orders become *paid* automatically.
Shops can also **Reject** an order with a reason. The page refreshes every 10 seconds; turn on **Sound alerts** to hear new orders (keep the tab open).
Run `supabase/update-002-order-workflow.sql` once if you installed earlier.

## Roles
`customer` (default) · `shop_owner` (their shop, menu, orders) · `rider` (assigned deliveries) · `admin` (everything).

## Before real customers
Replace sample shops/prices, set real delivery fees, add Privacy Policy & Terms pages, test one full COD and one Razorpay test order,
and add Supabase email SMTP (default sender is rate-limited).

## If something does not work — open `/diagnose.html`
It checks your Supabase URL/key, whether the tables exist, whether "Confirm email" is on, and whether the payment functions are deployed, and tells you what to fix.

## Updating an existing install
If you already ran `schema.sql` earlier, also run `supabase/update-001-profile-address.sql` once (adds the saved-address column and the setup-check function). Keep your own values in `assets/js/config.js` when you copy new files over.

## Razorpay API keys ask for "Server IP addresses"?
Netlify Functions have no fixed IP. In the "Add your server IPs" pop-up clear the box and choose **Generate without IP whitelist** (Test mode asks no OTP). Your secret stays only in Netlify environment variables, and every payment is verified with a signature on the server.

## Pages
`diagnose` · `index` · `services` · `about` · `partner-with-us` · `delivery-partner` · `contact` · `shops` · `shop` · `checkout` · `order` · `auth` · `account` · `request` · `admin` · `privacy` · `terms` · `404`.

## Installable app (PWA)
The site is installable on phones ("Download App" button / browser menu → *Install app* / *Add to Home Screen*). A Play Store / App Store app (Expo) is Phase 2 and will use the same Supabase backend.

## Social links
Put your real profile URLs in `assets/js/config.js` → `SOCIAL`; the footer icons then open them.

## Legal
`privacy.html` and `terms.html` are sensible starting texts for this platform. **Have a lawyer review them** before launch (especially refunds, pharmacy rules and your registered business details).

## Tested
SQL schema + security rules on Postgres 16; full browser flow (browse → order → admin → rider → COD paid) against a local PostgREST with the real security rules (42 checks); Razorpay functions with mocked Razorpay/Supabase. **Not yet exercised with real Supabase Auth emails or real Razorpay keys** — do one test order in Razorpay *Test mode* first.
