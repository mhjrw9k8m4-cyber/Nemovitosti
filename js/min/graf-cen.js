(function (root) {
  'use strict';
  var ZDROJ = 'data/historie-cen.json';
  var nactene = null;

  function nacti() {
    if (!nactene) {
      nactene = fetch(ZDROJ, { credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
    return nactene;
  }

  var MESICE = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  function denKratce(iso) {
    var c = String(iso).split('-');
    return c.length === 3 ? (+c[2]) + '.\u00a0' + MESICE[+c[1] - 1] : iso;
  }
  function cislo(n) {
    return (Math.round(n * 10) / 10).toFixed(n < 100 ? 1 : 0).replace('.', ',')
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function vyberRadu(H, uroven, nazev, skupina) {
    var nej = null;
    for (var k in H.rady) {
      if (!Object.prototype.hasOwnProperty.call(H.rady, k)) continue;
      var c = k.split('|');
      if (c[0] !== uroven || c[1] !== nazev) continue;
      if (skupina && c[2] !== skupina) continue;
      var r = H.rady[k];
      if (!r.klidna) continue;
      var bodu = 0, vzorek = 0;
      for (var i = 0; i < r.cena.length; i++) {
        if (r.cena[i] !== null) { bodu++; vzorek = Math.max(vzorek, r.vzorek[i] || 0); }
      }
      if (bodu < 5) continue;
      if (!nej || bodu > nej.bodu || (bodu === nej.bodu && vzorek > nej.vzorek)) {
        nej = { klic: k, druh: c[2], uroven: c[0], r: r, bodu: bodu, vzorek: vzorek };
      }
    }
    return nej;
  }

  function maloVzorku(H, vzorek, uroven) {
    var dost = H && typeof H.dost === 'number' ? H.dost : 0;
    if (!dost || vzorek >= dost) return '';

    var kde = uroven === 'kraj' ? 'celého kraje' : (uroven === 'cr' ? 'celé ČR' : 'celého okresu');
    return 'Na cenu ' + kde + ' je to málo — berte to jako hrubé vodítko. ';
  }

  function kresli(el, H, vyber, kde, strucne, navic) {
    var dny = H.dny, r = vyber.r;
    var body = [];
    for (var i = 0; i < dny.length; i++) {
      if (r.cena[i] !== null) body.push({ den: dny[i], cena: r.cena[i], vzorek: r.vzorek[i] });
    }
    if (body.length < 5) return false;

    var st = root.getComputedStyle ? root.getComputedStyle(el) : null;
    var odsad = st ? (parseFloat(st.paddingLeft) || 0) + (parseFloat(st.paddingRight) || 0) : 0;
    var W = Math.max(280, Math.round((el.clientWidth || 900) - odsad));

    var Hh = (W < 560 ? (strucne ? 104 : 150) : (strucne ? 128 : 190)) + (navic || 0);

    var L = W < 560 ? 56 : 68, P = 14, D = 28;
    var min = Infinity, max = -Infinity;
    body.forEach(function (b) { min = Math.min(min, b.cena); max = Math.max(max, b.cena); });

    var stred = (max + min) / 2;
    var rozsah = Math.max((max - min) * 1.7, stred * 0.10) || 1;
    var dolu = stred - rozsah / 2, nahoru = stred + rozsah / 2;
    var podilOsy = (max - min) / rozsah * 100;
    var x = function (i) { return L + (W - L - P) * (body.length === 1 ? 0.5 : i / (body.length - 1)); };
    var y = function (v) { return P + (Hh - P - D) * (1 - (v - dolu) / (nahoru - dolu)); };

    var d = body.map(function (b, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(b.cena).toFixed(1); }).join(' ');

    var prvni = body[0], posledni = body[body.length - 1];
    var zmena = prvni.cena ? (posledni.cena - prvni.cena) / prvni.cena * 100 : 0;
    var popisek = esc(vyber.druh.toLowerCase()) + ' ' + esc(kde);
    var nadpis = 'Nabídková cena za m² — ' + popisek;

    var terce = body.map(function (b, i) {
      return '<g class="gc-bod" data-i="' + i + '">' +
        '<circle class="gc-hit" cx="' + x(i).toFixed(1) + '" cy="' + y(b.cena).toFixed(1) + '" r="14"></circle>' +
        '<circle class="gc-tec" cx="' + x(i).toFixed(1) + '" cy="' + y(b.cena).toFixed(1) + '" r="4.5"></circle></g>';
    }).join('');

    var stredOsy = (nahoru + dolu) / 2;
    var osaY = '<text class="gc-popisek" x="' + (L - 8) + '" y="' + (P + 4) + '" text-anchor="end">'
        + cislo(nahoru) + '\u00a0Kč/m²</text>'
      + '<text class="gc-popisek" x="' + (L - 8) + '" y="' + (y(stredOsy) + 4).toFixed(1) + '" text-anchor="end">'
        + cislo(stredOsy) + '\u00a0Kč/m²</text>'
      + '<text class="gc-popisek" x="' + (L - 8) + '" y="' + (Hh - D + 4) + '" text-anchor="end">'
        + cislo(dolu) + '\u00a0Kč/m²</text>';

    var linky = '<line class="gc-vodici" x1="' + L + '" y1="' + P + '" x2="' + (W - P) + '" y2="' + P + '"></line>'
      + '<line class="gc-vodici gc-vodici-stred" x1="' + L + '" y1="' + y((nahoru + dolu) / 2).toFixed(1)
        + '" x2="' + (W - P) + '" y2="' + y((nahoru + dolu) / 2).toFixed(1) + '"></line>'
      + '<line class="gc-vodici" x1="' + L + '" y1="' + (Hh - D) + '" x2="' + (W - P) + '" y2="' + (Hh - D) + '"></line>';

    var konec = '<circle class="gc-konec" cx="' + x(body.length - 1).toFixed(1) + '" cy="' + y(posledni.cena).toFixed(1) + '" r="4"></circle>';
    var kdyIndexy = [0, Math.round((body.length - 1) / 3), Math.round((body.length - 1) * 2 / 3), body.length - 1]
      .filter(function (v, i, p2) { return p2.indexOf(v) === i; });
    var osaX = kdyIndexy.map(function (i, poradi) {
      var kotva = poradi === 0 ? 'start' : (poradi === kdyIndexy.length - 1 ? 'end' : 'middle');
      return '<text class="gc-popisek" x="' + x(i).toFixed(1) + '" y="' + (Hh - D + 18) + '" text-anchor="' + kotva + '">'
        + esc(denKratce(body[i].den)) + '</text>';
    }).join('');

    var radky = body.map(function (b) {
      return '<tr><td>' + esc(denKratce(b.den)) + '</td><td>' + cislo(b.cena) + ' Kč/m²</td><td>' + b.vzorek + '</td></tr>';
    }).join('');

    el.innerHTML =
      '<figure class="gc" data-rada="' + esc(vyber.klic) + '">' +
        '<figcaption class="gc-hlava">' +
          '<b>' + esc(nadpis) + '</b>' +
          '<span class="gc-ted">' + cislo(posledni.cena) + ' Kč/m²' +

            '<i class="gc-zmena">' +
              (zmena > 0 ? '+' : '') + cislo(zmena) + ' % za ' + body.length + ' dní</i></span>' +
        '</figcaption>' +
        '<div class="gc-plocha">' +

            '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" ' +
            'aria-label="' + esc(nadpis + ': od ' + cislo(prvni.cena) + ' do ' + cislo(posledni.cena) + '\u00a0Kč za metr čtvereční') + '">' +

            linky + osaY + osaX +
            '<path class="gc-cara" d="' + d + '"></path>' + konec +
            '<line class="gc-kriz" x1="0" y1="' + P + '" x2="0" y2="' + (Hh - D) + '" hidden></line>' +
            terce +
          '</svg>' +
          '<div class="gc-bublina" hidden></div>' +
        '</div>' +

        '<p class="gc-pozn">Medián <b>nabídkové</b> ceny z <b>' + vyber.vzorek + '</b> nabídek ' +
          esc(kde) + (strucne ? '. '
            : ' — ne ceny, za které se pozemky prodaly; ty ve veřejných zdrojích nejsou. ') +

          maloVzorku(H, vyber.vzorek, vyber.uroven) +
          (strucne ? '' : 'Hladina se mění i tím, že nabídky přibývají a mizí. ') +

          (strucne ? '' : 'Nad grafem stojí medián za celou skupinu druhů, kdežto čára je ' +
          'za ten jeden druh, který je v nadpisu — proto se čísla nerovnají. ') +

          (strucne ? 'Osa nezačíná nulou.' :
            'Čísla u svislé osy jsou meze, mezi kterými se čte; osa nezačíná nulou. ' +
            (cislo(min) === cislo(max)
              ? 'Po zaokrouhlení vyšly všechny naměřené dny na ' + cislo(min) + ' Kč/m², proto je čára plochá.'
              : 'Naměřené hodnoty leží mezi ' + cislo(min) + ' a ' + cislo(max) + ' Kč/m², takže čára zabírá ' +
                (podilOsy < 1 ? 'necelé procento' : Math.round(podilOsy) + ' %') + ' výšky osy.')) +
          '</p>' +
        '<details class="gc-tab"><summary>Čísla v tabulce</summary>' +
          '<table><caption class="visually-hidden">' + esc(nadpis) + '</caption>' +
          '<thead><tr><th>Den</th><th>Medián</th><th>Z kolika nabídek</th></tr></thead>' +
          '<tbody>' + radky + '</tbody></table></details>' +
      '</figure>';

    var svg = el.querySelector('svg');
    var bub = el.querySelector('.gc-bublina');
    var kriz = el.querySelector('.gc-kriz');
    var plochaEl = el.querySelector('.gc-plocha');
    function ukaz(i) {
      var b = body[i];
      if (!b) return;
      bub.innerHTML = '<b>' + cislo(b.cena) + ' Kč/m²</b><span>' + esc(denKratce(b.den)) +
        ' · z ' + b.vzorek + ' nabídek</span>';
      bub.hidden = false;
      kriz.setAttribute('x1', x(i)); kriz.setAttribute('x2', x(i)); kriz.hidden = false;
      var pom = x(i) / W;
      bub.style.left = (pom * 100) + '%';

      var vysoko = (y(b.cena) - P) / (Hh - P - D) < 0.5;
      bub.style.top = vysoko ? 'auto' : '2px';
      bub.style.bottom = vysoko ? '34px' : 'auto';
      bub.style.transform = 'translateX(' + (pom > 0.75 ? '-100%' : pom < 0.25 ? '0' : '-50%') + ')';
      [].forEach.call(el.querySelectorAll('.gc-bod'), function (g, j) { g.classList.toggle('on', j === i); });
    }
    function schovej() {
      bub.hidden = true; kriz.hidden = true;
      [].forEach.call(el.querySelectorAll('.gc-bod'), function (g) { g.classList.remove('on'); });
    }
    function zBodu(ev) {
      var r2 = svg.getBoundingClientRect();
      var kx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r2.left;
      var pom = kx / r2.width * W;
      var nej = 0, nejD = Infinity;
      for (var i = 0; i < body.length; i++) {
        var dd = Math.abs(x(i) - pom);
        if (dd < nejD) { nejD = dd; nej = i; }
      }
      ukaz(nej);
    }
    plochaEl.addEventListener('mousemove', zBodu);
    plochaEl.addEventListener('mouseleave', schovej);
    plochaEl.addEventListener('touchstart', function (e) { zBodu(e); }, { passive: true });
    plochaEl.addEventListener('touchmove', function (e) { zBodu(e); }, { passive: true });
    plochaEl.addEventListener('touchend', schovej);

    if (!navic) {

      var sekceT = el.closest ? el.closest('.pz-vyvoj') : null;
      if (sekceT) { sekceT.classList.add('ma-graf'); sekceT.classList.remove('ceka'); }
      var stT = root.getComputedStyle ? root.getComputedStyle(el) : st;
      var vnitrek = el.clientHeight
        - (stT ? (parseFloat(stT.paddingTop) || 0) + (parseFloat(stT.paddingBottom) || 0) : 0);
      var figEl = el.querySelector('figure.gc');
      var zbyva = Math.round(vnitrek - (figEl ? figEl.offsetHeight : 0));
      if (zbyva >= 12) {
        var krok = Math.min(zbyva, 200);
        var hotovo = kresli(el, H, vyber, kde, strucne, krok);

        var fig2 = el.querySelector('figure.gc');
        var prelezlo = fig2 ? Math.round(fig2.offsetHeight - vnitrek) : 0;
        if (prelezlo > 2 && krok > prelezlo) hotovo = kresli(el, H, vyber, kde, strucne, krok - prelezlo);
        return hotovo;
      }
    }
    return true;
  }

  function postav(el) {
    var uroven = el.getAttribute('data-uroven');

    var nazev = el.getAttribute('data-nazev') || '';
    var kde = el.getAttribute('data-kde') || nazev;

    var seznam = [];
    if (uroven) seznam.push({ uroven: uroven, nazev: nazev, kde: kde });
    (el.getAttribute('data-zalohy') || '').split(';').forEach(function (z) {
      var c = z.split('|');
      if (c[0]) seznam.push({ uroven: c[0], nazev: c[1] || '', kde: c[2] || c[1] || '' });
    });
    if (!seznam.length) return Promise.resolve(false);

    var strucne = el.hasAttribute('data-strucne');

    var skupina = el.getAttribute('data-skupina') || '';

    return nacti().then(function (H) {
      if (!H || !H.rady) return false;
      for (var i = 0; i < seznam.length; i++) {
        var m = seznam[i];

        if (m.uroven !== 'cr' && !m.nazev) continue;
        var v = vyberRadu(H, m.uroven, m.nazev, skupina);

        if (!v) continue;
        try {
          if (kresli(el, H, v, m.kde, strucne) === true) {

            var sekce = el.closest ? el.closest('.pz-vyvoj') : null;
            if (sekce) { sekce.classList.add('ma-graf'); sekce.classList.remove('ceka'); }
            return true;
          }
        }
        catch (e) { return false;   }
      }
      return false;
    });
  }

  function start() {
    var mista = [].slice.call(document.querySelectorAll('[data-graf-cen]'));
    if (!mista.length) return;

    if (typeof IntersectionObserver === 'function') {
      var io = new IntersectionObserver(function (zaznamy) {
        zaznamy.forEach(function (z) {
          if (!z.isIntersecting) return;
          io.unobserve(z.target);
          postav(z.target);
        });
      }, { rootMargin: '300px' });
      mista.forEach(function (m) { io.observe(m); });
    } else {
      mista.forEach(postav);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  root.PKGrafCen = { postav: postav, vyberRadu: vyberRadu };
}(typeof window !== 'undefined' ? window : globalThis));
