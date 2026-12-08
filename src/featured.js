// Featured listings, £19 a month, paid through Stripe.
// - POST /api/featured {action:"checkout"|"portal"} (signed-in club, x-club-session) -> a Stripe Checkout or billing-portal URL
// - POST /api/stripe-webhook (Stripe) -> keeps venues.featured_until in step with the subscription
// Needs the STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET secrets. Card details never touch this site.
import { claimFromSession } from "./clubauth.js";
import { mailJoe, background, ADMIN_URL } from "../lib/mail.js";

export const FEATURED_PENCE = 1900;
const SITE = "https://allaccesspadel.co.uk";
const DAY = 86400e3, GRACE = 3 * DAY; // a few days' grace so a slow card retry doesn't drop the badge
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Stripe wants form encoding with bracketed keys: line_items[0][price_data][currency]=gbp
function form(obj, pre = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (typeof v === "object") form(v, key, out); else out.append(key, String(v));
  }
  return out;
}
export async function stripe(env, path, params, method = "POST") {
  if (!env.STRIPE_SECRET_KEY) throw new Error("Payments aren't switched on yet.");
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { method, headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" }, body: method === "GET" ? undefined : form(params || {}) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `Stripe ${r.status}`);
  return j;
}

export async function onRequestPost({ request, env }) {
  const c = await claimFromSession(request, env);
  if (!c) return json({ error: "Please sign in again." }, 401);
  let b; try { b = await request.json(); } catch { b = {}; }
  const v = await env.DB.prepare("SELECT id, name, featured_until, stripe_customer, stripe_sub FROM venues WHERE id = ?").bind(c.venue_id).first();
  const claim = await env.DB.prepare("SELECT email FROM claims WHERE id = ?").bind(c.id).first();
  try {
    if (b.action === "portal") {
      if (!v.stripe_customer) return json({ error: "There's no Featured subscription on this listing yet." }, 400);
      const p = await stripe(env, "billing_portal/sessions", { customer: v.stripe_customer, return_url: `${SITE}/club.html` });
      return json({ url: p.url });
    }
    if (v.stripe_sub) return json({ error: "This listing already has a Featured subscription. Use 'Manage or cancel' to change it." }, 400);
    const meta = { venue_id: v.id, claim_id: c.id };
    const s = await stripe(env, "checkout/sessions", {
      mode: "subscription", client_reference_id: v.id,
      ...(v.stripe_customer ? { customer: v.stripe_customer } : { customer_email: claim?.email }),
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: FEATURED_PENCE, recurring: { interval: "month" },
        product_data: { name: `Featured listing: ${v.name}`, description: "Featured label, top of your town page and nearby searches on All Access Padel. Cancel any time." } } }],
      metadata: meta, subscription_data: { metadata: meta },
      allow_promotion_codes: "true", billing_address_collection: "auto",
      success_url: `${SITE}/club.html?featured=thanks`, cancel_url: `${SITE}/club.html`,
    });
    return json({ url: s.url });
  } catch (e) { return json({ error: e.message === "Payments aren't switched on yet." ? "Online payment isn't switched on yet. Use the contact page and we'll set you up." : "Couldn't open the payment page. Try again in a minute." }, 503); }
}

// ---- Stripe webhook ----
const enc = new TextEncoder();
async function verify(env, raw, header) {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=")).filter(p => p.length === 2).map(([k, v]) => [k, v]));
  const sigs = header.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !sigs.length) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(env.STRIPE_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${raw}`)))].map(b => b.toString(16).padStart(2, "0")).join("");
  return sigs.some(s => s.length === mac.length && [...s].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}

const subOf = inv => inv.subscription || inv.parent?.subscription_details?.subscription || null;
const metaOf = inv => inv.subscription_details?.metadata || inv.parent?.subscription_details?.metadata || inv.lines?.data?.[0]?.metadata || {};

export async function webhook({ request, env, ctx }) {
  const raw = await request.text();
  if (!(await verify(env, raw, request.headers.get("stripe-signature")))) return new Response("Bad signature", { status: 400 });
  const ev = JSON.parse(raw), o = ev.data?.object || {};
  if (ev.type === "checkout.session.completed" && o.mode === "subscription") {
    const id = o.metadata?.venue_id || o.client_reference_id;
    const v = id && await env.DB.prepare("SELECT name FROM venues WHERE id = ?").bind(id).first();
    if (v) {
      await env.DB.prepare("UPDATE venues SET stripe_customer = ?, stripe_sub = ?, featured_until = MAX(IFNULL(featured_until, 0), ?) WHERE id = ?")
        .bind(o.customer, o.subscription, Date.now() + 31 * DAY + GRACE, id).run();
      await background(ctx, mailJoe(env, `New Featured listing: ${v.name} (£19/month)`, [`${v.name} has started a Featured subscription at £19 a month.`, `Contact: ${o.customer_details?.email || o.customer_email || "(not given)"}`, "", `It's featured on the site now. Admin: ${ADMIN_URL}`], ev.id));
    }
  } else if (ev.type === "invoice.paid") {
    const sub = subOf(o), id = metaOf(o).venue_id;
    const end = Math.max(0, ...(o.lines?.data || []).map(l => l.period?.end || 0)) * 1000;
    if (end) await env.DB.prepare("UPDATE venues SET featured_until = MAX(IFNULL(featured_until, 0), ?) WHERE stripe_sub = ? OR (? IS NOT NULL AND id = ?)").bind(end + GRACE, sub, id || null, id || null).run();
  } else if (ev.type === "customer.subscription.deleted") {
    // Keep the badge until the end of what they've paid for, then it lapses on its own.
    const v = await env.DB.prepare("SELECT name FROM venues WHERE stripe_sub = ?").bind(o.id).first();
    await env.DB.prepare("UPDATE venues SET stripe_sub = NULL WHERE stripe_sub = ?").bind(o.id).run();
    if (v) await background(ctx, mailJoe(env, `Featured listing cancelled: ${v.name}`, [`${v.name} has cancelled its Featured subscription. The badge stays until the end of the paid month.`], ev.id));
  }
  return json({ received: true });
}
