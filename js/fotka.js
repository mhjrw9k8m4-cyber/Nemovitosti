/* FOTKA NABÍDKY — jedna adresa, dvě strany webu
 * =====================================================================
 * Do 8. 11. 2026 nemělo fotku ANI JEDNO z 3 886 inzerátů na webu
 * (změřeno; viz úkol „Náhled bez fotky je tmavá deska"). Karta proto
 * ukazovala letecký snímek z katastru — poctivé, ale člověk, který si
 * vybírá dům, chce vidět dům.
 *
 * Sitemapa Bezrealitek u každého inzerátu fotku uvádí (§470), takže ji
 * od té doby máme. Adresa má ale sto třicet znaků:
 *
 *   https://api.bezrealitky.cz/media/cache/record_main/data/images/
 *   advert/1076k/1076264/1076264-1792345838-foto-1.jpg
 *
 * Kdyby se do dat ukládala celá, narostl by soubor, který si stahuje
 * ÚVODNÍ STRÁNKA, o 3 161 × 130 B, tedy o 410 kB. Z té adresy je přitom
 * odvoditelné všechno kromě názvu souboru: předpona je stejná pro
 * všechny a obě části cesty se počítají z čísla inzerátu
 * (1076264 → „1076k/1076264/"). V datech proto stojí jen název souboru
 * (pole `f`, kolem 30 znaků) a adresu skládá tenhle modul.
 *
 * PROČ ZVLÁŠTNÍ MODUL A NE DVA ŘÁDKY NA DVOU MÍSTECH. Skládat tu adresu
 * potřebuje web (karta ve výpisu, stránka nabídky) i sestavení
 * (generátory stránek) a rozkládat ji potřebuje robot. To jsou tři
 * místa — a pravidlo opsané na třech místech se rozejde tiše
 * (§436-třída): stačilo by, aby zdroj změnil předponu, a polovina webu
 * by ukazovala fotky a druhá prázdná místa.
 *
 * ADRESY SE NESTAHUJÍ, JEN SE PŘEDAJÍ PROHLÍŽEČI. Hostitel
 * api.bezrealitky.cz má v robots.txt „Disallow: /" a robot tam nesmí
 * (a nechodí — hlídá scripts/test-bezrealitky.mjs). robots.txt ale
 * mluví o ROBOTECH; návštěvník, kterému prohlížeč vykreslí obrázek,
 * robot není. Proto se fotka nikam nekopíruje: v HTML je odkaz na
 * originál a vedle něj odkaz na inzerát, odkud je.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PK_FOTKA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Předpona a tvar cesty — naměřeno 8. 11. 2026 na třech inzerátech
     z sitemapy (1076264, 992722, 610702): u všech tří vyšla složka jako
     Math.floor(id / 1000) + 'k' a pod ní složka s celým číslem. */
  var PREDPONA = 'https://api.bezrealitky.cz/media/cache/record_main/data/images/advert/';
  var HOSTITEL = 'api.bezrealitky.cz';

  /* DRUHÝ ZDROJ FOTEK: OK DRAŽBY (18. 12. 2026)
     -------------------------------------------------------------------
     Majitel: „u některých inzerátů chybí fotky, i když inzeráty, ze
     kterých je bereme, je mají." Změřeno: fotku nemělo ANI JEDNO z 239
     nabídek mimo Bezrealitky — z toho 63 dražeb OK dražby.

     Proč to nebylo vidět dřív: `imageSnippets` z API dražby nese jen
     `id` a `created`, žádnou adresu, takže to vypadalo na slepou cestu.
     Adresa se našla ve ZDROJI stránky dražby (18. 12., sonda
     ohledani-zdroje nad okdrazby.cz/drazba/31571) — stránka je Next.js
     a tyhle řádky visí uvnitř `<script>`:

       "mainImageUrl":"…/api/v1/portal/auctions/31571/images/main"
       "src":"…/auctions/31571/images/180241?created=2026-12-08T13:10:08"
       "thumbnail":"…/auctions/31571/images/180241/preview?created=…"
       "cdnUrl":"https://d1ws838f4e5d65.cloudfront.net/api/v1/portal"

     `?created=` je jen proti mezipaměti: adresa bez něj odpoví 200 a
     `image/jpeg` o 94 485 B (změřeno toutéž sondou). Do dat se proto
     ukládá JEN ČÍSLO SNÍMKU — číslo dražby je už v `url` nabídky.

     ROBOTS.TXT: cestu neřeší, tedy nezakazuje (změřeno 18. 12.). Fotka
     se stejně jako u Bezrealitek nikam nekopíruje, jen se prohlížeči
     předá odkaz na originál a vedle něj odkaz na dražbu. */
  var OKD_PREDPONA = 'https://d1ws838f4e5d65.cloudfront.net/api/v1/portal/auctions/';
  var OKD_HOSTITEL = 'd1ws838f4e5d65.cloudfront.net';

  /* TŘETÍ ZDROJ: FARMY.CZ. Detail nabídky nese hlavní fotku jako
     podklad (`background:url("/pictures/catalog/nabidka_original_184_01.jpg?s=110984")`)
     a pod ním náhledy `nabidka_nahled_184_01.jpg` … `_06.jpg`.
     Vyčteno 19. 12. 2026 sondou, ne dohadem; adresa BEZ `?s=` odpoví
     200 a `image/jpeg` o 76 154 B (změřeno toutéž sondou).
     Z adresy je odvoditelné všechno kromě POŘADÍ, protože číslo
     nabídky už v `url` je — do dat jde tedy jen dvojčíslí „01".
     robots.txt tuhle cestu neřeší, tedy nezakazuje. */
  var FARMY_PREDPONA = 'https://www.farmy.cz/pictures/catalog/nabidka_original_';
  var FARMY_HOSTITEL = 'www.farmy.cz';

  /* ČTVRTÝ ZDROJ: VEŘEJNÉ DRAŽBY. Výpis aukcí nese u každé položky
     náhled `/media/cache/vypis_aukci/A8151/f_6af0d1215b09d4.76067406.jpg`
     — v cestě je evidenční číslo aukce, takže se fotka páruje
     JISTOTOU, ne pořadím na stránce. Čte se z výpisu, který čtečka
     stahuje tak jako tak; detail aukce se kvůli fotce neotvírá.
     Je to jeden náhled na aukci, ne galerie. */
  var VD_PREDPONA = 'https://www.verejnedrazby.cz/media/cache/vypis_aukci/A';
  var VD_HOSTITEL = 'www.verejnedrazby.cz';

  /* PÁTÝ ZDROJ: EXDRAŽBY. Stránka dražby je aplikace, ale hlavní
     fotku hlásí sama v hlavičce:
       <meta property="og:image"
             content="https://exdrazby.cz/api/file/6b1278dc39e02?view=true&size=auction.crop">
     Ten dotaz v adrese NENÍ zbytečný, a to je rozdíl proti OK dražbám:
     bez něj týž odkaz vrátí 200 a `application/json` o 327 B, tedy
     popis souboru. S ním 200 a `image/png` o 438 940 B. Obojí změřeno
     sondou 19. 12. 2026. Do dat jde jen klíč souboru; zbytek je pevný.
     Je to jedna fotka na dražbu, ne galerie: `og:image` hlásí hlavní
     obrázek stránky a dál se nehádá. */
  var EX_PREDPONA = 'https://exdrazby.cz/api/file/';
  var EX_PRIPONA = '?view=true&size=auction.crop';
  var EX_HOSTITEL = 'exdrazby.cz';

  /** Klíč souboru z adresy obrázku na Exdražbách, nebo null. */
  function klicSouboru(url) {
    var m = /exdrazby\.cz\/api\/file\/([0-9a-f]{6,32})\b/i.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  /** Je to klíč souboru, jaký Exdražby používají? */
  function jeKlicSouboru(c) {
    return /^[0-9a-f]{6,32}$/i.test(String(c == null ? '' : c));
  }

  /** Číslo nabídky z její adresy na Farmy.cz, nebo null. */
  function cisloFarmy(url) {
    var m = /farmy\.cz\/nabidka_detail\?nab=(\d+)/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  /** Evidenční číslo aukce z adresy na Veřejných dražbách, nebo null. */
  function cisloAukce(url) {
    var m = /verejnedrazby\.cz\/(?:aukce\/[^?#]*?-)?A?(\d+)\/?(?:[?#]|$)/
      .exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  /** Pořadí fotky u Farmy.cz („01"), jak stojí v názvu souboru. */
  function poradiFotky(c) {
    return /^\d{2,3}$/.test(String(c == null ? '' : c));
  }

  /** Číslo dražby z její adresy na OK dražbách, nebo null. */
  function cisloDrazby(url) {
    var m = /okdrazby\.cz\/drazba\/(\d+)/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  /** Číslo inzerátu z jeho adresy na Bezrealitkách, nebo null. */
  function cisloInzeratu(url) {
    var m = /\/(\d{3,})-nabidka-/.exec(String(url == null ? '' : url));
    return m ? m[1] : null;
  }

  /**
   * Název souboru z plné adresy fotky — to, co se ukládá do dat.
   * Vrací null, když adresa nemá očekávaný tvar: vymyslet si zkratku
   * by znamenalo uložit odkaz, který nikam nevede.
   */
  function zkratka(url, id) {
    var u = String(url == null ? '' : url);
    if (!u || u.indexOf(PREDPONA) !== 0) return null;
    var cislo = String(id == null ? '' : id);
    if (!/^\d{3,}$/.test(cislo)) return null;
    var cesta = Math.floor(Number(cislo) / 1000) + 'k/' + cislo + '/';
    var zbytek = u.slice(PREDPONA.length);
    if (zbytek.indexOf(cesta) !== 0) return null;
    var jmeno = zbytek.slice(cesta.length);
    /* Jen název souboru, žádná další složka a žádný dotaz — kdyby se
       tvar adresy změnil, je lepší fotku neukázat než složit nesmysl. */
    return jmenoSedi(jmeno) ? jmeno : null;
  }

  /* JEDINÁ BRANKA NA JMÉNO SOUBORU. Jméno jde rovnou do `src`, takže
     tudy nesmí projít lomítko, dotazník ani `javascript:`. Platí stejně
     pro hlavní fotku (`f`) i pro ty ostatní (`fs`) — proto je to jedna
     funkce a ne dvě opsané podmínky (§436-třída). */
  function jmenoSedi(jmeno) {
    return /^[A-Za-z0-9._-]+\.(jpe?g|png|webp|avif)$/i.test(String(jmeno == null ? '' : jmeno));
  }

  /* TÁŽ BRANKA PRO DRUHÝ ZDROJ. U OK dražeb není v datech název
     souboru, ale číslo snímku, takže kontrola na příponu by tu
     zahodila všechno. Zůstává ale kontrola jedna a na jednom místě:
     `platneJmeno` se ptá podle zdroje a volá se ze všech míst, kde se
     adresa skládá (§436-třída). */
  function cisloFotky(c) {
    return /^\d{1,12}$/.test(String(c == null ? '' : c));
  }

  function platneJmeno(zdroj, jmeno) {
    if (zdroj === 'okd') return cisloFotky(jmeno);
    if (zdroj === 'fa') return poradiFotky(jmeno);
    if (zdroj === 'ex') return jeKlicSouboru(jmeno);
    return jmenoSedi(jmeno);
  }

  /**
   * Plná adresa fotky nabídky, nebo null.
   *   d.f   — název souboru z dat
   *   d.url — adresa inzerátu (je v ní číslo)
   * Nabídka od majitele má vlastní `photos` a tahle funkce se jí netýká.
   */
  function url(d) {
    if (!d || !d.f) return null;
    /* ZDROJ FOTEK ŘÍKÁ POLE `fz`. Chybí = Bezrealitky (3 143 nabídek
       z 3 383, tedy výchozí stav), 'okd' = OK dražby. Nehádá se to
       z adresy nabídky: kdyby zdroj přibyl třetí, hádání by se tiše
       rozešlo s daty. */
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
      /* Tady se nic nedopočítává z adresy nabídky: klíč souboru s ní
         nijak nesouvisí, stojí v datech celý. */
      if (!jeKlicSouboru(d.f)) return null;
      return EX_PREDPONA + d.f + EX_PRIPONA;
    }
    if (d.fz === 'vd') {
      var aukce = (d.fi != null && /^\d{1,9}$/.test(String(d.fi)))
        ? String(d.fi) : cisloAukce(d.url);
      if (!aukce || !jmenoSedi(d.f)) return null;
      return VD_PREDPONA + aukce + '/' + d.f;
    }
    /* ČÍSLO BERE NEJDŘÍV Z `fi`, PAK Z ADRESY (18. 12.).
       Úvodní stránka stahuje řez bez `url` (data/mapa.json), takže
       `cisloInzeratu(d.url)` tam vrátí null a fotka se nevykreslila
       ani jednou — na všech kartách byl letecký výřez. Řez proto nese
       u nabídek s fotkou `fi` se samotným číslem; stránky, které mají
       celou adresu (okresní řezy, stránka pozemku), fungují dál beze
       změny. */
    var cislo = (d.fi != null && /^\d{3,}$/.test(String(d.fi)))
      ? String(d.fi) : cisloInzeratu(d.url);
    if (!cislo) return null;
    return PREDPONA + Math.floor(Number(cislo) / 1000) + 'k/' + cislo + '/' + d.f;
  }

  /**
   * VŠECHNY fotky nabídky, v pořadí od hlavní. Pole adres, klidně prázdné.
   *   d.f  — hlavní fotka (název souboru)
   *   d.fs — ostatní fotky téhož inzerátu (názvy souborů)
   * Přidáno 18. 12. 2026: majitel chtěl „co nejvíc fotek, aby to člověk
   * mohl i projíždět". Karta i stránka nabídky umějí galerii už dávno
   * (počítadlo `.opp-count`), jen jí nikdy nikdo nedal víc než jeden
   * snímek. Všechny leží ve stejné složce jako hlavní, takže se skládají
   * ze stejného čísla — žádná druhá předpona a žádná adresa v datech.
   */
  function urls(d) {
    var hlavni = url(d);
    if (!hlavni) return [];
    var ven = [hlavni];
    var dalsi = (d && d.fs) || [];
    if (!(dalsi instanceof Array)) return ven;
    /* KAŽDÁ ADRESA SE SKLÁDÁ ZNOVU, NEOŘEZÁVÁ SE TA HLAVNÍ.
       Dřív se z hlavní adresy uťalo tolik znaků, kolik má `d.f`,
       a na konec se přilepil další název. To platilo, dokud byl
       název souboru koncem adresy — u Farmy.cz ale za pořadím stojí
       ještě „.jpg", takže by se ořezem rozbila. Skládat každou adresu
       touž funkcí je o jedno volání dráž a nemá co se rozejít. */
    for (var i = 0; i < dalsi.length; i++) {
      if (!platneJmeno(d.fz, dalsi[i])) continue;   // cizí tvar se nezobrazí
      var a = url({ fz: d.fz, fi: d.fi, url: d.url, f: dalsi[i] });
      if (a && ven.indexOf(a) < 0) ven.push(a);     // dvakrát táž fotka ne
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
