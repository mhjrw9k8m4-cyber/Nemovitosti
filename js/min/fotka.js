(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PK_FOTKA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PREDPONA = 'https://api.bezrealitky.cz/media/cache/record_main/data/images/advert/';
  var HOSTITEL = 'api.bezrealitky.cz';

  var OKD_PREDPONA = 'https://d1ws838f4e5d65.cloudfront.net/api/v1/portal/auctions/';
  var OKD_HOSTITEL = 'd1ws838f4e5d65.cloudfront.net';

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
    return zdroj === 'okd' ? cisloFotky(jmeno) : jmenoSedi(jmeno);
  }

  function url(d) {
    if (!d || !d.f) return null;

    if (d.fz === 'okd') {
      var drazba = (d.fi != null && /^\d{3,}$/.test(String(d.fi)))
        ? String(d.fi) : cisloDrazby(d.url);
      if (!drazba || !cisloFotky(d.f)) return null;
      return OKD_PREDPONA + drazba + '/images/' + d.f;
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
    var zaklad = hlavni.slice(0, hlavni.length - String(d.f).length);
    for (var i = 0; i < dalsi.length; i++) {
      if (!platneJmeno(d.fz, dalsi[i])) continue;
      var a = zaklad + dalsi[i];
      if (ven.indexOf(a) < 0) ven.push(a);
    }
    return ven;
  }

  return {
    PREDPONA: PREDPONA,
    HOSTITEL: HOSTITEL,
    OKD_PREDPONA: OKD_PREDPONA,
    OKD_HOSTITEL: OKD_HOSTITEL,
    cisloInzeratu: cisloInzeratu,
    cisloDrazby: cisloDrazby,
    cisloFotky: cisloFotky,
    platneJmeno: platneJmeno,
    zkratka: zkratka,
    url: url,
    urls: urls,
  };
});
