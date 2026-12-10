**Subject:** PAHUNCH — Phase 1: ordering platform (listings, shop pages, cart/checkout, payments, admin)

**Description**
Extend the PAHUNCH marketing site into a working ordering platform (website first, mobile app later).

**Scope (Phase 1 — done in this build)**
- Supabase (Postgres) schema with row-level security; server-side pricing via `place_order()`
- Pages: shop listing (grocery/food/pharmacy), shop detail + menu, cart/checkout, order tracking, login/signup, account
- Express & Pick&Drop request form
- Razorpay (online) + COD; Netlify Functions for order creation, signature verification, webhook
- Admin / shop-owner / rider dashboard (overview, orders, requests, leads & messages, shops, menu, users)
- Partner / Delivery Partner / Contact forms stored in DB (leads); Privacy Policy and Terms pages
- Order workflow screen: one-tap Accept / Prepare / Out for delivery / Delivered, reject with reason, rider assignment with name/phone shown to customer, sound + tab-title alerts, WhatsApp/Call/Maps links
- Installable PWA (manifest + service worker)

**Out of scope / next phases**
- Phase 2: mobile app (Expo/React Native, same Supabase backend)
- Phase 3: live rider tracking, push notifications, coupons, ratings

**Acceptance**
- Customer can sign up, order from a shop with COD and online payment, and track status
- Shop owner/admin can manage menu and orders; admin can assign riders
- RLS prevents customers seeing others' orders or changing payment/price fields

**Setup needed from client:** Supabase project, Razorpay account (KYC), real shop/menu data, Privacy Policy & Terms text.
