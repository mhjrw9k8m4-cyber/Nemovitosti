/* Uložené pozemky vedle sebe.
 *
 * PROČ. Uložit pozemek šlo odjakživa (záložka na kartě) a filtr „Uložené"
 * je uměl ukázat jako seznam. Jenže ve chvíli, kdy si člověk vybere tři
 * nebo čtyři a rozhoduje se mezi nimi, potřebuje je vidět VEDLE SEBE:
 * kde je levnější metr, kde je větší výměra, co je dřív v dražbě. Seznam
 * karet pod sebou to neřekne, protože čísla nejsou v jednom sloupci.
 *
 * Nic se neodesílá. Uložené pozemky leží v localStorage tohohle
 * prohlížeče a tahle stránka je jen přečte a spáruje s daty.
 *
 * NEJLEPŠÍ SE VYZNAČÍ, ALE JEN TAM, KDE TO DÁVÁ SMYSL. Nejnižší cena za
 * metr a největší výměra jsou objektivní; „nejlepší pozemek" neexistuje
 * a web ho tvrdit nebude. Značka je proto u hodnoty, ne u řádku.
 */
(function () {
  'use strict';
  /* STÍN „POKRAČUJE VPRAVO" STOJÍ NAD STRÁŽCEM — a je to schválně.
     Týž soubor se načítá i na data.html, kde #porovnani není, takže se
     celý modul hned ukončil. Jenže tam je .dt-tab-obal, který na
     telefonu přetéká 460/348 a o tom, že pokračuje, nedával znát nic.
     Třetí kopie těch deseti řádků kvůli tomu vznikat nemusí: stačí je
     spustit dřív, než se modul ukončí. (Druhá kopie je rsStin
     v js/main.js a důvod, proč se opakuje, je popsaný níž.)

     A PROTO JE TENHLE SOUBOR PRÁVĚ NA DVOU STRÁNKÁCH, ne na třech.
     Brala si ho i moje-data.html, kde není ani #porovnani, ani
     .dt-tab-obal — tedy ani jeden ze tří prvků, na které tenhle modul
     sahá. Naměřeno 3 % vykonaných bajtů z 8,1 kB a vykreslení s ním
     i bez něj dalo týž text a týž počet prvků; na porovnani.html se
     rozdíl ukázal okamžitě (154 prvků proti 101 a stránka zůstala
     stát na „Načítám uložené pozemky…"). Je proto odtamtud zahozen
     a 3,2 kB po gzipu s ním.
     Že se to nevrátí, hlídá scripts/test-vaha-stranky.mjs. */
  function stinPosuvu(el) {
    if (!el) return;
    var prepni = function () {
      el.classList.toggle('je-dal', el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    };
    prepni();
    el.addEventListener('scroll', prepni, { passive: true });
    if (window.ResizeObserver) { try { new ResizeObserver(prepni).observe(el); } catch (e) {} }
  }
  /* Obaly, které na stránce stojí napevno (tabulka porovnání se teprve
     vykresluje, tu řeší stinyTabulek níž). */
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
  /* PRÁZDNÝ STAV MLUVÍ TÝMŽ JAZYKEM JAKO ZBYTEK WEBU (26. 12.).
     Recept je `.pz-empty` ze stránky pozemku a `.pf-empty` z účtu:
     deska, ikona v zaobleném poli, nadpis, věta na čtecí míru,
     tlačítko. Tady do 26. 12. stál holý nadpis s odstavcem nalevo
     a napravo od nich 800 px nicoty — jediná část stránky bez tvaru,
     hned vedle tabulky, která šířku bere celou.
     Ikona je mapa: dostat se k uloženým pozemkům znamená začít
     v mapě. Jiná by tu nebyla po ruce — sadu ikon skládá generátor
     z toho, co stojí ve značkách stránky, a porovnani.html má mapu,
     cenu, plus, zavřít, menu, šipku vlevo, nahoru, seznam, zvonek,
     obálku a uživatele. */
  function prazdno(zprava) {
    host.innerHTML = '<div class="por-prazdno">'
      + '<div class="por-prazdno-ico" aria-hidden="true">'
      + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-mapa"/></svg></div>'
      + '<h2>' + esc(zprava) + '</h2>'
      + '<p>Pozemek si uložíte záložkou na jeho kartě v mapě nebo ve výpisu. '
      + 'Uložené pak uvidíte tady vedle sebe.</p>'
      + '<p><a class="btn-primary" href="index.html#mapa">Otevřít mapu</a></p></div>';
  }

  var TYPY = { sale: 'Na prodej', drazba: 'Dražba', exekuce: 'Exekuce', obec: 'Obecní záměr', majitel: 'Od majitele' };
  /* Termín dražby je v `extra` jako datum — na porovnání je to zrovna ta
     věc, která rozhoduje („tahle je za tři týdny, tahle za půl roku"). */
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
    /* CENA ZA METR SE POČÍTÁ Z VÝMĚRY, KTERÁ KUPUJÍCÍMU PŘIPADNE.
       Dělit cenou lomeno celou výměrou je u spoluvlastnického podílu
       nesmysl: cena je za zlomek pozemku. (Jen u ČÁSTI podílů je výměra
       v inzerátu celá parcela; u zbytku je už ta podílová a dělit by se
       nesmělo — rozhoduje příznak `vymera_podilu`, viz vymeraVCene.)
       A tahle tabulka navíc nejnižší cenu za metr ZELENĚ DOPORUČUJE —
       takže by jako nejvýhodnější označila podíl, který je ve skutečnosti
       nejdražší z vybraných (týž omyl, jaký kdysi dělala mapa: podíl 1/13
       lesa v Praze vyšel 75 Kč/m² místo 969). Počítá to js/ceny.js,
       stejně jako mapa i stránka pozemku; u podílu s neznámým zlomkem
       nevrací nic a do srovnání se takový pozemek nedostane. */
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

    /* Poznámky se čtou JEDNOU na celou tabulku, ne u každého řádku:
       schránka je synchronní a deset čtení za vykreslení je zbytečných. */
    var POZN = (window.PKPoznamky && window.PKPoznamky.vsechny) ? window.PKPoznamky.vsechny() : {};
    function poznamka(d) {
      var k = window.PKKlic.klicVe(POZN, d);
      var z = k ? POZN[k] : null;
      return (z && z.text) ? z.text : '';
    }
    var radky = nalezene.map(function (d, i) {
      var m2 = zaM2[i];
      var dni = dniDo(d);
      /* Výměra i cena jako rozlišovač — bez nich otevře dvojice
         pozemků se shodným klíčem tu první (viz js/main.js). */
      var odkaz = 'pozemek.html?p=' + encodeURIComponent(window.PKKlic.pkey(d))
        + (typeof d.lat === 'number' ? '&ll=' + d.lat + ',' + d.lng : '')
        + (isFinite(d.area) ? '&v=' + Math.round(d.area) : '')
        + (isFinite(d.price) ? '&c=' + Math.round(d.price) : '');
      return '<tr>'
        /* POZNÁMKA PATŘÍ SEM. Na detailu si ji člověk napsal, ale
           rozhoduje se tady — v tabulce, kde vedle sebe vidí všechny
           uložené pozemky. Bez ní je to tabulka čísel a čísla neřeknou,
           u kterého z nich byl rozbitý plot. */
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
        /* ÚŘEDNÍ CENA SE MUSÍ POZNAT I TADY. U prodeje státní půdy podle
           § 12 stanoví cenu úřad, ne trh — a web to označuje všude:
           odznakem na kartě, blokem i rádcem na stránce pozemku
           a tučným odznakem v krajských výpisech. Tahle tabulka byla
           jediné místo, kde taková nabídka vyšla jako obyčejné
           „Na prodej".
           Změřeno na ostrých datech: ze 282 skupin okres|druh jich 42
           míchá úřední cenu s trhem a v 51 by zelenou značku „nejnižší
           cena za m²" dostala právě cena od úřadu. Nejhorší je Česká
           Lípa / orná půda, kde je 24 z 26 nabídek od SPÚ.
           ZELENÁ ZŮSTÁVÁ, a je to rozhodnutí, ne opomenutí: ta cena
           za metr opravdu nejnižší JE a značka o sobě tvrdí přesně
           tohle („Zeleně je nejnižší cena za m²", ne „nejvýhodnější").
           Co chybělo, nebylo číslo, ale ČÍ ta cena je — a to se teď
           píše do sloupce vedle. */
        + '<td data-s="Kategorie">' + esc(TYPY[d.type] || d.type || '—')
          + ((window.PK_CENY && window.PK_CENY.spravniCena && window.PK_CENY.spravniCena(d))
            ? ' <b class="por-urad" title="Cenu stanovil úřad podle § 12 zákona o Státním pozemkovém úřadu, ne trh — za tuhle cenu prodává SPÚ oprávněné osobě. S cenami na trhu se neporovnává.">úřední cena (§ 12)</b>'
            : '') + '</td>'
        + '<td data-s="Termín"' + (dni == null ? ' class="por-prazdne"' : '') + '>' + (dni == null ? '—' : (dni < 0 ? 'proběhlo' : (dni === 0 ? 'dnes' : dni === 1 ? 'zítra' : 'za ' + dni + (dni >= 2 && dni <= 4 ? ' dny' : ' dní')))) + '</td>'
        + '</tr>';
    }).join('');

    return '<div class="por-tab-obal"><table class="por-tab"><thead>' + hlavicka + '</thead>'
      + '<tbody>' + radky + '</tbody></table></div>';
  }

  /* STÍN ZA PRAVOU HRANOU — „TABULKA POKRAČUJE".
     Naměřeno na 390 px: tabulka je 745 px široká, do okna se jí vejde
     348, takže 397 px (53 %) leží mimo. Vlevo to prozradí přilepený
     první sloupec a stín pod ním (.por-tab tbody th::after ve
     stylopisu), vpravo neříkalo nic: hlavička „CENA ZA M²" se uřízla
     uprostřed slova a vypadalo to jako chyba vykreslení, ne jako
     pozvání švihnout prstem.

     Je to TÁŽ MASKA, jakou má pruh naposledy prohlédnutých a řada
     nástrojů nad výpisem (.je-dal ve stylopisu). Funkce rsStin, která
     ji tam zapíná, bydlí v js/main.js — a ten se na téhle stránce
     nenačítá (viz značky <script> v porovnani.html). Těch deset řádků
     se proto opakuje; vlastní soubor kvůli nim by byl požadavek navíc
     na každé stránce, která je nepotřebuje.

     Třída se PŘEPÍNÁ, nestaví se napevno: po dojetí na konec už není
     co slibovat a stín by lhal. */
  function stinyTabulek() {
    var obaly = host.querySelectorAll('.por-tab-obal');
    for (var i = 0; i < obaly.length; i++) stinPosuvu(obaly[i]);
  }

  function vykresli(nalezene, chybejicich) {
    host.innerHTML =
      tabulka(nalezene)
      + '<p class="por-pozn">Zeleně je <b>nejnižší cena za m²</b> a <b>největší výměra</b> z vašich uložených. '
      + 'Který pozemek je nejlepší, z tabulky nevyplývá — přístup, sítě a územní plán čísla neukážou.</p>'
      + (chybejicich
        ? '<p class="por-pozn">' + chybejicich + ' uložených pozemků už v nabídce není — zdroj je stáhl.</p>'
        : '');
    stinyTabulek();
  }

  /* UKÁZKA, DOKUD NENÍ CO POROVNÁVAT.
   *
   * Stránka dřív novému návštěvníkovi neukázala vůbec nic — jen větu
   * „zatím nemáte uložený žádný pozemek" a tlačítko na mapu. Kdo sem
   * přišel z nabídky, odešel, aniž by zjistil, co tahle stránka umí,
   * a neměl se proč vracet. Živá ukázka to řekne za jednu obrazovku.
   *
   * Vybírá se tak, aby ukázka vůbec dávala smysl: tři nabídky z JEDNOHO
   * okresu a JEDNOHO druhu — jinak by tabulka srovnávala pole se
   * stavební parcelou a zelená značka „nejnižší cena za m²" by
   * neříkala nic. Z nich nejlevnější, prostřední a nejdražší metr, ať
   * je mezi čím vybírat. Nic náhodného: stejná data, stejná trojice.
   */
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
    /* Stavební pozemek má přednost — kvůli němu sem lidé chodí.
       Klíče se procházejí seřazené, ať je výběr pokaždé stejný. */
    var nej = null, nejStav = null;
    Object.keys(skupiny).sort().forEach(function (k) {
      var s = skupiny[k];
      if (s.length < 3) return;
      if (!nej || s.length > nej.length) nej = s;
      if (/stavebn/i.test(k) && (!nejStav || s.length > nejStav.length)) nejStav = s;
    });
    /* A CENY SE MUSÍ LIŠIT, JINAK UKÁZKA NEUKAZUJE NIC. Nejsilnější
       skupina může být celá za tutéž cenu za metr — 22. 12. vyšla
       cena ve všech třech řádcích ukázky na 2 300 Kč/m² a zelená značka
       „nejlepší cena za metr" pak stála u čísla, které mají i ostatní
       (našel scripts/test-porovnani.mjs). Projdou se proto skupiny
       v pořadí podle přednosti a vezme se PRVNÍ, ve které se ty tři
       vybrané ceny opravdu liší. Když žádná taková není, vezme se
       nejsilnější jako dosud — ukázka bez rozdílu cen je pořád lepší
       než žádná. */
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
    /* Ne nejlevnější a nejdražší, ale 25., 50. a 75. percentil — totéž
       rozpětí, které stránka „Ceny pozemků" označuje za typické. Krajní
       hodnoty bývají podíl nebo špatně zařazená nabídka a ukázka by pak
       vypadala jako chyba v datech (v jednom okrese vycházelo 699 proti
       21 886 Kč/m² u téhož druhu). */
    var kde = function (q) { return Math.min(vyber.length - 1, Math.floor(q * (vyber.length - 1))); };
    var idx = [kde(0.25), kde(0.5), kde(0.75)];
    /* U malé skupiny by percentily spadly na tutéž nabídku; pak ať je
       ukázka radši kratší než s jedním pozemkem třikrát. */
    idx = idx.filter(function (x, i) { return idx.indexOf(x) === i; });
    return idx.map(function (i) { return vyber[i].d; });
  }

  /* KDYŽ Z ŘEZU UKÁZKA NEVYJDE, DOJDI SI PRO CELEK — JEDEN POKUS.
     ====================================================================
     Řez, ze kterého se ukázka staví, vybírá sestavení (nápověda
     `ukazka` v data/klice-okresu.json) podle nejsilnější skupiny
     jednoho druhu v okrese. Do 11. 11. ta nápověda nepočítala s tím,
     že ukázka srovnává CENOU ZA METR a `zaMetr()` je úmyslně jen
     pozemková: jak do dat přibyly byty, ukázala na Sokolov — šest
     bytů v jedné skupině, pozemkové skupiny po dvou. Stránka tedy
     dostala plný řez, ukazka() z něj nevybrala nic a ukázka beze
     slova zmizela; padli na tom tři hlídači v prohlížeči.

     Nápověda je opravená u zdroje (scripts/generate-data-rezy.mjs
     počítá jen nabídky, u nichž `zaMetr()` dá číslo), ale záloha patří
     i sem — stránka se nemá rozbít proto, že nápověda zestárla s daty.

     ZÁLOHA JE AŽ TADY, NE V data(). Napsal jsem ji nejdřív do
     načítání, jako `D.length && ukazka(D).length ? D : celek()`.
     Zkouška test-porovnani ji při čtyřech zkouškách naráz shodila:
     ověřuje totiž, že se bez uložených pozemků NESTAHUJE celek
     (1,7 MB), a tenhle tvar si o něj při nepřízni času řekl. Tady se
     zaplatí jen tehdy, když ukázka opravdu není z čeho složit, a jen
     jednou — opakovaný prázdný výběr už mlčí, ať se stránka nedostane
     do kruhu. */
  var celekZkusen = false;
  function sUkazkou(D) {
    var tri = ukazka(D);
    if (!tri.length) {
      if (celekZkusen) return;    // bez vhodné trojice zůstane jen vysvětlení
      celekZkusen = true;
      return celek().then(sUkazkou).catch(function () {});
    }
    host.insertAdjacentHTML('beforeend',
      '<div class="por-ukazka"><h3>Takhle to vypadá</h3>'
      + '<p class="por-pozn">Tohle <b>nejsou</b> vaše uložené pozemky — jsou to tři '
      + 'skutečné nabídky ' + (tri[0].druh ? 'druhu ' + esc(tri[0].druh) + ' ' : '')
      + 'z okresu ' + esc(tri[0].okres || '') + ', aby bylo vidět, co tabulka ukazuje.</p>'
      + tabulka(tri)
      + '<p class="por-pozn">Zeleně je <b>nejnižší cena za m²</b> a <b>největší výměra</b> '
      + 'z porovnávaných. Svoje pozemky sem dostanete záložkou na jejich kartě.</p></div>');
    stinyTabulek();
  }

  var klice = ulozene();
  /* Vysvětlení se vypíše hned, ne až po datech: kdo nic uloženého nemá,
     nemá na co čekat a při výpadku dat by jinak místo něj dostal hlášku
     o nenačtených datech. Ukázka se k němu přisype, až data dojdou. */
  if (!klice.length) prazdno('Zatím nemáte uložený žádný pozemek');

  /* ---------- ODKUD SE BEROU DATA ----------
     NAMĚŘENO 10. 11. Tahle stránka si stahovala CELÁ data při každém
     otevření a ještě s `cache: no-store` — 1,37 MB při 3 499 nabídkách
     — aby v nich našla tu hrstku pozemků, které si člověk uložil.
     Uložený záznam totiž nese jen klíč, ne okres, takže nebylo kam jít
     jinam. Po opravě stropu geokodéru u Bezrealitek by to bylo
     ~3,26 MB na jedno otevření jedné stránky.
     Od teď se vezme rejstřík data/klice-okresu.json (137 kB, 32 kB přes
     drát) a z něj jen ty dva tři okresní řezy (průměr 17 kB), ve
     kterých uložené pozemky opravdu leží. Řezy nesou všechna pole,
     která tabulka vypisuje.
     CELEK ZŮSTÁVÁ JAKO ZÁLOHA: kdyby rejstřík na serveru nebyl nebo
     v něm klíč chyběl, stránka sáhne po celých datech a chová se jako
     dřív. Radši o 1,37 MB víc než „uložené pozemky už v nabídce
     nejsou" u pozemku, který v ní je. */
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
      /* Bez uložených pozemků se vypisuje jen ukázka — na tu stačí
         jeden řez, který při sestavení vyšel jako nejbohatší. */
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
      /* Klíč, který rejstřík nezná, může být pozemek, co z nabídky
         odešel — ale taky pozemek uložený pod starším tvarem klíče.
         Rozhodnout se to tady nedá, a mýlit se směrem „už tam není" by
         člověku ubralo jeho práci. Celek je proti 17 kB drahý, ale je
         to jediná odpověď, která nelže. */
      if (!seznam.length || !vsechnyZnamy) return celek();
      return zRezu(seznam).then(function (D) { return D.length ? D : celek(); });
    });
  }

  data(klice)
    .then(function (D) {
      if (!klice.length) { sUkazkou(D); return; }
      /* INDEX POD OBA TVARY KLÍČE. Uložené pozemky se od teď zapisují
         jako pkey + výměra (PKKlic.klicPozemku), ale co si člověk uložil
         dřív, nese hrubý pkey. Kdyby se indexovalo jen jedním tvarem,
         polovina uložených by se tu „už nenašla v nabídce".
         Nový tvar se zapisuje POZDĚJI, takže v případě shody vyhraje —
         a to je správně: je přesnější. */
      var podleKlice = {};
      D.forEach(function (d) { podleKlice[window.PKKlic.pkey(d)] = d; });
      D.forEach(function (d) { podleKlice[window.PKKlic.klicPozemku(d)] = d; });
      var nalezene = [];
      klice.forEach(function (k) { if (podleKlice[k]) nalezene.push(podleKlice[k]); });
      if (!nalezene.length) { prazdno('Uložené pozemky už v nabídce nejsou'); sUkazkou(D); return; }
      vykresli(nalezene, klice.length - nalezene.length);
    })
    .catch(function () {
      // Vysvětlení pro prázdný seznam už na stránce je — hláška by ho přebila.
      if (!klice.length) return;
      host.innerHTML = '<p class="por-prazdno">Data se teď nepodařilo načíst. Zkuste to prosím znovu.</p>';
    });
})();
