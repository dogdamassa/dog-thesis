/* DOG ARMY. /dogcity live scoreboard.
   Reads the public DOG CITY mint counters through our own /api/cg?kind=dogcity
   (dogcity.space sends no CORS header, and the CSP keeps connect-src to 'self').
   The page ships with a dated snapshot in the HTML, so a failed read never
   blanks the board: it just stays on the snapshot. External file = CSP-safe. */
(function () {
  var TXT = {
    en: { live: "Live · read every minute", snap: "Snapshot of Dec 9, 2026",
          phase: { FOUNDER: "Founder", WHITELIST: "Whitelist", PARTNERS: "Partners", PARTNER: "Partners", PUBLIC: "Public" } },
    pt: { live: "Ao vivo · lido a cada minuto", snap: "Foto de 9 dez 2026",
          phase: { FOUNDER: "Fundador", WHITELIST: "Whitelist", PARTNERS: "Parceiros", PARTNER: "Parceiros", PUBLIC: "Pública" } },
    es: { live: "En vivo · leído cada minuto", snap: "Foto del 9 dic 2026",
          phase: { FOUNDER: "Fundador", WHITELIST: "Whitelist", PARTNERS: "Socios", PARTNER: "Socios", PUBLIC: "Pública" } }
  };
  var LOCALE = { en: "en-US", pt: "pt-BR", es: "es-ES" };
  var data = null;

  function lang() {
    var l = (document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
    return TXT[l] ? l : "en";
  }
  function fmt(n) {
    try { return Number(n).toLocaleString(LOCALE[lang()]); } catch (e) { return String(n); }
  }
  function set(id, v) {
    var el = document.getElementById(id);
    if (el && v != null) el.textContent = v;
  }

  function paint() {
    var t = TXT[lang()];
    var live = document.getElementById("cyLive");
    if (live) live.classList.toggle("is-live", !!data);
    set("cyLiveText", data ? t.live : t.snap);
    var d = data || { claimed: 954, inscribed: 944, height: 979439, phase: "PUBLIC" };
    if (typeof d.claimed === "number") set("cyClaimed", fmt(d.claimed));
    if (typeof d.inscribed === "number") set("cyInscribed", fmt(d.inscribed));
    if (typeof d.height === "number") set("cyHeight", fmt(d.height));
    if (d.phase) set("cyPhase", (t.phase[d.phase] || d.phase).toUpperCase());
  }

  function load() {
    fetch("/api/cg?kind=dogcity", { headers: { accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (j) {
        if (!j || typeof j.claimed !== "number") throw new Error("shape");
        data = j;
        paint();
      })
      .catch(function () { paint(); });
  }

  function init() {
    paint();
    load();
    setInterval(function () { if (!document.hidden) load(); }, 60000);
    document.addEventListener("dog:lang", paint);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
