(function (root) {
  'use strict';

  function hasArea(d) { return typeof d.area === 'number' && d.area > 0; }

  function zlomekPodilu(d) {
    if (!d) return null;
    if (!d.podil) return 1;
    var m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(d.zlomek || ''));
    if (!m) return null;
    var citatel = +m[1], jmenovatel = +m[2];
    if (!(citatel > 0) || !(jmenovatel > 0) || citatel > jmenovatel) return null;
    return citatel / jmenovatel;
  }

  function vymeraVCene(d) {
    if (!hasArea(d)) return null;

    if (d.vymera_podilu) return d.area;
    var z = zlomekPodilu(d);
    return z == null ? null : d.area * z;
  }

  var MEZ_NEUVERITELNA = 30000;

  var MEZ_NEUVERITELNA_BYDLENI = 500000;

  function jePozemek(o) { return !o || !o.kat || o.kat === 'pozemek'; }

  var KAT_PODLAHOVA = { byt: 1, garaz: 1 };
  function maPodlahovou(o) { return !!(o && o.kat && KAT_PODLAHOVA[o.kat]); }

  function meritelnaVymera(o) { return jePozemek(o) || maPodlahovou(o); }

  var SKUPINA_KAT = { dum: 'Dům', byt: 'Byt', chata: 'Chata', farma: 'Farma',
    areal: 'Areál', komercni: 'Komerční objekt', garaz: 'Garáž', jine: 'Jiná nemovitost' };
  function skupinaNabidky(o) {
    if (o && o.kat && o.kat !== 'pozemek') return SKUPINA_KAT[o.kat] || 'Jiná nemovitost';
    return druhGroup(o && o.druh);
  }

  function zaMetr(d) {
    if (!jePozemek(d)) return null;
    var v = vymeraVCene(d);
    if (!(v > 0) || !d || !(d.price > 0)) return null;
    var zm = d.price / v;
    return zm > mezNeuveritelna(d) ? null : zm;
  }

  function mezNeuveritelna(d) {
    return maPodlahovou(d) ? MEZ_NEUVERITELNA_BYDLENI : MEZ_NEUVERITELNA;
  }

  function zaMetrVeSkupine(d) {
    if (!meritelnaVymera(d)) return null;
    var v = vymeraVCene(d);
    if (!(v > 0) || !d || !(d.price > 0)) return null;
    var zm = d.price / v;
    return zm > mezNeuveritelna(d) ? null : zm;
  }

  function zaMetrPopis(d) {
    if (!d || !d.podil) return '';
    var z = zlomekPodilu(d);
    if (z == null) return '';

    if (d.vymera_podilu) {
      return 'Jde o spoluvlastnický podíl' + (d.zlomek ? ' ' + d.zlomek : '') +
        '. Výměra je ta podílová, tedy ta, která vám připadne — '
        + 'celá parcela je větší.';
    }
    return 'Přepočteno na spoluvlastnický podíl' + (d.zlomek ? ' ' + d.zlomek : '') +
      ' — tolik platíte za metr, který vám připadne. Výměra v inzerátu je celá parcela.';
  }

  function zaMetrKratce(d) {
    if (!d || !d.podil) return '';
    if (zlomekPodilu(d) == null) return '';
    return d.vymera_podilu ? 'za metr, který vám připadne' : 'přepočteno na váš podíl';
  }

  function spravniCena(d) {
    return !!d && /SPÚ|státní půd/i.test(d.extra || '');
  }

  var DRUH_PAMET = new Map();
  var DRUH_PAMET_STROP = 500;
  function druhGroup(s) {
    if (DRUH_PAMET.has(s)) return DRUH_PAMET.get(s);
    var vyslo = druhGroupSpocti(s);
    if (DRUH_PAMET.size < DRUH_PAMET_STROP) DRUH_PAMET.set(s, vyslo);
    return vyslo;
  }
  function druhGroupSpocti(s) {
    s = (s || '').toLowerCase();
    if (s.indexOf('les') !== -1) return 'Lesní pozemek';
    if (s.indexOf('stavební') !== -1 || s.indexOf('zastav') !== -1) return 'Stavební / zastavěná';
    if (s.indexOf('orná') !== -1) return 'Orná půda';
    if (s.indexOf('zahrad') !== -1) return 'Zahrada';
    if (s.indexOf('travní') !== -1 || s.indexOf('louk') !== -1 || s.indexOf('pastvin') !== -1) return 'Louka / travní porost';
    if (s.indexOf('vinice') !== -1 || s.indexOf('sad') !== -1) return 'Vinice / sad';
    if (s.indexOf('ostatní') !== -1) return 'Ostatní plocha';
    return 'Jiný pozemek';
  }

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

  var KRAJ_KDE = {
    'Praha': 'v Praze',
    'Středočeský': 've Středočeském kraji',
    'Jihočeský': 'v Jihočeském kraji',
    'Plzeňský': 'v Plzeňském kraji',
    'Karlovarský': 'v Karlovarském kraji',
    'Ústecký': 'v Ústeckém kraji',
    'Liberecký': 'v Libereckém kraji',
    'Královéhradecký': 'v Královéhradeckém kraji',
    'Pardubický': 'v Pardubickém kraji',
    'Vysočina': 'na Vysočině',
    'Jihomoravský': 'v Jihomoravském kraji',
    'Olomoucký': 'v Olomouckém kraji',
    'Zlínský': 've Zlínském kraji',
    'Moravskoslezský': 'v Moravskoslezském kraji'
  };

  function kdeText(uroven, nazev) {

    if (uroven === 'okoli') return 'v okolí do ' + nazev;
    if (uroven === 'okres') return 'v okrese ' + nazev;
    return KRAJ_KDE[nazev] || ('v kraji ' + nazev);
  }

  function skupinaText(type) {
    if (type === 'drazba') return 'v dražbě';
    if (type === 'exekuce') return 'v nabídce';
    return 'v prodeji';
  }

  var SLOVO_2P = { pozemek: 'pozemků', dum: 'domů', byt: 'bytů', chata: 'chat',
    garaz: 'garáží', areal: 'areálů', komercni: 'komerčních objektů',
    farma: 'usedlostí', jine: 'nemovitostí' };
  function slovoNabidky(o) {
    var k = o && o.kat ? String(o.kat) : 'pozemek';
    return SLOVO_2P[k] || 'nemovitostí';
  }

  function druhNabidky(o) {
    return (!o || !o.kat || o.kat === 'pozemek') ? ' téhož druhu' : '';
  }

  function median(serazene) {
    if (!serazene.length) return null;
    var n = serazene.length, p = Math.floor(n / 2);
    return n % 2 ? serazene[p] : (serazene[p - 1] + serazene[p]) / 2;
  }

  var MEZ_SLEVA = 15;

  var POPTAVKA_TYP = { drazba: 22, exekuce: 18, obec: 12, sale: 8, majitel: 10 };
  function poptavka(d, o) {
    var typeBonus = POPTAVKA_TYP[d.type] || 0;

    var body = 0;

    if (o && o.podleVelikosti && !o.pochybna && !o.nejisty && !o.podil
        && o.podOdhadem >= MEZ_SLEVA && !spravniCena(d)) {

      body = Math.min(45, Math.round((o.podOdhadem - MEZ_SLEVA) * 45 / 35));
    }
    return Math.max(6, Math.round(9 + typeBonus + body));
  }
  var MEZ_POCHYBNA = 60;

  var MEZ_ROZPTYL = 1.2;

  var MEZ_CHYBA_DRUHU = 50;

  var MEZ_PRIZNAT_INZERENTA = 0.5;

  function rozbalModel(j) {
    if (!j || !Array.isArray(j.a) || !Array.isArray(j.c)) return null;
    var okresy = j.okresy || [], druhy = j.druhy || [], typy = j.typy || [];

    var kategorie = j.kategorie || [], k = j.k || [];
    var o = j.o || [], d = j.d || [], t = j.t || [], a = j.a, c = j.c;
    var la = j.la || [], lo = j.lo || [];

    var inzerenti = j.inzerenti || [], si = j.s || [];
    var n = a.length;
    if (!n || c.length !== n || o.length !== n || d.length !== n || t.length !== n) return null;
    var ven = new Array(n);
    for (var i = 0; i < n; i++) {
      ven[i] = {
        okres: okresy[o[i]] || '',
        druh: druhy[d[i]] || '',
        type: typy[t[i]] || '',
        area: a[i],
        price: c[i],
        lat: la[i] ? la[i] / 1e4 : 0,
        lng: lo[i] ? lo[i] / 1e4 : 0,
        kat: kategorie[k[i]] || undefined,
        inz: (si[i] >= 0 && inzerenti[si[i]]) || undefined,

      };
    }
    return ven;
  }

  function jenPozemky(DATA) {
    if (!Array.isArray(DATA)) return DATA;
    return DATA.filter(jePozemek);
  }

  function doModelu(DATA) {
    if (!Array.isArray(DATA)) return DATA;
    return DATA.filter(meritelnaVymera);
  }

  function postav(DATA, okresKraj, chybaDruhu) {
    DATA = doModelu(DATA);
    okresKraj = okresKraj || OKRES_KRAJ;

    chybaDruhu = chybaDruhu || null;

    var MEZ_JEDEN_INZERENT = 0.9;
    var podleTypu = {};

    var typOkres = {};
    var typKraj = {};
    var nabidkyOkres = {};
    var nabidkyKraj = {};
    var nabidkyCR = {};

    var OKOLI_PRIHRADKA = 0.5;
    var okoliPrihradky = {};

    DATA.forEach(function (d) {
      if (!hasArea(d) || !d.price) return;

      if (spravniCena(d)) return;
      var g = skupinaNabidky(d), m2 = d.price / d.area;
      (podleTypu[d.type + '|' + g] = podleTypu[d.type + '|' + g] || []).push(m2);
      if (d.okres) {
        var ko = d.type + '|' + g + '|' + d.okres;
        pridejDoHladiny(typOkres, ko, m2, d.inz);
        var kk = okresKraj[d.okres];
        if (kk) pridejDoHladiny(typKraj, d.type + '|' + g + '|' + kk, m2, d.inz);
      }

      if (d.type !== 'sale') return;

      var z = { a: d.area, m: m2 };

      if (isFinite(d.lat) && isFinite(d.lng)) {
        var zz = { a: d.area, m: m2,
          lat: Math.round(d.lat * 1e4) / 1e4, lng: Math.round(d.lng * 1e4) / 1e4 };
        var klic = g + '|' + Math.floor(zz.lat / OKOLI_PRIHRADKA) + '|' + Math.floor(zz.lng / OKOLI_PRIHRADKA);
        (okoliPrihradky[klic] = okoliPrihradky[klic] || []).push(zz);
      }
      (nabidkyCR[g] = nabidkyCR[g] || []).push(z);
      if (d.okres) (nabidkyOkres[g + '|' + d.okres] = nabidkyOkres[g + '|' + d.okres] || []).push(z);
      var kraj = okresKraj[d.okres];
      if (kraj) (nabidkyKraj[g + '|' + kraj] = nabidkyKraj[g + '|' + kraj] || []).push(z);
    });

    Object.keys(okoliPrihradky).forEach(function (k) {
      okoliPrihradky[k].sort(function (x, y) {
        return (x.lat - y.lat) || (x.lng - y.lng) || (x.a - y.a) || (x.m - y.m);
      });
    });

    function serad(idx) { Object.keys(idx).forEach(function (k) { idx[k].sort(function (a, b) { return a - b; }); }); }
    serad(podleTypu);

    function pridejDoHladiny(idx, k, m2, inz) {
      var b = idx[k] || (idx[k] = { samostatne: [], podleInz: null });
      if (!inz) { b.samostatne.push(m2); return; }
      if (!b.podleInz) b.podleInz = {};
      (b.podleInz[inz] = b.podleInz[inz] || []).push(m2);
    }
    var podilNejvetsiho = {};
    function dokonciHladinu(idx) {
      Object.keys(idx).forEach(function (k) {
        var b = idx[k], ven = b.samostatne.slice(), nej = 0, celkem = b.samostatne.length;
        if (b.podleInz) {
          Object.keys(b.podleInz).forEach(function (i) {
            var h = b.podleInz[i];
            celkem += h.length;
            if (h.length > nej) nej = h.length;
            for (var j = 0; j < h.length; j++) ven.push(h[j]);
          });
        }
        ven.sort(function (a, b2) { return a - b2; });
        idx[k] = ven;
        podilNejvetsiho[k] = celkem ? nej / celkem : 0;
      });
    }
    dokonciHladinu(typOkres);
    dokonciHladinu(typKraj);

    var R2_MEZ = 0.15;
    var SKLON = {};
    (function () {
      var podleDruhu = {};
      DATA.forEach(function (d) {
        if (!hasArea(d) || !d.price || d.type !== 'sale' || spravniCena(d)) return;
        var g = skupinaNabidky(d);
        (podleDruhu[g] = podleDruhu[g] || []).push({ a: d.area, m: d.price / d.area });
      });
      Object.keys(podleDruhu).forEach(function (g) {
        var v = podleDruhu[g];
        if (v.length < 40) { SKLON[g] = 0; return; }
        var n = v.length, sx = 0, sy = 0, i;
        var lx = new Array(n), ly = new Array(n);
        for (i = 0; i < n; i++) { lx[i] = Math.log(v[i].a); ly[i] = Math.log(v[i].m); sx += lx[i]; sy += ly[i]; }
        var mx = sx / n, my = sy / n, num = 0, den = 0;
        for (i = 0; i < n; i++) { num += (lx[i] - mx) * (ly[i] - my); den += (lx[i] - mx) * (lx[i] - mx); }
        var b = den ? num / den : 0;
        var ss = 0, sr = 0;
        for (i = 0; i < n; i++) { var pred = my + b * (lx[i] - mx); sr += (ly[i] - pred) * (ly[i] - pred); ss += (ly[i] - my) * (ly[i] - my); }
        var r2 = ss ? 1 - sr / ss : 0;
        SKLON[g] = r2 >= R2_MEZ ? b : 0;
      });
    }());

    var OKOLI_K = 10;
    var OKOLI_R = 25;
    function kmVzdalenost(aLat, aLng, bLat, bLng) {
      var R = 6371, r = Math.PI / 180;
      var dx = (bLat - aLat) * r, dy = (bLng - aLng) * r;
      var h = Math.sin(dx / 2) * Math.sin(dx / 2)
        + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dy / 2) * Math.sin(dy / 2);
      return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
    }

    var nejVzd = new Array(OKOLI_K), nejA = new Array(OKOLI_K), nejM = new Array(OKOLI_K);

    var KM_NA_STUPEN = 111.32;
    var SITO_LAT = (OKOLI_R / KM_NA_STUPEN) * 1.05;
    function okoliCeny(d, g) {
      if (!isFinite(d.lat) || !isFinite(d.lng) || !hasArea(d)) return null;
      var lat = Math.round(d.lat * 1e4) / 1e4, lng = Math.round(d.lng * 1e4) / 1e4;
      var pi = Math.floor(lat / OKOLI_PRIHRADKA), pj = Math.floor(lng / OKOLI_PRIHRADKA);
      var sirkaKm = KM_NA_STUPEN * Math.cos(lat * Math.PI / 180);
      var sitoLng = sirkaKm > 1 ? (OKOLI_R / sirkaKm) * 1.05 : 360;
      var mam = 0;
      for (var i = -1; i <= 1; i++) {
        for (var j = -1; j <= 1; j++) {
          var pole = okoliPrihradky[g + '|' + (pi + i) + '|' + (pj + j)];
          if (!pole) continue;

          var lo = 0, hi = pole.length, dolni = lat - SITO_LAT;
          while (lo < hi) { var stred = (lo + hi) >> 1; if (pole[stred].lat < dolni) lo = stred + 1; else hi = stred; }
          var horni = lat + SITO_LAT;
          for (var n = lo; n < pole.length; n++) {
            var x = pole[n];
            if (x.lat > horni) break;

            if (x.lat === lat && x.lng === lng && x.a === d.area && x.m * x.a === d.price) continue;
            var dlng = x.lng - lng; if (dlng < 0) dlng = -dlng;
            if (dlng > sitoLng) continue;
            var vzd = kmVzdalenost(lat, lng, x.lat, x.lng);
            if (vzd > OKOLI_R) continue;

            if (mam === OKOLI_K) {
              var r = (vzd - nejVzd[OKOLI_K - 1]) || (x.a - nejA[OKOLI_K - 1]) || (x.m - nejM[OKOLI_K - 1]);
              if (r >= 0) continue;
            }
            var k = (mam < OKOLI_K ? mam : OKOLI_K - 1);
            while (k > 0 && ((vzd - nejVzd[k - 1]) || (x.a - nejA[k - 1]) || (x.m - nejM[k - 1])) < 0) {
              nejVzd[k] = nejVzd[k - 1]; nejA[k] = nejA[k - 1]; nejM[k] = nejM[k - 1];
              k--;
            }
            nejVzd[k] = vzd; nejA[k] = x.a; nejM[k] = x.m;
            if (mam < OKOLI_K) mam++;
          }
        }
      }
      if (mam < OKOLI_K) return null;
      var b = SKLON[g] || 0;
      var ven = [];
      for (var q = 0; q < OKOLI_K; q++) {
        ven.push(b ? nejM[q] * Math.pow(d.area / nejA[q], b) : nejM[q]);
      }
      ven.sort(function (p, q) { return p - q; });
      return ven;
    }

    function ceny(pole, plocha, druhG) {
      if (!pole) return null;
      var b = (druhG && SKLON[druhG]) || 0;
      var uzke = b ? 10 : 3;
      var out = [];
      for (var i = 0; i < pole.length; i++) {
        if (plocha && (pole[i].a < plocha / uzke || pole[i].a > plocha * uzke)) continue;
        out.push(b && plocha ? pole[i].m * Math.pow(plocha / pole[i].a, b) : pole[i].m);
      }
      out.sort(function (a, b2) { return a - b2; });
      return out;
    }

    var medianTypu = {};
    Object.keys(podleTypu).forEach(function (k) { medianTypu[k] = median(podleTypu[k]); });

    var MIN_VZOREK = 8;

    function hladina(d) {
      var g = skupinaNabidky(d);
      var kroky = [nabidkyOkres[g + '|' + d.okres], nabidkyKraj[g + '|' + okresKraj[d.okres]], nabidkyCR[g]];
      for (var i = 0; i < kroky.length; i++) {
        var a = ceny(kroky[i], d.area, g);
        if (a && a.length >= MIN_VZOREK) return median(a);
      }
      for (var j = 0; j < kroky.length; j++) {
        var b = ceny(kroky[j], 0, g);
        if (b && b.length >= MIN_VZOREK) return median(b);
      }
      return medianTypu[d.type + '|' + g] || null;
    }

    function neduveryhodna(d) {
      if (!hasArea(d) || !d.price) return false;
      var med = hladina(d);
      return med ? (d.price / d.area) < med / 50 : false;
    }

    function nesrovnatelna(d) { return !!(d && d.podil); }

    function percentil(d) {
      if (!hasArea(d) || !d.price || neduveryhodna(d) || nesrovnatelna(d)) return null;

      if (spravniCena(d)) return null;
      var g = skupinaNabidky(d);
      var kOkres = d.type + '|' + g + '|' + d.okres;
      var kKraj = d.type + '|' + g + '|' + okresKraj[d.okres];

      var zdroje = [
        { pole: typOkres[kOkres], klic: kOkres, uroven: 'okres', kde: d.okres },
        { pole: typKraj[kKraj], klic: kKraj, uroven: 'kraj', kde: okresKraj[d.okres] }
      ];
      for (var z = 0; z < zdroje.length; z++) {
        var arr = zdroje[z].pole;
        if (!arr || arr.length < 10) continue;

        if (podilNejvetsiho[zdroje[z].klic] > MEZ_JEDEN_INZERENT) continue;
        if (arr[arr.length - 1] <= arr[0] * 1.2) continue;

        var val = d.price / d.area, pod = 0, nad = 0;
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] < val) pod++;
          else if (arr[i] > val) nad++;
        }
        var pct = Math.round(pod / arr.length * 100);
        var levnejsich = Math.round(nad / arr.length * 100);

        if (levnejsich > 99) levnejsich = 99;
        if (pct > 99) pct = 99;

        var od = odhad(d);
        if (od && od.podleVelikosti && !od.podil) {
          if (pct > 35 && od.podOdhadem >= 15) return null;
          if (pct <= 35 && od.podOdhadem <= -15) return null;
        }

        return { pct: pct, cheaper: levnejsich, sample: arr.length,
          nejlevnejsi: pod === 0, nejdrazsi: nad === 0,
          uroven: zdroje[z].uroven, kde: zdroje[z].kde, hodnoty: arr,

          podilInz: podilNejvetsiho[zdroje[z].klic] || 0 };
      }
      return null;
    }

    var pametOdhadu = (typeof WeakMap === 'function') ? new WeakMap() : null;
    function odhad(d) {
      if (!pametOdhadu || !d || typeof d !== 'object') return odhadSpocti(d);
      if (pametOdhadu.has(d)) return pametOdhadu.get(d);
      var v = odhadSpocti(d);
      pametOdhadu.set(d, v);
      return v;
    }

    function chybaProDruh(g) {
      var z = chybaDruhu && chybaDruhu[g];
      return z && typeof z.ch === 'number' ? z.ch : null;
    }

    function nepresnyDruh(g) {
      var ch = chybaProDruh(g);
      return ch != null && ch > MEZ_CHYBA_DRUHU;
    }

    function odhadSpocti(d) {
      if (!meritelnaVymera(d)) return null;
      if (!hasArea(d) || !d.price || neduveryhodna(d)) return null;
      var g = skupinaNabidky(d);
      var zdroje = [
        { pole: nabidkyOkres[g + '|' + d.okres], uroven: 'okres', kde: d.okres },
        { pole: nabidkyKraj[g + '|' + okresKraj[d.okres]], uroven: 'kraj', kde: okresKraj[d.okres] }
      ];

      var kroky = [];

      var okoli = okoliCeny(d, g);
      if (okoli) kroky.push({ arr: okoli, uroven: 'okoli', kde: OKOLI_R + '\u00a0km', podleVelikosti: true });
      zdroje.forEach(function (z) { kroky.push({ pole: z.pole, plocha: d.area, uroven: z.uroven, kde: z.kde, podleVelikosti: true }); });
      zdroje.forEach(function (z) { kroky.push({ pole: z.pole, plocha: 0, uroven: z.uroven, kde: z.kde, podleVelikosti: false }); });
      for (var i = 0; i < kroky.length; i++) {
        var k = kroky[i];
        if (!k.arr) k.arr = ceny(k.pole, k.plocha, g);
        if (!k.arr || k.arr.length < MIN_VZOREK) continue;
        var med = median(k.arr);
        if (!med) continue;
        var castka = Math.round(med * d.area);

        if (d.price > castka * 8) return null;
        var pod = castka > 0 ? Math.round((castka - d.price) / castka * 100) : 0;

        var kvart = function (p) { return k.arr[Math.min(k.arr.length - 1, Math.floor(p * k.arr.length))]; };
        var rozptyl = med ? (kvart(0.75) - kvart(0.25)) / med : null;
        return {
          castka: castka,
          zaM2: med,
          uroven: k.uroven,
          kde: k.kde,
          vzorek: k.arr.length,
          podleVelikosti: k.podleVelikosti,
          druh: g,
          rozdil: castka - d.price,

          podOdhadem: pod,

          podil: nesrovnatelna(d),
          pochybna: pod >= MEZ_POCHYBNA,

          rozptyl: rozptyl,

          chybaDruhu: chybaProDruh(g),
          nejisty: (rozptyl != null && rozptyl > MEZ_ROZPTYL) || nepresnyDruh(g)
        };
      }
      return null;
    }

    function hladinaMista(uroven, nazev, druhG) {
      var pole = uroven === 'okres' ? nabidkyOkres[druhG + '|' + nazev]
        : uroven === 'kraj' ? nabidkyKraj[druhG + '|' + nazev]
        : nabidkyCR[druhG];
      var a = ceny(pole, 0, druhG);
      if (!a || a.length < MIN_VZOREK) return null;
      return { zaM2: median(a), vzorek: a.length };
    }

    return {
      druhGroup: druhGroup,
      spravniCena: spravniCena,
      hladinaMista: hladinaMista,
      MIN_VZOREK: MIN_VZOREK,
      MEZ_POCHYBNA: MEZ_POCHYBNA,
      MEZ_SLEVA: MEZ_SLEVA,
      MEZ_ROZPTYL: MEZ_ROZPTYL,
      MEZ_CHYBA_DRUHU: MEZ_CHYBA_DRUHU,
      chybaProDruh: chybaProDruh,

      presnostDruhu: function (g) { return (chybaDruhu && chybaDruhu[g]) || null; },
      neduveryhodna: neduveryhodna,
      percentil: percentil,

      vzorekPrihradky: function (d) {
        if (!d || !d.okres) return null;
        var g = skupinaNabidky(d);
        var ko = typOkres[d.type + '|' + g + '|' + d.okres];
        var kk = typKraj[d.type + '|' + g + '|' + okresKraj[d.okres]];
        var no = (ko && ko.length) || 0, nk = (kk && kk.length) || 0;
        if (!no && !nk) return null;
        return nk > no
          ? { n: nk, uroven: 'kraj', kde: okresKraj[d.okres] }
          : { n: no, uroven: 'okres', kde: d.okres };
      },
      odhad: odhad,

      poptavka: function (d) { return poptavka(d, odhad(d)); },
      medianTypu: medianTypu,

      sklon: SKLON
    };
  }

  function blokOdhadu(model, d, volby) {
    volby = volby || {};
    var fmt = volby.fmt || function (x) { return String(x); };
    var esc = volby.esc || function (x) { return x; };
    if (!model) return '';
    var o = model.odhad(d);

    if (!o || !o.podleVelikosti) return '';
    var kde = kdeText(o.uroven, o.kde);

    var chD = model.chybaProDruh ? model.chybaProDruh(o.druh) : null;
    var mlciOCastce = chD != null && chD > (model.MEZ_CHYBA_DRUHU || 50);

    var coJe = model.spravniCena && model.spravniCena(d) ? 'Cena stanovená úředně'
      : d.type === 'drazba' ? 'Vyvolávací cena'
      : (d.type === 'exekuce' ? 'Uváděná cena' : 'Nabídková cena');

    if (o.podil) {
      return '<div class="md-odhad' + (volby.trida || '') + '">' +
        '<div class="mo-rozdil mo-pochybna"><b>Srovnání s okolím tu neděláme</b> — v ceně je jen ' +
        '<b>spoluvlastnický podíl</b>, kdežto výměra v inzerátu je celá parcela. ' +
        'Rozdíl proti obvyklé ceně by byl ten zlomek, ne sleva.</div>' +
        '<p class="mo-pozn">Kolik tu stojí <b>celé</b> pozemky: medián <b>' + fmt(Math.round(o.zaM2)) +
        '\u00a0Kč/m²</b> — z <b>' + o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) +
        ') a podobné výměry ' + kde + '. Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
        (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
        '</p></div>';
    }

    if (model.spravniCena && model.spravniCena(d)) {
      return '<div class="md-odhad' + (volby.trida || '') + '">' +
        '<div class="mo-radek"><span class="mo-k">' + coJe + '</span><span class="mo-v">' + fmt(d.price) + '\u00a0Kč</span></div>' +
        '<div class="mo-rozdil mo-pochybna"><b>Se trhem to nesrovnáváme</b> — tuhle cenu nestanovil trh, ' +
        'ale úřad: Státní pozemkový úřad prodává podle <b>§ 12</b> oprávněné osobě. ' +
        'Rozdíl proti obvyklé ceně proto není sleva.</div>' +
        '<p class="mo-pozn">Kolik tu stojí pozemky <b>na trhu</b>: medián <b>' + fmt(Math.round(o.zaM2)) +
        '\u00a0Kč/m²</b> — z <b>' + o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) +
        ') a podobné výměry ' + kde + '. Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
        (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
        '</p></div>';
    }

    if (o.podOdhadem < 15) return '';
    return '<div class="md-odhad' + (volby.trida || '') + '">' +
      '<div class="mo-radek"><span class="mo-k">' + coJe + '</span><span class="mo-v">' + fmt(d.price) + ' Kč</span></div>' +

      '<div class="mo-radek mo-hlavni"><span class="mo-k">Obvyklá cena<span class="mo-kde">' + kde + '</span></span><span class="mo-v">'
        + (mlciOCastce ? 'neuvádíme' : fmt(o.castka) + '\u00a0Kč') + '</span></div>' +

      (mlciOCastce ? '' :
      '<div class="mo-rozdil' + (o.pochybna || o.nejisty ? ' mo-pochybna' : '') + '"><b>o\u00a0' + o.podOdhadem + '\u00a0% níž</b>' +
        (o.pochybna ? ' — takový rozdíl bývá spoluvlastnický podíl nebo jiná výměra, ověřte si to'
          : o.nejisty ? ' — ale ceny podobných pozemků ' + kde + ' se mezi sebou liší násobky, takže tohle číslo je jen hrubé vodítko'
                    : ', tedy zhruba o ' + fmt(o.rozdil) + '\u00a0Kč') + '</div>') +
      '<p class="mo-pozn">Spočítáno z mediánu <b>' + fmt(Math.round(o.zaM2)) + ' Kč/m²</b> — z <b>' +
      o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) + ') a podobné výměry ' + kde + '. ' +
      'Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
      (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
      '</p>' + vetaOPresnosti(model, o, fmt, mlciOCastce) + '</div>';
  }

  function vetaOPresnosti(model, o, fmt, mlciOCastce) {
    if (!model || !model.presnostDruhu) return '';
    var z = model.presnostDruhu(o.druh);
    if (!z || typeof z.ch !== 'number') return '';
    var dolni = Math.round(o.zaM2 * (1 - z.ch / 100));
    var horni = Math.round(o.zaM2 * (1 + z.ch / 100));
    return '<p class="mo-pozn">Jak přesné to bývá: u tohoto druhu mine odhad typicky o <b>'
      + z.ch + '\u00a0%</b>'
      + (dolni > 0 ? ', tedy zhruba <b>' + fmt(dolni) + '\u2013' + fmt(horni) + '\u00a0Kč/m²</b>' : '')
      + '. Změřeno křížově na ' + z.n + ' nabídkách téhož druhu'
      + (z.z < z.n ? ' (u ' + (z.n - z.z) + ' z nich odhad nevznikne vůbec)' : '') + '.'
      + (mlciOCastce ? ' Proto u tohoto druhu obvyklou cenu neuvádíme — pořadí mezi podobnými pozemky platí dál.' : '')
      + '</p>';
  }

  var DOST_NABIDEK = 25;

  root.PK_CENY = { DOST_NABIDEK: DOST_NABIDEK,
    postav: postav, jenPozemky: jenPozemky, jePozemek: jePozemek,

    skupinaNabidky: skupinaNabidky, meritelnaVymera: meritelnaVymera,
    doModelu: doModelu, KAT_PODLAHOVA: KAT_PODLAHOVA,
    zaMetrVeSkupine: zaMetrVeSkupine,
    rozbalModel: rozbalModel, druhGroup: druhGroup, median: median, OKRES_KRAJ: OKRES_KRAJ,
    MEZ_PRIZNAT_INZERENTA: MEZ_PRIZNAT_INZERENTA,
    kdeText: kdeText, skupinaText: skupinaText, blokOdhadu: blokOdhadu,
    slovoNabidky: slovoNabidky, druhNabidky: druhNabidky,
    zlomekPodilu: zlomekPodilu, vymeraVCene: vymeraVCene, zaMetr: zaMetr, zaMetrPopis: zaMetrPopis,
    zaMetrKratce: zaMetrKratce,

    spravniCena: spravniCena,

    druhPametKolik: function () { return DRUH_PAMET.size; },

    poptavka: poptavka,

    MEZ_NEUVERITELNA: MEZ_NEUVERITELNA,
    MEZ_NEUVERITELNA_BYDLENI: MEZ_NEUVERITELNA_BYDLENI,
    mezNeuveritelna: mezNeuveritelna };
}(typeof window !== 'undefined' ? window : globalThis));
