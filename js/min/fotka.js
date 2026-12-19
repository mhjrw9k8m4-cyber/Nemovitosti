(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PK_FOTKA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PREDPONA = 'https://api.bezrealitky.cz/media/cache/record_main/data/images/advert/';
  var HOSTITEL = 'api.bezrealitky.cz';

  var OKD_PREDPONA = 'https://d1ws838f4e5d65.cloudfront.net/api/v1/portal/auctions/';
  var OKD_HOSTITEL = 'd1ws838f4e5d65.cloudfront.net';

  var FARMY_PREDPONA = 'https://www.farmy.cz/pictures/catalog/nabidka_original_';
  var FARMY_HOSTITEL = 'www.farmy.cz';

  var VD_PREDPONA = 'https://www.verejnedrazby.cz/media/cache/vypis_aukci/A';
  var VD_HOSTITEL = 'www.verejnedrazby.cz';

  var EX_PREDPONA = 'https://exdrazby.cz/api/file/';
  var EX_PRIPONA = '?view=true&size=auction.crop';
  var EX_HOSTITEL = 'exdrazby.cz';

  function klicSouboru(url) {
    var m = /exdrazby\.cz\/api\/file\/([0-9a-f]{6,32})\b/i.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  function jeKlicSouboru(c) {
    return /^[0-9a-f]{6,32}$/i.test(String(c == null ? '' : c));
  }

  function cisloFarmy(url) {
    var m = /farmy\.cz\/nabidka_detail\?nab=(\d+)/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  function cisloAukce(url) {
    var m = /verejnedrazby\.cz\/(?:aukce\/[^?#]*?-)?A?(\d+)\/?(?:[?#]|$)/
      .exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  function poradiFotky(c) {
    return /^\d{2,3}$/.test(String(c == null ? '' : c));
  }

  function cisloDrazby(url) {
    var m = /okdrazby\.cz\/drazba\/(\d+)/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  function cisloInzeratu(url) {
    var m = /\/(\d{3,})-nabidka-/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  function zkratka(url, id) {
    var u = String(url == null ? '' : url);
    if (!u || u.indexOf(PREDPONA) !== 0) return null;
    var cislo = String(id == null ? '' : id);
    if (!/^\d{3,}$/.test(cislo)) return null;
    var cesta = Math.floor(Number(cislo) / 1000) + 'k/' + cislo + '/';
    var zbytek = u.slice(PREDPONA.length);
    if (zbytek.indexOf(cesta) !== 0) return null;
    var jmeno = zbytek.slice(cesta.length);

    return jmenoSedi(jmeno) ? jmeno : null;
  }

  function jmenoSedi(jmeno) {
    return /^[A-Za-z0-9._-]+\.(jpe?g|png|webp|avif)$/i.test(String(jmeno == null ? '' : jmeno));
  }

  function cisloFotky(c) {
    return /^\d{1,12}$/.test(String(c == null ? '' : c));
  }

  function platneJmeno(zdroj, jmeno) {
    if (zdroj === 'okd') return cisloFotky(jmeno);
    if (zdroj === 'fa') return poradiFotky(jmeno);
    if (zdroj === 'ex') return jeKlicSouboru(jmeno);
    return jmenoSedi(jmeno);
  }

  function url(d) {
    if (!d || !d.f) return null;

    if (d.fz === 'okd') {
      var drazba = (d.fi != null && /^\d{3,}$/.test(String(d.fi)))
        ? String(d.fi) : cisloDrazby(d.url);
      if (!drazba || !cisloFotky(d.f)) return null;
      return OKD_PREDPONA + drazba + '/images/' + d.f;
    }
    if (d.fz === 'fa') {
      var nabidka = (d.fi != null && /^\d{1,9}$/.test(String(d.fi)))
        ? String(d.fi) : cisloFarmy(d.url);
      if (!nabidka || !poradiFotky(d.f)) return null;
      return FARMY_PREDPONA + nabidka + '_' + d.f + '.jpg';
    }
    if (d.fz === 'ex') {

      if (!jeKlicSouboru(d.f)) return null;
      return EX_PREDPONA + d.f + EX_PRIPONA;
    }
    if (d.fz === 'vd') {
      var aukce = (d.fi != null && /^\d{1,9}$/.test(String(d.fi)))
        ? String(d.fi) : cisloAukce(d.url);
      if (!aukce || !jmenoSedi(d.f)) return null;
      return VD_PREDPONA + aukce + '/' + d.f;
    }

    var cislo = (d.fi != null && /^\d{3,}$/.test(String(d.fi)))
      ? String(d.fi) : cisloInzeratu(d.url);
    if (!cislo) return null;
    return PREDPONA + Math.floor(Number(cislo) / 1000) + 'k/' + cislo + '/' + d.f;
  }

  function urls(d) {
    var hlavni = url(d);
    if (!hlavni) return [];
    var ven = [hlavni];
    var dalsi = (d && d.fs) || [];
    if (!(dalsi instanceof Array)) return ven;

    for (var i = 0; i < dalsi.length; i++) {
      if (!platneJmeno(d.fz, dalsi[i])) continue;
      var a = url({ fz: d.fz, fi: d.fi, url: d.url, f: dalsi[i] });
      if (a && ven.indexOf(a) < 0) ven.push(a);
    }
    return ven;
  }

  return {
    PREDPONA: PREDPONA,
    HOSTITEL: HOSTITEL,
    OKD_PREDPONA: OKD_PREDPONA,
    OKD_HOSTITEL: OKD_HOSTITEL,
    FARMY_PREDPONA: FARMY_PREDPONA,
    FARMY_HOSTITEL: FARMY_HOSTITEL,
    VD_PREDPONA: VD_PREDPONA,
    VD_HOSTITEL: VD_HOSTITEL,
    EX_PREDPONA: EX_PREDPONA,
    EX_PRIPONA: EX_PRIPONA,
    EX_HOSTITEL: EX_HOSTITEL,
    klicSouboru: klicSouboru,
    jeKlicSouboru: jeKlicSouboru,
    cisloInzeratu: cisloInzeratu,
    cisloDrazby: cisloDrazby,
    cisloFarmy: cisloFarmy,
    cisloAukce: cisloAukce,
    cisloFotky: cisloFotky,
    poradiFotky: poradiFotky,
    platneJmeno: platneJmeno,
    zkratka: zkratka,
    url: url,
    urls: urls,
  };
});
