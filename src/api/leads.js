// Court-building enquiries from /build-padel-courts. Stored in D1 (table `leads`), emailed to Joe,
// and acknowledged by email to the enquirer. Only shared with installers when consent is given.
import { json, clean, newId, ipHash, tooMany, needDb } from "../../lib/shared.js";
import { mailJoe, background, ADMIN_URL } from "../../lib/mail.js";
import { sendEmail } from "../../lib/brevo.js";

export const LEADS_SQL = "CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT, org TEXT, email TEXT, phone TEXT, site TEXT, postcode TEXT, courts TEXT, kind TEXT, timing TEXT, planning TEXT, message TEXT, consent INTEGER, status TEXT DEFAULT 'new', notes TEXT, ip TEXT, created INTEGER)";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function onRequestPost({ request, env, ctx }) {
  const no = needDb(env); if (no) return no;
  let b; try { b = await request.json(); } catch { return json({ error: "That didn't look right. Try again." }, 400); }
  if (b.website) return json({ ok: true }); // honeypot
  const l = { name: clean(b.name, 80), org: clean(b.org, 120), email: clean(b.email, 120), phone: clean(b.phone, 40), site: clean(b.site, 60),
    postcode: clean(b.postcode, 10).toUpperCase(), courts: clean(b.courts, 20), kind: clean(b.kind, 40), timing: clean(b.when, 40), planning: clean(b.planning, 40), message: clean(b.message, 2000) };
  if (l.name.length < 2) return json({ error: "Add your name." }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email)) return json({ error: "Add an email address so installers can reach you." }, 400);
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(l.postcode) && !/^[A-Z]{1,2}\d[A-Z\d]?$/.test(l.postcode)) return json({ error: "Add the site's postcode (or at least the first half, like OX12)." }, 400);
  if (b.consent !== true) return json({ error: "Tick the box so we can pass your details to installers." }, 400);
  await env.DB.prepare(LEADS_SQL).run();
  const ip = await ipHash(request);
  if (await tooMany(env.DB, "leads", ip, 3)) return json({ error: "You've sent a few enquiries recently. Try again later, or use the contact page." }, 429);
  const id = newId();
  await env.DB.prepare("INSERT INTO leads (id, name, org, email, phone, site, postcode, courts, kind, timing, planning, message, consent, ip, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)")
    .bind(id, l.name, l.org, l.email, l.phone, l.site, l.postcode, l.courts, l.kind, l.timing, l.planning, l.message, ip, Date.now()).run();
  await background(ctx, mailJoe(env, `Court-building enquiry: ${l.courts} ${l.kind.toLowerCase()} court(s), ${l.postcode}`, [
    "New enquiry from the 'Build padel courts' page. They've agreed we can share their details with up to three installers.", "",
    `Name:      ${l.name}${l.org ? ` (${l.org})` : ""}`, `Email:     ${l.email}`, `Phone:     ${l.phone || "(none)"}`, `Site:      ${l.site}, ${l.postcode}`,
    `Courts:    ${l.courts}, ${l.kind}`, `When:      ${l.timing}`, `Planning:  ${l.planning}`, "", l.message || "(no message)", "", `All leads: ${ADMIN_URL}`, `Reference: ${id}`,
  ], id));
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#0d1b3d;font-size:15px;line-height:1.55;max-width:560px">
<p>Hi ${esc(l.name.split(/\s+/)[0])},</p><p>Thanks for your enquiry about building padel courts. Here's what you sent us:</p>
<p style="background:#f3f1ea;padding:12px 14px;border-radius:6px">${esc(l.courts)} court(s), ${esc(l.kind.toLowerCase())}<br>${esc(l.site)}, ${esc(l.postcode)}<br>Timing: ${esc(l.timing)}<br>Planning: ${esc(l.planning)}</p>
<p>We'll match you with up to three installers who build this kind of court in your area, and they'll contact you to arrange a visit and quote, usually within a few working days. There's no obligation.</p>
<p>If anything changes, or you'd rather we didn't pass your details on after all, just reply to this email.</p>
<p>Thanks,<br>Joe Steele<br>All Access Padel, Wantage, Oxfordshire</p></body></html>`;
  const text = `Thanks for your enquiry about building padel courts: ${l.courts} court(s), ${l.kind.toLowerCase()}, ${l.site}, ${l.postcode}.\n\nWe'll match you with up to three installers who build this kind of court in your area, and they'll contact you to arrange a visit and quote, usually within a few working days. There's no obligation.\n\nIf anything changes, or you'd rather we didn't pass your details on after all, just reply to this email.\n\nJoe Steele\nAll Access Padel`;
  ctx?.waitUntil?.(sendEmail(env, { to: l.email, subject: "Your padel court enquiry", html, text, sender: { name: "Joe Steele", email: "joe@allaccesspadel.com" }, replyTo: { name: "Joe Steele", email: "joe@allaccesspadel.com" } }).catch(e => console.error("lead ack", e)));
  return json({ ok: true }, 201);
}
