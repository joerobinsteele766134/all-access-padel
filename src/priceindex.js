// UK Padel Price Index: /padel-price-index (report page) and /padel-price-index.csv (the data).
// Built live from the published court prices on the site, so it grows as prices are added.
// Each venue gives an off-peak (lowest) and peak (highest) non-member price per court per hour;
// per-player prices are multiplied by 4 (see courtPrice in townpages.js).
import { pricedVenues, priceGroups } from "./prices.js";

export const INDEX_PATH = "/padel-price-index";
const MIN_CITY = 3; // cities need at least this many priced venues to appear in the comparison

const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return !n ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const area = d => String(d || "").replace(/^(.*), City of$/, "$1").replace(/^City of /, "").replace(/ City$/, "");
const gbp = n => `£${Number.isInteger(n) ? n : n.toFixed(2).replace(/\.00$/, "")}`;
const r2 = n => Math.round(n * 2) / 2; // nearest 50p, so medians read naturally
const kind = c => { const s = String(c || ""); const ind = /Indoor/.test(s), out = /Outdoor/.test(s); return ind && !out ? "indoor" : out && !ind ? "outdoor" : "mixed"; };

export function priceIndex(venues, towns) {
  const priced = pricedVenues(venues);
  const off = priced.map(v => v.cp[0]), peak = priced.map(v => v.cp[1]);
  const ranged = priced.filter(v => v.cp[1] > v.cp[0]);
  const premium = median(ranged.map(v => (v.cp[1] - v.cp[0]) / v.cp[0] * 100));
  const cities = priceGroups(venues, towns).groups.filter(g => g.items.length >= MIN_CITY).map(g => ({
    name: g.hub.name, slug: g.hub.slug, n: g.items.length,
    off: r2(median(g.items.map(v => v.cp[0]))), peak: r2(median(g.items.map(v => v.cp[1]))),
    min: Math.min(...g.items.map(v => v.cp[0])), max: Math.max(...g.items.map(v => v.cp[1])),
  })).sort((a, b) => (a.off + a.peak) - (b.off + b.peak));
  const byKind = k => { const s = priced.filter(v => kind(v.courts) === k); return { n: s.length, off: r2(median(s.map(v => v.cp[0]))), peak: r2(median(s.map(v => v.cp[1]))) }; };
  const london = cities.find(c => c.slug === "london");
  const lon = priceGroups(venues, towns).groups.find(g => g.hub.slug === "london");
  const lonIds = new Set(lon ? lon.items.map(v => v.id) : []);
  const rest = priced.filter(v => !lonIds.has(v.id));
  return {
    n: priced.length, total: venues.length,
    off: r2(median(off)), peak: r2(median(peak)), premium: Math.round(premium), rangedN: ranged.length,
    cheapest: [...priced].sort((a, b) => a.cp[0] - b.cp[0]).slice(0, 5),
    dearest: [...priced].sort((a, b) => b.cp[1] - a.cp[1]).slice(0, 5),
    cities, indoor: byKind("indoor"), outdoor: byKind("outdoor"),
    london, restOff: r2(median(rest.map(v => v.cp[0]))), restPeak: r2(median(rest.map(v => v.cp[1]))), restN: rest.length,
    priced,
  };
}

const csvCell = s => { const v = String(s ?? ""); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export function priceIndexCsv(venues, towns, origin) {
  const groups = priceGroups(venues, towns).groups;
  const cityOf = id => (groups.find(g => g.items.some(v => v.id === id)) || {}).hub?.name || "";
  const rows = pricedVenues(venues).sort((a, b) => a.name.localeCompare(b.name)).map(v => [v.name, v.postcode, v.district, cityOf(v.id), v.country, v.courts, v.cp[0], v.cp[1], v.price, v.price_note, `${origin}/venues/${v.id}`]);
  return [["venue", "postcode", "district", "city_group", "country", "court_types", "offpeak_court_per_hour_gbp", "peak_court_per_hour_gbp", "published_price", "price_note", "listing"], ...rows]
    .map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const CSS = `<style>
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:18px 0}
.kpi{background:var(--card);border:2px solid var(--line);border-radius:6px;padding:14px}.kpi b{display:block;font:italic 800 34px/1 "Barlow Condensed",sans-serif}.kpi span{font-size:14px;color:var(--muted)}
.bars{background:var(--card);border:2px solid var(--line);border-radius:6px;padding:14px 16px;margin:12px 0}
.bar{display:grid;grid-template-columns:150px 1fr 120px;gap:10px;align-items:center;margin:8px 0;font-size:15px}
.track{position:relative;height:14px;background:#e8e4d8;border-radius:7px}.rng{position:absolute;top:0;bottom:0;background:var(--navy);border-radius:7px;min-width:6px}
.bar small{color:var(--muted)}.axis{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin:2px 130px 0 160px}
.ptable{width:100%;border-collapse:collapse;font-size:15px;background:var(--card);border:2px solid var(--line)}.ptable th{background:var(--navy);color:#fff;text-align:left;padding:9px}.ptable td{padding:9px;border-top:1px solid var(--line)}.ptable a{color:inherit;font-weight:700}
.scroll{overflow-x:auto}.cite{background:var(--card);border-left:6px solid var(--ball);padding:12px 16px;margin:16px 0}
@media(max-width:640px){.bar{grid-template-columns:100px 1fr 90px}.axis{margin:2px 100px 0 110px}}
</style>`;

export function priceIndexPage({ origin, venues, towns, esc, page, updated }) {
  const x = priceIndex(venues, towns);
  const month = new Date(updated || Date.now()).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" });
  const each = n => gbp(r2(n / 4 * 100) / 100);
  const maxScale = Math.max(80, ...x.cities.map(c => c.peak));
  const pct = n => (n / maxScale * 100).toFixed(1);
  const cityBars = x.cities.map(c => `<div class="bar"><a href="/padel-prices/${esc(c.slug)}">${esc(c.name)}</a>
<div class="track" role="img" aria-label="${esc(c.name)}: typical off-peak ${gbp(c.off)}, typical peak ${gbp(c.peak)}"><div class="rng" style="left:${pct(c.off)}%;width:${(pct(c.peak) - pct(c.off)).toFixed(1)}%"></div></div>
<span><b>${gbp(c.off)}–${gbp(c.peak)}</b> <small>(${c.n} venues)</small></span></div>`).join("");
  const londonLine = x.london && x.restN >= 5
    ? `<p>Playing in London costs more. A typical London court is ${gbp(x.london.off)} off-peak and ${gbp(x.london.peak)} at peak, against ${gbp(x.restOff)} and ${gbp(x.restPeak)} across the rest of the country (${x.london.n} London venues, ${x.restN} elsewhere).</p>` : "";
  const venueRows = (list, col) => list.map(v => `<tr><td><a href="/venues/${esc(v.id)}">${esc(v.name)}</a></td><td>${esc(area(v.district))}</td><td><b>${gbp(v.cp[col])}</b> (${each(v.cp[col])} each)</td></tr>`).join("");
  const body = `${CSS}
<p class="muted"><a href="/padel-prices">Padel prices</a> › Price Index</p>
<h1>UK Padel Price Index</h1>
<p class="lead">What it really costs to hire a padel court in the UK, from the published prices of ${x.n} padel venues. First look, ${esc(month)}.</p>
<div class="kpis">
<div class="kpi"><b>${gbp(x.off)}</b><span>typical off-peak court, per hour</span></div>
<div class="kpi"><b>${gbp(x.peak)}</b><span>typical peak court, per hour</span></div>
<div class="kpi"><b>${each(x.off)}–${each(x.peak)}</b><span>each, split four ways</span></div>
<div class="kpi"><b>${x.premium}%</b><span>typical peak-time premium</span></div>
</div>
<h2>The headlines</h2>
<p>A padel court typically costs <b>${gbp(x.off)} an hour off-peak</b> and <b>${gbp(x.peak)} at peak times</b>. Padel is played in fours, so that's about ${each(x.off)} to ${each(x.peak)} each. At clubs that charge different rates through the day, the peak price is typically ${x.premium}% higher than off-peak, so weekday daytime play is the easiest way to save.</p>
${londonLine}
<p>Prices vary hugely. The cheapest published rate we found was <b>${gbp(x.cheapest[0].cp[0])} a court</b> (${esc(x.cheapest[0].name)}, ${esc(area(x.cheapest[0].district))}); the most expensive was <b>${gbp(x.dearest[0].cp[1])}</b> (${esc(x.dearest[0].name)}).</p>
${x.indoor.n >= 5 && x.outdoor.n >= 5 ? `<p>Indoor courts cost more than outdoor or covered ones: typically ${gbp(x.indoor.off)}–${gbp(x.indoor.peak)} an hour indoors (${x.indoor.n} venues) against ${gbp(x.outdoor.off)}–${gbp(x.outdoor.peak)} outdoors (${x.outdoor.n} venues).</p>` : ""}
<h2>City by city</h2>
<p>Typical off-peak to peak price per court per hour, in cities where we have at least ${MIN_CITY} published prices. Cheapest first.</p>
<div class="bars">${cityBars}<div class="axis"><span>£0</span><span>${gbp(maxScale)}</span></div></div>
<p class="muted">Each city includes venues within 20 miles of the centre (15 for London). Small samples: treat as a guide, not an exact average.</p>
<h2>Cheapest off-peak courts</h2>
<div class="scroll"><table class="ptable"><thead><tr><th>Venue</th><th>Area</th><th>Off-peak court per hour</th></tr></thead><tbody>${venueRows(x.cheapest, 0)}</tbody></table></div>
<h2>Priciest peak-time courts</h2>
<div class="scroll"><table class="ptable"><thead><tr><th>Venue</th><th>Area</th><th>Peak court per hour</th></tr></thead><tbody>${venueRows(x.dearest, 1)}</tbody></table></div>
<h2>How we worked it out</h2>
<ul>
<li>We used the court hire prices that venues publish for non-members, collected from club websites and booking pages in November 2026. Where a venue charges per player, we multiplied by four to get a price per court.</li>
<li>Off-peak is the lowest published rate and peak is the highest. "Typical" means the median: half the venues charge less, half more.</li>
<li>This first look covers ${x.n} of the ${x.total} venues on All Access Padel: the ones with published prices we could confirm. Members' rates, offers and coaching are not included.</li>
<li>Prices change. Always check with the venue before you book. Clubs can update their own prices on All Access Padel.</li>
</ul>
<div class="cite"><b>Using these figures?</b> You're welcome to quote them with a link to <a href="${INDEX_PATH}">allaccesspadel.co.uk${INDEX_PATH}</a>. Download <a href="${INDEX_PATH}.csv">the full data (CSV)</a>. Press enquiries: <a href="mailto:joe@allaccesspadel.com">joe@allaccesspadel.com</a>.</div>
<p><a class="btn" href="/padel-prices">Compare padel prices near you</a></p>`;
  const description = `Hiring a padel court in the UK typically costs ${gbp(x.off)} an hour off-peak and ${gbp(x.peak)} at peak (${each(x.off)}–${each(x.peak)} each). City-by-city prices from ${x.n} venues.`;
  const ld = {
    "@context": "https://schema.org", "@type": "Dataset", name: "UK Padel Price Index",
    description: `Published non-member padel court hire prices (off-peak and peak, per court per hour) at ${x.n} UK padel venues, with city comparisons.`,
    url: `${origin}${INDEX_PATH}`, creator: { "@type": "Organization", name: "All Access Padel", url: `${origin}/` },
    temporalCoverage: "2026-11/..", spatialCoverage: { "@type": "Place", name: "United Kingdom" }, isAccessibleForFree: true,
    keywords: ["padel", "padel court prices", "padel cost UK", "court hire"],
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${origin}${INDEX_PATH}.csv` }],
  };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Padel prices", item: `${origin}/padel-prices` },
    { "@type": "ListItem", position: 2, name: "UK Padel Price Index", item: `${origin}${INDEX_PATH}` }] };
  return page({ origin, path: INDEX_PATH, title: `UK Padel Price Index: what a padel court costs (${month})`, description, body, jsonld: [ld, crumbs] });
}
