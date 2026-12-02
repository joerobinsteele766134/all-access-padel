// Club sign-in: a verified club types its registered email and gets a one-time link.
// Login links last 30 minutes (24 hours when sent on approval) and work once; they start a 30-day session.
// Only SHA-256 hashes of login and session tokens are stored.
import { sendEmail } from "../lib/brevo.js";
const SITE = "https://allaccesspadel.co.uk";
const FROM = { email: "joe@allaccesspadel.com", name: "All Access Padel" };
export const SESSION_DAYS = 30;

const rand = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
export async function sha(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function makeLoginLink(env, claimId, minutes = 30) {
  const t = rand();
  await env.DB.prepare("INSERT INTO club_logins (token, claim_id, expires, created) VALUES (?,?,?,?)").bind(await sha(t), claimId, Date.now() + minutes * 60e3, Date.now()).run();
  return `${SITE}/club.html?login=${t}`;
}

export async function sendLoginEmail(env, claim, link, minutes = 30, intro = "") {
  const life = minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`;
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#0d1b3d;font-size:15px;line-height:1.55;max-width:560px">
<p>Hi ${esc(String(claim.name || "").split(/\s+/)[0] || "there")},</p>
${intro ? `<p>${esc(intro)}</p>` : ""}<p>Here's your sign-in link to manage <b>${esc(claim.venue || "your listing")}</b> on All Access Padel.</p>
<p style="margin:22px 0"><a href="${link}" style="background:#0d1b3d;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:6px;display:inline-block">Sign in</a></p>
<p>The link works once and expires in ${life}. You'll stay signed in on that device for ${SESSION_DAYS} days. To sign in again later, go to <a href="${SITE}/club.html" style="color:#2457d6">allaccesspadel.co.uk/club.html</a> and enter this email address.</p>
<p>If you didn't ask for this, you can ignore it. Nobody can sign in without access to this inbox.</p>
<p>All Access Padel</p>
<p style="font-size:12px;color:#4d5673">If the button doesn't work, copy this into your browser: ${esc(link)}</p></body></html>`;
  const text = `${intro ? intro + "\n\n" : ""}Here's your sign-in link to manage ${claim.venue || "your listing"} on All Access Padel:\n\n${link}\n\nThe link works once and expires in ${life}. You'll stay signed in on that device for ${SESSION_DAYS} days. To sign in again later, go to ${SITE}/club.html and enter this email address.\n\nIf you didn't ask for this, you can ignore it.`;
  return sendEmail(env, { to: claim.email, subject: `Sign in to manage ${claim.venue || "your listing"}`, html, text, replyTo: { email: "joe@allaccesspadel.com", name: "Joe Steele" }, sender: FROM });
}

// Find the claim for a signed-in request (x-club-session header).
export async function claimFromSession(request, env) {
  const s = String(request.headers.get("x-club-session") || "");
  if (!/^[a-f0-9]{64}$/.test(s)) return null;
  return env.DB.prepare("SELECT c.id, c.venue_id, c.name FROM club_sessions s JOIN claims c ON c.id = s.claim_id WHERE s.token = ? AND s.expires > ? AND c.status = 'approved'")
    .bind(await sha(s), Date.now()).first();
}

// POST /api/club-login  {email}  -> emails a one-time link (same reply either way, so it doesn't reveal who's registered)
// POST /api/club-login  {login}  -> swaps a one-time link for a 30-day session
// POST /api/club-login  {logout} -> ends the session
export async function onRequestPost({ request, env }) {
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  let b; try { b = await request.json(); } catch { return json({ error: "That didn't look right." }, 400); }
  if (b.logout && /^[a-f0-9]{64}$/.test(b.logout)) { await env.DB.prepare("DELETE FROM club_sessions WHERE token = ?").bind(await sha(b.logout)).run(); return json({ ok: true }); }
  if (b.login) {
    if (!/^[a-f0-9]{64}$/.test(b.login)) return json({ error: "That sign-in link isn't valid." }, 400);
    const h = await sha(b.login);
    const l = await env.DB.prepare("SELECT claim_id, expires, used FROM club_logins WHERE token = ?").bind(h).first();
    if (!l || l.used) return json({ error: "That sign-in link has already been used. Enter your email below for a new one." }, 401);
    if (l.expires < Date.now()) return json({ error: "That sign-in link has expired. Enter your email below for a new one." }, 401);
    const s = rand();
    await env.DB.batch([
      env.DB.prepare("UPDATE club_logins SET used = 1 WHERE token = ?").bind(h),
      env.DB.prepare("INSERT INTO club_sessions (token, claim_id, expires, created) VALUES (?,?,?,?)").bind(await sha(s), l.claim_id, Date.now() + SESSION_DAYS * 86400e3, Date.now()),
      env.DB.prepare("DELETE FROM club_sessions WHERE expires < ?").bind(Date.now()),
    ]);
    return json({ ok: true, session: s, days: SESSION_DAYS });
  }
  const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
  const done = json({ ok: true, message: "If that email is registered for a verified listing, a sign-in link is on its way. Check your inbox (and junk folder)." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter the email address you registered with." }, 400);
  const claims = (await env.DB.prepare("SELECT c.id, c.name, c.email, v.name AS venue FROM claims c LEFT JOIN venues v ON v.id = c.venue_id WHERE lower(c.email) = ? AND c.status = 'approved'").bind(email).all()).results || [];
  for (const c of claims.slice(0, 5)) {
    const recent = await env.DB.prepare("SELECT COUNT(*) n FROM club_logins WHERE claim_id = ? AND created > ?").bind(c.id, Date.now() - 3600e3).first();
    if (recent && recent.n >= 5) continue; // max 5 links an hour per listing
    try { await sendLoginEmail(env, c, await makeLoginLink(env, c.id)); } catch (e) { console.error("club login email", e); }
  }
  return done;
}

// One-off: tell every verified club about the new sign-in and send each a 24-hour link.
export const SIGNIN_NOTICE = "We've made managing your listing more secure and easier. Instead of a permanent private link, you now sign in with your email address, so your old link no longer works. Your changes also now go live straight away, and you can add your Instagram, Facebook, TikTok and X links.";
export async function notifyVerifiedClubs(env) {
  const { results } = await env.DB.prepare("SELECT c.id, c.name, c.email, c.venue_id, v.name AS venue FROM claims c LEFT JOIN venues v ON v.id = c.venue_id WHERE c.status = 'approved' ORDER BY c.created DESC").all();
  const seen = new Set(); const out = [];
  for (const c of results || []) {
    const k = String(c.email).toLowerCase() + "|" + c.venue_id; if (seen.has(k)) continue; seen.add(k);
    try { await sendLoginEmail(env, c, await makeLoginLink(env, c.id, 24 * 60), 24 * 60, SIGNIN_NOTICE); out.push(c.venue + ": sent"); }
    catch (e) { out.push(c.venue + ": " + e.message); }
  }
  return out;
}
