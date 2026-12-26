(function () {
  'use strict';

  function stinPosuvu(el) {
    if (!el) return;
    var prepni = function () {
      el.classList.toggle('je-dal', el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    };
    prepni();
    el.addEventListener('scroll', prepni, { passive: true });
    if (window.ResizeObserver) { try { new ResizeObserver(prepni).observe(el); } catch (e) {} }
  }

  var pevne = document.querySelectorAll('.dt-tab-obal');
  for (var i = 0; i < pevne.length; i++) stinPosuvu(pevne[i]);

  var host = document.getElementById('porovnani');
  if (!host) return;
  var FAV_KEY = 'pk_fav_v1';

  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function ulozene() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; }
  }

  function prazdno(zprava) {
    host.innerHTML = '<div class="por-prazdno">'
      + '<div class="por-prazdno-ico" aria-hidden="true">'
      + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-mapa"/></svg></div>'
      + '<h2>' + esc(zprava) + '</h2>'
      + '<p>Pozemek si uložíte záložkou na jeho kartě v mapě nebo ve výpisu. '
      + 'Uložené pak uvidíte tady vedle sebe.</p>'
      + '<p><a class="btn-primary" href="index.html#mapa">Otevřít mapu</a></p></div>';
  }

  var TYPY = { sale: 'Na prodej', drazba: 'Dražba', exekuce: 'Exekuce', obec: 'Obecní záměr', majitel: 'Od majitele' };

  function termin(d) {
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(d.extra || '');
    if (!m) return null;
    var t = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(t) ? null : t;
  }
  function dniDo(d) {
    var t = termin(d);
    if (!t) return null;
    var dnes = new Date(); dnes.setHours(0, 0, 0, 0);
    return Math.round((t - dnes) / 86400000);
  }

  function tabulka(nalezene) {

    var zaM2 = nalezene.map(function (d) {
      var C = window.PK_CENY;
      if (!C || !C.zaMetr) return null;
      var v = C.zaMetr(d);
      return (v == null || !isFinite(v)) ? null : v;
    });
    var platneM2 = zaM2.filter(function (x) { return x != null; });
    var nejM2 = platneM2.length ? Math.min.apply(null, platneM2) : null;
    var plochy = nalezene.map(function (d) { return d.area || null; });
    var platnePl = plochy.filter(function (x) { return x != null; });
    var nejPlocha = platnePl.length ? Math.max.apply(null, platnePl) : null;

    var hlavicka = '<tr><th scope="col">Pozemek</th><th scope="col">Cena</th>'
      + '<th scope="col">Výměra</th><th scope="col">Cena za m²</th>'
      + '<th scope="col">Druh</th><th scope="col">Kategorie</th><th scope="col">Termín</th></tr>';

    var POZN = (window.PKPoznamky && window.PKPoznamky.vsechny) ? window.PKPoznamky.vsechny() : {};
    function poznamka(d) {
      var k = window.PKKlic.klicVe(POZN, d);
      var z = k ? POZN[k] : null;
      return (z && z.text) ? z.text : '';
    }
    var radky = nalezene.map(function (d, i) {
      var m2 = zaM2[i];
      var dni = dniDo(d);

      var odkaz = 'pozemek.html?p=' + encodeURIComponent(window.PKKlic.pkey(d))
        + (typeof d.lat === 'number' ? '&ll=' + d.lat + ',' + d.lng : '')
        + (isFinite(d.area) ? '&v=' + Math.round(d.area) : '')
        + (isFinite(d.price) ? '&c=' + Math.round(d.price) : '');
      return '<tr>'

        + '<th scope="row"><a href="' + odkaz + '">' + esc(d.place || 'Pozemek') + '</a>'
          + '<span>' + esc(d.okres || '') + '</span>'
          + (poznamka(d) ? '<span class="por-moje-pozn" title="Moje poznámka">' + esc(poznamka(d)) + '</span>' : '')
          + '</th>'
        + '<td data-s="Cena"' + (d.price ? '' : ' class="por-prazdne"') + '>' + (d.price ? fmt(d.price) + ' Kč' : '—') + '</td>'
        + '<td data-s="Výměra" class="' + (nejPlocha != null && d.area === nejPlocha ? 'por-nej' : (d.area ? '' : 'por-prazdne')) + '">'
          + (d.area ? fmt(d.area) + ' m²' : '—') + '</td>'
        + '<td data-s="Cena za m²" class="' + (nejM2 != null && m2 === nejM2 ? 'por-nej' : (m2 != null ? '' : 'por-prazdne')) + '">'
          + (m2 != null ? fmt(m2) + ' Kč' : '—') + '</td>'
        + '<td data-s="Druh"' + (d.druh ? '' : ' class="por-prazdne"') + '>' + esc(d.druh || '—') + '</td>'

        + '<td data-s="Kategorie">' + esc(TYPY[d.type] || d.type || '—')
          + ((window.PK_CENY && window.PK_CENY.spravniCena && window.PK_CENY.spravniCena(d))
            ? ' <b class="por-urad" title="Cenu stanovil úřad podle § 12 zákona o Státním pozemkovém úřadu, ne trh — za tuhle cenu prodává SPÚ oprávněné osobě. S cenami na trhu se neporovnává.">úřední cena (§ 12)</b>'
            : '') + '</td>'
        + '<td data-s="Termín"' + (dni == null ? ' class="por-prazdne"' : '') + '>' + (dni == null ? '—' : (dni < 0 ? 'proběhlo' : (dni === 0 ? 'dnes' : dni === 1 ? 'zítra' : 'za ' + dni + (dni >= 2 && dni <= 4 ? ' dny' : ' dní')))) + '</td>'
        + '</tr>';
    }).join('');

    return '<div class="por-tab-obal"><table class="por-tab"><thead>' + hlavicka + '</thead>'
      + '<tbody>' + radky + '</tbody></table></div>';
  }

  function stinyTabulek() {
    var obaly = host.querySelectorAll('.por-tab-obal');
    for (var i = 0; i < obaly.length; i++) stinPosuvu(obaly[i]);
  }

  function vykresli(nalezene, chybejicich) {
    host.innerHTML =
      tabulka(nalezene)
      + '<p class="por-pozn">Zeleně je <b>nejnižší cena za m²</b> a <b>největší výměra</b> z vašich uložených. '
      + 'Který pozemek je nejlepší, z tabulky nevyplývá — přístup, sítě a územní plán čísla neukážou.</p>'
      + (chybejicich
        ? '<p class="por-pozn">' + chybejicich + ' uložených pozemků už v nabídce není — zdroj je stáhl.</p>'
        : '');
    stinyTabulek();
  }

  function ukazka(D) {
    var C = window.PK_CENY;
    if (!C || !C.zaMetr) return [];
    var skupiny = {};
    D.forEach(function (d) {
      if (!d.okres || !d.druh || !d.price || !d.area) return;
      var m = C.zaMetr(d);
      if (m == null || !isFinite(m)) return;
      var k = d.okres + '|' + d.druh;
      (skupiny[k] = skupiny[k] || []).push({ d: d, m: m });
    });

    var nej = null, nejStav = null;
    Object.keys(skupiny).sort().forEach(function (k) {
      var s = skupiny[k];
      if (s.length < 3) return;
      if (!nej || s.length > nej.length) nej = s;
      if (/stavebn/i.test(k) && (!nejStav || s.length > nejStav.length)) nejStav = s;
    });

    var poradi = [];
    if (nejStav) poradi.push(nejStav);
    if (nej && nej !== nejStav) poradi.push(nej);
    Object.keys(skupiny).sort().forEach(function (k) {
      var s2 = skupiny[k];
      if (s2.length >= 3 && poradi.indexOf(s2) === -1) poradi.push(s2);
    });
    var vyber = null;
    for (var pi = 0; pi < poradi.length; pi++) {
      var kand = poradi[pi].slice().sort(function (a, b) { return a.m - b.m; });
      if (kand[0].m !== kand[kand.length - 1].m) { vyber = kand; break; }
    }
    if (!vyber) vyber = nejStav || nej;
    if (!vyber) return [];
    vyber = vyber.slice().sort(function (a, b) { return a.m - b.m; });

    var kde = function (q) { return Math.min(vyber.length - 1, Math.floor(q * (vyber.length - 1))); };
    var idx = [kde(0.25), kde(0.5), kde(0.75)];

    idx = idx.filter(function (x, i) { return idx.indexOf(x) === i; });
    return idx.map(function (i) { return vyber[i].d; });
  }

  var celekZkusen = false;
  function sUkazkou(D) {
    var tri = ukazka(D);
    if (!tri.length) {
      if (celekZkusen) return;
      celekZkusen = true;
      return celek().then(sUkazkou).catch(function () {});
    }
    host.insertAdjacentHTML('beforeend',
      '<div class="por-ukazka"><h3>Takhle to vypadá</h3>'
      + '<p class="por-pozn">Tohle <b>nejsou</b> vaše uložené pozemky — jsou to tři '
      + 'skutečné nabídky ' + (tri[0].druh ? 'druhu ' + esc(tri[0].druh) + ' ' : '')
      + 'z okresu ' + esc(tri[0].okres || '') + ', aby bylo vidět, co tabulka ukazuje.</p>'
      + tabulka(tri)
      + '<p class="por-pozn">Zeleně je <b>nejnižší cena za m²</b> a <b>největší výměra</b> '
      + 'z porovnávaných. Svoje pozemky sem dostanete záložkou na jejich kartě.</p></div>');
    stinyTabulek();
  }

  var klice = ulozene();

  if (!klice.length) prazdno('Zatím nemáte uložený žádný pozemek');

  function vem(url, cache) {
    return fetch(url, { cache: cache || 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function celek() {
    return vem('data/opportunities.json', 'no-store').then(function (j) {
      return (j && j.opportunities) || [];
    });
  }
  function zRezu(soubory) {
    return Promise.all(soubory.map(function (s) { return vem('data/okres/' + s + '.json'); }))
      .then(function (casti) {
        var D = [];
        casti.forEach(function (c) {
          if (c && Array.isArray(c.opportunities)) D = D.concat(c.opportunities);
        });
        return D;
      });
  }
  function data(klice) {
    return vem('data/klice-okresu.json').then(function (r) {
      var okresy = r && Array.isArray(r.okresy) ? r.okresy : null;
      if (!okresy || !okresy.length) return celek();

      if (!klice.length) {
        if (!r.ukazka) return celek();
        return zRezu([r.ukazka]).then(function (D) { return D.length ? D : celek(); });
      }
      var mapa = r.klice || {};
      var chci = {};
      var vsechnyZnamy = true;
      klice.forEach(function (k) {
        var pk = String(k == null ? '' : k).split('#')[0];
        var i = mapa[pk];
        if (typeof i === 'number' && okresy[i]) chci[okresy[i]] = 1;
        else vsechnyZnamy = false;
      });
      var seznam = Object.keys(chci);

      if (!seznam.length || !vsechnyZnamy) return celek();
      return zRezu(seznam).then(function (D) { return D.length ? D : celek(); });
    });
  }

  data(klice)
    .then(function (D) {
      if (!klice.length) { sUkazkou(D); return; }

      var podleKlice = {};
      D.forEach(function (d) { podleKlice[window.PKKlic.pkey(d)] = d; });
      D.forEach(function (d) { podleKlice[window.PKKlic.klicPozemku(d)] = d; });
      var nalezene = [];
      klice.forEach(function (k) { if (podleKlice[k]) nalezene.push(podleKlice[k]); });
      if (!nalezene.length) { prazdno('Uložené pozemky už v nabídce nejsou'); sUkazkou(D); return; }
      vykresli(nalezene, klice.length - nalezene.length);
    })
    .catch(function () {

      if (!klice.length) return;
      host.innerHTML = '<p class="por-prazdno">Data se teď nepodařilo načíst. Zkuste to prosím znovu.</p>';
    });
})();
