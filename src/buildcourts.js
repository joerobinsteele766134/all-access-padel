// /build-padel-courts: guide for clubs, schools, pubs and landowners thinking of building padel courts,
// with an enquiry form. Enquiries go to /api/leads (stored in D1, emailed to Joe) and, with consent,
// are passed to up to three installers.
export const BUILD_PATH = "/build-padel-courts";

const SOURCES = [
  ["LTA Padel: padel construction and installation", "https://ltapadel.org.uk/roles-venues/venues/padel-construction"],
  ["LTA: padel court construction guidance note", "https://www.lta.org.uk/4a230f/siteassets/padel/lta-padel-court-construction-guidance-note-2025.pdf"],
  ["SAPCA: find a member", "https://sapca.org.uk/"],
  ["Barbour ABI: padel court construction", "https://barbour-abi.com/padel-court-construction-why-its-booming-what-it-costs-whats-next/"],
  ["Padel Market: what it costs to build a padel court", "https://padelmarket.com/en-gb/blogs/blog/padel-court-cost-uk"],
];

const FAQ = [
  ["How much does it cost to build a padel court?", "Most single outdoor courts cost roughly £45,000 to £80,000 including groundworks, glass, lighting and installation. Covered and indoor courts cost more, because of the roof or building around them. A multi-court project with a canopy, lighting and drainage can run well into six figures."],
  ["Do I need planning permission?", "Usually, yes. Most courts need planning permission because of the glass walls, fencing and floodlights. Noise and light are the usual objections, so councils often ask for a noise assessment and limits on hours. Talk to your council's planning team early."],
  ["How do I choose an installer?", "The LTA recommends getting three quotes from members of SAPCA (the Sports and Play Construction Association), with one main contractor responsible for the whole build. Ask each for courts they've built nearby, what their warranty covers (the LTA suggests 10 years), and who handles groundworks, drainage and planning drawings."],
  ["How long does it take?", "Once you have planning permission, installing a court typically takes a few weeks, depending on the groundworks. Planning itself often takes two to four months, so allow six months or more from first enquiry to first game."],
  ["How much space do I need?", "A doubles court is 20m by 10m. Allow roughly 21m by 11m for each court plus walkways and access, and more height if it will be covered."],
  ["Can a court pay for itself?", "Many venues charge £20 to £50 an hour per court, depending on the area and time of day (see our UK Padel Price Index). How quickly a court pays back depends on how full you can keep it, especially at off-peak times."],
];

export function buildCourtsPage({ origin, page, esc, total }) {
  const body = `<style>
.bform{background:var(--card);border:2px solid var(--line);border-radius:8px;padding:20px;display:grid;gap:12px;max-width:720px}
.bform label{font-weight:700;font-size:15px}.bform input,.bform select,.bform textarea{font:inherit;width:100%;padding:11px;border:2px solid var(--navy);border-radius:6px;background:#fff;box-sizing:border-box}
.bform textarea{min-height:110px}.brow{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bform .ck{display:flex;gap:10px;align-items:flex-start;font-weight:400}.bform .ck input{width:auto;margin-top:4px}
.bform button{font:inherit;font-weight:800;background:var(--ball);color:var(--navy);border:2px solid var(--navy);border-radius:6px;padding:13px;cursor:pointer}
.hp{position:absolute;left:-9999px}.steps{counter-reset:s;list-style:none;padding:0}.steps li{counter-increment:s;padding:8px 0 8px 44px;position:relative}.steps li:before{content:counter(s);position:absolute;left:0;top:6px;width:30px;height:30px;border-radius:50%;background:var(--navy);color:#fff;display:grid;place-items:center;font-weight:800}
@media(max-width:640px){.brow{grid-template-columns:1fr}}
</style>
<h1>Thinking of building padel courts?</h1>
<p class="lead">Tell us about your site and we'll put you in touch with up to three padel court installers for quotes. It's free, and there's no obligation.</p>
<p>All Access Padel lists ${total}+ padel venues across the UK, so we see which areas are short of courts and what clubs charge. Clubs, schools, pubs, hotels, farms and councils are all adding courts, and court building is growing fast.</p>
<p><a class="btn" href="#enquire">Get quotes from installers</a></p>
<h2>How it works</h2>
<ol class="steps">
<li><b>Tell us about your project</b> using the form below. It takes two minutes.</li>
<li><b>We check it and match you</b> with up to three installers who build the kind of court you need in your area. We look for members of SAPCA, the sports construction trade body, as the LTA recommends.</li>
<li><b>They contact you</b> to arrange a site visit and quote. You choose whether to go ahead.</li>
</ol>
<p class="muted">We only share your details with installers if you tick the box to say we can. We never sell them to anyone else.</p>
<h2>What it costs</h2>
<p>A single outdoor padel court usually costs £45,000 to £80,000 to build, including groundworks, glass, lighting and installation. Industry figures put the typical court at around £70,000. Covered courts add the cost of a canopy, and indoor courts need a building. The LTA puts whole projects at £60,000 to £270,000, depending on how many courts you build and what the site needs.</p>
<p>What moves the price most: the ground (drainage and levelling), outdoor, covered or indoor, panoramic or standard glass, floodlights, and how many courts you build at once.</p>
<h2>Questions people ask</h2>
${FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}
<p>To see what venues near you charge, look at the <a href="/padel-price-index">UK Padel Price Index</a> or <a href="/padel-prices">compare prices by city</a>.</p>
<h2 id="enquire">Get quotes</h2>
<form class="bform" id="bForm" novalidate style="position:relative">
<div class="brow"><div><label for="bn">Your name</label><input id="bn" maxlength="80" required autocomplete="name"></div>
<div><label for="bo">Organisation (optional)</label><input id="bo" maxlength="120" autocomplete="organization"></div></div>
<div class="brow"><div><label for="be">Email</label><input id="be" type="email" maxlength="120" required autocomplete="email"></div>
<div><label for="bp">Phone (optional)</label><input id="bp" type="tel" maxlength="40" autocomplete="tel"></div></div>
<div class="brow"><div><label for="bt">What kind of site?</label><select id="bt"><option>Sports or tennis club</option><option>School, college or university</option><option>Pub, hotel or restaurant</option><option>Farm or private land</option><option>Leisure centre or council</option><option>Gym or health club</option><option>New padel venue</option><option>Home or private court</option><option>Other</option></select></div>
<div><label for="bpc">Site postcode</label><input id="bpc" maxlength="10" required autocomplete="postal-code" placeholder="e.g. OX12 8AA"></div></div>
<div class="brow"><div><label for="bc">How many courts?</label><select id="bc"><option>1</option><option>2</option><option>3 or 4</option><option>5 or more</option><option>Not sure yet</option></select></div>
<div><label for="bk">Indoor or outdoor?</label><select id="bk"><option>Outdoor</option><option>Covered (roof, open sides)</option><option>Indoor</option><option>Not sure yet</option></select></div></div>
<div class="brow"><div><label for="bw">When would you like to build?</label><select id="bw"><option>Within 6 months</option><option>6 to 12 months</option><option>More than a year away</option><option>Just exploring</option></select></div>
<div><label for="bpl">Planning permission</label><select id="bpl"><option>Not started</option><option>Applied for</option><option>Granted</option><option>Not needed or not sure</option></select></div></div>
<label for="bm">Anything else? (optional)</label><textarea id="bm" maxlength="2000" placeholder="Space available, budget, ground conditions, anything installers should know"></textarea>
<input class="hp" id="bhp" tabindex="-1" autocomplete="off" aria-hidden="true">
<label class="ck"><input type="checkbox" id="bok"> <span>Yes, share my details with up to three padel court installers so they can contact me about a quote. (We need this to match you.)</span></label>
<button type="submit">Get quotes</button>
<p id="bs" role="status" style="font-weight:700;margin:0"></p>
<p class="muted" style="margin:0">See our <a href="/privacy">privacy policy</a>. Installers: want to receive enquiries? <a href="/contact">Get in touch</a>.</p>
</form>
<h2>Sources</h2>
<ul>${SOURCES.map(([t, u]) => `<li><a href="${u}" rel="noopener">${esc(t)}</a></li>`).join("")}</ul>
<script>
(()=>{const $=i=>document.getElementById(i);$("bForm").addEventListener("submit",async e=>{e.preventDefault();const s=$("bs");
if(!$("bok").checked){s.textContent="Tick the box so we can pass your details to installers.";return}
s.textContent="Sending…";const b={name:$("bn").value,org:$("bo").value,email:$("be").value,phone:$("bp").value,site:$("bt").value,postcode:$("bpc").value,courts:$("bc").value,kind:$("bk").value,when:$("bw").value,planning:$("bpl").value,message:$("bm").value,consent:true,website:$("bhp").value};
try{const r=await fetch("/api/leads",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)});const j=await r.json().catch(()=>({}));
if(r.ok){$("bForm").innerHTML='<h3 style="margin:0">Thanks, we\\'ve got your enquiry</h3><p style="margin:0">We\\'ve emailed you a copy. We\\'ll match you with installers and they\\'ll be in touch, usually within a few working days.</p>'}else s.textContent=j.error||"Something went wrong. Try again."}catch(x){s.textContent="Couldn't send that. Check your connection and try again."}})})();
</script>`;
  const ld = [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "Service", name: "Padel court installer matching", serviceType: "Padel court construction quotes", areaServed: "GB", provider: { "@type": "Organization", name: "All Access Padel", url: `${origin}/` }, url: `${origin}${BUILD_PATH}` }];
  return page({ origin, path: BUILD_PATH, title: "Build a padel court: costs, planning and free installer quotes | All Access Padel",
    description: "Thinking of building padel courts? What a court costs in the UK, planning, space and timescales, and free quotes from up to three padel court installers.", body, jsonld: ld });
}
