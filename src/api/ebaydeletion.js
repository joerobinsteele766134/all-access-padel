// eBay Marketplace Account Deletion endpoint (required before eBay activates production API keys).
// GET ?challenge_code=… : eBay checks the endpoint; we reply with SHA-256(challengeCode + verificationToken + endpoint).
// POST : eBay tells us a user asked for their data to be deleted. We store no eBay user data, so we just acknowledge.
// The verification token is the EBAY_VERIFICATION_TOKEN secret, or settings.ebay_verification_token in D1.
const ENDPOINT = "https://allaccesspadel.co.uk/api/ebay-deletion";

async function token(env) {
  if (env.EBAY_VERIFICATION_TOKEN) return env.EBAY_VERIFICATION_TOKEN;
  const r = await env.DB.prepare("SELECT v FROM settings WHERE k = 'ebay_verification_token'").first().catch(() => null);
  return r && r.v;
}

export async function onRequestGet({ request, env }) {
  const code = new URL(request.url).searchParams.get("challenge_code");
  const t = await token(env);
  if (!code || !t) return new Response("Missing challenge_code", { status: 400 });
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code + t + ENDPOINT));
  const challengeResponse = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
  return new Response(JSON.stringify({ challengeResponse }), { headers: { "content-type": "application/json" } });
}

export async function onRequestPost() {
  return new Response(null, { status: 204 }); // nothing stored about eBay users, so nothing to delete
}
