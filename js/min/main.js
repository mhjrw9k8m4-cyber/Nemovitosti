(function () {
  'use strict';

  var odlozeneModuly = {};
  function dotahniModul(klic, jmenoGlobalu) {

    if (jmenoGlobalu && window[jmenoGlobalu]) return Promise.resolve();
    if (odlozeneModuly[klic]) return odlozeneModuly[klic];
    var slib = new Promise(function (hotovo, chyba) {
      var meta = document.querySelector('meta[name="pk-odlozeny"][data-klic="' + klic + '"]');
      var adresa = meta && meta.getAttribute('data-src');
      if (!adresa) { chyba(new Error('odložený skript „' + klic + '" nemá adresu')); return; }
      var sc = document.createElement('script');
      sc.src = adresa;
      sc.onload = function () { hotovo(); };
      sc.onerror = function () { odlozeneModuly[klic] = null; chyba(new Error(adresa)); };
      document.head.appendChild(sc);
    });
    odlozeneModuly[klic] = slib;
    return slib;
  }

  function jePrihlasen() {
    try { return !!(window.PKAuth && window.PKAuth.prihlasen && window.PKAuth.prihlasen()); }
    catch (e) { return false; }
  }

  function mamVUlozisti(klic) {
    try {
      var s = localStorage.getItem(klic);
      return !!s && s !== '{}' && s !== '[]' && s !== 'null';
    } catch (e) { return false; }
  }

  function pripravModulPoRuce(prvek, klic, jmenoGlobalu) {
    if (!prvek) return;
    var zkus = function () { dotahniModul(klic, jmenoGlobalu).catch(function () {}); };
    prvek.addEventListener('pointerenter', zkus, { once: true });
    prvek.addEventListener('focus', zkus, { once: true });
  }

  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}

  var pkVrstvy = [];
  function vrstvaOtevrena(jmeno, zavri) {
    pkVrstvy.push({ jmeno: jmeno, zavri: zavri, couvlo: false });
    try { history.pushState({ pkVrstva: jmeno }, '', location.href); } catch (e) {}
  }

  function vrstvaZavrena(jmeno) {
    var v = pkVrstvy[pkVrstvy.length - 1];
    if (!v || v.jmeno !== jmeno) return;
    try { history.back(); } catch (e) {}

    setTimeout(function () {
      if (v.couvlo) return;
      var i = pkVrstvy.indexOf(v);
      if (i >= 0) pkVrstvy.splice(i, 1);
      try { v.zavri(); } catch (e) {}
    }, 300);
  }

  var vrstvaPraveCouvla = false;
  window.addEventListener('popstate', function () {
    var v = pkVrstvy.pop();
    if (!v) return;
    vrstvaPraveCouvla = true;
    setTimeout(function () { vrstvaPraveCouvla = false; }, 0);
    v.couvlo = true;
    try { v.zavri(); } catch (e) {}
  });

  window.PK_VRSTVA_COUVLA = function () { return vrstvaPraveCouvla; };

  var pkVraciSeZPozemku = false;
  window.addEventListener('pageshow', function (e) {

    if (e && e.persisted) {

      var zp = null;
      try { zp = JSON.parse(sessionStorage.getItem('pk_map_return') || 'null'); } catch (x1) {}
      try { sessionStorage.removeItem('pk_map_return'); } catch (x2) {}
      if (zp && typeof zp.y === 'number' && zp.y > 0 && zp.t && Date.now() - zp.t < 30 * 60 * 1000) {
        try { window.scrollTo(0, zp.y); } catch (x3) {}

        setTimeout(function () {
          try {
            if (Math.abs((window.scrollY || 0) - zp.y) > 24) window.scrollTo(0, zp.y);
          } catch (x4) {}
        }, 160);
      }
      return;
    }

    var vraciSe = pkVraciSeZPozemku;
    try { vraciSe = vraciSe || !!sessionStorage.getItem('pk_map_return'); } catch (x) {}
    if (vraciSe) return;

    var kotva = location.hash && !(window.PKOdkaz && PKOdkaz.jeStavMapy(location.hash));
    if (!kotva && !/[?&](p|kraj|lid)=/.test(location.search)) {
      try { window.scrollTo(0, 0); } catch (e2) {}
    }
  });

  var FALLBACK_DATA = [
    { place:'Kolín',             okres:'Kolín',         type:'drazba',  parcel:'412/3', druh:'stavební',  area:1240, price:640000,  extra:'dražba za 12 dní', lat:50.0281, lng:15.2003 },
    { place:'Kutná Hora',        okres:'Kutná Hora',    type:'exekuce', parcel:'88/1',  druh:'orná půda', area:890,  price:780000,  extra:'v exekuci',        lat:49.9484, lng:15.2680 },
    { place:'Nymburk',           okres:'Nymburk',       type:'sale',    parcel:'305',   druh:'stavební',  area:2100, price:1890000, extra:'na prodej',        lat:50.1850, lng:15.0410 },
    { place:'Poděbrady',         okres:'Nymburk',       type:'obec',    parcel:'27/2',  druh:'zahrada',   area:650,  price:590000,  extra:'záměr obce',       lat:50.1425, lng:15.1190 },
    { place:'Čáslav',            okres:'Kutná Hora',    type:'drazba',  parcel:'560/4', druh:'louka',     area:3400, price:1200000, extra:'dražba za 5 dní',  lat:49.9110, lng:15.3910 },
    { place:'Kladno',            okres:'Kladno',        type:'sale',    parcel:'190',   druh:'stavební',  area:780,  price:1250000, extra:'na prodej',        lat:50.1470, lng:14.1030 },
    { place:'Mělník',            okres:'Mělník',        type:'exekuce', parcel:'44/7',  druh:'orná půda', area:1500, price:1100000, extra:'v exekuci',        lat:50.3500, lng:14.4740 },
    { place:'Brandýs nad Labem', okres:'Praha-východ',  type:'obec',    parcel:'611',   druh:'louka',     area:4200, price:2900000, extra:'záměr obce',       lat:50.1860, lng:14.6610 },
    { place:'Benešov',           okres:'Benešov',       type:'sale',    parcel:'72/3',  druh:'stavební',  area:950,  price:1490000, extra:'na prodej',        lat:49.7830, lng:14.6860 },
    { place:'Příbram',           okres:'Příbram',       type:'drazba',  parcel:'238',   druh:'zahrada',   area:1120, price:720000,  extra:'dražba za 20 dní', lat:49.6890, lng:14.0100 },
    { place:'Beroun',            okres:'Beroun',        type:'sale',    parcel:'15/1',  druh:'stavební',  area:610,  price:980000,  extra:'na prodej',        lat:49.9640, lng:14.0720 },
    { place:'Rakovník',          okres:'Rakovník',      type:'exekuce', parcel:'402',   druh:'orná půda', area:2750, price:1650000, extra:'v exekuci',        lat:50.1040, lng:13.7330 },
    { place:'Mladá Boleslav',    okres:'Mladá Boleslav',type:'obec',    parcel:'318/2', druh:'stavební',  area:1800, price:2400000, extra:'záměr obce',       lat:50.4110, lng:14.9040 },
    { place:'Slaný',             okres:'Kladno',        type:'sale',    parcel:'96',    druh:'zahrada',   area:1340, price:1340000, extra:'na prodej',        lat:50.2300, lng:14.0860 }
  ];

  var TYPE = (window.PKKarta && window.PKKarta.TYPY) || {};

  var KRAJE = {
    'Praha':            { c: [50.075, 14.44] },
    'Středočeský':      { c: [49.88, 14.90] },
    'Jihočeský':        { c: [49.05, 14.47] },
    'Plzeňský':         { c: [49.63, 13.30] },
    'Karlovarský':      { c: [50.15, 12.80] },
    'Ústecký':          { c: [50.55, 13.82] },
    'Liberecký':        { c: [50.70, 15.02] },
    'Královéhradecký':  { c: [50.35, 15.90] },
    'Pardubický':       { c: [49.92, 16.22] },
    'Vysočina':         { c: [49.42, 15.60] },
    'Jihomoravský':     { c: [48.98, 16.70] },
    'Olomoucký':        { c: [49.78, 17.25] },
    'Zlínský':          { c: [49.15, 17.75] },
    'Moravskoslezský':  { c: [49.82, 18.05] }
  };
  var OKRES_KRAJ = {
    'Hlavní město Praha':'Praha','Praha':'Praha',
    'Benešov':'Středočeský','Beroun':'Středočeský','Kladno':'Středočeský','Kolín':'Středočeský','Kutná Hora':'Středočeský','Mělník':'Středočeský','Mladá Boleslav':'Středočeský','Nymburk':'Středočeský','Praha-východ':'Středočeský','Praha-západ':'Středočeský','Příbram':'Středočeský','Rakovník':'Středočeský',
    'České Budějovice':'Jihočeský','Český Krumlov':'Jihočeský','Jindřichův Hradec':'Jihočeský','Písek':'Jihočeský','Prachatice':'Jihočeský','Strakonice':'Jihočeský','Tábor':'Jihočeský',
    'Domažlice':'Plzeňský','Klatovy':'Plzeňský','Plzeň-město':'Plzeňský','Plzeň-jih':'Plzeňský','Plzeň-sever':'Plzeňský','Rokycany':'Plzeňský','Tachov':'Plzeňský',
    'Cheb':'Karlovarský','Karlovy Vary':'Karlovarský','Sokolov':'Karlovarský',
    'Děčín':'Ústecký','Chomutov':'Ústecký','Litoměřice':'Ústecký','Louny':'Ústecký','Most':'Ústecký','Teplice':'Ústecký','Ústí nad Labem':'Ústecký',
    'Česká Lípa':'Liberecký','Jablonec nad Nisou':'Liberecký','Liberec':'Liberecký','Semily':'Liberecký',
    'Hradec Králové':'Královéhradecký','Jičín':'Královéhradecký','Náchod':'Královéhradecký','Rychnov nad Kněžnou':'Královéhradecký','Trutnov':'Královéhradecký',
    'Chrudim':'Pardubický','Pardubice':'Pardubický','Svitavy':'Pardubický','Ústí nad Orlicí':'Pardubický',
    'Havlíčkův Brod':'Vysočina','Jihlava':'Vysočina','Pelhřimov':'Vysočina','Třebíč':'Vysočina','Žďár nad Sázavou':'Vysočina',
    'Blansko':'Jihomoravský','Brno-město':'Jihomoravský','Brno-venkov':'Jihomoravský','Břeclav':'Jihomoravský','Hodonín':'Jihomoravský','Vyškov':'Jihomoravský','Znojmo':'Jihomoravský',
    'Jeseník':'Olomoucký','Olomouc':'Olomoucký','Prostějov':'Olomoucký','Přerov':'Olomoucký','Šumperk':'Olomoucký',
    'Kroměříž':'Zlínský','Uherské Hradiště':'Zlínský','Vsetín':'Zlínský','Zlín':'Zlínský',
    'Bruntál':'Moravskoslezský','Frýdek-Místek':'Moravskoslezský','Karviná':'Moravskoslezský','Nový Jičín':'Moravskoslezský','Opava':'Moravskoslezský','Ostrava-město':'Moravskoslezský'
  };
  function krajOf(d){ return OKRES_KRAJ[(d.okres || '').trim()] || null; }

  var BM_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zalozka"/></svg>';

  var RV_FAJFKA = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-hotovo"/></svg>';

  var IKONY_NASTROJU = {

    rychly: '#i-karty',

    vyvoz: '#i-stahnout',

    prosle: '#i-hodiny',

    podobne: '#i-lupa-plus',

    odkryt: '#i-oko',

    zakryt: '#i-oko-skrt'
  };

  function ikonaNastroje(jmeno) {
    var ik = IKONY_NASTROJU[jmeno];
    if (!ik) return '';
    return '<span class="mcn-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' +
      '<use href="' + ik + '"/></svg></span>';
  }

  var pkey = window.PKKlic.pkey;
  var pkeyLegacy = window.PKKlic.pkeyLegacy;
  var PKKlic = window.PKKlic;

  function fmt(n){ return (n == null ? '' : n.toString()).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }

  var T = window.PK_TERMINY;
  function daysUntil(extra){ return T.daysUntil(extra); }

  function jeProsle(d){ var n = daysUntil(d.extra); return n != null && n < 0; }
  function countdownText(days){ return T.countdownText(days); }
  function countdownClass(days){ return T.countdownClass(days); }

  var NAROK = [
    [/class="[^"]*\bopp-overit\b/, 4],
    [/class="opp-cd[^"]*\burg\b/, 3],
    [/class="[^"]*\bopp-(?:deal|zlevneno)\b/, 2],

    [/class="opp-cd[^"]*\bsoon\b/, 1]
  ];
  function jednaBarva(chips) {
    var vitez = -1, nej = 0;
    for (var i = 0; i < chips.length; i++) {
      for (var j = 0; j < NAROK.length; j++) {
        if (NAROK[j][0].test(chips[i])) {
          if (NAROK[j][1] > nej) { nej = NAROK[j][1]; vitez = i; }
          break;
        }
      }
    }
    return chips.map(function (h, i) {
      if (i === vitez || /class="[^"]*\bopp-feat\b/.test(h)) return h;
      return h.replace('class="', 'class="opp-tich ');
    });
  }

  function auctionYMD(extra){ return T.auctionYMD(extra); }

  function zdrojText(extra){ return T.zdrojText(extra); }

  function hasArea(d){ return typeof d.area === 'number' && d.area > 0; }
  function areaTxt(d){ return hasArea(d) ? fmt(d.area) + '\u00a0m²' : 'neuvedena'; }

  function hasParcel(d){ return d.parcel && d.parcel !== '—' && d.parcel !== ''; }

  function druhGroup(s) {
    return (window.PK_CENY && window.PK_CENY.druhGroup) ? window.PK_CENY.druhGroup(s) : 'Jiný pozemek';
  }

  var KAT = window.PKKategorie || null;
  function katNadpis(d) { return KAT ? KAT.nadpisKategorie(d) : null; }
  function katVymera(d) { return KAT ? KAT.popisVymery(d) : ''; }

  var NADRAZENE = { 'Zemědělská půda': ['Orná půda', 'Louka / travní porost'] };
  function druhSedi(druhPozemku, vybrano) {
    if (!vybrano || vybrano === 'all') return true;
    var g = druhGroup(druhPozemku);
    if (g === vybrano) return true;
    var pod = NADRAZENE[vybrano];
    return !!pod && pod.indexOf(g) >= 0;
  }

  var SB_URL = (typeof window !== 'undefined' && window.PK_SUPABASE_URL) || '';
  var SB_KEY = (typeof window !== 'undefined' && window.PK_SUPABASE_KEY) || '';
  var SB_READY = !!(SB_URL && SB_KEY);

  function sbRpc(fn, args) {
    if (!SB_READY) return Promise.resolve(null);
    return fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        'apikey': SB_KEY,
        'Authorization': 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args || {})
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function favKeys() { try { return JSON.parse(localStorage.getItem('pk_fav_v1')) || []; } catch (e) { return []; } }
  function favCount() { return favKeys().length; }

  var toastEl = document.getElementById('toast');
  var toastT = null;

  function showToast(msg, akce) {
    if (!toastEl) return;
    toastEl.textContent = '';
    toastEl.classList.toggle('s-akci', !!akce);
    toastEl.removeAttribute('hidden');
    requestAnimationFrame(function () {
      toastEl.textContent = msg;
      if (akce) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'toast-akce';
        b.textContent = akce.text;
        b.addEventListener('click', function () {
          clearTimeout(toastT);
          toastEl.classList.remove('show');
          setTimeout(function () { toastEl.setAttribute('hidden', ''); }, 300);
          akce.fn();
        });
        toastEl.appendChild(b);
      }
      toastEl.classList.add('show');
    });
    clearTimeout(toastT);
    toastT = setTimeout(function () {
      toastEl.classList.remove('show');
      setTimeout(function () { toastEl.setAttribute('hidden', ''); }, 300);
    }, akce ? 6000 : 2600);
  }

  var INFO = {
    soukromi: {
      t: 'Zásady soukromí',
      h: '<p>Parcelka je ve veřejné bétě. Upřímně, jak zacházíme s daty:</p>' +
        '<ul>' +
        '<li><b>E-mail:</b> použijeme jen pro upozornění nebo poptávku, o kterou si sami řeknete. Neprodáváme ho a neposíláme spam — kdykoli se odhlásíte.</li>' +

        '<li><b>Bez přihlášení:</b> uložené i skryté pozemky, vaše místo a okruh, nastavení filtrů a vrstev zůstávají jen ve vašem prohlížeči (localStorage). Na server nejdou.</li>' +

        '<li><b>S účtem:</b> e-mail, hlídaná vyhledávání, uložené pozemky a poznámky k nim, vaše inzeráty a zprávy ukládáme na server (Supabase) — aby je člověk našel i na druhém zařízení. Ke svým údajům se dostanete jen vy — hlídá to databáze, ne jen kód stránky.</li>' +
        '<li><b>Data o pozemcích:</b> pocházejí z veřejných zdrojů (dražby, SPÚ, inzeráty, katastr). Nezveřejňujeme osobní údaje vlastníků.</li>' +

        '<li><b>Provoz:</b> web běží na GitHub Pages. Žádná reklama a žádné profilování návštěvníků. Nepoužíváme cookies třetích stran.</li>' +
        '<li><b>Vaše práva (GDPR):</b> e-mail zpracováváme jen na základě vašeho souhlasu (upozornění nebo poptávka). Máte právo na přístup k údajům, jejich opravu i výmaz — napište nám a údaje bez zbytečného odkladu smažeme.</li>' +
        '</ul><p>Dotaz? Napište nám přes <a href="#realitky" data-close>kontaktní formulář</a>.</p>'
    },
    podminky: {
      t: 'Podmínky použití',
      h: '<p>Parcelka je bezplatný nástroj ve veřejné bétě. Sbírá a zobrazuje příležitosti u pozemků z veřejných zdrojů.</p>' +
        '<ul>' +
        '<li>Data mají <b>informativní charakter</b>. Vždy si je ověřte v oficiálním katastru a u zdroje (dražba, úřad, prodejce). Parcelka neručí za jejich úplnost ani aktuálnost.</li>' +
        '<li>Parcelka <b>není účastníkem</b> dražeb ani prodejů a neposkytuje právní ani investiční poradenství.</li>' +
        '<li><b>Inzeráty od uživatelů</b> se řídí <a href="pravidla-inzerce.html">Pravidly inzerce</a>. Za obsah inzerátu odpovídá ten, kdo ho vložil; závadný inzerát na nahlášení odstraníme.</li>' +
        '<li>Během bety se funkce mohou měnit. Prohlížení mapy zůstane zdarma.</li>' +
        '</ul><p>Otázky? Napište nám přes <a href="#realitky" data-close>kontaktní formulář</a>.</p>'
    }
  };

  function zamkniTab(ov) {
    ov.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = ov.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
      var viditelne = [];
      for (var i = 0; i < f.length; i++) {
        if (f[i].disabled) continue;
        if (f[i].offsetParent !== null || f[i] === document.activeElement) viditelne.push(f[i]);
      }
      if (!viditelne.length) return;
      var prvni = viditelne[0], posledni = viditelne[viditelne.length - 1];
      if (e.shiftKey && document.activeElement === prvni) { e.preventDefault(); posledni.focus(); }
      else if (!e.shiftKey && document.activeElement === posledni) { e.preventDefault(); prvni.focus(); }
    });
  }

  function otviracZapamatuj() {
    var a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement) return null;
    return { prvek: a, id: a.id || '' };
  }
  function otviracZamer(o) {
    if (!o) return;
    var el = (o.id && document.getElementById(o.id))
      || (o.prvek && o.prvek.isConnected ? o.prvek : null);
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }

  var iModal = document.getElementById('info-modal');

  var iOtvirac = null;
  if (iModal) zamkniTab(iModal);
  function openInfo(key) {
    var d = INFO[key]; if (!iModal || !d) return;

    iOtvirac = otviracZapamatuj();
    document.getElementById('info-title').textContent = d.t;
    document.getElementById('info-body').innerHTML = d.h;
    iModal.removeAttribute('hidden');
    requestAnimationFrame(function () {
      iModal.classList.add('open');

      var z = iModal.querySelector('.modal-close-bar') || iModal.querySelector('button');
      if (z) { try { z.focus(); } catch (e) {} }
    });
    document.body.style.overflow = 'hidden';
    vrstvaOtevrena('zdroje', function () { closeInfo(true); });
  }
  function closeInfo(zHistorie) {
    if (!iModal || iModal.hasAttribute('hidden')) return;
    if (!zHistorie) { vrstvaZavrena('zdroje'); return; }
    iModal.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(function () { iModal.setAttribute('hidden', ''); }, 250);

    otviracZamer(iOtvirac);
    iOtvirac = null;
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-info]');
    if (t) { e.preventDefault(); openInfo(t.getAttribute('data-info')); }

    if (e.target.closest('[data-close]')) closeInfo();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeInfo(); });

  (function () {
    var m = /^#(soukromi|podminky)$/.exec(location.hash || '');
    if (m) setTimeout(function () { openInfo(m[1]); }, 300);
  })();

  (function () {
    function rozbalKotvu() {
      var h = (location.hash || '').slice(1);
      if (!h) return;
      var cil = null;
      try { cil = document.getElementById(decodeURIComponent(h)); } catch (e) { cil = null; }
      if (!cil) return;
      var uzel = cil;
      while (uzel && uzel !== document.body) {
        if (uzel.tagName === 'DETAILS' && !uzel.open) uzel.open = true;
        uzel = uzel.parentNode;
      }

      try { cil.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (e) {}
    }
    rozbalKotvu();
    window.addEventListener('hashchange', rozbalKotvu);
  })();

  var header = document.getElementById('header');
  window.addEventListener('scroll', function () {
    if (header) header.classList.toggle('shrink', window.pageYOffset > 20);
  }, { passive: true });

  (function hledaniVListe() {
    var btn = document.getElementById('hdr-hledat');
    var text = document.getElementById('hdr-hledat-t');
    var pole = document.getElementById('map-search');
    var pas = document.querySelector('.mcp-hledani');
    if (!btn || !text || !pole || !pas) return;

    var MEZ = 20;
    function zrcadli() {
      var q = (pole.value || '').trim();
      var kratce = q ? (q.length > MEZ ? q.slice(0, MEZ - 1) + '…' : q) : 'Hledat';
      text.textContent = kratce;
      btn.setAttribute('aria-label', q ? 'Hledat: ' + q : 'Hledat');
    }

    pole.addEventListener('input', zrcadli);
    zrcadli();

    btn.addEventListener('click', function () {
      try { pas.scrollIntoView({ block: 'center' }); } catch (e) { pas.scrollIntoView(); }

      setTimeout(function () {
        try { pole.focus({ preventScroll: true }); } catch (e) { pole.focus(); }
        if (pole.value) { try { pole.select(); } catch (e) {} }
      }, 320);
    });

    if ('IntersectionObserver' in window) {
      var hio = new IntersectionObserver(function (zapisy) {
        zapisy.forEach(function (z) { btn.hidden = z.isIntersecting; });
      }, { threshold: 0 });
      hio.observe(pas);
    }
  }());

  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });

    if ('MutationObserver' in window) {
      var mo = new MutationObserver(function (zmeny) {
        for (var zi = 0; zi < zmeny.length; zi++) {
          var pridane = zmeny[zi].addedNodes;
          for (var pi = 0; pi < pridane.length; pi++) {
            var uzel = pridane[pi];
            if (!uzel || uzel.nodeType !== 1) continue;
            if (uzel.classList && uzel.classList.contains('reveal') &&
                !uzel.classList.contains('in')) io.observe(uzel);
            if (uzel.querySelectorAll) {
              var vnitrni = uzel.querySelectorAll('.reveal:not(.in)');
              for (var vi = 0; vi < vnitrni.length; vi++) io.observe(vnitrni[vi]);
            }
          }
        }
      });
      try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    }
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  function animateCount(el) {
    var target = parseInt(el.getAttribute('data-count'), 10) || 0;
    var suffix = el.getAttribute('data-suffix') || '';
    var start = null, dur = 1200;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var val = Math.floor(p * target * (2 - p));
      el.textContent = val + suffix;
      if (p < 1) requestAnimationFrame(step); else el.textContent = target + suffix;
    }
    requestAnimationFrame(step);
  }
  var counters = document.querySelectorAll('[data-count]');
  if ('IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { animateCount(en.target); cio.unobserve(en.target); }
      });
    }, { threshold: 0.5 });
    counters.forEach(function (el) { cio.observe(el); });
  } else {
    counters.forEach(function (el) { el.textContent = el.getAttribute('data-count') + (el.getAttribute('data-suffix') || ''); });
  }

  document.querySelectorAll('.copy-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.getElementById(btn.getAttribute('data-copy-target'));
      if (!target) return;
      var text = target.innerText;
      function done() {
        var orig = btn.textContent;
        btn.textContent = 'Zkopírováno ✓'; btn.classList.add('copied');
        setTimeout(function () { btn.textContent = orig; btn.classList.remove('copied'); }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else { fallback(); }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
  });

  var navLinks = Array.prototype.slice.call(document.querySelectorAll('#nav a:not(.btn-primary)'));
  var spyTargets = navLinks.map(function (a) {
    var id = a.getAttribute('href');
    return (id && id.charAt(0) === '#' && id.length > 1) ? document.getElementById(id.slice(1)) : null;
  });
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var idx = spyTargets.indexOf(en.target);
        if (idx === -1) return;
        navLinks.forEach(function (a) { a.classList.remove('active'); });
        navLinks[idx].classList.add('active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    spyTargets.forEach(function (t) { if (t) spy.observe(t); });
  }

  function dechni() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  async function boot(DATA, KRAJE_GEOM, updated, updatedAt, zdrojeStav, PRESNOST) {

  var mapEl = document.getElementById('leaflet-map');
  var map = null;
  var mapaFronta = [];
  var mapaVzdana = false;
  var mapaSeTaha = false;
  var bootDobehl = false;

  (function odstranDuplicity() {
    var ven = window.PKHlidani.bezDuplicit(DATA);
    if (ven.length !== DATA.length) DATA = ven;
  })();

  (function () {
    var okr = {};
    DATA.forEach(function (d) { if (d.okres) okr[d.okres] = 1; });
    var okresN = Object.keys(okr).length;

    var sc = document.getElementById('stat-count'); if (sc) sc.textContent = fmt(DATA.length);
    var so = document.getElementById('stat-okres'); if (so) so.textContent = String(okresN);

    var hc = document.getElementById('hero-n-count'); if (hc) hc.textContent = fmt(DATA.length);

  })();

  (function () {
    var el = document.getElementById('data-updated');
    if (!el || !updated) return;
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(updated);
    if (!m) { el.textContent = ''; return; }

    var dnesStr = new Date().toISOString().slice(0, 10);
    var cas = '';
    if (typeof updatedAt === 'string' && updatedAt) {
      var t = new Date(updatedAt);
      if (!isNaN(t)) cas = ' v ' + t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0');
    }
    el.textContent = (m[0] === dnesStr ? 'Zdroje zkontrolovány dnes' + cas
      : 'Zdroje zkontrolovány ' + (+m[3]) + '.\u00a0' + (+m[2]) + '.\u00a0' + m[1] + cas);
    var upd = new Date(+m[1], +m[2] - 1, +m[3]);
    var days = Math.floor((Date.now() - upd.getTime()) / 86400000);
    if (isFinite(days) && days >= 4) {
      el.textContent += ' · možná zastaralá (' + days + ' dní)';
      el.classList.add('is-stale');
    } else {
      el.classList.remove('is-stale');
    }

    if (!Array.isArray(zdrojeStav) || !zdrojeStav.length) return;
    var pasy = document.querySelectorAll('.source-chip');
    if (!pasy.length) return;

    var podleJmena = {};
    zdrojeStav.forEach(function (z) { if (z && z.nazev) podleJmena[z.nazev] = z; });
    pasy.forEach(function (chip) {
      var nalez = podleJmena[chip.getAttribute('data-zdroj') || ''];
      if (!nalez) return;
      var znacka = document.createElement('span');

      var stav = nalez.stav || 'ok';
      var pocet = nalez.pocet || 0;
      var oslabeny = stav === 'pokles' || stav === 'propad' || stav === 'zahazuje'
        || stav === 'neuplne' || (stav !== 'ok' && pocet > 0);
      var text, popis, trida;
      if (stav === 'vypnuto') {
        text = 'nezapojený'; trida = ' src-zle';
        popis = 'Zdroj zatím není zapojený' + (nalez.chyba ? ' (' + nalez.chyba + ')' : '');
      } else if (!pocet) {
        var odpovedel = stav === 'ok' || stav === 'prazdno';
        text = odpovedel ? 'bez záznamů' : 'nedostupný'; trida = ' src-zle';
        popis = odpovedel
          ? 'Zdroj odpověděl, ale nepřinesl ani jeden záznam'
          : 'Zdroj při poslední kontrole neodpověděl' + (nalez.chyba ? ': ' + nalez.chyba : '');
      } else if (oslabeny) {
        text = pocet + '× ↓'; trida = ' src-slabe';

        popis = stav === 'jineCeny'
          ? 'Zdroj odpověděl (' + pocet + ' záznamů), ale ceny má jinde, než je u něj'
            + ' dlouhodobě zvykem — dnešní nabídky z něj proto web nebere a drží ty'
            + ' z minulého běhu'
          : stav === 'jinaIdentita'
            ? 'Zdroj odpověděl (' + pocet + ' záznamů), ale skoro žádná z nich se'
              + ' neshoduje s včerejškem — vypadá to, že změnil tvar dat. Nabídky se'
              + ' berou dál, jen se u nich neví, jak dlouho na trhu jsou, takže'
              + ' nejdou mezi novinky'
          : stav === 'zahazuje'
          ? 'Zdroj odpověděl (' + pocet + ' záznamů), ale víc nabídek zahodil než přijal'
            + ' — možná se mu změnil tvar stránky'
          : stav === 'neuplne'
            ? 'Část dotazů na tenhle zdroj se nedoručila, takže ' + pocet
              + ' záznamů nemusí být všechno — do dlouhodobého srovnání se'
              + ' takový běh nepočítá'
            : 'Zdroj odpověděl, ale přinesl výrazně méně než jinak (' + pocet
              + ' záznamů) — možná přestal číst část stránky';
      } else {
        text = pocet + '×'; trida = '';
        popis = 'Při poslední kontrole vrátil ' + pocet + ' záznamů';

        if (chip.querySelector('.zdr-n')) return;
      }
      znacka.className = 'src-stav' + trida;
      znacka.textContent = text;
      znacka.title = popis;

      chip.appendChild(document.createTextNode(' '));
      chip.appendChild(znacka);
    });
  })();

  (function () {
    var byType = {};
    DATA.forEach(function (d) { byType[d.type] = (byType[d.type] || 0) + 1; });
    document.querySelectorAll('.status-n').forEach(function (el) {
      var n = byType[el.getAttribute('data-type')] || 0;

      var bezZdroje = el.closest && el.closest('[data-bez-zdroje]');
      el.textContent = n ? (fmt(n) + ' teď na mapě') : (bezZdroje ? 'zatím nesbíráme' : 'zatím žádné');
      if (!n) el.classList.add('is-zero');
    });
  })();

  (function () {
    var bunky = document.querySelectorAll('.kj-c[data-kraj]');
    if (!bunky.length) return;
    var poc = {};
    DATA.forEach(function (d) { var k = krajOf(d); if (k) poc[k] = (poc[k] || 0) + 1; });
    bunky.forEach(function (el) {
      var n = poc[el.getAttribute('data-kraj')] || 0;
      el.textContent = n ? (n + ' ' + plPozemek(n)) : 'zatím žádné';
      if (!n) el.classList.add('is-zero');
    });
  })();

  (function () {
    var appEl = document.querySelector('.map-app');
    var mvBtns = document.querySelectorAll('.mv-toggle .mvt-btn');
    if (!appEl || !mvBtns.length) return;
    var mapFittedVisible = false;

    function srovnejJezdce() {
      var t = document.querySelector('.mv-toggle');
      var a = t && t.querySelector('.mvt-btn.active');
      if (!t || !a) return;
      var tr = t.getBoundingClientRect(), ar = a.getBoundingClientRect();

      if (!tr.width || !ar.width) return;
      var ram = parseFloat(getComputedStyle(a).borderLeftWidth) || 0;
      t.style.setProperty('--jez-dx', (ar.left - tr.left) + 'px');
      t.style.setProperty('--jez-w', (ar.width - 2 * ram) + 'px');
    }

    function setView(mv, prvni) {
      var seznam = mv === 'seznam';
      appEl.classList.toggle('mv-seznam', seznam);
      mvBtns.forEach(function (b) {
        var on = b.getAttribute('data-mv') === mv;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });

      srovnejJezdce();
      setTimeout(srovnejJezdce, 0);
      setTimeout(srovnejJezdce, 260);

      if (!seznam) {

        azBudeMapa(function () {
          var srovnej = function () {
            map.invalidateSize();
            if (!mapFittedVisible && !selectedKraj) fitAllCZ();
          };
          setTimeout(srovnej, 70);
          setTimeout(function () { srovnej(); mapFittedVisible = true; }, 320);
        });
      }
    }

    var pohledVHistorii = false;
    function prepni(mv) {
      try { sessionStorage.setItem('pk_pohled_v1', mv); } catch (e) {}
      if (mv === 'mapa' && !pohledVHistorii) {
        pohledVHistorii = true;
        setView(mv);
        vrstvaOtevrena('pohled-mapa', function () {
          pohledVHistorii = false;
          try { sessionStorage.setItem('pk_pohled_v1', 'seznam'); } catch (e) {}
          setView('seznam');
        });
        return;
      }
      if (mv === 'seznam' && pohledVHistorii) { vrstvaZavrena('pohled-mapa'); return; }
      setView(mv);
    }
    mvBtns.forEach(function (b) {
      b.addEventListener('click', function () { prepni(b.getAttribute('data-mv')); });
    });

    var chceMapuZAdresy = function (h) { return /^#mapa$/i.test(String(h || '')); };
    var zapamatovany = null;
    try { zapamatovany = sessionStorage.getItem('pk_pohled_v1'); } catch (e) {}
    setView((chceMapuZAdresy(location.hash) || zapamatovany === 'mapa') ? 'mapa' : 'seznam', true);

    window.addEventListener('hashchange', function () {
      if (chceMapuZAdresy(location.hash)) prepni('mapa');
    });

    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(function () { srovnejJezdce(); });
      mvBtns.forEach(function (b) { ro.observe(b); });
    }
    window.addEventListener('resize', srovnejJezdce);

    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(srovnejJezdce).catch(function () {});
    }

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.opp-more') : null;
      if (t) prepni('mapa');
    });
  })();

  function azBudeMapa(f) {
    if (map) { f(); return; }
    mapaFronta.push(f);
  }
  function mapaNedojela() {
    mapaVzdana = true;
    mapaFronta.length = 0;
    if (!mapEl) return;
    mapEl.innerHTML =
      '<div class="mapa-nedojela" role="status">' +
        '<b>Mapu se nepodařilo načíst.</b>' +
        '<span>Zkuste stránku obnovit. Výpis nabídek pod mapou funguje i tak,' +
        ' a pozemky si můžete projít v přehledu podle krajů a okresů.</span>' +
        '<a class="btn-primary" href="pozemky-podle-okresu.html">Pozemky podle okresů</a>' +
      '</div>';
  }

  function postavMapu() {
    if (map || mapaVzdana || !mapEl) return;
    if (typeof L === 'undefined' || !L.map) { mapaNedojela(); return; }
    map = L.map(mapEl, { scrollWheelZoom: false, zoomControl: false, boxZoom: false,
      zoomSnap: 0.25, zoomDelta: 1 }).setView([49.82, 15.47], 7);

    try { window.PK_MAPA = map; } catch (e) {}

    while (mapaFronta.length) mapaFronta.shift()();

    if (!bootDobehl) return;

    setPan(!mapLocked);
    updateMapView();
    vykresliOkruhNaMape();
    vykresliMistoNaMape();
    try { window.PK_MAPA_HOTOVA = true; } catch (e) {}
  }

  function chciMapu() {
    if (map || mapaVzdana || mapaSeTaha) return;
    if (typeof L !== 'undefined' && L.map) { postavMapu(); return; }
    mapaSeTaha = true;
    var zn = document.querySelector('meta[name="pk-leaflet"]');
    var adresa = (zn && zn.getAttribute('data-src')) || 'vendor/leaflet/leaflet.js';

    var stylHotov = false, jsHotov = false, uzPostaveno = false;
    var zkusPostavit = function () {
      if (!stylHotov || !jsHotov || uzPostaveno) return;
      uzPostaveno = true;
      if (typeof L !== 'undefined' && L.map) postavMapu();
      else mapaNedojela();
    };
    var knihovna = function () {
      var sc = document.createElement('script');
      sc.src = adresa;
      sc.onload = function () { jsHotov = true; zkusPostavit(); };
      sc.onerror = function () { mapaNedojela(); };
      document.head.appendChild(sc);
    };
    var styl = document.querySelector('meta[name="pk-leaflet-css"]');
    var adresaStylu = styl && styl.getAttribute('data-src');
    if (!adresaStylu || document.querySelector('link[href^="vendor/leaflet/leaflet.css"]')) {
      stylHotov = true;
      knihovna();
      return;
    }
    var lk = document.createElement('link');
    lk.rel = 'stylesheet';
    lk.href = adresaStylu;
    lk.onload = function () { stylHotov = true; zkusPostavit(); };
    lk.onerror = function () { stylHotov = true; zkusPostavit(); };

    var prvniStyl = document.head.querySelector('link[rel="stylesheet"], style');
    if (prvniStyl) document.head.insertBefore(lk, prvniStyl);
    else document.head.appendChild(lk);
    knihovna();
  }
  try { window.PK_CHCI_MAPU = chciMapu; } catch (e) {}

  if (mapEl && mapEl.offsetParent !== null && mapEl.offsetHeight > 0) chciMapu();

  (function schovejPriTazeni() {
    var korenEl = document.documentElement;
    var casovac = null;
    function zpet() {
      if (casovac) { clearTimeout(casovac); casovac = null; }
      korenEl.classList.remove('mapa-tazeni');
    }
    function tahne() {
      korenEl.classList.add('mapa-tazeni');

      if (casovac) clearTimeout(casovac);
      casovac = setTimeout(zpet, 2000);
    }
    azBudeMapa(function () {
      map.on('movestart', tahne);
      map.on('zoomstart', tahne);
      map.on('moveend', zpet);
      map.on('zoomend', zpet);
    });

    document.addEventListener('focusin', zpet, true);
    document.addEventListener('pointerdown', function (e) {
      if (!mapEl.contains(e.target)) zpet();
    }, true);
  }());

  var dotsRenderer = null;
  azBudeMapa(function () {
  map.createPane('dotsPane');
  map.getPane('dotsPane').style.zIndex = 450;
  map.getPane('dotsPane').style.pointerEvents = 'none';
  dotsRenderer = L.canvas({ pane: 'dotsPane', padding: 0.5 });
  });

  var TVAR = { sale: 'kruh', drazba: 'kosoctverec', exekuce: 'trojuhelnik', obec: 'ctverec', majitel: 'kriz' };

  try { window.PK_TVARY = TVAR; } catch (e) {}

  var TVAR_MERITKO = { kruh: 1, kosoctverec: 1.24, trojuhelnik: 1.34, ctverec: 0.92, kriz: 1.18 };
  function kresliTvar(ctx, tvar, x, y, r) {
    ctx.beginPath();
    if (tvar === 'ctverec') {
      ctx.rect(x - r, y - r, r * 2, r * 2);
    } else if (tvar === 'kosoctverec') {
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
    } else if (tvar === 'trojuhelnik') {

      var o = r * 0.12;
      ctx.moveTo(x, y - r + o); ctx.lineTo(x + r * 0.92, y + r * 0.72 + o); ctx.lineTo(x - r * 0.92, y + r * 0.72 + o);
    } else if (tvar === 'kriz') {
      var t = r * 0.42;
      ctx.moveTo(x - t, y - r); ctx.lineTo(x + t, y - r); ctx.lineTo(x + t, y - t);
      ctx.lineTo(x + r, y - t); ctx.lineTo(x + r, y + t); ctx.lineTo(x + t, y + t);
      ctx.lineTo(x + t, y + r); ctx.lineTo(x - t, y + r); ctx.lineTo(x - t, y + t);
      ctx.lineTo(x - r, y + t); ctx.lineTo(x - r, y - t); ctx.lineTo(x - t, y - t);
    } else {
      ctx.arc(x, y, r, 0, Math.PI * 2, false);
    }
    ctx.closePath();
  }
  var PkTvar = null;
  azBudeMapa(function () {
  if (L.Canvas) {
    L.Canvas.include({
      _updatePkTvar: function (layer) {
        if (!this._drawing || layer._empty()) return;
        var p = layer._point, ctx = this._ctx;
        var tvar = layer.options.pkTvar || 'kruh';
        var r = Math.max(layer._radius * (TVAR_MERITKO[tvar] || 1), 1);
        kresliTvar(ctx, tvar, p.x, p.y, r);
        this._fillStroke(ctx, layer);
      }
    });
  }
  PkTvar = L.CircleMarker ? L.CircleMarker.extend({
    _updatePath: function () {

      if (this._renderer._updatePkTvar) this._renderer._updatePkTvar(this);
      else this._renderer._updateCircle(this);
    }
  }) : null;
  });

  azBudeMapa(function () {
    if (map.attributionControl) map.attributionControl.setPosition('bottomleft');
    var prst = false;
    try { prst = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    if (!prst) L.control.zoom({ position: 'bottomright', zoomInTitle: 'Přiblížit', zoomOutTitle: 'Oddálit' }).addTo(map);
  });

  var PODKLADY = (window.PK_SNIMEK && window.PK_SNIMEK.podklady) || [];
  var PODKLAD_KLIC = 'pk_podklad_v1';
  var zakladniDef = { id: 'zakladni', nazev: 'Základní',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    uvedeni: '&copy; OpenStreetMap', max: 19 };
  function podkladDef(id) {
    for (var i = 0; i < PODKLADY.length; i++) if (PODKLADY[i].id === id) return PODKLADY[i];
    return zakladniDef;
  }
  var podkladVrstva = null;
  function nastavPodklad(id, ulozit) {
    var def = podkladDef(id);

    azBudeMapa(function () {
    if (podkladVrstva) map.removeLayer(podkladVrstva);

    var ostre = def.id !== 'zakladni';
    podkladVrstva = L.tileLayer(def.url, {
      attribution: def.uvedeni, subdomains: 'abc', maxZoom: def.max || 19,
      detectRetina: ostre, maxNativeZoom: def.max || 19,
      className: def.id === 'zakladni' ? 'pk-basemap' : 'pk-basemap-foto'
    }).addTo(map);
    podkladVrstva.bringToBack();
    });
    var ovl = document.getElementById('map-podklad');
    if (ovl) {
      [].forEach.call(ovl.querySelectorAll('button'), function (b) {
        var on = b.getAttribute('data-podklad') === def.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    if (ulozit) { try { localStorage.setItem(PODKLAD_KLIC, def.id); } catch (e) {} }
  }

  var zvoleny;
  try { zvoleny = localStorage.getItem(PODKLAD_KLIC); } catch (e) { zvoleny = null; }
  if (zvoleny !== 'letecka') zvoleny = 'zakladni';
  nastavPodklad(zvoleny, false);
  var podkladOvl = document.getElementById('map-podklad');
  if (podkladOvl) {
    podkladOvl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-podklad]') : null;
      if (b) nastavPodklad(b.getAttribute('data-podklad'), true);
    });
  }

  var mapLocked = true;
  var lockBtn = document.getElementById('map-lock');

  function setPan(on) {
    mapLocked = !on;

    var fns = ['dragging', 'scrollWheelZoom', 'doubleClickZoom', 'keyboard'];

    if (map) {
      fns.forEach(function (f) { if (map[f]) map[f][on ? 'enable' : 'disable'](); });
      if (map.touchZoom) map.touchZoom.enable();
    }

    mapEl.style.touchAction = on ? 'none' : 'pan-y';
    if (lockBtn) lockBtn.hidden = !on;
    if (on) setTimeout(function () { if (map) map.invalidateSize(); }, 60);
  }
  setPan(false);

  var dotykoveOvladani = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function probudMapu() {
    if (!dotykoveOvladani || !mapLocked) return false;
    setPan(true);
    return true;
  }
  if (lockBtn) lockBtn.addEventListener('click', function () { setPan(false); });

  var resetBtn = document.getElementById('map-reset');
  if (resetBtn) resetBtn.addEventListener('click', function () { clearKraj(); });
  window.addEventListener('resize', function () { if (map) map.invalidateSize(); });

  var listEl = document.getElementById('opp-list');
  var countEl = document.getElementById('map-count');
  var searchEl = document.getElementById('map-search');
  var filtersEl = document.getElementById('map-filters');
  var druhyEl = document.getElementById('mc-druhy');
  var katEl = document.getElementById('mc-kategorie');
  var katBlokEl = document.getElementById('mc-kategorie-blok');
  var sortEl = document.getElementById('map-sort');
  var cenaEl = document.getElementById('map-cena');
  var areaEl = document.getElementById('map-area');
  var urgentEl = document.getElementById('map-urgent');
  var favEl = document.getElementById('map-fav');

  var cenaOdEl = document.getElementById('map-cena-od');
  var areaDoEl = document.getElementById('map-area-do');
  var minPrice = 0, maxArea = 0;
  var perm2El = document.getElementById('map-perm2');
  var levneEl = document.getElementById('map-levne');
  var zlevneneEl = document.getElementById('map-zlevnene');
  var maxPerM2 = 0;

  var krajFiltr = 'all';
  var levneOnly = false;

  var zlevneneOnly = false;
  function zlevnila(d) {
    var Z = window.PKZlevneni;
    var z = Z ? Z.zmena(d) : null;
    return !!(z && z.dolu && !z.podezrela);
  }
  var activeType = 'all';

  var druhVybrane = [];
  function druhVyhovuje(d) {
    if (!druhVybrane.length) return true;
    for (var i = 0; i < druhVybrane.length; i++) if (druhSedi(d.druh, druhVybrane[i])) return true;
    return false;
  }
  function druhPopis() { return druhVybrane.join(', '); }

  var katVybrane = [];
  function katKlic(d) { return KAT ? KAT.klic(d && d.kat) : 'pozemek'; }
  function katVyhovuje(d) {
    if (!katVybrane.length) return true;
    return katVybrane.indexOf(katKlic(d)) >= 0;
  }
  function katPopis() {
    if (!KAT) return katVybrane.join(', ');
    return katVybrane.map(function (k) { return KAT.mnozne(k); }).join(', ');
  }
  var sortMode = 'demand';
  var maxPrice = 0;
  var minArea = 0;
  var urgentOnly = false;
  var searchTerm = '';
  var searchToks = [];

  var mistoFiltr = null;

  var ukazPodobne = false;
  var _jmenaKlic = null, _jmena = null;
  function znamaJmena() {
    if (_jmena && _jmenaKlic === DATA.length) return _jmena;
    var m = Object.create(null);
    for (var i = 0; i < DATA.length; i++) {
      var d = DATA[i];
      if (d.place) m[HL.norm(d.place)] = true;
      if (d.okres) m[HL.norm(d.okres)] = true;
    }
    _jmena = m; _jmenaKlic = DATA.length;
    return m;
  }

  var _pnKlic = null, _pnHod = null;
  function presnyNazev() {
    var klic = searchTerm + '\u0000' + DATA.length;
    if (_pnKlic === klic) return _pnHod;
    var q = HL.norm(searchTerm);
    _pnHod = (q && znamaJmena()[q]) ? q : null;
    _pnKlic = klic;
    return _pnHod;
  }

  function schovej(d, klic, hodnota) {
    try { Object.defineProperty(d, klic, { value: hodnota, enumerable: false, configurable: true }); }
    catch (e) {}
    return hodnota;
  }
  function normObce(d) {
    return d.__nm !== undefined ? d.__nm : schovej(d, '__nm', HL.norm(d.place));
  }
  function normOkresu(d) {
    return d.__no !== undefined ? d.__no : schovej(d, '__no', HL.norm(d.okres));
  }
  function jePresna(d, q) {
    return normObce(d) === q || normOkresu(d) === q;
  }
  function sediMisto(d) {
    if (!mistoFiltr) return true;
    if (mistoFiltr.typ === 'okres') return normOkresu(d) === HL.norm(mistoFiltr.okres);
    return normObce(d) === HL.norm(mistoFiltr.place)
      && (!mistoFiltr.okres || normOkresu(d) === HL.norm(mistoFiltr.okres));
  }
  function popisMista() {
    if (!mistoFiltr) return '';
    if (mistoFiltr.typ === 'okres') return 'celý okres ' + PKCisteni.sazba(mistoFiltr.okres);
    return PKCisteni.sazba(mistoFiltr.place)
      + (mistoFiltr.okres ? ' (okr.\u00a0' + PKCisteni.sazba(mistoFiltr.okres) + ')' : '');
  }

  var dotazFiltr = { druh: null, typ: null, site: [], jenCelek: false,
    cenaOd: null, cenaDo: null, plochaOd: null, plochaDo: null, casti: [] };

  var okruhStred = null;

  var zadaneVybaveni = [];
  var jenCelek = false;

  var vybaveniEl = null;
  var VYBAVENI_PILULKY = [];

  var HL = window.PKHledani || {
    norm: function (s) { return String(s == null ? '' : s).toLowerCase().trim(); },
    tokeny: function (q) { var n = this.norm(q); return n ? [n] : []; },

    vyhovuje: function (d, t) {
      if (!t.length) return true;
      var s = ' ' + (d.place + ' ' + d.okres + ' ' + (d.parcel || '')).toLowerCase();
      return s.indexOf(' ' + t[0]) !== -1;
    },
  };

  function nastavHledani(v) {
    var syrovy = String(v == null ? '' : v).trim();
    if (window.PKDotaz) {
      var r = window.PKDotaz.rozeber(syrovy);
      dotazFiltr = r;
      searchTerm = r.text;
      okruhStred = null;
      if (r.okruh && r.okruhMisto && window.PKOkruh) {
        okruhStred = window.PKOkruh.stred(DATA, r.okruhMisto);

        for (var ci0 = 0; ci0 < (r.casti || []).length; ci0++) {
          if (r.casti[ci0].druh !== 'okruh') continue;
          if (okruhStred) r.casti[ci0].popis += ' (' + okruhStred.nazev + ')';
          break;
        }

        if (!okruhStred) searchTerm = r.okruhMisto;
      }
    } else {
      dotazFiltr = { druh: null, typ: null, kraj: null, site: [], nejakeSite: false,
        jenCelek: false, levne: false, zaMetrOd: null, zaMetrDo: null,
        cenaOd: null, cenaDo: null, plochaOd: null, plochaDo: null, casti: [] };
      searchTerm = syrovy;
    }
    searchToks = HL.tokeny(searchTerm);

    mistoFiltr = null;
    ukazPodobne = false;

    stranka = 0;

    prepniHledaniX();
  }
  var favOnly = false;
  var ukazSkryte = false;

  var ukazProsle = false;
  var vybiramMisto = false;
  var markers = [];

  function ctiUloz(klic, zaloha) {
    try { var v = localStorage.getItem(klic); return v == null ? zaloha : JSON.parse(v); }
    catch (e) { return zaloha; }
  }

  function zapisUloz(klic, hodnota) {
    try { localStorage.setItem(klic, JSON.stringify(hodnota)); return true; }
    catch (e) { return false; }
  }

  var NAVSTEVA_KLIC = 'pk_navsteva_v1';
  var minulaNavsteva = ctiUloz(NAVSTEVA_KLIC, null);

  var VIDENO_KLIC = 'pk_videno_den_v1';
  var VIDENO_STROP = 500;
  var videnoMap = {};

  var videnoVse = true;
  (function () {
    var z = ctiUloz(VIDENO_KLIC, null);
    if (!z || z.den !== minulaNavsteva) return;
    videnoVse = !!z.vse;
    (z.klice || []).forEach(function (k) { videnoMap[k] = 1; });
  }());
  function jeNovy(d) {
    if (!minulaNavsteva || !d.first_seen) return false;
    if (d.first_seen > minulaNavsteva) return true;

    return d.first_seen === minulaNavsteva && !videnoVse && !PKKlic.jeMezi(videnoMap, d);
  }
  function pocetNovych() {
    var n = 0;
    for (var i = 0; i < DATA.length; i++) if (jeNovy(DATA[i])) n++;
    return n;
  }

  var MISTO_KLIC = 'pk_misto_v1';
  var mojeMisto = ctiUloz(MISTO_KLIC, null);

  var okoliZap = false;
  function okoliAktivni() {
    return !!(okoliZap && mojeMisto && isFinite(mojeMisto.lat) && isFinite(mojeMisto.lng));
  }

  function najdiNazevMista(lat, lng) {
    var nej = null, nejKm = Infinity;
    for (var i = 0; i < DATA.length; i++) {
      var km = kmOd({ lat: lat, lng: lng }, DATA[i]);
      if (km < nejKm) { nejKm = km; nej = DATA[i]; }
    }
    return (nej && nejKm <= 25) ? nej.place : null;
  }

  function ulozMisto(m) {
    mojeMisto = m;
    if (!m) { try { localStorage.removeItem(MISTO_KLIC); } catch (e) {} return true; }
    return zapisUloz(MISTO_KLIC, m);
  }

  var mistoNeulozenoReceno = false;
  function hlasNeulozeneMisto(co) {
    if (mistoNeulozenoReceno) return;
    mistoNeulozenoReceno = true;
    showToast(co + ' se nepovedlo uložit — po zavření karty se zapomene');
  }

  function kmOd(a, d) {
    return (window.PKOkruh && window.PKOkruh.km) ? window.PKOkruh.km(a, d) : Infinity;
  }

  var SKRYTE_KLIC = 'pk_skryte_v1';

  var FILTR_KLIC = 'pk_filtr_v1';
  var skryte = ctiUloz(SKRYTE_KLIC, []) || [];

  function jeSkryty(d) { return PKKlic.jeMezi(skryte, d); }
  function prepniSkryty(d) {
    var stary = PKKlic.klicVe(skryte, d);
    if (stary !== null) skryte.splice(skryte.indexOf(stary), 1);
    else skryte.push(PKKlic.klicPozemku(d));
    if (!zapisUloz(SKRYTE_KLIC, skryte)) {

      if (stary !== null) skryte.push(stary); else skryte.pop();
      showToast('Nepovedlo se uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.', { text: 'Moje data',
        fn: function () { location.href = 'moje-data.html'; } });
      return;
    }
  }

  function odskryj(d) {
    var stary = PKKlic.klicVe(skryte, d);
    if (stary === null) return false;
    skryte.splice(skryte.indexOf(stary), 1);
    zapisUloz(SKRYTE_KLIC, skryte);
    return true;
  }

  var FAV_KEY = 'pk_fav_v1';
  var favs = (function () { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } })();
  function saveFavs(){ return zapisUloz(FAV_KEY, favs); }

  function isFav(d){ return PKKlic.jeMezi(favs, d); }
  function toggleFav(d){
    var stary = PKKlic.klicVe(favs, d);
    var klic = stary !== null ? stary : PKKlic.klicPozemku(d);
    var pridano = stary === null;
    if (stary !== null) favs.splice(favs.indexOf(stary), 1);
    else favs.push(klic);
    if (!saveFavs()) {

      if (pridano) { var i = favs.indexOf(klic); if (i >= 0) favs.splice(i, 1); }
      else { favs.push(klic); }
      refreshFavBtn();
      showToast('Nepovedlo se uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.', { text: 'Moje data',
        fn: function () { location.href = 'moje-data.html'; } });
      return;
    }
    refreshFavBtn();

    if (!jePrihlasen()) return;
    sUlozenymi(function () {
      if (window.PKUlozeneUcet) { try { window.PKUlozeneUcet.zmena(klic, pridano); } catch (e) {} }
    });
  }
  function refreshFavBtn(){
    if (!favEl) return;
    var n = favs.length;
    favEl.innerHTML = BM_SVG + '<span>Uložené' + (n ? ' (' + n + ')' : '') + '</span>';
    favEl.classList.toggle('on', favOnly);
    favEl.setAttribute('aria-pressed', String(favOnly));
    recentViditelnost();

    favEl.title = jePrihlasen()
      ? 'Uložené pozemky se ukládají k vašemu účtu — uvidíte je i na jiném zařízení.'
      : 'Uložené pozemky zůstávají v tomhle prohlížeči — na jiném zařízení je neuvidíte. Po přihlášení se přenesou na účet.';

    var por = document.getElementById('map-porovnat');
    if (!por) {
      por = document.createElement('a');
      por.id = 'map-porovnat';
      por.className = 'mc-prep msv-porovnat';
      por.href = 'porovnani.html';
      favEl.insertAdjacentElement('afterend', por);
    }
    por.textContent = 'Porovnat (' + n + ')';
    por.hidden = n < 2;

    srovnejOvladani();
  }

  var RECENT_KEY = 'pk_recent_v1';
  var _keyIdx = null;
  function keyIndex(){ if (_keyIdx) return _keyIdx; _keyIdx = {}; DATA.forEach(function (d) { _keyIdx[pkey(d)] = d; }); return _keyIdx; }
  function recentKeys(){ try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (e) { return []; } }

  function srovnejOvladani(){
    var ov = document.querySelector('.msv-ovladani');
    var ak = document.getElementById('mc-akce');
    if (!ov) return;

    var videt = [].filter.call(ov.children, function (e) { return !e.hidden; });
    if (ak) videt = videt.concat([].filter.call(ak.children, function (e) {
      return !e.hidden && e.id !== 'mc-rychly';
    }));
    var useky = [[]];
    videt.forEach(function (e) {
      if (e.id === 'mc-prosle') { e.classList.add('msv-siroky'); useky.push([]); return; }
      e.classList.remove('msv-siroky');
      useky[useky.length - 1].push(e);
    });
    useky.forEach(function (u) {
      if (u.length % 2 === 1) u[u.length - 1].classList.add('msv-siroky');
    });
  }

  var recentMaCo = false;
  function recentViditelnost(){
    var el = document.getElementById('recent-strip');
    if (!el) return;
    el.hidden = !recentMaCo || !!favOnly;
  }
  function renderRecent(){
    var el = document.getElementById('recent-strip');
    if (!el) return;
    var idx = keyIndex();
    var items = recentKeys().map(function (k) { return idx[k]; }).filter(Boolean).slice(0, 8);
    if (items.length < 2) { recentMaCo = false; el.hidden = true; el.innerHTML = ''; return; }

    var h = '<div class="rs-head">Naposledy prohlédnuté'
      + '<span class="rs-pocet">' + items.length + '</span></div><div class="rs-row">';

    var S = window.PK_SNIMEK;
    items.forEach(function (d) {
      var n = (S && S.nahled) ? S.nahled(d) : null;
      var foto = n
        ? '<span class="rs-foto">'
          + '<img src="' + esc(n.url) + '" width="256" height="256" loading="lazy" decoding="async" alt="">'
          + '<i class="rs-pin" aria-hidden="true" style="left:' + (n.ox / 256 * 100).toFixed(1)
          + '%;top:' + (n.oy / 256 * 100).toFixed(1) + '%;background:' + TYPE[d.type].color + '"></i>'
          + '</span>'
        : '<span class="rs-foto rs-foto-bez"></span>';
      h += '<button type="button" class="rs-chip" data-rkey="' + encodeURIComponent(pkey(d)) + '">' +
        foto +
        '<span class="rs-telo">' +
          '<span class="rs-misto">' +
            '<span class="rs-dot" style="background:' + TYPE[d.type].color + '"></span>' +
            '<span class="rs-place">' + esc(d.place || '') + '</span></span>' +
          '<span class="rs-price">' + fmt(d.price) + '\u00a0Kč</span>' +
        '</span>' +
      '</button>';
    });
    h += '</div>';
    el.innerHTML = h;
    recentMaCo = true;
    recentViditelnost();

    rsStin(el.querySelector('.rs-row'));
  }

  function rsStin(row) {
    if (!row) return;
    var prepni = function () {
      row.classList.toggle('je-dal', row.scrollWidth - row.clientWidth - row.scrollLeft > 8);
      row.classList.toggle('je-zpet', row.scrollLeft > 8);
    };
    prepni();
    row.addEventListener('scroll', prepni, { passive: true });
    if (window.ResizeObserver) { try { new ResizeObserver(prepni).observe(row); } catch (e) {} }
  }
  (function () {
    var el = document.getElementById('recent-strip');
    if (!el) return;
    el.addEventListener('click', function (e) {
      var chip = e.target.closest('.rs-chip');
      if (!chip) return;
      var k; try { k = decodeURIComponent(chip.getAttribute('data-rkey')); } catch (x) { return; }
      var d = keyIndex()[k];

      if (d) gotoInzerat(d);
    });
  })();

  var MODEL = (window.PK_CENY && window.PK_CENY.postav)
    ? window.PK_CENY.postav(DATA, null, PRESNOST) : null;

  var MEZ_SLEVA = (MODEL && MODEL.MEZ_SLEVA) || 15;
  var MEZ_POCHYBNA = (MODEL && MODEL.MEZ_POCHYBNA) || 60;
  function dealInfo(d) { return MODEL ? MODEL.percentil(d) : null; }

  function kdeSrovnani(pc) {
    if (!pc || !pc.uroven || !(window.PK_CENY && window.PK_CENY.kdeText)) return '';
    return window.PK_CENY.kdeText(pc.uroven, pc.kde) || '';
  }

  var DRUHY_VSE = (function () {
    var gc = {};
    DATA.forEach(function (d) { var g = druhGroup(d.druh); gc[g] = (gc[g] || 0) + 1; });
    return Object.keys(gc).sort(function (a, b) { return gc[b] - gc[a]; });
  }());

  function prekresliDruhy() {
    if (!druhyEl) return;
    var pocty = {};
    for (var i = 0; i < DATA.length; i++) {
      var d = DATA[i];
      if (!visibleBezDruhu(d)) continue;
      var g = druhGroup(d.druh);
      pocty[g] = (pocty[g] || 0) + 1;
    }
    var html = '';
    for (var j = 0; j < DRUHY_VSE.length; j++) {
      var g2 = DRUHY_VSE[j];
      var on = druhVybrane.indexOf(g2) >= 0;
      var n = pocty[g2] || 0;
      html += '<button type="button" class="mcv-btn' + (on ? ' on' : '') + (n ? '' : ' mcv-nula') + '"'
        + ' data-druh="' + esc(g2) + '" aria-pressed="' + (on ? 'true' : 'false') + '">'

        + '<span class="mcp-v" aria-hidden="true"></span>'
        + '<span class="mcp-t">' + esc(g2) + '</span>'
        + '<span class="mcv-n">' + fmt(n) + '</span></button>';
    }
    druhyEl.innerHTML = html;
  }

  var KATEGORIE_VSE = KAT ? KAT.klicePodleDat(DATA) : [];
  function prekresliKategorie() {
    if (!katEl || !KAT) return;

    if (katBlokEl) katBlokEl.hidden = KATEGORIE_VSE.length < 2;
    if (KATEGORIE_VSE.length < 2) { katEl.innerHTML = ''; return; }
    var pocty = {};
    for (var i = 0; i < DATA.length; i++) {
      var d = DATA[i];
      if (!visibleBezKategorie(d)) continue;
      var k = katKlic(d);
      pocty[k] = (pocty[k] || 0) + 1;
    }
    var html = '';
    for (var j = 0; j < KATEGORIE_VSE.length; j++) {
      var k2 = KATEGORIE_VSE[j];
      var on = katVybrane.indexOf(k2) >= 0;
      var n = pocty[k2] || 0;
      html += '<button type="button" class="mcv-btn' + (on ? ' on' : '') + (n ? '' : ' mcv-nula') + '"'
        + ' data-kat="' + esc(k2) + '" aria-pressed="' + (on ? 'true' : 'false') + '">'
        + '<span class="mcp-v" aria-hidden="true"></span>'
        + '<span class="mcp-t">' + esc(KAT.mnozne(k2)) + '</span>'
        + '<span class="mcv-n">' + fmt(n) + '</span></button>';
    }
    katEl.innerHTML = html;
  }

  (function () {
    var info = document.getElementById('mcv-info');
    var pozn = document.getElementById('mcv-pozn');
    if (!info || !pozn) return;
    info.addEventListener('click', function () {
      var otevreno = info.getAttribute('aria-expanded') === 'true';
      info.setAttribute('aria-expanded', otevreno ? 'false' : 'true');
      pozn.hidden = otevreno;
    });
  }());

  function drzMisto(el) {
    if (!el || !el.getBoundingClientRect) return function () {};

    var atr = el.hasAttribute('data-kat') ? 'data-kat' : 'data-druh';
    var klic = el.getAttribute(atr);
    var rodic = el.parentElement;
    var pred = el.getBoundingClientRect().top;

    var skroler = null;
    for (var n = el.parentElement; n; n = n.parentElement) {
      var cs = window.getComputedStyle(n);
      if (/auto|scroll/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) { skroler = n; break; }
    }
    return function () {

      var novy = el.isConnected ? el
        : (klic && rodic ? rodic.querySelector('[' + atr + '="' + klic.replace(/"/g, '\\"') + '"]') : null);
      if (!novy) return;
      var d = novy.getBoundingClientRect().top - pred;
      if (Math.abs(d) < 1) return;
      if (skroler) skroler.scrollTop += d;

      else window.scrollTo({ top: window.pageYOffset + d, behavior: 'instant' });
    };
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var ovl = t.closest('.map-controls .mcv-btn, .map-controls .mc-prep, #map-filters .filter-chip');
    if (!ovl) return;
    var srovnej = drzMisto(ovl);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(srovnej);
    else setTimeout(srovnej, 0);
  }, true);

  if (druhyEl) {
    druhyEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.mcv-btn') : null;
      if (!b || !druhyEl.contains(b)) return;
      var g = b.getAttribute('data-druh');
      var i2 = druhVybrane.indexOf(g);
      if (i2 >= 0) druhVybrane.splice(i2, 1); else druhVybrane.push(g);
      renderList();
    });
  }
  if (katEl) {
    katEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.mcv-btn') : null;
      if (!b || !katEl.contains(b)) return;
      var k = b.getAttribute('data-kat');

      if (!KAT || KAT.KLICE.indexOf(k) < 0) return;
      var i2 = katVybrane.indexOf(k);
      if (i2 >= 0) katVybrane.splice(i2, 1); else katVybrane.push(k);
      renderList();
    });
  }

  if (filtersEl) {
    var present = {}, typeCount = {};
    DATA.forEach(function (d) { present[d.type] = true; typeCount[d.type] = (typeCount[d.type] || 0) + 1; });
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      var tp = b.getAttribute('data-type');
      if (tp && tp !== 'all' && !present[tp]) { b.style.display = 'none'; return; }

      var badge = document.createElement('span');
      badge.className = 'chip-n';
      b.appendChild(badge);
    });
    prepocitejCipy();

    postavVybaveni();
  }

  function prepocitejCipy() {
    if (!filtersEl) return;
    var puvodni = activeType;
    var pocty = { all: 0 };
    activeType = 'all';
    try {
      for (var i = 0; i < DATA.length; i++) {
        var d = DATA[i];
        if (!visible(d)) continue;
        pocty.all++;
        pocty[d.type] = (pocty[d.type] || 0) + 1;
      }
    } finally { activeType = puvodni; }
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      var tp = b.getAttribute('data-type');
      var badge = b.querySelector('.chip-n');

      if (badge) badge.textContent = fmt(pocty[tp] || 0);
    });
  }

  var DNI_KONCI = 14;
  function isUrgent(d) {
    if (d.type !== 'drazba' && d.type !== 'exekuce') return false;
    var dd = daysUntil(d.extra);
    return dd != null && dd >= 0 && dd <= DNI_KONCI;
  }

  function isFeatured(d) { return !!d.featured; }

  var DOT_R = 3.9, DOT_R_SEL = 6.4;

  var rezimBarvy = 'druh';
  var cenovaStupnice = null;

  function prepocitejStupnici(vis) {
    if (rezimBarvy !== 'cena') { cenovaStupnice = null; return; }
    var zm = (window.PK_CENY && window.PK_CENY.zaMetr) || null;
    var ceny = [];
    for (var i = 0; i < vis.length; i++) {
      var v = zm ? zm(vis[i]) : null;
      if (v != null && isFinite(v) && v > 0) ceny.push(v);
    }
    ceny.sort(function (a2, b2) { return a2 - b2; });
    cenovaStupnice = ceny.length >= 8 ? ceny : null;
  }

  var CENA_ZARAZKY = [
    [0.0, [158, 234, 130]],
    [0.5, [158, 132, 130]],
    [1.0, [158,  12,  72]]
  ];
  function barvaCeny(t) {
    t = Math.max(0, Math.min(1, t));
    var i = t <= 0.5 ? 0 : 1;
    var a = CENA_ZARAZKY[i], b = CENA_ZARAZKY[i + 1];
    var k = (t - a[0]) / (b[0] - a[0]);
    var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }

  function cenovaPoloha(d) {
    if (!cenovaStupnice) return null;
    var zm = (window.PK_CENY && window.PK_CENY.zaMetr) || null;
    var v = zm ? zm(d) : null;
    if (v == null || !isFinite(v) || v <= 0) return null;
    var lo = 0, hi = cenovaStupnice.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (cenovaStupnice[mid] < v) lo = mid + 1; else hi = mid; }
    return cenovaStupnice.length > 1 ? lo / (cenovaStupnice.length - 1) : 0.5;
  }
  var CENA_NEZNAMO = '#8A9A92';

  var SHLUK_NEZNAMO = 'rgb(96,104,102)';
  function cenovaBarva(d) {
    if (!cenovaStupnice) return null;
    var t = cenovaPoloha(d);
    return t == null ? CENA_NEZNAMO : barvaCeny(t);
  }

  var SHLUK_ZARAZKY = [
    [0.0, [ 54, 121,  24]],
    [0.5, [ 96, 104, 102]],
    [1.0, [192,  49,  96]]
  ];
  function barvaShlukuCena(t) {
    t = Math.max(0, Math.min(1, t));
    var i = t <= 0.5 ? 0 : 1;
    var a = SHLUK_ZARAZKY[i], b = SHLUK_ZARAZKY[i + 1];
    var k = (t - a[0]) / (b[0] - a[0]);
    var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }

  function dotStyle(d) {
    var col = TYPE[d.type].color, urgent = isUrgent(d), feat = isFeatured(d);
    if (rezimBarvy === 'cena') { var cb = cenovaBarva(d); if (cb) col = cb; }

    var z = (typeof map !== 'undefined' && map.getZoom) ? map.getZoom() : 8;
    var blizko = Math.max(0, Math.min(1, (z - 8) / 4));

    var kryti = 0.34 + blizko * 0.58;
    var obrys = blizko * 0.34;
    var zmenseni = 0.62 + blizko * 0.38;

    var prehledCR = (typeof dotsLocked !== 'undefined' && dotsLocked) &&
      !selectedKraj && rezimBarvy !== 'cena' && z < 9;
    if (prehledCR) {
      col = '#2E4F3F';
      kryti = 0.30; obrys = 0; zmenseni = 0.52;
    }
    var polomer = (urgent ? DOT_R + 0.6 : (feat ? DOT_R + 0.9 : DOT_R)) * zmenseni;
    var sila = urgent ? 1.2 + blizko * 0.8 : (feat ? 1.0 + blizko * 0.7 : blizko * 0.9);
    var okraj = (urgent || feat) ? 0.25 + blizko * 0.4 : obrys;
    if (urgent || feat) kryti = Math.min(0.95, kryti + 0.18);

    if (selectedKraj && d._gkraj && d._gkraj !== selectedKraj) {
      kryti *= 0.26; okraj = 0; sila = 0; polomer = Math.max(2.2, polomer * 0.78);
    } else if (selectedKraj && d._gkraj === selectedKraj) {

      kryti = Math.min(1, kryti + 0.3);
      okraj = Math.max(okraj, 0.45);
      sila = Math.max(sila, 1);
    }
    return {
      renderer: dotsRenderer,
      pkTvar: TVAR[d.type] || 'kruh',
      radius: polomer,
      fillColor: col, fillOpacity: kryti,

      color: 'rgba(18,24,42,' + okraj.toFixed(2) + ')',
      weight: sila,
      opacity: 1
    };
  }

  var GALLERY_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-fotky"/></svg>';

  function mapThumb(d) {
    return (window.PKKarta && window.PKKarta.nahled) ? window.PKKarta.nahled(d) : '';
  }

  function odznakDruhu(d) {
    var t = TYPE[d.type] || {};
    return '<span class="opp-badge ' + d.type + '" style="--c-druh:' + (t.color || '') + '">' +
      esc(t.label || '') + '</span>';
  }

  var selPoly = null;

  function zrusVyberNaMape() {
    highlightMarker(-1);
    if (selPoly) { map.removeLayer(selPoly); selPoly = null; }
  }
  var holderEl = document.querySelector('.map-holder');

  var selMarkerId = -1;
  function highlightMarker(id) {
    if (selMarkerId === id) return;
    var prev = markers[selMarkerId];
    if (prev && prev.setStyle) prev.setStyle({ radius: DOT_R, weight: dotStyle(prev._d).weight, color: dotStyle(prev._d).color });
    var m = markers[id];
    if (m && m.setStyle) { m.setStyle({ radius: DOT_R_SEL, weight: 2.4, color: '#fff' }); if (m.bringToFront) m.bringToFront(); }
    selMarkerId = id;
  }
  function highlightShape(d) {
    if (selPoly) { map.removeLayer(selPoly); selPoly = null; }

    var col = TYPE[d.type].color;
    var html = '<svg viewBox="0 0 24 34" width="30" height="42" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M12 1C6.2 1 1.5 5.7 1.5 11.5 1.5 19 12 33 12 33s10.5-14 10.5-21.5C22.5 5.7 17.8 1 12 1z" fill="' + col + '" stroke="#fff" stroke-width="2"/>' +
      '<circle cx="12" cy="11.5" r="4.4" fill="#fff"/></svg>';
    var icon = L.divIcon({ html: html, className: 'sel-pin', iconSize: [30, 42], iconAnchor: [15, 40] });
    selPoly = L.marker([d.lat, d.lng], { icon: icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(map);
  }

  var dotLayer = null;
  azBudeMapa(function () { dotLayer = L.layerGroup(); });
  var krajLayer = null;
  var lastVis = [], krajCounts = {};

  function ptInRing(lng, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function ptInGeom(lng, lat, geom) {
    if (!geom) return false;
    var polys = geom.type === 'MultiPolygon' ? geom.coordinates : (geom.type === 'Polygon' ? [geom.coordinates] : []);
    for (var p = 0; p < polys.length; p++) {
      var rings = polys[p];
      if (ptInRing(lng, lat, rings[0])) {
        var inHole = false;
        for (var h = 1; h < rings.length; h++) { if (ptInRing(lng, lat, rings[h])) { inHole = true; break; } }
        if (!inHole) return true;
      }
    }
    return false;
  }

  function obalkaGeom(geom) {
    var polys = (geom && geom.type === 'MultiPolygon') ? geom.coordinates
      : ((geom && geom.type === 'Polygon') ? [geom.coordinates] : []);
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var p = 0; p < polys.length; p++) {
      var ring = polys[p][0] || [];
      for (var i = 0; i < ring.length; i++) {
        var x = ring[i][0], y = ring[i][1];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    return [x0, y0, x1, y1];
  }
  function vObalce(lng, lat, o) {
    return !!o && lng >= o[0] && lng <= o[2] && lat >= o[1] && lat <= o[3];
  }
  var KRAJ_OBALKY = null;
  function krajGeoOf(d) {
    if (KRAJE_GEOM) {
      if (!KRAJ_OBALKY) {
        KRAJ_OBALKY = {};
        for (var kk in KRAJE_GEOM) KRAJ_OBALKY[kk] = obalkaGeom(KRAJE_GEOM[kk]);
      }
      for (var k in KRAJE_GEOM) {
        if (!vObalce(d.lng, d.lat, KRAJ_OBALKY[k])) continue;
        if (ptInGeom(d.lng, d.lat, KRAJE_GEOM[k])) return k;
      }
    }
    return krajOf(d);
  }

  DATA.forEach(function (d, i) {
    d._id = i;
    d._gkraj = krajGeoOf(d);
  });
  azBudeMapa(function () {
    DATA.forEach(function (d) {
      var st = dotStyle(d); st.interactive = false;
      var m = PkTvar ? new PkTvar([d.lat, d.lng], st) : L.circleMarker([d.lat, d.lng], st);
      m._d = d;
      markers.push(m);
    });
  });

  var podKurzorem = null;
  function zvyrazniTecku(d) {

    mapEl.style.cursor = d ? 'pointer' : '';
    if (podKurzorem === d) return;
    [podKurzorem, d].forEach(function (x) {
      if (!x) return;
      var m = markers[x._id];
      if (!m || !m.setStyle) return;
      var st = dotStyle(x);
      var zvyraz = (x === d);
      m.setStyle({ radius: st.radius * (zvyraz ? 1.55 : 1), weight: st.weight + (zvyraz ? 0.8 : 0) });
    });
    podKurzorem = d;
  }

  azBudeMapa(function () {
    if (!(typeof matchMedia === 'function' && matchMedia('(hover: none)').matches)) {
      map.on('mousemove', function (e) {
        if (dotsLocked || (!lastSingles.length && !lastShluky.length)) { zvyrazniTecku(null); return; }
        var cp = e.containerPoint, best = null, bestDist = Infinity;
        for (var i = 0; i < lastSingles.length; i++) {
          var d = lastSingles[i];
          if (selectedKraj && d._gkraj !== selectedKraj) continue;
          var p = map.latLngToContainerPoint([d.lat, d.lng]);
          var dx = p.x - cp.x, dy = p.y - cp.y, dist = dx * dx + dy * dy;
          if (dist < bestDist) { bestDist = dist; best = d; }
        }

        var tol = Math.max(14, DOT_R + 8);
        if (best && bestDist <= tol * tol) { zvyrazniTecku(best); return; }
        zvyrazniTecku(null);

        if (nejblizsiClen(cp, tol)) mapEl.style.cursor = 'pointer';
      });
      map.on('mouseout', function () { zvyrazniTecku(null); });
    }
  });

  function nejblizsiClen(cp, tol) {
    var nej = null, nejDist = tol * tol;
    for (var i = 0; i < lastCleny.length; i++) {
      var c = lastCleny[i];
      if (selectedKraj && c.d._gkraj !== selectedKraj) continue;
      var p = map.latLngToContainerPoint([c.d.lat, c.d.lng]);
      var dx = p.x - cp.x, dy = p.y - cp.y, dist = dx * dx + dy * dy;
      if (dist <= nejDist) { nejDist = dist; nej = c; }
    }
    return nej;
  }

  var krajJustSelected = false;

  azBudeMapa(function () {
    map.on('click', function (e) {

      if (vybiramMisto) {
        vybiramMisto = false;
        document.body.classList.remove('vybiram-misto');

        enterNearAt({ lat: e.latlng.lat, lng: e.latlng.lng }, false, null, 'seznam');
        return;
      }
      if (probudMapu()) return;
      if (krajJustSelected) { krajJustSelected = false; return; }

      if (dotsLocked || (!lastSingles.length && !lastShluky.length)) return;
      var cp = e.containerPoint, best = null, bestDist = Infinity;
      for (var i = 0; i < lastSingles.length; i++) {
        var d = lastSingles[i];

        if (selectedKraj && d._gkraj !== selectedKraj) continue;
        var p = map.latLngToContainerPoint([d.lat, d.lng]);
        var dx = p.x - cp.x, dy = p.y - cp.y, dist = dx * dx + dy * dy;
        if (dist < bestDist) { bestDist = dist; best = d; }
      }

      var tol = Math.max(30, DOT_R + 26);
      if (best && bestDist <= tol * tol) { gotoInzerat(best); return; }

      var clen = nejblizsiClen(cp, tol);
      if (clen) { otevriShluk(clen.s); return; }

      var cil = best, cilDist = bestDist;
      for (var ci2 = 0; ci2 < lastCleny.length; ci2++) {
        var c2 = lastCleny[ci2];
        if (selectedKraj && c2.d._gkraj !== selectedKraj) continue;
        var pc = map.latLngToContainerPoint([c2.d.lat, c2.d.lng]);
        var cdx = pc.x - cp.x, cdy = pc.y - cp.y, cd = cdx * cdx + cdy * cdy;
        if (cd < cilDist) { cilDist = cd; cil = c2.d; }
      }
      if (!cil) return;
      var okoli = Math.max(90, tol * 2.4);
      if (cilDist > okoli * okoli) return;
      var z = map.getZoom();
      if (z >= 15) return;
      map.setView([cil.lat, cil.lng], Math.min(15, z + 2), { animate: true });
    });
  });

  var krajByName = {};

  var isTouch = (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches) || ('ontouchstart' in window);

  function krajKrytí(k) {
    var o = krajCounts[k];
    var n = o ? o.total : 0;
    if (!n) return 0.015;
    var max = 0;
    for (var x in krajCounts) if (krajCounts[x].total > max) max = krajCounts[x].total;
    if (max <= 0) return 0.015;
    return 0.03 + 0.14 * Math.sqrt(n / max);
  }

  function styleKraj(k) {
    return { color: 'rgba(31,81,56,0.72)', weight: 1.7, fill: true,
      fillColor: '#0F5C3B', fillOpacity: krajKrytí(k) };
  }

  function postavMasku() {
    if (!KRAJE_GEOM || !L.polygon) return null;
    var diry = [];
    Object.keys(KRAJE_GEOM).forEach(function (k) {
      var g = KRAJE_GEOM[k];
      if (!g || !g.coordinates) return;
      var ringy = g.type === 'Polygon' ? g.coordinates : [].concat.apply([], g.coordinates);
      ringy.forEach(function (r) {
        if (r && r.length > 2) diry.push(r.map(function (b) { return [b[1], b[0]]; }));
      });
    });
    if (!diry.length) return null;

    var svet = [[-89, -179.9], [-89, 179.9], [89, 179.9], [89, -179.9]];
    return L.polygon([svet].concat(diry), {

      stroke: false, fill: true, fillColor: '#12241A', fillOpacity: 0.22,
      fillRule: 'evenodd', interactive: false, className: 'pk-maska'
    });
  }
  var maska = null;
  azBudeMapa(function () {
    maska = postavMasku();
    if (maska) maska.addTo(map);
  });

  azBudeMapa(function () {
  if (KRAJE_GEOM) {
    var feats = Object.keys(KRAJE_GEOM).map(function (k) { return { type: 'Feature', properties: { kraj: k }, geometry: KRAJE_GEOM[k] }; });
    krajLayer = L.geoJSON({ type: 'FeatureCollection', features: feats }, {
      style: function (f) { return styleKraj(f.properties.kraj); },
      onEachFeature: function (f, layer) {
        krajByName[f.properties.kraj] = layer;
        layer.bindTooltip(krajTitul(f.properties.kraj), { sticky: true, direction: 'top', className: 'kraj-tip' });
        layer.on('click', function () {
          if (probudMapu()) return;
          if (selectedKraj !== f.properties.kraj) krajJustSelected = true;
          selectKraj(f.properties.kraj, false, true);
        });
        layer.on('mouseover', function () { if (selectedKraj !== f.properties.kraj) { layer.setStyle({ weight: 2.4, color: '#0F5C3B', fillColor: '#0F5C3B', fillOpacity: krajKrytí(f.properties.kraj) + 0.09 }); layer.bringToFront(); } });
        layer.on('mouseout', function () { prekresliKraje(); });

        layer.on('tooltipopen', function (e) {
          if (!isTouch) return;
          var tip = e.tooltip;
          clearTimeout(layer._tipTimer);
          layer._tipTimer = setTimeout(function () {
            var c = tip && (tip.getElement ? tip.getElement() : tip._container);
            if (c) { c.style.transition = 'opacity .45s ease'; c.style.opacity = '0'; }
            setTimeout(function () { layer.closeTooltip(); prekresliKraje(); }, 470);
          }, 2000);
        });
        layer.on('tooltipclose', function () { clearTimeout(layer._tipTimer); });
      }
    });
  }
  });

  var VSE_POZEMKY = KAT ? KAT.vsePozemkove(KATEGORIE_VSE) : true;
  function plPozemek(n) {
    if (!VSE_POZEMKY) return n === 1 ? 'nemovitost' : (n >= 2 && n <= 4 ? 'nemovitosti' : 'nemovitostí');
    return n === 1 ? 'pozemek' : (n >= 2 && n <= 4 ? 'pozemky' : 'pozemků');
  }

  function esc(x) {
    return String(x == null ? '' : x)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function krajTitul(k) { return k === 'Praha' ? 'Praha' : (k === 'Vysočina' ? 'Kraj Vysočina' : k + ' kraj'); }
  function refreshKrajTips(vis) {
    krajCounts = {};
    vis.forEach(function (d) { var k = d._gkraj; if (!k) return; var o = krajCounts[k] || (krajCounts[k] = { total: 0 }); o.total++; o[d.type] = (o[d.type] || 0) + 1; });
    Object.keys(krajByName).forEach(function (k) {

      if (k !== selectedKraj && krajByName[k] && krajByName[k].setStyle) {
        krajByName[k].setStyle(styleKraj(k));
      }
      var o = krajCounts[k];
      var parts = [];
      if (o) ['sale', 'drazba', 'exekuce', 'obec', 'majitel'].forEach(function (tp) { if (o[tp]) parts.push(o[tp] + '× ' + TYPE[tp].label.toLowerCase()); });
      var txt = '<b>' + krajTitul(k) + '</b><br>' + (o ? o.total + ' ' + plPozemek(o.total) + (parts.length ? ' · ' + parts.join(', ') : '') : 'žádné nabídky');
      krajByName[k].setTooltipContent(txt);
    });
  }

  var SHLUK_OKRUH = 38;
  var SHLUK_MIN = 3;

  var SHLUK_TESNY = 16;
  var SHLUK_TESNY_MIN = 2;

  function velikostOdznaku(n) { return n >= 20 ? 38 : (n >= 8 ? 33 : 28); }

  function barvaOkruhu() {
    return (window.PKKarta && window.PKKarta.tokenBarva)
      ? window.PKKarta.tokenBarva('--brand-live', '#2C7150') : '#2C7150';
  }
  var ODZNAK_NEJVIC = 38;
  var ODZNAK_MEZERA = 2;

  var ODZNAK_KOL_STROP = 24;
  function spojPrekryvy(hrom) {
    var KROK = ODZNAK_NEJVIC + ODZNAK_MEZERA;
    var SIR = 1 << 16;
    var kol = 0, slouceno = 0, tah = 0, i;
    for (;;) {
      var bunky = new Map();
      for (i = 0; i < hrom.length; i++) {
        hrom[i].mimo = false;
        var k = Math.floor(hrom[i].x / KROK) * SIR + Math.floor(hrom[i].y / KROK);
        var c = bunky.get(k);
        if (c) c.push(i); else bunky.set(k, [i]);
      }
      tah = 0;
      for (i = 0; i < hrom.length; i++) {
        var a = hrom[i];
        if (a.mimo) continue;
        var cx = Math.floor(a.x / KROK), cy = Math.floor(a.y / KROK);
        for (var dx = -1; dx <= 1; dx++) {
          for (var dy = -1; dy <= 1; dy++) {
            var cc = bunky.get((cx + dx) * SIR + (cy + dy));
            if (!cc) continue;
            for (var w = 0; w < cc.length; w++) {
              var j = cc[w];
              if (j <= i) continue;
              var b = hrom[j];
              if (b.mimo) continue;
              var mez = (velikostOdznaku(a.cleny.length) + velikostOdznaku(b.cleny.length)) / 2
                + ODZNAK_MEZERA;
              var ex = a.x - b.x, ey = a.y - b.y;
              if (ex * ex + ey * ey >= mez * mez) continue;
              var na = a.cleny.length, nb = b.cleny.length;
              a.x = (a.x * na + b.x * nb) / (na + nb);
              a.y = (a.y * na + b.y * nb) / (na + nb);
              a.cleny = a.cleny.concat(b.cleny);
              b.mimo = true;
              tah++;
            }
          }
        }
      }
      kol++;
      if (!tah) break;
      slouceno += tah;
      hrom = hrom.filter(function (h) { return !h.mimo; });
      if (kol >= ODZNAK_KOL_STROP) break;
    }

    return { hrom: hrom, slouceno: slouceno, kol: kol, doslo: tah === 0 };
  }
  var shlukLayer = null;
  azBudeMapa(function () { shlukLayer = L.layerGroup(); });

  var cenovkyLayer = null;
  azBudeMapa(function () { cenovkyLayer = L.layerGroup(); });

  var PRAH_CENOVEK = 13;
  var STROP_CENOVEK = 70;

  var cenovkyZap = false;
  function oznamCenovky(zap) {
    if (cenovkyZap === zap) return;
    cenovkyZap = zap;
    if (typeof prekresliLegendu === 'function') prekresliLegendu();
  }

  function cenaNaStitek(c) {
    var n = Number(c);
    if (!isFinite(n) || n <= 0) return null;
    if (n >= 1e6) {
      var mil = n / 1e6;
      var cis = mil >= 100 ? Math.round(mil) : Math.round(mil * 10) / 10;

      return String(cis).replace('.', ',') + '\u00a0mil.\u00a0Kč';
    }
    if (n >= 1e4) return Math.round(n / 1e3) + '\u00a0tis.\u00a0Kč';
    return fmt(Math.round(n)) + '\u00a0Kč';
  }

  function stupenCenovky(d) {
    if (!d || !(d.price > 0)) return 'nic';
    if (d.type === 'drazba' || d.type === 'exekuce') return 'drazba';
    if (d.podil) return 'nic';
    var pc = dealInfo(d);
    if (!pc) return 'nic';
    if (pc.pct <= 35) return 'ok';
    if (pc.pct >= 65) return 'vys';
    return 'stred';
  }

  function vyrobCenovku(d, nahore, posun) {
    var text = cenaNaStitek(d.price);
    if (!text) return null;
    var stupen = stupenCenovky(d);
    var popis = text + ' — ' + (d.place || 'nabídka')
      + (d.druh ? ', ' + d.druh : '');
    var styl = posun ? ' style="--ocas:' + (posun > 0 ? '' : '-') + '24px"' : '';
    var ikona = L.divIcon({
      className: 'pk-cenovka-obal',
      html: '<span class="pk-cenovka pk-cen-' + stupen
        + (nahore === false ? ' pk-cen-dole' : '') + '"' + styl + '>' + esc(text) + '</span>',

      iconSize: [0, 0], iconAnchor: [0, 0]
    });
    var mk = L.marker([d.lat, d.lng], { icon: ikona, keyboard: true, title: popis, alt: popis,
      riseOnHover: true, zIndexOffset: 300 });
    mk.on('click', function (e) {

      if (e && e.originalEvent) L.DomEvent.stop(e.originalEvent);
      if (probudMapu()) return;
      gotoInzerat(d);
    });
    mk.on('keypress', function (e) {
      if (e.originalEvent && (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ')) gotoInzerat(d);
    });
    return mk;
  }

  function renderCenovky(singles, shluky) {
    if (!cenovkyLayer) return [];
    cenovkyLayer.clearLayers();
    var zap = false;
    try { zap = map.getZoom() >= PRAH_CENOVEK; } catch (e) { zap = false; }
    if (!zap || !singles || !singles.length) {
      if (map.hasLayer(cenovkyLayer)) map.removeLayer(cenovkyLayer);
      oznamCenovky(false);
      try { window.PK_CENOVKY = { zap: false, kusu: 0 }; } catch (e) {}
      return [];
    }

    var vidno = [];
    var ram;
    try { ram = map.getBounds().pad(0.08); } catch (e) { ram = null; }
    for (var i = 0; i < singles.length; i++) {
      var d = singles[i];
      if (selectedKraj && d._gkraj !== selectedKraj) continue;
      if (!(d.price > 0)) continue;
      if (ram && !ram.contains([d.lat, d.lng])) continue;
      vidno.push(d);
    }
    if (!vidno.length || vidno.length > STROP_CENOVEK) {
      if (map.hasLayer(cenovkyLayer)) map.removeLayer(cenovkyLayer);
      oznamCenovky(false);
      try { window.PK_CENOVKY = { zap: false, kusu: 0, veVyrezu: vidno.length,
        duvod: vidno.length ? 'nad stropem' : 'nic ve výřezu' }; } catch (e) {}
      return [];
    }

    var PORADI = { ok: 0, stred: 1, vys: 2, drazba: 1, nic: 3 };
    var kandidati = vidno.map(function (d) {
      var t = cenaNaStitek(d.price);
      return { d: d, text: t, stupen: stupenCenovky(d) };
    }).filter(function (k) { return !!k.text; });
    kandidati.sort(function (x, y) {
      var a1 = PORADI[x.stupen], b1 = PORADI[y.stupen];
      if (a1 !== b1) return a1 - b1;
      return (x.d.price || 0) - (y.d.price || 0);
    });

    var obsazeno = [];
    if (shluky && shluky.length) {
      for (var sh = 0; sh < shluky.length; sh++) {
        var bodS;
        try { bodS = map.latLngToContainerPoint([shluky[sh].lat, shluky[sh].lng]); } catch (e) { continue; }
        var vel = velikostOdznaku(shluky[sh].cleny.length) / 2;
        obsazeno.push({ x1: bodS.x - vel, x2: bodS.x + vel, y1: bodS.y - vel, y2: bodS.y + vel });
      }
    }

    var rozmer = null;
    try { rozmer = map.getSize(); } catch (e) { rozmer = null; }
    try {
      var obal = map.getContainer();
      var plocha = obal && obal.parentNode;
      if (plocha && plocha.querySelectorAll) {
        var rObal = obal.getBoundingClientRect();
        var plove = plocha.querySelectorAll('.kraj-hint, .kraj-head, .map-nastroj, .leaflet-control');
        for (var pi = 0; pi < plove.length; pi++) {
          var rp = plove[pi].getBoundingClientRect();
          if (!rp.width || !rp.height) continue;
          obsazeno.push({ x1: rp.left - rObal.left - 4, x2: rp.right - rObal.left + 4,
            y1: rp.top - rObal.top - 4, y2: rp.bottom - rObal.top + 4 });
        }
      }
    } catch (e) {   }
    function uvnitrMapy(bx) {
      if (!rozmer) return true;
      return bx.x1 >= 4 && bx.y1 >= 4 && bx.x2 <= rozmer.x - 4 && bx.y2 <= rozmer.y - 4;
    }
    var ozna = [];
    for (var j = 0; j < kandidati.length; j++) {
      var k = kandidati[j];
      var bod;
      try { bod = map.latLngToContainerPoint([k.d.lat, k.d.lng]); } catch (e) { continue; }
      var sir = k.text.length * 6.4 + 18, vys = 22;

      function boxVe(nahore, posun) {
        var x = bod.x + (posun || 0);
        return nahore
          ? { x1: x - sir / 2 - 2, x2: x + sir / 2 + 2,
              y1: bod.y - vys * 1.28 - 2, y2: bod.y - vys * 0.28 + 2 }
          : { x1: x - sir / 2 - 2, x2: x + sir / 2 + 2,
              y1: bod.y + vys * 0.3 - 2, y2: bod.y + vys * 1.3 + 2 };
      }
      function volno(bx) {
        for (var o = 0; o < obsazeno.length; o++) {
          var q = obsazeno[o];
          if (bx.x1 < q.x2 && bx.x2 > q.x1 && bx.y1 < q.y2 && bx.y2 > q.y1) return false;
        }
        return true;
      }
      function sedi(bx) { return uvnitrMapy(bx) && volno(bx); }

      var POLOHY = [[true, 0], [false, 0], [true, -24], [true, 24], [false, -24], [false, 24]];
      var nahore = true, posun = 0, box = null;
      for (var pq = 0; pq < POLOHY.length; pq++) {
        var zk = boxVe(POLOHY[pq][0], POLOHY[pq][1]);
        if (!sedi(zk)) continue;
        nahore = POLOHY[pq][0]; posun = POLOHY[pq][1]; box = zk; break;
      }
      if (!box) continue;
      var mk = vyrobCenovku(k.d, nahore, posun);
      if (!mk) continue;
      obsazeno.push(box);
      cenovkyLayer.addLayer(mk);
      ozna.push(k.d);
    }
    if (!map.hasLayer(cenovkyLayer)) cenovkyLayer.addTo(map);
    oznamCenovky(ozna.length > 0);

    try {
      window.PK_CENOVKY = { zap: true, kusu: ozna.length, veVyrezu: vidno.length,

        skryto: vidno.length - ozna.length,
        prah: PRAH_CENOVEK, strop: STROP_CENOVEK,
        stupne: ozna.map(function (x) { return stupenCenovky(x); }) };
    } catch (e) {}
    return ozna;
  }
  var lastSingles = [];
  var lastShluky = [];

  var lastCleny = [];

  function hromadky(body, R, MIN) {
    var R2 = R * R, i, j;

    var bunky = new Map();
    var SIR = 1 << 16;
    function kl(x, y) { return Math.floor(x / R) * SIR + Math.floor(y / R); }
    for (i = 0; i < body.length; i++) {
      if (body[i].vzato) continue;
      var k = kl(body[i].x, body[i].y);
      var c = bunky.get(k);
      if (c) c.push(i); else bunky.set(k, [i]);
    }
    var volne = [];
    for (i = 0; i < body.length; i++) if (!body[i].vzato) volne.push(i);

    var okoli = new Map();
    for (var q0 = 0; q0 < volne.length; q0++) {
      var ix0 = volne[q0], b = body[ix0], ven = [];
      var cx = Math.floor(b.x / R), cy = Math.floor(b.y / R);
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) {
          var cc = bunky.get((cx + dx) * SIR + (cy + dy));
          if (!cc) continue;
          for (var w = 0; w < cc.length; w++) {
            var o = body[cc[w]];
            var ax = o.x - b.x, ay = o.y - b.y;
            if (ax * ax + ay * ay <= R2) ven.push(cc[w]);
          }
        }
      }
      okoli.set(ix0, ven);
      b.sousedu = ven.length;
    }

    volne.sort(function (a, b2) {
      return body[b2].sousedu - body[a].sousedu || body[a].y - body[b2].y
        || body[a].x - body[b2].x;
    });
    var vysledek = [];
    for (var s = 0; s < volne.length; s++) {
      var ix = volne[s];
      if (body[ix].vzato) continue;
      var vse = okoli.get(ix), cl = [];
      for (j = 0; j < vse.length; j++) if (!body[vse[j]].vzato) cl.push(vse[j]);
      if (cl.length < MIN) continue;
      var sx = 0, sy = 0, cleny = [];
      for (j = 0; j < cl.length; j++) {
        body[cl[j]].vzato = true;
        sx += body[cl[j]].x; sy += body[cl[j]].y;
        cleny.push(body[cl[j]].d);
      }
      vysledek.push({ x: sx / cl.length, y: sy / cl.length, cleny: cleny });
    }
    return vysledek;
  }

  function shlukni(vis) {
    var z = map.getZoom();
    var body = [], i;
    for (i = 0; i < vis.length; i++) {
      var pp = map.project([vis[i].lat, vis[i].lng], z);
      body.push({ d: vis[i], x: pp.x, y: pp.y, vzato: false, sousedu: 0 });
    }
    var hrom = hromadky(body, SHLUK_OKRUH, SHLUK_MIN)
      .concat(hromadky(body, SHLUK_TESNY, SHLUK_TESNY_MIN));
    var spoj = spojPrekryvy(hrom);
    hrom = spoj.hrom;
    var shluky = hrom.map(function (h) {
      var stred = map.unproject(L.point(h.x, h.y), z);
      return { lat: stred.lat, lng: stred.lng, cleny: h.cleny };
    });
    var samotne = [];
    for (i = 0; i < body.length; i++) if (!body[i].vzato) samotne.push(body[i].d);
    return { samotne: samotne, shluky: shluky, slouceno: spoj.slouceno,
      kol: spoj.kol, doslo: spoj.doslo };
  }

  var SHLUK_MENSINA = 0.25;

  function shlukBarvaCena(cleny) {
    var p = [];
    for (var i = 0; i < cleny.length; i++) {
      var t = cenovaPoloha(cleny[i]);
      if (t != null) p.push(t);
    }
    if (!p.length) return SHLUK_NEZNAMO;
    p.sort(function (a, b) { return a - b; });
    var med = p.length % 2 ? p[(p.length - 1) / 2] : (p[p.length / 2 - 1] + p[p.length / 2]) / 2;
    return barvaShlukuCena(med);
  }

  function shlukBarva(cleny) {
    if (rezimBarvy === 'cena') return shlukBarvaCena(cleny);
    var m = {}, n = cleny.length;
    for (var i = 0; i < cleny.length; i++) m[cleny[i].type] = (m[cleny[i].type] || 0) + 1;
    if ((m.exekuce || 0) / n >= SHLUK_MENSINA) return TYPE.exekuce.ink || TYPE.exekuce.color;
    if ((m.drazba || 0) / n >= SHLUK_MENSINA) return TYPE.drazba.ink || TYPE.drazba.color;
    var nej = null, nejN = 0;
    for (var t in m) if (m[t] > nejN) { nejN = m[t]; nej = t; }
    return (TYPE[nej] && (TYPE[nej].ink || TYPE[nej].color)) || TYPE.sale.ink || TYPE.sale.color;
  }

  function vyrobShluk(s) {
    var n = s.cleny.length;

    var velikost = velikostOdznaku(n);
    var plocha = Math.max(44, velikost);
    var pismo = n >= 100 ? 12 : 13;
    var popis = n + ' ' + plPozemek(n) + ' — přiblížit';
    var ikona = L.divIcon({
      className: 'pk-shluk-obal',
      html: '<span class="pk-shluk" style="--sh:' + shlukBarva(s.cleny) + '; width:' + velikost
        + 'px; height:' + velikost + 'px; font-size:' + pismo + 'px"><b>' + n + '</b></span>',
      iconSize: [plocha, plocha], iconAnchor: [plocha / 2, plocha / 2]
    });
    var mk = L.marker([s.lat, s.lng], { icon: ikona, keyboard: true, title: popis, alt: popis,
      riseOnHover: true, zIndexOffset: 400 });
    mk.on('click', function (e) {
      if (e && e.originalEvent) L.DomEvent.stop(e.originalEvent);
      if (probudMapu()) return;
      otevriShluk(s);
    });
    mk.on('keypress', function (e) {
      if (e.originalEvent && (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ')) otevriShluk(s);
    });
    return mk;
  }

  function krajUzka() { try { return map.getSize().x < 520; } catch (e) { return false; } }

  function krajVelikost(n) {
    var z = n >= 300 ? 62 : (n >= 150 ? 54 : (n >= 60 ? 45 : (n >= 20 ? 38 : 33)));
    return krajUzka() ? Math.round(z * 0.82) : z;
  }

  var KRAJ_POSUN_MAX = 30;

  function krajChytaciR(n) { return Math.max(48, krajVelikost(n)) / 2 + 2; }
  function rozestrcKraje(zn) {
    if (zn.length < 2) return;
    var b = zn.map(function (k) {
      var p = map.latLngToContainerPoint([k.lat, k.lng]);
      return { x: p.x, y: p.y, x0: p.x, y0: p.y, r: krajChytaciR(k.cleny.length) };
    });
    for (var it = 0; it < 24; it++) {
      var hnulo = false;
      for (var i = 0; i < b.length; i++) {
        for (var j = i + 1; j < b.length; j++) {

          var dx = b[j].x - b[i].x, dy = b[j].y - b[i].y;
          var d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          var min = b[i].r + b[j].r;
          if (d >= min) continue;
          var posun = (min - d) / 2, ux = dx / d, uy = dy / d;
          b[i].x -= ux * posun; b[i].y -= uy * posun;
          b[j].x += ux * posun; b[j].y += uy * posun;
          hnulo = true;
        }
      }
      for (var m2 = 0; m2 < b.length; m2++) {
        var ex = b[m2].x - b[m2].x0, ey = b[m2].y - b[m2].y0;
        var ed = Math.sqrt(ex * ex + ey * ey);
        if (ed > KRAJ_POSUN_MAX) {
          b[m2].x = b[m2].x0 + ex / ed * KRAJ_POSUN_MAX;
          b[m2].y = b[m2].y0 + ey / ed * KRAJ_POSUN_MAX;
        }
      }
      if (!hnulo) break;
    }
    for (var q = 0; q < zn.length; q++) {
      var ll = map.containerPointToLatLng(L.point(b[q].x, b[q].y));
      zn[q].lat = ll.lat; zn[q].lng = ll.lng;
    }
  }

  function vyrobKrajovyShluk(nazev, cleny, lat, lng) {
    var n = cleny.length;
    var velikost = krajVelikost(n);
    var plocha = Math.max(48, velikost);
    var pismo = krajUzka() ? 12 : 13;
    var popis = nazev + ' — ' + n + ' ' + plPozemek(n) + ', vybrat kraj';
    var ikona = L.divIcon({
      className: 'pk-shluk-obal pk-shluk-kraj',
      html: '<span class="pk-shluk" style="--sh:' + shlukBarva(cleny) + '; width:' + velikost
        + 'px; height:' + velikost + 'px; font-size:' + pismo + 'px"><b>' + n + '</b></span>',
      iconSize: [plocha, plocha], iconAnchor: [plocha / 2, plocha / 2]
    });
    var mk = L.marker([lat, lng], { icon: ikona, keyboard: true, title: popis, alt: popis,
      riseOnHover: true, zIndexOffset: 400 });
    function vyber(e) {
      if (e && e.originalEvent) L.DomEvent.stop(e.originalEvent);

      if (probudMapu()) return;
      selectKraj(nazev, false, true);
    }
    mk.on('click', vyber);
    mk.on('keypress', function (e) {
      if (e.originalEvent && (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ')) vyber(e);
    });
    return mk;
  }

  function otevriShluk(s) {
    var z = map.getZoom();
    var b = L.latLngBounds(s.cleny.map(function (d) { return [d.lat, d.lng]; }));
    var cil = z + 2;
    if (b.isValid() && !b.getNorthEast().equals(b.getSouthWest())) {
      try { cil = map.getBoundsZoom(b, false, L.point(40, 40)); } catch (e) { cil = z + 2; }
    }

    cil = Math.max(z + 1, Math.min(16, Math.min(cil, z + 3)));
    map.setView(b.isValid() ? b.getCenter() : L.latLng(s.lat, s.lng), cil, { animate: true });
  }

  function renderDots(vis) {

    if (!dotLayer) return;
    prepocitejStupnici(vis);
    if (rezimBarvy === 'cena') resizeDots();
    dotLayer.clearLayers();
    shlukLayer.clearLayers();

    vis.forEach(function (d) { dotLayer.addLayer(markers[d._id]); });

    if (dotsLocked) {
      renderCenovky(null);
      lastSingles = vis; lastShluky = []; lastCleny = [];
      var podleKraje = {};
      for (var ki = 0; ki < vis.length; ki++) {
        var kd = vis[ki], kk = kd._gkraj || krajOf(kd);
        if (!kk) continue;
        if (!podleKraje[kk]) podleKraje[kk] = [];
        podleKraje[kk].push(kd);
      }

      var znacky = Object.keys(podleKraje).map(function (kn) {
        var cl = podleKraje[kn], sl = 0, sn = 0;
        for (var i = 0; i < cl.length; i++) { sl += cl[i].lat; sn += cl[i].lng; }
        return { kraj: kn, cleny: cl, lat: sl / cl.length, lng: sn / cl.length };
      });
      rozestrcKraje(znacky);
      znacky.forEach(function (z) {
        shlukLayer.addLayer(vyrobKrajovyShluk(z.kraj, z.cleny, z.lat, z.lng));
      });
      if (!map.hasLayer(shlukLayer)) shlukLayer.addTo(map);
      try {

        window.PK_SHLUKY = { krajove: true, shluky: Object.keys(podleKraje).map(function (kn) {
          var t = {};
          for (var q = 0; q < podleKraje[kn].length; q++) {
            var ty = podleKraje[kn][q].type; t[ty] = (t[ty] || 0) + 1;
          }
          return { kraj: kn, n: podleKraje[kn].length, typy: t }; }), samotne: [] };
      } catch (e) {}
      return;
    }

    var klikatelne = selectedKraj
      ? vis.filter(function (d) { return d._gkraj === selectedKraj; })
      : vis;
    var tPred = (window.performance && performance.now) ? performance.now() : 0;
    var v = shlukni(klikatelne);
    var tShluk = tPred ? performance.now() - tPred : -1;

    lastSingles = selectedKraj
      ? v.samotne.concat(vis.filter(function (d) { return d._gkraj !== selectedKraj; }))
      : v.samotne;
    lastShluky = v.shluky;

    var sCenovkou = renderCenovky(lastSingles, v.shluky);
    for (var qi = 0; qi < sCenovkou.length; qi++) {
      var mq = markers[sCenovkou[qi]._id];
      if (mq && dotLayer.hasLayer(mq)) dotLayer.removeLayer(mq);
    }
    lastCleny = [];
    for (var ci = 0; ci < v.shluky.length; ci++) {
      var cs = v.shluky[ci];
      for (var cj = 0; cj < cs.cleny.length; cj++) lastCleny.push({ d: cs.cleny[cj], s: cs });
    }

    for (var cq = 0; cq < lastCleny.length; cq++) {
      var mc = markers[lastCleny[cq].d._id];
      if (mc && dotLayer.hasLayer(mc)) dotLayer.removeLayer(mc);
    }
    v.shluky.forEach(function (s) { shlukLayer.addLayer(vyrobShluk(s)); });
    if (!map.hasLayer(shlukLayer)) shlukLayer.addTo(map);
    try {
      window.PK_SHLUKY = {
        shluky: v.shluky.map(function (x) { return { lat: x.lat, lng: x.lng, n: x.cleny.length }; }),

        samotne: v.samotne.map(function (x) { return { lat: x.lat, lng: x.lng }; }),

        ms: Math.round(tShluk * 10) / 10,
        vstupu: klikatelne.length,

        slouceno: v.slouceno,
        kol: v.kol,
        doslo: v.doslo
      };
    } catch (e) {}
  }

  var okruhBtn = document.getElementById('map-okruh');
  if (okruhBtn) okruhBtn.addEventListener('click', function () { otevriVyberMista(); });

  var vrstvyBtn = document.getElementById('map-vrstvy');
  var vrstvyPanel = document.getElementById('map-vrstvy-panel');
  var mapSheet = document.getElementById('map-sheet');
  var vrstvyRada = document.getElementById('map-vrstvy-rada');
  var vrstvyZive = {};
  var vrstvyNacteno = false;
  var VRSTVY_OD_ZOOMU = 10;

  function vrstvyViditelnost() {
    if (!vrstvyRada) return;
    vrstvyRada.hidden = map.getZoom() < VRSTVY_OD_ZOOMU;
  }

  function vrstvyPrepinac(zapis) {
    var def = zapis.def;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mv-v';
    b.setAttribute('data-id', def.id);
    b.setAttribute('aria-pressed', 'false');
    b.textContent = def.nazev;
    b.title = def.popis || '';
    b.addEventListener('click', function () {
      if (vrstvyZive[def.id]) {
        map.removeLayer(vrstvyZive[def.id]);
        delete vrstvyZive[def.id];
        b.classList.remove('on');
        b.setAttribute('aria-pressed', 'false');
      } else {
        var v = window.PK_VRSTVY.leafletVrstva(zapis, L);
        if (!v) return;
        v.addTo(map);

        if (v.setZIndex) v.setZIndex(2);
        vrstvyZive[def.id] = v;
        b.classList.add('on');
        b.setAttribute('aria-pressed', 'true');
      }
    });
    if (vrstvyPanel) vrstvyPanel.appendChild(b);
  }

  if (vrstvyBtn && vrstvyPanel && mapSheet) {

    document.addEventListener('click', function (e) {
      if (mapSheet.hidden) return;
      if (mapSheet.contains(e.target) || vrstvyBtn.contains(e.target)) return;
      mapSheet.hidden = true;
      vrstvyBtn.setAttribute('aria-expanded', 'false');
    });
    vrstvyBtn.addEventListener('click', function () {
      var otevreno = vrstvyBtn.getAttribute('aria-expanded') === 'true';
      vrstvyBtn.setAttribute('aria-expanded', otevreno ? 'false' : 'true');
      mapSheet.hidden = otevreno;
      if (!otevreno) nabidniZkouskuVrstev();
    });

    function nabidniZkouskuVrstev() {
      if (vrstvyNacteno || !vrstvyPanel || vrstvyPanel.firstChild) return;
      var z = document.createElement('button');
      z.type = 'button';
      z.className = 'mv-v mv-zkusit';
      z.textContent = 'Zkusit, které vrstvy jedou';
      z.addEventListener('click', nactiVrstvy);
      vrstvyPanel.appendChild(z);
    }

    function nactiVrstvy() {
      if (vrstvyNacteno) return;

      if (!window.PK_VRSTVY) {
        vrstvyPanel.textContent = 'Zkouším, které vrstvy odpovídají…';
        dotahniModul('vrstvy', 'PK_VRSTVY').then(nactiVrstvy, function () {
          vrstvyPanel.textContent = 'Vrstvy se nepodařilo načíst. Zkuste panel zavřít a otevřít znovu.';
        });
        return;
      }
      vrstvyNacteno = true;
      vrstvyPanel.textContent = 'Zkouším, které vrstvy odpovídají…';
      var s2 = map.getCenter();
      var prvni = true;
      window.PK_VRSTVY.pripravene({ lat: s2.lat, lng: s2.lng }, function (zapis) {
        if (prvni) { vrstvyPanel.textContent = ''; prvni = false; }
        vrstvyPrepinac(zapis);
      }).then(function (vse) {

        if (!vse || !vse.length) {
          vrstvyPanel.textContent = 'Vrstvy úřadů teď neodpovídají. Mapa i tak funguje.';
        }
      }).catch(function () {
        vrstvyPanel.textContent = 'Vrstvy úřadů teď neodpovídají. Mapa i tak funguje.';
      });
    }

    azBudeMapa(function () {
      map.on('zoomend', vrstvyViditelnost);
      vrstvyViditelnost();
    });
  }

  function updateMapView() {
    if (mapaCeka) { clearTimeout(mapaCeka); mapaCeka = 0; }

    if (!map) return;
    if (krajLayer && !map.hasLayer(krajLayer)) krajLayer.addTo(map);
    renderDots(lastVis);
    if (!map.hasLayer(dotLayer)) dotLayer.addTo(map);
    if (krajLayer) krajLayer.bringToBack();

    if (maska && map.hasLayer(maska)) maska.bringToBack();
  }

  var mapaCeka = 0;
  function mapaTed() {
    if (!mapaCeka) return;
    clearTimeout(mapaCeka);
    mapaCeka = 0;
    updateMapView();
  }
  function syncMarkers(visIds) {
    lastVis = visIds.map(function (id) { return DATA[id]; });
    refreshKrajTips(lastVis);
    if (!mapaCeka) mapaCeka = setTimeout(function () { mapaCeka = 0; updateMapView(); }, 0);
    if (typeof updateKrajHead === 'function') updateKrajHead();
  }

  var czBounds = null;
  function fitAllCZ() {
    if (!map) return;
    if (!czBounds) czBounds = L.latLngBounds(DATA.map(function (d) { return [d.lat, d.lng]; }));
    if (czBounds.isValid()) map.fitBounds(czBounds, { padding: [12, 12], maxZoom: 9 });
  }
  azBudeMapa(fitAllCZ);

  var selectedKraj = null;
  var nearMode = false, userPos = null, userMarker = null, nearCircle = null;
  var krajHintEl = document.getElementById('kraj-hint');
  var krajHeadEl = document.getElementById('kraj-head');
  var nearBtn = document.getElementById('map-near');

  function scrollToMap() {
    if (!holderEl) return;
    try {
      var hd = document.querySelector('header');
      var vys = hd ? hd.getBoundingClientRect().height : 0;
      var cil = holderEl.getBoundingClientRect().top + window.pageYOffset - vys - 10;
      window.scrollTo({ top: Math.max(0, cil) });
    } catch (e) {
      try { holderEl.scrollIntoView({ block: 'start' }); } catch (e2) {}
    }
  }

  if (nearBtn) nearBtn.addEventListener('click', function () { otevriVyberMista(); });

  function kmFromUser(d) {
    return userPos ? kmOd(userPos, d) : Infinity;
  }

  function styleSelectedKraj(layer) { layer.setStyle({ weight: 3, color: '#0F5C3B', fillColor: '#0F5C3B', fillOpacity: 0.07 }); layer.bringToFront(); }

  function styleKrajMimo() { return { color: 'rgba(30,38,66,0.16)', weight: 1, fill: true, fillColor: '#F4F2ED', fillOpacity: 0.42 }; }

  function prekresliKraje() {
    if (!krajLayer) return;
    krajLayer.eachLayer(function (l) {
      var k = l.feature && l.feature.properties && l.feature.properties.kraj;
      if (selectedKraj && k === selectedKraj) styleSelectedKraj(l);
      else l.setStyle(selectedKraj ? styleKrajMimo() : styleKraj(k));
    });
  }

  var dotsLocked = true;
  function lockDots(lock) {
    var zmena = dotsLocked !== lock;
    dotsLocked = lock;
    mapEl.classList.toggle('kraj-lock', lock);

    if (zmena && typeof renderDots === 'function' && lastVis) renderDots(lastVis);
  }
  var BACK_BTN = '<button class="kh-back" type="button" aria-label="Zpět"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg></button>';
  function updateKrajHead() {
    if (krajHeadEl) {
      if (okoliAktivni()) {

        var km = mojeMisto.km || 10;
        var vOkruhu = DATA.filter(function (d) { return kmOd(mojeMisto, d) <= km; }).length;

        var kde = mojeMisto.nazev ? ('Vaše okolí · ' + mojeMisto.nazev) : 'Vaše okolí';
        var sub = vOkruhu
          ? ('do ' + km + ' km · ' + vOkruhu + ' ' + plPozemek(vOkruhu))
          : ('do ' + km + ' km tu nic není — zkuste větší okruh');
        if (mojeMisto.pribl) sub += ' · poloha přibližná';
        krajHeadEl.innerHTML = BACK_BTN + '<div class="kh-txt"><b>' + esc(kde) + '</b><span>' + sub + '</span></div>';
        krajHeadEl.hidden = false;
        var b0 = krajHeadEl.querySelector('.kh-back');
        if (b0) { b0.setAttribute('aria-label', 'Zpět na celou ČR'); b0.addEventListener('click', vypniOkoli); }
      } else if (!selectedKraj) {
        krajHeadEl.hidden = true;
      } else {
        var o = krajCounts[selectedKraj];
        var n = o ? o.total : 0;

        var platiVeVypisu = krajProVypis === selectedKraj;
        var popis = n ? (n + ' ' + plPozemek(n)) : 'zatím žádné nabídky';
        krajHeadEl.innerHTML = BACK_BTN + '<div class="kh-txt"><b>' + krajTitul(selectedKraj) + '</b><span>'
          + popis + (n ? (platiVeVypisu ? ' · ve výpisu jen tenhle kraj' : ' · výpis zůstává celá ČR') : '') + '</span></div>'
          + (n ? '<button type="button" class="kh-uzsi" id="kh-uzsi">'
            + (platiVeVypisu ? 'Zpět na celou ČR ve výpisu' : 'Jen tenhle kraj ve výpisu') + '</button>' : '');
        krajHeadEl.hidden = false;
        var b1 = krajHeadEl.querySelector('.kh-back'); if (b1) b1.addEventListener('click', clearKraj);
        var bu = krajHeadEl.querySelector('#kh-uzsi');
        if (bu) bu.addEventListener('click', function (e) {
          e.stopPropagation();
          krajProVypis = platiVeVypisu ? null : selectedKraj;
          updateKrajHead();
          renderList();
        });
      }
    }

    if (krajHintEl) {
      var zoomTed = 7;
      try { zoomTed = map.getZoom(); } catch (e) {}
      krajHintEl.hidden = !!(selectedKraj || okoliAktivni() || zoomTed >= 9);

      var hintP = document.getElementById('kraj-hint-p');
      if (hintP && !krajHintEl.hidden) {
        var vid = (typeof lastVis !== 'undefined' && lastVis) ? lastVis : [];
        var kraju = {}, kolik = 0;
        for (var hi = 0; hi < vid.length; hi++) {
          var hk = vid[hi]._gkraj || krajOf(vid[hi]);
          if (hk && !kraju[hk]) { kraju[hk] = 1; kolik++; }
        }
        var F = window.PKFeed;
        var tvarN = (F && F.mnozne) ? F.mnozne(vid.length, ['nabídka', 'nabídky', 'nabídek']) : 'nabídek';
        var tvarK = (F && F.mnozne) ? F.mnozne(kolik, ['kraji', 'krajích', 'krajích']) : 'krajích';
        hintP.textContent = vid.length
          ? fmt(vid.length) + ' ' + tvarN + (kolik ? ' v ' + kolik + ' ' + tvarK : '')
          : 'Tomuhle hledání nic neodpovídá';
      }
    }
  }
  function clearNear() {
    if (!nearMode) return;
    nearMode = false;
    if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
    if (nearCircle) { map.removeLayer(nearCircle); nearCircle = null; }
    if (nearBtn) nearBtn.classList.remove('on');
  }

  var krajProVypis = null;
  function selectKraj(k, skipFit, jenMapa) {
    if (selectedKraj === k && !nearMode && (jenMapa ? !krajProVypis : krajProVypis === k)) return;
    clearNear();
    selectedKraj = k;
    krajProVypis = jenMapa ? null : k;
    prekresliKraje();
    resizeDots();
    var layer = krajByName[k];
    if (layer) {

      if (!skipFit) map.fitBounds(layer.getBounds(), { maxZoom: 11, padding: [20, 20] });
    }
    setPan(true);
    lockDots(false);
    updateKrajHead();
    renderList();
  }
  function clearKraj() {
    selectedKraj = null;
    krajProVypis = null;
    var wasNear = nearMode;
    clearNear();
    if (wasNear) { sortMode = 'demand'; if (sortEl) sortEl.value = 'demand'; }
    prekresliKraje();
    resizeDots();
    zrusVyberNaMape();
    lockDots(true);
    setPan(false);
    fitAllCZ();
    updateKrajHead();
    renderList();
  }

  function ukazSeznam() {
    var prep = document.querySelector('.mv-toggle .mvt-btn[data-mv="seznam"]');
    if (prep && prep.offsetParent !== null) prep.click();
    var cil = document.querySelector('.map-side') || document.getElementById('opp-list');
    if (!cil) return;
    setTimeout(function () {
      try {
        var hd = document.querySelector('header');
        var vys = hd ? hd.getBoundingClientRect().height : 0;
        window.scrollTo({ top: Math.max(0, cil.getBoundingClientRect().top + window.pageYOffset - vys - 10) });
      } catch (e) {}
    }, 90);
  }
  function enterNearAt(pos, approx, nazev, cil) {
    userPos = { lat: pos.lat, lng: pos.lng };
    var km = (mojeMisto && mojeMisto.km) || 10;

    var mistoUlozeno = ulozMisto({ lat: pos.lat, lng: pos.lng, km: km,
      nazev: nazev || najdiNazevMista(pos.lat, pos.lng), pribl: !!approx });
    okoliZap = true;
    selectedKraj = null;
    krajFiltr = 'all';
    prekresliKraje();
    resizeDots();
    nearMode = true;
    if (userMarker) map.removeLayer(userMarker);
    userMarker = L.marker([userPos.lat, userPos.lng], { icon: L.divIcon({ className: 'pk-me-wrap' + (approx ? ' approx' : ''), html: '<span class="pk-me"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000, interactive: false }).addTo(map);
    vykresliMistoNaMape();
    lockDots(false);
    setPan(true);
    if (nearBtn) nearBtn.classList.add('on');
    sortMode = 'near';
    if (sortEl) sortEl.value = 'near';
    ramujMisto();
    if (cil === 'seznam') ukazSeznam();
    else if (typeof scrollToMap === 'function') scrollToMap();
    updateKrajHead();
    renderList();

    if (cil !== 'seznam') setTimeout(function () {
      var odznak = document.querySelector('#ms-chipy .msch[data-okoli]');
      if (odznak) { try { odznak.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }, 420);

    if (!mistoUlozeno) { hlasNeulozeneMisto('Vybrané okolí'); return; }
    var kolik = DATA.filter(function (d) { return kmOd(mojeMisto, d) <= km; }).length;
    showToast(kolik
      ? ('V okolí do ' + km + ' km ' + (kolik === 1 ? 'je 1 pozemek' : (kolik >= 2 && kolik <= 4 ? 'jsou ' + kolik + ' pozemky' : 'je ' + kolik + ' pozemků')) + '.')
      : ('Do ' + km + ' km tu zatím nic není — zkuste větší okruh.'));
  }

  function vypniOkoli() {
    okoliZap = false;
    nearMode = false;
    if (nearBtn) nearBtn.classList.remove('on');
    if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
    sortMode = 'demand';
    if (sortEl) sortEl.value = 'demand';
    vykresliMistoNaMape();
    updateKrajHead();
    renderList();
  }

  function normTxt(s) { return HL.norm(s); }
  function geocodeTownLocal(q) {
    var n = normTxt(q); if (n.length < 2) return null;
    var m = HL.misto ? HL.misto(DATA, q) : null;
    if (m) return { lat: m.lat, lng: m.lng };
    for (var kn in KRAJE) { if (normTxt(kn).indexOf(n) >= 0) return { lat: KRAJE[kn].c[0], lng: KRAJE[kn].c[1] }; }
    return null;
  }

  var LOC_PIN = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>';

  function otevriVyberMista(nast) {
    nast = nast || {};
    var start = nast.start || (mojeMisto && isFinite(mojeMisto.lat) ? mojeMisto : null);
    var km = (mojeMisto && mojeMisto.km) || 10;
    var zoomStart = 11;

    if (!start && selectedKraj) {
      try {
        var mc = map.getCenter();
        start = { lat: mc.lat, lng: mc.lng };
        zoomStart = Math.max(map.getZoom(), 9);
      } catch (e) { start = null; }
    }
    if (!start) { start = { lat: 49.82, lng: 15.47 }; zoomStart = 7; }

    var vybranoMisto = !!(nast.start || (mojeMisto && isFinite(mojeMisto.lat)));

    var ov = document.createElement('div');
    ov.className = 'vm-ov';
    ov.innerHTML =
      '<div class="vm-panel" role="dialog" aria-modal="true" aria-label="Vyberte místo, jehož okolí chcete sledovat">' +
        '<div class="vm-hlava">' +
          '<b>Vyberte své okolí' +
            (nast.duvod ? '<span class="vm-duvod">' + esc(nast.duvod) + '</span>' : '') +
          '</b>' +
          '<button class="vm-x" type="button" aria-label="Zavřít"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></button>' +
        '</div>' +

        '<div class="vm-hledani">' +
          '<label class="vm-pole">' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-lupa"/></svg>' +
            '<span class="visually-hidden">Napište obec nebo okres</span>' +
            '<input type="search" id="vm-q" autocomplete="off" enterkeyhint="search"' +
              ' placeholder="Napište obec nebo okres" role="combobox"' +
              ' aria-expanded="false" aria-controls="vm-navrhy" aria-autocomplete="list">' +
          '</label>' +
          '<button class="vm-gps" id="vm-gps" type="button">' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zamerit"/></svg>' +
            '<span>Moje poloha</span></button>' +
          '<ul class="vm-navrhy" id="vm-navrhy" role="listbox" hidden></ul>' +
        '</div>' +

        '<div class="vm-mapa-obal">' +
          '<div class="vm-mapa" id="vm-mapa"></div>' +

          '<button class="vm-zpet" id="vm-zpet" type="button" hidden>' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-lupa-plus"/></svg>' +
            'Ukázat okruh</button>' +
        '</div>' +
        '<div class="vm-pata">' +
          '<fieldset class="vm-okruh"><legend>Okruh od vybraného místa</legend>' +
            '<span class="vm-okruh-p" aria-hidden="true">Okruh</span>' +
            [2, 5, 10, 20, 50].map(function (v) {

              return '<label class="vm-km"><input type="radio" name="vm-km" value="' + v + '"' +
                (v === km ? ' checked' : '') + '><span>' + v + ' km</span>' +
                '<b class="vm-km-n" data-km="' + v + '" aria-hidden="true"></b></label>';
            }).join('') +
          '</fieldset>' +
          '<div class="vm-pocet" id="vm-pocet" aria-live="polite"></div>' +

          '<button class="vm-ok" type="button" id="vm-ok">Zobrazit nabídky</button>' +
        '</div>' +
      '</div>';

    var vmOtvirac = otviracZapamatuj();
    document.body.appendChild(ov);
    document.body.classList.add('vm-otevreno');

    var vmPrvni = ov.querySelector('.vm-x');

    if (vmPrvni) { try { vmPrvni.focus(); } catch (e) {} }
    var vmOziveno = false;
    ov.addEventListener('click', function (e) {
      if (vmOziveno) return;
      var naKrizek = e.target === ov
        || (e.target.closest && e.target.closest('.vm-x'));
      if (!naKrizek) return;
      try { ov.remove(); } catch (e2) {}
      document.body.classList.remove('vm-otevreno');
      try { if (vmOtvirac && vmOtvirac.focus) vmOtvirac.focus(); } catch (e3) {}
    }, true);

    function postavMapu() {
    if (!ov.parentNode) return;
    vmOziveno = true;
    zamkniTab(ov);

    var m = L.map(ov.querySelector('#vm-mapa'), {
      zoomControl: false, attributionControl: false, preferCanvas: true,
      zoomSnap: 0.25, zoomDelta: 1,
    }).setView([start.lat, start.lng], zoomStart);
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Přiblížit', zoomOutTitle: 'Oddálit' }).addTo(m);

    try { window.PK_VM_MAPA = m; } catch (e) {}

    m.on('resize', function (e) {
      if (!e || !e.oldSize || !e.newSize) return;
      var dx = Math.round(e.oldSize.x / 2) - Math.round(e.newSize.x / 2);
      var dy = Math.round(e.oldSize.y / 2) - Math.round(e.newSize.y / 2);
      if (dx || dy) m.panBy([dx, dy], { animate: false });
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      subdomains: 'abc', maxZoom: 18, className: 'pk-basemap'
    }).addTo(m);

    if (KRAJE_GEOM) {
      L.geoJSON({ type: 'FeatureCollection', features: Object.keys(KRAJE_GEOM).map(function (k) {
        return { type: 'Feature', properties: { kraj: k }, geometry: KRAJE_GEOM[k] };
      }) }, { interactive: false, renderer: L.svg(),
        style: function () { return { color: '#0F5C3B', weight: 1, opacity: 0.38, fill: false }; } }).addTo(m);
    }

    var vrstvaTecek = L.layerGroup().addTo(m);
    DATA.forEach(function (d) {
      if (!isFinite(d.lat) || !isFinite(d.lng)) return;
      if (!visibleBezOkoli(d)) return;

      vrstvaTecek.addLayer(L.circleMarker([d.lat, d.lng], {
        radius: 2.2, weight: 0, fillColor: '#2F6B4F',
        fillOpacity: 0.4, interactive: false
      }));
    });

    var kruh = L.circle([start.lat, start.lng], {
      radius: km * 1000, renderer: L.svg(), color: barvaOkruhu(), weight: 3, opacity: 1,
      dashArray: '9 6', fillColor: barvaOkruhu(), fillOpacity: 0.1, interactive: false
    }).addTo(m);

    var vybraneMisto = { lat: start.lat, lng: start.lng };

    var VM_PIN = '<svg viewBox="-14 -36 28 38" width="28" height="38" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +

      '<path d="M0 0C-7 -12 -12 -18 -12 -25 A12 12 0 1 1 12 -25 C12 -18 7 -12 0 0Z" fill="' + barvaOkruhu() + '"' +
      ' stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><circle cx="0" cy="-25" r="4.6" fill="#fff"/></svg>';
    var znacka = L.marker([start.lat, start.lng], {

      draggable: true, autoPan: false,
      keyboard: false, zIndexOffset: 800,
      icon: L.divIcon({ className: 'vm-znacka', html: '<span>' + VM_PIN + '</span>', iconSize: [28, 38], iconAnchor: [14, 38] })
    }).addTo(m);

    var meritko = L.polyline([[start.lat, start.lng], [start.lat, start.lng]], {
      renderer: L.svg(), color: '#8A5512', weight: 2.5, opacity: 0.95, interactive: false
    }).addTo(m);
    var stitek = L.marker([start.lat, start.lng], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'vm-meritko', html: '<span></span>', iconSize: [0, 0] })
    }).addTo(m);
    function vykresliMeritko(c, k) {

      var dLng = k / (111.320 * Math.cos(c.lat * Math.PI / 180));
      meritko.setLatLngs([[c.lat, c.lng], [c.lat, c.lng + dLng]]);

      usadStitek(c, k);
    }

    var REZERVA_STITKU = 12;
    function usadStitek(c, k) {
      var el = stitek.getElement();
      var dLng = k / (111.320 * Math.cos(c.lat * Math.PI / 180));
      var kraj = L.latLng(c.lat, c.lng + dLng);
      var dovnitr = false;
      try {
        var sirka = (el && el.firstChild && el.firstChild.offsetWidth) || 54;
        var velikost = m.getSize();
        var bod = m.latLngToContainerPoint(kraj);
        var konec = bod.x + 9 + sirka + REZERVA_STITKU;
        if (konec > velikost.x) {
          dovnitr = true;
          bod = L.point(Math.min(bod.x, velikost.x - REZERVA_STITKU), bod.y);
          kraj = m.containerPointToLatLng(bod);
        }
      } catch (e) {}
      stitek.setLatLng(kraj);
      if (el) {
        el.firstChild.textContent = k + '\u00a0km';
        el.classList.toggle('vm-meritko-dovnitr', dovnitr);
      }
    }

    function hlidejVidet() {
      var btn = ov.querySelector('#vm-zpet');
      var el = stitek.getElement();
      if (!vybranoMisto) {
        if (btn) btn.hidden = true;
        if (el) el.style.visibility = 'hidden';
        return;
      }
      var c = stred();
      if (btn) btn.hidden = okruhSeVejde(c.lat, c.lng);

      var tecka = okruhJeTecka(c.lat, c.lng);
      if (el) el.style.visibility = tecka ? 'hidden' : '';

      if (!tecka) usadStitek(c, parseInt(kmSel.value, 10) || 10);

      kruh.setStyle(tecka ? { opacity: 0, fillOpacity: 0 } : { opacity: 1, fillOpacity: 0.12 });
      meritko.setStyle({ opacity: tecka ? 0 : 0.95 });
    }

    var pocetEl = ov.querySelector('#vm-pocet');

    var kmVstupy = [].slice.call(ov.querySelectorAll('input[name="vm-km"]'));
    var kmSel = {
      get value() {
        for (var i = 0; i < kmVstupy.length; i++) if (kmVstupy[i].checked) return kmVstupy[i].value;
        return '10';
      }
    };
    function stred() { return { lat: vybraneMisto.lat, lng: vybraneMisto.lng }; }
    function nastavMisto(lat, lng) {
      vybraneMisto = { lat: lat, lng: lng };
      znacka.setLatLng([lat, lng]);
    }

    function ramecOkruhu(lat, lng, volnost) {
      var k = parseInt(kmSel.value, 10) || 10;

      return L.latLng(lat, lng).toBounds(k * 2000 * 1.35 * (volnost || 1));
    }
    function jdiNa(lat, lng, animovat, volnost) {
      m.fitBounds(ramecOkruhu(lat, lng, volnost), { animate: animovat !== false });
    }

    var qEl = ov.querySelector('#vm-q');
    var navrhyEl = ov.querySelector('#vm-navrhy');
    var gpsEl = ov.querySelector('#vm-gps');
    var navrhy = [];
    var kurzor = -1;

    function mistaZDat() {
      var mapa = Object.create(null);
      for (var i = 0; i < DATA.length; i++) {
        var d = DATA[i];
        if (!d || !isFinite(d.lat) || !isFinite(d.lng) || !d.place) continue;
        var k = d.place + '|' + (d.okres || '');
        if (!mapa[k]) mapa[k] = { misto: d.place, okres: d.okres || '', pocet: 0, lat: [], lng: [] };
        mapa[k].pocet++;
        mapa[k].lat.push(d.lat); mapa[k].lng.push(d.lng);
      }

      return Object.keys(mapa).map(function (k) {
        var x = mapa[k];
        x.lat.sort(function (a, b) { return a - b; });
        x.lng.sort(function (a, b) { return a - b; });
        var p = (x.lat.length - 1) / 2;
        var lo = Math.floor(p), hi = Math.ceil(p);
        return { misto: x.misto, okres: x.okres, pocet: x.pocet,
                 lat: (x.lat[lo] + x.lat[hi]) / 2, lng: (x.lng[lo] + x.lng[hi]) / 2 };
      });
    }
    var MISTA = mistaZDat();

    function schovejNavrhy() {
      navrhy = []; kurzor = -1;
      navrhyEl.hidden = true; navrhyEl.innerHTML = '';
      qEl.setAttribute('aria-expanded', 'false');
    }

    function ukazNavrhy(text) {
      var n = String(text || '').trim();
      if (n.length < 2) return schovejNavrhy();
      var hledane = HL.norm(n);
      navrhy = MISTA.filter(function (x) {
        return HL.norm(x.misto).indexOf(hledane) === 0
            || HL.norm(x.misto + ' ' + x.okres).indexOf(hledane) >= 0;
      })

        .sort(function (a, b) { return b.pocet - a.pocet; })
        .slice(0, 5);

      var presne = navrhy.some(function (x) { return HL.norm(x.misto) === hledane; });
      if (n.length >= 3 && !presne) navrhy.push({ jinde: true, misto: n, pocet: 0 });
      if (!navrhy.length) return schovejNavrhy();
      navrhyEl.innerHTML = navrhy.map(function (x, i) {
        if (x.jinde) {
          return '<li role="option" id="vm-n' + i + '" aria-selected="false"' +
            ' class="vm-jinde"><b>Najít „' + esc(x.misto) + '" na mapě</b> ' +
            '<span>obec bez nabídek</span></li>';
        }

        return '<li role="option" id="vm-n' + i + '" aria-selected="false">' +
          '<b>' + esc(x.misto) + '</b> ' +
          (x.okres ? '<span>okres ' + esc(x.okres) + '</span> ' : '') +
          '<i>' + x.pocet + '</i></li>';
      }).join('');
      navrhyEl.hidden = false;
      qEl.setAttribute('aria-expanded', 'true');
      kurzor = -1;
    }

    var nazevMista = null;
    var hledaJinde = false;

    function najdiJinde(nazev, radek) {
      if (hledaJinde) return;
      hledaJinde = true;
      if (radek) { radek.setAttribute('aria-busy', 'true'); radek.innerHTML = '<b>Hledám „' + esc(nazev) + '"…</b>'; }
      var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=cz&q='
        + encodeURIComponent(nazev + ', Česko');
      var dost = setTimeout(function () { selhalo('Hledání trvá dlouho — zkuste to znovu.'); }, 9000);
      function selhalo(hlaska) {
        if (!hledaJinde) return;
        clearTimeout(dost); hledaJinde = false;
        if (radek) { radek.removeAttribute('aria-busy'); radek.innerHTML = '<b>' + esc(hlaska) + '</b>'; }
      }
      fetch(url, { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (a) {
          if (!hledaJinde) return;
          var t = a && a.length ? a[0] : null;
          var la = t ? parseFloat(t.lat) : NaN, ln = t ? parseFloat(t.lon) : NaN;
          if (!isFinite(la) || !isFinite(ln)) return selhalo('Obec „' + nazev + '" se nenašla.');
          clearTimeout(dost); hledaJinde = false;
          qEl.value = nazev;
          schovejNavrhy();
          nazevMista = nazev;
          vybranoMisto = true;
          nastavMisto(la, ln);
          jdiNa(la, ln);
          prepocti();
          try { qEl.blur(); } catch (e) {}
        })
        .catch(function () { selhalo('Hledání se nepovedlo — zkuste to znovu.'); });
    }

    function vyberNavrh(i) {
      var x = navrhy[i];
      if (!x) return;
      if (x.jinde) return najdiJinde(x.misto, navrhyEl.children[i] || null);
      var souradnice = { lat: x.lat, lng: x.lng };
      if (!isFinite(souradnice.lat) || !isFinite(souradnice.lng)) return;
      qEl.value = x.misto;
      schovejNavrhy();
      nazevMista = x.misto;
      vybranoMisto = true;
      nastavMisto(souradnice.lat, souradnice.lng);
      jdiNa(souradnice.lat, souradnice.lng);
      prepocti();

      try { qEl.blur(); } catch (e) {}
    }

    qEl.addEventListener('input', function () { ukazNavrhy(qEl.value); });
    qEl.addEventListener('keydown', function (e) {
      if (navrhyEl.hidden) {
        if (e.key === 'Enter') { e.preventDefault(); ukazNavrhy(qEl.value); }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        kurzor += (e.key === 'ArrowDown' ? 1 : -1);
        if (kurzor < 0) kurzor = navrhy.length - 1;
        if (kurzor >= navrhy.length) kurzor = 0;
        [].forEach.call(navrhyEl.children, function (li, i) {
          li.setAttribute('aria-selected', String(i === kurzor));
        });
        qEl.setAttribute('aria-activedescendant', 'vm-n' + kurzor);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        vyberNavrh(kurzor >= 0 ? kurzor : 0);
      } else if (e.key === 'Escape') {
        schovejNavrhy();
      }
    });
    navrhyEl.addEventListener('click', function (e) {
      var li = e.target.closest ? e.target.closest('li') : null;
      if (!li) return;
      vyberNavrh([].indexOf.call(navrhyEl.children, li));
    });

    gpsEl.addEventListener('click', function () {
      if (!navigator.geolocation) return;

      gpsEl.disabled = true; gpsEl.setAttribute('aria-busy', 'true');
      navigator.geolocation.getCurrentPosition(function (p) {
        gpsEl.disabled = false; gpsEl.removeAttribute('aria-busy');
        vybranoMisto = true;
        nazevMista = null;
        nastavMisto(p.coords.latitude, p.coords.longitude);
        jdiNa(p.coords.latitude, p.coords.longitude);
        prepocti();
      }, function (err) {
        gpsEl.disabled = false; gpsEl.removeAttribute('aria-busy');

        if (pocetEl) {
          pocetEl.textContent = (err && err.code === 1)
            ? 'Polohu prohlížeč nedal — je zakázaná. Napište obec, nebo klepněte na mapu.'
            : 'Polohu teď nejde zjistit. Napište obec, nebo klepněte na mapu.';
        }
        try { qEl.focus(); } catch (e) {}
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });

    var NEJMENSI_OKRUH_PX = 28;

    function okruhPx(lat, lng) {
      try {
        var k = parseInt(kmSel.value, 10) || 10;
        var hranice = L.latLng(lat, lng).toBounds(k * 2000);
        var stredPx = m.latLngToContainerPoint(L.latLng(lat, lng));
        var krajPx = m.latLngToContainerPoint(L.latLng(lat, hranice.getEast()));
        return Math.abs(krajPx.x - stredPx.x) * 2;
      } catch (e) { return 0; }
    }
    function okruhPresahuje(lat, lng) {
      try {
        var k = parseInt(kmSel.value, 10) || 10;
        return !m.getBounds().contains(L.latLng(lat, lng).toBounds(k * 2000));
      } catch (e) { return true; }
    }
    function okruhJeTecka(lat, lng) { return okruhPx(lat, lng) < NEJMENSI_OKRUH_PX; }
    function okruhSeVejde(lat, lng) {
      return !okruhPresahuje(lat, lng) && !okruhJeTecka(lat, lng);
    }
    function prepocti() {
      var k = parseInt(kmSel.value, 10) || 10;
      var c = stred();
      kruh.setLatLng([c.lat, c.lng]); kruh.setRadius(k * 1000);
      vykresliMeritko(c, k);

      var meze = kmVstupy.map(function (r) { return parseInt(r.value, 10) || 0; })
        .filter(function (m) { return m > 0; }).sort(function (a2, b2) { return a2 - b2; });
      var n = 0, podle = {}, poOkruzich = {};
      for (var mi = 0; mi < meze.length; mi++) poOkruzich[meze[mi]] = 0;
      for (var i = 0; i < DATA.length; i++) {
        var dd = DATA[i];
        if (!visibleBezOkoli(dd)) continue;
        var vzd = kmOd(c, dd);
        if (vzd <= k) { n++; podle[dd.type] = (podle[dd.type] || 0) + 1; }
        for (var j = 0; j < meze.length; j++) if (vzd <= meze[j]) poOkruzich[meze[j]]++;
      }
      hlidejVidet();

      kmVstupy.forEach(function (r) {
        var b2 = r.parentNode && r.parentNode.querySelector('.vm-km-n');
        if (!b2) return;
        var kk = parseInt(r.value, 10) || 0;
        b2.textContent = vybranoMisto ? String(poOkruzich[kk] || 0) : '';
      });
      var obec = nazevMista || najdiNazevMista(c.lat, c.lng);
      var okEl = ov.querySelector('#vm-ok');

      if (!vybranoMisto) {

        pocetEl.innerHTML = '<span class="vm-napred">Ukažte místo na mapě.</span>';
        if (okEl) { okEl.disabled = true; okEl.setAttribute('aria-disabled', 'true'); }
        return;
      }
      if (okEl) { okEl.disabled = false; okEl.removeAttribute('aria-disabled'); }

      if (okEl) okEl.classList.toggle('vm-ok-tise', n === 0);

      var rozpad = ['drazba', 'exekuce', 'obec', 'majitel', 'sale']
        .filter(function (t) { return podle[t]; })
        .map(function (t) {
          return '<span class="vm-dr"><i class="vm-tecka" style="background:' +
            (TYPE[t] ? TYPE[t].color : '#4361B8') + '"></i>' + podle[t] + ' ' +
            esc((TYPE[t] ? TYPE[t].label : t).toLowerCase()) + '</span>';
        }).join('');

      var rada = '';
      if (!n) {
        var vetsi = null;
        for (var q = 0; q < meze.length; q++) {
          if (meze[q] > k && poOkruzich[meze[q]] > 0) { vetsi = meze[q]; break; }
        }
        if (vetsi) {
          var pn = poOkruzich[vetsi];

          rada = '<span class="vm-rada"><button type="button" class="vm-vetsi" data-km="' + vetsi + '">' +
            'Zkusit ' + vetsi + ' km — ' + (pn >= 2 && pn <= 4 ? 'jsou tam ' : 'je tam ') +
            pn + ' ' + plPozemek(pn) + '</button></span>';
        } else {
          rada = '<span class="vm-rada">Tady není nic ani v nejširším okruhu — zkuste jiné místo.</span>';
        }
      }
      pocetEl.innerHTML = '<span class="vm-hlavni"><b>' + n + ' ' + plPozemek(n) + '</b>' +
        ' v okruhu ' + k + '\u00a0km' +
        (obec ? ' <span class="vm-obec">u obce ' + esc(obec) + '</span>' : '') + '</span>' + rada +
        (rozpad ? '<span class="vm-rozpad">' + rozpad + '</span>' : '');
    }

    if (typeof ResizeObserver === 'function') {
      try {
        var pata = ov.querySelector('.vm-pata');
        if (pata) new ResizeObserver(function () {
          try { m.invalidateSize({ pan: false }); prepocti(); } catch (e) {}
        }).observe(pata);
      } catch (e) {}
    }

    m.on('zoomend', hlidejVidet);

    m.on('moveend', hlidejVidet);
    ov.querySelector('#vm-zpet').addEventListener('click', function () {
      if (!vybranoMisto) return;
      var c = stred();
      jdiNa(c.lat, c.lng, true);
      hlidejVidet();
    });

    var poslednihoPrepoctu = 0;
    znacka.on('dragstart', function () { vybranoMisto = true; nazevMista = null; });
    znacka.on('drag', function (e) {
      var pos = e.target.getLatLng();
      vybraneMisto = { lat: pos.lat, lng: pos.lng };
      var ted = Date.now();
      if (ted - poslednihoPrepoctu < 120) {
        kruh.setLatLng(pos);
        vykresliMeritko(vybraneMisto, parseInt(kmSel.value, 10) || 10);
        return;
      }
      poslednihoPrepoctu = ted;
      prepocti();
    });

    znacka.on('dragend', function () {
      poslednihoPrepoctu = 0;
      vybraneMisto = znacka.getLatLng();
      prepocti();
      hlidejVidet();
    });
    m.on('click', function (e) {
      vybranoMisto = true;
      nazevMista = null;
      nastavMisto(e.latlng.lat, e.latlng.lng);
      prepocti();

      if (!okruhSeVejde(e.latlng.lat, e.latlng.lng)) jdiNa(e.latlng.lat, e.latlng.lng, false, 3);
    });

    pocetEl.addEventListener('click', function (e) {
      var b4 = e.target && e.target.closest ? e.target.closest('.vm-vetsi') : null;
      if (!b4) return;
      var v = b4.getAttribute('data-km');
      kmVstupy.forEach(function (r) { r.checked = (r.value === v); });
      prepocti();
    });
    kmVstupy.forEach(function (r) {
      r.addEventListener('change', function () {
        prepocti();

        if (!vybranoMisto) return;
        var c = stred();
        if (okruhJeTecka(c.lat, c.lng)) {
          jdiNa(c.lat, c.lng, true);
          hlidejVidet();
        }
      });
    });
    prepocti();

    setTimeout(function () {
      m.invalidateSize();
      if (nast.start || (mojeMisto && isFinite(mojeMisto.lat))) {
        nastavMisto(start.lat, start.lng);
        jdiNa(start.lat, start.lng, false);
      }
      prepocti();
    }, 60);

    var potvrzeno = false;
    function naKlavesu(e) { if (e.key === 'Escape') zavri(); }
    function zavri(zHistorie) {
      if (!ov.parentNode) return;
      if (!zHistorie) { vrstvaZavrena('misto'); return; }
      try { m.remove(); } catch (e) {}
      try { window.PK_VM_MAPA = null; } catch (e) {}
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      document.body.classList.remove('vm-otevreno');
      document.removeEventListener('keydown', naKlavesu);

      if (!potvrzeno && typeof nast.zruseno === 'function') nast.zruseno();
      otviracZamer(vmOtvirac);
    }
    document.addEventListener('keydown', naKlavesu);

    ov.querySelector('.vm-x').addEventListener('click', function () { zavri(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) zavri(); });
    vrstvaOtevrena('misto', function () { zavri(true); });
    ov.querySelector('#vm-ok').addEventListener('click', function () {
      potvrzeno = true;
      var c = stred();
      var k = parseInt(kmSel.value, 10) || 10;
      if (mojeMisto) mojeMisto.km = k; else mojeMisto = { km: k };
      zavri();
      enterNearAt({ lat: c.lat, lng: c.lng }, false, null, 'seznam');
    });
    }

    requestAnimationFrame(function () { requestAnimationFrame(postavMapu); });

  }

  function showLocModal(err) {

    var ov = document.createElement('div'); ov.className = 'loc-ov';
    ov.innerHTML =
      '<div class="loc-card" role="dialog" aria-modal="true" aria-label="Kde hledat">' +
        '<button class="loc-x" type="button" aria-label="Zavřít"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></button>' +
        '<div class="loc-ic">' + LOC_PIN + '</div>' +
        '<h3>Kde hledat?</h3>' +
        '<div class="loc-pole">' +
          '<input type="text" id="loc-town" class="loc-input" inputmode="text" autocomplete="off" autocapitalize="words" ' +
            'placeholder="Napište obec (např. Kolín)">' +
          '<div id="loc-err" class="loc-err" hidden></div>' +
        '</div>' +
        '<div class="loc-btns">' +
          '<button class="loc-btn primary" type="button" data-loc="find">Najít pozemky</button>' +
          '<button class="loc-btn ghost" type="button" data-loc="retry">Použít mou polohu</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    function close(zHistorie) {
      if (!ov.parentNode) return;
      if (!zHistorie) { vrstvaZavrena('kde-hledat'); return; }
      ov.parentNode.removeChild(ov);
    }
    vrstvaOtevrena('kde-hledat', function () { close(true); });
    var inp = ov.querySelector('#loc-town');
    var errEl = ov.querySelector('#loc-err');
    function submitTown() {
      var q = inp ? inp.value.trim() : '';
      if (q.length < 2) { if (errEl) { errEl.textContent = 'Napište prosím obec (aspoň 2 písmena).'; errEl.hidden = false; } return; }
      var pos = geocodeTownLocal(q);
      if (!pos) { if (errEl) { errEl.textContent = 'Obec „' + q + '" jsme nenašli. Zkuste blízké větší město nebo okres.'; errEl.hidden = false; } return; }
      close(); scrollToMap(); enterNearAt({ lat: pos.lat, lng: pos.lng }, true);
    }

    var retryBtn = ov.querySelector('[data-loc="retry"]');
    function tryGeoInline() {
      if (!navigator.geolocation) { if (errEl) { errEl.textContent = 'Tento prohlížeč neumí polohu — napište obec výše.'; errEl.hidden = false; } return; }
      if (errEl) errEl.hidden = true;
      if (retryBtn) { retryBtn.textContent = 'Zjišťuji polohu…'; retryBtn.disabled = true; retryBtn.setAttribute('aria-busy', 'true'); }
      navigator.geolocation.getCurrentPosition(function (pos) {
        close(); scrollToMap(); enterNearAt({ lat: pos.coords.latitude, lng: pos.coords.longitude }, false);
      }, function (er) {
        if (retryBtn) { retryBtn.textContent = 'Použít mou polohu'; retryBtn.disabled = false; retryBtn.removeAttribute('aria-busy'); }
        if (errEl) {
          errEl.textContent = (er && er.code === 1)
            ? 'Poloha je u tohoto webu vypnutá. Napište prosím obec výše 👆'
            : 'Polohu se teď nepodařilo zjistit. Napište prosím obec výše 👆';
          errEl.hidden = false;
        }
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
    }
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('.loc-x')) { close(); return; }
      var b = e.target.closest('[data-loc]'); if (!b) return;
      var act = b.getAttribute('data-loc');
      if (act === 'retry') { tryGeoInline(); return; }
      if (act === 'find') { submitTown(); return; }
    });
    if (inp) {
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); submitTown(); } });
    }
  }

  function fallbackNear(err, nast) {
    nast = nast || {};
    if (typeof L !== 'undefined' && L.map) {
      otevriVyberMista({
        duvod: nast.duvod || 'Polohu se nepodařilo zjistit — ukažte ji na mapě.',
        zruseno: nast.zruseno,
      });
    } else {
      showLocModal(err);
      if (typeof nast.zruseno === 'function') nast.zruseno();
    }
  }

  var cekamNaPolohu = false;
  function stavTlacitka(ceka) {
    cekamNaPolohu = ceka;
    if (!nearBtn) return;
    if (ceka) {
      if (!nearBtn._puvodni) nearBtn._puvodni = nearBtn.innerHTML;
      nearBtn.innerHTML = '<span class="mnb-ceka" aria-hidden="true"></span>Zjišťuji polohu…';
      nearBtn.disabled = true;
      nearBtn.setAttribute('aria-busy', 'true');
    } else {
      if (nearBtn._puvodni) nearBtn.innerHTML = nearBtn._puvodni;
      nearBtn.disabled = false;
      nearBtn.removeAttribute('aria-busy');
    }
  }
  function askGeo(nast) {
    nast = nast || {};
    if (cekamNaPolohu) return;
    stavTlacitka(true);
    var hotovo = false;
    function uspech(pos) {
      if (hotovo) return; hotovo = true;
      stavTlacitka(false);
      enterNearAt({ lat: pos.coords.latitude, lng: pos.coords.longitude }, false);
    }
    function selhalo(err) {
      if (hotovo) return; hotovo = true;
      stavTlacitka(false);
      fallbackNear(err, nast);
    }
    navigator.geolocation.getCurrentPosition(uspech, selhalo,
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 });
  }

  function enterNear(nast) {
    nast = nast || {};
    if (!navigator.geolocation) {
      showLocModal({ code: 2 });
      if (typeof nast.zruseno === 'function') nast.zruseno();
      return;
    }
    askGeo(nast);
  }
  lockDots(true);
  updateKrajHead();

  var legendEl = document.getElementById('map-legend');

  function nadpisLegendy(cena) {
    return '<span class="lg-nadpis">Co znamenají ' + (cena ? 'barvy' : 'značky') + '</span>';
  }
  function prekresliLegendu() {
    if (!legendEl) return;
    if (rezimBarvy === 'cena') {
      var kusy = '';
      for (var i = 0; i <= 4; i++) {
        kusy += '<span class="lg-dot" style="background:' + barvaCeny(i / 4) + '"></span>';
      }
      legendEl.innerHTML = nadpisLegendy(true)
        + '<span class="lg-item">levné ' + kusy + ' drahé</span>'
        + '<span class="lg-item"><span class="lg-dot" style="background:#8A9A92"></span>cena za m² neznámá</span>';
      return;
    }
    var present2 = {};
    DATA.forEach(function (d) { present2[d.type] = true; });
    var urgentN = DATA.filter(isUrgent).length;
    var lh = '';
    ['sale', 'drazba', 'exekuce', 'obec', 'majitel'].forEach(function (tp) {

      if (present2[tp]) lh += '<span class="lg-item"><span class="lg-dot tv-' + (TVAR[tp] || 'kruh') + '" style="background:' + TYPE[tp].color + '"></span>' + TYPE[tp].label + '</span>';
    });
    if (urgentN) lh += '<span class="lg-item lg-urgent"><span class="lg-dot lg-ring"></span>končí do ' + DNI_KONCI + ' dní</span>';

    if (cenovkyZap) {
      lh += '<span class="lg-sek">Cenovky</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-ok"></span>Výhodná cena</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-stred"></span>Průměrná cena</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-vys"></span>Vyšší cena</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-nic"></span>bez srovnání</span>';
    }

    legendEl.innerHTML = lh ? (nadpisLegendy(false) + lh) : '';
  }
  prekresliLegendu();

  var barvaBtn = document.getElementById('map-barva');
  var barvaDruhBtn = document.getElementById('map-barva-druh');
  function nastavBarvy(rezim) {
    rezimBarvy = (rezim === 'cena') ? 'cena' : 'druh';
    var jeCena = rezimBarvy === 'cena';
    if (barvaBtn) {
      barvaBtn.setAttribute('aria-pressed', jeCena ? 'true' : 'false');
      barvaBtn.classList.toggle('on', jeCena);
    }
    if (barvaDruhBtn) {
      barvaDruhBtn.setAttribute('aria-pressed', jeCena ? 'false' : 'true');
      barvaDruhBtn.classList.toggle('on', !jeCena);
    }
    prekresliStupnici();
    prekresliLegendu();
  }
  if (barvaBtn) barvaBtn.addEventListener('click', function () { nastavBarvy('cena'); });
  if (barvaDruhBtn) barvaDruhBtn.addEventListener('click', function () { nastavBarvy('druh'); });
  function prekresliStupnici() {
    prepocitejStupnici(lastVis && lastVis.length ? lastVis : DATA);
    resizeDots();
    renderDots(lastVis && lastVis.length ? lastVis : DATA);
  }

  try {
    window.PK_BARVY = {
      rezim: function () { return rezimBarvy; },
      prepni: function (r) { nastavBarvy(r); },

      barva: function (t) { return barvaCeny(t); },
      barvaShluku: function (t) { return barvaShlukuCena(t); },

      barvaTecky: function (i) { mapaTed(); var m = markers[i]; return m ? dotStyle(m._d).fillColor : null; },

      tecka: function (i) {
        mapaTed();
        var m = markers[i]; if (!m) return null;
        var zm = (window.PK_CENY && window.PK_CENY.zaMetr) || null;
        return { zaM2: zm ? zm(m._d) : null, barva: dotStyle(m._d).fillColor };
      },
      stupnice: function () { return cenovaStupnice ? cenovaStupnice.length : 0; }
    };
  } catch (e) {}

  azBudeMapa(function () {
  map.on('zoomend', function () {

    try { updateKrajHead(); } catch (e) {}
    if (nearMode) return;
    if (map.getZoom() >= 10) { if (dotsLocked) lockDots(false); }
    else if (!selectedKraj) { if (!dotsLocked) lockDots(true); }
  });
  });

  function dotRadiusForZoom() {
    var z = map.getZoom();

    if (z >= PRAH_CENOVEK) return 6;

    return Math.max(3.6, Math.min(16, 3.6 + (z - 8) * 1.5));
  }
  function resizeDots() {
    var r = dotRadiusForZoom();
    DOT_R = r; DOT_R_SEL = r + 2.6;
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i]; if (!m || !m._d || !m.setRadius) continue;
      if (selMarkerId != null && i === selMarkerId) continue;

      var st2 = dotStyle(m._d);
      if (m.options.radius !== st2.radius) m.setRadius(st2.radius);

      if (m.options.fillOpacity !== st2.fillOpacity || m.options.weight !== st2.weight
          || m.options.fillColor !== st2.fillColor || m.options.color !== st2.color) {
        m.setStyle({ fillOpacity: st2.fillOpacity, weight: st2.weight,
          color: st2.color, fillColor: st2.fillColor });
      }
    }
  }

  azBudeMapa(function () {
    map.on('zoomend', function () { resizeDots(); prekresliRadar(); renderDots(lastVis); });
    resizeDots();
  });

  var radarVrstva = null;
  var radarIkona = null;
  azBudeMapa(function () {
    radarVrstva = L.layerGroup().addTo(map);
    radarIkona = L.divIcon({ className: 'pk-radar', html: '<span></span><span></span>',
      iconSize: [26, 26], iconAnchor: [13, 13] });
    prekresliRadar();
  });
  function prekresliRadar() {
    if (!radarVrstva) return;
    radarVrstva.clearLayers();
    for (var i = 0; i < DATA.length; i++) {
      var d = DATA[i];
      if (!isUrgent(d) || !visible(d)) continue;
      if (!isFinite(d.lat) || !isFinite(d.lng)) continue;
      if (selectedKraj && d._gkraj && d._gkraj !== selectedKraj) continue;
      radarVrstva.addLayer(L.marker([d.lat, d.lng], { icon: radarIkona,
        interactive: false, keyboard: false }));
    }
  }

  var SITE_KLICE = ['elektrina', 'voda', 'kanalizace', 'plyn'];

  function podObvyklou(d) {
    var od = MODEL ? MODEL.odhad(d) : null;
    return !!(od && od.podleVelikosti && !od.nejisty && !od.podil && od.podOdhadem >= 15);
  }

  var posledniVyber = [];

  function vyvozPomocne() {
    return {
      zaMetr: (window.PK_CENY && window.PK_CENY.zaMetr) || null,
      klic: (window.PKKlic && window.PKKlic.pkey) || null,
      poznamka: (window.PKPoznamky && window.PKPoznamky.text)
        ? function (d) { return window.PKPoznamky.text(d); } : null,
      jeUlozeny: function (d) { return isFav(d); },

      kmOd: (mojeMisto && typeof kmOd === 'function')
        ? function (d) { return kmOd(mojeMisto, d); } : null,

      nazevSite: (window.PKVybaveni && window.PKVybaveni.nazev)
        ? function (k) { return window.PKVybaveni.nazev(k); } : null,

      odTehozInz: (function () {
        var p = {};
        for (var i = 0; i < DATA.length; i++) if (DATA[i].inz) p[DATA[i].inz] = (p[DATA[i].inz] || 0) + 1;
        return function (d) { return p[d.inz] || ''; };
      }())
    };
  }

  function vyvozVolby() {
    var vrstva = document.getElementById('vyv-vrstva');
    var V = window.PKVyvoz;
    if (!vrstva || !V) return {};
    var zvol = function (jm) { var e = vrstva.querySelector('input[name="' + jm + '"]:checked'); return e ? e.value : ''; };
    var ven = {};
    if (zvol('vyv-sl') === 'strucne') ven.sloupce = V.STRUCNE;
    if (zvol('vyv-tvar') === 'gpx' && zvol('vyv-kolik') !== 'vse') ven.max = 100;
    return ven;
  }

  function vyvozCastiFiltru() {
    var kusy = [];
    try { if (mistoFiltr) kusy.push(popisMista()); } catch (e) {}
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    for (var i = 0; i < casti.length; i++) if (casti[i].popis) kusy.push(casti[i].popis);
    if (!casti.length && searchEl && searchEl.value.trim()) kusy.push('„' + searchEl.value.trim() + '"');
    try { omezeni().forEach(function (o) { if (o && o.popis) kusy.push(o.popis); }); } catch (e) {}
    var videno = {}, ven = [];
    for (var j = 0; j < kusy.length; j++) {
      if (!kusy[j] || videno[kusy[j]]) continue;
      videno[kusy[j]] = true; ven.push(kusy[j]);
    }
    return ven;
  }
  function vyvozPopisFiltru() {
    var kusy = vyvozCastiFiltru();
    if (!kusy.length) return 'bez filtrů — celá dnešní nabídka';
    return kusy.slice(0, 4).join(' · ') + (kusy.length > 4 ? ' a další' : '');
  }
  function vyvozSada(co) {
    if (co === 'ulozene') return DATA.filter(function (d) { return isFav(d); });
    if (co === 'poznamky') {
      var P = window.PKPoznamky;
      if (!P || !P.text) return [];
      return DATA.filter(function (d) { return !!P.text(d); });
    }
    return posledniVyber;
  }
  function vyvozPopisStav() {
    var vrstva = document.getElementById('vyv-vrstva');
    if (!vrstva) return;
    var zvol = function (jm) { var e = vrstva.querySelector('input[name="' + jm + '"]:checked'); return e ? e.value : ''; };
    var pocty = { vypis: vyvozSada('vypis').length, ulozene: vyvozSada('ulozene').length,
      poznamky: vyvozSada('poznamky').length };
    ['vypis', 'ulozene', 'poznamky'].forEach(function (k) {
      var b = document.getElementById('vyv-n-' + k);
      if (b) b.textContent = fmt(pocty[k]);
      var vol = vrstva.querySelector('input[value="' + k + '"]');

      if (vol) { vol.disabled = !pocty[k]; if (vol.closest('.vyv-volba')) vol.closest('.vyv-volba').classList.toggle('nejde', !pocty[k]); }
    });
    var co = zvol('vyv-co'), tvar = zvol('vyv-tvar');
    var n = pocty[co] || 0;
    var V = window.PKVyvoz;

    var filtr = document.getElementById('vyv-filtr');
    if (filtr) filtr.textContent = vyvozPopisFiltru();

    var skSl = document.getElementById('vyv-skup-sloupce');
    var skKo = document.getElementById('vyv-skup-kolik');
    if (skSl) skSl.hidden = (tvar === 'gpx');
    if (skKo) skKo.hidden = (tvar !== 'gpx');

    var volby = vyvozVolby();
    var pocetSl = (volby.sloupce || V.SLOUPCE).length;
    var popisSl = function (id, kolik, text) {
      var e = document.getElementById(id);
      if (e) e.textContent = kolik + '\u00a0sloupců — ' + text;
    };
    popisSl('vyv-sl-vse', V.SLOUPCE.length, 'i souřadnice, sítě, stáří nabídky a vaše poznámka');
    popisSl('vyv-sl-strucne', V.STRUCNE.length, 'obec, parcela, výměra, cena, odkaz');
    var kolikVse = document.getElementById('vyv-kolik-vse');
    if (kolikVse) kolikVse.textContent = fmt(n) + '\u00a0bodů — na tolik špendlíků se v navigaci nic nenajde';

    var obal = document.getElementById('vyv-nahled-obal');
    var tab = document.getElementById('vyv-tab');
    var pod = document.getElementById('vyv-nahled-pod');
    var nh = null;
    if (obal && tab) {
      obal.hidden = (tvar === 'gpx') || !n;
      if (!obal.hidden) {
        var sada = vyvozSada(co);

        nh = V.nahled(sada, vyvozPomocne(), { sloupce: volby.sloupce, kolik: 25 });
        var ukazat = nh.radky.slice(0, 3);
        var html = '<thead><tr>';
        nh.hlavicka.forEach(function (h) { html += '<th scope="col">' + esc(h) + '</th>'; });
        html += '</tr></thead><tbody>';
        ukazat.forEach(function (r) {
          html += '<tr>';
          r.forEach(function (b) { html += '<td>' + esc(b) + '</td>'; });
          html += '</tr>';
        });
        tab.innerHTML = html + '</tbody>';
        var zbyva = Math.max(0, nh.celkem - ukazat.length);
        if (pod) {
          pod.textContent = zbyva
            ? ('a dalších ' + fmt(zbyva) + ' ' + tvarRadku(zbyva) + ' ve stejném pořadí jako ve výpisu')
            : 'to je celá tabulka';
        }

        var tobal = document.getElementById('vyv-tab-obal');
        if (tobal) {
          if (!tobal.getAttribute('data-stin')) { tobal.setAttribute('data-stin', 'ano'); rsStin(tobal); }
          else { tobal.classList.toggle('je-dal', tobal.scrollWidth - tobal.clientWidth - tobal.scrollLeft > 8); }
        }
      }
    }

    var popis = document.getElementById('vyv-popis');
    if (popis) {

      if (tvar === 'gpx') {
        var bodu = volby.max ? Math.min(volby.max, n) : n;
        popis.textContent = fmt(bodu) + ' ' + tvarBodu(bodu) + ' do navigace'
          + (bodu < n ? ' (z ' + fmt(n) + ')' : '') + '. '
          + 'Bez souřadnic se bod uložit nedá, takže nabídky bez polohy vypadnou.';
      } else {
        var vel = vyvozVelikost(nh, n);
        popis.textContent = fmt(n) + ' ' + tvarPozemku(n) + ' a ' + pocetSl + ' sloupců'
          + (vel ? ', asi ' + vel : '') + '. '
          + 'Ceny jsou NABÍDKOVÉ, ne za kolik se prodalo.';
      }
    }
    var ok = document.getElementById('vyv-ok');
    if (ok) ok.disabled = !n;
    var kop = document.getElementById('vyv-kopir');

    if (kop) { kop.hidden = (tvar === 'gpx'); kop.disabled = !n; }
  }

  function vyvozVelikost(nh, celkem) {
    if (!nh || !nh.radky.length) return '';
    var delka = function (pole) {
      var t = pole.join(';') + '\r\n';
      try { return new Blob([t]).size; } catch (e) { return t.length; }
    };
    var soucet = 0;
    for (var i = 0; i < nh.radky.length; i++) soucet += delka(nh.radky[i]);
    var bajtu = delka(nh.hlavicka) + Math.round(soucet / nh.radky.length * celkem);
    var kb = Math.round(bajtu / 1024);
    if (kb < 1) return 'pár set bajtů';
    if (kb < 1024) return fmt(kb) + '\u00a0kB';
    return (Math.round(bajtu / 104857.6) / 10).toString().replace('.', ',') + '\u00a0MB';
  }
  var vyvozPoznamkyZkusit = true;
  function stahniTabulku() {
    var vrstva = document.getElementById('vyv-vrstva');
    if (!vrstva) return;

    if (!window.PKVyvoz || (vyvozPoznamkyZkusit && !window.PKPoznamky)) {
      var slibyV = [dotahniModul('vyvoz', 'PKVyvoz')];
      if (vyvozPoznamkyZkusit && !window.PKPoznamky) {
        vyvozPoznamkyZkusit = false;
        slibyV.push(dotahniModul('poznamky', 'PKPoznamky').catch(function () {}));
      }
      Promise.all(slibyV).then(stahniTabulku, function () {
        showToast('Stahování se nepodařilo načíst — zkuste to prosím znovu');
      });
      return;
    }
    vyvozPopisStav();
    vrstva.hidden = false;
    var ok = document.getElementById('vyv-ok');
    if (ok) { try { ok.focus(); } catch (e) {} }
    vrstvaOtevrena('vyvoz', function () { vyvozZavri(true); });
  }
  function vyvozZavri(zHistorie) {
    var vrstva = document.getElementById('vyv-vrstva');
    if (!vrstva || vrstva.hidden) return;
    if (!zHistorie) { vrstvaZavrena('vyvoz'); return; }
    vrstva.hidden = true;

    var tl = document.getElementById('mc-vyvoz');
    if (tl) { try { tl.focus(); } catch (e) {} }
  }
  function vyvozStahni() {
    var V = window.PKVyvoz, vrstva = document.getElementById('vyv-vrstva');
    if (!V || !vrstva) return;
    var zvol = function (jm) { var e = vrstva.querySelector('input[name="' + jm + '"]:checked'); return e ? e.value : ''; };
    var co = zvol('vyv-co') || 'vypis', tvar = zvol('vyv-tvar') || 'csv';
    var sada = vyvozSada(co);
    if (!sada.length) return;
    var pom = vyvozPomocne();
    var text, typ, pripona;
    var volby = vyvozVolby();
    if (tvar === 'gpx') {
      text = V.gpx(sada, pom, volby); typ = 'application/gpx+xml;charset=utf-8;'; pripona = 'gpx';
    } else {

      text = '\ufeff' + V.csv(sada, pom, volby); typ = 'text/csv;charset=utf-8;'; pripona = 'csv';
    }
    var popis = co === 'ulozene' ? 'ulozene' : (co === 'poznamky' ? 'poznamky' : popisVyberu());
    var blob = new Blob([text], { type: typ });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = V.nazev(popis, null, pripona);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    vyvozZavri();
    var kolik = (tvar === 'gpx' && volby.max) ? Math.min(volby.max, sada.length) : sada.length;
    showToast(fmt(kolik) + ' ' + tvarPozemku(kolik) + ' staženo');
  }

  function vyvozKopiruj() {
    var V = window.PKVyvoz, vrstva = document.getElementById('vyv-vrstva');
    if (!V || !vrstva) return;
    var e = vrstva.querySelector('input[name="vyv-co"]:checked');
    var sada = vyvozSada(e ? e.value : 'vypis');
    if (!sada.length) return;
    var text = V.tsv(sada, vyvozPomocne(), vyvozVolby());
    var hotovo = function () {
      vyvozZavri();
      showToast(fmt(sada.length) + ' ' + tvarRadku(sada.length) + ' ve schránce — vložte do tabulky');
    };
    var nepovedlo = function () { showToast('Zkopírovat se nepodařilo — zkuste místo toho Stáhnout'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(hotovo, function () { zalozniKopie(text, hotovo, nepovedlo); });
    } else {
      zalozniKopie(text, hotovo, nepovedlo);
    }
  }
  function zalozniKopie(text, hotovo, nepovedlo) {
    var ta = document.createElement('textarea');
    ta.value = text;

    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed; top:-9999px; left:0; opacity:0;';
    document.body.appendChild(ta);
    var uspech = false;
    try { ta.select(); ta.setSelectionRange(0, text.length); uspech = document.execCommand('copy'); } catch (err) { uspech = false; }
    document.body.removeChild(ta);
    (uspech ? hotovo : nepovedlo)();
  }
  (function vyvozOvladani() {
    var vrstva = document.getElementById('vyv-vrstva');
    if (!vrstva) return;
    vrstva.addEventListener('change', vyvozPopisStav);
    zamkniTab(vrstva);

    var z = document.getElementById('vyv-zrus'); if (z) z.addEventListener('click', function () { vyvozZavri(); });
    var o = document.getElementById('vyv-ok'); if (o) o.addEventListener('click', vyvozStahni);
    var k = document.getElementById('vyv-kopir'); if (k) k.addEventListener('click', vyvozKopiruj);

    vrstva.addEventListener('click', function (e) { if (e.target === vrstva) vyvozZavri(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !vrstva.hidden) vyvozZavri();
    });
  }());

  function popisVyberu() {

    return vyvozCastiFiltru().slice(0, 3).join(' ');
  }

  function visible(d) {
    var okType = activeType === 'all' || d.type === activeType;

    var okSearch = !searchToks.length || HL.vyhovuje(d, searchToks);
    var okMisto = sediMisto(d);

    var okPresne = true;
    if (!ukazPodobne && !mistoFiltr) {
      var _pn = presnyNazev();
      if (_pn) okPresne = jePresna(d, _pn);
    }
    var okDruh = druhVyhovuje(d);
    var okKat = katVyhovuje(d);
    var okPrice = (!maxPrice || (d.price && d.price <= maxPrice))
      && (!minPrice || (d.price && d.price >= minPrice));
    var okArea = (!minArea || (hasArea(d) && d.area >= minArea))
      && (!maxArea || (hasArea(d) && d.area <= maxArea));

    var okUrgent = !urgentOnly || isUrgent(d);
    var okFav = !favOnly || isFav(d);

    var okVybaveni = true;
    for (var vi = 0; vi < zadaneVybaveni.length; vi++) {
      if (!d.site || d.site.indexOf(zadaneVybaveni[vi]) < 0) { okVybaveni = false; break; }
    }
    var okCelek = !jenCelek || !d.podil;

    var okDotaz = true;
    if (dotazFiltr.druh && !druhSedi(d.druh, dotazFiltr.druh)) okDotaz = false;
    if (okDotaz && dotazFiltr.typ && d.type !== dotazFiltr.typ) okDotaz = false;
    if (okDotaz && dotazFiltr.jenCelek && d.podil) okDotaz = false;
    if (okDotaz && dotazFiltr.site.length) {
      for (var si = 0; si < dotazFiltr.site.length; si++) {
        if (!d.site || d.site.indexOf(dotazFiltr.site[si]) < 0) { okDotaz = false; break; }
      }
    }
    if (okDotaz && dotazFiltr.cenaOd && !(d.price >= dotazFiltr.cenaOd)) okDotaz = false;
    if (okDotaz && dotazFiltr.cenaDo && !(d.price > 0 && d.price <= dotazFiltr.cenaDo)) okDotaz = false;
    if (okDotaz && dotazFiltr.plochaOd && !(hasArea(d) && d.area >= dotazFiltr.plochaOd)) okDotaz = false;
    if (okDotaz && dotazFiltr.plochaDo && !(hasArea(d) && d.area <= dotazFiltr.plochaDo)) okDotaz = false;

    if (okDotaz && dotazFiltr.kraj && (d._gkraj || krajOf(d)) !== dotazFiltr.kraj) okDotaz = false;

    if (okDotaz && (dotazFiltr.zaMetrDo || dotazFiltr.zaMetrOd)) {
      var _zm = zaMetr(d);
      if (_zm == null) okDotaz = false;
      else if (dotazFiltr.zaMetrDo && _zm > dotazFiltr.zaMetrDo) okDotaz = false;
      else if (dotazFiltr.zaMetrOd && _zm < dotazFiltr.zaMetrOd) okDotaz = false;
    }

    if (okDotaz && dotazFiltr.nejakeSite) {
      var _ms = false;
      for (var mi = 0; mi < SITE_KLICE.length; mi++) {
        if (d.site && d.site.indexOf(SITE_KLICE[mi]) >= 0) { _ms = true; break; }
      }
      if (!_ms) okDotaz = false;
    }

    if (okDotaz && dotazFiltr.levne && !podObvyklou(d)) okDotaz = false;

    var _fzm = zaMetr(d);
    var okPerM2 = !maxPerM2 || (_fzm != null && _fzm <= maxPerM2);
    var okKraj = krajFiltr === 'all' || (d._gkraj || krajOf(d)) === krajFiltr;

    var okOkoli = !okoliAktivni() || kmOd(mojeMisto, d) <= (mojeMisto.km || 10);

    var okOkruh = !(dotazFiltr.okruh && okruhStred)
      || kmOd(okruhStred, d) <= dotazFiltr.okruh;
    var okLevne = !levneOnly || podObvyklou(d);
    var okZlevnene = !zlevneneOnly || zlevnila(d);

    var okSkryt = ukazSkryte || !jeSkryty(d);
    var okProsle = ukazProsle || !jeProsle(d);
    return okType && okSearch && okMisto && okPresne && okDruh && okKat && okPrice && okArea && okUrgent && okFav && okSkryt
      && okPerM2 && okKraj && okLevne && okZlevnene && okOkoli && okOkruh && okProsle && okVybaveni && okCelek && okDotaz;
  }

  function volnyText() {
    var pochopena = {};
    ((dotazFiltr && dotazFiltr.casti) || []).forEach(function (c) {
      (c.slova || []).forEach(function (w) { pochopena[w] = true; });
    });
    return searchEl.value.split(/\s+/).filter(function (w) {
      return w && !pochopena[window.PKDotaz ? window.PKDotaz.norm(w) : w.toLowerCase()];
    }).join(' ');
  }

  function bezVolnehoTextu() {
    var pochopena = {};
    ((dotazFiltr && dotazFiltr.casti) || []).forEach(function (c) {
      (c.slova || []).forEach(function (w) { pochopena[w] = true; });
    });
    return searchEl.value.split(/\s+/).filter(function (w) {
      return w && pochopena[window.PKDotaz ? window.PKDotaz.norm(w) : w.toLowerCase()];
    }).join(' ');
  }

  function omezeni() {
    var d = dotazFiltr;
    var ven = [];

    function pol(nazev, ctvrty, zapnute, vypni, vrat, popis) {
      if (zapnute) ven.push({ nazev: nazev, ctvrty: ctvrty, vypni: vypni, vrat: vrat, popis: popis || '' });
    }
    function rozsahText(od, doo, jed) {
      if (od && doo) return fmt(od) + '–' + fmt(doo) + ' ' + jed;
      if (doo) return 'do ' + fmt(doo) + ' ' + jed;
      if (od) return 'od ' + fmt(od) + ' ' + jed;
      return '';
    }

    var volnyNazev = (typeof volnyText === 'function' && volnyText()) || 'hledaný text';
    pol(volnyNazev, volnyNazev, !!searchToks.length,
      (function () { var mf = mistoFiltr;
        return function () { var t = bezVolnehoTextu(); searchEl.value = t; nastavHledani(t); mistoFiltr = mf; }; }()),
      (function () { var t = searchEl.value, mf = mistoFiltr;
        return function () { searchEl.value = t; nastavHledani(t); mistoFiltr = mf; }; }()));

    pol('vybrané místo', 'vybrané místo', !!mistoFiltr,
      function () { mistoFiltr = null; },
      (function () { var a = mistoFiltr; return function () { mistoFiltr = a; }; }()));

    pol('přesný název', 'přesný název', !ukazPodobne && !mistoFiltr && !!presnyNazev(),
      function () { ukazPodobne = true; },
      (function () { var a = ukazPodobne; return function () { ukazPodobne = a; }; }()));

    pol('typ nemovitosti', 'typ nemovitosti', katVybrane.length > 0,
      function () { katVybrane = []; },
      (function () { var a = katVybrane.slice(); return function () { katVybrane = a; }; }()),
      katVybrane.length ? katPopis() : '');
    pol('druh pozemku', 'druh pozemku', druhVybrane.length > 0 || !!d.druh,
      function () { druhVybrane = []; d.druh = null; },
      (function () { var a = druhVybrane.slice(), b = d.druh; return function () { druhVybrane = a; d.druh = b; }; }()),
      druhVybrane.length ? druhPopis() : '');
    pol('druh nabídky', 'druh nabídky', activeType !== 'all' || !!d.typ,
      function () { activeType = 'all'; d.typ = null; },
      (function () { var a = activeType, b = d.typ; return function () { activeType = a; d.typ = b; }; }()),
      activeType !== 'all' ? ((TYPE[activeType] || {}).label || '') : '');

    var krajAktivni = (krajFiltr !== 'all' && krajFiltr) || krajProVypis || d.kraj || '';
    pol('kraj', 'kraj', !!krajAktivni,
      function () { krajFiltr = 'all'; d.kraj = null; krajProVypis = null; if (selectedKraj) clearKraj(); },
      (function () { var a = krajFiltr, b = d.kraj, c = selectedKraj, e = krajProVypis;
        return function () { krajFiltr = a; d.kraj = b; krajProVypis = e;
          if (c && !selectedKraj) selectKraj(c, true, !e); }; }()),
      krajAktivni ? (krajAktivni + (krajAktivni === 'Praha' ? '' : ' kraj')) : '');
    pol('cena', 'cenu', !!(maxPrice || minPrice || d.cenaOd || d.cenaDo),
      function () { maxPrice = 0; minPrice = 0; d.cenaOd = null; d.cenaDo = null; },
      (function () { var a = maxPrice, b = minPrice, c = d.cenaOd, e = d.cenaDo;
        return function () { maxPrice = a; minPrice = b; d.cenaOd = c; d.cenaDo = e; }; }()),
      (minPrice || maxPrice) ? 'Cena ' + rozsahText(minPrice, maxPrice, 'Kč') : '');
    pol('výměra', 'výměru', !!(minArea || maxArea || d.plochaOd || d.plochaDo),
      function () { minArea = 0; maxArea = 0; d.plochaOd = null; d.plochaDo = null; },
      (function () { var a = minArea, b = maxArea, c = d.plochaOd, e = d.plochaDo;
        return function () { minArea = a; maxArea = b; d.plochaOd = c; d.plochaDo = e; }; }()),
      (minArea || maxArea) ? 'Výměra ' + rozsahText(minArea, maxArea, 'm²') : '');
    pol('cena za metr', 'cenu za metr', !!(maxPerM2 || d.zaMetrDo || d.zaMetrOd),
      function () { maxPerM2 = 0; d.zaMetrDo = null; d.zaMetrOd = null; if (perm2El) perm2El.value = ''; },
      (function () { var a = maxPerM2, b = d.zaMetrDo, c = d.zaMetrOd;
        return function () { maxPerM2 = a; d.zaMetrDo = b; d.zaMetrOd = c; if (perm2El) perm2El.value = a ? String(a) : ''; }; }()),
      maxPerM2 ? 'do ' + fmt(maxPerM2) + ' Kč/m²' : '');
    pol('vybavení z inzerátu', 'vybavení z inzerátu', !!(zadaneVybaveni.length || d.site.length || d.nejakeSite),
      function () { zadaneVybaveni = []; d.site = []; d.nejakeSite = false; },
      (function () { var a = zadaneVybaveni, b = d.site, c = d.nejakeSite;
        return function () { zadaneVybaveni = a; d.site = b; d.nejakeSite = c; }; }()),
      zadaneVybaveni.map(function (k) {
        return (window.PKVybaveni && window.PKVybaveni.nazev) ? window.PKVybaveni.nazev(k) : k;
      }).join(', '));
    pol('„jen celé pozemky"', '„jen celé pozemky"', jenCelek || d.jenCelek,
      function () { jenCelek = false; d.jenCelek = false; },
      (function () { var a = jenCelek, b = d.jenCelek; return function () { jenCelek = a; d.jenCelek = b; }; }()),
      jenCelek ? 'Jen celé pozemky' : '');
    pol('„pod obvyklou cenou"', '„pod obvyklou cenou"', levneOnly || d.levne,
      function () { levneOnly = false; d.levne = false; },
      (function () { var a = levneOnly, b = d.levne; return function () { levneOnly = a; d.levne = b; }; }()),
      levneOnly ? 'Pod obvyklou cenou' : '');
    pol('„zlevněné"', '„zlevněné"', zlevneneOnly,
      function () { zlevneneOnly = false; },
      (function () { var a = zlevneneOnly; return function () { zlevneneOnly = a; }; }()),
      zlevneneOnly ? 'Zlevněné' : '');
    pol('blížící se termín', 'blížící se termín', urgentOnly,
      function () { urgentOnly = false; }, (function () { return function () { urgentOnly = true; }; }()),
      'Končí do ' + DNI_KONCI + ' dní');
    pol('„jen uložené"', '„jen uložené"', favOnly,
      function () { favOnly = false; }, (function () { return function () { favOnly = true; }; }()),
      'Jen uložené');
    pol('okolí vašeho místa', 'okolí vašeho místa', okoliZap,
      function () { okoliZap = false; }, (function () { return function () { okoliZap = true; }; }()),

      ((mojeMisto && mojeMisto.nazev)
        ? PKCisteni.sazba(mojeMisto.nazev) + ' a okolí do '
        : 'Vaše okolí do ') + ((mojeMisto && mojeMisto.km) || 10) + ' km');

    pol('okruh od místa', 'okruh od místa', !!(d.okruh && okruhStred),
      function () { d.okruh = null; },
      (function () { var a = d.okruh; return function () { d.okruh = a; }; }()));
    return ven;
  }

  function jeNecoZapnute() { return omezeni().length > 0; }

  function rodicSRolovanim(el) {
    for (var r = el && el.parentElement; r && r !== document.body; r = r.parentElement) {
      var st = null;
      try { st = getComputedStyle(r); } catch (e) { return null; }
      if (st && /auto|scroll/.test(st.overflowY) && r.scrollHeight > r.clientHeight + 1) return r;
    }
    return null;
  }
  function scrollNaVypis() {
    var cil = document.getElementById('map-count') || document.getElementById('opp-list');
    if (!cil) { if (typeof scrollToMap === 'function') scrollToMap(); return; }
    try {
      var ram = rodicSRolovanim(cil);
      if (ram) {
        var yr = ram.scrollTop + cil.getBoundingClientRect().top - ram.getBoundingClientRect().top - 8;
        ram.scrollTo({ top: Math.max(0, yr) });
        return;
      }
      var hd = document.querySelector('header');
      var vys = hd ? hd.getBoundingClientRect().height : 0;
      var y = cil.getBoundingClientRect().top + window.pageYOffset - vys - 8;
      window.scrollTo({ top: Math.max(0, y) });
    } catch (e) {
      try { cil.scrollIntoView({ block: 'start' }); } catch (e2) {}
    }
  }

  var akceHotovo = document.getElementById('mcf-hotovo');
  var akceHotovoT = document.getElementById('mcf-hotovo-t');
  var akceZrusit = document.getElementById('mcf-zrusit');
  function prekresliAkceFiltru(kolik) {
    if (akceHotovoT) {
      akceHotovoT.textContent = kolik > 0
        ? 'Zobrazit ' + fmt(kolik) + ' ' + plPozemek(kolik)
        : 'Nic nenalezeno';
    }
    if (akceHotovo) akceHotovo.disabled = !(kolik > 0);
    if (akceZrusit) akceZrusit.hidden = !jeNecoZapnute();
  }
  if (akceHotovo) akceHotovo.addEventListener('click', function () {
    zavriPanely(null);

    var pnl = document.querySelector('.map-controls-panel');
    if (pnl) pnl.classList.remove('mc-hledani');

    var tab = document.querySelector('.mvt-btn[data-mv="seznam"]');
    if (tab && !tab.classList.contains('active')) tab.click();
    scrollNaVypis();

    var hl = document.getElementById('map-count');
    if (hl) { try { hl.focus({ preventScroll: true }); } catch (e3) { try { hl.focus(); } catch (e4) {} } }
  });
  if (akceZrusit) akceZrusit.addEventListener('click', function () {
    resetFilters();
    zavriPanely(null);

    var nahradnik = document.getElementById('map-count');
    var kam = (akceHotovo && !akceHotovo.disabled && akceHotovo.offsetParent)
      ? akceHotovo : nahradnik;
    if (kam) {
      try { kam.focus({ preventScroll: true }); } catch (e) { try { kam.focus(); } catch (e2) {} }
    }
    scrollNaVypis();
  });

  var NEZAVIRA_PANEL = '.rv-vrstva, .vm-ov, .modal, [role="dialog"], #nav';

  var PANELY_FILTRU = 'details.mf, details.ms-filters';
  function zavriPanely(krome) {
    var p = document.querySelectorAll(PANELY_FILTRU);
    for (var i = 0; i < p.length; i++) if (p[i] !== krome && p[i].open) p[i].open = false;
  }
  (function zavirani() {
    var panely = document.querySelectorAll(PANELY_FILTRU);
    if (!panely.length) return;
    for (var i = 0; i < panely.length; i++) {

      (function (d) {
        var sum = d.querySelector('summary');
        if (sum) sum.addEventListener('click', function () { if (!d.open) zavriPanely(d); });
      }(panely[i]));
    }
    function otevreny() {
      var p = document.querySelectorAll(PANELY_FILTRU);
      for (var j = 0; j < p.length; j++) if (p[j].open) return p[j];
      return null;
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      var d = otevreny();
      if (!d) return;

      var kde = document.activeElement;
      if (kde && kde.closest && !kde.closest('.map-controls-panel')) {

        var okno = document.querySelector('.vm-ov:not([hidden]), .modal.open, [role="dialog"]:not([hidden])');
        if (kde !== document.body || okno) return;
      }
      d.open = false;
      var sum = d.querySelector('summary');
      if (sum) sum.focus();
    });

    (function zavriPriOdchodu() {
      var obal = document.querySelector('.map-controls-panel');
      if (!obal) return;
      obal.addEventListener('focusout', function (e) {
        var kam = e.relatedTarget;

        if (!kam || obal.contains(kam)) return;
        if (kam.closest && kam.closest(NEZAVIRA_PANEL)) return;
        zavriPanely(null);
      });
    })();
    document.addEventListener('click', function (e) {
      var cil = e.target;
      if (!cil || !cil.closest) return;
      if (cil.closest(PANELY_FILTRU) || cil.closest(NEZAVIRA_PANEL)) return;
      zavriPanely(null);
    }, true);
  })();

  function nejvicOmezuje() {
    var kandidati = [];
    omezeni().forEach(function (o) {
      o.vypni();
      var n = 0;
      try { for (var i = 0; i < DATA.length; i++) if (visible(DATA[i])) n++; }
      finally { o.vrat(); }
      if (n > 0) kandidati.push({ nazev: o.nazev, ctvrty: o.ctvrty, n: n, vypni: o.vypni });
    });
    if (!kandidati.length) return null;
    kandidati.sort(function (a, b) { return b.n - a.n; });
    return kandidati[0];
  }

  function visibleBezOkoli(d) {
    var byl = okoliZap; okoliZap = false;
    try { return visible(d); } finally { okoliZap = byl; }
  }

  function visibleBezDruhu(d) {
    var byl = druhVybrane; druhVybrane = [];
    try { return visible(d); } finally { druhVybrane = byl; }
  }

  function visibleBezKategorie(d) {
    var byl = katVybrane; katVybrane = [];
    try { return visible(d); } finally { katVybrane = byl; }
  }

  function zaMetr(d) {
    var C = window.PK_CENY;
    if (!C || !C.zaMetr) return null;
    var v = C.zaMetr(d);
    return v == null ? null : Math.round(v);
  }
  function zaMetrTitul(d) {
    var C = window.PK_CENY;
    var t = C && C.zaMetrPopis ? C.zaMetrPopis(d) : '';
    return t ? ' title="' + t.replace(/"/g, '&quot;') + '"' : '';
  }
  function perM2Val(d){ var v = zaMetr(d); return v == null ? Infinity : v; }

  function mistoRadek(d) {
    return (window.PKKarta && window.PKKarta.mistoRadek) ? window.PKKarta.mistoRadek(d) : '';
  }

  function declump(arr){
    var n = arr.length;
    if (n < 4) return;
    var typy = [], fronty = [], kam = Object.create(null), i, f;
    for (i = 0; i < n; i++) {
      var t = arr[i].type;
      f = kam[t];
      if (f === undefined) { f = kam[t] = typy.length; typy.push(t); fronty.push([]); }
      fronty[f].push(i);
    }
    var pocet = typy.length;
    var zac = new Int32Array(pocet), vybrano = new Uint8Array(n);
    var out = new Array(n), m = 0, lastType = null, lastPlace = null;

    function posun(q, fi) { while (zac[fi] < q.length && vybrano[q[zac[fi]]]) zac[fi]++; }

    function prvniJinaObec(fi) {
      var q = fronty[fi];
      posun(q, fi);
      for (var j = zac[fi]; j < q.length; j++) {
        var ix = q[j];
        if (vybrano[ix]) continue;
        if (arr[ix].place !== lastPlace) return ix;
      }
      return -1;
    }
    for (var kolo = 0; kolo < n; kolo++) {
      var vyb = -1, ix2;
      for (f = 0; f < pocet; f++) {
        if (typy[f] === lastType) continue;
        ix2 = prvniJinaObec(f);
        if (ix2 >= 0 && (vyb === -1 || ix2 < vyb)) vyb = ix2;
      }
      if (vyb === -1) {
        for (f = 0; f < pocet; f++) {
          ix2 = prvniJinaObec(f);
          if (ix2 >= 0 && (vyb === -1 || ix2 < vyb)) vyb = ix2;
        }
      }
      if (vyb === -1) {
        for (f = 0; f < pocet; f++) {
          var q3 = fronty[f];
          posun(q3, f);
          if (zac[f] < q3.length && (vyb === -1 || q3[zac[f]] < vyb)) vyb = q3[zac[f]];
        }
      }
      if (vyb === -1) break;
      vybrano[vyb] = 1;
      var d = arr[vyb];
      out[m++] = d; lastType = d.type; lastPlace = d.place;
    }
    for (var z = 0; z < n; z++) arr[z] = out[z];
  }
  function sortVis(arr){
    if (sortMode === 'price_asc') arr.sort(function (a, b) { return a.price - b.price; });
    else if (sortMode === 'price_desc') arr.sort(function (a, b) { return b.price - a.price; });
    else if (sortMode === 'area_desc') arr.sort(function (a, b) { return (b.area || 0) - (a.area || 0); });
    else if (sortMode === 'perm2_asc') arr.sort(function (a, b) { return perM2Val(a) - perM2Val(b); });
    else if (sortMode === 'near' && userPos) arr.sort(function (a, b) { return kmFromUser(a) - kmFromUser(b); });
    else if (sortMode === 'nove') {

      arr.sort(function (a, b) { return String(b.first_seen || '').localeCompare(String(a.first_seen || '')); });
    }
    else if (sortMode === 'area_asc') {

      arr.sort(function (a, b) { return (a.area || Infinity) - (b.area || Infinity); });
    }
    else if (sortMode === 'drazba_asc') {

      arr.sort(function (a, b) {
        var da = daysUntil(a.extra), db = daysUntil(b.extra);
        var pa = (da == null || da < 0) ? Infinity : da;
        var pb = (db == null || db < 0) ? Infinity : db;
        return pa - pb;
      });
    }
    else if (sortMode === 'sleva_desc') {

      var slevaVal = function (d) {
        var o = MODEL ? MODEL.odhad(d) : null;

        return (o && o.podleVelikosti && !o.pochybna && !o.nejisty && !o.podil) ? (o.podOdhadem || 0) : -1;
      };
      arr.sort(function (a, b) { return slevaVal(b) - slevaVal(a); });
    }
    else if (sortMode === 'nahodne') {

      if (window.PKPoradi) window.PKPoradi.nahodne(arr, pkey);
    }
    else {

      if (window.PKPoradi) {
        window.PKPoradi.prostridej(arr, demand, pkey, window.PKPoradi.denIndex(),
          window.PKPoradi.KROK_ZA_DEN, window.PKPoradi.prihozeniSeance());
      }
      else arr.sort(function (a, b) { return demand(b) - demand(a); });
      declump(arr);

      if (window.PKPoradi && window.PKPoradi.stridacka) {
        window.PKPoradi.stridacka(arr, LIST_LIMIT, window.PKPoradi.MIST_NA_STRIDACKU,
          window.PKPoradi.denIndex(), pkey, window.PKPoradi.prihozeniSeance(),
          function (d) { return !jeProsle(d); });
      }
    }

    arr.sort(function (a, b) { return (jeProsle(a) ? 1 : 0) - (jeProsle(b) ? 1 : 0); });

    arr.sort(function (a, b) { return (isFeatured(b) ? 1 : 0) - (isFeatured(a) ? 1 : 0); });
    return arr;
  }

  function demand(d) {
    if (d._demand != null) return d._demand;
    if (typeof d.dm === 'number') { d._demand = d.dm; return d._demand; }
    d._demand = MODEL ? MODEL.poptavka(d)
      : (window.PK_CENY && window.PK_CENY.poptavka ? window.PK_CENY.poptavka(d, null) : 15);
    return d._demand;
  }

  var LIST_LIMIT = 8;

  var NA_STRANKU = 24;
  var stranka = 0;
  var posledniOtiskFiltru = null;

  var msfBadge = document.getElementById('msf-badge');

  function zapnutaOmezeni() {
    return omezeni().filter(function (o) { return o.popis; });
  }
  function pocetFiltru() {
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    return casti.length + (mistoFiltr ? 1 : 0) + zapnutaOmezeni().length;
  }

  var SKUPINY_FILTRU = [
    ['mf-druh', ['druh nabídky']],
    ['mf-typ', ['typ nemovitosti']],
    ['mf-pozemek', ['druh pozemku']],
    ['mf-cena', ['cena', 'výměra', 'cena za metr']],
    ['ms-filters', ['vybavení z inzerátu', '„jen celé pozemky"',
      '„pod obvyklou cenou"', '„zlevněné"', 'blížící se termín']]
  ];

  function slovoFiltru(n) {
    if (n === 1) return 'zapnutý filtr';
    if (n >= 2 && n <= 4) return 'zapnuté filtry';
    return 'zapnutých filtrů';
  }

  function pilulkaStav(b, zapnuta) {
    if (!b) return;
    b.classList.toggle('active', !!zapnuta);
    b.setAttribute('aria-pressed', zapnuta ? 'true' : 'false');
  }

  function updateFilterBadge() {
    var akt = zapnutaOmezeni();

    var n = pocetFiltru();
    if (msfBadge) {
      if (n > 0) { msfBadge.textContent = n; msfBadge.hidden = false; }
      else { msfBadge.hidden = true; }
    }

    var souhrnSlovo = document.getElementById('msf-badge-slovo');
    if (souhrnSlovo) souhrnSlovo.textContent = n > 0 ? ' ' + slovoFiltru(n) : '';
    var jmena = akt.map(function (o) { return o.nazev; });
    for (var i = 0; i < SKUPINY_FILTRU.length; i++) {
      var id = SKUPINY_FILTRU[i][0], patri = SKUPINY_FILTRU[i][1];
      var el = document.getElementById(id);
      var odznak = el && el.querySelector('.mf-n');
      if (!odznak) continue;
      var kolik = 0;
      for (var j = 0; j < jmena.length; j++) if (patri.indexOf(jmena[j]) >= 0) kolik++;
      var slovo = el.querySelector('[data-mf-slovo]');
      if (kolik > 0) { odznak.textContent = kolik; odznak.hidden = false; }
      else { odznak.hidden = true; }
      if (slovo) slovo.textContent = kolik > 0 ? ' ' + slovoFiltru(kolik) : '';
    }
  }

  var favStazeno = false;
  function stahniUlozene() {
    if (favStazeno || !jePrihlasen()) return;
    favStazeno = true;
    sUlozenymi(function () {
      if (!window.PKUlozeneUcet || !window.PKUlozeneUcet.sync) return;
      window.PKUlozeneUcet.sync().then(function (zmen) {
        if (!zmen) return;
        try { favs = JSON.parse(localStorage.getItem(FAV_KEY)) || favs; } catch (e) {}
        refreshFavBtn();
        renderList();
      }).catch(function () {});
    });
  }

  function sUlozenymi(pak) {
    dotahniModul('ulozene-ucet', 'PKUlozeneUcet').then(pak).catch(function () {});
  }

  var poznStazeno = false;
  function stahniPoznamky() {
    if (poznStazeno) return;
    if (!jePrihlasen() && !mamVUlozisti('pk_poznamky_v1')) return;
    poznStazeno = true;
    dotahniModul('poznamky', 'PKPoznamky').then(function () {
      if (!window.PKPoznamky) return;

      renderList();
      if (!window.PKPoznamky.sync) return;
      window.PKPoznamky.sync().then(function (zmen) {
        if (zmen) renderList();
      }).catch(function () {});
    }).catch(function () {});
  }

  window.addEventListener('pageshow', function (e) {
    if (!e || !e.persisted) return;
    var l = document.getElementById('opp-list');
    if (!l || !l.children.length) return;
    poznStazeno = false;
    renderList();
  });

  var ohlasT = null, ohlasPodpis = null;
  function ohlasVysledky(matched) {
    var el = document.getElementById('vysledky-stav');
    if (!el) return;
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    var vzato = [];
    if (mistoFiltr) vzato.push(popisMista());
    for (var i = 0; i < casti.length; i++) if (casti[i].popis) vzato.push(casti[i].popis);
    var veta = (matched === 0 ? 'Nic nenalezeno' : fmt(matched) + ' ' + plPozemek(matched) + ' ve výpisu')
      + (vzato.length ? '. Z hledání vzato: ' + vzato.join(', ') : '');
    var podpis;
    try {
      var stav = stavProAdresu();
      stav.poloha = null;
      podpis = JSON.stringify(stav) + '|' + favOnly + '|' + ukazSkryte + '|' + ukazProsle;
    } catch (e) { podpis = veta; }

    if (ohlasPodpis === null) { ohlasPodpis = podpis; return; }
    clearTimeout(ohlasT);
    ohlasT = setTimeout(function () {
      if (podpis === ohlasPodpis) return;
      ohlasPodpis = podpis;
      el.textContent = veta;
    }, 700);
  }

  function zapamatujZamereni() {
    var a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement) return null;
    var karta = a.closest ? a.closest('.opp-item') : null;
    var karty = karta ? [].slice.call(listEl.querySelectorAll('.opp-item')) : null;

    var datAttr = '', datVal = '';
    if (a.getAttribute) {
      var klice = ['data-druh', 'data-kat'];
      for (var ki = 0; ki < klice.length; ki++) {
        var v = a.getAttribute(klice[ki]);
        if (v) { datAttr = klice[ki]; datVal = v; break; }
      }
    }
    return {
      id: a.id || '',
      datAttr: datAttr,
      datVal: datVal,
      trida: (typeof a.className === 'string' && a.className) ? a.className.trim().split(/\s+/)[0] : '',
      pk: karta ? karta.getAttribute('data-pk') : '',
      poradi: karty ? karty.indexOf(karta) : -1,
      naKarte: !!karta && a !== karta
    };
  }
  function vratZamereni(z) {
    if (!z) return;

    var a = document.activeElement;
    if (a && a !== document.body && a !== document.documentElement && a.isConnected) return;
    function dej(el) {
      if (!el) return false;

      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      return document.activeElement === el;
    }

    if (z.id && dej(document.getElementById(z.id))) return;

    if (z.datAttr && z.datVal) {
      var kand = document.querySelectorAll('[' + z.datAttr + ']');
      for (var kdi = 0; kdi < kand.length; kdi++) {
        if (kand[kdi].getAttribute(z.datAttr) === z.datVal && dej(kand[kdi])) return;
      }
    }
    if (z.pk) {
      var karty = [].slice.call(listEl.querySelectorAll('.opp-item'));
      var ta = null;
      for (var i = 0; i < karty.length; i++) if (karty[i].getAttribute('data-pk') === z.pk) { ta = karty[i]; break; }

      var nova = ta || karty[z.poradi] || karty[z.poradi - 1] || karty[0];
      if (nova) {
        if (z.naKarte && z.trida && dej(nova.querySelector('.' + z.trida))) return;

        if (dej(nova.querySelector('.opp-odkaz'))) return;
      }
    }

    dej(document.getElementById('mc-skryte'));
  }

  function renderList() {

    try { window.PK_VYKRESLENI = (window.PK_VYKRESLENI || 0) + 1; } catch (e) {}

    recentViditelnost();
    var zamereni = zapamatujZamereni();
    stahniPoznamky();
    stahniUlozene();

    zapisAdresu();

    prekresliDruhy();
    prekresliKategorie();
    updateFilterBadge();
    vykresliOkruhNaMape();
    ulozFiltr();

    nastrojeDoHlavicky(false);
    listEl.innerHTML = '';
    var vis = [], visIds = [];
    DATA.forEach(function (d) {
      if (visible(d)) { vis.push(d); visIds.push(d._id); }
    });
    syncMarkers(visIds);
    prekresliRadar();

    if (krajProVypis) vis = vis.filter(function (d) { return (d._gkraj || krajOf(d)) === krajProVypis; });
    var matched = vis.length;
    sortVis(vis);

    posledniVyber = vis;

    var pv = vis.map(perM2Val).filter(function (x) { return isFinite(x) && x > 0; }).sort(function (a, b) { return a - b; });
    var dealMax = pv.length >= 5 ? pv[Math.min(2, pv.length - 1)] : 0;

    var hotIds = {};
    if (vis.length >= 5) {

      var hotPoradi = vis.slice().sort(function (a, b) { return demand(b) - demand(a); });
      for (var hI = 0; hI < hotPoradi.length; hI++) {
        var hD = hotPoradi[hI];
        var hO = MODEL ? MODEL.odhad(hD) : null;
        if (hO && (hO.pochybna || hO.nejisty)) continue;

        if (MODEL && MODEL.spravniCena && MODEL.spravniCena(hD)) continue;
        hotIds[hD._id] = true;
        break;
      }
    }

    if (window.PKOdkaz) {
      var _st = stavProAdresu(); _st.poloha = null;
      var otisk = PKOdkaz.zapis(_st);
      if (otisk !== posledniOtiskFiltru) { posledniOtiskFiltru = otisk; stranka = 0; }
    }

    var stran = Math.max(1, Math.ceil(matched / NA_STRANKU));
    if (stranka >= stran) stranka = stran - 1;
    if (stranka < 0) stranka = 0;
    var odKusu = stranka * NA_STRANKU;
    var top = vis.slice(odKusu, odKusu + NA_STRANKU);
    var kolik = odKusu + top.length;
    var karticky = [];

    var videneKlice = (window.PKVideno && window.PKVideno.mnozina) ? window.PKVideno.mnozina() : {};

    top.forEach(function (d, rank) {
      var t = TYPE[d.type];
      var perM2 = zaMetr(d);
      var hot = !!hotIds[d._id];
      var jeVidene = PKKlic.jeMezi(videneKlice, d);
      var li = document.createElement('li');

      li.className = 'opp-item ' + d.type + (jeVidene ? ' je-videne' : '');
      li.setAttribute('data-id', d._id);

      li.setAttribute('data-pk', pkey(d));

      var days = daysUntil(d.extra);

      var cd = days == null ? ''
        : (days < 0 ? '<span class="opp-cd opp-proběhlo">Dražba proběhla</span>'
                    : '<span class="opp-cd' + countdownClass(days) + '">Dražba ' + countdownText(days) + '</span>');

      var druhCap = katNadpis(d)
        || (d.druh ? d.druh.charAt(0).toUpperCase() + d.druh.slice(1) : '');
      var sub = hasParcel(d) ? 'parc. ' + d.parcel : '';

      var figs =

        (hasArea(d)
          ? '<span class="m">' + fmt(d.area) + '\u00a0m²'

            + (d.podil
                ? '<i class="m-celek">' + (d.vymera_podilu ? 'výměra podílu' : 'celá parcela') + '</i>'
                : (katVymera(d) ? '<i class="m-celek">' + esc(katVymera(d)) + '</i>' : ''))
            + '</span>'
          : '<span class="m">výměra neuvedena</span>') +

        (function () {

          var vzdalenostDavaSmysl = (sortMode === 'near') || okoliAktivni();
          if (!vzdalenostDavaSmysl) return '';
          var od = userPos || mojeMisto;
          if (!od) return '';
          var km = kmOd(od, d);
          if (!isFinite(km)) return '';
          var nazev = (mojeMisto && mojeMisto.nazev) ? mojeMisto.nazev : '';
          var popis = 'Vzdušnou čarou od vašeho místa' + (nazev ? ' (' + nazev + ')' : '');
          return '<span class="opp-km" title="' + esc(popis) + '">'
            + (km < 1 ? '<1' : Math.round(km)) + ' km od vás</span>';
        }());

      var perM2Html = perM2 ? '<span class="opp-perm2"' + zaMetrTitul(d) + '>' + fmt(perM2) + ' Kč/m²</span>' : '';

      var chips = [];

      var kdeKarty = '';

      var srovnaniModel = null;
      if (isFeatured(d)) chips.push('<span class="opp-feat">Zvýrazněno</span>');
      if (cd) chips.push(cd);

      var _zm = window.PKZlevneni ? window.PKZlevneni.zmena(d) : null;

      if (_zm) chips.push('<span class="' + (_zm.podezrela ? 'opp-overit'
        : (_zm.dolu ? 'opp-zlevneno' : 'opp-zdrazeno'))
        + '" title="' + esc(window.PKZlevneni.popis(_zm, fmt)) + '">'
        + esc(window.PKZlevneni.text(_zm)) + '</span>');

      var _odhadPochybny = MODEL && (function () {
        var x = MODEL.odhad(d);
        return !!(x && x.podleVelikosti && (x.pochybna || x.nejisty));
      })();

      var _uredni = !!(MODEL && MODEL.spravniCena && MODEL.spravniCena(d));
      var varujemeOCene = !!(MODEL && MODEL.neduveryhodna(d) && !_odhadPochybny && !d.podil && !_uredni);
      if (_uredni) {
        chips.push('<span class="opp-urad" title="Cenu stanovil úřad podle § 12 zákona o Státním pozemkovém úřadu, ne trh — za tuhle cenu prodává SPÚ oprávněné osobě. S cenami na trhu se neporovnává.">úřední cena (§ 12)</span>');
      }
      if (varujemeOCene) {
        chips.push('<span class="opp-overit" title="Cena za m² je hluboko pod obvyklou — bývá to spoluvlastnický podíl, pozemek bez přístupu nebo chyba v inzerátu">cena k ověření</span>');
      }
      var _od = (MODEL && !_uredni) ? MODEL.odhad(d) : null;

      if (_od && _od.podleVelikosti && _od.pochybna) {
        chips.push('<span class="opp-overit" title="Cena je o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou cenou podobných pozemků — to už nebývá sleva, ale spoluvlastnický podíl, jiná výměra v dražbě nebo chyba v inzerátu. Ověřte si podklady.">' +
          'ověřit cenu</span>');
      } else if (_od && _od.podleVelikosti && _od.nejisty && _od.podOdhadem >= 25 && !_od.podil) {

        chips.push('<span class="opp-overit" title="Cena vychází o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou, jenže ceny podobných pozemků v okolí se mezi sebou liší násobky — odhad je proto jen hrubý. Ověřte si podklady.">' +
          'cena k ověření</span>');
      } else if (_od && _od.podleVelikosti && _od.podOdhadem >= 25 && !_od.podil) {

        srovnaniModel = { uroven: _od.uroven, kde: _od.kde };
        kdeKarty = kdeSrovnani(_od);
        chips.push('<span class="opp-deal" data-kde="' + esc(kdeKarty) + '" title="Cena je o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou cenou podobných pozemků ' + esc(kdeKarty || 'v okolí') + '">−' + _od.podOdhadem + '\u00a0% proti okolí</span>');
      } else if (perM2 && dealMax && perM2 <= dealMax && !varujemeOCene && !_uredni) {

        var _di = dealInfo(d);
        srovnaniModel = _di ? { uroven: _di.uroven, kde: _di.kde } : null;
        kdeKarty = kdeSrovnani(_di);

        var _zKolika = (_di && _di.sample > 0) ? ' (' + _di.sample + ' ' + (_di.sample >= 2 && _di.sample <= 4 ? 'nabídky' : 'nabídek') + ')' : '';

        var _skup = (window.PK_CENY && window.PK_CENY.skupinaText)
          ? ' ' + window.PK_CENY.skupinaText(d.type) : '';
        chips.push('<span class="opp-deal" data-kde="' + esc(kdeKarty) + '" title="' +
          (_di && _di.cheaper >= 70
            ? 'Levnější než ' + _di.cheaper + '\u00a0% pozemků téhož druhu' + _skup + ' ' + esc(kdeKarty || 'v okolí') + _zKolika
            : 'Cena za m² patří k nejnižším u pozemků téhož druhu' + _skup + ' ' + esc(kdeKarty || 'v okolí')) + '">' +
          (_di && _di.cheaper >= 70 ? 'levnější než ' + _di.cheaper + '\u00a0%' : 'výhodná cena') + '</span>');
      }

      if (d.podil) {
        chips.push('<span class="opp-podil" title="Podle popisu inzerátu se prodává spoluvlastnický podíl, ne celý pozemek — velikost podílu si ověřte v katastru">'
          + (d.zlomek ? 'podíl ' + esc(d.zlomek) : 'podíl') + '</span>');
      }
      if (hot) chips.push('<span class="opp-hot">Doporučujeme</span>');

      if (jeNovy(d)) chips.unshift('<span class="opp-nove">Nové</span>');

      var poznTxt = '';
      if (window.PKPoznamky && window.PKPoznamky.text) {
        try { poznTxt = window.PKPoznamky.text(d) || ''; } catch (e) { poznTxt = ''; }
      }

      if (chips.length > 3) chips = chips.slice(0, 3);
      chips = jednaBarva(chips);
      if (jeSkryty(d)) li.classList.add('je-skryty');
      li.innerHTML =

        '<div class="opp-media">' +
          mapThumb(d) +
        '</div>' +

          '<button type="button" class="opp-fav' + (isFav(d) ? ' on' : '') + '" aria-label="' + (isFav(d) ? 'Uloženo — odebrat z uložených' : 'Uložit pozemek') + '">' + BM_SVG +

          '<span class="os-t">' + (isFav(d) ? 'Uloženo' : 'Uložit') + '</span></button>' +
          '<button type="button" class="opp-skryt" aria-label="' + (jeSkryty(d) ? 'Vrátit do seznamu' : 'Skrýt — tenhle mě nezajímá') + '" title="' + (jeSkryty(d) ? 'Vrátit do seznamu' : 'Skrýt — tenhle mě nezajímá') + '">' +

          '<span class="os-ic" aria-hidden="true">' + (jeSkryty(d) ? '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-vratit"/></svg>' : '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg>') + '</span>' +
          '<span class="os-t">' + (jeSkryty(d) ? 'Vrátit' : 'Skrýt') + '</span></button>' +

        '<div class="opp-body">' +

          '<div class="opp-nadpis">' +

            '<b class="opp-druh"><a class="opp-odkaz" href="' + esc(inzeratUrl(d))
              + '" aria-label="' + esc(jmenoOdkazu(d, druhCap)) + '">'
              + PKCisteni.sazba(esc(PKCisteni.hlavaNabidky(druhCap || 'Pozemek', d.type))) + '</a></b>' +
            '<span class="opp-figures">' + figs + '</span>' +
          '</div>' +

          '<div class="opp-meta">' +

            '<span class="opp-place">' + PKCisteni.sazba(d.place) +
              (jeVidene ? '<i class="opp-videne" title="Tenhle pozemek jste už otevřeli">už otevřeno</i>' : '') +
            '</span>' +

            (mistoRadek(d) ? ' <span class="opp-loc">' + mistoRadek(d) + '</span>' : '') +

            (sub ? '<span class="opp-sub">' + PKCisteni.sazba(esc(sub)) + '</span>' : '') +
          '</div>' +

          '<div class="opp-cenarad">' +
            '<div class="opp-price">' + fmt(d.price) + ' Kč' + '</div>' + perM2Html +
          '</div>' +
          (chips.length ? '<div class="opp-chips">' + chips.join('') + '</div>' : '') +

          (poznTxt ? '<div class="opp-pozn-radek" title="Moje poznámka k tomuhle pozemku">' +

            '<span class="visually-hidden">Moje poznámka: </span>' +
            '<span class="opp-pozn-txt">' + esc(poznTxt) + '</span>' +
            '<button type="button" class="opp-pozn-vic" aria-expanded="false">víc</button>' +
          '</div>' : '') +
        '</div>';

      function openInzerat() { gotoInzerat(d); }
      li.addEventListener('click', function (e) {

        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openInzerat();
      });
      li.addEventListener('mouseenter', function () { highlightList(d._id); });
      var poznVic = li.querySelector('.opp-pozn-vic');
      if (poznVic) poznVic.addEventListener('click', function (e) {

        e.stopPropagation();
        var radek = poznVic.parentNode;
        var cele = radek.classList.toggle('je-cele');
        poznVic.setAttribute('aria-expanded', cele ? 'true' : 'false');
        poznVic.textContent = cele ? 'míň' : 'víc';
      });
      var favBtn = li.querySelector('.opp-fav');
      if (favBtn) favBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleFav(d);
        var on = isFav(d);
        favBtn.classList.toggle('on', on);
        favBtn.setAttribute('aria-label', on ? 'Uloženo — odebrat z uložených' : 'Uložit pozemek');

        var slovo = favBtn.querySelector('.os-t');
        if (slovo) slovo.textContent = on ? 'Uloženo' : 'Uložit';
        if (favOnly) renderList();
      });
      var skrytBtn = li.querySelector('.opp-skryt');
      if (skrytBtn) skrytBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var bylSkryty = jeSkryty(d);
        prepniSkryty(d);
        renderList();

        if (!bylSkryty) {
          showToast('Pozemek skrytý z výpisu', { text: 'Vrátit', fn: function () {
            if (odskryj(d)) renderList();
          } });
        }
      });

      karticky.push({ srovnani: srovnaniModel, okres: d.okres });
      listEl.appendChild(li);
    });
    try { window.PK_KARTY = karticky; } catch (e) {}

    var poznRadky = listEl.querySelectorAll('.opp-pozn-radek');
    if (poznRadky.length) {
      var prelevaSe = [];
      for (var pi = 0; pi < poznRadky.length; pi++) {
        var txt = poznRadky[pi].querySelector('.opp-pozn-txt');
        prelevaSe.push(txt ? (txt.scrollHeight - txt.clientHeight > 1) : false);
      }
      for (var pj = 0; pj < poznRadky.length; pj++) {
        poznRadky[pj].classList.toggle('ma-vic', prelevaSe[pj]);
      }
    }

    var mvCount = document.getElementById('mvt-count'); if (mvCount) mvCount.textContent = matched ? '(' + fmt(matched) + ')' : '';

    var pripisky = '';

    var tlacitka = '';
    var novych = pocetNovych();
    if (novych) pripisky += ' <span class="mc-nove">' + fmt(novych) + ' ' +
      (novych === 1 ? 'nový od minule' : (novych >= 2 && novych <= 4 ? 'nové od minule' : 'nových od minule')) + '</span>';

    if (favOnly) pripisky += ' <span class="mc-pozn">'
      + (jePrihlasen() ? 'uloženo na vašem účtu' : 'uloženo jen v tomhle prohlížeči') + '</span>';

    if (sortMode === 'demand' && matched) pripisky += ' <span class="mc-pozn">pořadí se střídá každý den</span>';
    if (matched === 0) pripisky = '';

    if (skryte.length) tlacitka += '<button type="button" class="mc-nastroj" id="mc-skryte">' +
      ikonaNastroje(ukazSkryte ? 'zakryt' : 'odkryt') +
      (ukazSkryte ? 'Schovat skryté' : 'Zobrazit skryté (' + skryte.length + ')') + '</button>';

    var proslychStranou = 0;
    if (!ukazProsle) {
      ukazProsle = true;
      try {
        for (var pi = 0; pi < DATA.length; pi++) {
          var pd = DATA[pi];
          if (jeProsle(pd) && visible(pd) && (!selectedKraj || (pd._gkraj || krajOf(pd)) === selectedKraj)) proslychStranou++;
        }
      } finally { ukazProsle = false; }
    }

    if (proslychStranou || ukazProsle) tlacitka += '<button type="button" class="mc-nastroj" id="mc-prosle">' +
      ikonaNastroje('prosle') +
      (ukazProsle ? 'Schovat dražby po termínu'
                  : 'Dražby po termínu (' + proslychStranou + ')') + '</button>';

    var podobnychStranou = 0;
    var _pnNazev = (!mistoFiltr && !ukazPodobne) ? presnyNazev() : null;
    if (_pnNazev) {
      ukazPodobne = true;
      try {
        for (var qi = 0; qi < DATA.length; qi++) {
          var qd = DATA[qi];
          if (!jePresna(qd, _pnNazev) && visible(qd)
            && (!selectedKraj || (qd._gkraj || krajOf(qd)) === selectedKraj)) podobnychStranou++;
        }
      } finally { ukazPodobne = false; }
    }

    if (podobnychStranou || ukazPodobne) tlacitka += '<button type="button" class="mc-nastroj" id="mc-podobne"'
      + ' aria-label="' + (ukazPodobne ? 'Jen přesný název'
          : 'Zobrazit i podobné názvy (' + podobnychStranou + ')') + '">'
      + ikonaNastroje('podobne')
      + (ukazPodobne
          ? '<span class="mc-popis">Jen přesný<span class="mc-dl"> název</span></span>'
          : '<span class="mc-popis">Podobné<span class="mc-dl"> názvy</span>'
            + '<span class="mc-pocet"> (' + podobnychStranou + ')</span></span>')
      + '</button>';

    if (matched) tlacitka += '<button type="button" class="mc-nastroj" id="mc-vyvoz"'
      + ' aria-label="Stáhnout výběr (' + fmt(matched) + ')">'

      + ikonaNastroje('vyvoz') + '<span class="mc-popis">Stáhnout<span class="mc-dl"> výběr<span class="mc-pocet"> (' + fmt(matched) + ')</span></span></span></button>';

    if (matched >= 5) tlacitka = '<button type="button" class="mc-nastroj mc-rychly" id="mc-rychly"'
      + ' aria-label="Procházet po jednom">'
      + ikonaNastroje('rychly') + '<span class="mc-popis">Procházet<span class="mc-dl"> po jednom</span></span></button>' + tlacitka;

    countEl.innerHTML = (matched === 0 ? '<span>Nic nenalezeno</span>' : '')

      + (matched ? '<span class="mc-sub"><b class="mc-cislo">' + fmt(matched)
          + '</b> na mapě</span>' : '')
      + pripisky;

    var obalRazeni = sortEl && ((sortEl.closest && sortEl.closest('.cdd')) || sortEl);
    if (obalRazeni) obalRazeni.hidden = (matched === 0);

    ohlasVysledky(matched);

    var akceEl = document.getElementById('mc-akce') || countEl;
    if (akceEl !== countEl) akceEl.innerHTML = tlacitka;
    else if (tlacitka) countEl.innerHTML += '<span class="mc-akce">' + tlacitka + '</span>';
    var vb = akceEl.querySelector('#mc-vyvoz');
    if (vb) vb.addEventListener('click', function (e) { e.stopPropagation(); stahniTabulku(); });
    pripravModulPoRuce(vb, 'vyvoz', 'PKVyvoz');
    var rb = akceEl.querySelector('#mc-rychly');
    if (rb) rb.addEventListener('click', function (e) { e.stopPropagation(); otevriRychly(); });
    pripravModulPoRuce(rb, 'rychly', 'PKRychly');
    var sb = akceEl.querySelector('#mc-skryte');
    if (sb) sb.addEventListener('click', function (e) { e.stopPropagation(); ukazSkryte = !ukazSkryte; renderList(); });
    var pb = akceEl.querySelector('#mc-prosle');
    if (pb) pb.addEventListener('click', function (e) { e.stopPropagation(); ukazProsle = !ukazProsle; renderList(); });
    var qb = akceEl.querySelector('#mc-podobne');
    if (qb) qb.addEventListener('click', function (e) { e.stopPropagation(); ukazPodobne = !ukazPodobne; renderList(); });

    srovnejOvladani();
    if (matched === 0) {

      var anyFilter = jeNecoZapnute();
      var emptyMsg;
      if (okoliAktivni()) {

        var km0 = mojeMisto.km || 10;
        var vetsi = [5, 10, 20, 50, 100].filter(function (k) { return k > km0; });
        var navrh = null;
        for (var vi = 0; vi < vetsi.length; vi++) {
          var kolik = DATA.filter(function (d) { return visibleBezOkoli(d) && kmOd(mojeMisto, d) <= vetsi[vi]; }).length;
          if (kolik > 0) { navrh = { km: vetsi[vi], kolik: kolik }; break; }
        }

        emptyMsg = 'Do ' + km0 + ' km od vašeho místa' +
          (mojeMisto.nazev ? ' (' + esc(mojeMisto.nazev) + ')' : '') + ' teď nic není.' +
          (navrh ? ' Do ' + navrh.km + ' km ' + (navrh.kolik === 1 ? 'je 1 pozemek' :
            (navrh.kolik >= 2 && navrh.kolik <= 4 ? 'jsou ' + navrh.kolik + ' pozemky' : 'je ' + navrh.kolik + ' pozemků')) + '.'
            : ' Ani ve větším okruhu zatím nic.');
        listEl.innerHTML = '<li class="map-count mc-prazdno">' + emptyMsg +
          (navrh ? '<br><button type="button" id="okoli-vic" class="reset-btn">Zvětšit okruh na ' + navrh.km + ' km</button>' : '') +
          '<br><button type="button" id="okoli-pryc" class="reset-btn">Zobrazit celou ČR</button></li>';
        var vb = listEl.querySelector('#okoli-vic');
        if (vb) vb.addEventListener('click', function () {
          mojeMisto.km = navrh.km;
          if (!ulozMisto(mojeMisto)) hlasNeulozeneMisto('Okruh');
          vykresliMistoNaMape(); ramujMisto(); updateKrajHead(); renderList();
        });
        var pb = listEl.querySelector('#okoli-pryc');
        if (pb) pb.addEventListener('click', vypniOkoli);
        prepocitejCipy();
        prekresliVybaveni();
        return;
      }
      var opravaNav = (anyFilter && searchTerm && HL.mysleliJste) ? HL.mysleliJste(DATA, searchTerm) : null;
      var vinik = anyFilter ? nejvicOmezuje() : null;
      if (favOnly && !favCount()) {
        emptyMsg = 'Zatím nemáte uložený žádný pozemek. Klepněte u nabídky na záložku a najdete ho tady.';
      } else if (anyFilter) {
        emptyMsg = 'Nic neodpovídá vybraným filtrům. Zkuste je zmírnit — třeba zvýšit cenu, zvětšit rozsah výměry nebo vybrat „Vše".';

        if (vinik) {

          emptyMsg = 'Nic nesedí všem podmínkám naráz. Nejvíc omezuje <b>' + esc(vinik.nazev) + '</b>'
            + ' — bez tohoto filtru by ' + (vinik.n === 1 ? 'zbyla <b>1</b> nabídka' : 'jich bylo <b>' + fmt(vinik.n) + '</b>') + '.';
        }

        if (opravaNav) emptyMsg = 'Pro „' + esc(searchTerm) + '" nic nemáme. Mysleli jste <b>' + esc(opravaNav) + '</b>?';
      } else {
        emptyMsg = 'Tady zrovna nic není. Příležitostí přibývá každý týden — zkuste to za pár dní.';
      }
      listEl.innerHTML = '<li class="map-count mc-prazdno">' + emptyMsg +
        (opravaNav ? '<br><button type="button" id="hledat-opravu" class="reset-btn">Hledat ' + esc(opravaNav) + '</button>' : '') +
        (vinik && !opravaNav ? '<br><button type="button" id="pusti-vinika" class="reset-btn">Zrušit ' + esc(vinik.ctvrty) + '</button>' : '') +
        (anyFilter ? '<br><button type="button" id="reset-filtry" class="reset-btn">Zrušit filtry</button>' : '') + '</li>';
      var pv = listEl.querySelector('#pusti-vinika');
      if (pv) pv.addEventListener('click', function () { vinik.vypni(); renderList(); });
      var ob = listEl.querySelector('#hledat-opravu');
      if (ob) ob.addEventListener('click', function () {
        searchEl.value = opravaNav; nastavHledani(opravaNav); renderList();
      });
      var eb = listEl.querySelector('#reset-filtry');
      if (eb) eb.addEventListener('click', resetFilters);
    } else if (stran > 1) {

      var pat = document.createElement('li');
      pat.className = 'opp-strany';
      var jePrvni = stranka === 0, jePosledni = stranka >= stran - 1;
      pat.innerHTML =
        '<button type="button" class="ops-btn" data-krok="-1"' + (jePrvni ? ' disabled' : '') + '>'
          + '<span aria-hidden="true">‹</span> Předchozí</button>'
        + '<span class="ops-kde">Strana <b>' + fmt(stranka + 1) + '</b> z\u00a0' + fmt(stran) + '</span>'
        + '<button type="button" class="ops-btn" data-krok="1"' + (jePosledni ? ' disabled' : '') + '>'
          + 'Další <span aria-hidden="true">›</span></button>';
      listEl.appendChild(pat);
      pat.querySelectorAll('.ops-btn').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.disabled) return;
          stranka += Number(b.getAttribute('data-krok'));
          renderList();

          scrollNaVypis();

          var prvni = document.querySelector('#opp-list .opp-item .opp-odkaz')
            || document.querySelector('#opp-list .opp-item');
          if (prvni) { try { prvni.focus({ preventScroll: true }); } catch (e) { try { prvni.focus(); } catch (e2) {} } }
        });
      });
      var more = document.createElement('li');
      more.className = 'opp-more';
      more.textContent = '…nebo si celou nabídku projděte na mapě';
      listEl.appendChild(more);
    }
    nastrojeDoHlavicky();
    prepocitejCipy();
    prekresliVybaveni();
    prekresliOvladani();
    prekresliChipy();
    prekresliAkceFiltru(matched);
    vratZamereni(zamereni);
    renderOdesly();
  }

  var ODESLY_SLIB = null, ODESLY_DATA = null;
  function dejOdesle() {
    if (ODESLY_SLIB) return ODESLY_SLIB;
    ODESLY_SLIB = loadJSON('data/zmizele.json').then(function (z) {
      ODESLY_DATA = (z && Array.isArray(z.zmizele)) ? z : { zmizele: [], dni: 90 };
      return ODESLY_DATA;
    }).catch(function () { ODESLY_DATA = { zmizele: [], dni: 90 }; return ODESLY_DATA; });
    return ODESLY_SLIB;
  }

  function tvaryKlicu(seznam) {
    var presne = {}, hrube = {};
    (seznam || []).forEach(function (k) {
      if (!k) return;
      k = String(k);
      presne[k] = 1;
      var i = k.indexOf('#v');
      if (i < 0) hrube[k] = 1;
      else if (k.charAt(i + 2) === '0') hrube[k.slice(0, i)] = 1;
    });
    return { presne: presne, hrube: hrube };
  }

  var odeslyVse = false;
  function renderOdesly() {
    var box = document.getElementById('odesly');
    if (!box) return;

    if (!favOnly) { box.hidden = true; box.innerHTML = ''; return; }
    var poznKlice = (window.PKPoznamky && PKPoznamky.vsechny)
      ? Object.keys(PKPoznamky.vsechny()) : [];
    if (!favs.length && !poznKlice.length) { box.hidden = true; box.innerHTML = ''; return; }
    dejOdesle().then(function (z) {
      if (!favOnly) { box.hidden = true; box.innerHTML = ''; return; }
      var moje = tvaryKlicu(favs.concat(poznKlice));
      var nalez = (z.zmizele || []).filter(function (x) {
        if (moje.presne[x.klic]) return true;
        return !!moje.hrube[String(x.klic || '').split('#v')[0]];
      });
      if (!nalez.length) { box.hidden = true; box.innerHTML = ''; return; }

      var ukazat = odeslyVse ? nalez : nalez.slice(0, 10);

      var html = '<h3 class="odesly-h">Odešlo z\u00a0nabídky: ' + nalez.length + '\u00a0'
        + plPozemek(nalez.length) + ' z\u00a0vašich uložených</h3>'
        + '<ul class="odesly-list">';
      ukazat.forEach(function (x) {
        var pk = String(x.klic || '').split('#v')[0];
        var casti = pk.split('|');
        var misto = casti[0] || 'Pozemek';
        var okres = casti[2] || '';
        var radek = [x.vymera ? fmt(x.vymera) + '\u00a0m²' : '',
          x.cena ? fmt(x.cena) + '\u00a0Kč' : ''].filter(Boolean).join(' · ');
        html += '<li class="odesly-i"><a href="' + esc(x.soubor) + '">'
          + '<span class="odesly-m">' + esc(misto)
          + (okres && okres !== misto ? ' <span class="odesly-o">okres ' + esc(okres) + '</span>' : '')
          + '</span>'
          + (radek ? '<span class="odesly-c mono">' + radek + '</span>' : '')
          + '<span class="odesly-d">odešlo ' + esc(denCeskyKratky(x.kdy)) + '</span>'
          + '</a></li>';
      });
      html += '</ul>';
      if (nalez.length > ukazat.length) {
        html += '<p class="odesly-vic vic-pocet">a ' + (nalez.length - ukazat.length) + ' další</p>'
          + '<p class="vic-akce"><button type="button" class="vic-btn" id="odesly-vse">'
          + 'Zobrazit všech ' + nalez.length + '</button></p>';
      }

      html += '<p class="odesly-pozn">Stránka u\u00a0každé zůstává, takže si ji můžete otevřít. '
        + 'Dál než ' + (z.dni || 90) + '\u00a0dní dozadu ale historie nejde — starší stránky se mažou.</p>';
      box.innerHTML = html;
      box.hidden = false;
      var vse = box.querySelector('#odesly-vse');
      if (vse) vse.addEventListener('click', function () { odeslyVse = true; renderOdesly(); });
    });
  }

  function denCeskyKratky(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    return Number(m[3]) + '.\u00a0' + Number(m[2]) + '.\u00a0' + m[1];
  }

  function nastrojeDoHlavicky(zmerit) {
    var a = document.getElementById('mc-akce');

    var hlavicka = document.querySelector('.ms-vysledky');
    if (!a || !hlavicka) return;
    a.classList.remove('mc-akce-vlozka');
    if (a.parentNode !== hlavicka) hlavicka.appendChild(a);
    if (!a.getAttribute('data-stin')) { a.setAttribute('data-stin', 'ano'); rsStin(a); return; }
    if (zmerit === false) return;
    var prepni = function () {
      a.classList.toggle('je-dal', a.scrollWidth - a.clientWidth - a.scrollLeft > 8);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(prepni);
    else prepni();
  }

  function resetFilters() {
    activeType = 'all'; druhVybrane = []; katVybrane = []; maxPrice = 0; minArea = 0; urgentOnly = false; nastavHledani(''); favOnly = false;
    stranka = 0;
    if (searchEl) searchEl.value = '';

    minPrice = 0; maxArea = 0;

    omezeni().forEach(function (o) { if (typeof o.vypni === 'function') o.vypni(); });
    [cenaEl, cenaOdEl, areaEl, areaDoEl].forEach(function (el) { if (el) el.value = ''; });

    zadaneVybaveni = []; jenCelek = false;
    if (cenaEl) cenaEl.dispatchEvent(new Event('pk-reset'));
    if (urgentEl) { urgentEl.classList.remove('on'); urgentEl.setAttribute('aria-pressed', 'false'); }
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      pilulkaStav(b, b.getAttribute('data-type') === 'all');
    });
    refreshFavBtn();
    renderList();
  }

  function gotoInzerat(d) {
    if (!d) return;

    try {

      sessionStorage.setItem('pk_open', JSON.stringify({
        place: d.place, okres: d.okres, cast: d.cast, parcel: d.parcel, druh: d.druh,
        price: d.price, area: d.area, type: d.type, lat: d.lat, lng: d.lng,

        extra: d.extra, featured: d.featured,

        contact: d.contact,
        site: d.site, features: d.features, access: d.access,
        podil: d.podil, zlomek: d.zlomek, photos: d.photos,
        description: d.description, _lid: d._lid
      }));

      var c = map.getCenter();
      sessionStorage.setItem('pk_map_return', JSON.stringify({
        lat: c.lat, lng: c.lng, z: map.getZoom(), kraj: selectedKraj || null,

        krajVypis: krajProVypis || null, t: Date.now(),

        y: Math.round(window.scrollY || window.pageYOffset || 0)
      }));
    } catch (e) {}

    location.href = inzeratUrl(d);
  }

  function inzeratUrl(d) {
    return 'pozemek.html?p=' + encodeURIComponent(pkey(d)) + '&ll=' + d.lat + ',' + d.lng
      + (isFinite(d.area) ? '&v=' + Math.round(d.area) : '')
      + (isFinite(d.price) ? '&c=' + Math.round(d.price) : '')
      + (d._lid ? '&l=' + encodeURIComponent(d._lid) : '');
  }

  function jmenoOdkazu(d, druhCap) {
    var casti = [PKCisteni.hlavaNabidky(druhCap || 'Pozemek', d.type), d.place];
    if (isFinite(d.price)) casti.push(fmt(d.price) + '\u00a0Kč');
    casti.push(hasArea(d) ? areaTxt(d) : 'výměra neuvedena');
    return casti.join(', ');
  }

  function openParcel(target) {
    if (!target) return;
    var k = krajOf(target);
    if (k) selectKraj(k, true);
    highlightShape(target);

    function frame() {
      map.invalidateSize();
      map.setView([target.lat, target.lng], 15, { animate: false });
    }
    frame();
    updateMapView();
    highlightMarker(target._id);
    highlightList(target._id);
    if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'center' }); }, 150);

    setTimeout(frame, 500);
  }

  function cleanUrl() { try { history.replaceState(null, '', location.pathname); } catch (e) {} }

  var rvStav = null, rvVrstva = null, rvOdlet = null;

  var rvFavZPoznamky = false;
  function rvPrvek(id) { return document.getElementById(id); }

  function rvBezPohybu() {
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  var rvPoznamkyZkusit = true;
  var rvOtvirac = null, rvZamcen = false;

  function otevriRychly() {
    rvVrstva = rvPrvek('rv-vrstva');
    if (!rvVrstva) return;

    rvOtvirac = otviracZapamatuj() || rvOtvirac;
    if (!window.PKRychly || (rvPoznamkyZkusit && !window.PKPoznamky)) {
      var sliby = [dotahniModul('rychly', 'PKRychly')];
      if (rvPoznamkyZkusit && !window.PKPoznamky) {
        rvPoznamkyZkusit = false;
        sliby.push(dotahniModul('poznamky', 'PKPoznamky').catch(function () {}));
      }
      Promise.all(sliby).then(otevriRychly, function () {
        showToast('Rychlý výběr se nepodařilo načíst — zkuste to prosím znovu');
      });
      return;
    }
    rvNalozDavku();

    if (!rvZamcen) { zamkniTab(rvVrstva); rvZamcen = true; }
    rvVrstva.hidden = false;
    document.body.style.overflow = 'hidden';
    var z = rvPrvek('rv-zavrit');
    if (z) { try { z.focus(); } catch (e) {} }
    vrstvaOtevrena('rychly', function () { zavriRychly(true); });
  }

  function rvNalozDavku() {
    var pomer = { jeSkryty: jeSkryty, jeUlozeny: isFav };
    var karty = PKRychly.balicek(posledniVyber, pomer);
    rvStav = PKRychly.stav(karty, PKRychly.nerozhodnutych(posledniVyber, pomer));
    rvHlaska('', '');
    rvKresli();
  }
  function zavriRychly(zHistorie) {
    if (!rvVrstva || rvVrstva.hidden) return;
    if (!zHistorie) { vrstvaZavrena('rychly'); return; }
    rvVrstva.hidden = true;
    document.body.style.overflow = '';
    rvStav = null;
    if (rvOdlet) { clearTimeout(rvOdlet); rvOdlet = null; }
    renderList();

    otviracZamer(rvOtvirac);
    rvOtvirac = null;
  }

  function tvarNabidek(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['nabídku', 'nabídky', 'nabídek']) : 'nabídek';
  }
  function tvarPozemku(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['pozemek', 'pozemky', 'pozemků']) : 'pozemků';
  }

  function tvarRadku(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['řádek', 'řádky', 'řádků']) : 'řádků';
  }
  function tvarBodu(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['bod', 'body', 'bodů']) : 'bodů';
  }

  function rvHlavicka(zmena) {
    if (!rvStav) return;
    var d = PKRychly.aktualni(rvStav);
    var delka = PKRychly.delkaDavky(rvStav);
    var hotovych = delka - PKRychly.zbyva(rvStav);
    var zb = rvPrvek('rv-zbyva');
    if (zb) zb.textContent = d ? ('Karta ' + PKRychly.poradi(rvStav) + ' z ' + delka)
      : (delka ? 'Dávka hotová' : 'Není co třídit');
    var pr = rvPrvek('rv-pruh');
    if (pr) pr.style.width = (delka ? Math.round(hotovych / delka * 100) : 0) + '%';
    var souh = PKRychly.souhrn(rvStav);
    var bil = rvPrvek('rv-bilance');
    if (bil) {
      bil.innerHTML = souh.celkem

        ? ('<span class="rvb-ano' + (zmena === 'uloz' ? ' zmena' : '') + '">' + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zalozka"/></svg>' + souh.ulozeno + '</span>'
          + '<span class="rvb-ne' + (zmena === 'skryj' ? ' zmena' : '') + '">' + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg>' + souh.skryto + '</span>')
        : '';
    }
    var zpetBtn = rvPrvek('rv-zpet');
    if (zpetBtn) zpetBtn.disabled = !PKRychly.lzeZpet(rvStav);
    ['rv-ne', 'rv-ano'].forEach(function (id) { var b = rvPrvek(id); if (b) b.disabled = !d; });
  }

  function rvKresli(zmena) {
    rvHlavicka(zmena);
    var deck = rvPrvek('rv-deck');
    if (!deck || !rvStav) return;
    var d = PKRychly.aktualni(rvStav);
    var napoveda = document.querySelector('.rv-napoveda');
    if (!d) {
      deck.innerHTML = rvKonecHtml();

      rvHlaska('', '');
      if (napoveda) napoveda.hidden = true;
      return;
    }
    if (napoveda) napoveda.hidden = false;
    var zaM2 = zaMetr(d);
    var poznTed = '';
    try { if (window.PKPoznamky && window.PKPoznamky.text) poznTed = window.PKPoznamky.text(d) || ''; } catch (e) {}
    var S = window.PK_SNIMEK;
    var obraz = S ? S.html(d, { sirka: 460, vyska: 307, barva: (TYPE[d.type] || {}).color, id: 'rv' }) : '';

    var duchu = Math.min(2, PKRychly.zbyva(rvStav) - 1);
    var duchove = '';
    for (var i = duchu; i >= 1; i--) duchove += '<div class="rv-duch rv-duch' + i + '" aria-hidden="true"></div>';
    deck.innerHTML = '<div class="rv-stoh">' + duchove

      + '<article class="rv-karta" id="rv-karta" data-pk="' + esc(pkey(d)) + '"'

      + ' data-druh="' + esc(String(d.druh == null ? '' : d.druh)) + '">'
      + '<div class="rv-obraz">' + obraz
        + '<span class="opp-badge ' + d.type + '">' + esc((TYPE[d.type] || {}).label || '') + '</span>'
        + '<span class="rv-razitko ano" aria-hidden="true">Uloženo</span>'
        + '<span class="rv-razitko ne" aria-hidden="true">Tenhle ne</span></div>'

      + '<div class="rv-telo">'
        + '<div class="rv-nadpis"><b class="rv-druh">'
          + PKCisteni.sazba(esc(PKCisteni.hlavaNabidky(
              (katNadpis(d) || (d.druh ? d.druh.charAt(0).toUpperCase() + d.druh.slice(1) : '')) || 'Pozemek', d.type)))
          + '</b>'
          + (d.area > 0 ? '<span class="rv-figures">\u00b7\u00a0' + fmt(d.area) + '\u00a0m²</span>' : '')
        + '</div>'
        + '<div class="rv-misto"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>'
          + esc(d.place || '')
          + (d.okres && d.okres !== d.place ? '<span class="rv-okres">\u00b7\u00a0okres ' + esc(d.okres) + '</span>' : '')
        + '</div>'
        + '<div class="rv-cenarad"><div class="rv-cena">' + fmt(d.price) + '\u00a0Kč</div>'
          + (zaM2 != null ? '<span class="rv-zam2">' + fmt(Math.round(zaM2)) + '\u00a0Kč/m²</span>' : '')
        + '</div>'

        + (window.PKPoznamky ? ('<div class="rv-pozn-box">'
            + '<button type="button" class="rv-pozn-vyzva" id="rv-pozn-vyzva"'
              + (poznTed ? ' hidden' : '') + '>Přidat poznámku</button>'
            + '<textarea class="rv-pozn" id="rv-pozn" rows="2" maxlength="2000"'
              + (poznTed ? '' : ' hidden')
              + ' placeholder="Proč si ho nechávám…"'
              + ' aria-label="Moje poznámka k pozemku">' + esc(poznTed) + '</textarea>'

            + '<div class="rv-pozn-akce"' + (poznTed ? '' : ' hidden') + ' id="rv-pozn-akce">'
              + '<button type="button" class="rv-pozn-ulozit" id="rv-pozn-ulozit" disabled>'
                + RV_FAJFKA + '<span class="rv-pozn-ulozit-t">Uložit</span></button>'
              + '<span class="rv-pozn-stav" id="rv-pozn-stav" role="status" aria-live="polite"></span>'
            + '</div>'
          + '</div>') : '')
      + '</div></article></div>';
    rvChytejPrst();
    rvPoznamka(d);
  }

  function rvPoznamka(d) {
    var pole = rvPrvek('rv-pozn');
    var vyzva = rvPrvek('rv-pozn-vyzva');
    var stav = rvPrvek('rv-pozn-stav');
    var akce = rvPrvek('rv-pozn-akce');
    var ulozit = rvPrvek('rv-pozn-ulozit');
    var ulozitT = ulozit ? ulozit.querySelector('.rv-pozn-ulozit-t') : null;
    if (!pole || !window.PKPoznamky) return;
    if (vyzva) vyzva.addEventListener('click', function () {
      vyzva.hidden = true;
      pole.hidden = false;
      if (akce) akce.hidden = false;
      try { pole.focus(); } catch (e) {}
    });
    var puvodni = pole.value, cas = null, zhasni = null, prstNaTlacitku = false;

    rvFavZPoznamky = false;

    function srovnejTlacitko() {
      if (!ulozit) return;
      var zmeneno = pole.value !== puvodni;
      var jeText = !!pole.value.trim();
      ulozit.disabled = !zmeneno;
      ulozit.classList.toggle('je-ulozeno', !zmeneno && jeText);
      if (ulozitT) ulozitT.textContent = zmeneno
        ? (jeText ? 'Uložit' : 'Smazat') : (jeText ? 'Uloženo' : 'Uložit');
    }
    srovnejTlacitko();
    function uloz() {
      var t = pole.value;
      if (t === puvodni) { srovnejTlacitko(); return; }
      var ok = window.PKPoznamky.uloz(d, t);
      var pridano = false;
      if (ok && t.trim() && !isFav(d)) {
        toggleFav(d);
        pridano = isFav(d);
        if (pridano) rvFavZPoznamky = true;
      }
      puvodni = t;
      if (stav) {

        stav.textContent = ok
          ? (t.trim() ? (pridano ? 'i mezi vaše pozemky' : '') : 'smazáno')
          : 'nepovedlo se uložit';
        stav.classList.toggle('hotovo', !!ok);
        clearTimeout(zhasni);
        if (ok) zhasni = setTimeout(function () { stav.classList.remove('hotovo'); }, 2600);
      }
      srovnejTlacitko();
    }
    pole.addEventListener('input', function () {
      if (stav) { stav.textContent = '…'; stav.classList.remove('hotovo'); }
      srovnejTlacitko();
      clearTimeout(cas);
      cas = setTimeout(uloz, 600);
    });

    pole.addEventListener('blur', function () {
      if (prstNaTlacitku) return;
      clearTimeout(cas); uloz();
    });
    if (ulozit) {
      ulozit.addEventListener('pointerdown', function (e) {
        prstNaTlacitku = true; e.stopPropagation();
      });
      ulozit.addEventListener('click', function (e) {
        e.stopPropagation();
        prstNaTlacitku = false;
        clearTimeout(cas); uloz();
      });
      window.addEventListener('pointerup', function () {
        setTimeout(function () { prstNaTlacitku = false; }, 0);
      });
    }

    ['touchstart', 'touchmove', 'touchend', 'click'].forEach(function (u) {
      pole.addEventListener(u, function (e) { e.stopPropagation(); }, { passive: true });
    });
  }

  function rvKonecHtml() {
    var souh = PKRychly.souhrn(rvStav);
    var dal = PKRychly.zbyvaPoDavce(rvStav);
    var vety = [];
    if (souh.ulozeno) vety.push('<b>' + souh.ulozeno + '</b> ' + tvarPozemku(souh.ulozeno)
      + ' máte mezi uloženými (v menu „Uložené").');
    if (souh.skryto) vety.push('<b>' + souh.skryto + '</b> ' + tvarPozemku(souh.skryto)
      + ' se schovalo z výpisu; vrátí je tlačítko „Zobrazit skryté" nad seznamem.');
    if (!souh.celkem) vety.push('Nerozhodli jste nic — ve výpisu zůstalo všechno tak, jak bylo.');
    return '<div class="rv-konec"><h3>' + (souh.celkem ? 'Dávka hotová' : 'Není co třídit') + '</h3>'
      + '<p>' + vety.join(' ') + '</p>'
      + (dal ? '<p>Nerozhodnutých zbývá ' + fmt(dal) + ' ' + tvarNabidek(dal) + '.</p>'
        + '<button type="button" class="rv-dalsi" id="rv-dalsi">Projít dalších '
        + Math.min(dal, PKRychly.DAVKA) + '</button>' : '')
      + '</div>';
  }

  function rvChytejPrst() {
    var k = rvPrvek('rv-karta');
    if (!k) return;
    var x0 = null, dx = 0;
    k.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      x0 = e.touches[0].clientX; dx = 0;
    }, { passive: true });
    k.addEventListener('touchmove', function (e) {
      if (x0 == null || !e.touches || !e.touches.length) return;
      dx = e.touches[0].clientX - x0;
      k.style.transform = 'translateX(' + Math.round(dx) + 'px) rotate(' + (dx / 28).toFixed(2) + 'deg)';

      k.classList.toggle('chystam-ano', dx > 30);
      k.classList.toggle('chystam-ne', dx < -30);
    }, { passive: true });
    k.addEventListener('touchend', function () {
      if (x0 == null) return;
      var prah = Math.max(60, k.getBoundingClientRect().width * 0.22);
      var rozhodl = Math.abs(dx) >= prah;
      if (!rozhodl) {
        k.style.transform = '';
        k.classList.remove('chystam-ano', 'chystam-ne');
      }
      if (rozhodl) rvRozhodni(dx > 0 ? PKRychly.VPRAVO : PKRychly.VLEVO);
      x0 = null; dx = 0;
    }, { passive: true });
  }

  function rvHlaska(text, trida) {
    var h = rvPrvek('rv-stalo');
    if (h) { h.textContent = text; h.className = 'rv-stalo' + (trida ? ' ' + trida : ''); }
  }

  function rvRozhodni(smer) {
    if (!rvStav) return;
    if (rvOdlet) { clearTimeout(rvOdlet); rvOdlet = null; rvKresli(); }
    var karta = rvPrvek('rv-karta');
    var v = PKRychly.rozhodni(rvStav, smer);
    if (!v) return;
    if (v.akce === 'uloz') { if (!isFav(v.pozemek)) toggleFav(v.pozemek); }
    else {
      if (!jeSkryty(v.pozemek)) prepniSkryty(v.pozemek);

      if (rvFavZPoznamky && isFav(v.pozemek)) toggleFav(v.pozemek);
    }
    rvFavZPoznamky = false;
    rvHlaska(v.akce === 'uloz' ? 'Uloženo mezi vaše pozemky' : 'Schováno z výpisu',
      v.akce === 'uloz' ? 'uloz' : 'skryj');
    if (v.akce === 'uloz') {
      var ano = rvPrvek('rv-ano');
      if (ano) {
        ano.classList.remove('zabralo');
        void ano.offsetWidth;
        ano.classList.add('zabralo');
        setTimeout(function () { ano.classList.remove('zabralo'); }, 600);
      }
    }
    rvHlavicka(v.akce);
    if (karta && !rvBezPohybu()) {
      karta.classList.add(v.akce === 'uloz' ? 'chystam-ano' : 'chystam-ne');
      karta.classList.add(v.akce === 'uloz' ? 'odlet-vpravo' : 'odlet-vlevo');
      rvOdlet = setTimeout(function () { rvOdlet = null; rvKresli(); }, 300);
    } else {
      rvKresli();
    }
  }
  function rvZpet() {
    if (!rvStav) return;
    if (rvOdlet) { clearTimeout(rvOdlet); rvOdlet = null; }
    var v = PKRychly.zpet(rvStav);
    if (!v) return;

    if (v.akce === 'zrus-uloz' && isFav(v.pozemek)) toggleFav(v.pozemek);
    if (v.akce === 'zrus-skryj' && jeSkryty(v.pozemek)) prepniSkryty(v.pozemek);
    rvKresli();
    rvHlaska('Vráceno', '');
  }

  (function rvOvladani() {
    var ne = rvPrvek('rv-ne'), ano = rvPrvek('rv-ano'), zp = rvPrvek('rv-zpet'), za = rvPrvek('rv-zavrit');
    if (ne) ne.addEventListener('click', function () { rvRozhodni(PKRychly.VLEVO); });
    if (ano) ano.addEventListener('click', function () { rvRozhodni(PKRychly.VPRAVO); });
    if (zp) zp.addEventListener('click', rvZpet);
    if (za) za.addEventListener('click', function () { zavriRychly(); });

    var deck = rvPrvek('rv-deck');
    if (deck) deck.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#rv-dalsi') : null;
      if (b) rvNalozDavku();
    });
    document.addEventListener('keydown', function (e) {
      if (!rvStav || !rvVrstva || rvVrstva.hidden) return;

      var cil = e.target;
      var pise = cil && (cil.tagName === 'TEXTAREA' || cil.tagName === 'INPUT');
      if (e.key === 'Escape') { if (pise) { try { cil.blur(); } catch (x) {} return; } zavriRychly(); return; }
      if (pise) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); rvRozhodni(PKRychly.VLEVO); }
      if (e.key === 'ArrowRight') { e.preventDefault(); rvRozhodni(PKRychly.VPRAVO); }
    });
  }());

  function stavProAdresu() {
    var stred = null;
    try { var c = map.getCenter(); stred = { lat: c.lat, lng: c.lng, zoom: map.getZoom() }; } catch (e) {}
    return {
      poloha: stred,
      activeType: activeType, druhVybrane: druhVybrane, katVybrane: katVybrane,
      minPrice: minPrice, maxPrice: maxPrice,
      minArea: minArea, maxArea: maxArea, maxPerM2: maxPerM2,
      zadaneVybaveni: zadaneVybaveni,
      jenCelek: jenCelek, urgentOnly: urgentOnly, levneOnly: levneOnly, zlevneneOnly: zlevneneOnly,
      ukazPodobne: ukazPodobne,
      krajFiltr: krajFiltr, selectedKraj: selectedKraj,

      sortMode: sortMode === 'near' ? '' : sortMode,
      hledani: searchEl ? searchEl.value : '',
      mistoObec: mistoFiltr && mistoFiltr.place ? mistoFiltr.place : '',
      mistoOkres: mistoFiltr && mistoFiltr.okres ? mistoFiltr.okres : ''
    };
  }
  var adresaCeka = null, adresaDrzi = false;

  function filtrZHashe(h) {
    return String(h || '').replace(/^#/, '').split('&')
      .filter(function (k) { return k.indexOf('m=') !== 0; }).join('&');
  }
  var posledniFiltr = filtrZHashe(location.hash);

  function zapisAdresu() {
    if (adresaDrzi || !window.PKOdkaz) return;
    if (adresaCeka) clearTimeout(adresaCeka);
    adresaCeka = setTimeout(function () {
      adresaCeka = null;
      try {

        if (location.hash && !PKOdkaz.jeStavMapy(location.hash)) return;
        var h = PKOdkaz.zapis(stavProAdresu());

        var nova = location.pathname + location.search + (h ? '#' + h : '');

        var filtrTed = filtrZHashe(h);
        var zmenaFiltru = (filtrTed !== posledniFiltr);
        posledniFiltr = filtrTed;
        if (nova !== location.pathname + location.search + location.hash) {
          if (zmenaFiltru) history.pushState(null, '', nova);
          else history.replaceState(null, '', nova);
        }
      } catch (e) {}
    }, 350);
  }

  azBudeMapa(function () {
    try { map.on('moveend zoomend', zapisAdresu); } catch (e) {}
  });

  var ADRESA_PRI_OTEVRENI = (function () { try { return location.hash || ''; } catch (e) { return ''; } })();

  function obnovZAdresy(adresa) {
    var zdroj = adresa || ADRESA_PRI_OTEVRENI;
    if (!window.PKOdkaz || !PKOdkaz.jeStavMapy(zdroj)) return false;
    var st = PKOdkaz.cti(zdroj);
    var neco = false;

    adresaDrzi = true;
    var posli = function (el, udalost) {
      if (!el) return;
      try { el.dispatchEvent(new Event(udalost, { bubbles: true })); } catch (e) {}
    };
    var dosadVyber = function (el, v) {
      if (!el || !v) return;
      if (el.tagName === 'SELECT') {
        var ma = false;
        for (var k = 0; k < el.options.length; k++) if (String(el.options[k].value) === String(v)) { ma = true; break; }
        if (!ma) el.add(new Option(String(v), String(v)));
      }
      el.value = String(v);
      posli(el, 'change');
      neco = true;
    };
    try {
      if (st.hledani && searchEl) { searchEl.value = st.hledani; nastavHledani(st.hledani); neco = true; }
      if (st.mistoObec) {
        mistoFiltr = { typ: 'obec', place: st.mistoObec, okres: st.mistoOkres || '' };
        neco = true;
      } else if (st.mistoOkres) {
        mistoFiltr = { typ: 'okres', okres: st.mistoOkres };
        neco = true;
      }
      dosadVyber(cenaOdEl, st.minPrice);
      dosadVyber(cenaEl, st.maxPrice);
      dosadVyber(areaEl, st.minArea);
      dosadVyber(areaDoEl, st.maxArea);
      dosadVyber(perm2El, st.maxPerM2);
      if (st.sortMode && st.sortMode !== 'near' && sortEl) dosadVyber(sortEl, st.sortMode);

      if (st.urgentOnly && !urgentOnly && urgentEl) { urgentEl.click(); neco = true; }
      if (st.levneOnly && !levneOnly && levneEl) { levneEl.click(); neco = true; }
      if (st.zlevneneOnly && !zlevneneOnly && zlevneneEl) { zlevneneEl.click(); neco = true; }
      if (st.activeType && st.activeType !== 'all') {
        var tb = document.querySelector('[data-type="' + st.activeType + '"]');
        if (tb) { tb.click(); neco = true; }
      }
      (st.druhVybrane || []).forEach(function (g) {
        if (druhVybrane.indexOf(g) >= 0) return;
        var b = druhyEl && druhyEl.querySelector('[data-druh="' + g.replace(/"/g, '') + '"]');
        if (b) { b.click(); neco = true; }
        else if (DRUHY_VSE.indexOf(g) >= 0) { druhVybrane.push(g); neco = true; }
      });

      (st.katVybrane || []).forEach(function (k) {
        if (katVybrane.indexOf(k) >= 0) return;
        var b = katEl && katEl.querySelector('[data-kat="' + k.replace(/"/g, '') + '"]');
        if (b) { b.click(); neco = true; }
        else if (KAT && KAT.KLICE.indexOf(k) >= 0) { katVybrane.push(k); neco = true; }
      });

      if ((st.zadaneVybaveni || []).length) { zadaneVybaveni = st.zadaneVybaveni.slice(); neco = true; }
      if (st.jenCelek) { jenCelek = true; neco = true; }
      if (st.ukazPodobne) { ukazPodobne = true; neco = true; }

      if (st.selectedKraj) { try { selectKraj(st.selectedKraj, true, true); neco = true; } catch (e) {} }
      if (st.poloha) {

        neco = true;
        azBudeMapa(function () {
          try {
            map.invalidateSize();
            map.setView([st.poloha.lat, st.poloha.lng], st.poloha.zoom || 10, { animate: false });
            if ((st.poloha.zoom || 0) >= 10 && typeof lockDots === 'function') lockDots(false);
          } catch (e) {}
        });
      }
    } finally {
      adresaDrzi = false;

      posledniFiltr = filtrZHashe(location.hash);
    }
    if (neco) { try { if (typeof postavVybaveni === 'function') postavVybaveni(); renderList(); } catch (e) {} }
    return neco;
  }

  window.addEventListener('hashchange', function () {
    if (adresaDrzi) return;

    try { if (window.PK_VRSTVA_COUVLA && window.PK_VRSTVA_COUVLA()) return; } catch (e) {}
    try {

      var hStav = location.hash || '';
      var prazdnaAdresa = (hStav === '' || hStav === '#');
      if (!prazdnaAdresa && (!window.PKOdkaz || !PKOdkaz.jeStavMapy(hStav))) return;

      adresaDrzi = true;
      try { if (typeof resetFilters === 'function') resetFilters(); }
      finally { adresaDrzi = false; }
      obnovZAdresy(hStav);
    } catch (e) {}
  });
  function openFromUrl() {

    if (/[?&](q|druh|maxc|mina|zlevnene)=/.test(location.search)) {
      var gp = function (n) { var mm = new RegExp('[?&]' + n + '=([^&]*)').exec(location.search); try { return mm ? decodeURIComponent(mm[1]) : ''; } catch (e) { return mm ? mm[1] : ''; } };
      var qv = gp('q'), dv = gp('druh'), mc = parseInt(gp('maxc'), 10) || 0, ma = parseInt(gp('mina'), 10) || 0;
      if (qv && searchEl) { searchEl.value = qv; nastavHledani(qv); }

      var dosad = function (el, v, txt) {
        if (!el || !v) return;
        if (el.tagName === 'SELECT') {
          var ma2 = false;
          for (var k = 0; k < el.options.length; k++) if (String(el.options[k].value) === String(v)) { ma2 = true; break; }
          if (!ma2) el.add(new Option(txt, String(v)));
        }
        el.value = String(v);
      };
      dosad(cenaEl, mc, 'do ' + mc.toLocaleString('cs-CZ') + '\u00a0Kč');
      dosad(areaEl, ma, 'od ' + ma.toLocaleString('cs-CZ') + '\u00a0m²');
      if (mc) maxPrice = mc;
      if (ma) minArea = ma;

      if (/[?&]zlevnene=1/.test(location.search) && !zlevneneOnly && zlevneneEl) zlevneneEl.click();
      if (dv) {

        var zname = DRUHY_VSE.concat(Object.keys(NADRAZENE));
        String(dv).split(',').forEach(function (kus) {
          var want = HL.norm(kus.trim());
          if (!want) return;
          for (var zi = 0; zi < zname.length; zi++) {
            var hv = HL.norm(zname[zi]);
            if (hv && (want.indexOf(hv) >= 0 || hv.indexOf(want) >= 0)) {
              if (druhVybrane.indexOf(zname[zi]) < 0) druhVybrane.push(zname[zi]);
              break;
            }
          }
        });
      }
      if (typeof lockDots === 'function') lockDots(false);
      renderList();
      if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'start' }); }, 250);
      cleanUrl();
      return true;
    }

    var mo = /[?&]obec=([^&]+)/.exec(location.search);
    if (mo) {
      var dekod = function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } };
      var obec = dekod(mo[1]);
      var mok = /[?&]okres=([^&]+)/.exec(location.search);
      if (searchEl) searchEl.value = obec;
      nastavHledani(obec);

      mistoFiltr = { typ: 'obec', place: obec, okres: mok ? dekod(mok[1]) : '' };
      if (typeof lockDots === 'function') lockDots(false);
      renderList();
      var posObec = geocodeTownLocal(obec);
      if (posObec && typeof map !== 'undefined' && map) {
        try { map.setView([posObec.lat, posObec.lng], Math.max(map.getZoom(), 10), { animate: true }); } catch (e) {}
      }
      if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'start' }); }, 250);
      cleanUrl();
      return true;
    }

    var mokr = /[?&]okres=([^&]+)/.exec(location.search);
    if (mokr) {
      var okrN = ''; try { okrN = decodeURIComponent(mokr[1]).trim(); } catch (e) { okrN = ''; }
      if (okrN) {
        mistoFiltr = { typ: 'okres', okres: okrN };
        if (typeof lockDots === 'function') lockDots(false);
        renderList();

        var jdiNaOkres = function () {
          if (typeof map === 'undefined' || !map) return false;
          var body = [];
          for (var oi = 0; oi < DATA.length; oi++) {
            var dd = DATA[oi];
            if (!dd || !isFinite(dd.lat) || !isFinite(dd.lng)) continue;
            if (normOkresu(dd) !== HL.norm(okrN)) continue;
            body.push([dd.lat, dd.lng]);
          }
          if (!body.length) return true;
          try {
            setPan(true);
            map.fitBounds(L.latLngBounds(body), { padding: [24, 24], maxZoom: 11 });
          } catch (e) {}
          return true;
        };
        if (!jdiNaOkres() && !mapaVzdana) { chciMapu(); azBudeMapa(jdiNaOkres); }
        if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'start' }); }, 250);
        cleanUrl();
        return true;
      }
    }

    var mk = /[?&]kraj=([^&]+)/.exec(location.search);
    if (mk) {
      var kraj = ''; try { kraj = decodeURIComponent(mk[1]).trim(); } catch (e) { kraj = ''; }
      if (kraj) {

        var vyber = function () {
          var hit = null, low = kraj.toLowerCase();
          Object.keys(krajByName).forEach(function (name) { if (name.toLowerCase() === low) hit = name; });
          if (!hit) return false;
          selectKraj(hit);
          if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'start' }); }, 250);
          return true;
        };
        if (Object.keys(krajByName).length) {
          if (vyber()) { cleanUrl(); return true; }
        } else if (!mapaVzdana) {
          chciMapu();
          azBudeMapa(vyber);
          cleanUrl();
          return true;
        }
      }
    }

    var ml = /[?&]lid=([^&]+)/.exec(location.search);
    if (ml) {
      var lid; try { lid = decodeURIComponent(ml[1]); } catch (e) { lid = ''; }
      var lt = null;
      DATA.forEach(function (d) { if (d._lid && d._lid === lid) lt = d; });
      if (lt) { openParcel(lt); cleanUrl(); return true; }
    }
    var m = /[?&]p=([^&]+)/.exec(location.search);
    if (!m) return false;
    var key;
    try { key = decodeURIComponent(m[1]); } catch (e) { return false; }
    var target = null;
    DATA.forEach(function (d) { if (!target && pkey(d) === key) target = d; });

    if (!target) DATA.forEach(function (d) { if (!target && pkeyLegacy(d) === key) target = d; });
    if (!target) { cleanUrl(); return false; }
    openParcel(target);
    cleanUrl();
    return true;
  }

  async function renderDeals() {
    var grid = document.getElementById('deals-grid');
    var sec = document.getElementById('vyhodne');
    if (!grid || !sec) return;

    var byGroup = {};

    var mezInz = (window.PK_CENY && window.PK_CENY.MEZ_PRIZNAT_INZERENTA) || 0.5;
    var DAVKA = 400;
    for (var zac = 0; zac < DATA.length; zac += DAVKA) {
      var konec = Math.min(zac + DAVKA, DATA.length);
      for (var i = zac; i < konec; i++) {
        var d = DATA[i];
        var di = dealInfo(d);
        if (!di || di.cheaper < 65) continue;
        if (di.podilInz > mezInz) continue;
        var g = druhGroup(d.druh);
        var cur = byGroup[g];
        if (!cur || di.cheaper > cur.di.cheaper || (di.cheaper === cur.di.cheaper && perM2Val(d) < perM2Val(cur.d))) {
          byGroup[g] = { d: d, di: di };
        }
      }
      if (konec < DATA.length) await dechni();
    }
    var scored = Object.keys(byGroup).map(function (g) { return byGroup[g]; });
    scored.sort(function (a, b) { return b.di.cheaper - a.di.cheaper || perM2Val(a.d) - perM2Val(b.d); });
    var top = scored.slice(0, 4);
    if (top.length < 3) { sec.hidden = true; return; }

    var rn = document.getElementById('deals-n');
    if (rn) {
      rn.textContent = String(top.length);
      var rl = rn.nextElementSibling;
      if (rl) rl.textContent = top.length === 1 ? 'tip dnes' : (top.length >= 2 && top.length <= 4 ? 'tipy dnes' : 'tipů dnes');
    }

    try {
      window.PK_TIPY = top.map(function (o) {
        return { uroven: o.di.uroven, kde: o.di.kde, okres: o.d.okres, cheaper: o.di.cheaper };
      });
    } catch (e) {}

    grid.innerHTML = top.map(function (o) {
      var d = o.d;

      var verdiktHtml =
          '<div class="deal-verdikt">levnější než ' + o.di.cheaper + '\u00a0% pozemků'
            + (window.PK_CENY && window.PK_CENY.skupinaText
              ? ' ' + window.PK_CENY.skupinaText(d.type) : '')
            + (kdeSrovnani(o.di) ? ' ' + esc(kdeSrovnani(o.di)) : '') + '</div>';
      return '<button type="button" class="deal-card" data-rkey="' + encodeURIComponent(pkey(d)) + '">' +
        window.PKKarta.vnitrek(d, verdiktHtml) +
      '</button>';
    }).join('');
    sec.hidden = false;
  }
  (function () {
    var grid = document.getElementById('deals-grid');
    if (!grid) return;
    grid.addEventListener('click', function (e) {
      var card = e.target.closest('.deal-card');
      if (!card) return;
      var k; try { k = decodeURIComponent(card.getAttribute('data-rkey')); } catch (x) { return; }
      var d = keyIndex()[k];
      if (d) gotoInzerat(d);
    });
  })();

  function renderUserListings() {
    var wrap = document.getElementById('user-listings');
    if (!wrap) return;
    var items = DATA.filter(function (d) { return d.type === 'majitel'; });
    var cta = document.querySelector('.odl-cta');
    if (!items.length) {

      wrap.className = 'odl-wrap odl-empty reveal in';

      wrap.innerHTML = '<b>Zatím tu žádné nejsou — buďte první.</b>' +
        '<span>Vložte svůj pozemek a objeví se tady i na mapě mezi ostatními, hned jak ho ověříme.</span>' +
        '<a href="pridat.html" class="btn-secondary odl-empty-btn">Přidat nemovitost zdarma →</a>';
      if (cta) cta.style.display = 'none';
      return;
    }
    if (cta) cta.style.display = '';

    wrap.className = 'odl-wrap odl-grid reveal in';
    wrap.innerHTML = items.slice(0, 9).map(function (d) {
      var perM2 = zaMetr(d);
      return '<button type="button" class="odl-card" data-rkey="' + encodeURIComponent(pkey(d)) + '">' +
        '<span class="odl-badge">Přímo od majitele</span>' +
        '<span class="odl-place">' + d.place + '</span>' +
        '<span class="odl-sub">' + (d.druh || 'pozemek') + (d.okres ? ' · okres ' + d.okres : '') + '</span>' +
        '<span class="odl-figs"><b>' + fmt(d.price) + ' Kč</b>' + (hasArea(d) ? '<span>' + fmt(d.area) + ' m²</span>' : '') + (perM2 ? '<span>' + fmt(perM2) + ' Kč/m²</span>' : '') + '</span>' +
      '</button>';
    }).join('');
  }
  (function () {
    var wrap = document.getElementById('user-listings');
    if (!wrap) return;
    wrap.addEventListener('click', function (e) {
      var card = e.target.closest('.odl-card');
      if (!card) return;
      var k; try { k = decodeURIComponent(card.getAttribute('data-rkey')); } catch (x) { return; }
      var d = keyIndex()[k];
      if (d) gotoInzerat(d);
    });
  })();

  function highlightList(id) {
    document.querySelectorAll('.opp-item').forEach(function (el) {
      el.classList.toggle('hl', el.getAttribute('data-id') == id);
    });
  }

  filtersEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.filter-chip');
    if (!btn) return;
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) { pilulkaStav(b, false); });
    pilulkaStav(btn, true);
    activeType = btn.getAttribute('data-type');
    renderList();
  });

  var navrhyEl = document.getElementById('map-search-navrhy');
  var opravaNavrhu = null;
  var navrhyData = [], navrhyKurzor = -1;
  function zavriNavrhy() {
    if (opravaEl) { opravaEl.hidden = true; opravaEl.style.top = ''; opravaEl.style.bottom = ''; }
    if (!navrhyEl) return;

    navrhyEl.style.marginTop = ''; navrhyEl.style.marginBottom = '';
    navrhyEl.style.top = ''; navrhyEl.style.bottom = ''; navrhyEl.style.maxHeight = '';
    navrhyEl.hidden = true; navrhyEl.innerHTML = '';
    navrhyData = []; navrhyKurzor = -1;
    searchEl.setAttribute('aria-expanded', 'false');
  }
  function oznacNavrh(i) {
    if (!navrhyEl) return;
    var pol = navrhyEl.children;
    for (var k = 0; k < pol.length; k++) {
      pol[k].classList.toggle('on', k === i);

      pol[k].setAttribute('aria-selected', k === i ? 'true' : 'false');
    }
    navrhyKurzor = i;
    if (i >= 0 && pol[i] && pol[i].scrollIntoView) pol[i].scrollIntoView({ block: 'nearest' });
  }
  function vyberNavrh(i) {
    var n = navrhyData[i];
    if (!n) return;
    if (n.slovnik) {

      var slova = searchEl.value.trim().split(/\s+/);
      for (var u = 0; u < (n.slov || 1); u++) slova.pop();
      searchEl.value = (slova.join(' ') + ' ' + n.slovo).trim() + ' ';
      nastavHledani(searchEl.value);
      zavriNavrhy();
      renderList();
      searchEl.focus();
      return;
    }
    searchEl.value = n.text;
    nastavHledani(n.text);

    mistoFiltr = n.typ === 'okres'
      ? { typ: 'okres', okres: n.text }
      : { typ: 'obec', place: n.text, okres: n.okres || '' };
    zavriNavrhy();
    renderList();

    var pos = geocodeTownLocal(n.text);
    if (pos && typeof map !== 'undefined' && map) {
      try { map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 10), { animate: true }); } catch (e) {}
    }
  }

  function navrhySlovnik(text) {
    if (!window.PKDotaz) return [];
    var n = window.PKDotaz.norm(text);
    if (n.length < 2) return [];
    var ven = [];

    var slova = n.split(' ');
    var slovVeFrazi = 1;
    function pridej(skupina, popis, slovo, test) {
      if (ven.length >= 4) return;
      var pocet = 0;
      for (var i = 0; i < DATA.length; i++) if (test(DATA[i])) pocet++;
      if (pocet) ven.push({ text: popis, skupina: skupina, pocet: pocet, slovo: slovo,
        slov: slovVeFrazi, slovnik: true });
    }
    function zkusKonec(posledni) {
    window.PKDotaz.DRUHY.forEach(function (d) {
      if (!d[2].some(function (f) { return f.indexOf(posledni) === 0; })) return;

      pridej('druh', d[0], d[1], function (x) { return druhSedi(x.druh, d[0]); });
    });
    window.PKDotaz.TYPY.forEach(function (t) {
      if (!t[3].some(function (f) { return f.indexOf(posledni) === 0; })) return;
      pridej('nabídka', t[1], t[2], function (x) { return x.type === t[0]; });
    });
    window.PKDotaz.SITE.forEach(function (t) {
      if (!t[3].some(function (f) { return f.indexOf(posledni) === 0; })) return;
      pridej('inzerát uvádí', t[1], t[2], function (x) { return x.site && x.site.indexOf(t[0]) >= 0; });
    });

    (window.PKDotaz.OSTATNI || []).forEach(function (o) {
      if (!o[3].some(function (f) { return f.indexOf(posledni) === 0; })) return;
      if (o[0] === 'levne') pridej('výběr', o[1], o[2], podObvyklou);
      else pridej('výběr', o[1], o[2], function (x) {
        for (var i = 0; i < SITE_KLICE.length; i++) if (x.site && x.site.indexOf(SITE_KLICE[i]) >= 0) return true;
        return false;
      });
    });
    window.PKDotaz.KRAJE.forEach(function (k) {
      if (!k[2].some(function (f) { return f.indexOf(posledni) === 0; })) return;
      pridej('kraj', k[0] === 'Praha' ? 'Praha' : k[0] + ' kraj', k[1],
        function (x) { return (x._gkraj || krajOf(x)) === k[0]; });
    });
    }

    for (var dl = Math.min(5, slova.length); dl >= 1 && !ven.length; dl--) {
      var fraze = slova.slice(slova.length - dl).join(' ');
      if (fraze.length < 2) continue;
      slovVeFrazi = dl;
      zkusKonec(fraze);
    }
    return ven;
  }
  function ukazNavrhy() {
    if (!navrhyEl || !HL.navrhy) return;
    var slovnik = navrhySlovnik(searchEl.value);
    var dotaz = dotazFiltr && dotazFiltr.text ? dotazFiltr.text : searchEl.value;
    var mista = HL.navrhy(DATA, dotaz, 6 - slovnik.length);

    opravaNavrhu = null;
    if (!slovnik.length && !mista.length && HL.mysleliJste) {
      var op = HL.mysleliJste(DATA, dotaz);
      if (op) {
        var jine = HL.navrhy(DATA, op, 6);
        if (jine.length) { opravaNavrhu = op; mista = jine; }
      }
    }
    navrhyData = slovnik.concat(mista);
    if (!navrhyData.length || document.activeElement !== searchEl) { zavriNavrhy(); return; }
    var html = '';
    for (var i = 0; i < navrhyData.length; i++) {
      var n = navrhyData[i];
      var kde = n.slovnik ? n.skupina : (n.okres ? 'okr. ' + n.okres : 'celý okres');
      html += '<li role="option" aria-selected="false" data-i="' + i + '">' +
        '<span class="msn-jmeno">' + esc(n.text) + '</span>' +
        '<span class="msn-kde">' + esc(kde) + '</span>' +
        '<span class="msn-pocet">' + fmt(n.pocet) + '×</span></li>';
    }
    navrhyEl.innerHTML = html;

    ukazOpravu(opravaNavrhu, searchEl.value);
    navrhyEl.hidden = false;
    searchEl.setAttribute('aria-expanded', 'true');
    navrhyKurzor = -1;

    srovnejNaKlavesnici();
  }

  var opravaEl = null;
  function ukazOpravu(oprava, dotaz) {
    if (!oprava) { if (opravaEl) opravaEl.hidden = true; return; }
    if (!opravaEl) {
      opravaEl = document.createElement('p');
      opravaEl.className = 'msn-oprava';
      navrhyEl.parentNode.insertBefore(opravaEl, navrhyEl);
    }
    opravaEl.innerHTML = 'Nic jako „' + esc(String(dotaz).trim())
      + '". Mysleli jste <b>' + esc(oprava) + '</b>?';
    opravaEl.hidden = false;
  }

  function srovnejNaKlavesnici() {
    if (!navrhyEl || navrhyEl.hidden || !HL.nadKlavesnici) return;
    HL.nadKlavesnici(navrhyEl, { pole: searchEl, hlaska: opravaEl, strop: 320 });
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', srovnejNaKlavesnici);
    window.visualViewport.addEventListener('scroll', srovnejNaKlavesnici);
  }
  if (navrhyEl) {
    navrhyEl.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-i]');
      if (!li) return;
      e.preventDefault();
      vyberNavrh(+li.getAttribute('data-i'));
    });
    searchEl.addEventListener('keydown', function (e) {
      if (navrhyEl.hidden) {
        if (e.key === 'ArrowDown') { ukazNavrhy(); if (!navrhyEl.hidden) { e.preventDefault(); oznacNavrh(0); } }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); oznacNavrh((navrhyKurzor + 1) % navrhyData.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); oznacNavrh((navrhyKurzor - 1 + navrhyData.length) % navrhyData.length); }
      else if (e.key === 'Enter') { if (navrhyKurzor >= 0) { e.preventDefault(); vyberNavrh(navrhyKurzor); } else zavriNavrhy(); }
      else if (e.key === 'Escape') { e.preventDefault(); zavriNavrhy(); }
    });
    searchEl.addEventListener('blur', function () { setTimeout(zavriNavrhy, 120); });
  }

  var panelOvladani = document.querySelector('.map-controls-panel');
  if (searchEl && panelOvladani && document.getElementById('mc-rada')) {
    var otevriFiltry = function () { panelOvladani.classList.add('mc-hledani'); };
    searchEl.addEventListener('focus', otevriFiltry);
    searchEl.addEventListener('click', otevriFiltry);
  }

  var chipyEl = document.getElementById('ms-chipy');

  var chipyNaklikane = [];
  function prekresliChipy() {
    if (!chipyEl) return;
    var casti = (dotazFiltr && dotazFiltr.casti) || [];

    chipyNaklikane = omezeni().filter(function (o) { return o.popis; });

    var okoliOdznak = null;
    chipyNaklikane = chipyNaklikane.filter(function (o) {
      if (o.nazev !== 'okolí vašeho místa') return true;
      okoliOdznak = o.popis; return false;
    });

    var volny = volnyText();
    if (!casti.length && !volny && !mistoFiltr && !okoliOdznak && !chipyNaklikane.length) {
      chipyEl.hidden = true; chipyEl.innerHTML = ''; return;
    }
    var html = '';

    if (okoliOdznak) {
      html += '<button type="button" class="msch" data-okoli="1" aria-label="Zrušit okolí: ' +
        esc(okoliOdznak) + '">' + esc(okoliOdznak) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }

    if (mistoFiltr) {
      html += '<button type="button" class="msch" data-misto="1" aria-label="Zrušit: ' +
        esc(popisMista()) + '">' + esc(popisMista()) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }
    if (volny) {
      html += '<button type="button" class="msch" data-volny="1" aria-label="Zrušit: ' +
        esc(volny) + '">' + esc(volny) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }
    for (var i = 0; i < casti.length; i++) {
      html += '<button type="button" class="msch" data-i="' + i + '" data-druh="' + esc(casti[i].druh) +
        '" aria-label="Zrušit: ' + esc(casti[i].popis) + '">' + esc(casti[i].popis) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }
    for (var j = 0; j < chipyNaklikane.length; j++) {
      html += '<button type="button" class="msch" data-omez="' + j + '" aria-label="Zrušit: ' +
        esc(chipyNaklikane[j].popis) + '">' + esc(chipyNaklikane[j].popis) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }
    chipyEl.innerHTML = html;
    chipyEl.hidden = false;
  }
  if (chipyEl) chipyEl.addEventListener('click', function (e) {
    var b = e.target.closest('.msch');
    if (!b) return;
    if (b.hasAttribute('data-misto')) {
      searchEl.value = '';
      nastavHledani('');
      renderList();
      return;
    }
    if (b.hasAttribute('data-okoli')) {

      zrusMisto();
      return;
    }

    if (b.hasAttribute('data-volny')) {
      searchEl.value = bezVolnehoTextu();
      nastavHledani(searchEl.value);
      renderList();
      return;
    }
    if (b.hasAttribute('data-omez')) {
      var o = chipyNaklikane[+b.getAttribute('data-omez')];

      if (o && typeof o.vypni === 'function') { o.vypni(); renderList(); }
      return;
    }
    var cast = (dotazFiltr.casti || [])[+b.getAttribute('data-i')];
    if (!cast) return;

    var slova = (cast.slova && cast.slova.length)
      ? cast.slova
      : window.PKDotaz.norm(cast.popis).split(' ');
    var zbytek = searchEl.value.split(/\s+/).filter(function (w) {
      return slova.indexOf(window.PKDotaz.norm(w)) < 0;
    });
    searchEl.value = zbytek.join(' ').trim();
    nastavHledani(searchEl.value);
    renderList();
  });

  function prepniHledaniX() {

    var x = document.getElementById('map-search-x');
    if (x) x.hidden = !String((searchEl && searchEl.value) || '').length;
  }
  var hledaniX = document.getElementById('map-search-x');
  if (hledaniX) hledaniX.addEventListener('click', function () {
    searchEl.value = '';
    nastavHledani('');
    ukazNavrhy();
    renderList();
    prepniHledaniX();
    try { searchEl.focus(); } catch (e) {}
  });
  searchEl.addEventListener('input', function () {
    nastavHledani(searchEl.value);
    ukazNavrhy();
    renderList();
  });

  prepniHledaniX();

  if (sortEl) sortEl.addEventListener('change', function () {
    if (sortEl.value === 'near') {

      var predtim = sortMode;
      enterNear({
        duvod: 'Bez polohy nevíme, odkud měřit. Ukažte místo na mapě.',
        zruseno: function () { sortMode = predtim; if (sortEl) sortEl.value = predtim; },
      });
      return;
    }

    if (sortEl.value === 'nahodne' && window.PKPoradi) window.PKPoradi.zamichejZnovu();
    sortMode = sortEl.value; renderList();
  });

  function prectiRozsahy() {
    maxPrice = parseInt(cenaEl && cenaEl.value, 10) || 0;
    minPrice = parseInt(cenaOdEl && cenaOdEl.value, 10) || 0;
    minArea = parseInt(areaEl && areaEl.value, 10) || 0;
    maxArea = parseInt(areaDoEl && areaDoEl.value, 10) || 0;
    renderList();
  }
  [cenaEl, cenaOdEl, areaEl, areaDoEl].forEach(function (el) {
    if (!el) return;
    ['input', 'change', 'pk-reset'].forEach(function (ev) { el.addEventListener(ev, prectiRozsahy); });
  });

  function postavVybaveni() {
    vybaveniEl = document.getElementById('mc-vybaveni');
    if (!vybaveniEl || !window.PKVybaveni) return;
    var rada = vybaveniEl.querySelector('.mcv-rada');

    if (rada) rada.textContent = '';
    VYBAVENI_PILULKY.length = 0;
    var def = window.PKVybaveni.SITE.map(function (x) { return { klic: x.klic, nazev: x.nazev, druh: 'site' }; });
    def.push({ klic: 'celek', nazev: 'Jen celé pozemky', druh: 'celek' });
    def.forEach(function (d) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mcv-btn';
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="mcp-v" aria-hidden="true"></span>'
        + '<span class="mcp-t">' + d.nazev + '</span><span class="mcv-n"></span>';
      b.addEventListener('click', function () {
        if (d.druh === 'celek') jenCelek = !jenCelek;
        else {
          var i = zadaneVybaveni.indexOf(d.klic);
          if (i >= 0) zadaneVybaveni.splice(i, 1); else zadaneVybaveni.push(d.klic);
        }
        renderList();
      });
      rada.appendChild(b);
      VYBAVENI_PILULKY.push({ def: d, el: b, cislo: b.querySelector('.mcv-n') });
    });
  }

  function prekresliVybaveni() {
    if (!VYBAVENI_PILULKY.length) return;

    var puvodniSite = zadaneVybaveni, puvodniCelek = jenCelek;
    var jeCo = false;
    VYBAVENI_PILULKY.forEach(function (p) {
      if (p.def.druh === 'celek') { jenCelek = false; }
      else { zadaneVybaveni = puvodniSite.filter(function (k) { return k !== p.def.klic; }); }
      var n = 0;
      try {
        for (var i = 0; i < DATA.length; i++) {
          var d = DATA[i];
          if (!visible(d)) continue;
          if (p.def.druh === 'celek') { if (!d.podil) n++; }
          else if (d.site && d.site.indexOf(p.def.klic) >= 0) n++;
        }
      } finally { zadaneVybaveni = puvodniSite; jenCelek = puvodniCelek; }

      var maSmysl = p.def.druh === 'celek'
        ? DATA.some(function (d) { return d.podil; })
        : n > 0;
      p.el.hidden = !maSmysl;
      if (maSmysl) jeCo = true;
      p.cislo.textContent = n ? fmt(n) : '';
      var zapnuta = p.def.druh === 'celek' ? jenCelek : zadaneVybaveni.indexOf(p.def.klic) >= 0;
      p.el.classList.toggle('on', zapnuta);
      p.el.setAttribute('aria-pressed', zapnuta ? 'true' : 'false');
    });
    vybaveniEl.hidden = !jeCo;
  }

  function polePodleModelu(el, hodnota) {
    if (!el || document.activeElement === el) return;
    if ((parseInt(el.value, 10) || 0) === (hodnota || 0)) return;
    el.value = hodnota ? String(hodnota) : '';
  }
  function prepinacPodleModelu(el, zapnuty) {
    if (!el) return;
    el.classList.toggle('on', !!zapnuty);
    el.setAttribute('aria-pressed', zapnuty ? 'true' : 'false');
  }
  function prekresliOvladani() {
    polePodleModelu(cenaEl, maxPrice);
    polePodleModelu(cenaOdEl, minPrice);
    polePodleModelu(areaEl, minArea);
    polePodleModelu(areaDoEl, maxArea);
    if (perm2El && document.activeElement !== perm2El) {
      var chce = maxPerM2 ? String(maxPerM2) : '';
      if (perm2El.value !== chce) perm2El.value = chce;
    }
    prepinacPodleModelu(urgentEl, urgentOnly);
    prepinacPodleModelu(levneEl, levneOnly);
    prepinacPodleModelu(zlevneneEl, zlevneneOnly);

    if (nearBtn) nearBtn.classList.toggle('on', !!okoliZap);

    if (filtersEl) {
      filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
        pilulkaStav(b, b.getAttribute('data-type') === activeType);
      });
    }
  }

  if (urgentEl) {
    var urgT = urgentEl.querySelector('.mcp-t');
    if (urgT) urgT.textContent = 'Končí do ' + DNI_KONCI + ' dní';
    else urgentEl.textContent = 'Končí do ' + DNI_KONCI + ' dní';
  }
  if (urgentEl) urgentEl.addEventListener('click', function () { urgentOnly = !urgentOnly; urgentEl.classList.toggle('on', urgentOnly); urgentEl.setAttribute('aria-pressed', String(urgentOnly)); renderList(); });
  if (favEl) favEl.addEventListener('click', function () { favOnly = !favOnly; refreshFavBtn(); renderList(); });
  if (perm2El) perm2El.addEventListener('change', function () { maxPerM2 = parseInt(perm2El.value, 10) || 0; renderList(); });
  if (levneEl) levneEl.addEventListener('click', function () {
    levneOnly = !levneOnly;
    levneEl.classList.toggle('on', levneOnly);
    levneEl.setAttribute('aria-pressed', String(levneOnly));
    renderList();
  });
  if (zlevneneEl) zlevneneEl.addEventListener('click', function () {
    zlevneneOnly = !zlevneneOnly;
    zlevneneEl.classList.toggle('on', zlevneneOnly);
    zlevneneEl.setAttribute('aria-pressed', String(zlevneneOnly));
    renderList();
  });
  refreshFavBtn();

  await dechni();

  var dopocitat = DATA.filter(function (d) { return typeof d.dm !== 'number'; });
  for (var rozehrej = 0; rozehrej < dopocitat.length; rozehrej += 250) {
    var konecDavky = Math.min(rozehrej + 250, dopocitat.length);
    for (var vD = rozehrej; vD < konecDavky; vD++) demand(dopocitat[vD]);
    if (konecDavky < dopocitat.length) await dechni();
  }

  obnovFiltr();
  renderList();
  renderRecent();

  await dechni();

  function renderHeroLegenda() {
    var box = document.getElementById('hh-legenda');
    if (!box) return;
    var podle = {};
    DATA.forEach(function (d) { podle[d.type] = (podle[d.type] || 0) + 1; });
    [].slice.call(box.querySelectorAll('.hh-l')).forEach(function (el) {
      var t = el.getAttribute('data-druh');
      var n = podle[t] || 0;

      if (!n) { el.hidden = true; return; }
      el.hidden = false;
      var b = el.querySelector('b');
      if (b) b.textContent = fmt(n);
    });
  }

  (function () {
    var dnes = new Date();
    var iso = dnes.getFullYear() + '-' +
      String(dnes.getMonth() + 1).padStart(2, '0') + '-' +
      String(dnes.getDate()).padStart(2, '0');
    setTimeout(function () {
      zapisUloz(NAVSTEVA_KLIC, iso);

      var klice = [];
      for (var i = 0; i < DATA.length && klice.length <= VIDENO_STROP; i++) {
        if (DATA[i].first_seen === iso) klice.push(PKKlic.klicPozemku(DATA[i]));
      }
      zapisUloz(VIDENO_KLIC, klice.length > VIDENO_STROP
        ? { den: iso, vse: true }
        : { den: iso, klice: klice });
    }, 1200);
  }());

  function ulozFiltr() {
    zapisUloz(FILTR_KLIC, { typ: activeType, druh: druhVybrane.slice(),
      kategorie: katVybrane.slice(), cena: maxPrice,
      plocha: minArea, cenaOd: minPrice, plochaDo: maxArea, urgent: urgentOnly, razeni: sortMode,
      zaMetr: maxPerM2, kraj: krajFiltr, levne: levneOnly, zlevnene: zlevneneOnly });
  }
  function obnovFiltr() {
    var f = ctiUloz(FILTR_KLIC, null);
    if (!f) return false;
    if (f.typ) activeType = f.typ;

    if (f.druh) druhVybrane = Array.isArray(f.druh) ? f.druh.slice() : [f.druh];

    if (Array.isArray(f.kategorie) && KAT) {
      katVybrane = f.kategorie.filter(function (k) { return KAT.KLICE.indexOf(k) >= 0; });
    }
    if (f.cena) maxPrice = f.cena;
    if (f.plocha) minArea = f.plocha;
    urgentOnly = !!f.urgent;

    if (f.razeni && f.razeni !== 'near') sortMode = f.razeni;

    if (filtersEl) filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      pilulkaStav(b, b.getAttribute('data-type') === activeType);
    });

    if (f.cenaOd) minPrice = f.cenaOd;
    if (f.plochaDo) maxArea = f.plochaDo;
    if (cenaEl && maxPrice) cenaEl.value = String(maxPrice);
    if (cenaOdEl && minPrice) cenaOdEl.value = String(minPrice);
    if (areaEl && minArea) areaEl.value = String(minArea);
    if (areaDoEl && maxArea) areaDoEl.value = String(maxArea);
    if (f.zaMetr) maxPerM2 = f.zaMetr;
    if (f.kraj) krajFiltr = f.kraj;
    levneOnly = !!f.levne;
    zlevneneOnly = !!f.zlevnene;
    if (perm2El && maxPerM2) perm2El.value = String(maxPerM2);
    if (levneEl) { levneEl.classList.toggle('on', levneOnly); levneEl.setAttribute('aria-pressed', String(levneOnly)); }
    if (zlevneneEl) { zlevneneEl.classList.toggle('on', zlevneneOnly); zlevneneEl.setAttribute('aria-pressed', String(zlevneneOnly)); }
    if (urgentEl) urgentEl.checked = urgentOnly;
    if (sortEl) sortEl.value = sortMode;
    return true;
  }

  var okruhKruh = null, okruhPodpis = '';
  function vykresliOkruhNaMape() {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined' || !L.circle) return;
    var podpis = (dotazFiltr.okruh && okruhStred)
      ? (okruhStred.lat + ',' + okruhStred.lng + ',' + dotazFiltr.okruh) : '';

    if (podpis === okruhPodpis) return;
    okruhPodpis = podpis;
    if (okruhKruh) { map.removeLayer(okruhKruh); okruhKruh = null; }
    if (!podpis) return;
    var barva = barvaOkruhu();
    okruhKruh = L.circle([okruhStred.lat, okruhStred.lng], {
      radius: dotazFiltr.okruh * 1000, pane: 'overlayPane', interactive: false,
      color: barva, weight: 1.6, opacity: 0.8,
      fillColor: barva, fillOpacity: 0.05
    }).addTo(map);
    try { map.fitBounds(okruhKruh.getBounds(), { padding: [30, 30], maxZoom: 13, animate: true }); }
    catch (e) { map.setView([okruhStred.lat, okruhStred.lng], 10, { animate: true }); }
  }

  var mistoZnacka = null, mistoKruh = null;
  function vykresliMistoNaMape() {
    if (typeof map === 'undefined' || !map) return;
    if (mistoZnacka) { map.removeLayer(mistoZnacka); mistoZnacka = null; }
    if (mistoKruh) { map.removeLayer(mistoKruh); mistoKruh = null; }
    if (!mojeMisto || !isFinite(mojeMisto.lat) || !isFinite(mojeMisto.lng)) return;
    var km = mojeMisto.km || 10;
    mistoKruh = L.circle([mojeMisto.lat, mojeMisto.lng], {
      radius: km * 1000, pane: 'overlayPane', interactive: false,
      color: barvaOkruhu(), weight: 1.6, opacity: 0.7, dashArray: '6 5',
      fillColor: barvaOkruhu(), fillOpacity: 0.07
    }).addTo(map);
    mistoZnacka = L.marker([mojeMisto.lat, mojeMisto.lng], {
      icon: L.divIcon({ className: 'pk-misto-wrap', html: '<span class="pk-misto"></span>',
        iconSize: [20, 20], iconAnchor: [10, 10] }),
      zIndexOffset: 900, interactive: false,
      title: (mojeMisto.nazev || 'Vaše vybrané okolí') + ' — okolí do ' + km + '\u00a0km'
    }).addTo(map);
  }

  function ramujMisto() {
    if (!mistoKruh || typeof map === 'undefined' || !map) return;
    try { map.fitBounds(mistoKruh.getBounds(), { padding: [30, 30], maxZoom: 13, animate: true }); }
    catch (e) { map.setView([mojeMisto.lat, mojeMisto.lng], 11, { animate: true }); }
  }

  function zrusMisto() {
    ulozMisto(null);

    userPos = null;
    vypniOkoli();
  }

  function hlidaniHlaska() {
    if (!jePrihlasen() || !window.PKAuth || !PKAuth.rpc) return;
    PKAuth.rpc('my_searches', {}).then(function (res) {
      var hledani = (res && res.ok && Array.isArray(res.data)) ? res.data : [];
      if (!hledani.length) return null;
      return dotahniModul('nove-pozemky', 'PKFeed').then(function () {
        var F = window.PKFeed;
        if (!F || !F.zeHlidani || !F.mnozne) return;
        var celkem = 0;
        F.zeHlidani(hledani, DATA).forEach(function (h) {
          if (h.nove) celkem += h.pocet || 0;
        });
        if (!celkem) return;

        showToast('Hlídání: ' + celkem + '\u00a0'
          + F.mnozne(celkem, ['nový pozemek', 'nové pozemky', 'nových pozemků']),
          { text: 'Ukázat', fn: function () { location.href = 'hlidani.html'; } });
      });
    }).catch(function () {});
  }
  vykresliMistoNaMape();

  renderHeroLegenda();

  (function (dokonci) {
    if (typeof requestAnimationFrame !== 'function') { dokonci(); return; }
    requestAnimationFrame(function () { requestAnimationFrame(dokonci); });
  }(function () {
    renderDeals();
    renderUserListings();

    hlidaniHlaska();
  }));

  var navratZPozemku = null;
  try { navratZPozemku = JSON.parse(sessionStorage.getItem('pk_map_return') || 'null'); } catch (e) {}
  try { sessionStorage.removeItem('pk_map_return'); } catch (e) {}
  if (navratZPozemku && (!navratZPozemku.t || Date.now() - navratZPozemku.t > 30 * 60 * 1000)) {
    navratZPozemku = null;
  }
  if (navratZPozemku) pkVraciSeZPozemku = true;

  function vratPozici(ret) {
    var cil = ret && typeof ret.y === 'number' && ret.y > 0 ? ret.y : null;
    if (cil == null) return false;
    var nasePosledni = -1, hotovo = false;
    var prestan = function () { hotovo = true; };
    ['wheel', 'touchstart', 'keydown'].forEach(function (u) {
      window.addEventListener(u, prestan, { once: true, passive: true });
    });
    [60, 250, 600, 1000, 1600].forEach(function (ms) {
      setTimeout(function () {
        if (hotovo) return;
        var ted = Math.round(window.scrollY || 0);

        if (ted !== 0 && nasePosledni >= 0 && Math.abs(ted - nasePosledni) > 24) { hotovo = true; return; }
        var max = Math.max(0, document.body.scrollHeight - window.innerHeight);
        window.scrollTo(0, Math.min(cil, max));
        nasePosledni = Math.round(window.scrollY || 0);
      }, ms);
    });
    return true;
  }

  function restoreMapReturn() {
    var ret = navratZPozemku;
    if (!ret || typeof ret.lat !== 'number') return false;
    var z = ret.z || 12;
    if (ret.kraj) { try { selectKraj(ret.kraj, true, ret.krajVypis !== ret.kraj); } catch (e) {} }
    azBudeMapa(function () {
      map.invalidateSize();
      map.setView([ret.lat, ret.lng], z, { animate: false });
      if (z >= 10) { try { if (dotsLocked) lockDots(false); } catch (e) {} }
    });

    if (typeof ret.y !== 'number' && holderEl) {
      [60, 240, 500].forEach(function (ms) { setTimeout(function () { holderEl.scrollIntoView({ block: 'center' }); }, ms); });
    }
    return true;
  }

  var deepLinked = openFromUrl() || obnovZAdresy() || restoreMapReturn();

  vratPozici(navratZPozemku);

  azBudeMapa(function () {
    setTimeout(function () { map.invalidateSize(); if (!deepLinked) fitAllCZ(); }, 300);
  });
  bootDobehl = true;

  chciMapu();

  if (map) { try { window.PK_MAPA_HOTOVA = true; } catch (e) {} }
  }

  function loadJSON(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }

  function nabidkyProUvod() {
    return loadJSON('data/mapa.json').then(function (j) {
      if (j && (Array.isArray(j) ? j.length : (j.opportunities || []).length)) return j;
      return loadJSON('data/opportunities.json');
    });
  }

  var ZIVE_STROP = 2500;
  var ZIVE_POZDE = { pozde: true };
  function ziveVcas() {
    var slib = sbRpc('public_listings');
    return Promise.race([slib, new Promise(function (hotovo) {
      setTimeout(function () { hotovo(ZIVE_POZDE); }, ZIVE_STROP);
    })]);
  }
  Promise.all([nabidkyProUvod(), loadJSON('data/kraje.json'), loadJSON('data/user-listings.json'), ziveVcas(), loadJSON('data/zlevneni.json')])
    .then(function (res) {
      var j = res[0], kraje = res[1], ul = res[2], live = res[3], zl = res[4];
      if (live === ZIVE_POZDE) {
        live = null;

        try { window.PK_ZIVE_VYNECHANA = true; } catch (e) {}
      }
      var arr = Array.isArray(j) ? j : (j && j.opportunities);

      var nouzovyRezim = !(arr && arr.length);
      var base = (nouzovyRezim ? FALLBACK_DATA.slice() : arr.slice());
      if (nouzovyRezim) {
        try {
          var pas = document.createElement('div');
          pas.className = 'datovy-vypadek';
          pas.setAttribute('role', 'status');
          pas.innerHTML = '<b>Nepodařilo se načíst nabídky.</b> ' +
            'Ukazujeme jen malou ukázku, ne celou republiku — zkuste stránku za chvíli obnovit. ' +
            '<button type="button" class="dv-znovu">Zkusit znovu</button>';
          var kam = document.querySelector('.map-app');
          if (kam && kam.parentNode) kam.parentNode.insertBefore(pas, kam);
          var bt = pas.querySelector('.dv-znovu');
          if (bt) bt.addEventListener('click', function () { location.reload(); });
        } catch (e) {}
      }

      var users = Array.isArray(ul) ? ul : (ul && ul.listings);
      PKCisteni.majitele(live).forEach(function (d) { base.push(d); });
      PKCisteni.majitele(users || []).forEach(function (d) { base.push(d); });

      base = PKCisteni.pozemky(base);

      if (zl && zl.nabidky) {
        var _h = 0;
        base.forEach(function (d) {

          var h = zl.nabidky[window.PKKlic.klicPozemku(d)];
          if (h && h.length > 1) { d.h = h; _h++; }
        });
        if (window.PK_DEBUG) console.log('historie ceny: ' + _h);
      }
      boot(base, kraje || null, j && j.updated, j && j.updated_at, j && j.sources, (j && j.chyba) || null);
    });
})();
