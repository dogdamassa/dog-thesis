/* DOG ARMY. CoinGecko proxy — server-side and cached, so the browser never
   calls CoinGecko directly. Direct browser calls were getting rate-limited
   (HTTP 429) on busy IPs, which blanked the "DOG markets" price chart while
   the rest of the Radar (served from our own /data/*.json) kept working.
   Same proxy rationale as the KRAY functions here. Coin id is fixed — this is
   NOT an open passthrough. Public CoinGecko API, no key required. */

var CG = 'https://api.coingecko.com/api/v3';
var COIN = 'dog-go-to-the-moon-rune';

function getJson(url) {
  return fetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: { accept: 'application/json' }
  }).then(function (r) {
    if (!r.ok) throw new Error('upstream-' + r.status);
    return r.json();
  });
}

/* local currencies Intl does not list, but the calculator shows */
var FX_EXTRA = ['FOK', 'GGP', 'IMP', 'JEP', 'KID', 'TVD'];
function fxClean(src) {
  if (!src || typeof src !== 'object') return null;
  var iso = {};
  try { Intl.supportedValuesOf('currency').forEach(function (c) { iso[c] = 1; }); } catch (e) { iso = null; }
  var out = {}, n = 0;
  Object.keys(src).forEach(function (k) {
    var c = String(k).toUpperCase(), v = src[k];
    if (!/^[A-Z]{3}$/.test(c) || typeof v !== 'number' || !isFinite(v) || v <= 0) return;
    if (iso && !iso[c] && FX_EXTRA.indexOf(c) < 0) return;
    out[c] = v; n++;
  });
  return n >= 30 ? out : null;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'method' }); return; }

  var kind = String((req.query && req.query.kind) || '').trim();
  var url, sMax;
  /* DOG CITY scoreboard for /dogcity. dogcity.space sends no CORS header, so
     the browser cannot read it from here; this rides in the existing function
     because Hobby caps the project at 12 and it already has 12. Fixed
     upstream, trimmed to the public counters the dogcity.space landing shows. */
  if (kind === 'dogcity') {
    try {
      var m = await getJson('https://dogcity.space/api/dogcity/minter');
      var n = function (v) { return (typeof v === 'number' && isFinite(v)) ? v : null; };
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
      res.status(200).json({
        phase: typeof m.phase === 'string' ? m.phase.slice(0, 24) : null,
        accepting: typeof m.accepting === 'boolean' ? m.accepting : null,
        height: n(m.height),
        claimed: n(m.claimed),
        inscribed: n(m.inscribed)
      });
    } catch (e) {
      res.status(502).json({ error: 'upstream' });
    }
    return;
  }
  /* Daily USD exchange rates for the $DOG Calculator (/dog-calculator,
     /calculadora-dog). Rides here for the same 12-function reason. Primary:
     ExchangeRate-API open access (needs the "Rates By Exchange Rate API"
     credit, which the pages show); fallback: fawazahmed0/currency-api on
     jsDelivr. Fixed upstreams, ISO currency codes only, numbers only. */
  if (kind === 'fx') {
    var fx = null;
    try {
      var a = await getJson('https://open.er-api.com/v6/latest/USD');
      if (a && a.result === 'success') {
        fx = { source: 'ExchangeRate-API', updated: (Number(a.time_last_update_unix) || 0) * 1000, rates: fxClean(a.rates) };
      }
    } catch (e) { fx = null; }
    if (!fx || !fx.rates) {
      try {
        var b = await getJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
        fx = { source: 'fawazahmed0/currency-api', updated: Date.parse(b && b.date) || 0, rates: fxClean(b && b.usd) };
      } catch (e) { fx = null; }
    }
    if (!fx || !fx.rates) { res.status(502).json({ error: 'upstream' }); return; }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ base: 'USD', source: fx.source, updated: fx.updated, rates: fx.rates });
    return;
  }
  if (kind === 'markets') {
    url = CG + '/coins/markets?vs_currency=usd&ids=' + COIN;
    sMax = 120;
  } else if (kind === 'chart') {
    var days = String((req.query && req.query.days) || '1').replace(/[^0-9]/g, '') || '1';
    url = CG + '/coins/' + COIN + '/market_chart?vs_currency=usd&days=' + days;
    sMax = 300;
  } else {
    res.status(400).json({ error: 'bad-kind' }); return;
  }

  try {
    var data = await getJson(url);
    /* edge-cache the shared answer so CoinGecko sees ~1 call regardless of traffic */
    res.setHeader('Cache-Control',
      'public, s-maxage=' + sMax + ', stale-while-revalidate=' + (sMax * 10));
    res.status(200).json(data);
  } catch (e) {
    res.status(502).json({ error: 'upstream' });
  }
};
