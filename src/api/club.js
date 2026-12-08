// Club self-service: a club with an approved (verified) claim token can edit its listing.
// Verified clubs' edits go live straight away. Each edit is logged with the old values so Joe can undo it from admin.
import { json, clean, newId, needDb } from "../../lib/shared.js";
import { mailJoe, background, ADMIN_URL } from "../../lib/mail.js";
import { claimFromSession } from "../clubauth.js";

export const EDITABLE = ["about", "deal", "price", "price_note", "hours", "facilities", "url", "book_url", "tel", "email", "courts", "instagram", "facebook", "tiktok", "x"];
export const FACILITIES = ["parking", "changing", "cafe", "bar", "racket_hire", "floodlit", "open_late", "accessible", "shop", "coaching", "singles", "pay_play"];
// Social links: accept a full link or just @handle, and store a clean https link on the right site.
const SOCIAL = { instagram: ["instagram.com"], facebook: ["facebook.com", "fb.com"], tiktok: ["tiktok.com"], x: ["x.com", "twitter.com"] };
const BASE = { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/", tiktok: "https://www.tiktok.com/@", x: "https://x.com/" };
function social(kind, raw) {
  let v = clean(raw, 200).trim(); if (!v) return "";
  if (/^@?[A-Za-z0-9._-]{1,60}$/.test(v)) return BASE[kind] + v.replace(/^@/, "");
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  let u; try { u = new URL(v); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|mobile)\./, "");
  if (!SOCIAL[kind].includes(host) || u.pathname.length < 2) return null;
  return `https://${host === "fb.com" ? "facebook.com" : host === "twitter.com" ? "x.com" : host}${u.pathname.replace(/\/+$/, "")}`;
}
const httpsOnly = u => { u = clean(u, 300); return !u || /^https:\/\/[^\s]+\.[^\s]+$/i.test(u) ? u : null; };

// Clubs sign in with their registered email and a one-time link (see clubauth.js); the old permanent links no longer work.
const claimFor = (request, env) => claimFromSession(request, env);

export async function onRequestGet({ request, env }) {
  const no = needDb(env); if (no) return no;
  const c = await claimFor(request, env);
  if (!c) return json({ error: "Please sign in again." }, 401);
  const v = await env.DB.prepare(`SELECT id, name, postcode, district, IFNULL(hidden, 0) AS hidden, featured_until, CASE WHEN stripe_sub IS NOT NULL THEN 1 ELSE 0 END AS subscribed, CASE WHEN stripe_customer IS NOT NULL THEN 1 ELSE 0 END AS has_billing, ${EDITABLE.join(", ")} FROM venues WHERE id = ?`).bind(c.venue_id).first();
  const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM venue_edits WHERE venue_id = ? AND status = 'pending'").bind(c.venue_id).first();
  return json({ venue: v, contact: c.name, pending: pending?.n || 0, facilities: FACILITIES });
}

export async function onRequestPost({ request, env, ctx }) {
  const no = needDb(env); if (no) return no;
  const c = await claimFor(request, env);
  if (!c) return json({ error: "Please sign in again." }, 401);
  let b; try { b = await request.json(); } catch { return json({ error: "That didn't look right. Try again." }, 400); }
  if (b.visibility === "hide" || b.visibility === "show") { // show or hide the whole listing
    const hide = b.visibility === "hide" ? 1 : 0;
    const v = await env.DB.prepare("SELECT name, IFNULL(hidden, 0) AS hidden FROM venues WHERE id = ?").bind(c.venue_id).first();
    if (v.hidden === hide) return json({ ok: true, hidden: !!hide });
    const id = newId();
    await env.DB.batch([
      env.DB.prepare("UPDATE venues SET hidden = ?, updated = ? WHERE id = ?").bind(hide, Date.now(), c.venue_id),
      env.DB.prepare("INSERT INTO venue_edits (id, venue_id, claim_id, data, prev, status, created) VALUES (?,?,?,?,?, 'approved', ?)")
        .bind(id, c.venue_id, c.id, JSON.stringify({ hidden: hide ? "yes" : "no" }), JSON.stringify({ hidden: hide ? "no" : "yes" }), Date.now()),
    ]);
    await background(ctx, mailJoe(env, `${hide ? "Listing hidden" : "Listing shown again"}: ${v.name}`, [
      `${c.name} (verified) has ${hide ? "hidden" : "turned back on"} the listing for ${v.name}.`,
      hide ? "It's off the site and out of search until they show it again." : "It's back on the site.", "", `Admin: ${ADMIN_URL}`], id));
    return json({ ok: true, hidden: !!hide });
  }
  const d = {
    about: clean(b.about, 600), deal: clean(b.deal, 300), price: clean(b.price, 80), price_note: clean(b.price_note, 200),
    hours: clean(b.hours, 120), courts: clean(b.courts, 60), tel: clean(b.tel, 40), email: clean(b.email, 120),
    facilities: (Array.isArray(b.facilities) ? b.facilities : []).filter(f => FACILITIES.includes(f)).join(","),
    url: httpsOnly(b.url), book_url: httpsOnly(b.book_url),
    instagram: social("instagram", b.instagram), facebook: social("facebook", b.facebook), tiktok: social("tiktok", b.tiktok), x: social("x", b.x),
  };
  const badSocial = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", x: "X" };
  for (const k in badSocial) if (d[k] === null) return json({ error: `That ${badSocial[k]} link doesn't look right. Paste the link to your profile or just your @handle.` }, 400);
  if (d.url === null || d.book_url === null) return json({ error: "Website and booking links must start with https://" }, 400);
  const v = await env.DB.prepare(`SELECT name, ${EDITABLE.join(", ")} FROM venues WHERE id = ?`).bind(c.venue_id).first();
  const changes = {};
  for (const k of EDITABLE) if ((d[k] || "") !== (v[k] || "")) changes[k] = d[k];
  if (!Object.keys(changes).length) return json({ error: "Nothing has changed." }, 400);
  const id = newId();
  const prev = {}; for (const k in changes) prev[k] = v[k] || "";
  const keys = Object.keys(changes);
  // Verified club: the change goes live now, logged as approved with the old values kept for undo.
  await env.DB.batch([
    env.DB.prepare("INSERT INTO venue_edits (id, venue_id, claim_id, data, prev, status, created) VALUES (?,?,?,?,?, 'approved', ?)")
      .bind(id, c.venue_id, c.id, JSON.stringify(changes), JSON.stringify(prev), Date.now()),
    env.DB.prepare(`UPDATE venues SET ${keys.map(k => `${k} = ?`).join(", ")}, updated = ? WHERE id = ?`).bind(...keys.map(k => changes[k] || null), Date.now(), c.venue_id),
  ]);
  await background(ctx, mailJoe(env, `Listing updated: ${v.name}`, [
    `${c.name} (verified) has updated ${v.name}. The changes are live now.`, "",
    ...Object.entries(changes).map(([k, val]) => `${k}:\r\n  was: ${v[k] || "(empty)"}\r\n  now: ${val || "(empty)"}`), "",
    `If anything looks wrong, press Undo on this edit in admin: ${ADMIN_URL}`, "", `Reference: ${id}`,
  ], id));
  return json({ ok: true, live: true }, 201);
}
