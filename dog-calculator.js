/* DOG ARMY. Bitcoin & $DOG Calculator (/calculator EN, /calculadora PT-BR).
   Prices: the last trades of Kraken DOG/USD and BTC/USD over Kraken's public
   WebSocket v2 (ticker channel); Kraken's public REST ticker fills the first
   paint and takes over every 15 s if the stream drops.
   Everything converts through USD: 1 DOG = DOG/USD, 1 BTC = BTC/USD,
   1 sat = BTC/USD / 100,000,000, 1 unit of a fiat currency = 1 / its daily
   USD rate from /api/cg?kind=fx.
   External file on purpose: the CSP allows no inline script. */
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var form = document.getElementById('cx-form');
  if (!body || !form) return;

  var LANG = root.getAttribute('data-lang-pin') === 'pt' ? 'pt' : 'en';
  var LOC = LANG === 'pt' ? 'pt-BR' : 'en-US';
  var S = {
    en: {
      live: 'Live · Kraken DOG/USD · BTC/USD', poll: 'Kraken REST · every 15 s', retry: 'Kraken unreachable, retrying…',
      copied: 'Link copied', fxDown: 'Exchange rates unavailable right now: USD, BTC and sats still work.'
    },
    pt: {
      live: 'Ao vivo · Kraken DOG/USD · BTC/USD', poll: 'Kraken REST · a cada 15 s', retry: 'Sem conexão com a Kraken, tentando de novo…',
      copied: 'Link copiado', fxDown: 'Câmbio indisponível agora: USD, BTC e sats continuam funcionando.'
    }
  }[LANG];

  var SUPPLY = 1e11;
  var WS_URL = 'wss://ws.kraken.com/v2';
  var REST_URL = 'https://api.kraken.com/0/public/Ticker?pair=DOGUSD,XBTUSD';
  var FX_URL = '/api/cg?kind=fx';
  var POLL_MS = 15000;

  function $(id) { return document.getElementById(id); }
  var el = {
    status: $('cx-status'), live: $('cx-live'), p0: $('cx-p0'), p1: $('cx-p1'), p2: $('cx-p2'), chg: $('cx-chg'),
    b0: $('cx-b0'), bchg: $('cx-bchg'),
    dog: $('cx-dog'), val: $('cx-val'), cur: $('cx-cur'), curlbl: $('cx-curlbl'), asset: $('cx-asset'), assetlbl: $('cx-assetlbl'),
    result: $('cx-result'), also: $('cx-also'), share: $('cx-share'),
    thAmt: $('cx-th-amt'), search: $('cx-search'), none: $('cx-none'), toggle: $('cx-toggle'), table: $('cx-table')
  };
  var shareLabel = el.share ? el.share.textContent : '';
  var btcLogo = document.querySelector('img.cx-btc');
  var BTC_SRC = btcLogo ? btcLogo.getAttribute('src') : '/public/bitcoin-logo.svg';
  var ASSETS = { DOG: 1e6, BTC: 1, SATS: 1e5 }; /* the default amount of each coin */

  var st = {
    dog: null, btc: null, bid: null, ask: null, high: null, low: null, vol: null, vwap: null, chg: null, btcChg: null,
    ts: null, rates: { USD: 1 }, fx: 'loading',
    amount: Number(body.getAttribute('data-amount')) || 1e6,
    cur: body.getAttribute('data-cur') || 'USD', asset: 'DOG',
    edited: 'dog', typed: null, mode: 'connecting', touched: false
  };

  /* ---------- numbers ---------- */
  var NF = {};
  function nf(key, opts) {
    if (!NF[key]) NF[key] = new Intl.NumberFormat(LOC, opts);
    return NF[key];
  }
  function ok(v) { return typeof v === 'number' && isFinite(v); }
  function num(v) {
    var a = Math.abs(v);
    if (a !== 0 && a < 1) return nf('s4', { maximumSignificantDigits: 4 }).format(v);
    if (a < 1000) return nf('f2', { maximumFractionDigits: 2 }).format(v);
    return nf('f0', { maximumFractionDigits: 0 }).format(v);
  }
  function dogs(v) {
    if (!ok(v)) return '—';
    var a = Math.abs(v);
    return nf(a < 1 ? 'd5' : (a < 1000 ? 'd2' : 'd0'), { maximumFractionDigits: a < 1 ? 5 : (a < 1000 ? 2 : 0) }).format(v);
  }
  /* price = true: tickers show 4 significant digits, trailing zeros kept (0.0006300) */
  function money(v, cur, price) {
    if (!ok(v)) return '—';
    if (cur === 'SATS') return num(v) + ' sats';
    if (cur === 'BTC') return num(v) + ' BTC';
    if (cur === 'DOG') return dogs(v) + ' DOG';
    var a = Math.abs(v), key, o = { style: 'currency', currency: cur };
    if (a !== 0 && a < 1) {
      key = cur + (price ? ':p' : ':s');
      o.maximumSignificantDigits = 4;
      if (price) o.minimumSignificantDigits = 4;
    } else if (a >= 1e5) {
      key = cur + ':0';
      o.minimumFractionDigits = 0;
      o.maximumFractionDigits = 0;
    } else {
      key = cur + ':d';
    }
    try { return nf(key, o).format(v); } catch (e) { return num(v) + ' ' + cur; }
  }
  function pct(v) {
    if (!ok(v)) return '—';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + nf('pc', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(v)) + '%';
  }
  /* input field values: grouped, no currency symbol */
  function field(v, cur) {
    if (!ok(v)) return '';
    var a = Math.abs(v);
    if (cur === 'DOG') return dogs(v);
    if (cur === 'BTC') return nf('fb', { maximumFractionDigits: 8 }).format(v);
    if (a !== 0 && a < 1) return nf('fs', { maximumSignificantDigits: 6 }).format(v);
    if (cur === 'SATS') return nf('f2', { maximumFractionDigits: 2 }).format(v);
    if (a >= 1e5) return nf('f0', { maximumFractionDigits: 0 }).format(v);
    return nf('m2', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  }

  /* an amount of the coin being converted, with its unit */
  function amt(v, a) {
    if (!ok(v)) return '—';
    return field(v, a) + (a === 'SATS' ? ' sats' : ' ' + a);
  }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  /* "1.000.000", "1,000,000", "2,5mi", "500k", "1b", "R$ 30" */
  var MULT = { k: 1e3, mil: 1e3, mi: 1e6, mm: 1e6, m: 1e6, mn: 1e6, bi: 1e9, bn: 1e9, b: 1e9, tri: 1e12, t: 1e12 };
  function parse(s) {
    s = String(s || '').toLowerCase().replace(/[\s  ']/g, '');
    s = s.replace(/^[^\d.,]+/, '');
    var mult = 1, m = s.match(/(mil|tri|mi|mm|mn|bi|bn|k|m|b|t)$/);
    if (m) { mult = MULT[m[1]]; s = s.slice(0, -m[1].length); }
    s = s.replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return null;
    var dot = s.lastIndexOf('.'), com = s.lastIndexOf(','), dec = null;
    if (dot >= 0 && com >= 0) {
      dec = dot > com ? '.' : ',';
    } else if (dot >= 0 || com >= 0) {
      var sep = dot >= 0 ? '.' : ',';
      var parts = s.split(sep);
      if (parts.length === 2 && (mult !== 1 || parts[1].length !== 3 || parts[0] === '0' || parts[0] === '')) dec = sep;
    }
    var v;
    if (dec) {
      var i = s.lastIndexOf(dec);
      v = parseFloat(s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1).replace(/[.,]/g, ''));
    } else {
      v = parseFloat(s.replace(/[.,]/g, ''));
    }
    return ok(v) && v >= 0 ? v * mult : null;
  }

  /* USD value of one unit; null while the needed price or rate is missing */
  function usd(x) {
    if (x === 'USD') return 1;
    if (x === 'DOG') return ok(st.dog) && st.dog > 0 ? st.dog : null;
    if (x === 'BTC') return ok(st.btc) && st.btc > 0 ? st.btc : null;
    if (x === 'SATS') return ok(st.btc) && st.btc > 0 ? st.btc / 1e8 : null;
    var r = st.rates[x];
    return ok(r) && r > 0 ? 1 / r : null;
  }
  /* value of one unit of a in unit b */
  function per(a, b) {
    var x = usd(a), y = usd(b);
    return ok(x) && ok(y) ? x / y : null;
  }
  function perDog(cur) { return per('DOG', cur); }

  function txt(node, t) { if (node && node.textContent !== t) node.textContent = t; }

  /* ---------- rendering (throttled: Kraken can push many updates a second) ---------- */
  var rows = [];
  if (el.table) {
    Array.prototype.forEach.call(el.table.querySelectorAll('tbody tr'), function (tr) {
      rows.push({
        tr: tr, c: tr.getAttribute('data-c'),
        v1: tr.querySelector('.cx-v1'), vb: tr.querySelector('.cx-vb'), va: tr.querySelector('.cx-va'),
        key: (tr.textContent || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      });
    });
  }
  var faqLive = Array.prototype.slice.call(document.querySelectorAll('.cx-faq-live'));
  var heroEls = [el.p0, el.p1, el.p2];

  var queued = false, lastPaint = 0, prevDog = null;
  function schedule() {
    if (queued) return;
    queued = true;
    var wait = Math.max(0, 400 - (Date.now() - lastPaint));
    setTimeout(function () { requestAnimationFrame(paint); }, wait);
  }

  function flash(node, dir) {
    if (!node) return;
    node.classList.remove('cx-up', 'cx-down');
    void node.offsetWidth;
    node.classList.add(dir > 0 ? 'cx-up' : 'cx-down');
  }

  function paintStatus() {
    var t = st.mode === 'live' ? S.live : (st.mode === 'poll' ? S.poll : (st.mode === 'retry' ? S.retry : null));
    if (t) txt(el.status, t);
    if (el.live) el.live.setAttribute('data-mode', st.mode);
  }

  function paintHero() {
    heroEls.forEach(function (node) {
      if (!node) return;
      var u = node.getAttribute('data-u');
      txt(node, money(perDog(u), u, true));
    });
    [[el.chg, st.chg], [el.bchg, st.btcChg]].forEach(function (c) {
      if (!c[0]) return;
      txt(c[0], ok(c[1]) ? pct(c[1]) + ' 24h' : '');
      c[0].className = 'cx-chg' + (ok(c[1]) ? (c[1] >= 0 ? ' up' : ' down') : '');
    });
    if (el.b0) {
      var bu = el.b0.getAttribute('data-u');
      txt(el.b0, money(per('BTC', bu), bu));
    }
  }

  var lastAlso = null;
  function paintConverter() {
    var A = st.asset;
    var p = per(A, st.cur);
    if (st.edited === 'val' && ok(p) && p > 0 && ok(st.typed)) st.amount = st.typed / p;
    var worth = ok(p) ? st.amount * p : null;
    if (document.activeElement !== el.val && st.edited === 'dog') el.val.value = field(worth, st.cur);
    if (document.activeElement !== el.dog && st.edited === 'val') el.dog.value = field(st.amount, A);
    txt(el.curlbl, st.cur);
    txt(el.assetlbl, A);
    if (form.getAttribute('data-asset') !== A) form.setAttribute('data-asset', A);
    txt(el.result, amt(st.amount, A) + ' = ' + money(worth, st.cur));

    /* the line under the result: sats per DOG (with the Bitcoin logo), the
       amount in a second currency, and what one unit of the currency buys */
    var also = [];
    if (A === 'DOG') {
      var s = per('DOG', 'SATS');
      if (ok(s)) also.push({ btc: true, t: '1 DOG = ' + money(s, 'SATS', true) });
    } else {
      var d = per(A, 'DOG');
      if (ok(d)) also.push({ btc: true, t: (A === 'BTC' ? '1 BTC' : '1 sat') + ' = ' + dogs(d) + ' DOG' });
    }
    var extra = LANG === 'pt' ? ['USD', 'BRL'] : ['EUR', 'USD'];
    for (var i = 0; i < extra.length; i++) {
      if (extra[i] === st.cur) continue;
      var q = per(A, extra[i]);
      if (ok(q)) also.push({ t: '≈ ' + money(st.amount * q, extra[i]) });
      break;
    }
    if (ok(p) && p > 0 && st.cur !== A) {
      var one = st.cur === 'SATS' ? '1 sat' : (st.cur === 'BTC' || st.cur === 'DOG' ? '1 ' + st.cur : money(1, st.cur));
      also.push({ t: one + ' = ' + (A === 'BTC' ? money(1e8 / p, 'SATS') : amt(1 / p, A)) });
    }
    var needsFx = !/^(USD|SATS|BTC|DOG)$/.test(st.cur);
    var html = needsFx && st.fx === 'down' ? esc(S.fxDown) : also.map(function (x) {
      return '<span class="cx-also-i">' + (x.btc ? '<img class="cx-btc" src="' + BTC_SRC + '" alt="" width="15" height="15">' : '') + esc(x.t) + '</span>';
    }).join('<span class="cx-sep" aria-hidden="true">·</span>');
    if (html !== lastAlso) { el.also.innerHTML = html; lastAlso = html; }
    txt(el.thAmt, amt(st.amount, A));

    Array.prototype.forEach.call(form.querySelectorAll('.cx-chips:not(.cx-amts) .cx-chip, .cx-amts[data-for="' + A + '"] .cx-chip'), function (b) {
      var on = b.hasAttribute('data-cur') ? b.getAttribute('data-cur') === st.cur
        : Math.abs(Number(b.getAttribute('data-amount')) - st.amount) < 1e-9;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function paintMarket() {
    var u = function (id, t) { txt($(id), t); };
    u('cx-m-last', money(st.dog, 'USD', true));
    u('cx-m-chg', pct(st.chg));
    var chgEl = $('cx-m-chg');
    if (chgEl) chgEl.className = ok(st.chg) ? (st.chg >= 0 ? 'up' : 'down') : '';
    u('cx-m-high', money(st.high, 'USD', true));
    u('cx-m-low', money(st.low, 'USD', true));
    u('cx-m-bid', money(st.bid, 'USD', true));
    u('cx-m-ask', money(st.ask, 'USD', true));
    var spread = ok(st.bid) && ok(st.ask) && st.ask + st.bid > 0 ? (st.ask - st.bid) / ((st.ask + st.bid) / 2) * 100 : null;
    u('cx-m-spread', ok(spread) ? pct(spread).replace('+', '') : '—');
    u('cx-m-vol', ok(st.vol) ? dogs(st.vol) + ' DOG' + (ok(st.vwap) ? ' · ≈ ' + money(st.vol * st.vwap, 'USD') : '') : '—');
    u('cx-m-mcap', ok(st.dog) ? money(st.dog * SUPPLY, 'USD') : '—');
    var m2 = $('cx-m-mcap2');
    if (m2) {
      var c2 = m2.getAttribute('data-u');
      var q = perDog(c2);
      u('cx-m-mcap2', ok(q) ? money(q * SUPPLY, c2) : '—');
    }
    u('cx-m-btc', money(st.btc, 'USD'));
    u('cx-m-upd', st.ts ? new Date(st.ts).toLocaleTimeString(LOC) : '—');
  }

  function paintTable() {
    rows.forEach(function (r) {
      txt(r.v1, money(per('DOG', r.c), r.c, true));
      txt(r.vb, money(per('BTC', r.c), r.c));
      var p = per(st.asset, r.c);
      txt(r.va, ok(p) ? money(p * st.amount, r.c) : '—');
      r.tr.classList.toggle('cx-sel', r.c === st.cur);
    });
  }

  function paintFaq() {
    faqLive.forEach(function (s) {
      var c = s.getAttribute('data-cur'), kind = s.getAttribute('data-live');
      var p = per(kind === 'btc' ? 'BTC' : 'DOG', c);
      if (!ok(p)) { txt(s, ''); return; }
      txt(s, kind === 'mil'
        ? body.getAttribute('data-mil') + ' ' + money(p * 1e6, c) + '.'
        : body.getAttribute('data-now') + (kind === 'btc' ? ' 1 BTC = ' + money(p, c) : ' 1 DOG = ' + money(p, c, true)) + '.');
    });
  }

  function paint() {
    queued = false;
    lastPaint = Date.now();
    if (ok(st.dog) && ok(prevDog) && st.dog !== prevDog) {
      flash(el.p0, st.dog - prevDog);
      flash($('cx-m-last'), st.dog - prevDog);
    }
    if (ok(st.dog)) prevDog = st.dog;
    paintStatus();
    paintHero();
    paintConverter();
    paintMarket();
    paintTable();
    paintFaq();
  }

  /* ---------- shareable state (?amount=&c=), written only after the visitor acts ---------- */
  var urlTimer = null;
  function shareUrl() {
    var a = Math.round(st.amount * 1e8) / 1e8;
    return location.origin + location.pathname + '?amount=' + encodeURIComponent(String(a)) + '&c=' + encodeURIComponent(st.cur) +
      (st.asset !== 'DOG' ? '&from=' + st.asset : '');
  }
  function syncUrl() {
    if (!st.touched || !history.replaceState) return;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(function () {
      try { history.replaceState(null, '', shareUrl().slice(location.origin.length)); } catch (e) {}
      /* the other-language links carry the same amount and currency */
      Array.prototype.forEach.call(document.querySelectorAll('a[hreflang]'), function (a) {
        a.href = a.href.split('?')[0] + location.search;
      });
    }, 500);
  }
  function validCur(c) {
    return /^[A-Z]{3,4}$/.test(c || '') && !!el.cur.querySelector('option[value="' + c + '"]');
  }
  (function readUrl() {
    try {
      var q = new URLSearchParams(location.search);
      var f = String(q.get('from') || '').toUpperCase();
      if (ASSETS[f]) { st.asset = f; st.amount = ASSETS[f]; }
      var a = parse(q.get('amount'));
      if (ok(a) && a > 0 && a < 1e15) st.amount = a;
      var c = String(q.get('c') || q.get('cur') || '').toUpperCase();
      if (validCur(c)) st.cur = c;
    } catch (e) {}
  })();

  /* ---------- controls ---------- */
  function setCur(c) {
    if (!validCur(c)) return;
    st.cur = c;
    st.edited = 'dog';
    el.cur.value = c;
    st.touched = true;
    syncUrl();
    paint();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  el.dog.addEventListener('input', function () {
    var v = parse(el.dog.value);
    if (v == null) return;
    st.amount = v; st.edited = 'dog'; st.touched = true;
    syncUrl(); paint();
  });
  el.dog.addEventListener('blur', function () { el.dog.value = field(st.amount, st.asset); });
  el.val.addEventListener('input', function () {
    var v = parse(el.val.value);
    if (v == null) return;
    st.typed = v; st.edited = 'val'; st.touched = true;
    syncUrl(); paint();
  });
  el.val.addEventListener('blur', function () {
    var p = perDog(st.cur);
    if (ok(p)) el.val.value = field(st.amount * p, st.cur);
    st.edited = 'dog';
  });
  el.cur.addEventListener('change', function () { setCur(el.cur.value); });
  function setAsset(a) {
    if (!ASSETS[a] || a === st.asset) return;
    st.asset = a;
    st.amount = ASSETS[a];
    st.edited = 'dog'; st.touched = true;
    el.asset.value = a;
    el.dog.value = field(st.amount, a);
    if (st.cur === a) { st.cur = a === 'DOG' || a === 'SATS' ? (body.getAttribute('data-cur') || 'USD') : 'SATS'; el.cur.value = st.cur; }
    syncUrl(); paint();
  }
  el.asset.addEventListener('change', function () { setAsset(el.asset.value); });
  form.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.cx-chip') : null;
    if (!b) return;
    if (b.hasAttribute('data-cur')) { setCur(b.getAttribute('data-cur')); return; }
    st.amount = Number(b.getAttribute('data-amount'));
    st.edited = 'dog'; st.touched = true;
    el.dog.value = field(st.amount, st.asset);
    syncUrl(); paint();
  });

  if (el.share) {
    el.share.addEventListener('click', function () {
      var url = shareUrl();
      var done = function () {
        txt(el.share, S.copied);
        setTimeout(function () { txt(el.share, shareLabel); }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { fallbackCopy(url); done(); });
      } else { fallbackCopy(url); done(); }
    });
  }
  function fallbackCopy(t) {
    var ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* table: pick a row, search, show all */
  var tableBox = el.table ? el.table.parentNode : null;
  if (el.table) {
    el.table.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.cx-pick') : null;
      if (!b) return;
      setCur(b.getAttribute('data-c'));
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  if (el.search) {
    el.search.addEventListener('input', function () {
      var q = el.search.value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
      var shown = 0;
      tableBox.classList.toggle('cx-searching', !!q);
      rows.forEach(function (r) {
        var hit = !q || r.key.indexOf(q) >= 0;
        r.tr.classList.toggle('cx-hide', !hit);
        if (hit) shown++;
      });
      if (el.none) el.none.hidden = shown > 0;
    });
  }
  if (el.toggle) {
    el.toggle.addEventListener('click', function () {
      var open = !tableBox.classList.contains('cx-open');
      tableBox.classList.toggle('cx-open', open);
      txt(el.toggle, el.toggle.getAttribute(open ? 'data-less' : 'data-more'));
      el.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    el.toggle.setAttribute('aria-expanded', 'false');
  }

  /* ---------- data: FX (daily), Kraken REST (first paint + fallback), Kraken WebSocket (live) ---------- */
  function loadFx() {
    fetch(FX_URL, { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('fx'); return r.json(); })
      .then(function (j) {
        if (!j || !j.rates) throw new Error('fx');
        st.rates = j.rates;
        st.rates.USD = 1;
        st.fx = 'ok';
        schedule();
      })
      .catch(function () {
        st.fx = 'down';
        schedule();
        setTimeout(loadFx, 60000);
      });
  }

  function rest() {
    return fetch(REST_URL, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('rest'); return r.json(); })
      .then(function (j) {
        var res = j && j.result;
        if (!res) throw new Error('rest');
        var d = res.DOGUSD, b = res.XXBTZUSD || res.XBTUSD;
        if (d) {
          st.dog = +d.c[0]; st.bid = +d.b[0]; st.ask = +d.a[0];
          st.high = +d.h[1]; st.low = +d.l[1]; st.vol = +d.v[1]; st.vwap = +d.p[1];
        }
        if (b) st.btc = +b.c[0];
        st.ts = Date.now();
        if (st.mode === 'retry') st.mode = 'poll';
        schedule();
      })
      .catch(function () {
        if (st.mode !== 'live') { st.mode = 'retry'; schedule(); }
      });
  }

  var pollTimer = null;
  function startPoll() {
    if (pollTimer) return;
    if (st.mode !== 'live') st.mode = 'poll';
    rest();
    pollTimer = setInterval(rest, POLL_MS);
    schedule();
  }
  function stopPoll() { clearInterval(pollTimer); pollTimer = null; }

  var ws = null, fails = 0, lastMsg = 0, retryTimer = null;
  function connect() {
    if (ws || !('WebSocket' in window)) { if (!ws) startPoll(); return; }
    clearTimeout(retryTimer);
    try { ws = new WebSocket(WS_URL); } catch (e) { ws = null; drop(); return; }
    lastMsg = Date.now();
    ws.onopen = function () {
      ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: ['DOG/USD'], event_trigger: 'bbo' } }));
      ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: ['BTC/USD'] } }));
    };
    ws.onmessage = function (e) {
      lastMsg = Date.now();
      var m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || m.channel !== 'ticker' || !m.data) return;
      m.data.forEach(function (t) {
        if (t.symbol === 'DOG/USD') {
          if (ok(t.last)) st.dog = t.last;
          if (ok(t.bid)) st.bid = t.bid;
          if (ok(t.ask)) st.ask = t.ask;
          if (ok(t.high)) st.high = t.high;
          if (ok(t.low)) st.low = t.low;
          if (ok(t.volume)) st.vol = t.volume;
          if (ok(t.vwap)) st.vwap = t.vwap;
          if (ok(t.change_pct)) st.chg = t.change_pct;
        } else if (t.symbol === 'BTC/USD') {
          if (ok(t.last)) st.btc = t.last;
          if (ok(t.change_pct)) st.btcChg = t.change_pct;
        }
      });
      st.ts = Date.now();
      if (st.mode !== 'live') { st.mode = 'live'; fails = 0; stopPoll(); }
      schedule();
    };
    ws.onclose = ws.onerror = function () { drop(); };
  }
  function drop() {
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try { ws.close(); } catch (e) {}
      ws = null;
    }
    fails++;
    if (st.mode === 'live') st.mode = 'connecting';
    if (fails >= 2) startPoll();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () { if (!document.hidden) connect(); }, Math.min(30000, 1000 * Math.pow(2, fails)));
    schedule();
  }
  /* Kraken sends a heartbeat every second; 30 s of silence means a dead socket */
  setInterval(function () {
    if (ws && Date.now() - lastMsg > 30000) drop();
  }, 10000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !ws) connect();
  });

  el.cur.value = st.cur;
  el.asset.value = st.asset;
  el.dog.value = field(st.amount, st.asset);
  paint();
  loadFx();
  rest();
  connect();
})();
