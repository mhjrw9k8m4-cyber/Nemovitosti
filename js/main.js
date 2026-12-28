// Parcelka — interaktivita webu
(function () {
  'use strict';

  /* =====================================================================
     SKRIPT AŽ PŘI PRVNÍM POUŽITÍ
     =====================================================================
     Změřeno na úvodní stránce (telefon 390 px i monitor 1280 px, žádný
     dotek): tři moduly se za celé načtení ANI JEDNOU nepřečtou —
     PKRychly a PK_VRSTVY. Měřilo se přes Object.defineProperty
     na window, takže to není odhad z četby kódu: getter se nezavolal.
     Pro srovnání ostatní, které se při startu číst MUSÍ: PKAuth
     v 167 ms, PKHledani 250 ms, PKUlozeneUcet 308 ms, PKPoznamky
     377 ms.

     U DVOU Z NICH ALE ROZHODUJE STAV, NE ZNAČKA. Poznámky kreslí na
     kartě odznak a slučují s účtem, uložené přenášejí na účet —
     a prvnímu návštěvníkovi bez účtu neudělají ani jedno, protože
     v prohlížeči nemá ani poznámku, ani uložený pozemek. Dotahují se
     proto podle úložiště a přihlášení (stahniPoznamky, stahniUlozene)
     a při prvním uložení. Zůstávají jen PKAuth (podoba hlavičky, jinak
     by to bliklo) a PKHledani (bere se do proměnné rovnou v bootu).

     Dohromady 13,0 kB po zabalení gzipem u prvních tří a dalších
     2,5 kB u těch dvou — a to si bral každý, včetně všech, kdo na
     úvodní stránce jen projdou výpis. Adresu i s razítkem
     ?v= nese <meta name="pk-odlozeny" data-src="…"> v index.html (týž
     způsob, jakým se dotahuje mapová knihovna), takže ji
     scripts/orazitkuj-verze.mjs orazítkuje stejně jako značku <script>.

     SLIB SE DRŽÍ, I KDYŽ SE DOTAŽENÍ NEPOVEDE: při chybě se z mapy
     smaže, aby druhé klepnutí zkusilo znovu. Jinak by jediný výpadek
     sítě tlačítko umlčel do konce návštěvy. */
  var odlozeneModuly = {};
  function dotahniModul(klic, jmenoGlobalu) {
    /* UŽ JE TADY? Pak se nestahuje. Zní to zbytečně — vždyť se volá jen
       tam, kde modul chybí — jenže přednačtení pod rukou se spouští bez
       ptaní, a kdyby se značka <script> někdy vrátila, stahoval by se
       týž soubor dvakrát. Zkouška scripts/test-odlozene-skripty.mjs to
       právě takhle chytila („vyžádáno: rychly, rychly"). */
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
  /* PŘIHLÁŠENÍ SE PTÁ PKAuth, NE PKUlozeneUcet. Dřív se na to main.js
     ptal uloženého účtu — jenže ten odpověď jen přeposílá
     (js/ulozene-ucet.js: `return !!(root.PKAuth && root.PKAuth.prihlasen
     && root.PKAuth.prihlasen())`). Kvůli dvěma popiskům se tak musel
     stahovat celý modul. */
  function jePrihlasen() {
    try { return !!(window.PKAuth && window.PKAuth.prihlasen && window.PKAuth.prihlasen()); }
    catch (e) { return false; }
  }
  /* MÁ TEN PROHLÍŽEČ VŮBEC CO UKAZOVAT? Prázdný klíč, „{}" a „[]" se
     počítají jako nic — po smazání poslední poznámky tam totiž zůstane
     prázdný objekt, ne nic, a modul by se dotahoval nadarmo. */
  function mamVUlozisti(klic) {
    try {
      var s = localStorage.getItem(klic);
      return !!s && s !== '{}' && s !== '[]' && s !== 'null';
    } catch (e) { return false; }
  }

  /* PŘEDNAČTENÍ NA NAJETÍ MYŠÍ NEBO NA FOKUS. Mezi „najel jsem na
     tlačítko" a „klepl jsem" je na myši zhruba dvě desetiny vteřiny —
     dost na to, aby se pět kilobajtů stihlo dotáhnout a okno se
     otevřelo bez čekání. Na dotyku najetí není, takže tam o to
     přijdeme; proto se pod tlačítky čeká na výsledek, ne naopak. */
  function pripravModulPoRuce(prvek, klic, jmenoGlobalu) {
    if (!prvek) return;
    var zkus = function () { dotahniModul(klic, jmenoGlobalu).catch(function () {}); };
    prvek.addEventListener('pointerenter', zkus, { once: true });
    prvek.addEventListener('focus', zkus, { once: true });
  }

  // Reset stránky = začni nahoře (ne tam, kde jsem byl). Safari jinak při
  // znovunačtení/otevření panelu vrací starou pozici scrollu — to nechceme.
  // Výjimka: sdílený odkaz na konkrétní pozemek/kraj (?p=/?kraj=/?lid=) nebo
  // kotva (#…) — tam scroll řídí sama stránka.
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}

  /* =====================================================================
     ŠIPKA ZPĚT MÁ ZAVÍRAT, NE ODCHÁZET
     =====================================================================
     Na mapě se otevírá pět celoobrazovkových vrstev — výběr místa,
     rychlý výběr, stahování tabulky, „kde hledat" a zdroje dat. (Šestá,
     rozsah ceny a výměry, se 29. 10. zrušila: políčka od–do jsou rovnou
     v panelu filtrů.) Ani jedna z nich nedělala záznam v historii, takže
     systémová šipka zpět neměla co zavřít a odvedla člověka z celé
     index.html. Změřeno: otevřu vrstvu, zmáčknu zpět — a jsem na
     předchozí stránce, sám stav mapy (výřez, filtry, kresba) je pryč.

     NEJDE TO ODCHYTIT Až PŘI ZPĚT. Krok z index.html na předchozí
     dokument je přechod mezi stránkami — popstate se při něm vůbec
     nezavolá. Záznam proto musí vzniknout už při OTEVŘENÍ vrstvy.

     A při zavření vlastním křížkem se musí zase spotřebovat, jinak by
     příští šipka zpět nezavřela nic a vypadala by zaseknutě. Proto
     křížek nezavírá sám, ale couvne v historii — a zavře to až
     popstate, jedinou cestou pro obě možnosti. */
  var pkVrstvy = [];          // zásobník otevřených vrstev
  function vrstvaOtevrena(jmeno, zavri) {
    pkVrstvy.push({ jmeno: jmeno, zavri: zavri, couvlo: false });
    try { history.pushState({ pkVrstva: jmeno }, '', location.href); } catch (e) {}
  }
  /* JEDNA CESTA VEN PRO OBĚ MOŽNOSTI. Křížek vrstvu nezavírá sám, jen
     couvne v historii — a zavře ji až popstate, stejně jako když couvne
     člověk šipkou. Dvě cesty by znamenaly dva stavy, které se dokážou
     rozejít: po zavření křížkem by v historii zůstal ležet záznam
     a příští šipka zpět by nezavřela nic. */
  function vrstvaZavrena(jmeno) {
    var v = pkVrstvy[pkVrstvy.length - 1];
    if (!v || v.jmeno !== jmeno) return;      // není nahoře — nesahat na historii
    try { history.back(); } catch (e) {}
    /* POJISTKA. Kdyby couvnutí neprobleslo (záznam už v historii není,
       prohlížeč ho zahodil), zůstala by vrstva otevřená a nešla by zavřít
       — a to je horší než záznam navíc. Po třech desetinách se tedy
       zavře sama. */
    setTimeout(function () {
      if (v.couvlo) return;
      var i = pkVrstvy.indexOf(v);
      if (i >= 0) pkVrstvy.splice(i, 1);
      try { v.zavri(); } catch (e) {}
    }, 300);
  }
  /* ZAVŘENÍ VRSTVY NENÍ PŘÍCHOD Z ODKAZU.
     ==================================================================
     Vrstva si při otevření přidá do historie záznam s TEHDEJŠÍ adresou
     (`pushState(..., location.href)`). Dokud je otevřená, mapa si pod
     ní adresu přepisuje (`#m=šířka,délka,přiblížení`), takže couvnutí
     vrátí adresu o kus zpátky — a prohlížeč na to pošle `hashchange`.
     Obsluha `hashchange` níž je ale psaná pro NĚKOHO, KDO PŘIŠEL
     z odkazu: zruší všechny filtry a dosadí jen to, co v adrese stojí.
     Okolí vybraného místa v adrese není (a schválně: je to osobní
     údaj), takže se tím vypnulo.
     Naměřeno 9. 11.: vyber místo, pak změň okruh — po druhém potvrzení
     zmizel odznak s místem a do výpisu se vrátila celá republika.
     Napoprvé se to nestalo, protože adresa ještě žádný stav mapy
     nenesla a obsluha se o ni nestarala. Ohlásil to `test-pamet`
     šesti kontrolami.
     Příznak proto říká, že nejbližší `hashchange` patří zavírané
     vrstvě. Maže se časovačem na nulu, tedy až po obou událostech
     (`popstate` chodí první, hned za ním `hashchange`). */
  var vrstvaPraveCouvla = false;
  window.addEventListener('popstate', function () {
    var v = pkVrstvy.pop();
    if (!v) return;
    vrstvaPraveCouvla = true;
    setTimeout(function () { vrstvaPraveCouvla = false; }, 0);
    v.couvlo = true;
    try { v.zavri(); } catch (e) {}
  });
  /* Čte to obsluha `hashchange` (hledej vrstvaPraveCouvla níž). */
  window.PK_VRSTVA_COUVLA = function () { return vrstvaPraveCouvla; };
  /* Vrací se člověk ze stránky pozemku? Nastaví restoreMapReturn() níž,
     čte obsluha pageshow hned pod tím — viz komentář u ní. */
  var pkVraciSeZPozemku = false;
  window.addEventListener('pageshow', function (e) {
    /* NÁVRAT ZPĚT NENÍ NOVÉ OTEVŘENÍ. Tohle pravidlo skákalo nahoru
       VŽDYCKY, tedy i když se člověk vracel z pozemku — přistál
       v hlavičce, ne tam, kde odešel. Naměřeno: odchod při posunu
       1 020 px, návrat na 0 a mapa ani nebyla na obrazovce.
       Dva případy, kdy se nahoru skákat nesmí:
       · stránka se vrátila ze zpětné paměti prohlížeče (persisted) —
         tam ji prohlížeč ukáže přesně takovou, jaká byla, i s pozicí;
       · vracíme se z pozemku (v paměti čeká pk_map_return) — pozici
         i mapu vrátí restoreMapReturn() níž, až budou karty vykreslené. */
    if (e && e.persisted) {
      /* ZPĚTNÁ PAMĚŤ PROHLÍŽEČE (bfcache). Stránka se neskládá znovu —
         boot() ani restoreMapReturn() neběží, mapa i karty jsou pořád
         takové, jaké byly. Pozici by normálně vrátil prohlížeč sám,
         jenže o pár řádků výš mu to bereme (scrollRestoration='manual'),
         takže ji musíme vrátit tady. Bez toho člověk přistál na nule —
         přesně to se při zkoušce naměřilo, i když záznam o návratu
         v paměti ležel nedotčený. */
      var zp = null;
      try { zp = JSON.parse(sessionStorage.getItem('pk_map_return') || 'null'); } catch (x1) {}
      try { sessionStorage.removeItem('pk_map_return'); } catch (x2) {}
      if (zp && typeof zp.y === 'number' && zp.y > 0 && zp.t && Date.now() - zp.t < 30 * 60 * 1000) {
        try { window.scrollTo(0, zp.y); } catch (x3) {}
        /* Ještě jednou po dokreslení: po návratu ze zpětné paměti se
           obrázky a karty někdy dorovnávají a stránka se tím posune. */
        setTimeout(function () {
          try {
            if (Math.abs((window.scrollY || 0) - zp.y) > 24) window.scrollTo(0, zp.y);
          } catch (x4) {}
        }, 160);
      }
      return;
    }
    /* Dvě cesty, jak to poznat, protože záleží na pořadí: když se data
       načtou z cache dřív než doběhne „load", stihne restoreMapReturn()
       záznam přečíst a smazat JEŠTĚ PŘED touhle obsluhou — a ta by pak
       skočila nahoru i při návratu. Naměřeno přesně tohle: záznam byl
       spotřebovaný, mapa vrácená, a stránka přesto na nule. */
    var vraciSe = pkVraciSeZPozemku;
    try { vraciSe = vraciSe || !!sessionStorage.getItem('pk_map_return'); } catch (x) {}
    if (vraciSe) return;
    /* Stav mapy v adrese NENÍ kotva: je to sdílený výřez, ne odkaz
       doprostřed textu, takže stránka má pořád začít nahoře. */
    var kotva = location.hash && !(window.PKOdkaz && PKOdkaz.jeStavMapy(location.hash));
    if (!kotva && !/[?&](p|kraj|lid)=/.test(location.search)) {
      try { window.scrollTo(0, 0); } catch (e2) {}
    }
  });

  /* ---------- Záložní data (když se nenačte data/opportunities.json) ---------- */
  var FALLBACK_DATA = [
    { place:'Kolín',             okres:'Kolín',         type:'drazba',  parcel:'412/3', druh:'stavební',  area:1240, price:640000,  extra:'dražba za 12 dní', lat:50.0281, lng:15.2003 },
    { place:'Kutná Hora',        okres:'Kutná Hora',    type:'exekuce', parcel:'88/1',  druh:'orná půda', area:890,  price:780000,  extra:'v exekuci',        lat:49.9484, lng:15.2680 },
    { place:'Nymburk',           okres:'Nymburk',       type:'sale',    parcel:'305',   druh:'stavební',  area:2100, price:1890000, extra:'na prodej',        lat:50.1850, lng:15.0410 },
    { place:'Poděbrady',         okres:'Nymburk',       type:'obec',    parcel:'27/2',  druh:'zahrada',   area:650,  price:590000,  extra:'záměr obce',       lat:50.1425, lng:15.1190 },
    { place:'Čáslav',            okres:'Kutná Hora',    type:'drazba',  parcel:'560/4', druh:'louka',     area:3400, price:1200000, extra:'dražba za 5 dní',  lat:49.9110, lng:15.3910 },
    { place:'Kladno',            okres:'Kladno',        type:'sale',    parcel:'190',   druh:'stavební',  area:780,  price:1250000, extra:'na prodej',        lat:50.1470, lng:14.1030 },
    { place:'Mělník',            okres:'Mělník',        type:'exekuce', parcel:'44/7',  druh:'orná půda', area:1500, price:1100000, extra:'v exekuci',        lat:50.3500, lng:14.4740 },
    { place:'Brandýs nad Labem', okres:'Praha-východ',  type:'obec',    parcel:'611',   druh:'louka',     area:4200, price:2900000, extra:'záměr obce',       lat:50.1860, lng:14.6610 },
    { place:'Benešov',           okres:'Benešov',       type:'sale',    parcel:'72/3',  druh:'stavební',  area:950,  price:1490000, extra:'na prodej',        lat:49.7830, lng:14.6860 },
    { place:'Příbram',           okres:'Příbram',       type:'drazba',  parcel:'238',   druh:'zahrada',   area:1120, price:720000,  extra:'dražba za 20 dní', lat:49.6890, lng:14.0100 },
    { place:'Beroun',            okres:'Beroun',        type:'sale',    parcel:'15/1',  druh:'stavební',  area:610,  price:980000,  extra:'na prodej',        lat:49.9640, lng:14.0720 },
    { place:'Rakovník',          okres:'Rakovník',      type:'exekuce', parcel:'402',   druh:'orná půda', area:2750, price:1650000, extra:'v exekuci',        lat:50.1040, lng:13.7330 },
    { place:'Mladá Boleslav',    okres:'Mladá Boleslav',type:'obec',    parcel:'318/2', druh:'stavební',  area:1800, price:2400000, extra:'záměr obce',       lat:50.4110, lng:14.9040 },
    { place:'Slaný',             okres:'Kladno',        type:'sale',    parcel:'96',    druh:'zahrada',   area:1340, price:1340000, extra:'na prodej',        lat:50.2300, lng:14.0860 }
  ];

  /* Barva kategorie má JEDEN zdroj, a tím je CSS. Čtení toho zdroje
     (tokenBarva) bydlí v js/karta-nabidky.js spolu s tabulkou druhů —
     tady stála opsaná kopie, kterou 9. 11. ohlásil
     scripts/test-kopie-funkci.mjs. Hlídá to i scripts/test-barvy.mjs. */
  /* DRUHY NABÍDEK SE ODSTĚHOVALY DO js/karta-nabidky.js. Tabulka tu
     byla jediná na webu, jenže kartu dnes kreslí i stránka Hlídání,
     kde main.js není — a druhá kopie téže tabulky by znamenala dvoje
     barvy a dvoje popisky druhu, které se jednou rozejdou. Tady zůstal
     jen odkaz na ni, takže se nic jiného v tomhle souboru měnit
     nemuselo. */
  var TYPE = (window.PKKarta && window.PKKarta.TYPY) || {};
  // 14 krajů ČR — přehled po krajích (rozdělení mapy). Okres → kraj + střed kraje.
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

  /* OSIŘELÉ KOMENTÁŘE TU UŽ NEJSOU. Stálo tady pět vysvětlení k věcem,
     které se dávno přestěhovaly do js/pozemek.js — odkaz do katastru,
     kontakt na majitele, nabídka SPÚ, štítek akčního odkazu — a jediné,
     co po nich v tomhle souboru zbylo, byla konstanta SPU_OFFERS, kterou
     nic nečetlo. V repozitáři, kde jsou komentáře dokumentací, je
     vysvětlení bez kódu horší než žádné: kdo tu hledal „Název vlastní
     stránky pozemku", našel tabulku diakritiky. */
  // Ikona záložky (uložení pozemku) — výplň řídí CSS podle stavu .on
  var BM_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zalozka"/></svg>';
  /* Fajfka u „Uloženo" na poznámce. Kreslí se tady, ne z listu ikon:
     list (#i-…) ji nemá a kvůli jedné cestě není proč do něj sahat. */
  /* Fajfka je z listu ikon (scripts/ikony.mjs, i-hotovo). Kreslila se
     tady i v tom druhém souboru, tedy dvakrát tatáž kresba — a list ji
     přitom má. Dokud ikona nemá JMÉNO, má každé místo svou vlastní:
     přesně tak kdysi vznikly čtyři různé lupy (hlídá
     scripts/test-ikony.mjs). */
  var RV_FAJFKA = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-hotovo"/></svg>';
  /* ZNAČKY OVLADAČŮ NAD VÝPISEM.
     Majitel webu: „udělej speciální ikonky u všeho" — každé políčko
     v té řadě má svou značku, aby se od sousedů poznalo dřív, než se
     přečte nápis. Kreslí se do viewBoxu 24 bez výplně; tah, velikost
     i barvu dává stylopis (.mcn-ic v css/styles.css), takže jsou
     všechny stejně tlusté a stejně velké.
     Značka NIKDY nestojí sama — nápis zůstává u každé z nich. */
  /* Odkaz na ikonu se píše CELÝ, i když by stačilo jméno. Sestavení
     skládá sadu do stránky podle toho, co v ní a v jejích skriptech
     najde jako „#i-…"; kdyby tu stálo jen 'karty', nenašlo by nic
     a tyhle tři ikony by na úvodu zmizely. (Naměřeno — stalo se.) */
  var IKONY_NASTROJU = {
    // Dvě karty za sebou: jedna nabídka přes celou obrazovku, pak další.
    rychly: '#i-karty',
    // Hodiny: dražby po termínu, tedy věc, které vypršel čas.
    prosle: '#i-hodiny',
    // Lupa s plusem: ukázat i to, co je hledanému názvu jen podobné.
    podobne: '#i-lupa-plus',
    // Oko: odkryjeme skryté nabídky.
    odkryt: '#i-oko',
    // Přeškrtnuté oko: zase je schováme.
    zakryt: '#i-oko-skrt'
  };
  /* Značka se vrací jako hotový kus značkování, ať je na všech čtyřech
     místech stejná — i ten obal s aria-hidden. */
  function ikonaNastroje(jmeno) {
    var ik = IKONY_NASTROJU[jmeno];
    if (!ik) return '';
    return '<span class="mcn-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' +
      '<use href="' + ik + '"/></svg></span>';
  }
  // Stabilní klíč pozemku — pro oblíbené i sdílení odkazu.
  //
  // Dřív to bylo jen místo|parcela|okres. Jenže parcelní číslo zná jen menšina
  // záznamů (u zbytku je „—"), takže jeden klíč sedl na víc pozemků naráz:
  // pod „Brno|—|Brno-město" jich bylo patnáct. Uložení jednoho pozemku pak
  // označilo všechny sourozence a sdílený odkaz otevřel někoho jiného.
  // Souřadnice to rozdělí: robot je pro jeden pozemek počítá deterministicky
  // (jitter z názvu a parcely), takže se mezi běhy nemění, a tři desetinná
  // místa (~100 m) snesou i drobné zpřesnění geokódování.
  /* Klíč pozemku počítá js/klic.js — jedno místo pro celý web. Byl tu
     opsaný potřetí (main.js, pozemek.js, generátor) a tři kopie téhož
     výpočtu se dřív nebo později rozejdou. Záloha pro případ, že by se
     modul nenačetl, tu schválně NENÍ: tiše jiný klíč je horší než chyba,
     protože by označil cizí pozemky jako uložené. */
  var pkey = window.PKKlic.pkey;
  var pkeyLegacy = window.PKKlic.pkeyLegacy;
  var PKKlic = window.PKKlic;

  // Bez pojistky na null tu padne celé vykreslení, kdyby do čísla přišlo
  // prázdno. Táž podoba jako v js/pozemek.js, ať se ty dvě nerozcházejí.
  function fmt(n){ return (n == null ? '' : n.toString()).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  // Počet dní do termínu dražby z reálného data v poli extra (např. „dražba 2026-09-02")
  /* Termíny dražeb bere celý web z js/terminy.js. Tyhle funkce tu byly
     doslovně zkopírované i v js/pozemek.js — a dvě kopie znamenají, že se
     dřív nebo později rozejdou a web začne o téže dražbě tvrdit dvě věci. */
  var T = window.PK_TERMINY;
  function daysUntil(extra){ return T.daysUntil(extra); }
  /** Dražba, jejíž termín už minul. */
  function jeProsle(d){ var n = daysUntil(d.extra); return n != null && n < 0; }
  function countdownText(days){ return T.countdownText(days); }
  function countdownClass(days){ return T.countdownClass(days); }
  /* NEJVÝŠ JEDNA BARVA V ŘADĚ ODZNAKŮ POD CENOU.
     ------------------------------------------------------------------
     Odznaky mají od minula jeden tvar, jedno písmo i jedno odsazení
     (naměřeno na 22 kartách úvodu: sedm druhů, všechny 13 px / 600 /
     4–8 px / 31 px vysoké). Co jednotné nebylo, je barva: na jedné
     kartě se potkala měď „Dražba za 1 měs.", zeleň „−45 % proti okolí"
     a šeď „Doporučujeme". Tři plné plošky vedle sebe jsou tři stejně
     hlasité výkřiky — a tím pádem žádný.
     Barvu si tedy nechá jediný odznak, a to podle toho, co nejvíc
     rozhoduje. Pořadí nároku je dole v NÁROK: varování o ceně
     (člověk může přijít o peníze), pak termín do týdne (propadne),
     pak výhodná cena (proč se na to vůbec dívat). Zbytek dostane
     třídu .opp-tich a tichou plochu.
     „Zvýrazněno" (.opp-feat) se neztišuje: je to placená služba, ne
     náš soud o nabídce. V dnešních datech se na kartách neobjevuje
     (změřeno: 0 z 22), takže dvě barvy v řadě jsou možnost, ne stav.
     POZOR NA POŘADÍ PUSHŮ. Odznaky se do pole přidávají v pořadí,
     v jakém vznikají (termín dřív než sleva), což není pořadí
     důležitosti — proto se nehledá „první barevný", ale nejvyšší
     nárok. Kdyby se to spletlo, ztichla by sleva kvůli dražbě
     za měsíc. */
  var NAROK = [
    [/class="[^"]*\bopp-overit\b/, 4],
    [/class="opp-cd[^"]*\burg\b/, 3],
    [/class="[^"]*\bopp-(?:deal|zlevneno)\b/, 2],
    /* Termín do měsíce má nárok nejnižší, ale MÁ ho: když na kartě
       nic hlasitějšího není, ať si měď nechá. Bez tohohle řádku
       ztichlo 5 z 22 karet úplně — jedinou jejich zprávou bylo
       „Dražba za 1 měs." a nebyl důvod ji přebarvit našedo. */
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
  // Termín dražby jako YYYYMMDD (z reálného data v extra) — pro kalendář (.ics)
  function auctionYMD(extra){ return T.auctionYMD(extra); }
  /** Zápis zdroje pro čtení — syrové „2026-10-12" patří strojům, ne lidem. */
  function zdrojText(extra){ return T.zdrojText(extra); }
  // Sestaví .ics událost (celodenní na den dražby) s připomínkou den předem
  function hasArea(d){ return typeof d.area === 'number' && d.area > 0; }
  function areaTxt(d){ return hasArea(d) ? fmt(d.area) + '\u00a0m²' : 'neuvedena'; }
  // Číslo parcely nemají všechny zdroje (typicky inzeráty) — pak ho nezobrazujeme jako „—".
  function hasParcel(d){ return d.parcel && d.parcel !== '—' && d.parcel !== ''; }
  // Sloučení mnoha variant druhu do pár skupin pro filtr
  /* Druh → skupina. Rozřazení je JEDNO a je v js/ceny.js, protože na něm
     visí cenový model; tady bývala jeho doslovná kopie (a třetí byla na
     stránce pozemku). Podle druhu se filtruje, počítá obvyklá cena
     i staví statistiky okresů — tři kopie téhož rozřazení znamenají, že
     se jednou rozejdou a web začne na dvou místech počítat jinak.
     js/radce.js to takhle má odjakživa. */
  function druhGroup(s) {
    return (window.PK_CENY && window.PK_CENY.druhGroup) ? window.PK_CENY.druhGroup(s) : 'Jiný pozemek';
  }

  /* ---- KATEGORIE NEMOVITOSTI (js/kategorie.js) --------------------
     `kat` říká, CO se prodává — pozemek, dům, byt, areál. Nabídka bez
     něj je pozemek (tak vznikla všechna data do 5. 11. 2026) a modul to
     tak sám bere, takže se o to tady nikdo nestará.

     Rozhodnutí „co napsat do nadpisu" a „co ta výměra je" padá na pěti
     místech v tomhle souboru i v generátorech stránek. Proto jsou
     v modulu, ne tady: pět opsaných podmínek je pět příležitostí, jak
     se rozejít.

     NÁHRADNÍ CHOVÁNÍ JE DOSAVADNÍ WEB, NE TICHO. Když se modul
     nenačte, vyjde nadpis z druhu a u výměry se nic netvrdí — tedy
     přesně to, co web dělal předtím. Je to proto, že tenhle soubor
     vykresluje celý výpis: chybějící modul nesmí nechat člověka
     u prázdné stránky. Že se opravdu načítá, měří hlídač v prohlížeči
     (scripts/test-uvod.mjs), ne tahle podmínka. */
  var KAT = window.PKKategorie || null;
  function katNadpis(d) { return KAT ? KAT.nadpisKategorie(d) : null; }
  function katVymera(d) { return KAT ? KAT.popisVymery(d) : ''; }

  /* Nadřazená skupina druhů. „Zemědělská půda" = orná půda + louky —
     přesně tak to sčítá stránka s cenami i slovníček. Mapa ale uměla
     filtrovat jen sedm konkrétních druhů, takže kdo do hledání napsal
     „zemědělská půda", tedy název vlastní největší kategorie webu
     (přes tisíc nabídek), dostal NULU: ta slova se spotřebovala, žádný
     druh se nenastavil a zbylé hledání podle textu nic nenašlo, protože
     v datech stojí „orná půda" nebo „trvalý travní porost".
     Web tím mluvil na dvou místech dvěma jazyky. */
  var NADRAZENE = { 'Zemědělská půda': ['Orná půda', 'Louka / travní porost'] };
  function druhSedi(druhPozemku, vybrano) {
    if (!vybrano || vybrano === 'all') return true;
    var g = druhGroup(druhPozemku);
    if (g === vybrano) return true;
    var pod = NADRAZENE[vybrano];
    return !!pod && pod.indexOf(g) >= 0;
  }

  /* Zpětná vazba i kontakt jdou napřímo na e-mail info@parcelaka.cz —
     žádný formulář ani databáze. (Nad tímhle řádkem stál komentář, který
     tvrdil opak: že se cíl odeslání nastavuje v js/config.js přes
     PK_FORM_ENDPOINT a PK_FORM_EMAIL. Okno zpětné vazby je pryč, obě
     konstanty nic nečetlo — zůstal jen slib, který si se sousedním
     řádkem odporoval.) */

  /* Mobilní menu má vlastní modul — js/menu.js. Tenhle kód tu byl
     ve své nejlepší podobě (se zavřením Escapem i klepnutím mimo), ale
     byl jen jedním ze čtrnácti výskytů v jedenácti různých podobách,
     a nejrozšířenější z nich (js/pozemek.js, 1 999 stránek) neumělo
     ani to Escape. Teď je to na jednom místě; hlídá scripts/test-menu.mjs. */

  /* ---------- Odesílání formulářů (do databáze Supabase) ----------
     Formuláře (hlídání lokality, kontakt, zpětná vazba) ukládají poptávky
     přímo do Supabase — tabulky watch_subscriptions a messages. Veřejný
     „publishable" klíč je bezpečný v prohlížeči: pravidla RLS dovolí z webu
     jen VKLÁDAT, ne číst cizí data. Nastavuje se v js/config.js. */
  var SB_URL = (typeof window !== 'undefined' && window.PK_SUPABASE_URL) || '';
  var SB_KEY = (typeof window !== 'undefined' && window.PK_SUPABASE_KEY) || '';
  var SB_READY = !!(SB_URL && SB_KEY);
  // Volání Supabase funkce (RPC) — pro živé inzeráty od majitelů.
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

  /* ---------- Uložené pozemky (oblíbené) ---------- */
  function favKeys() { try { return JSON.parse(localStorage.getItem('pk_fav_v1')) || []; } catch (e) { return []; } }
  function favCount() { return favKeys().length; }
  // Krátká oznamovací hláška (toast)
  var toastEl = document.getElementById('toast');
  var toastT = null;
  /* Druhý parametr je VRÁCENÍ. Bez něj se dá akce vzít zpátky jedině
     tak, že člověk ví, kde se to dělá — a u skrývání pozemku to nevěděl:
     jediná cesta zpět bylo tlačítko „Zobrazit skryté" nahoře u počtu
     nabídek, tedy mimo obrazovku, když se skrývá uprostřed výpisu.
     Hláška, která jen oznámí „skryto", je v takové chvíli k ničemu. */
  /* ŽIVÁ OBLAST MUSÍ BÝT VE STROMU DŘÍV, NEŽ SE JÍ ZMĚNÍ OBSAH.
     Stálo tu `textContent = msg` a odkrytí teprve o pár řádků níž.
     `hidden` je display:none, a takový prvek v přístupnostním stromu
     NENÍ — text nastavený do skryté živé oblasti tedy není změna,
     kterou by odečítač viděl, a odkrytí prvku, který už text má, se
     jako aktualizace `aria-live` nehlásí spolehlivě (NVDA a JAWS to
     běžně minou). Nese to přitom věty, které jinak člověk nemá odkud
     zjistit: „Nepovedlo se uložit — paměť prohlížeče je plná",
     „Nepodařilo se stáhnout…", „Uloženo mezi oblíbené".
     Teď se oblast odkryje PRÁZDNÁ a text se do ní vloží až v dalším
     snímku — tedy jako skutečná změna uvnitř viditelné živé oblasti.
     Na vzhledu to nemění nic: prolnutí `.show` se přidávalo v rAF už
     dřív, takže text dorazí v tom samém snímku jako ono.
     Co se tím NEPROKÁZALO: jak se zachová konkrétní odečítač. Změřit
     se dá jenom pořadí (viz scripts/test-ohlaseni.mjs), ne zážitek. */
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

  /* ---------- Zásady soukromí / Podmínky (info modal) ---------- */
  var INFO = {
    soukromi: {
      t: 'Zásady soukromí',
      h: '<p>Parcelka je ve veřejné bétě. Upřímně, jak zacházíme s daty:</p>' +
        '<ul>' +
        '<li><b>E-mail:</b> použijeme jen pro upozornění nebo poptávku, o kterou si sami řeknete. Neprodáváme ho a neposíláme spam — kdykoli se odhlásíte.</li>' +
        /* TAHLE VĚTA BYLA DŘÍV PRAVDA A ZESTÁRLA. Stálo tu „běží zatím jen
           ve vašem prohlížeči (localStorage), nic se neodesílá na server" —
           jenže web mezitím dostal účty a hlídání. Změřeno v kódu:
           js/auth.js volá auth/v1/signup, token, recover i user, a v
           databázi je devět tabulek (listings, messages, payments,
           saved_searches, watch_subscriptions, chat_messages, alert_seen,
           account_tier, listing_checks). Slib o nakládání s cizími
           osobními údaji musí odpovídat tomu, co web dělá — a tenhle
           neodpovídal. Rozděleno proto na to, co kde opravdu je. */
        '<li><b>Bez přihlášení:</b> uložené i skryté pozemky, vaše místo a okruh, nastavení filtrů a vrstev zůstávají jen ve vašem prohlížeči (localStorage). Na server nejdou.</li>' +
        /* ULOŽENÉ POZEMKY A POZNÁMKY PŘIHLÁŠENÉHO NA SERVER CHODÍ — od chvíle,
           kdy se synchronizují mezi zařízeními (js/ulozene-ucet.js,
           js/poznamky.js). Nechat tu starou větu „na server nejdou" by byla
           lež právě o tom, co o člověku víme nejvíc. */
        '<li><b>S účtem:</b> e-mail, hlídaná vyhledávání, uložené pozemky a poznámky k nim, vaše inzeráty a zprávy ukládáme na server (Supabase) — aby je člověk našel i na druhém zařízení. Ke svým údajům se dostanete jen vy — hlídá to databáze, ne jen kód stránky.</li>' +
        '<li><b>Data o pozemcích:</b> pocházejí z veřejných zdrojů (dražby, SPÚ, inzeráty, katastr). Nezveřejňujeme osobní údaje vlastníků.</li>' +
        /* „Žádné sledovací skripty“ tu stalo, zatímco 2 006 stránek
           načítalo /_vercel/insights/script.js. Na GitHub Pages ten soubor
           neexistuje, takže vrátí 404 a nic neposbírá — ale slib se nemá
           opírat o to, že značka shodou okolností nefunguje. */
        '<li><b>Provoz:</b> web běží na GitHub Pages. Žádná reklama a žádné profilování návštěvníků. Nepoužíváme cookies třetích stran.</li>' +
        '<li><b>Vaše práva (GDPR):</b> e-mail zpracováváme jen na základě vašeho souhlasu (upozornění nebo poptávka). Máte právo na přístup k údajům, jejich opravu i výmaz — napište nám a údaje bez zbytečného odkladu smažeme.</li>' +
        '</ul><p>Dotaz? Napište nám přes <a href="#realitky" data-close>kontaktní formulář</a>.</p>'
    },
    podminky: {
      t: 'Podmínky použití',
      h: '<p>Parcelka je bezplatný nástroj ve veřejné bétě. Sbírá a zobrazuje příležitosti u pozemků z veřejných zdrojů.</p>' +
        '<ul>' +
        '<li>Data mají <b>informativní charakter</b>. Vždy si je ověřte v oficiálním katastru a u zdroje (dražba, úřad, prodejce). Parcelka neručí za jejich úplnost ani aktuálnost.</li>' +
        '<li>Parcelka <b>není účastníkem</b> dražeb ani prodejů a neposkytuje právní ani investiční poradenství.</li>' +
        '<li><b>Inzeráty od uživatelů</b> se řídí <a href="pravidla-inzerce.html">Pravidly inzerce</a>. Za obsah inzerátu odpovídá ten, kdo ho vložil; závadný inzerát na nahlášení odstraníme.</li>' +
        '<li>Během bety se funkce mohou měnit. Prohlížení mapy zůstane zdarma.</li>' +
        '</ul><p>Otázky? Napište nám přes <a href="#realitky" data-close>kontaktní formulář</a>.</p>'
    }
  };
  /* ZÁMEK TABULÁTORU. Okno překrývá celou stránku a hlásí se jako
     `aria-modal`, čímž slibuje, že za ním nic není. Bez zámku ale
     tabulátor za okraj uteče do obsahu, který není vidět — a ovládání
     klávesnicí se ztratí. Kolečko se zavírá samo: za posledním prvkem
     je první.
     STOJÍ TU, A NE U PRVNÍHO OKNA, KTERÉ HO ZAČALO POUŽÍVAT. Předtím
     byl zanořený uvnitř obsluhy stahování, takže ho okno se zásadami
     soukromí nevidělo — volání z něj shodilo celý skript
     („ReferenceError: zamkniTab is not defined") a úvodní stránka
     zůstala bez výpisu. Používají ho čtyři okna, patří tedy tam, odkud
     ho vidí všechna. */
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

  /* ODKUD SE OKNO OTEVŘELO — a kam se zaměření po zavření vrátí.
     Pamatuje se i ID, a má to naměřený důvod: zavření okna přestaví
     výpis, takže tlačítko v jeho hlavičce je potom JINÝ prvek se
     stejným id (oddíl 96). Podle samotného prvku by se zaměření
     nevrátilo nikam a klávesnice by skončila na <body>. */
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
  /* OKNO SI MUSÍ ZAMĚŘENÍ VZÍT, PODRŽET A VRÁTIT. Naměřeno (oddíl 97)
     na všech oknech úvodní stránky — tohle bylo z nich nejhorší:
       zaměření šlo do okna:    NE (zůstalo na odkazu za oknem)
       tabulátor zůstal v okně: NE, utekl na „nahoru"
       Escape zavřel:           ano
       zaměření zpátky:         NE
     Okno přitom hlásí `aria-modal="true"`, čímž slibuje, že za ním nic
     není — a kdo jede klávesnicí, tabuloval po stránce, kterou nevidí.
     Zámek tabulátoru se připne jednou, prvek je ve stránce od začátku. */
  var iOtvirac = null;
  if (iModal) zamkniTab(iModal);
  function openInfo(key) {
    var d = INFO[key]; if (!iModal || !d) return;
    // Kam se zaměření vrátí. Bere se PŘED otevřením okna.
    iOtvirac = otviracZapamatuj();
    document.getElementById('info-title').textContent = d.t;
    document.getElementById('info-body').innerHTML = d.h;
    iModal.removeAttribute('hidden');
    requestAnimationFrame(function () {
      iModal.classList.add('open');
      /* Zaměření na „Zavřít": je to jediná akce okna a zároveň to
         odečítači přečte, kde se člověk octl. */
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
    /* Zaměření zpátky tam, odkud se okno otevřelo — jinak klávesnice
       skončí na <body>, tedy na začátku stránky (viz oddíl 96). */
    otviracZamer(iOtvirac);
    iOtvirac = null;
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-info]');
    if (t) { e.preventDefault(); openInfo(t.getAttribute('data-info')); }
    // Zavírací tlačítko i klepnutí mimo okno. Bylo to dřív svázané s oknem
    // hlídání; to je pryč, tohle musí zůstat, jinak by okno se zásadami
    // soukromí nešlo zavřít jinak než obnovením stránky.
    if (e.target.closest('[data-close]')) closeInfo();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeInfo(); });
  // Otevři zásady/podmínky i z jiných stránek — přes odkaz index.html#soukromi
  // / #podminky. Díky tomu jsou právní informace dostupné z patičky všude.
  (function () {
    var m = /^#(soukromi|podminky)$/.exec(location.hash || '');
    if (m) setTimeout(function () { openInfo(m[1]); }, 300);
  })();

  /* ODKAZ NA SLOŽENÝ ODDÍL HO MUSÍ ROZBALIT (2. 11.).
     Čtyři články vedou na „index.html#slovnicek" („Neznámé pojmy
     vysvětluje slovníček"). Od chvíle, kdy jsou vysvětlovací oddíly
     složené do řádků v „Dobré vědět" (docs/optimalizace.md §315), by
     takový odkaz přivedl člověka k ZAVŘENÉMU řádku — tedy k odpovědi,
     kterou nevidí. Prohlížeč sám rozbalí jen ten <details>, uvnitř
     kterého cíl leží; když je cílem <details> sám, neudělá nic.
     Otevírá se i nadřazený řádek, aby šel kotvou dosáhnout i jednotlivý
     pojem uvnitř slovníčku. */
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
      /* Dorovnání pohledu: prohlížeč odrolil na zavřený řádek, takže po
         rozbalení cíl leží jinde. */
      try { cil.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (e) {}
    }
    rozbalKotvu();
    window.addEventListener('hashchange', rozbalKotvu);
  })();

  /* ---------- Zmenšení hlavičky + tlačítko „nahoru" ----------
     Proužek postupu rolování (tenká měděná čára u horního okraje) je pryč.
     Dokud hlavička při rolování zůstávala, čára k ní patřila. Teď hlavička
     při pohybu zhasíná — a zbyla by nahoře sama: třípixelová linka, která
     se plní přes celou šířku obrazovky a neříká nic, co by člověk na
     stránce s výpisem pozemků potřeboval vědět. */
  /* Tlačítko „nahoru" se odsud odstěhovalo do js/hlavicka.js. Tady bývalo
     jen pro index.html — main.js je na třech stránkách z 2 105, hlavička
     na všech. Dva ovladače jednoho tlačítka by si navzájem přehazovaly
     třídu, a ten v hlavičce navíc hlídá délku stránky. Zůstalo tu jen
     zmenšení hlavičky, které nikam jinam nepatří. */
  var header = document.getElementById('header');
  window.addEventListener('scroll', function () {
    if (header) header.classList.toggle('shrink', window.pageYOffset > 20);
  }, { passive: true });

  /* ---------- HLEDÁNÍ V LEPIVÉ LIŠTĚ ----------
     ==================================================================
     Pole hledání leží v pásu, který s rolováním odjede; lepivá je jen
     lišta nad ním. ZMĚŘENO 11. 11. v prohlížeči: na 390 px je pole na
     81 px a první nabídka na 661 px, na 1280 px pole na 150 px a první
     nabídka na 506 px. Kdo tedy sjede ke kartám — a to udělá každý —
     nemá na obrazovce hlavní funkci webu. Dosud k ní vedl jen odkaz
     „Hledat na mapě" schovaný v hamburgeru, a ten míří na #mapa, ne
     na pole.

     TLAČÍTKO, NE DRUHÉ POLE. Druhé vstupní pole by znamenalo druhý
     stav téže věci a dvě kopie se rozejdou při první změně — přesně
     to se na tomhle webu stalo s počtem filtrů (pocetFiltru proti
     updateFilterBadge). Tohle tlačítko hledání PŘINESE: odroluje pás
     zpátky a dá do pole kurzor. Dotaz jen ZRCADLÍ, jednosměrně, aby
     bylo poznat, že se filtruje.

     UKAZUJE SE, JEN KDYŽ POLE NENÍ VIDĚT. Jinak by v liště stály dva
     ovladače jedné věci. Řídí to IntersectionObserver na pásu, ne
     posluchač rolování: je to táž otázka („je to na obrazovce?"),
     prohlížeč ji umí odpovědět sám a nestojí to výpočet při každém
     pixelu. Bez IntersectionObserveru (starý prohlížeč) tlačítko
     zůstane schované: nahoru se dá dorolovat vždycky, kdežto tlačítko,
     které by viselo i u viditelného pole, by lhalo o tom, co dělá. */
  (function hledaniVListe() {
    var btn = document.getElementById('hdr-hledat');
    var text = document.getElementById('hdr-hledat-t');
    var pole = document.getElementById('map-search');
    var pas = document.querySelector('.mcp-hledani');
    if (!btn || !text || !pole || !pas) return;

    /* Dotaz se v tlačítku krátí, ať lišta nepřeteče. Dvacet znaků je
       měřeno: „Nové Město na Moravě" má 20 a vejde se, delší jméno
       obce v Česku skoro není. Krátí se na celé slovo plus výpustka. */
    var MEZ = 20;
    function zrcadli() {
      var q = (pole.value || '').trim();
      var kratce = q ? (q.length > MEZ ? q.slice(0, MEZ - 1) + '…' : q) : 'Hledat';
      text.textContent = kratce;
      btn.setAttribute('aria-label', q ? 'Hledat: ' + q : 'Hledat');
    }
    /* JMÉNO SKLÁDÁ TÁŽ FUNKCE JAKO VIDITELNÝ TEXT, takže se ty dva
       nemohou rozejít — a to byl původní důvod, proč tu aria-label
       nebyl. Na úzkém okně (do 480 px) je ale text schovaný, protože
       se řádek lišty jinak nevejde (měřeno: tlačítko končilo 83 px za
       okrajem), a tam je aria-label JEDINÝ zdroj jména. Píše se proto
       vždycky a ze stejného řetězce; WCAG 2.5.3 tím neporušujeme:
       kde text vidět JE, jméno s ním začíná. */
    pole.addEventListener('input', zrcadli);
    zrcadli();

    btn.addEventListener('click', function () {
      try { pas.scrollIntoView({ block: 'center' }); } catch (e) { pas.scrollIntoView(); }
      /* Kurzor do pole až po odrolování: prohlížeč při focus() roluje
         sám a dvě rolování naráz skončí nahodile. Vybraný text navíc
         znamená, že další psaní starý dotaz přepíše — kdo klepl na
         tlačítko s dotazem, chce ho nejčastěji změnit. */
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

  /* ---------- Scroll reveal ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });

    /* A CO PŘIBUDE POZDĚJI? (25. 12.)
       ---------------------------------------------------------------
       `.reveal` má v stylopisu opacity:0 a viditelnost mu dává až
       třída `in`. Tenhle pozorovatel ale projde jen prvky, které na
       stránce byly PŘI STARTU — a většina obsahu webu se dokresluje
       až po dotažení dat. Kdo takovému bloku `.reveal` přidá a `in`
       zapomene, udělal díru: oddíl v HTML je, čte ho odečítač, měří
       ho rozvržení, a vidět není. Jednou se to stalo („Pozemky přímo
       od majitelů", 259 px prázdna na telefonu) a opravilo se to na
       tom jednom místě; tohle je záchytná síť pro všechna ostatní.
       Sleduje se jen přibývání uzlů, a práce je úměrná tomu, co
       přibylo — ne velikosti stránky. */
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

  /* ---------- Animovaná počítadla ---------- */
  function animateCount(el) {
    var target = parseInt(el.getAttribute('data-count'), 10) || 0;
    var suffix = el.getAttribute('data-suffix') || '';
    var start = null, dur = 1200;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var val = Math.floor(p * target * (2 - p)); // ease-out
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

  /* ---------- Kopírování embed kódu ---------- */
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

  /* ---------- Poptávkový formulář pro realitky/obce ---------- */
  // Kontakt jde napřímo na e-mail (viz sekce #realitky) — bez formuláře a databáze.

  /* ---------- Scroll-spy: aktivní sekce v menu ---------- */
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

  /* JEDNO NADECHNUTÍ. Vrátí řízení prohlížeči: ten mezi úlohami stihne
     překreslit stránku a přijmout dotek. Dokud všechno běželo v JEDNÉ
     úloze, web po tu dobu nereagoval — a to je přesně to „zasekávání",
     na které si lidé stěžují. Změřeno na telefonu 390×844 se čtyřikrát
     zpomaleným procesorem: nejdelší úloha 1 763 ms.

     setTimeout, ne requestAnimationFrame: rAF běží ještě uvnitř téhož
     rámce, takže když se vlákno mezitím neuvolní, žádné nadechnutí to
     není — naměřeno: s dvěma rAF zůstal souvislý běh bez nečinnosti
     2 166 ms. setTimeout končí úlohu doopravdy. */
  function dechni() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  /* ---------- Sestavení webu z dat (ticker + mapa) ---------- */
  /* ASYNCHRONNÍ ZÁMĚRNĚ: uvnitř se dvakrát čeká na dechni(), ať se
     start rozpadne na tři úlohy místo jedné. Všechno ostatní zůstává,
     kde bylo — žádné přesouvání kódu, jen dvě místa, kde se pustí
     prohlížeč ke slovu. */
  /* PRESNOST = jak přesný je cenový model podle druhu (naměřený medián
     chyby). Veze to s sebou řez dat — viz scripts/generate-data-rezy.mjs.
     Jede to až sem proto, aby mapa a stránka pozemku tvrdily o témž
     pozemku tutéž nejistotu; dřív se takhle rozešel celý cenový verdikt. */
  async function boot(DATA, KRAJE_GEOM, updated, updatedAt, zdrojeStav, PRESNOST) {
  /* STAV MAPY STOJÍ NAHOŘE, i když mapový blok je až o čtyři stovky řádků
     dál. Důvod: přepínač pohledu (seznam / mapa) je mezi tím, a kdo si
     naposledy nechal zapnutou mapu, otevře stránku v mapovém pohledu —
     přepínač si tedy o knihovnu řekne DŘÍV, než mapový blok vůbec přijde
     ke slovu, a musí mít kam ten požadavek zapsat. Kdyby `var mapaFronta`
     stálo níž, přepsalo by při svém vykonání frontu, do které už se
     zapsalo, a požadavek by se tiše zahodil.
     Co to všechno znamená, je sepsané u azBudeMapa() v mapovém bloku. */
  var mapEl = document.getElementById('leaflet-map');
  var map = null;
  var mapaFronta = [];
  var mapaVzdana = false;
  var mapaSeTaha = false;
  var bootDobehl = false;
  /* Odstranění duplicit žije v js/hlidani-logika.js — počítat se musí
     stejně na mapě i v hlídání. Dokud to byly dvě kopie, mapa hlásila
     1 940 pozemků a hlídání 1 953. */
  (function odstranDuplicity() {
    var ven = window.PKHlidani.bezDuplicit(DATA);
    if (ven.length !== DATA.length) DATA = ven;
  })();

  // Počítadla napojíme na skutečná data (počet příležitostí, počet okresů)
  (function () {
    var okr = {};
    DATA.forEach(function (d) { if (d.okres) okr[d.okres] = 1; });
    var okresN = Object.keys(okr).length;
    /* Dvě místa, která tu čísla doopravdy berou. Odsud zmizely dvě další,
       po kterých v žádné z 2 163 stránek nezbyl prvek: .counters .c-num
       (celá sekce s počítadly je pryč) a #hero-n-okres (v proužku nad
       hlavičkou zůstal jen počet pozemků, ne počet okresů). */
    // Statistiky v sekci zdrojů (důvěra + hodnota v číslech)
    var sc = document.getElementById('stat-count'); if (sc) sc.textContent = fmt(DATA.length);
    var so = document.getElementById('stat-okres'); if (so) so.textContent = String(okresN);
    // Živá čísla v hero proužku (sociální důkaz hned nahoře).
    var hc = document.getElementById('hero-n-count'); if (hc) hc.textContent = fmt(DATA.length);
    /* VELIKOST NABÍDKY V PÁSU SE ZNAČKOU („Vyberte si z 1 912 pozemků").
       V HTML je číslo ze sestavení, aby věta dávala smysl i bez
       JavaScriptu; tady se přepíše podle dat, která stránka doopravdy
       nese. Den po sestavení už to v HTML nemusí být pravda — robot
       běží každou noc. Tvar slova se skloňuje, i když v praxi vyjde
       pořád „pozemků": web měl 1 912 nabídek a nikdy méně než pět.
       Je to JINÉ ČÍSLO než to nad výpisem: tam stojí počet po filtru
       a mění se s každým posunem mapy, tady celá nabídka. */
    /* KOLIK TOHO NABÍZÍME — HNED POD ZNAČKOU.
       Majitel webu si vyžádal, aby velikost nabídky stála nahoře,
       pod nadpisem „Parcelka", ne až v liště nad výpisem.
       Číslo nad výpisem totiž říká něco jiného: „1 919 na mapě" je
       počet PO FILTRU a mění se s každým posunem mapy. Tohle je
       celá nabídka a drží se.
       Věta je postavená tak, že bez JavaScriptu dává smysl taky:
       v HTML stojí „Pozemky na prodej, v dražbě a v exekuci — na jedné
       mapě." a přepisuje se jen první slovo. Kdyby se číslo vepsalo
       do stránky natvrdo, lhalo by den po sestavení. */
    /* POČET UŽ V NADPISU NENÍ — a není to opomenutí.
       Nadpis zněl „Nabízíme 1 926 pozemků na prodej, v dražbě
       a v exekuci — na jedné mapě." a na telefonu měřil 158 px, tedy
       tři řádky. Dvě věci na něm byly špatně: web v něm mluvil sám
       o sobě („Nabízíme"), což se odsud jednou už odstraňovalo
       u uvítacího bloku, a totéž číslo stojí o kus níž nad výpisem,
       kde se navíc mění s filtry. Dvakrát jedno číslo na jedné
       obrazovce už jednou problém bylo (viz komentář v index.html).
       Element #uvod-nabidka tím zmizel; kdyby se sem počet někdy
       vracel, ať se vrací tam, kde se mění, ne do nadpisu. */
  })();

  // „Naposledy aktualizováno" — signál čerstvosti dat (z pole updated).
  // Když robot pár dní neproběhl (data starší než 4 dny), decentně upozorníme.
  (function () {
    var el = document.getElementById('data-updated');
    if (!el || !updated) return;
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(updated);
    if (!m) { el.textContent = ''; return; }
    // Když robot zapsal i přesný čas, ukáže se — „zkontrolováno dnes v 7:00"
    // řekne o čerstvosti mnohem víc než datum. Starší datové soubory čas
    // nemají, proto se na něj nespoléhá.
    var dnesStr = new Date().toISOString().slice(0, 10);
    var cas = '';
    if (typeof updatedAt === 'string' && updatedAt) {
      var t = new Date(updatedAt);
      if (!isNaN(t)) cas = ' v ' + t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0');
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

    /* Stav jednotlivých zdrojů. Jedno datum za všechno dohromady zakrývá
     * nejnebezpečnější případ: jeden zdroj tiše přestane vracet data
     * a web dál tvrdí, že je čerstvý. Tady je u každého vidět, kolik
     * naposledy přinesl — a když nic nebo spadl, je to hned znát. */
    if (!Array.isArray(zdrojeStav) || !zdrojeStav.length) return;
    var pasy = document.querySelectorAll('.source-chip');
    if (!pasy.length) return;
    /* Zdroj se k odznaku páruje podle data-zdroj, ne podle textu.
       Dřív se hádalo z názvu („najdi první slovo delší než tři znaky")
       a dopadlo to takhle: „Centrální evidence veřejných dražeb" se
       neshodla s klíčem „Dražby" (dražeb × dražby) a zůstala bez čísla,
       „SPÚ" mělo tři znaky a propadlo taky — a u „Nucených dražeb
       (exekuce)" se naopak ukázal počet z Centrální evidence. Tři zdroje
       z pěti tedy hlásily cizí číslo nebo žádné, a nikdo to nepoznal,
       protože se odznak tvářil stejně dobře. Klíč se teď píše do HTML
       a test hlídá, že ke každému existuje zdroj v datech. */
    var podleJmena = {};
    zdrojeStav.forEach(function (z) { if (z && z.nazev) podleJmena[z.nazev] = z; });
    pasy.forEach(function (chip) {
      var nalez = podleJmena[chip.getAttribute('data-zdroj') || ''];
      if (!nalez) return;
      var znacka = document.createElement('span');
      /* ŠEST STAVŮ, NE DVA. Robot umí zapsat „ok", „chyba" (zdroj
         neodpověděl), „vypnuto" (chybí klíč, zdroj se ani nezkoušel),
         „prazdno" (odpověděl, ale nic nepřinesl), „pokles" / „propad"
         (přinesl výrazně méně než jinak) a „zahazuje" (víc záznamů
         zahodil než přijal). Odznak se dosud řídil jedinou podmínkou
         `stav === 'ok'`, takže poslední tři stavy spadly do jedné
         kolonky s mrtvým zdrojem a hlásily „nedostupný" s popiskem
         „neodpověděl". To nebyla nepřesnost, ale lež, kterou bylo
         vidět na ostrých datech: „OK dražby" měly stav „pokles“ a 45
         záznamů, a web u nich tvrdil, že neodpověděly.
         Zdroj, který přinesl o třetinu méně, je něco jiného než zdroj
         mrtvý: číslo se musí ukázat (jinak nepoznám, jak hluboko to
         spadlo) a zároveň být označené, ať se nepřehlédne. Proto se
         stav rozepisuje do tabulky a NEZNÁMÝ stav nepropadne do
         „v pořádku" — kdyby robot přidal sedmý, je radši vidět jako
         oslabený než zamlčený. */
      var stav = nalez.stav || 'ok';
      var pocet = nalez.pocet || 0;
      var oslabeny = stav === 'pokles' || stav === 'propad' || stav === 'zahazuje'
        || stav === 'neuplne' || (stav !== 'ok' && pocet > 0);
      var text, popis, trida;
      if (stav === 'vypnuto') {
        text = 'nezapojený'; trida = ' src-zle';
        popis = 'Zdroj zatím není zapojený' + (nalez.chyba ? ' (' + nalez.chyba + ')' : '');
      } else if (stav === 'nenabizi') {
        /* „TEĎ NENABÍZÍ" NENÍ „NEDOSTUPNÝ" (26. 12.).
           Sběr tenhle stav rozlišuje od začátku (viz nenabizi()
           v scripts/fetch-opportunities.mjs) a do dat ho zapisuje
           i s důvodem — „z 3 běžících kampaní není prodejní ani
           jedna". Výpis ho ale neznal a spadl do větve `!pocet`,
           kde se píše „nedostupný" a „zdroj při poslední kontrole
           neodpověděl". To je nepravda dvakrát: zdroj odpověděl
           a čtečka je v pořádku, jen zrovna není co číst. Barva je
           proto teplá (upozornění), ne červená (chyba). */
        text = 'teď nenabízí'; trida = ' src-slabe';
        popis = 'Zdroj odpověděl, ale teď nic nenabízí'
          + (nalez.chyba ? ' — ' + nalez.chyba : '');
      } else if (!pocet) {
        var odpovedel = stav === 'ok' || stav === 'prazdno';
        text = odpovedel ? 'bez záznamů' : 'nedostupný'; trida = ' src-zle';
        popis = odpovedel
          ? 'Zdroj odpověděl, ale nepřinesl ani jeden záznam'
          : 'Zdroj při poslední kontrole neodpověděl' + (nalez.chyba ? ': ' + nalez.chyba : '');
      } else if (oslabeny) {
        text = pocet + '× ↓'; trida = ' src-slabe';
        /* „neuplne" říká něco jiného než „pokles": nevíme, jestli je
           těch záznamů míň. Část dotazů se nedoručila, takže tohle
           číslo není měření a nesmí se tvářit jako zjištěný úbytek. */
        /* DVA STAVY, U KTERÝCH JE POČET V NORMĚ. „jineCeny" a
           „jinaIdentita" nejsou úbytek: zdroj přinesl kolik měl, jen
           jsou ty údaje jiné — posunuté ceny, nebo nic, co by se
           spárovalo s včerejškem. Obecný popisek „přinesl výrazně
           méně než jinak" by u nich LHAL, a je to táž chyba, kvůli
           které dostal vlastní větu „neuplne" (viz níž). */
        popis = stav === 'jineCeny'
          ? 'Zdroj odpověděl (' + pocet + ' záznamů), ale ceny má jinde, než je u něj'
            + ' dlouhodobě zvykem — dnešní nabídky z něj proto web nebere a drží ty'
            + ' z minulého běhu'
          : stav === 'jinaIdentita'
            ? 'Zdroj odpověděl (' + pocet + ' záznamů), ale skoro žádná z nich se'
              + ' neshoduje s včerejškem — vypadá to, že změnil tvar dat. Nabídky se'
              + ' berou dál, jen se u nich neví, jak dlouho na trhu jsou, takže'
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
        /* DVĚ ČÍSLA O JEDNÉ VĚCI VEDLE SEBE SE BIJÍ. Panel „Odkud to
           máme" nese u každého zdroje vlastní počet — kolik nabídek
           z něj je TEĎ na webu (doplňuje ho sestavení z dat). Odznak
           říká něco jiného: kolik jich zdroj naposledy VRÁTIL, tedy
           číslo před zpracováním. U Bezrealitek to bylo 2 882 proti
           2 908 a na obrazovce z toho byla dvě čísla o kousek od sebe,
           z nichž ani jedno neříkalo, čím se liší.
           Když řádek svoje číslo má a zdroj je v pořádku, odznak proto
           mlčí: stav „v pořádku" nepotřebuje slovo. Počet zůstává
           v titulku, takže se neztratil. Jakmile je se zdrojem cokoli
           jinak, odznak se ozve jako dosud — a právě o to jde. */
        if (chip.querySelector('.zdr-n')) return;
      }
      znacka.className = 'src-stav' + trida;
      znacka.textContent = text;
      znacka.title = popis;
      /* MEZERA MEZI ČÍSLEM A SLOVEM, i když ji flex nevykreslí.
         Bez ní stálo v textu stránky „0nedostupný" — čtečka obrazovky
         i vyhledávač berou obsah živlu, ne jeho rozvržení, a slepené
         slovo s číslem je pro ně jedno slovo. Hlídá to
         scripts/test-cislo-a-slovo.mjs. */
      chip.appendChild(document.createTextNode(' '));
      chip.appendChild(znacka);
    });
  })();

  // Živé počty u kategorií v sekci „Co na mapě uvidíte"
  (function () {
    var byType = {};
    DATA.forEach(function (d) { byType[d.type] = (byType[d.type] || 0) + 1; });
    document.querySelectorAll('.status-n').forEach(function (el) {
      var n = byType[el.getAttribute('data-type')] || 0;
      /* Přes tisíc kusů se píše s mezerou: „1 841", ne „1841". Číslo
         tu chodilo rovnou z délky pole, zatímco úvodní nadpis o kus výš
         používá fmt() — na jedné obrazovce tak stálo „1 991 pozemků"
         a pod tím „1841 teď na mapě". */
      /* NULA MÁ DVA RŮZNÉ DŮVODY a dřív pro ně byl jeden text. „Zatím
         žádné" znamená „zdroj jsme se zeptali a nic nenašel" — to platí
         pro pozemky od majitelů (vkládají je lidé, zatím nikdo). Jenže
         u obecních záměrů nebylo koho se zeptat: úřední desky obcí nemáme
         zapojené ani jednu, takže tam nula neříkala „nic tam není", ale
         „nesbíráme to". Karta, která to o sobě ví, to má napsané
         v data-bez-zdroje a dostane svůj vlastní text. */
      var bezZdroje = el.closest && el.closest('[data-bez-zdroje]');
      el.textContent = n ? (fmt(n) + ' teď na mapě') : (bezZdroje ? 'zatím nesbíráme' : 'zatím žádné');
      if (!n) el.classList.add('is-zero');
    });
  })();

  /* POČTY U KRAJŮ UŽ NEJSOU (27. 12.). Pod každým jménem v rozcestníku
     stálo „660 nemovitostí", „1 034 nemovitostí" a tenhle kus skriptu
     ta čísla po načtení přepisoval podle dat. Majitel na snímek toho
     seznamu: „tyhle počítadla dej pryč z celého webu, zabírají místo,
     nedělají se čistá, a nikoho to nezajímá." Rozcestník je od té
     doby jen jména krajů; odkazy zůstaly všechny. */

  /* Přepínač Seznam / Mapa (mobil): zobrazí jedno místo obojího nad sebou.
     VÝCHOZÍ JE SEZNAM. Na úvodní stránce mají být hned vidět nabídky,
     ne ovládání mapy; mapa je na jedno klepnutí vedle.
     TOHLE SE 17. 10. NA PŘÁNÍ MAJITELE OBRÁTILO NA MAPU A 18. 10. SE
     VRÁTILO ZPÁTKY — taky na jeho přání, když si to prohlédl na
     telefonu. Zůstává tu obojí zapsané, aby se to potřetí nerozhodovalo
     poslepu: na displeji 390 × 844 px nejde mít nad ohybem zároveň mapu
     i kartu nabídky. Nad obsahem je lišta 65 px, nadpis, hledání
     s přepínačem a hlavička výpisu, takže jakýkoli pruh mapy odsune
     první kartu ke spodnímu okraji (naměřeno y 699 z 844). Je to volba
     mezi dvěma věcmi, ne chyba — a volba padla na nabídky.
     Co z toho mezidobí ZŮSTALO, protože to má smysl pro obě varianty:
     volba pohledu se pamatuje na dobu návštěvy (sessionStorage), takže
     kdo si přepne na mapu a otevře nabídku, vrátí se zpátky na mapu
     a ne na začátek. */
  (function () {
    var appEl = document.querySelector('.map-app');
    var mvBtns = document.querySelectorAll('.mv-toggle .mvt-btn');
    if (!appEl || !mvBtns.length) return;
    var mapFittedVisible = false;
    /* JEZDEC SE ŘÍDÍ SKUTEČNOU ŠÍŘKOU ZAPNUTÉ POLOVINY, NE PŮLKOU.
       Poloviny stejně široké nejsou: v pohledu na mapu nese levá navíc
       počet nabídek („Seznam 3 418") a flexbox ji pod šířku jejího
       obsahu nepustí. Jezdec s pevnými 50 % pak ležel vedle zapnuté
       plochy a zpod něj koukal zelený proužek — naměřeno na 390 px:
       jezdec 151–276 px, plocha 175–276 px. Ohlásil to
       `test-ovladani-vypisu`, a to už podruhé: napoprvé se to zalepilo
       mezí, pod kterou počet mizí, jenže mez zestárne s každým delším
       číslem i s každým dalším ovladačem v řadě.
       Čte se obdélník, který si zapnutá polovina kreslí sama
       (`background-clip:padding-box` uvnitř průhledného 3px rámu) —
       tedy přesně ten, se kterým se má jezdec krýt. Zapisují se dvě
       proměnné, které si pseudoprvek bere v css/styles.css; jejich
       náhradní hodnoty jsou původních 50 %, takže bez JS to vypadá
       jako dřív. */
    function srovnejJezdce() {
      var t = document.querySelector('.mv-toggle');
      var a = t && t.querySelector('.mvt-btn.active');
      if (!t || !a) return;
      var tr = t.getBoundingClientRect(), ar = a.getBoundingClientRect();
      // Schovaný přepínač má nulové rozměry — pak se nepřepisuje nic,
      // ať si jezdec drží poslední změřenou polohu místo nuly.
      if (!tr.width || !ar.width) return;
      var ram = parseFloat(getComputedStyle(a).borderLeftWidth) || 0;
      t.style.setProperty('--jez-dx', (ar.left - tr.left) + 'px');
      t.style.setProperty('--jez-w', (ar.width - 2 * ram) + 'px');
    }
    /* `prvni` = nastavení při otevření stránky, ne klepnutí člověka.
       Rozdíl je jediný, ale podstatný: po klepnutí se k mapě odroluje
       (jinak by z ní pod ovládáním byl vidět jen horní okraj a člověk
       by měl dojem, že se nic nestalo), kdežto při otevření stránky by
       takové posunutí bylo samovolné rolování — to se nedělá. */
    function setView(mv, prvni) {
      var seznam = mv === 'seznam';
      appEl.classList.toggle('mv-seznam', seznam);
      mvBtns.forEach(function (b) {
        var on = b.getAttribute('data-mv') === mv;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      /* Dvakrát: hned (počet se v tu chvíli skrývá nebo objevuje, takže
         se šířky mění týmž překreslením) a ještě po doběhu přechodu,
         kdy jsou rozměry ustálené. */
      srovnejJezdce();
      setTimeout(srovnejJezdce, 0);
      setTimeout(srovnejJezdce, 260);
      // Mapa byla schovaná → po zobrazení přepočítat velikost; při prvním
      // zobrazení i znovu vystředit na ČR (fit z inicializace proběhl naprázdno).
      // Mapa nemusí existovat — když se nenačte Leaflet, přepínač má pořád
      // fungovat, ať člověk nezůstane zamčený na jedné polovině.
      /* PŘEPNUTÍ STRÁNKOU NEHÝBE (31. 10.). Stávalo se tu, že se po
         klepnutí na „Mapa" odrolovalo k mapě. Mělo to tehdy důvod,
         který zapsal komentář o řádek výš: ovládání nad výpisem
         zabíralo půl obrazovky a z mapy by byl vidět jen horní okraj.
         Ten důvod zmizel — v mapovém pohledu se dnes řada ovladačů
         vůbec nekreslí, takže mapa začíná hned pod pásem s hledáním
         a je jí na telefonu vidět 633 px z 844.
         Co zbylo, byla jen škoda: naměřeno na 390×844, stránka se
         při přepnutí posunula o 128 px, takže zmizel i přepínač, na
         který člověk zrovna klepl. Majitel: „když přepínám mezi
         seznamem a mapou, mapa se hne dolů, ať zůstane na stejném
         levelu jako seznam."
         scrollToMap() zůstává pro případy, kde je posun na místě —
         hledání v okolí a výsledek hledání, kde se mapa mění pod
         rukou a člověk se na ni potřebuje podívat. */
      // Dvakrát schválně: napoprvé už po 70 ms, ať to není vidět, a znovu po
      // ustálení rozměrů. Jedno srovnání nestačilo — mapa se rozbalovala ještě
      // po něm a republika pak seděla nakřivo, u spodního okraje.
      if (!seznam) {
        /* TADY SE O KNIHOVNU NEŘÍKÁ, A JE TO ZMĚŘENÉ. Napoprvé tu stálo
           `chciMapu()` — přepnutí na mapu přece knihovnu potřebuje.
           Jenže boot() je od začátku do konce JEDNA úloha prohlížeče,
           takže dřív než doběhne, nemá klepnutí jak dorazit; a na konci
           boot() se o knihovnu říká vždycky. A kdo otevře stránku
           rovnou v mapovém pohledu (pamatuje se v sessionStorage),
           tomu se o ni řekne ještě dřív — v mapovém bloku, protože rám
           mapy je vidět. Ověřeno odebráním: zkouška
           scripts/test-vypis-bez-mapy.mjs zůstala 31 z 31, tedy to
           volání nikdy nic neudělalo. Mrtvá pojistka je horší než
           žádná: vypadá, že se o něco stará.
           Co tu zůstat MUSÍ, je srovnání rozměrů — mapa se staví do
           rámu, který byl do téhle chvíle schovaný. */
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
    /* VOLBA SE PAMATUJE NA DOBU NÁVŠTĚVY. Výchozí pohled platí pro
       OTEVŘENÍ webu, ne pro každé načtení stránky: kdo si přepne na mapu
       a otevře z ní nabídku, musí se vrátit zpátky na mapu — jinak přijde
       o to, co prošel (totéž ztracené místo, které se opravovalo
       u paměti rolování, scripts/test-pamet.mjs).
       sessionStorage, ne localStorage: příští návštěva začne zase
       výchozím pohledem, ne tím, co si člověk kdysi přepnul. */
    /* ŠIPKA ZPĚT NESMÍ VYHODIT Z WEBU.
       ==================================================================
       Majitel 2. 11.: „jsem na mapě, dám na mobilu zpět a vyhodí mě to
       ze stránky, to se nesmí stávat." Změřeno na 390 × 844 px: přepnutí
       na mapu nepřidávalo do historie NIC — history.length zůstalo 3
       a adresa stejná —, takže systémová šipka zpět odvedla člověka na
       předchozí dokument (naměřeno: z index.html na data.html) a vzala
       s sebou celý stav mapy, který prošel.

       Je to TÁŽ vada, jakou mělo pět celoobrazovkových vrstev, a je
       popsaná o devět set řádků výš u vrstvaOtevrena(): krok z index.html
       na předchozí dokument je přechod mezi stránkami, takže popstate se
       při něm vůbec nezavolá a odchytit se to dá jedině záznamem, který
       vznikne UŽ PŘI PŘEPNUTÍ. Přepínač Seznam/Mapa do toho mechanismu
       jen nikdo nezapojil.

       Jde se tedy stejnou cestou, ne druhou vlastní: přepnutí na mapu
       udělá záznam, šipka zpět ho spotřebuje a vrátí seznam. A přepnutí
       na seznam vlastním tlačítkem záznam taky spotřebuje (vrstvaZavrena
       couvne v historii), protože dvě cesty ven znamenají dva stavy,
       které se dokážou rozejít — po přepnutí tlačítkem by v historii
       ležel záznam a příští šipka zpět by nedělala nic.

       CO TÍM OŠETŘENÉ NENÍ. Pohled zapamatovaný na dobu návštěvy
       (sessionStorage) se při otevření stránky nastavuje bez záznamu:
       člověk nikam neklepl, tak se mu historie nepřepisuje. Kdo se tedy
       vrátí z nabídky zpátky na obnovenou mapu, má za sebou záznam
       z toho původního přepnutí — a ten šipku zpět obslouží. */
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
    /* CO SLIBUJE ADRESA, TO SE MUSÍ UKÁZAT.
       ==================================================================
       (26. 12.) Pohled se vybíral jen z `sessionStorage`; na adresu se
       nikdo nepodíval. Na telefonu to znamenalo, že odkaz „Otevřít
       okres Benešov na mapě" (index.html?okres=…#mapa) skončil na
       SEZNAMU — naměřeno na 430 × 932 px: po načtení měl `Seznam`
       aria-pressed="true" a mapa 0 × 0 px. Takhle končil každý odkaz
       s `#mapa`: dvě pozvánky na každé ze 77 stránek okresů, dvě na
       každém ze 14 krajů, „Otevřít mapu" pod rádci, „Zpět na mapu
       všech nabídek" na archivech, „Otevřít mapu pozemků" na 404
       i „Hledat na mapě" v nabídce. Na monitoru je mapa vidět vedle
       seznamu, takže se to tam neprojevilo.
       Bere se jen `#mapa`, tedy značka, kterou ty odkazy nesou. NE
       `#m=49.8,15.4,9`: ten si do adresy píše sama mapa při každé
       návštěvě, takže po obnovení stránky by vnutil mapu i tomu, kdo
       si čte seznam.
       Záznam do historie se při otevření stránky nedělá (člověk nikam
       neklepl) — proto `prvni = true`, stejně jako u zapamatovaného
       pohledu. */
    var chceMapuZAdresy = function (h) { return /^#mapa$/i.test(String(h || '')); };
    /* MAPA SE NEOTEVÍRÁ SAMA (27. 12.).
       Majitel: „oprav to, jak se mi tam sama pořád objevuje mapa"
       a „proč mě to pořád hází na mapu, když dám šipku zpět."
       Příčina byla tady: jakmile si někdo jednou mapu otevřel, uložil
       se pohled do sessionStorage a KAŽDÉ další načtení úvodní
       stránky v té záložce začínalo mapou. Šipka zpět z pozemku tedy
       nevrátila seznam, ze kterého člověk odešel, ale mapu — a stejně
       tak obnovení stránky nebo příchod z vyhledávače.
       Mapa se teď otevře jen tehdy, když si o ni člověk řekne:
       odkazem s `#mapa` nebo přepínačem nad výpisem. Výchozí je
       seznam, protože web stojí na výpisu a mapa je jeho pohled.
       Paměť pohledu se dál zapisuje (jinde ji čte přepínač), jen
       už neurčuje, čím stránka začne. */
    setView(chceMapuZAdresy(location.hash) ? 'mapa' : 'seznam', true);
    /* Klepnutí na „#mapa" UVNITŘ úvodní stránky (nabídka, patička)
       stránku nenačte — proběhne jen hashchange. Bez tohohle řádku
       tedy takový odkaz na telefonu neudělal vůbec nic. Tady už jde
       o klepnutí, takže `prepni` a se záznamem v historii: šipka zpět
       vrátí seznam. */
    window.addEventListener('hashchange', function () {
      if (chceMapuZAdresy(location.hash)) prepni('mapa');
    });
    /* Šířky polovin se mění i bez přepnutí: otočením telefonu, když
       si vedle sebe sedne tlačítko „Filtry", a hlavně když se dopočítá
       počet nabídek. ResizeObserver na obě poloviny chytí všechno tohle
       jedním posluchačem — reaguje na skutečnou změnu rozměru, ne na
       domněnku, kdy k ní dojde. Když ho prohlížeč nemá, zbyde srovnání
       při přepnutí a při změně velikosti okna; jezdec je pak jen
       nepřesný, ne rozbitý. */
    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(function () { srovnejJezdce(); });
      mvBtns.forEach(function (b) { ro.observe(b); });
    }
    window.addEventListener('resize', srovnejJezdce);
    /* Písmo dorazí po prvním vykreslení a texty se tím přeměří. */
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(srovnejJezdce).catch(function () {});
    }
    // Odkaz „+ N dalších příležitostí najdete na mapě" pod seznamem musí mapu
    // opravdu ukázat — jinak by odkazoval na něco, co není vidět.
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.opp-more') : null;
      if (t) prepni('mapa');
    });
  })();

  /* ---------- Interaktivní mapa (Leaflet) ---------- */
  /* VÝPIS NEČEKÁ NA MAPOVOU KNIHOVNU.
     ==================================================================
     Tady dřív stálo `if (!mapEl || typeof L === 'undefined') { … return; }`
     — jediný příkaz, který držel celý zbytek boot() u Leafletu. A držel
     i výpis: ten je pod ním, ve stejném běhu. Naměřeno (úvodní stránka,
     390 px): když se knihovna zdrží o tři vteřiny, objeví se první
     nabídka ve výpisu o přesně ty tři vteřiny později. Výpis na ní
     neviselo formálně, visel na ní celým svým časem.

     Co to stojí doopravdy (změřeno 22. 10.): spuštění leaflet.js
     z mezipaměti trvá 30 ms na stolním stroji a 62 ms při procesoru
     zpomaleném 4×, a na lince tahle knihovna zabírá 144 kB (36,1 kB
     po brotli) téhož potrubí, kterým se táhne mapa.json a main.js.
     Na telefonu je přitom mapa v základním pohledu SCHOVANÁ
     (.map-app.mv-seznam .map-holder{display:none}) — čekalo se tedy na
     něco, co nikdo nevidí.

     JAK TO TEĎ STOJÍ. `map` je zpočátku null a práce, která knihovnu
     potřebuje, se zapisuje do fronty přes azBudeMapa(). boot() doběhne
     celý, výpis se vykreslí, a teprve pak (nebo hned, je-li mapa na
     obrazovce vidět) se dotáhne knihovna: postavMapu() postaví mapu
     a frontu vysype V PŮVODNÍM POŘADÍ, takže mapa skončí ve stejném
     stavu, jako kdyby se všechno vykonalo rovnou.

     PROČ FRONTA A NE DRUHÁ FUNKCE. Mapové příkazy jsou rozházené mezi
     ř. 1000 a 8400 a pozdější čtou, co založily dřívější (značky se
     staví z PkTvar). Přesunout je někam dolů znamená přerovnat pořadí
     a rozbít uzávěry; fronta nechává každý příkaz na jeho místě
     a zachová i pořadí.

     BEZ KNIHOVNY SE NEMLČÍ. Když se nedotáhne, do rámu mapy přijde
     hláška (mapaNedojela() níž) — ale výpis zůstane, protože ten už
     na ní nestojí. Dřív zůstala prázdná stránka, na které nic
     nenapovídalo, co se stalo. */
  /* Práce, která potřebuje mapu. Je-li mapa hotová, provede se hned —
     tím je tahle cesta na stolním počítači a při každém dalším volání
     naprosto stejná jako dřív. */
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
        '<span>Zkuste stránku obnovit. Výpis nabídek pod mapou funguje i tak,' +
        ' a pozemky si můžete projít v přehledu podle krajů a okresů.</span>' +
        '<a class="btn-primary" href="pozemky-podle-okresu.html">Pozemky podle okresů</a>' +
      '</div>';
  }
  /* Start oddálený na celou ČR (přesné vyrovnání na data řeší fitAllCZ níže).
     zoomSnap 0.25: Leaflet smí přiblížit i „mezi" celé stupně. S celými stupni
     se republika do mapy nevešla o kousek, spadla o stupeň níž a plavala pak
     uprostřed prázdné plochy — polovina mapy nebyla k ničemu. */
  function postavMapu() {
    if (map || mapaVzdana || !mapEl) return;
    if (typeof L === 'undefined' || !L.map) { mapaNedojela(); return; }
    /* zoomSnap 0 = ŽÁDNÉ ZAOKROUHLOVÁNÍ PŘIBLÍŽENÍ (27. 12.).
       Se čtvrtstupňovým krokem Leaflet každé setView zaokrouhlil na
       nejbližší čtvrtinu — a to republiku na přehledu buď zmenšilo,
       nebo uřízlo: naměřeno na 1 280 px, že spočítané 7,427 se
       změnilo na 7,5 a země přetekla rámec o 13 px na každé straně.
       Kroky nepotřebujeme k ničemu: prstem se přibližuje plynule,
       tlačítka +/− mají vlastní zoomDelta a výřez si počítáme sami.
       Bez snapu sedne republika do rámce na pixel. */
    map = L.map(mapEl, { scrollWheelZoom: false, zoomControl: false, boxZoom: false,
      zoomSnap: 0, zoomDelta: 1 }).setView([49.82, 15.47], 7);
    // Úchyt na mapu pro automatické testy a ruční prohlédnutí v konzoli.
    // Web sám ho nikde nepoužívá — čte se jen zvenčí (poloha teček, přiblížení),
    // aby se dalo strojově ověřit, že se mapa chová, jak má.
    try { window.PK_MAPA = map; } catch (e) {}
    /* Fronta se vysype V POŘADÍ, v jakém se do ní zapisovalo. shift(),
       ne forEach: úkol smí přidat další úkol (setView() si po postavení
       mapy říká o srovnání rozměrů) a ten musí doběhnout taky. */
    while (mapaFronta.length) mapaFronta.shift()();
    /* DOHÁNÍ SE JEN TO, CO UTEKLO. Když mapa vznikne ještě BĚHEM boot()
       (knihovna už byla na světě — dnes k tomu nemá jak dojít, protože si
       ji stahuje tenhle kód sám, ale stačilo by ji vrátit do <script>),
       je zbytek boot() teprve před sebou a udělá to všechno sám: `map`
       už stojí, takže azBudeMapa() provádí rovnou. Dohánět v té chvíli
       znamená sáhnout na mapLocked a lastVis, které ještě nikdo
       nenastavil — naměřeno sabotáží (značka <script> zpátky v
       index.html): 0 karet ve výpisu a chyba v konzoli. */
    if (!bootDobehl) return;
    /* A DOHNAT TO, CO PŘI VYKRESLOVÁNÍ VÝPISU PADLO DO PRÁZDNA.
       Fronta na to nestačí: tyhle čtyři věci nevolá příkaz v boot(), ale
       renderList() (přímo nebo přes syncMarkers()) — a ten běžel dřív,
       než mapa byla. Každá z nich se dala zavolat znovu bez škody:
       setPan() jen přepíná, updateMapView() kreslí ze stavu,
       vykresliOkruhNaMape() má podpis (a ten se při prázdném běhu
       NEULOŽÍ, takže teď projde) a vykresliMistoNaMape() značku nejdřív
       odebere.
       Zjistilo se to měřením: `map` dostal sledovač, který hlásil každé
       sáhnutí, a tahle čtyři místa zbyla jako ta, kam se ve chvíli
       vykreslování výpisu sáhne, aniž by o tom fronta věděla. */
    setPan(!mapLocked);
    updateMapView();
    vykresliOkruhNaMape();
    vykresliMistoNaMape();
    try { window.PK_MAPA_HOTOVA = true; } catch (e) {}
  }
  /* DOTAŽENÍ KNIHOVNY. Adresa stojí v <meta name="pk-leaflet" data-src>,
     ne tady, aby jí scripts/orazitkuj-verze.mjs dalo razítko ?v= jako
     každému jinému odkazu; bez razítka by se po výměně knihovny
     vracejícím návštěvníkům servírovala stará.
     STYL JDE PŘED KNIHOVNOU a čeká se na něj: Leaflet si po startu měří
     rozměry dlaždic, a kdyby styl dorazil až po něm, byly by chvíli
     posunuté. Totéž už dělá js/pozemek.js — tohle je tentýž postup, ne
     druhý. Chyba stahování běh nezastaví: o tom, co se stane bez
     knihovny, rozhoduje mapaNedojela(). */
  function chciMapu() {
    if (map || mapaVzdana || mapaSeTaha) return;
    if (typeof L !== 'undefined' && L.map) { postavMapu(); return; }
    mapaSeTaha = true;
    var zn = document.querySelector('meta[name="pk-leaflet"]');
    var adresa = (zn && zn.getAttribute('data-src')) || 'vendor/leaflet/leaflet.js';
    /* STYL A KNIHOVNA SOUBĚŽNĚ, NE JEDNO PO DRUHÉM.
       Dřív se skript objednával teprve v `onload` toho stylu. Mapa tím
       čekala na celé jedno kolo po síti a navíc na to, až bude hlavní
       vlákno volné, aby tu obsluhu vůbec spustilo — a to je přesně ve
       chvíli, kdy se vykresluje výpis. Naměřeno na 1280 px (medián z pěti
       běhů): jak výpis zrychlil z 697 na 482 ms, žádost o leaflet.js se
       posunula z 435 na 482 ms, tedy o 47 ms POZDĚJI. Přistihla to
       scripts/test-vypis-bez-mapy.mjs, která hlídá, že se o knihovnu
       řekne dřív než o výpis — na monitoru je mapa polovina první
       obrazovky, takže ji výpis nemá předbíhat.
       Objednává se tedy obojí hned, a mapa se staví, až dojede OBOJÍ.
       Souběh je bezpečný: mapa vzniká až v `postavMapu()`, a to se volá
       teprve ve chvíli, kdy je styl i knihovna na místě — kdyby se mapa
       postavila bez stylu, Leaflet by si spočítal rozměry z neoblečených
       prvků. Chyba stylu se bere jako „styl je hotový": bez něj mapa
       vypadá špatně, ale pořád funguje, kdežto bez knihovny není. */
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
    /* PŘED NAŠE STYLY, NE NA KONEC HLAVIČKY — jinak se obrátí kaskáda.
       V index.html stál <link> na leaflet.css PŘED css/uvod.min.css, takže
       naše pravidla přebíjela Leaflet. Když se tenhle <link> přidal na
       konec hlavičky, vyhrál Leaflet: jeho `display:block`
       na .leaflet-marker-icon porazilo naše
       `.pk-shluk-obal{display:flex; align-items:center;…}` a číslo
       v odznaku shluku přestalo být vystředěné — sedlo si do levého
       horního kouta své 44px plochy, tedy o 8 px vedle.
       Naměřeno 22. 10.: vnitřní prvek 28×28 na souřadnicích obalu 44×44,
       a odznak se tím na mapě posunul o 8 px (v zeměpisu ~3 km) — dost na
       to, aby odznak z Karlovarského kraje vyšel za hranicí. Chytil to
       scripts/test-mapa.mjs, oddíl 1a. Na obrazovce by si toho nikdo
       nevšiml: číslo v kolečku vypadá vystředěně, i když není. */
    var prvniStyl = document.head.querySelector('link[rel="stylesheet"], style');
    if (prvniStyl) document.head.insertBefore(lk, prvniStyl);
    else document.head.appendChild(lk);
    knihovna();   // souběžně se stylem, viz poznámka výš
  }
  try { window.PK_CHCI_MAPU = chciMapu; } catch (e) {}
  /* JE MAPA VIDĚT? Pak se o knihovnu řekne HNED, ne až na konci boot().
     Na monitoru je mapa polovina první obrazovky a čekat s ní na dokončení
     výpisu by byla výměna jedné vady za druhou. Na telefonu je v základním
     pohledu schovaná (display:none), takže offsetParent vyjde null a
     knihovna se dotáhne teprve, až je výpis hotový — nebo až si člověk
     mapu přepne.
     Je to JEDNO čtení rozměru (tedy jedno vynucené rozvržení) na celý
     běh; měřeno v oddílu 48 docs/optimalizace.md, kde se řešilo, kolik
     jich tu je. */
  if (mapEl && mapEl.offsetParent !== null && mapEl.offsetHeight > 0) chciMapu();

  /* MAPA DOSTANE PŘI TAŽENÍ CELOU PLOCHU.
   *
   * Naměřeno na telefonu 390×844 v režimu mapy: mapa je vysoká 625 px, ale
   * 23,4 % její plochy překrývá rozhraní — pevná hlavička 9,9 %, legenda
   * 6,1 %, nástroje 5,2 % a nápověda kraje 2,3 %. Skoro čtvrtina. Přitom ve
   * chvíli, kdy člověk mapou táhne, nepotřebuje ani jedno z toho: dívá se,
   * kam jede.
   *
   * Zapne se to tedy při movestart a vypne při moveend. Schovává se POUZE
   * posunem a průhledností (transform a opacity) — žádná změna rozměrů:
   * kdyby se měnila výška mapy, musel by Leaflet přepočítat velikost
   * uprostřed tažení a gesto by sebou trhlo.
   *
   * ZPÁTKY SE TO VRACÍ VŽDYCKY. Kromě moveend i při dotyku na obrazovku,
   * při focusu z klávesnice a z pojistky po dvou vteřinách: schované
   * ovládání, které se nevrátí, je horší vada než ovládání, které zabírá
   * místo. Leaflet moveend za jistých okolností nepošle (přerušené gesto),
   * takže se na něj nespoléhá jako na jedinou cestu zpět.
   *
   * Kdo má v systému zapnuté omezení pohybu, dostane totéž bez přechodu
   * (řeší css/styles.css, ne tenhle kód). */
  (function schovejPriTazeni() {
    var korenEl = document.documentElement;
    var casovac = null;
    function zpet() {
      if (casovac) { clearTimeout(casovac); casovac = null; }
      korenEl.classList.remove('mapa-tazeni');
    }
    function tahne() {
      korenEl.classList.add('mapa-tazeni');
      /* Pojistka: kdyby moveend nedorazil, ovládání se vrátí samo. */
      if (casovac) clearTimeout(casovac);
      casovac = setTimeout(zpet, 2000);
    }
    azBudeMapa(function () {
      map.on('movestart', tahne);
      map.on('zoomstart', tahne);
      map.on('moveend', zpet);
      map.on('zoomend', zpet);
    });
    /* Klávesnice a dotyk mimo mapu musí ovládání vrátit okamžitě. */
    document.addEventListener('focusin', zpet, true);
    document.addEventListener('pointerdown', function (e) {
      if (!mapEl.contains(e.target)) zpet();
    }, true);
  }());
  // Tečky kreslíme přes CANVAS (jeden obraz místo tisíce HTML značek) → plynulé i s ~1000 pozemky na mobilu.
  // Vrstva teček je vizuálně nad kraji, ale klikání propouští dolů (pointer-events:none),
  // takže se dá vždy vybrat kraj pod ní. Klik na tečku řešíme ručně (map click + nejbližší bod).
  var dotsRenderer = null;
  azBudeMapa(function () {
  map.createPane('dotsPane');
  map.getPane('dotsPane').style.zIndex = 450; // nad overlayPane (kraje) = 400, pod popupy
  map.getPane('dotsPane').style.pointerEvents = 'none'; // canvas nechytá kliky → projdou na kraje
  dotsRenderer = L.canvas({ pane: 'dotsPane', padding: 0.5 });
  });

  // ---------------------------------------------------------------
  // TVARY NA MAPĚ
  // Druh příležitosti rozlišovala jedině barva. Zhruba každý dvanáctý
  // muž barvy rozlišuje jinak — a zrovna červená proti oranžové
  // (exekuce proti dražbě) je nejčastější případ, kdy dva body splynou.
  // Barva zůstává, ale nese ji TVAR: každý druh má vlastní, takže se
  // dá číst i na černobílém tisku a na slunci.
  // Je to zároveň jediná věc, podle které se tahle mapa pozná od jiné.
  //
  // Leaflet umí na plátno kreslit jen kolečka, takže si vykreslování
  // doplňujeme sami. Chytání kliknutí to nemění — to si mapa počítá
  // ručně podle vzdálenosti k nejbližšímu bodu.
  // ---------------------------------------------------------------
  /* TVARY JSOU PRYČ (26. 12., přání majitele: „dáme pryč ty tvary
     a necháme tam jen barvy"). Každý druh měl vlastní značku —
     kolečko, kosočtverec, trojúhelník, čtverec, kříž — a kreslily se
     ručně na plátno, protože Leaflet umí jen kolečka. Práci, kterou
     dělal tvar, teď nesou samy barvy, a ne odstínem, ale světlostí
     (viz --c-sale a spol. v css/styles.css). Zbyla jedna značka:
     kolečko, které Leaflet nakreslí sám. */
  try { window.PK_TVARY = { sale: 'kruh', drazba: 'kruh', exekuce: 'kruh',
    obec: 'kruh', majitel: 'kruh' }; } catch (e) {}
  var PkTvar = null;   // jedna značka = kolečko, kreslí ho Leaflet sám
  /* OVLÁDÁNÍ ZOOMU +/− JEN TAM, KDE NENÍ PRST.
     Komentář tu léta tvrdil „jen na počítačích … umístěno vlevo" —
     a lhal dvakrát: přidávalo se to vždycky a sedělo to vpravo dole
     (css/styles.css: `margin:0 12px 80px 0`). Důsledek je na snímku,
     který poslal majitel: na telefonu obsazené VŠECHNY ČTYŘI ROHY
     mapy — „Klepněte na kraj" vlevo nahoře, tři tlačítka vpravo
     nahoře, +/− vpravo dole, zdroj dlaždic vlevo dole. Přitom na
     dotykové mapě se přibližuje prsty a +/− tam nikdo nemačká.
     Teď se řídí UKAZOVÁTKEM, ne šířkou okna (pravidlo z CLAUDE.md):
     hrubý ukazatel = prst = bez tlačítek. Na počítači zůstávají,
     protože tam kolečko myši mapu záměrně nepřibližuje
     (scrollWheelZoom:false, ať stránka pod kurzorem neuskakuje). */
  azBudeMapa(function () {
    if (map.attributionControl) {
      map.attributionControl.setPosition('bottomleft'); // ať se nekryje s tlačítky
      /* 27. 12.: JEN ZDROJ DAT, ŽÁDNÁ REKLAMA NA KNIHOVNU. Leaflet si
         do patičky psal „Leaflet | © OpenStreetMap" a k tomu ukrajinskou
         vlajku — na čistém přehledu („má to být čisté") je to vedle
         jmen měst druhý nejnápadnější text na obrazovce a ani jedno
         z toho není náš obsah. Uvedení OpenStreetMap je povinné
         a zůstává; odkaz na knihovnu povinný není. */
      map.attributionControl.setPrefix('');
    }
    var prst = false;
    try { prst = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    if (!prst) L.control.zoom({ position: 'bottomright', zoomInTitle: 'Přiblížit', zoomOutTitle: 'Oddálit' }).addTo(map);
  });
  // Podklad: OpenStreetMap (zdarma, bez API klíče). CARTO začal vyžadovat klíč
  // (dlaždice ukazovaly „API KEY REQUIRED"). Jemný filtr (viz .pk-basemap v CSS)
  // udrží čistý světlý vzhled; barevné tečky pozemků jsou v jiné vrstvě, filtr je nezmění.
  /* PODKLAD SE DÁ PŘEPNOUT NA LETECKÝ. Na detailu pozemku to jde
     odjakživa (a je tam letecký dokonce výchozí), na hlavní mapě ne —
     takže kdo chtěl vidět, jestli u pozemku vede cesta nebo je tam les,
     musel nejdřív otevřít konkrétní nabídku. Přitom právě na přehledu
     se rozhoduje, kterou vůbec otevřít.
     Definice podkladů se NEOPISUJÍ: berou se z js/snimek.js, kde už
     jsou kvůli detailu. Dvě kopie adres dlaždic by se rozešly stejně
     jako všechno ostatní, co se tu kdy zdvojilo.
     Výchozí zůstává základní mapa, a schválně: na pohledu přes celou
     republiku je letecký snímek jen hnědozelená kaše, ve které tečky
     nabídek zaniknou. Letecký dává smysl až po přiblížení, a tam si ho
     člověk zapne. */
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
  var podkladId = 'zakladni';
  /* DLAŽDICE NA PŘEHLEDU REPUBLIKY NESVÍTÍ (27. 12.).
     Po zrušení krajských odznaků zbyl na přehledu jediný text —
     a byl cizí: OpenStreetMap si při tomhle přiblížení sám vypisuje
     „Ústecký kraj", „Liberecký kraj", „Moravskoslezský kraj", tedy
     přesně to, co majitel zakázal („nechci tam nápisy krajů, má to
     být čisté"), a k tomu Lipsko, Vídeň a Bratislavu za hranicí.
     Přehled republiky proto dlaždice nemá: je to plochá kresba —
     tvar země, hranice krajů a jejich sytost podle počtu nabídek.
     Jakmile si člověk vybere kraj, dlaždice se vrátí, protože od té
     chvíle jde o to, KDE nabídka leží: ulice, řeka, les, cesta.
     Vedlejší zisk je rychlost: přehled nestahuje ani jednu dlaždici
     z cizího serveru, takže se otevře okamžitě a neškube sebou. Na
     leteckém snímku se nic neschovává — ten si člověk zapnul sám. */
  function ladPodklad(prehled) {
    if (!map || !podkladVrstva) return;
    var schovat = prehled && podkladId === 'zakladni';
    if (schovat) { if (map.hasLayer(podkladVrstva)) map.removeLayer(podkladVrstva); }
    else if (!map.hasLayer(podkladVrstva)) { podkladVrstva.addTo(map); podkladVrstva.bringToBack(); }
  }
  function nastavPodklad(id, ulozit) {
    var def = podkladDef(id);
    /* Dlaždice potřebují mapu; přepínač nad mapou ne (je to obyčejný
       DOM a localStorage), takže ten se nastaví hned a vrstva do fronty. */
    azBudeMapa(function () {
    if (podkladVrstva) map.removeLayer(podkladVrstva);
    /* Filtr .pk-basemap stahuje barevnost ZÁKLADNÍ mapy do palety webu.
       Na leteckém snímku nemá co dělat: ten filtr by z fotografie udělal
       vybledlou šeď a nebylo by poznat les od pole — tedy právě to,
       kvůli čemu si člověk letecký zapíná. */
    /* OSTRÉ DLAŽDICE JEN NA LETECKÉ. Na telefonu s trojnásobnou hustotou
       pixelů se dlaždice 256 px jen roztáhne, takže podklad je měkký.
       detectRetina si proto řekne o dlaždice o jeden stupeň hlouběji
       a vykreslí je na poloviční stranu — změřeno na šachovnici v hustotě
       mapového detailu: hranová energie 14,8 → 29,5, tedy přesně dvojnásobek.
       Stojí to ale ČTYŘNÁSOBEK stažených dlaždic (6 → 24 na obrazovku),
       a to je cizí server, ne náš. Základní mapa jede z veřejných dlaždic
       OpenStreetMap, které na takový provoz nejsou, a je navíc odbarvená
       na 92 % — jemný detail v ní stejně nikdo nehledá. Letecký snímek je
       přesný opak: zapíná si ho ten, kdo chce vidět, co na pozemku roste
       a kudy se k němu jede. Tam se ty dlaždice vyplatí.
       maxNativeZoom drží hloubku, pro kterou dlaždice existují; za ní
       Leaflet poslední úroveň zvětší, místo aby si říkal o prázdno. */
    var ostre = def.id !== 'zakladni';
    podkladId = def.id;
    podkladVrstva = L.tileLayer(def.url, {
      attribution: def.uvedeni, subdomains: 'abc', maxZoom: def.max || 19,
      detectRetina: ostre, maxNativeZoom: def.max || 19,
      /* DLAŽDICE SE NEHONÍ BĚHEM ZOOMU (27. 12.). Po odlehčení našich
         vlastních výpočtů zbyla nejdražší položka Leafletu samotnému:
         _updateLevels, tedy stavba a úklid vrstev dlaždic, 99 ms na
         čtyři přiblížení. Leaflet totiž ve výchozím stavu načítá
         a zahazuje dlaždice i uprostřed animace a drží v záloze dva
         prstence kolem výřezu.
         updateWhenZooming:false — během animace se nic nenačítá, až
         když se mapa zastaví; keepBuffer:1 — jeden prstenec v záloze
         místo dvou (pětina dlaždic navíc místo poloviny). Na pomalém
         telefonu je to právě ten rozdíl mezi „plynule" a „skáče to". */
      updateWhenZooming: false, keepBuffer: 1,
      className: def.id === 'zakladni' ? 'pk-basemap' : 'pk-basemap-foto'
    }).addTo(map);
    podkladVrstva.bringToBack();
    ladPodklad(typeof dotsLocked === 'undefined' ? true : dotsLocked);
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
  /* Jedno místo, kde se výchozí podklad určuje. Dřív tu stálo
     zvoleny = 'zakladni' a hned pod tím totéž znovu uvnitř try —
     první přiřazení bylo mrtvé a při zkoušce sabotáže se ukázalo, jak
     je taková zdvojená hodnota zrádná: změna se zdála provedená
     a neudělala nic. */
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
  // Lehké ovládání: mapa je hned použitelná (body klikací, stránka přes ni
  // normálně scrolluje). Tlačítko zapne režim posouvání/přibližování mapy.
  var mapLocked = true;
  var lockBtn = document.getElementById('map-lock');
  // Mapa je „zamčená" na přehledu (stránka přes ni normálně roluje prstem). Jakmile
  // člověk klepne na kraj (na republiku), sama se odemkne a jde s ní volně hýbat.
  // Když je odemčená, dole se ukáže tlačítko „Zamknout mapu" (jen zamkne, ať jde
  // zase rolovat stránkou). „Celá ČR" nahoře vrátí přehled a taky zamkne.
  function setPan(on) {
    mapLocked = !on;
    // touchZoom (pinch dvěma prsty) NECHÁVÁME zapnutý pořád — aby dva prsty
    // přiblížily MAPU, ne celou stránku (na iOS jinak pinch zoomuje celý web).
    var fns = ['dragging', 'scrollWheelZoom', 'doubleClickZoom', 'keyboard'];
    /* Bez mapy se nastaví jen touch-action a tlačítko. Zámek si postavMapu()
       dožene sám (setPan(!mapLocked) po vysypání fronty) — do fronty to
       nepatří: setPan() se volá i z obsluh a fronta by se jimi plnila. */
    if (map) {
      fns.forEach(function (f) { if (map[f]) map[f][on ? 'enable' : 'disable'](); });
      if (map.touchZoom) map.touchZoom.enable();
    }
    // touch-action: zamčeno → stránka jde svisle scrollovat prstem, ale pinch
    //   chytne mapa (prohlížeč nezoomuje web); puštěno → mapou jde volně hýbat.
    mapEl.style.touchAction = on ? 'none' : 'pan-y';
    if (lockBtn) lockBtn.hidden = !on; // tlačítko „Zamknout mapu" jen když je odemčeno
    if (on) setTimeout(function () { if (map) map.invalidateSize(); }, 60);
  }
  setPan(false);
  /* PRVNÍ DOTEK MAPU JEN PROBUDÍ. Mapa se načítá zamčená schválně: přes
     zamčenou mapu jde stránku rolovat prstem, což je na telefonu to první,
     co člověk dělá. Jenže zamčená mapa uměla na klepnutí jedinou věc —
     vybrat kraj — a ta skočí z přehledu rovnou na kraj. Naměřeno na
     telefonu 390×844: první klepnutí doprostřed mapy posunulo střed
     a zvedlo přiblížení ze 6 na 8, druhé z 8 na 11. Mapa tedy člověku
     pod prstem utíkala dřív, než s ní vůbec mohl hýbat.
     Teď dělá první dotek to, co dělá na velkých mapách: probudí ji.
     Odemkne posouvání, přiblížení i dvojklik a tím skončí — nevybere
     kraj ani neotevře pozemek. Druhé klepnutí už vybírá, jak vybíralo.
     Rozdělit „zapnout mapu" a „vybrat na mapě" je celý ten rozdíl mezi
     „blbě reaguje na první klik" a klidnou mapou. */
  /* JEN NA DOTYKU. Zámek je tu kvůli prstu: přes zamčenou mapu jde rolovat
     stránkou, a právě proto uměla zamčená mapa na klepnutí jedinou věc —
     skočit na kraj. Myš ten problém nemá: kolečko mapa nebere
     (scrollWheelZoom:false), takže stránka přes ni roluje tak jako tak
     a tažením myší se čeká, že se mapa posune. Brát na počítači první
     klik jako „probuzení" by znamenalo jen klik navíc za nic. */
  var dotykoveOvladani = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function probudMapu() {
    if (!dotykoveOvladani || !mapLocked) return false;
    setPan(true);
    return true;
  }
  if (lockBtn) lockBtn.addEventListener('click', function () { setPan(false); }); // jen zamkne (výběr kraje zůstává)
  // Tlačítko „Celá ČR" — vrátí pohled nad celou mapu a zruší výběr kraje (místo +/− ovládání zoomu).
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
  /* Výběr pozemku byl na kupujícího moc hrubý: cena celkem, výměra, druh.
     Jenže pozemky se srovnávají CENOU ZA METR (deset hektarů za milion je
     něco úplně jiného než deset arů za milion) a hledají se v konkrétním
     kraji — a to tu nešlo jinak než klikáním do mapy. A hlavně: web umí
     spočítat, co je pod obvyklou cenou v okolí, ale nešlo podle toho
     filtrovat, i když je to jediné, co tu jinde nenajdete. */
  /* Cena i výměra byly jen jedním směrem: „cena DO" a „výměra OD". Nešlo
     tedy říct „od 200 do 500 tisíc" ani „do jednoho hektaru" — a nabízené
     stupně navíc začínaly na sto tisících, přestože čtvrtina nabídek je
     levnější. Teď jsou to dvě políčka (od–do) s volným číslem, takže si
     člověk může zadat cokoli, a k tomu pár rychlých voleb pro ty časté. */
  var cenaOdEl = document.getElementById('map-cena-od');
  var areaDoEl = document.getElementById('map-area-do');
  var minPrice = 0, maxArea = 0;
  var perm2El = document.getElementById('map-perm2');
  var levneEl = document.getElementById('map-levne');
  var zlevneneEl = document.getElementById('map-zlevnene');
  var maxPerM2 = 0;
  /* KRAJ UŽ NEMÁ VLASTNÍ ROZBALOVÁTKO. Z recenze panelu: kraj je moc hrubé
     síto a zabíral místo, které patří našeptávači na obec a okres (hlídá
     test-uvod — #map-kraj nesmí existovat). Odsud zmizela i jeho obsluha:
     plnila nabídku a věšela posluchač na prvek, který v žádné z 2 163
     stránek není, takže nikdy neproběhla.
     Proměnná ale zůstává, a není mrtvá. Uložený filtr si kraj pořád může
     nést z doby, kdy rozbalovátko existovalo (ukládá se pod klíčem
     pk_filtr_v1 a obnovFiltr ho dosadí zpátky). Čte ji proto visible()
     i seznam aktivních omezení — a ten je zároveň jediná cesta ven:
     odstranitelný štítek „kraj". Živý výběr kraje dnes drží selectedKraj
     (klepnutí do mapy) a d.kraj (rychlý výběr). */
  var krajFiltr = 'all';
  var levneOnly = false;
  /* Jen nabídky, u kterých cena prokazatelně spadla. Pozná se to přes
     js/zlevneni.js, tedy tím samým pravidlem, které píše odznak na
     kartě — včetně obou mezí (pod 3 % šum, nad 50 % podezřelé). Jinak
     by filtr pustil dál i to, o čem karta mlčí. */
  var zlevneneOnly = false;
  function zlevnila(d) {
    var Z = window.PKZlevneni;
    var z = Z ? Z.zmena(d) : null;
    return !!(z && z.dolu && !z.podezrela);
  }
  var activeType = 'all';
  /* VÍC DRUHŮ NARÁZ. Dřív to byl jeden řetězec ('all' nebo jedna
     skupina) — kdo hledal stavební i zahradu, musel dvakrát. Prázdné
     pole znamená „všechny". */
  var druhVybrane = [];
  function druhVyhovuje(d) {
    if (!druhVybrane.length) return true;
    for (var i = 0; i < druhVybrane.length; i++) if (druhSedi(d.druh, druhVybrane[i])) return true;
    return false;
  }
  function druhPopis() { return druhVybrane.join(', '); }
  /* ---- TYP NEMOVITOSTI (kategorie) --------------------------------
     Tatáž mechanika jako u druhu pozemku: prázdné pole znamená
     „všechny", víc kategorií se sčítá. Co se vybírá, jsou KLÍČE
     (pozemek, dum, byt…), ne jména pro oči — jména se skloňují a mění,
     klíč je to, co leží v datech a v uloženém filtru.
     Nabídka bez `kat` je pozemek; rozhoduje o tom jediné místo
     (PKKategorie.klic), aby se to nemuselo opisovat tady. */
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
  var minArea = 0;         // filtr minimální výměry (m²)
  var urgentOnly = false;  // filtr: jen dražby/exekuce končící brzy (viz DNI_KONCI)
  var searchTerm = '';
  var searchToks = [];   // hledaný text po slovech (viz js/hledani.js)
  /* Místo VYBRANÉ z našeptávače. Není to text, je to přesná podmínka.
     Dokud se z návrhu dělal jen text do políčka, „celý okres Most"
     znamenalo „kdekoli se vyskytne slovo most" — a výpis pak obsahoval
     Mosty u Jablunkova (okres Frýdek-Místek, přes 400 km daleko),
     Dlouhý Most (Liberec) i Kněžmost (Mladá Boleslav). Ze šesti nabídek
     byly v okrese Most tři.
     Napsaný text zůstává napsaný text a hledá se volně dál — zúží se jen
     to, na co člověk ukázal prstem. */
  var mistoFiltr = null;   // {typ:'okres', okres} | {typ:'obec', place, okres}
  /* HOTOVÝ NÁZEV NENÍ ZAČÁTEK.
     Kdo napíše „Most", myslí Most — ne všechno, co tím slovem začíná.
     Dokud se každé slovo bralo jen jako začátek, vracel dotaz „Most"
     pět nabídek: tři z okresu Most, k tomu Mosty u Jablunkova (okres
     Frýdek-Místek) a Dlouhý Most (Liberec). Hledání podle začátku má
     smysl, dokud člověk píše („zdic" → Zdice); jakmile ale napíše celý
     název, který v nabídce opravdu je, je to volba, ne rozepsané slovo.
     Podobné názvy se proto odloží stranou — ne zahodí: je nad výpisem
     napsané, kolik jich je, a jedním klepnutím se přidají zpět. */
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
  /* Vrátí dotaz, pokud je CELÝ přesným názvem obce nebo okresu.

     ZAPAMATUJE SI VÝSLEDEK, a není to předčasná chytrost: volá se to
     z filtru PRO KAŽDOU NABÍDKU (viz okPresne níž), jenže odpověď
     závisí jen na dotazu — pro celé vykreslení je to konstanta.
     Naměřeno na telefonu 390 px: při načtení bez jediného doteku
     23 366 volání HL.norm (18,8 ms), po napsání „benesov" 200 569
     volání (108,4 ms). Je to táž úvaha, jakou má o kus výš znamaJmena()
     a v js/klic.js pkey.
     Klíč nese i délku dat: po dotažení nových nabídek se seznam známých
     jmen přepočítá a stará odpověď by mohla lhát. */
  var _pnKlic = null, _pnHod = null;
  function presnyNazev() {
    var klic = searchTerm + '\u0000' + DATA.length;
    if (_pnKlic === klic) return _pnHod;
    var q = HL.norm(searchTerm);
    _pnHod = (q && znamaJmena()[q]) ? q : null;
    _pnKlic = klic;
    return _pnHod;
  }
  /* NORMALIZOVANÉ JMÉNO SE SCHOVÁ K ZÁZNAMU. Obec ani okres se u nabídky
     nemění, ale jePresna() a sediMisto() je normalizovaly PRO KAŽDOU
     NABÍDKU při KAŽDÉM vykreslení. Naměřeno na telefonu 390 px po
     napsání „benesov": 46 712 volání HL.norm z jePresna.
     Vlastnost je neviditelná pro Object.keys i JSON.stringify — týž
     postup jako __pk v js/klic.js, aby se nepřimíchala do dat.
     Platí to proto, že HL se bere jednou při startu a už se nemění
     (js/min/hledani.js je na úvodní stránce značkou <script>). Kdyby se
     ten modul jednou odkládal, musel by klíč nést i to, čí normalizace
     hodnotu spočítala.
     A jméno se po zapamatování už nemění: jediné místo, které d.place
     přepisuje, je PKCisteni.pozemky() — a to běží PŘED voláním boot(),
     tedy dřív, než se tahle hodnota vůbec poprvé spočítá. */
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
  /* Co web z napsané věty pochopil jako filtr (js/dotaz.js). Je to VRSTVA
     NAD ručními ovládátky, ne jejich přepis: kdo smaže text, zůstanou mu
     filtry, které si naklikal, a naopak. Každá pochopená část má pod
     políčkem odznak, který jde zrušit — nic se neděje potají. */
  var dotazFiltr = { druh: null, typ: null, site: [], jenCelek: false,
    cenaOd: null, cenaDo: null, plochaOd: null, plochaDo: null, casti: [] };
  /* Střed okruhu z věty („do 30 km od Brna"). Je to vlastní stav, ne
     součást dotazFiltr: ten nese jen to, co se dá vyčíst z VĚTY, zatímco
     tohle je výsledek hledání místa v datech — a může se nepovést.
     Když se místo nenajde, okruh se NEPOUŽIJE: vybrat podle okruhu kolem
     neznámého bodu by znamenalo ukázat náhodný výřez republiky. */
  var okruhStred = null;
  /* Co je u pozemku zavedené (elektřina, voda…) a jestli chceme jen celé
     pozemky, ne podíly. Vyčteno z popisů inzerátů — viz js/vybaveni.js. */
  var zadaneVybaveni = [];   // klíče, které musí pozemek mít
  var jenCelek = false;      // skrýt to, co je v popisu označené jako podíl
  /* POZOR na pořadí. Tyhle dvě proměnné se plní v postavVybaveni(), které
     se volá hned po sestavení filtrů — tedy o dva tisíce řádků VÝŠ, než
     kde ta funkce v souboru stojí. Deklarace „var" se sice vytáhne nahoru,
     ale přiřazení ne, takže dole by v tu chvíli bylo undefined. Naletěl
     jsem na to v jedné relaci třikrát (vybaveniEl, tohle pole a kdysi
     i seznam posuvníků),
     pokaždé to spadlo až v prohlížeči na „reading 'push'". */
  var vybaveniEl = null;
  var VYBAVENI_PILULKY = [];
  /* Kdyby se js/hledani.js nenačetl (síť odpadla uprostřed načítání),
     hledá se postaru jedním podřetězcem: hůř, ale hledá. Výpis se kvůli
     chybějícímu souboru nesmí přestat vykreslovat. */
  var HL = window.PKHledani || {
    norm: function (s) { return String(s == null ? '' : s).toLowerCase().trim(); },
    tokeny: function (q) { var n = this.norm(q); return n ? [n] : []; },
    /* I nouzová varianta hledá od ZAČÁTKU slova, ne kdekoli uvnitř —
       jinak by „most" našlo Kněžmost. Chyba, kvůli které se sem
       propadne, nemá vracet špatné výsledky; má vracet horší. */
    vyhovuje: function (d, t) {
      if (!t.length) return true;
      var s = ' ' + (d.place + ' ' + d.okres + ' ' + (d.parcel || '')).toLowerCase();
      return s.indexOf(' ' + t[0]) !== -1;
    },
  };
  /* Text z políčka i z odkazu ?q= musí projít jedním místem, aby se
     slova rozpadla vždycky stejně. */
  function nastavHledani(v) {
    var syrovy = String(v == null ? '' : v).trim();
    if (window.PKDotaz) {
      var r = window.PKDotaz.rozeber(syrovy);
      dotazFiltr = r;
      searchTerm = r.text;            // na obec zbyde jen to, co web nepochopil
      okruhStred = null;
      if (r.okruh && r.okruhMisto && window.PKOkruh) {
        okruhStred = window.PKOkruh.stred(DATA, r.okruhMisto);
        /* Do odznaku se název dopisuje TEPRVE TADY, až je místo opravdu
           najdené — parser v něm nechal jen „do 30 km". Kdyby se psal
           dřív, odznak by tvrdil „od Brna" i u věty, u které web žádné
           Brno nenašel a nic podle něj nevybral. */
        /* NÁZEV SE PŘIPÍŠE V ZÁVORCE, NE ZA „od". Místo se najde v prvním
           pádě („Brno"), ale věta „do 30 km od Brno" je špatně česky —
           a druhý pád se u českých jmen míst neodvodí pravidlem
           (Brno→Brna, Plzeň→Plzně, Česká Lípa→České Lípy). Závorka
           stejně říká to podstatné: tohle web z věty pochopil. */
        for (var ci0 = 0; ci0 < (r.casti || []).length; ci0++) {
          if (r.casti[ci0].druh !== 'okruh') continue;
          if (okruhStred) r.casti[ci0].popis += ' (' + okruhStred.nazev + ')';
          break;
        }
        /* Místo se nenašlo → zbytek věty ať se aspoň zkusí jako obec,
           jinak by se slova tiše spolkla a výpis by zůstal nedotčený. */
        if (!okruhStred) searchTerm = r.okruhMisto;
      }
    } else {
      dotazFiltr = { druh: null, typ: null, kraj: null, site: [], nejakeSite: false,
        jenCelek: false, levne: false, zaMetrOd: null, zaMetrDo: null,
        cenaOd: null, cenaDo: null, plochaOd: null, plochaDo: null, casti: [] };
      searchTerm = syrovy;
    }
    searchToks = HL.tokeny(searchTerm);
    /* Jakmile člověk text změní, přestává platit i to, na co předtím
       ukázal — jinak by mu zůstal viset filtr, který v políčku nevidí.
       Totéž platí pro rozšíření na podobné názvy: patří k jednomu
       dotazu, ne k celé návštěvě. */
    mistoFiltr = null;
    ukazPodobne = false;
    /* Nový dotaz = nový výpis. Kdyby zůstalo rozbalení z předchozího
       hledání, vysypalo by se na člověka devadesát šest karet něčeho
       jiného, než si právě napsal. */
    stranka = 0;   // jiný výběr = zpátky na první stranu
    /* Křížek v poli se přepíná TADY, ne u psaní. Text se do pole
       dostane šesti cestami (psaní, našeptávač, obnovený filtr po
       návratu, adresa s ?q=, oprava překlepu, zrušení odznaku)
       a každá z nich volá tuhle funkci. Kdyby se přepínal u psaní,
       zůstal by po vybrání obce z našeptávače schovaný. */
    prepniHledaniX();
  }
  var favOnly = false;
  var ukazSkryte = false;   // „Zobrazit skryté" — dočasně, neukládá se
  /* Dražba po termínu už není příležitost — dražit se nedá. Zdroj ji ale
     drží jako „Uveřejněno", dokud ji nezpracuje, a mezi dvěma běhy robota
     (6 h) termín projít může. Nedalo se poznat, jestli takový záznam
     zmizí, nebo zůstane viset: seznam ho jen odsunul dolů a odznak
     „proběhlo" si člověk musel najít sám. Teď se z výpisu, z mapy
     i z počtů vyřadí — a nad seznamem je napsané, kolik jich je a že
     se dají zobrazit. */
  var ukazProsle = false;
  var vybiramMisto = false; // čeká se na klepnutí do mapy, kterým se určí „moje místo"
  var markers = [];

  /* ---------- Paměť prohlížeče: návštěva, skryté, filtr ----------
   * Všechno tohle jde udělat bez účtu a bez serveru — a tím pádem i bez
   * toho, aby se kdokoli musel registrovat. Drží se to v localStorage,
   * neodesílá se nic. Když prohlížeč úložiště nedá (anonymní okno,
   * zakázané cookies), všechno se prostě chová jako při první návštěvě;
   * nic se nesmí rozbít.
   * ---------------------------------------------------------------- */
  function ctiUloz(klic, zaloha) {
    try { var v = localStorage.getItem(klic); return v == null ? zaloha : JSON.parse(v); }
    catch (e) { return zaloha; }
  }
  /* ZÁPIS, KTERÝ SE NEPOVEDE, SE MUSÍ PŘIZNAT. Dřív tu stálo
     `catch (e) {}` — tedy při plné paměti prohlížeče se tiše nestalo
     nic, zatímco tlačítko se přepnulo do stavu „uloženo". Člověk by
     o svoje pozemky přišel a nepoznal to. Vrací se proto, jestli zápis
     prošel; kdo ukládá něco, co si člověk schválně schoval, se podle
     toho zařídí. (Totéž už dělají poznámky — js/poznamky.js.) */
  function zapisUloz(klic, hodnota) {
    try { localStorage.setItem(klic, JSON.stringify(hodnota)); return true; }
    catch (e) { return false; }
  }

  /* „Nové od minulé návštěvy". Co tuhle funkci drží, je POŘADÍ: datum se
   * přečte do proměnné hned na začátku a teprve pak se smí přepsat.
   * Kdyby se zapsalo dřív, porovnávalo by se s dneškem a nové by nebylo
   * nikdy nic. (Ověřeno sabotáží — prohození těch dvou řádků shodí tři
   * kontroly v scripts/test-pamet.mjs.)
   * Odložení zápisu o 1,2 s má menší roli: když se stránka cestou rozbije,
   * návštěva se nezapíše a člověk o přehled nepřijde. */
  var NAVSTEVA_KLIC = 'pk_navsteva_v1';
  var minulaNavsteva = ctiUloz(NAVSTEVA_KLIC, null);

  /* DÁVKY TÉHOŽ DNE. Návštěva se pamatuje jako DEN a first_seen je taky
   * jen den — jenže robot přiváží nabídky čtyřikrát denně (plán běhu je
   * v .github/workflows/update-data.yml, každých šest hodin). Porovnání
   * dnů proto tiše zahazovalo všechno, co přišlo v den poslední návštěvy
   * až po ní: „first_seen > minulaNavsteva" je u téhož dne nepravda dnes
   * i navždy potom.
   * Naměřeno v prohlížeči: ráno přijde pozemek a odznak „Nové" dostane;
   * odpolední dávka téhož dne ho nedostane ani odpoledne, ani zítra, ani
   * nikdy. Při čtyřech dávkách denně a návštěvě v náhodnou hodinu je to
   * průměrně 1,5 dávky ze 4, tedy 37 % přírůstku, o kterém se člověk
   * nedozví. Zrovna odznak „Nové" je přitom to, co ho vrací zpátky.
   *
   * Doplní se to pamětí, ne přesnějším časem v datech: ke každé nabídce
   * přidat čas by stálo 77 kB surově (+3,2 kB gzip, +4 %) v souboru, který
   * se stahuje na úvodní stránce — kdežto tady stačí si u dne návštěvy
   * zapamatovat, CO z toho dne už v prohlížeči bylo. Co z téhož dne
   * v seznamu ještě nebylo, je nové.
   *
   * Strop je tam kvůli prvnímu naplnění databáze: 19. 9. přišlo 1 755
   * nabídek najednou (běžný den 4–73), a to je 67 kB do localStorage.
   * Nad strop se uloží jen „ten den byl vidět celý" — tedy přesně to, co
   * web dělal dřív. Takový den je stejně celý nový a rozlišovat v něm
   * dávky nemá co zachránit. */
  var VIDENO_KLIC = 'pk_videno_den_v1';
  var VIDENO_STROP = 500;
  var videnoMap = {};
  /* Když záznam pro den poslední návštěvy chybí (první návštěva po téhle
     změně, jiný prohlížeč, vyčištěné úložiště), platí „bylo vidět všechno".
     O tom dni nic nevíme, a tvrdit „nové" o něčem, co člověk možná viděl,
     by odznak znehodnotilo. Stojí to jednu dávku jednoho dne, jednou —
     tedy přesně to, co web dělal doteď pořád. */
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
    // Dávka z dne poslední návštěvy, která tu tehdy ještě nebyla.
    return d.first_seen === minulaNavsteva && !videnoVse && !PKKlic.jeMezi(videnoMap, d);
  }
  function pocetNovych() {
    var n = 0;
    for (var i = 0; i < DATA.length; i++) if (jeNovy(DATA[i])) n++;
    return n;
  }

  /* „Moje místo" — hlídání okolí vlastního pozemku.
   *
   * Kdo má dům, zajímá ho ze všeho nejvíc sousední pozemek. Web si proto
   * zapamatuje jedno místo a při každé návštěvě spočítá, co v jeho okolí
   * od minule přibylo.
   *
   * Schválně to NEBĚŽÍ přes účet a server. Zeměpisné hlídání by v databázi
   * chtělo nové sloupce (save_search má dnes jen okres, druh, cenu a výměru)
   * a migraci, kterou nemám jak nasadit ani ověřit. Tohle je celé
   * v prohlížeči, funguje bez registrace a dá se to otestovat — a až
   * jednou bude hlídání i na serveru, uložené místo se dá převzít.
   *
   * Souřadnice jsou jediný osobní údaj, který tu vzniká, a neopouští
   * prohlížeč — neposílá se na server ani do žádné služby. */
  var MISTO_KLIC = 'pk_misto_v1';
  var mojeMisto = ctiUloz(MISTO_KLIC, null);
  /* Okolí je „zapnuté" jen tehdy, když si ho člověk vědomě nastavil a nechal
     zapnuté. Uložené místo samo o sobě seznam neomezuje — kdo se vrátí na
     web, má vidět celou republiku a u toho poznámku, co mu v okolí přibylo. */
  var okoliZap = false;
  function okoliAktivni() {
    return !!(okoliZap && mojeMisto && isFinite(mojeMisto.lat) && isFinite(mojeMisto.lng));
  }
  /* Název místa podle nejbližší nabídky v datech. „Hlídáme Křinec a okolí"
     řekne víc než „okolí vašeho místa" a hlavně je na tom poznat, že to
     sedlo tam, kam člověk klepl. Vlastní databázi obcí nemáme a stahovat ji
     odjinud by znamenalo posílat souřadnice člověka ven. */
  function najdiNazevMista(lat, lng) {
    var nej = null, nejKm = Infinity;
    for (var i = 0; i < DATA.length; i++) {
      var km = kmOd({ lat: lat, lng: lng }, DATA[i]);
      if (km < nejKm) { nejKm = km; nej = DATA[i]; }
    }
    return (nej && nejKm <= 25) ? nej.place : null;
  }
  /* VRACÍ, JESTLI SE TO OPRAVDU ULOŽILO. Pruh nad seznamem pak hlásí
     „Hlídané místo: Křinec · okolí do 10 km" — tedy slib, že se k tomu
     web po návratu vrátí. Na plné schránce prohlížeče se zápis nepovedl
     a nikdo to neřekl: místo fungovalo do zavření karty a pak zmizelo.
     V paměti se přitom nechává schválně (na rozdíl od oblíbených):
     okolí si člověk právě naklikal na mapě a vzít mu ho zpátky by bylo
     horší než říct, že to nepřežije zavření karty. */
  function ulozMisto(m) {
    mojeMisto = m;
    if (!m) { try { localStorage.removeItem(MISTO_KLIC); } catch (e) {} return true; }
    return zapisUloz(MISTO_KLIC, m);
  }
  /* Jednou dost. Kdo posouvá okruh, nemá dostat tutéž hlášku u každého
     kroku posuvníku. */
  var mistoNeulozenoReceno = false;
  function hlasNeulozeneMisto(co) {
    if (mistoNeulozenoReceno) return;
    mistoNeulozenoReceno = true;
    showToast(co + ' se nepovedlo uložit — po zavření karty se zapomene');
  }
  /* Vzdálenost je v js/okruh.js — tentýž výpočet potřebuje okolí místa,
     okruh z věty i řazení podle blízkosti, a kopie se rozcházejí. */
  function kmOd(a, d) {
    return (window.PKOkruh && window.PKOkruh.km) ? window.PKOkruh.km(a, d) : Infinity;
  }

  /* Skryté pozemky — „tenhle mě nezajímá". Kdo prochází dvě stě nabídek,
   * potřebuje odškrtávat, co už viděl. */
  var SKRYTE_KLIC = 'pk_skryte_v1';
  /* Klíč uloženého filtru stojí nahoře u ostatních, ne až u obnovFiltr()
     o šest tisíc řádků níž: obnova se volá JEŠTĚ PŘED prvním vykreslením
     výpisu (viz tam) a `var` by do té doby byla `undefined`, takže by
     uložený filtr tiše nenašel nic. */
  var FILTR_KLIC = 'pk_filtr_v1';
  var skryte = ctiUloz(SKRYTE_KLIC, []) || [];
  /* Tentýž klíč jako u uložených, ze stejného důvodu: skrytí jednoho
     pozemku schovávalo i jeho sousedy pod stejným hrubým klíčem. */
  function jeSkryty(d) { return PKKlic.jeMezi(skryte, d); }
  function prepniSkryty(d) {
    var stary = PKKlic.klicVe(skryte, d);
    if (stary !== null) skryte.splice(skryte.indexOf(stary), 1);
    else skryte.push(PKKlic.klicPozemku(d));
    if (!zapisUloz(SKRYTE_KLIC, skryte)) {
      /* Vrátit zpět: schovaný pozemek, který se neuložil, by se po
         načtení stránky objevil znovu a člověk by nevěděl proč. */
      if (stary !== null) skryte.push(stary); else skryte.pop();
      showToast('Nepovedlo se uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.', { text: 'Moje data',
        fn: function () { location.href = 'moje-data.html'; } });
      return;
    }
  }
  /* VRÁCENÍ MUSÍ BÝT „UKAŽ ZPÁTKY", NE „PŘEPNI". Hláška s tlačítkem
     „Vrátit" žije šest sekund a za tu dobu se stav může změnit jinde —
     tlačítkem „Zobrazit skryté", druhým klepnutím na tentýž křížek,
     v jiné kartě prohlížeče. Přepínač by pak udělal pravý opak toho,
     co na tlačítku stojí: pozemek, který už v seznamu je, by znovu
     skryl. Vrací true, jen když opravdu něco vrátil — jinak není co
     překreslovat. */
  /* A HLEDAT SE MUSÍ TÍMŽ KLÍČEM, JAKÝM SE UKLÁDÁ. Tahle funkce si
     o kus výš sahala po HRUBÉM pkey, zatímco prepniSkryty ukládá
     PKKlic.klicPozemku (pkey + výměra) — od chvíle, kdy se hrubý klíč
     ukázal jako nedostatečný (jeden klíč v Jirnech označil pět různých
     pozemků). Na odskryj se při té opravě zapomnělo, takže tlačítko
     „Vrátit" nenašlo nic, vrátilo false a nestalo se NIC: pozemek
     zůstal skrytý a seznam se ani nepřekreslil. Přitom to tlačítko
     vzniklo právě proto, že lidem připadalo skrývání nevratné.
     PKKlic.klicVe se ptá na obě podoby klíče (novou i starou), takže
     se vrátí i to, co si člověk skryl dřív. */
  function odskryj(d) {
    var stary = PKKlic.klicVe(skryte, d);
    if (stary === null) return false;
    skryte.splice(skryte.indexOf(stary), 1);
    zapisUloz(SKRYTE_KLIC, skryte);
    return true;
  }

  /* ---------- Oblíbené pozemky (uložené v prohlížeči) ---------- */
  var FAV_KEY = 'pk_fav_v1';
  var favs = (function () { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } })();
  function saveFavs(){ return zapisUloz(FAV_KEY, favs); }
  /* KLÍČ NESMÍ BÝT HRUBÝ pkey. Prokázáno v prohlížeči: jeden uložený
     klíč v Jirnech označil pět různých pozemků za 6,6 až 11,2 milionu.
     Ukládá se proto PKKlic.klicPozemku (pkey + výměra), ale ČTE se
     i starý tvar — co si člověk uložil dřív, nesmí zmizet. */
  function isFav(d){ return PKKlic.jeMezi(favs, d); }
  function toggleFav(d){
    var stary = PKKlic.klicVe(favs, d);
    var klic = stary !== null ? stary : PKKlic.klicPozemku(d);
    var pridano = stary === null;
    if (stary !== null) favs.splice(favs.indexOf(stary), 1);
    else favs.push(klic);
    if (!saveFavs()) {
      /* Nepovedlo se — stav se vrátí zpátky, ať tlačítko nelže. */
      if (pridano) { var i = favs.indexOf(klic); if (i >= 0) favs.splice(i, 1); }
      else { favs.push(klic); }
      refreshFavBtn();
      showToast('Nepovedlo se uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.', { text: 'Moje data',
        fn: function () { location.href = 'moje-data.html'; } });
      return;
    }
    refreshFavBtn();
    /* Na účet AŽ POTOM a bez čekání: uložení musí být okamžité i bez
       signálu. Zápis do prohlížeče proběhl výš a nezávisle, takže na
       dotažení modulu nic nečeká.
       A NEPŘIHLÁŠENÉMU SE NEDOTAHUJE VŮBEC. `zmena()` v
       js/ulozene-ucet.js začíná `if (!klic || !prihlasen()) return`,
       takže by se stáhlo 2 897 B (889 B brotli) a vykonalo se v nich
       jedno `return`. Uložení samo na modulu nestojí — žije
       v prohlížeči — a pozemek uložený před přihlášením se na účet
       dostane stejně: nahraje ho `sync()` při prvním vykreslení výpisu
       po přihlášení (viz stahniUlozene()). */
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
    /* Věta se mění podle toho, jestli je kam ukládat. Slibovat
       „uvidíte je i jinde" nepřihlášenému by byla lež; tvrdit
       „zůstávají jen tady" přihlášenému taky, od chvíle, kdy se
       ukládají na účet. */
    favEl.title = jePrihlasen()
      ? 'Uložené pozemky se ukládají k vašemu účtu — uvidíte je i na jiném zařízení.'
      : 'Uložené pozemky zůstávají v tomhle prohlížeči — na jiném zařízení je neuvidíte. Po přihlášení se přenesou na účet.';
    /* „POROVNAT (N)" PRYČ (26. 12., přání majitele). Odkaz se tu
       vyráběl od dvou uložených pozemků a vedl na porovnani.html. */
    /* Ubylo-li nebo přibylo políčko, řada se musí srovnat — jinak po ní
       zůstane prázdné místo (viz srovnejOvladani). */
    srovnejOvladani();
  }

  // „Naposledy prohlédnuté" — malá vychytávka: parcely, které jste otevřeli,
  // si zapamatujeme v prohlížeči a nabídneme je pro rychlý návrat. Nic se
  // neodesílá, jen localStorage. Nesahá na chování mapy.
  var RECENT_KEY = 'pk_recent_v1';
  var _keyIdx = null;
  function keyIndex(){ if (_keyIdx) return _keyIdx; _keyIdx = {}; DATA.forEach(function (d) { _keyIdx[pkey(d)] = d; }); return _keyIdx; }
  function recentKeys(){ try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (e) { return []; } }
  /* ŽÁDNÁ DÍRA V ŘADĚ. Ovladače nad výpisem drží dvousloupcová mřížka
     a „Porovnat" se ukazuje až od dvou uložených — takže kdo měl jeden
     uložený pozemek a žádnou historii, viděl „Uložené" a vedle něj
     prázdné políčko. Majitel to vyfotil: „necháš tam místo, co to jako
     je". Lichý poslední ovladač proto dostane celý řádek (.msv-siroky),
     ať je jich jeden, nebo tři. Počítají se VIDITELNÉ děti, ne všechny:
     „Porovnat" i „Historie" v značkování stojí pořád, jen schované. */
  function srovnejOvladani(){
    var ov = document.querySelector('.msv-ovladani');
    var ak = document.getElementById('mc-akce');
    if (!ov) return;
    /* POČÍTAJÍ SE OBA OBALY DOHROMADY, protože na telefonu tvoří
       JEDNU mřížku: `.msv-ovladani` i `#mc-akce` tam mají
       display:contents, takže „Uložené" a „Stáhnout výběr" leží
       v témže řádku, i když každé bydlí jinde ve stromu (viz
       css/styles.css, blok do 560 px). Kdyby se počítal jen první
       obal, vyšlo by „jedno políčko, tedy liché" — a „Uložené" by si
       vzalo celý řádek, přestože vedle něj něco stojí. Přesně tohle
       majitel 30. 10. vyfotil jako prázdné místo v řadě.
       „Procházet po jednom" se do počtu NEPOČÍTÁ: má vlastní řádek
       úplně nahoře (majitel barvami: „pozemky po jednom buď úplně
       nahoře"), takže o sudost dvojic nezavadí. */
    /* A „DRAŽBY PO TERMÍNU" MAJÍ CELÝ ŘÁDEK VŽDYCKY — NÁPIS SE DO PŮLKY
       NEVEJDE. Majitel vyfotil 17. 12. pruh nad výpisem: ikona hodin
       čouhala vlevo z pilulky a „(63)" bylo uříznuté pravým okrajem.
       Naměřeno na 390 px: nápis „Dražby po termínu (63)" potřebuje
       189 px, pilulka v půlce řádku má uvnitř 173 — přetéká o 16.
       A je to tak na KAŽDÉ šířce telefonu, protože užší displej dá
       půlce ještě míň; 13. 11. totéž přetékalo i s číslem (2).
       ŘEŠÍ SE ROZVRŽENÍM, NE SLOVEM. Zkrácení nápisu na „Po termínu"
       majitel týž den nechal vrátit, takže text zůstává, jak ho chce,
       a mění se jen šířka buňky. V listopadu to nešlo (celý řádek
       navíc posouval první nabídku z 592 na 740 px a shodil sedm
       kontrol v test-prvni-obrazovka); od 13. 12. jsou z pruhu pryč
       filtry, první nabídka je na 507 px a řádek navíc se tam vejde.
       A PARITA SE POČÍTÁ PO ÚSECÍCH, NE PŘES CELOU ŘADU. Napoprvé
       jsem ho z počtu prostě vyškrtl a naměřil dvě díry: „Uložené"
       i „Stáhnout výběr" zbyly každý sám v půlce řádku. Je to tím, že
       ovladač přes celý řádek řadu PŘETNE — mřížka přes něj dvojici
       nespáruje. Řada se proto rozdělí na úseky mezi širokými a liché
       se dorovnávají uvnitř každého z nich. */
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
  /* PŘEPÍNAČ „HISTORIE" BYL ZRUŠENÝ V DEN, KDY VZNIKL (30. 10.).
     Majitel se ptal „kde je kurva ta historie" a já z toho udělal
     ovladač v řadě nad výpisem. Jeho odpověď: „proč tam dáváš tlačítko
     na historii, to nikdo nechtěl." Pruh se tedy ukazuje zase sám,
     stojí za výpisem (29. 10.: „ať je co nejvíc dole") a od DVOU
     položek — s jednou prohlédnutou nabídkou není co srovnávat. */
  /* PRUH SE STAVÍ JEDNOU, ALE SCHOVÁVÁ SE PODLE POHLEDU.
     V „Uložené" nese výpis sám uložené pozemky a historie nad ním by
     byla druhý, skoro stejný seznam hned nad prvním. Majitel: „a
     v uložených to ukáže jen uložené."
     Přestavovat pruh při každém překreslení výpisu nejde: zahodilo by
     to posun řádku do strany (kdo si odroluje na pátou položku, vrátí
     se mu to na začátek při každé změně řazení). Proto se jen
     přepíná `hidden`. */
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
    /* POČET PATŘÍ DO NADPISU. Řádek se posouvá do strany a posuvník je
       schovaný, takže ze čtyř prohlédnutých byly na telefonu vidět dvě
       (naměřeno: 438 px za pravou hranou) a nic neříkalo, že tam další
       jsou. Číslo v nadpisu to řekne i bez posouvání. */
    var h = '<div class="rs-head">Naposledy prohlédnuté'
      + '<span class="rs-pocet">' + items.length + '</span></div><div class="rs-row">';
    /* MALÉ KARTY S NÁHLEDEM, NE TEXTOVÉ PILULKY.
       Pruh stál mezi dvěma kartami s velkým leteckým snímkem a sám byl
       řádek holých pilulek „puntík — obec — cena". Vedle sousedů to
       vypadalo jako kus z jiného webu, a hlavně to neodpovídalo na to,
       proč si člověk ten pozemek prohlížel: ze jména obce se nepozná
       nic. Teď mluví týmž jazykem jako zbytek výpisu — snímek, místo,
       cena.

       JEDNA DLAŽDICE NA POLOŽKU, ne skládaný snímek: PK_SNIMEK.nahled()
       vybere dlaždici tak, aby pozemek padl do její prostřední části,
       a špendlík se posadí tam, kde v ní doopravdy leží. Totéž už dělá
       výpis na okresních stránkách (scripts/generate-region-pages.mjs),
       takže se tu nevymýšlí nic nového.

       loading="lazy" tu FUNGUJE — na rozdíl od <image> uvnitř SVG, kde
       se neuplatní (viz js/snimek.js). Je to obyčejný HTML <img>. */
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
    /* ÚPLNĚ NAHOŘE, NE MEZI NABÍDKAMI.
       Pruh se vkládal až ZA první kartu — aby neodsouval první nabídku
       pod obrazovku. Jenže pak stál uprostřed výpisu a vypadal, že do
       něj patří; majitel webu: „proč mám naposledy prohlédnuté
       uprostřed stránky, mají být úplně nahoře". Má to i logiku:
       je to návrat k tomu, co jsem už viděl, tedy něco, co se dělá
       NEŽ začnu listovat, ne uprostřed listování.
       Aby to neodsouvalo první nabídku, zhubnul: z karet s velkým
       snímkem jsou řádky s malým náhledem (viz .rs-chip
       v css/styles.css). Kolik to stojí pixelů, hlídá zkouška
       v test-prvni-obrazovka — ta pruh naplní a změří, kde začne
       první nabídka s ním. */
    /* PRUH SE UŽ NESTĚHUJE NAHORU. Stálo tu `insertBefore` na začátek
       sloupce, a to na výslovné přání majitele („mají být úplně
       nahoře"). 29. 10. to otočil: „naposledy zhlédnuté takhle nahoře
       nedává smysl, ať je co nejvíc dole." Má pravdu věcně — je to
       historie, ne nabídka; kdo přijde na úvodní stránku, chce vidět,
       co je nového, ne co už viděl. Ve značkování pruh stojí za
       výpisem (index.html, #recent-strip), takže stačí ho nestěhovat.
       Zkouška první obrazovky tím přestala měřit, o kolik pruh
       odsouvá první nabídku — nově měří, že ji neodsouvá vůbec. */
    rsStin(el.querySelector('.rs-row'));
  }
  /* Náznak, že řádek pokračuje za hranou. CSS samo o přetečení neví,
     takže se změří a přepne třída; po posunu na konec stín zmizí, ať
     neslibuje pokračování, které tam není. */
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
      /* NA VLASTNÍ STRÁNKU POZEMKU, jako všude jinde. Tenhle jediný
         chip otevíral starý panel nad mapou — a komentář u gotoInzerat
         přitom „Naposledy prohlédnuté" sám vyjmenovává mezi tím, co vede
         na vlastní stránku. Panel je opsaná, chudší kopie té stránky:
         nemá mapu pozemku, rádce, fotky ani popis od majitele. */
      if (d) gotoInzerat(d);
    });
  })();

  // Index cen za m² podle typu+druhu — pro poctivé srovnání v detailu.
  // Percentil (0–100) je omezený, takže nikdy nevznikne nesmysl typu „+7130 %".
  /* Cenový model je společný se stránkou pozemku — js/ceny.js. Mapa tu
   * dřív měla vlastní kopii výpočtu a ta se rozešla: přísnější pravidla
   * skončila jen v jedné z nich, takže mapa a stránka pozemku u 34 nabídek
   * tvrdily každá něco jiného. */
  var MODEL = (window.PK_CENY && window.PK_CENY.postav)
    ? window.PK_CENY.postav(DATA, null, PRESNOST) : null;
  // Hranice bere web z cenového modelu, ne z vlastních čísel — jinak by si
  // mapa, karta a stránka pozemku u téhož pozemku zase odporovaly.
  var MEZ_SLEVA = (MODEL && MODEL.MEZ_SLEVA) || 15;
  var MEZ_POCHYBNA = (MODEL && MODEL.MEZ_POCHYBNA) || 60;
  function dealInfo(d) { return MODEL ? MODEL.percentil(d) : null; }
  /** „v okrese Znojmo" / „na Vysočině" — kde se percentil doopravdy počítal. */
  function kdeSrovnani(pc) {
    if (!pc || !pc.uroven || !(window.PK_CENY && window.PK_CENY.kdeText)) return '';
    return window.PK_CENY.kdeText(pc.uroven, pc.kde) || '';
  }
  /* Odhad obvyklé ceny i v detailu na mapě — aby mapa a stránka pozemku
   * říkaly totéž. Ukazuje se jen tam, kde má co říct. */


  // Naplníme filtr druhů podle toho, co je v datech (s počty)
  /* Které druhy v datech vůbec jsou — pořadí podle četnosti, ať je
     nejčastější první. Počítá se jednou; mění se jen počty u nich. */
  var DRUHY_VSE = (function () {
    var gc = {};
    DATA.forEach(function (d) { var g = druhGroup(d.druh); gc[g] = (gc[g] || 0) + 1; });
    return Object.keys(gc).sort(function (a, b) { return gc[b] - gc[a]; });
  }());
  /* Počty u štítků se počítají PROTI OSTATNÍM FILTRŮM, ne proti všem
     datům. Číslo u štítku tedy říká „tolik jich přibude, když na tohle
     kliknu" — a když je nula, je vidět dopředu, že tudy cesta nevede.
     Přesně tohle chybělo u „Musí mít" na hlídání a řešilo se to tam
     stejně. */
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
        /* Zaškrtávátko má každá volba v panelu, ne jen příležitosti —
           je to tatáž otázka („je tohle zapnuté?") a má na ni být tatáž
           odpověď. Bez něj se zapnutý stav poznal jen podle barvy. */
        + '<span class="mcp-v" aria-hidden="true"></span>'
        + '<span class="mcp-t">' + esc(g2) + '</span>'
        + '<span class="mcv-n">' + fmt(n) + '</span></button>';
    }
    druhyEl.innerHTML = html;
  }
  /* ---- DLAŽDICE TYPU NEMOVITOSTI ----------------------------------
     POŘADÍ NENÍ PODLE ČETNOSTI, a to je rozdíl proti druhům pozemku.
     Druhů je v datech přes třicet variant a nejčastější první je tam
     jediné rozumné řazení. Kategorií je devět, je to krátký pevný
     seznam a jejich pořadí v js/kategorie.js je rozhodnutí (pozemek,
     dům, byt, …). Kdyby se řadilo podle četnosti, přeskakovaly by si
     dlaždice místa každou noc, jak se mění data — a člověk, který si
     zapamatoval, kde „Byty" jsou, by je hledal znovu.

     BLOK SE SKRYJE, DOKUD JE V DATECH JEDNA KATEGORIE. Dnes je všech
     2 303 nabídek pozemek, takže filtr, pod kterým je stejně všechno,
     by jen zabíral místo v panelu a tvrdil člověku, že má na vybranou.
     Objeví se sám, jak noční robot přinese první byt nebo dům. */
  var KATEGORIE_VSE = KAT ? KAT.klicePodleDat(DATA) : [];
  function prekresliKategorie() {
    if (!katEl || !KAT) return;
    /* Jedna kategorie = není co vybírat. `hidden` na celém bloku, aby
       zmizelo i jeho návěští „Typ nemovitosti". */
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
  /* Vysvětlení u sítí je pod „i" — zabíralo v panelu víc místa než
     štítky samotné, a přitom je potřeba jen jednou: mlčení inzerátu
     neznamená, že síť chybí. */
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
  /* ==================================================================
     CO SE KLEPNE, NESMÍ SE HNOUT

     Stížnost majitele: „když něco zakliknu, web se posune, působí to
     strašně zaseknuté." Má pravdu a jde to změřit. Zapnutí filtru
     přepíše počty u všech štítků — a s nimi i výšku panelu NAD
     výhledem: mřížka druhů spadla z 302 na 230 px (popisky se přestaly
     lámat na dva řádky) a nad panelem přibyla řádka odznaků, 44 px.
     Rozdíl se promítne do polohy všeho, na co se člověk dívá.

     Chrome si to srovná sám (overflow-anchor), Safari ne — a majitel je
     na iPhonu. Naměřeno s vypnutým ukotvením, tedy tak, jak to vidí on:
     po jednom zaškrtnutí se celá obrazovka posunula o 25 px.

     Stálá šířka počtu (viz .mcv-n ve stylopisu) odstraní tu větší
     polovinu příčiny. Tohle je ta druhá: po překreslení se srovná
     posun tak, aby ovladač, na který se kleplo, zůstal přesně tam, kde
     byl pod prstem. Běží v requestAnimationFrame, tedy po posluchačích
     ovladače a ještě před vykreslením — člověk tedy nevidí mezistav.
     ================================================================== */
  function drzMisto(el) {
    if (!el || !el.getBoundingClientRect) return function () {};
    /* Dlaždice v panelu se poznávají podle svého klíče — u druhu
       pozemku je to `data-druh`, u typu nemovitosti `data-kat`. Dokud
       se čekal jen ten první, po zakliknutí kategorie se náhrada
       nenašla a srovnání posunu se tiše nekonalo: web se pod prstem
       pohnul přesně tak, jak si na to majitel stěžoval. */
    var atr = el.hasAttribute('data-kat') ? 'data-kat' : 'data-druh';
    var klic = el.getAttribute(atr);
    var rodic = el.parentElement;
    var pred = el.getBoundingClientRect().top;
    /* Který rámec se vlastně posouvá. Na širokém displeji roluje sloupec
       s ovládáním (.map-side), na telefonu celá stránka. */
    var skroler = null;
    for (var n = el.parentElement; n; n = n.parentElement) {
      var cs = window.getComputedStyle(n);
      if (/auto|scroll/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) { skroler = n; break; }
    }
    return function () {
      /* Mřížka druhů se překresluje celá (innerHTML), takže původní
         prvek po překreslení neexistuje — najdeme jeho náhradu podle
         druhu. Ostatní štítky se jen přepisují a přežijí. */
      var novy = el.isConnected ? el
        : (klic && rodic ? rodic.querySelector('[' + atr + '="' + klic.replace(/"/g, '\\"') + '"]') : null);
      if (!novy) return;
      var d = novy.getBoundingClientRect().top - pred;
      if (Math.abs(d) < 1) return;
      if (skroler) skroler.scrollTop += d;
      /* `behavior:'instant'` schválně: stylopis má scroll-behavior:smooth
         a srovnání o pár pixelů by se jinak plazilo přes celý obrázek. */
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
      /* Jen známý klíč. Dlaždice si ho sice píše sama, ale uložený
         filtr a odkaz s parametrem chodí zvenčí — a neznámá hodnota
         v `katVybrane` by vyprázdnila výpis bez vysvětlení. */
      if (!KAT || KAT.KLICE.indexOf(k) < 0) return;
      var i2 = katVybrane.indexOf(k);
      if (i2 >= 0) katVybrane.splice(i2, 1); else katVybrane.push(k);
      renderList();
    });
  }

  // Filtr kategorie ukážeme jen tehdy, když v datech opravdu nějaká je
  // (prázdné kategorie, např. obecní záměry, tak nevytvářejí mrtvý tab —
  // a jakmile se data objeví, tlačítko se samo vrátí).
  if (filtersEl) {
    var present = {}, typeCount = {};
    DATA.forEach(function (d) { present[d.type] = true; typeCount[d.type] = (typeCount[d.type] || 0) + 1; });
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      var tp = b.getAttribute('data-type');
      if (tp && tp !== 'all' && !present[tp]) { b.style.display = 'none'; return; }
      /* TVAR SE SEM UŽ NEDOSAZUJE. Čip nesl barevný puntík ve tvaru
         značky z mapy a tenhle řádek mu ten tvar bral z téže tabulky
         jako mapa, aby se nerozešly. Od 29. 10. má čip místo puntíku
         ikonu (majitel: „odeber ty barvičky a přidej tam ikonky"),
         takže není co dosazovat. Tvary na mapě a jejich vysvětlivka
         pod ní se nemění. */
      var badge = document.createElement('span');
      badge.className = 'chip-n';
      b.appendChild(badge);
    });
    prepocitejCipy();
    // Posuvníky ceny a výměry se staví jednou; zarážky se pak už nemění,
    // aby táhlo neposkakovalo pokaždé, když se zafiltruje něco jiného.
    postavVybaveni();
  }
  /* Čísla u kategorií se počítala jednou při startu a pak už se neměnila.
     V režimu okolí tak seznam ukazoval deset pozemků, zatímco nad ním
     svítilo „Vše 1940, Prodej 1850" — dvě různá čísla o téže věci na jedné
     obrazovce. Přepočítáváme je proto vždycky podle toho, co je zrovna
     v záběru (okolí nebo kraj), jen bez filtru kategorie samotné. */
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
      // S mezerou po tisících, jako všude jinde: nad čipy stojí „1 940
      // pozemků" a pod nimi svítilo „Vše 1940" — totéž číslo dvakrát
      // jinak na jedné obrazovce.
      if (badge) badge.textContent = fmt(pocty[tp] || 0);
    });
  }


  /* KOLIK DNÍ JE „KONČÍ BRZY" — jedno číslo na celý web.
     Byla to dvě čísla a rozešla se: tlačítko ve filtrech slibovalo
     „Končí do 14 dní", ale tahle funkce pouštěla jen 7, takže se
     zamlčelo, co končí za osm až čtrnáct dní. Změřeno na dnešních
     datech: tlačítko slibovalo 28 nabídek a ukázalo 15 — třináct
     dražeb se skrylo, mezi nimi Ondřejov za 10 dní a Králíky za 11.
     Táž funkce přitom kreslí i kroužek na mapě a popisek v legendě,
     takže se z jednoho čísla stala tři tvrzení. Teď je to konstanta
     a všechny popisky si ho berou z ní (hlídá scripts/test-okoli.mjs).
     Čtrnáct dní, ne sedm: tolik říká tlačítko, na které lidé klikají,
     a u dražby je dva týdny ta doba, za kterou se dá ještě něco
     stihnout zařídit. */
  var DNI_KONCI = 14;
  function isUrgent(d) {
    if (d.type !== 'drazba' && d.type !== 'exekuce') return false;
    var dd = daysUntil(d.extra);
    return dd != null && dd >= 0 && dd <= DNI_KONCI;
  }
  // Zvýrazněný (placený) inzerát — drží se výš v seznamu, má výraznější bod
  // a odznak „Zvýrazněno". Nastavuje se příznakem featured:true v datech.
  function isFeatured(d) { return !!d.featured; }
  // Jednotlivý pozemek = čistá tečka v barvě kategorie (ukáže se po přiblížení).
  // Kreslí se přes canvas (L.circleMarker) — proto styl, ne HTML.
  var DOT_R = 3.9, DOT_R_SEL = 6.4;
  /* OBARVENÍ TEČEK PODLE CENY ZA METR.
   *
   * Mapa barví tečky podle DRUHU příležitosti (prodej, dražba, exekuce).
   * To je správné jako výchozí stav — člověk se nejdřív ptá, co to je.
   * Druhá otázka ale zní „kde je to levné", a na tu barva podle druhu
   * neodpovídá vůbec: zelená tečka za 8 Kč/m² a zelená za 2 400 Kč/m²
   * vypadají stejně.
   *
   * Na cena-pozemku.html je kvůli tomu choropleth okresů, jenže ten
   * průměruje přes celý okres. Tady jde o KONKRÉTNÍ pozemky: v jednom
   * okrese bývá pole za 20 Kč i stavební parcela za 2 000 Kč.
   *
   * STUPNICE JE PODLE POŘADÍ, NE LINEÁRNÍ. Ceny za metr se liší o tři
   * řády (změřeno: od jednotek korun po desetitisíce), takže lineární
   * škála by slila 95 % nabídek do jednoho odstínu a zbytek by utekl.
   * Barví se tedy podle percentilu v tom, co je právě vidět.
   *
   * CO CENU ZA METR NEMÁ, ZŮSTÁVÁ ŠEDÉ. Dohadovat se nesmí: u nabídky
   * bez výměry nebo bez ceny se tvářit, že je levná, by byla lež.
   * Spoluvlastnický podíl má cenu za metr z výměry, která kupci opravdu
   * připadne (PK_CENY.zaMetr) — jinak by podíl svítil jako trhák. */
  var rezimBarvy = 'druh';          // 'druh' | 'cena'
  var cenovaStupnice = null;        // seřazené ceny za m² pro percentil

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

  /* Modrá (levné) → oranžová (drahé). Jedna plynulá stupnice, ne skoky:
     mezi dvěma sousedními pozemky nemá být vidět hrana, která v datech
     není. */
  /* CENOVÁ STUPNICE NESMÍ MLUVIT BARVAMI DRUHŮ. Dřív šla z rgb(74,144,190)
     do rgb(210,112,58) — tedy přesně z modré „na prodej" do oranžové
     „dražba". Po přepnutí na „Podle ceny" se obrázek skoro nezměnil
     (naměřeno na telefonu: tytéž dvě barvy, jen přerozdělené) a oranžová
     najednou znamenala „drahé" místo „dražba". Člověk pak nepozná ani to,
     že přepnul, ani co která barva říká — a legenda nad mapou tvrdí jedno,
     zatímco tečky nesou barvy z druhé soustavy.
     Fialová (světlá → tmavá) tu byla právě proto, že na webu nic jiného
     neznamená. Majitel webu ale chce to, co u ceny čeká každý: ZELENÁ
     LEVNÉ → ČERVENÁ DRAHÉ. Je to jeho web a je to čitelnější bez
     legendy; kolize s druhy se musela vyřešit, ne obejít.

     JAK SE TO VYŘEŠILO (spočítáno, ne odhadnuto):

     1. DRAHÝ KONEC JE KARMÍN, NE ČERVENÁ — a vyšlo to až napotřetí.
        Barva „Exekuce" je #8C2F1E, tedy tmavě cihlová: obyčejná červená
        i vínová jsou od ní 35 bodů v RGB, což na mapě splývá. Karmín
        rgb(158,12,72) má odstup 58 a pořád se čte jako „červená =
        drahé".
        POZOR NA SEBE: napoprvé jsem si hodnoty barev druhů VYMYSLEL
        (vzal jsem rgb(178,38,32) místo skutečné #8C2F1E) a vyšly mi
        odstupy, které neplatily. Hodnoty se musí číst ze stylopisu.

     2. STŘED JE ŠEDÝ, NE ORANŽOVÝ — a stálo to dva pokusy.
        Napoprvé jsem vedl stupnici přes oranžovou rgb(226,158,52),
        protože „zelená → oranžová → červená" je přirozená cesta.
        Jenže ORANŽOVÁ UŽ ZNAMENÁ „DRAŽBA" rgb(204,107,51) a odstup
        vyšel jen 47 bodů. Spadla na tom zkouška test-barva-ceny, která
        hlídá právě to, že v cenovém režimu z mapy barvy druhů zmizí —
        a měla pravdu. Zkoušel jsem čtyři různé oranžovožluté středy,
        všechny skončily 32 až 47 od dražby: každá cesta ze zelené do
        červené přes teplé tóny prostě vede skrz barvu dražby.
        Šedý střed to obchází a je to i správný tvar pro „od dobrého ke
        špatnému": dva póly a tlumený střed. Nejbližší barva druhu je
        teď 61 bodů daleko.

     3. JAS KLESÁ MONOTÓNNĚ přes celou stupnici a ANI JEDEN KANÁL
        po cestě nestoupá. To druhé není puntičkářství: když stoupá
        jediný kanál, zaokrouhlení na celá čísla jas sem tam o kousek
        zvedne a „levnější je světlejší" přestane platit. Naměřeno na
        předchozí podobě stupnice: 28 takových míst z 2000 kroků,
        a zkouška z toho udělala 6 851 obrácených dvojic.
        Je to zároveň pojistka proti barvosleposti: červenozelená je
        pro ni nejhorší možná dvojice, ale kdo odstín nerozliší,
        přečte pořadí ze SVĚTLOSTI. Prověřeno simulací deuteranopie —
        nejmenší rozdíl sousedních kroků je 30 (pod 20 se nepozná). */
  /* OBA KONCE STEJNĚ BAREVNÉ. Majitel 2. 11.: „podle ceny proč svítí
     zelená méně a červená hodně, mají svítit stejně."
     Změřeno v Lab: zeleň měla sytost C*=28, karmín C*=58 — karmín byl
     víc než dvakrát barevnější, takže drahé pozemky na mapě křičely
     a levné se ztrácely. Přitom je to TÁŽ informace jen obráceně.
     Nová zeleň má C*=58, tedy přesně jako karmín.
     SVĚTLOST ZŮSTALA NA MÍSTĚ (L*=83 → 82,8): v sRGB je sytosti u
     zeleně dost i při téhle světlosti (strop je 115), takže se
     nemuselo sáhnout na pravidlo, kvůli kterému je stupnice taková,
     jaká je — jas klesá monotónně přes celou škálu, aby se pořadí
     dalo přečíst i bez rozlišení odstínu. */
  /* POSUNUL SE I STŘED, A NE Z ROZMARU. Napoprvé jsem jen vyměnil
     zeleň za sytější a nechal starou šedou — stupnice pak na cestě
     od zeleně ke středu měla ČERVENÝ A MODRÝ KANÁL STOUPAJÍCÍ, což
     je přesně to, co zakazuje pravidlo o monotónním jasu: po
     zaokrouhlení jas sem tam o kousek povyskočil a zkouška napočítala
     23 obrácených dvojic z 22 980 — barva by u nich lhala.
     Nová trojice má na každém kanálu klesající cestu (158 ≤ 158 ≤ 158,
     234 ≥ 132 ≥ 12, 130 ≥ 130 ≥ 72), takže jas neroste ani jednou
     z 2 000 kroků. Světlosti pěti dílků legendy navíc vyšly
     rovnoměrněji než dřív: 86 → 71 → 57 → 43 → 34 (bylo 83 → 75 →
     67 → 50 → 34). Střed je o něco tmavší a mírně teplejší šedá
     (C*=11), pořád ale čitelně neutrální. */
  var CENA_ZARAZKY = [
    [0.0, [158, 234, 130]],   // levné — zeleň (L* 86, C* 60)
    [0.5, [158, 132, 130]],   // střed — neutrál (L* 57, C* 11)
    [1.0, [158,  12,  72]]    // drahé — karmín (L* 34, C* 58)
  ];
  function barvaCeny(t) {
    t = Math.max(0, Math.min(1, t));
    var i = t <= 0.5 ? 0 : 1;
    var a = CENA_ZARAZKY[i], b = CENA_ZARAZKY[i + 1];
    var k = (t - a[0]) / (b[0] - a[0]);
    var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }
  /* Poloha nabídky na cenové stupnici (0 nejlevnější … 1 nejdražší),
     nebo null, když cenu za metr neznáme. Je to zvlášť od barvy,
     protože bublina shluku potřebuje POLOHU: z deseti nabídek se
     počítá medián, a mediánovat se dají čísla, ne barvy. */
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
  /* Šedá pro „cenu za metr neznáme" má v bublině taky svou tmavou
     podobu — světlá by pod bílým číslem nešla přečíst. */
  var SHLUK_NEZNAMO = 'rgb(96,104,102)';
  function cenovaBarva(d) {
    if (!cenovaStupnice) return null;
    var t = cenovaPoloha(d);
    return t == null ? CENA_NEZNAMO : barvaCeny(t);
  }

  /* TÁŽ STUPNICE, JEN TMAVÁ — pro bubliny shluků, kde stojí BÍLÉ
     ČÍSLO. Tečky jsou pro oko a smí být světlé; bublina je plocha pod
     textem a musí s bílou dát aspoň 4,5.

     PROČ DRUHÁ STUPNICE, A NE ZTMAVENÍ TÉ PRVNÍ. Zkusil jsem barvu
     tečky prostě násobit, dokud kontrast nevyjde. Funguje to, ale
     v Lab tím klesá i SYTOST: ze čtrnácti bublin na mapě vyšly samé
     kalné šedohnědé (rgb(114,117,107), rgb(118,115,113)…) a rozdíl
     mezi levným a drahým krajem nebyl vidět. Tahle stupnice drží
     tmu i sytost: všechny tři zarážky mají L*≈45 a konce C*≈58,
     tedy přesně tolik jako konce tečkové stupnice, a odstíny sedí
     na tytéž (132 a 7). Kontrast s bílou 5,4 / 5,7 / 5,5.
     Že se ty dvě stupnice nerozejdou, hlídá test-barva-ceny. */
  var SHLUK_ZARAZKY = [
    [0.0, [ 54, 121,  24]],   // levné — tmavá zeleň (odstín 132)
    [0.5, [ 96, 104, 102]],   // střed — tmavý neutrál
    [1.0, [192,  49,  96]]    // drahé — tmavý karmín (odstín 7)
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
    // Klidnější body: nespěšné mají jen jemný okraj (ne výrazný bílý kroužek),
    // ať mapa při celostátním pohledu nepůsobí přeplácaně. Urgentní zůstávají výrazné.
    // Zvýrazněné (placené) inzeráty jsou o něco větší s plnějším okrajem.
    // Hustota podle přiblížení. Při celostátním pohledu leží přes sebe
    // stovky bodů; když je každý neprůhledný a má obrys, vznikne z nich
    // souvislá deska s viditelnými hranami — mapa pak vypadá jako herní
    // plán, ne jako data. Oddálené tečky jsou proto průsvitné a bez
    // obrysu: překryv se čte jako HUSTOTA, tmavší místo = víc nabídek.
    // Po přiblížení, kdy už tečky stojí samostatně, se obrys vrátí,
    // protože tam naopak pomáhá je od sebe odlišit.
    var z = (typeof map !== 'undefined' && map.getZoom) ? map.getZoom() : 8;
    var blizko = Math.max(0, Math.min(1, (z - 8) / 4));      // 0 = celá ČR, 1 = od zoomu 12
    /* PŘI POHLEDU NA REPUBLIKU JSOU TEČKY MENŠÍ A SVĚTLEJŠÍ (25. 12.).
       Tři tisíce teček o poloměru 3,9 px na mapě 430 px široké daly
       souvislou modrou kaši — naměřeno: 1 145 teček má souseda blíž
       než 8 px, takže se z nich nedá přečíst hustota, jen barva.
       Při oddálení se proto tečka zmenší na 62 % a ztlumí na 0,34;
       od zoomu 12 výš je všechno jako dřív, tam tečky stojí samostatně
       a mají co říct. Hustota se tím čte LÍP: světlejší tečky se
       sčítají postupně, místo aby se slily do desky. */
    var kryti = 0.34 + blizko * 0.58;                         // 0,34 → 0,92
    /* OBRYS JE SILNĚJŠÍ, PROTOŽE NA SVĚTLÉ MAPĚ NESE ČITELNOST
       (27. 12. 2026). Tři barvy kategorií jsou schválně odstupňované
       SVĚTLOSTÍ (zelená L* 51,5, oranžová 64,8, červená 33,4 — viz
       css/styles.css u --c-sale), aby se poznaly i bez barev. Jenže
       ta nejsvětlejší, oranžová dražba, má proti odbarvenému podkladu
       jen 2,5 : 1 — sama o sobě na mapě splývá. Nést to musí tedy
       obrys, ne barva: tmavý prstenec 0,5 místo 0,34. Platí až
       v přiblížení, kde tečky stojí samostatně; na přehledu republiky
       je obrys dál nulový, tam jsou tečky jen nádech hustoty. */
    var obrys = blizko * 0.5;                                 // 0 → 0,50
    var zmenseni = 0.62 + blizko * 0.38;                      // 0,62 → 1
    /* PŘEHLED REPUBLIKY JE JEDEN TICHÝ TÓN, NE ČTYŘI BARVY (26. 12.).
       ----------------------------------------------------------------
       Zmenšení a ztlumení z 25. 12. kaši zkrotilo jen napůl: tři tisíce
       SYTĚ MODRÝCH teček pod čtrnácti odznaky pořád přetahovaly
       pozornost a majitel to na snímku popsal jako „tečkovaná kaše“.
       Na přehledu republiky se přitom barvou neodpovídá na žádnou
       otázku: druh se tam nevybírá (klepnutí vybírá kraj) a devět
       desetin nabídek je stejně „na prodej“, takže ta modř nic
       nerozlišuje — jen křičí.
       Tečky proto při pohledu na celou ČR nesou JEDEN tlumený brandový
       tón a slouží jako hustota: kde je jich víc, je místo tmavší.
       Figurou se tím stanou odznaky krajů, což je přesně to, na co se
       tam klepe. Jakmile se vybere kraj nebo se přiblíží, barvy druhů
       se vracejí — tam už odpovídají na „co to je“.
       VÝJIMKA: režim barev podle ceny zůstává barevný vždycky. Tam je
       barva celá zpráva (kde je draho) a hlídá to scripts/test-barva-ceny. */
    var prehledCR = (typeof dotsLocked !== 'undefined' && dotsLocked) &&
      !selectedKraj && rezimBarvy !== 'cena' && z < 9;
    if (prehledCR) {
      /* NA PŘEHLEDU REPUBLIKY JSOU TEČKY JEN STÍN HUSTOTY (27. 12.).
         Majitel poslal snímek: pod krajskými kolečky ležela šedozelená
         kaše z 3 255 teček a vypadala jako špína na mapě. Zmizet
         nesmějí — je z nich vidět, kde se co prodává, a to je půlka
         důvodu, proč mapa je. Ale mají být POZADÍ, ne druhá vrstva
         značek: krytí 0,30 → 0,16 a velikost 0,52 → 0,40 z běžné.
         Výsledek je nádech, nad kterým čtrnáct kraj. odznaků drží
         pozornost. Na zoomu 9 a výš se tečky vracejí v plné síle. */
      col = '#2E4F3F';
      kryti = 0.16; obrys = 0; zmenseni = 0.40;
    }
    var polomer = (urgent ? DOT_R + 0.6 : (feat ? DOT_R + 0.9 : DOT_R)) * zmenseni;
    var sila = urgent ? 1.2 + blizko * 0.8 : (feat ? 1.0 + blizko * 0.7 : blizko * 0.9);
    var okraj = (urgent || feat) ? 0.25 + blizko * 0.4 : obrys;
    if (urgent || feat) kryti = Math.min(0.95, kryti + 0.18);
    // Reflektor na vybraný kraj: tečky mimo něj se ztiší. Nejdou rozkliknout,
    // takže by jen přetahovaly pozornost — takhle je na první pohled vidět,
    // kde se právě hledá, a zbytek republiky zůstane jen jako obrys kolem.
    if (selectedKraj && d._gkraj && d._gkraj !== selectedKraj) {
      kryti *= 0.26; okraj = 0; sila = 0; polomer = Math.max(2.2, polomer * 0.78);
    } else if (selectedKraj && d._gkraj === selectedKraj) {
      /* Ve vybraném kraji tečky ZTMAVNOU. Dřív se jen ztlumilo okolí,
         takže po otevření kraje vypadaly nabídky uvnitř pořád stejně
         bledě jako při pohledu na celou republiku — a rozdíl mezi „dívám
         se na ČR" a „dívám se na Vysočinu" nebyl na tečkách vidět.
         Krytí se řídí přiblížením (viz výš); tady se k němu přičte, ať
         je jasné, že tyhle tečky jsou ty, o které jde. */
      kryti = Math.min(1, kryti + 0.3);
      okraj = Math.max(okraj, 0.45);
      sila = Math.max(sila, 1);
    }
    return {
      renderer: dotsRenderer,
      radius: polomer,
      fillColor: col, fillOpacity: kryti,
      // Světlý podklad: tečky potřebují jemný TMAVÝ okraj (bílý by zmizel).
      color: 'rgba(18,24,42,' + okraj.toFixed(2) + ')',
      weight: sila,
      opacity: 1
    };
  }
  /* VYMYŠLENÝ OBRYS PARCELY JE PRYČ — a je to totéž rozhodnutí, které už
     stojí napsané v js/snimek.js: „Radši nic než čára, kterou si někdo
     splete s hranicí pozemku." Tam kvůli tomu zmizel i čtverec o SKUTEČNÉ
     výměře. Na mapě se přitom dál kreslil pětiúhelník v barvě typu, vyplněný,
     na skutečném místě pozemku a od přiblížení 12 výš — tedy přesně to, co
     si s hranicí parcely splést jde, a ještě nápadněji než ten čtverec.

     Vlastní obrys pozemku v datech nemáme; je v katastru a vede na něj odkaz
     „Otevřít v katastru". Tvar i orientace toho pětiúhelníku se počítaly ze
     Math.sin(poradiVPoli * 99.9 + i * 7.13), takže nesdělovaly nic — a po
     každém sběru dat, který pořadí změní, vyšly jinak. Týž pozemek tak měl
     na mapě jiný „obrys" než na své stránce.

     A nesouhlasila ani velikost, jediné, co na tom vypadalo poctivě: body
     ležely na kružnici o poloměru sqrt(výměra)/2, takže plocha pětiúhelníku
     byla proti skutečné výměře v mediánu 58 % (rozsah 34 až 89 %, ani jeden
     z 1 956 pozemků nevyšel správně). Pozemek tedy působil o dvě pětiny
     menší, než je. Měřítko dál nese letecký snímek, který se přibližuje
     podle výměry — to samé sdělení bez čáry.

     Špendlíky na mapě zůstávají; ty nic o tvaru netvrdí. */
  // Ikonka „víc fotek" (počet fotek v rohu náhledu)
  var GALLERY_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-fotky"/></svg>';
  // Náhled pozemku = SKUTEČNÝ letecký/satelitní snímek toho místa (Esri World
  // Imagery), vycentrovaný na pozemek se špendlíkem. Když se snímek nenačte,
  // pod ním prosvítá záložní plán parcely, takže karta není nikdy prázdná.
  // Když ale majitel nahrál vlastní fotku pozemku, má přednost ta fotka.
  /* NÁHLED KARTY JE TEĎ V js/karta-nabidky.js. Skládal se tu z fotky
     inzerátu, leteckého výřezu, přelivu a odznaku druhu — a přesně
     totéž potřebuje karta na stránce Hlídání, kde main.js není. Druhá
     kopie by znamenala dvě místa, která se rozejdou; zůstal tedy jeden
     řádek, který si o náhled řekne. */
  function mapThumb(d) {
    return (window.PKKarta && window.PKKarta.nahled) ? window.PKKarta.nahled(d) : '';
  }
  /* Odznak kategorie na náhledu. Barvu puntíku si nese s sebou, ze TÉŽE
     proměnné jako tečka na mapě (TYPE[].color čte --c-*). Dřív ji vypisovalo
     CSS kategorii po kategorii — a na pátou se zapomnělo.

     POPISEK BYL V ODZNAKU DVAKRÁT — PLNÝ A ZKRÁCENÝ — A UŽ NENÍ PROČ.
     Důvod byl poctivý: na telefonu měl náhled 116 px a „Přímo od
     majitele" se v něm ořízlo doprostřed slova bez výpustky, takže to
     vypadalo jako vada vykreslení. Od přestavby karet na výšku má
     náhled celou šířku karty (naměřeno 356 px na displeji 390 px) a
     nejdelší popisek měří 94 px, tedy čtvrtinu. Zkrácená podoba se
     proto nikde nevykresluje — a popisek, který nikdo neuvidí, je
     mrtvá značka na každé kartě.
     `zkratka` zůstává v tabulce TYPE: je to vlastnost kategorie, ne
     tohohle jednoho vykreslení, a kdyby se karty někdy zase zúžily,
     je odkud ji vzít. */
  function odznakDruhu(d) {
    var t = TYPE[d.type] || {};
    return '<span class="opp-badge ' + d.type + '" style="--c-druh:' + (t.color || '') + '">' +
      esc(t.label || '') + '</span>';
  }


  /* Řádek „Inzerát uvádí: elektřina, voda" do detailu. Podíl má vlastní
     řádek — je to jediný údaj, který mění, CO se vlastně kupuje. */

  /* Rádce „Co byste měli vědět" je společný s druhou půlkou webu —
   * js/radce.js. Mapa i stránka pozemku ho tu měly každá po svém, takže
   * stačilo změnit jednu z nich a u téhož pozemku by si protiřečily.
   * Přesně to se stalo u cenového srovnání; podruhé to dělat nebudu. */

  // Vzdálenost mezi dvěma body (km) — pro „Podobné pozemky poblíž".
  // Nejbližší pozemky stejného druhu (nebo aspoň typu) — bez sebe sama.

  var selPoly = null;
  /* Zrušení výběru na mapě. Jmenovalo se to hideDetail, protože zavíralo
     i panel s detailem nad mapou — ten je pryč (nikdy se neotevřel, viz
     commit o mrtvém panelu), ale zrušit zvýrazněnou tečku a obrys je
     pořád potřeba: volá se při návratu na přehled celé ČR. */
  function zrusVyberNaMape() {
    highlightMarker(-1);
    if (selPoly) { map.removeLayer(selPoly); selPoly = null; }
  }
  var holderEl = document.querySelector('.map-holder');
  // Klepnutí na ztmavenou mapu vedle panelu detail zavře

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
    // Značka pozemku = jednoduchý špendlík na přesném místě (jako Google Maps).
    var col = TYPE[d.type].color;
    var html = '<svg viewBox="0 0 24 34" width="30" height="42" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M12 1C6.2 1 1.5 5.7 1.5 11.5 1.5 19 12 33 12 33s10.5-14 10.5-21.5C22.5 5.7 17.8 1 12 1z" fill="' + col + '" stroke="#fff" stroke-width="2"/>' +
      '<circle cx="12" cy="11.5" r="4.4" fill="#fff"/></svg>';
    var icon = L.divIcon({ html: html, className: 'sel-pin', iconSize: [30, 42], iconAnchor: [15, 40] });
    selPoly = L.marker([d.lat, d.lng], { icon: icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(map);
  }

  // Tečkovaná mapa pozemků + obrysy krajů pro orientaci
  var dotLayer = null;
  azBudeMapa(function () { dotLayer = L.layerGroup(); });
  var krajLayer = null;
  var lastVis = [], krajCounts = {};

  // Do kterého kraje bod PATŘÍ podle geometrie (ne podle okresu) — aby „klikací v tomto kraji"
  // odpovídalo tomu, co člověk na mapě VIDÍ. (Okres občas nesedí s polohou kvůli geokódování.)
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
  /* OBÁLKA KRAJE — nejmenší obdélník, do kterého se celý vejde.
     Kraj se u každé nabídky hledal tak, že se bod zkusil proti všem
     čtrnácti polygonům a u každého se projely všechny jeho hrany.
     Při dvou tisících nabídkách je ptInRing nejdražší jméno v profilu
     (naměřeno 81 ms na čtyřikrát zpomaleném CPU). Bod, který neleží
     v obálce kraje, přitom v tom kraji ležet NEMŮŽE — a to se pozná
     čtyřmi porovnáními místo stovek hran. Výsledek se tím nemění, je to
     jen předřazené síto; shodu s podobou bez něj hlídá
     scripts/test-kraje-geometrie.mjs na všech nabídkách.
     Obálka se počítá z VNĚJŠÍCH prstenců: dírou v polygonu se obdélník
     nezmenší, protože leží uvnitř něj. */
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
    return krajOf(d); // záloha pro body mimo polygon (nepřesné geokódování)
  }

  /* ČÍSLO A KRAJ HNED, ZNAČKA DO FRONTY. `_id` a `_gkraj` potřebuje
     VÝPIS (syncMarkers() podle _id sahá do DATA, filtr podle kraje čte
     _gkraj), takže ten průchod musí proběhnout rovnou. Značek je skoro
     dva tisíce a jsou k ničemu, dokud mapa nestojí — ty čekají. */
  DATA.forEach(function (d, i) {
    d._id = i;
    d._gkraj = krajGeoOf(d); // kraj podle geometrie = kde bod na mapě leží
  });
  azBudeMapa(function () {
    DATA.forEach(function (d) {
      var st = dotStyle(d); st.interactive = false; // klik řešíme ručně (canvas nechytá události)
      var m = PkTvar ? new PkTvar([d.lat, d.lng], st) : L.circleMarker([d.lat, d.lng], st);
      m._d = d;
      markers.push(m);
    });
  });

  /* Tečka pod kurzorem trochu naroste. Není to ozdoba: tečky se na mapě
     překrývají a bez odezvy člověk neví, KTERÝ pozemek by se mu otevřel.
     Tečky jsou kreslené do plátna a mají interactive:false (kliky se řeší
     hledáním nejbližšího bodu), takže přes CSS to nejde — musí se najít
     stejně jako u kliknutí.
     Na dotykovém displeji se nic takového neděje: tam žádné „najetí" není
     a zvětšovat tečku pod prstem, který zrovna klepl, je na obtíž. */
  var podKurzorem = null;
  function zvyrazniTecku(d) {
    /* UKAZOVÁTKO SE NASTAVUJE PŘED ZKRATKOU, ne za ní. Zkratka „nic se
       nezměnilo, není co překreslovat" má smysl pro styl tečky, ale
       ukazovátko drží i někdo jiný: nad nahloučenou tečkou ho nastavuje
       obsluha pohybu sama (žádná tečka se přitom nezvýrazňuje, takže
       podKurzorem zůstane null). Po odjezdu na prázdno se pak zvýraznění
       volalo s null, podKurzorem už null byl — a funkce se vrátila, aniž
       by ukazovátko zhasla. Zůstávalo tedy viset nad prázdnou mapou.
       Naměřeno: nejbližší tečka 62 px, a přesto „pointer". */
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
  /* Myš na mapě: obsluhy se navěsí, až mapa stojí. */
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
        // Užší tolerance než u kliknutí: myš míří přesně, a kdyby se zvýrazňovalo
        // i zdaleka, poskakovalo by to po mapě samo od sebe.
        var tol = Math.max(14, DOT_R + 8);
        if (best && bestDist <= tol * tol) { zvyrazniTecku(best); return; }
        zvyrazniTecku(null);
        /* NAD HROMÁDKOU SE NEZVÝRAZŇUJE JEDNA TEČKA. Slíbit konkrétní
           pozemek by byla lež: klepnutí pustí do hromádky, neotevře ho.
           Ukazovátko se ale změnit MUSÍ — něco se stane, a mlčení je na
           dotyku i u myši to nejhorší. Dřív se tu nedělalo vůbec nic
           a zkouška to chytila: „najel jsem na 40 teček a žádná
           nereagovala" (teček ve shlucích je v kraji skoro každá).
           Tolerance je TÁŽ jako u samotné tečky — pod kurzorem je tečka,
           ne hromádka. */
        if (nejblizsiClen(cp, tol)) mapEl.style.cursor = 'pointer';
      });
      map.on('mouseout', function () { zvyrazniTecku(null); });
    }
  });

  /* Nejbližší tečka, která patří do hromádky — do dané tolerance.
     Hledá se TEČKA, ne střed hromádky: měřit ke středu znamená sáhnout
     až o okruh shlukování jinam. */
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

  // Klik na tečku: canvas kliky nechytá, tak najdeme nejbližší viditelný bod ke kliknutí.
  // Interaktivní jsou JEN tečky ve vybraném kraji. Klik do jiného kraje ten kraj jen
  // vybere (předchozí se zamkne) — teprve další klik na tečku v něm otevře detail.
  var krajJustSelected = false; // klik, který právě přepnul kraj, neotevírá detail
  /* Klik do mapy: obsluha se navěsí, až mapa stojí. */
  azBudeMapa(function () {
    map.on('click', function (e) {
      // Výběr vlastního místa má přednost před vším ostatním: dokud je zapnutý,
      // klepnutí do mapy neotevírá pozemek ani nevybírá kraj.
      if (vybiramMisto) {
        vybiramMisto = false;
        document.body.classList.remove('vybiram-misto');
        // Stejná cesta jako u GPS: seznam se přepne na okolí, ne jen mapa.
        enterNearAt({ lat: e.latlng.lat, lng: e.latlng.lng }, false, null, 'seznam');
        return;
      }
      if (probudMapu()) return;
      if (krajJustSelected) { krajJustSelected = false; return; }
      // Tečky jsou klikací, když nejsou zamčené (po výběru kraje NEBO po přiblížení mapy).
      /* Hledá se jen mezi SAMOTNÝMI tečkami. Kdyby se hledalo mezi všemi,
         klepnutí vedle shluku by otevřelo pozemek, který je v něm schovaný —
         tedy jeden z dvaceti, vybraný náhodou podle vzdálenosti od prstu.
         Do shluku se vchází klepnutím na něj. */
      if (dotsLocked || (!lastSingles.length && !lastShluky.length)) return;
      var cp = e.containerPoint, best = null, bestDist = Infinity;
      for (var i = 0; i < lastSingles.length; i++) {
        var d = lastSingles[i];
        // Když je vybraný kraj, bereme jen jeho tečky; bez kraje (přiblíženo) bereme kteroukoli viditelnou.
        if (selectedKraj && d._gkraj !== selectedKraj) continue;
        var p = map.latLngToContainerPoint([d.lat, d.lng]);
        var dx = p.x - cp.x, dy = p.y - cp.y, dist = dx * dx + dy * dy;
        if (dist < bestDist) { bestDist = dist; best = d; }
      }
      // Prstem se přesně netrefíte na tečku — tolerance roste s velikostí tečky
      // (a tím i s přiblížením), aby se pozemek dal spolehlivě rozkliknout.
      var tol = Math.max(30, DOT_R + 26);
      if (best && bestDist <= tol * tol) { gotoInzerat(best); return; }

      // Netrefené klepnutí dřív neudělalo VŮBEC NIC — a to je na dotyku to
      // nejhorší: člověk klepne, nic se nestane, a neví, jestli je web
      // rozbitý nebo se netrefil. Když je poblíž nějaký pozemek, klepnutí
      // proto mapu přiblíží k němu; tečky se tím zvětší a další pokus už
      // sedne. Když poblíž není nic, mapa se nehne (přiblížit se do prázdna
      // by bylo horší než nic).
      /* A KDYŽ JE POD PRSTEM NAHLOUČENÁ TEČKA, PLATÍ TO SAMÉ. Hledalo se
         jen mezi samotnými tečkami, takže tam, kde shlukování zabralo,
         klepnutí neudělalo VŮBEC NIC: tečka je vidět, prst na ni klepne,
         a nic. Naměřeno po přechodu na okruh: v Jihočeském kraji je ve
         shlucích 114 teček ze 118, tedy skoro každá — a dvě zkoušky to
         zachytily („trefa do tečky otevře stránku pozemku", „netrefené
         klepnutí mapu přiblížilo").
         Klepnutí na nahloučenou tečku proto dělá totéž, co klepnutí na její
         odznak: pustí dovnitř. Tím se jen uznává, co člověk viděl. */
      var clen = nejblizsiClen(cp, tol);
      if (clen) { otevriShluk(clen.s); return; }

      /* PŘIBLÍŽIT SE MÁ K NEJBLIŽŠÍ TEČCE, ať je samotná, nebo ve shluku.
         Hledalo se jen mezi samotnými — a v kraji, kde se shluklo všechno,
         tedy nebylo k čemu: klepnutí vedle tečky neudělalo nic. Naměřeno
         v malém kraji: 29 nabídek, 5 odznaků, 0 samotných teček. */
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
      if (z >= 15) return;                       // dál už nemá smysl přibližovat
      map.setView([cil.lat, cil.lng], Math.min(15, z + 2), { animate: true });
    });
  });

  // Tečkovaná mapa: každý pozemek = tečka. Navíc obrysy krajů pro orientaci.
  var krajByName = {};
  // Na dotykových zařízeních není „myš pryč" → popisek kraje sám plynule zmizí.
  var isTouch = (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches) || ('ontouchstart' in window);
  /* Obrys kraje. Dřív tu byla i výplň podle počtu nabídek (čím víc,
     tím tmavší zelená). Majitel ji 27. 12. zrušil — „nechci to
     zelené, ať je to normálně bílé" — a s ní zmizela i funkce
     krajKrytí, která tu sytost počítala. Nezůstala tu zakomentovaná:
     mrtvý kód se nechává jen tam, kde se k němu někdo vrátí, a sem
     se vrátit nemá. */
  /* OBRYS MUSÍ BÝT VIDĚT, JINAK ČESKO NENÍ TVAR, ALE SKVRNA.
     Naměřeno 26. 10. na telefonu 390×844: republika zabírá 94 %
     šířky rámce, ale jen 40 % výšky (367×210 px v rámci 390×531) —
     nad ní i pod ní zůstává přes 160 px prázdna. To je dané tvarem:
     Česko je na šířku 1,75:1, telefonní rámec 0,73:1, takže se fit
     dělá podle šířky a svisle zbývá místo. Zúžit to nejde.
     Co jde, je udělat z té skvrny TVAR: linka 1,4 px při krytí 0,5 se
     na podkladu OSM ztrácela (majitel: „ta mapa prostě potřebuje
     nějaký říz"). Silnější a sytější obrys drží republiku pohromadě
     i v menšině záběru. */
  /* BÍLÁ MAPA, NE ZELENÁ (27. 12.).
     Ráno tu byla zelená sytost podle počtu nabídek (choropleth):
     čím víc nabídek, tím tmavší kraj. Majitel: „nechci to zelené,
     ať je to normálně bílé." Je to jeho web a má pravdu i v tom,
     že zelená je značka Parcelky — když ji nese i mapa, nenese už
     nic, co by se dalo odlišit, a celá obrazovka je jedna barva.
     Mapa je proto bílá: plochy krajů bílé, hranice tenká šedá
     linka. Kde jsou nabídky, ukazují jejich vlastní tečky; kolik
     jich je, řekne hlavička po výběru kraje. Zelená zůstala tomu,
     co je ovládání — tlačítkům, hlavičce, odkazům. */
  function styleKraj() {
    return { color: 'rgba(30,38,66,0.22)', weight: 1, fill: true,
      fillColor: '#FFFFFF', fillOpacity: 0.92 };
  }
  /* OKOLÍ SE ZTLUMÍ, ABY ČESKO VYSTOUPILO.
   *
   * Mapa byla plochá: Lipsko, Vídeň i Kalisz byly stejně výrazné jako
   * Jihlava, takže oko nemělo kam jít dřív. Podklad je přitom OSM, kde
   * cizina končí až na okraji dlaždice — republika se z něj sama
   * nevydělí. Ztlumit vnitřek nejde: tam leží to podstatné.
   *
   * Standardní řešení je opačné — ZÁVOJ PŘES ZBYTEK SVĚTA S DÍRAMI TAM,
   * KDE JE ČESKO. Dírami jsou prstence krajů z data/kraje.json, které
   * stejně načítáme kvůli obrysům; nic dalšího se nestahuje.
   *
   * Prstenců je patnáct, ne čtrnáct: Středočeský má druhý, přesně tam,
   * kde je Praha. Při pravidle „sudá/lichá" to vyjde správně — uvnitř
   * Prahy se protne svět, obrys Středočeského, jeho vnitřní prstenec
   * a obrys Prahy, tedy sudý počet, a Praha zůstane odkrytá. Vynechat
   * ten vnitřní prstenec by ji naopak zakrylo.
   *
   * Závoj má barvu plochy stránky, ne šedou: mapa tím přestane být
   * vystřižený obdélník a cizina se rozplyne do stránky. */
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
    // Obdélník přes celý svět; Leaflet si ho ořízne na výřez sám.
    var svet = [[-89, -179.9], [-89, 179.9], [89, 179.9], [89, -179.9]];
    return L.polygon([svet].concat(diry), {
      /* ZTMAVIT, NE PROSVĚTLIT. Napoprvé tu byla barva plochy stránky
         (#E3EFE7) na 0,66 — a změřeno to nedělalo NIC: podklad je už tak
         odbarvený a bledý, takže se bledým závojem nedá ztlumit. Čísla
         (jas v rozích výřezu proti středu, kde je Česko):

             bez masky   cizina 219, Česko 202  → cizina SVĚTLEJŠÍ, splývá
             bílá 0,55   cizina 232             → ještě horší
             tmavá 0,12  cizina 195             → rozdíl 7, málo
             tmavá 0,18  cizina 184             → rozdíl 18
             tmavá 0,26  cizina 169             → rozdíl 33, už dusí kontext

         26. 10. se závoj přitáhl z 0,18 na 0,22 (naměřeno v cizině
         195–200, tedy víc, než tabulka výš slibovala — podklad OSM
         se mezitím rozjasnil). Je to půl cesty k té mezi, za kterou
         už kontext dusí, a jde ruku v ruce se silnějším obrysem
         krajů: republika má být tvar, ne skvrna.

         Odstín je tmavý brandový tón, tentýž jako tmavý pás na stránce. */
      /* 27. 12.: 0,22 ZTMAVENÍ NESTAČILO. Na snímku z telefonu se nad
         republikou pořád četlo Potsdam, Leipzig, Wien, Bratislava
         a „województwo kujawsko-pomorskie" — a protože těch jmen je
         víc než našich, mapa vypadala jako mapa střední Evropy, na
         které někdo omylem nechal české odznaky.
         Velké realitní weby to řeší jinak než ztmavením: okolí je
         u nich JEDNOLITÁ SVĚTLÁ PLOCHA bez popisků a země, kterou
         hledáš, je jediné místo s kresbou. Závoj je proto světlý
         a hustý (plocha stránky na 0,88): cizí jména pod ním zmizí
         do mléka, hranice zůstane ostrá a Česko je tvar, ne skvrna.
         Měřeno na výřezu 390×608: jas v rozích 243 proti 214 uvnitř,
         takže uvnitř je kresba a venku klid — obráceně než dřív. */
      /* 27. 12.: ZÁVOJ KRYJE ÚPLNĚ. Na 0,94 pod ním pořád prosvítala
         cizí jména — na snímku 390×844 se daly přečíst Berlin,
         Chemnitz, Zielona Góra, Wien i Bratislava. Dokud nad mapou
         stály odznaky krajů, nikdo si jich nevšiml; na čistém
         přehledu („nechci tam nápisy krajů, má to být čisté") je
         to jediný text na obrazovce, a je celý o cizích zemích.
         Krytí je proto 1: venku je plocha stránky, uvnitř kresba.
         Česko tím přestalo být skvrna na mapě střední Evropy a je
         tvar ležící na stránce — a jména měst uvnitř (Praha, Brno,
         Ostrava) zůstala, protože po zrušení krajských popisků jsou
         jediné, podle čeho se člověk na mapě zorientuje. */
      stroke: false, fill: true, fillColor: '#EDF2EE', fillOpacity: 1,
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
          if (probudMapu()) return;   // první dotek mapu jen probudí
          if (selectedKraj !== f.properties.kraj) krajJustSelected = true; // přepnutí kraje neotevírá detail
          selectKraj(f.properties.kraj, false, true);   // jen mapa, karty zůstávají
        });
        /* Myš nad krajem: jen silnější obrys. Dřív se kraj podbarvil
           zeleně — to s bílou mapou nejde dohromady („nechci to
           zelené"), a zvýraznit se dá i tvarem. */
        layer.on('mouseover', function () { if (selectedKraj !== f.properties.kraj) { layer.setStyle({ weight: 2.4, color: '#1F5138', fillColor: '#FFFFFF', fillOpacity: 1 }); layer.bringToFront(); } });
        layer.on('mouseout', function () { prekresliKraje(); });
        // Dotyk: po 2 s popisek plynule zhasne, ať nezůstane „viset" a nebrání dalšímu klikání.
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
    /* OBRYSY DORAZILY — SROVNAT VÝŘEZ ZNOVU.
       fitAllCZ počítá měřítko z toho, co má po ruce: dokud nejsou
       obrysy krajů, bere polohy nabídek, a ty republiku nevyplňují
       (v Aši ani na Jablunkovsku nemusí být ani jedna). Vrstva krajů
       se staví později, takže se v té chvíli měřítko přepočítá —
       jinak zůstane to užší a země z rámce přeteče. */
    if (!selectedKraj && typeof fitAllCZ === 'function') fitAllCZ();
  }
  });
  // České skloňování: 1 pozemek · 2–4 pozemky · 5+ pozemků
  /* JAK SE TOMU, CO JE VE VÝPISU, ŘÍKÁ JEDNÍM SLOVEM.
   *
   * Tahle funkce skládá čtrnáct nápisů na úvodní stránce: počet
   * v patě panelu („Zobrazit 1 420 pozemků"), bubliny krajů na mapě,
   * popisky shluků, okolí, uložené. Dokud jsou v datech jen pozemky,
   * je „pozemků" správné a konkrétnější slovo než „nemovitostí".
   *
   * Od 5. 11. 2026 tam ale mohou ležet i byty a domy — a „2 310
   * pozemků", z nichž deset jsou byty, je nepravda na nejviditelnějším
   * místě webu. Rozhoduje proto obsah dat, ne přání: jediná nepozemková
   * nabídka přepne všech čtrnáct nápisů na „nemovitostí". Dnes je
   * výsledek znak za znakem tentýž jako dřív (všech 2 303 nabídek je
   * pozemek), takže se tím nic nerozbije a nic se nepřepíše naslepo.
   *
   * ROZHODUJÍ DATA, NE PRÁVĚ ZAPNUTÝ FILTR. Kdyby se slovo řídilo
   * výběrem, měnilo by se pod rukou při každém zakliknutí — a popisek
   * kraje na mapě by mluvil o něčem jiném než počet nad výpisem.
   *
   * Tvar pro nulu („0 pozemků", ne „0 pozemky") hlídá
   * scripts/test-mnozstvi.mjs, a to v obou větvích. */
  var VSE_POZEMKY = KAT ? KAT.vsePozemkove(KATEGORIE_VSE) : true;
  function plPozemek(n) {
    if (!VSE_POZEMKY) return n === 1 ? 'nemovitost' : (n >= 2 && n <= 4 ? 'nemovitosti' : 'nemovitostí');
    return n === 1 ? 'pozemek' : (n >= 2 && n <= 4 ? 'pozemky' : 'pozemků');
  }
  /** Název místa jde do innerHTML — projede se přes tohle, ať se do stránky
      nedá nic propašovat, i kdyby se data někdy braly odjinud. */
  function esc(x) {
    return String(x == null ? '' : x)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // Název kraje, jak se píše. Dvě výjimky: Praha není „Praha kraj" a Vysočina
  // se píše obráceně — „Kraj Vysočina". Jinde stačí přidat slovo kraj.
  function krajTitul(k) { return k === 'Praha' ? 'Praha' : (k === 'Vysočina' ? 'Kraj Vysočina' : k + ' kraj'); }
  function refreshKrajTips(vis) {
    krajCounts = {};
    vis.forEach(function (d) { var k = d._gkraj; if (!k) return; var o = krajCounts[k] || (krajCounts[k] = { total: 0 }); o.total++; o[d.type] = (o[d.type] || 0) + 1; });
    Object.keys(krajByName).forEach(function (k) {
      /* Kraje se přebarvují při každé změně počtů. Od 27. 12. je
         výplň bílá pro všechny („nechci to zelené"), takže na
         počtech nezáleží — přebarvení tu zůstává kvůli VYBRANÉMU
         kraji a kvůli závoji přes ostatní, které se po každém
         filtru musí srovnat. Vybraný kraj se vynechává: má vlastní
         styl (styleSelectedKraj) a přebarvení by ho smazalo. */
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
  /* =====================================================================
     SHLUKOVÁNÍ TEČEK
     Při pohledu na celou republiku leží 58 % teček pod jinou tečkou
     (změřeno na 1 971 nabídkách při zoomu 7: 1 149 překrytých, v
     nejhustším místě 24 přes sebe). Tečka, která vypadá jako jedna
     nabídka, jich je i dvacet — a rozklikne se z nich ta, která je
     náhodou nejblíž prstu. Se zvětšováním to klesá: zoom 9 → 24 %,
     zoom 12 → 4 %.
     Průsvitnost, kterou se to řešilo dosud (viz dotStyle), říká „tady je
     jich víc" jen barvou. Shluk to řekne číslem a dá se do něj vejít.

     POČÍTÁ SE VE SVĚTOVÝCH PIXELECH, ne v okně. Tím je výsledek nezávislý
     na posunu mapy: shluky se přepočítávají jen při změně přiblížení, ne
     při každém tažení — jinak by se při posunu překreslovaly tisíce
     značek a mapa by se sekala. */
  /* ODZNAK K TEČKÁM, NE MÍSTO NICH — a stálo mě to jeden celý pokus.
     Napoprvé jsem tečky shluky NAHRADIL. Při pohledu na celou republiku
     pak na mapě nezbyla ani jedna tečka (naměřeno: 0) a zkoušky to
     zachytily dvakrát — „mapa se načetla i s tečkami" a „tečky pozemků
     jsou na plátně opravdu vidět". Nebyl to špatně zvolený práh: 1 971
     nabídek na mapě široké 340 px se prostě překrývá při každé mřížce,
     takže z republiky zbyly balóny a zmizela hustota i zeměpis.
     Odznak se proto k tečkám PŘIDÁVÁ. Tečky zůstávají všechny; odznak
     s počtem se objeví jen tam, kde na sobě leží aspoň tři nabídky do
     18 px — tedy přesně tam, kde se prstem nedá trefit ta jedna, kterou
     člověk chce. Naměřeno, kolik jich vzniká: zoom 9 → 177 pro celou ČR,
     zoom 11 → 55, zoom 13 → 8; s přiblížením mizí samy. */
  /* OKRUH, NE MŘÍŽKA — a druhý pokus, protože ten první to jen posunul.
     Napoprvé tu byla mřížka 18 px a k ní opatrné slučování dvou buněk.
     Mřížka má ale švy: dvě tečky dvacet pixelů od sebe padnou každá do
     jiné buňky, a slučovací průchod směl spojit jen dva články, aby se
     nezřetězil. Jeden skutečný shluk se tím rozpadl na několik odznaků,
     které si pak ležely PŘES SEBE. Naměřeno na telefonu (350×625, zoom 8):
     ve Středočeském kraji 49 odznaků a z toho 44 párů přes sebe, dva
     nejbližší 10 px od sebe. Přesně ten „domeček z karet".

     Teď se neptá mřížka, ale okruh o velikosti prstu: kdo je do 38 px od
     semínka, patří k němu. Semínka se berou od nejhustšího místa a každá
     tečka se vezme JEN JEDNOU, takže se řetězit nemůže — shluk nikdy
     nepřeroste 76 px, a to je ta pojistka, kterou mřížka řešila zákazem
     slučování. Dvě semínka jsou od sebe vždycky dál než okruh, takže se
     jejich odznaky nemají čím překrývat.

     Tečky zůstávají všechny, odznak se k nim jen přidává — to platí dál
     a je to důvod, proč se tu nesmí nic „nahradit": při pohledu na celou
     republiku jich je 1 953 na mapě široké 350 px a bez teček by z ní
     zbyly balóny bez hustoty i zeměpisu. */
  /* OKRUH 38 → 56 A PRÁH 3 → 4 (26. 12.). Velké realitní mapy mají
     bublin málo a velkých; tady jich na Praze v přiblížení 12 bylo
     přes třicet, z toho spousta se dvojkou a trojkou. Okruh je nově
     stejný jako největší bublina, takže hromádka posbírá všechno, co
     by jí stejně leželo pod nohama, a trojice zůstane tečkami —
     tři tečky vedle sebe jsou čitelnější než bublina se třemi. */
  var SHLUK_OKRUH = 56;      // v pixelech: co je blíž k sobě, na to se prstem nezamíří
  var SHLUK_MIN = 4;         // od kolika nabídek na jedné hromádce má odznak smysl
  /* DRUHÝ PRŮCHOD NA TĚSNÉ DVOJICE. Po prvním průchodu zbývaly tečky,
     které se dotýkají, ale na tři nedosáhly: velký okruh vezme kus
     hromádky a to, co zbylo vedle, už není trojice. Naměřeno ve
     Středočeském kraji: 151 teček blíž než 16 px od jiné a bez odznaku
     (s mřížkou jich bylo 43 — v tomhle jediném byla mřížka lepší).
     Dvojice třicet pixelů od sebe odznak nepotřebuje, na tu se dá
     zamířit. Dvojice ČTYŘI pixely od sebe ano. Práh je proto vlastní:
     těsně u sebe stačí dvě. */
  var SHLUK_TESNY = 16;      // co je blíž než tohle, to se prstem nerozliší
  var SHLUK_TESNY_MIN = 2;
  /* VELIKOST HROMÁDKY NA JEDNOM MÍSTĚ. Odznaky se od 27. 12. nekreslí,
     ale slučování hromádek pořád potřebuje vědět, jak velké místo
     hromádka zabírá — podle toho se pozná, že by si dvě ležely přes
     sebe. Čte to slučování (viz spojPrekryvy) i
     slučování překryvů níž — a právě to je důvod, proč je to funkce
     a ne dvě čísla opsaná vedle sebe: mez „přes sebe" se musí hýbat
     s tím, co je nakreslené, jinak se jedno z nich tiše rozejde. */
  /* VĚTŠÍ BUBLINY, ZATO JICH BUDE MÍŇ (26. 12.). Stupně byly 28 / 33 /
     38 px a majitel je právem označil za malé: na prázdném kolečku se
     to neprojevilo, u plné bublinky s bílým číslem už vůbec ne. Velké
     realitní mapy jedou 32 až 56 px podle počtu — a hlavně míň bublin,
     protože mez „leží přes sebe" roste s jejich průměrem. Tady platí
     totéž: čtyři stupně, a protože se podle téhož čísla slučuje
     (velikostOdznaku níž v mezi překryvu), větší odznaky samy sloučí
     sousedy a koleček na obrazovce ubude. */
  function velikostOdznaku(n) { return n >= 200 ? 54 : (n >= 50 ? 46 : (n >= 10 ? 40 : 34)); }
  /* Barva okruhu kolem vybraného místa. Jedno místo pro tři kruhy
     (výběr okolí, uložené místo, okruh na hlavní mapě) — dokud to byly
     tři zápisy, dva z nich byly hnědé a třetí zelený. */
  function barvaOkruhu() {
    return (window.PKKarta && window.PKKarta.tokenBarva)
      ? window.PKKarta.tokenBarva('--brand-live', '#2C7150') : '#2C7150';
  }
  var ODZNAK_NEJVIC = 54;    // největší kolečko, jaké velikostOdznaku vrátí
  /* MEZERA MEZI BUBLINAMI: 2 → 12 px (26. 12.). Dvě bubliny se dřív
     směly skoro dotýkat, a tak jich na Praze v přiblížení 12 zbylo
     přes třicet — hustá zrnitá kaše, kterou majitel právem vytkl.
     Velké realitní mapy mají bublin málo a velkých; tahle jedna
     konstanta to zařídí, protože mez „leží přes sebe" je zároveň
     mez slučování: větší mezera = víc sloučení = míň bublin. */
  var ODZNAK_MEZERA = 12;
  /* ODZNAKY SI NESMÍ LEŽET PŘES SEBE.
     Dva průchody hromádek zaručují, že každá tečka skončí nejvýš
     v jednom odznaku. O vzdálenosti STŘEDŮ nezaručují nic: první
     hromádka má těžiště tam, kde se její tečky kupí, a hromádka
     vedle ní (z druhého, těsného průchodu) může mít těžiště dvacet
     pixelů od něj — při kolečkách 28 px je to sedm pixelů přes sebe.
     Naměřeno na telefonu (350×625, Vysočina, zoom 8): 38 nabídek,
     6 odznaků, jeden pár 21 px od sebe.
     Slučuje se proto NA NÁSLEDKU, ne na mřížce: dokud se dva odznaky
     překrývají, splynou v jeden a střed se spočítá váženě podle počtu
     členů. Tím odznak neuteče od toho, co zastupuje.
     Předchůdce tohohle místa byla mřížka 18 px, kde se slučovat smělo
     JEN DVAKRÁT, aby se to nezřetězilo — a výsledek byl „domeček
     z karet": jeden skutečný shluk se rozpadl na 49 odznaků a 44 párů
     si leželo přes sebe. Strop na kola tady proto není pravidlo, ale
     POJISTKA proti nekonečné smyčce; smyčka končí tím, že se celé kolo
     obešlo bez jediného sloučení, a to je zároveň důkaz, že nezbyl
     žádný překryv: buňka rejstříku je velká jako největší možná mez,
     takže devět buněk kolem pokryje všechno, co může zavazet. Kolikáté
     kolo to bylo, web vystavuje (PK_SHLUKY.kol) — aby se na stropu
     nedalo skončit tiše. */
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
    /* `doslo` je to, co se o smyčce dá ověřit zvenčí: skončila kolem BEZ
       JEDINÉHO sloučení, a tím je dokázáno, že žádný překryv nezbyl.
       Kdyby se vracelo jen číslo kola, dal by se strop stáhnout na jedno
       kolo a zkouška by to nepoznala — strop by prostě nebyl „překročen". */
    return { hrom: hrom, slouceno: slouceno, kol: kol, doslo: tah === 0 };
  }
  var shlukLayer = null;
  azBudeMapa(function () { shlukLayer = L.layerGroup(); });

  /* ---------- CENOVKY NA PŘIBLÍŽENÉ MAPĚ ---------------------------
   *
   * Majitel 18. 12. 2026 s fotkou cizí mapy: „když člověk přiblíží, mapa
   * by měla nějak vypadat jako na fotce — čistě a přehledně." Na té
   * fotce nejsou tečky, ale CENY: u každé nabídky štítek „7,4 mil. Kč“
   * obarvený podle toho, jestli je cena dobrá, průměrná, nebo vyšší.
   *
   * PROČ TO DÁVÁ SMYSL PRÁVĚ PŘI PŘIBLÍŽENÍ. Tečka odpovídá na „kde to
   * je“. Jakmile je vidět ulice, tahle otázka je zodpovězená a nastupuje
   * druhá: „za kolik“. Dosud se na ni dalo odpovědět jedině tak, že
   * člověk na tečku klepl, přečetl cenu, vrátil se a klepl na další.
   *
   * AŽ OD PŘIBLÍŽENÍ 14 a nejvýš STROP_CENOVEK kusů. Štítek je
   * dvacetkrát větší než tečka: při pohledu na okres by se jich přes
   * sebe naskládaly stovky a z mapy by nebylo vidět nic. Když se do
   * výřezu nevejdou, zůstanou tečky — mapa se nesmí zhoršit tím, že se
   * ji snažím zlepšit.
   *
   * BARVA JE Z TÉHOŽ MODELU jako odznak u ceny na stránce nabídky
   * (PK_CENY.percentil). Dva výpočty téhož na webu nejsou: kdyby si
   * mapa počítala vlastní, dřív nebo později by u jednoho pozemku
   * svítila zelená na mapě a „Vyšší cena“ na stránce. */
  var cenovkyLayer = null;
  azBudeMapa(function () { cenovkyLayer = L.layerGroup(); });
  /* 14 → 13 (25. 12.). Štítek s cenou je to, kvůli čemu se na mapu
     kouká, a do zoomu 14 se člověk dostane až po třech přiblíženích.
     Níž než na 13 to nejde: pod mezí se kreslí tečky a jejich TVAR
     (kolečko prodej, kosočtverec dražba, trojúhelník exekuce) je
     druhá řeč mapy — na zoomu 11, kde má tečka 8 px, se už tvar
     nepozná (naměřeno, scripts/test-tvary.mjs: kosočtverec měl první
     řádek 2 px). Mez 13 nechává tečkám zoom 12 s desetipixelovou
     tečkou, kde tvar drží.
     Strop počtu (STROP_CENOVEK) hlídá, aby z toho nebyla kaše: kde se
     jich do výřezu vejde víc než sedmdesát, zůstanou tečky — mez tedy
     může jít dolů, aniž by se mapa zhoršila. Naměřeno na okrese
     (zoom 12, 430 px): ve výřezu 18 až 44 nabídek, tedy pod stropem. */
  /* CENY MÍSTO TEČEK UŽ OD JEDENÁCTKY (26. 12.). Předloha, kterou
     majitel posílá od začátku, je mapa plná cenovek — a ta se do
     třináctky skoro nikdy nedostala: na telefonu je okres zhruba
     devítka, město desítka, takže člověk viděl modré puntíky s počty
     a cenovky jen když se prokliká až do ulic. Strop 70 štítků
     a vyhýbání se překryvu zůstávají, takže kde by z toho byla kaše,
     spadne to zpátky na tečky samo. */
  /* CENOVKY NASTOUPILY MÍSTO KOLEČEK S POČTY (27. 12.).
     Majitel: „nejsou tam žádné počty, nechci tam ty kruhy." Odznaky
     shluků („157", „115", „85") tím skončily — a s nimi by z mapy po
     výběru kraje zbyly jen tečky, tedy právě ta „kaše", kvůli které
     odznaky kdysi vznikly. Nastupuje na jejich místo to, co si majitel
     sám vyžádal podle předlohy: CENA. Štítek řekne víc než počet —
     číslo v kolečku je o mapě, cena je o nabídce.
     Práh je proto 9 (hned po výběru kraje, dřív 11) a strop se
     nepoužívá na vypnutí, ale na výběr: rozmisťuje se nejvýš 140
     nejzajímavějších nabídek ve výřezu a vejde se jich tolik, kolik
     je místa. Dřív se nad 70 nabídkami ve výřezu štítky VYPNULY
     úplně — a to je přesně ten případ, kdy by se hodily nejvíc. */
  var PRAH_CENOVEK = 9;         // od jakého přiblížení se místo teček ukazují ceny
  var STROP_CENOVEK = 140;      // kolik nabídek se vůbec zkouší rozmístit
  /* Svítí teď cenovky? Drží se to tady, protože o tom musí vědět
     legenda pod mapou: dokud se barvy štítků nevysvětlí, je to jen
     barevná veselice. Překresluje se jen při ZMĚNĚ stavu — legenda se
     staví z dat a přestavovat ji při každém posunu mapy by bylo
     plýtvání. */
  var cenovkyZap = false;
  function oznamCenovky(zap) {
    if (cenovkyZap === zap) return;
    cenovkyZap = zap;
    /* KDYŽ SVÍTÍ CENY, SHLUKY ZTIŠÍ (26. 12.).
       Naměřeno na Praze v přiblížení 12: třináct cenovek a k tomu
       pětadvacet bílých koleček s počty. Dvě různé řeči na jedné
       mapě — a ta hlasitější (bílý kotouč s tlustým prstencem
       a stínem) říká to méně zajímavé. Předloha, kterou majitel
       posílá, má na mapě JEN ceny. Shluky nemizí (bez nich by se
       tisíc nabídek nedalo ukázat), ale ustoupí do pozadí: tenčí
       prsten, menší písmo, žádný stín. Dělá to třída na obalu mapy,
       ať se nemusí překreslovat každá značka. */
    try {
      var ob = document.querySelector('.map-canvas') || document.getElementById('map');
      if (ob) ob.classList.toggle('ceny-sviti', !!zap);
    } catch (e) {}
    if (typeof prekresliLegendu === 'function') prekresliLegendu();
  }

  /* Cena na štítek: krátce, ať se vejde. „7,4 mil. Kč“, „480 tis. Kč“.
     Pod milion se zaokrouhluje na tisíce, nad milion na desetiny
     milionu — přesnost na koruny tu nikdo nečte a štítek by byl dvakrát
     delší. Celé číslo je o klepnutí dál. */
  function cenaNaStitek(c) {
    var n = Number(c);
    if (!isFinite(n) || n <= 0) return null;
    if (n >= 1e6) {
      var mil = n / 1e6;
      var cis = mil >= 100 ? Math.round(mil) : Math.round(mil * 10) / 10;
      /* NEZLOMITELNÁ MEZERA PŘED JEDNOTKOU, jako všude na webu: číslo
         a „mil. Kč" patří k sobě a na úzké pilulce by se jinak mohly
         rozejít na dva řádky. Hlídá scripts/test-sazba.mjs. */
      return String(cis).replace('.', ',') + '\u00a0mil.\u00a0Kč';
    }
    if (n >= 1e4) return Math.round(n / 1e3) + '\u00a0tis.\u00a0Kč';
    return fmt(Math.round(n)) + '\u00a0Kč';
  }

  /* Stupeň ceny pro barvu štítku. Vrací klíč, ne barvu: barvy patří do
     stylopisu, aby se daly přebarvit na jednom místě (a aby na ně
     platil tmavý režim). */
  function stupenCenovky(d) {
    if (!d || !(d.price > 0)) return 'nic';
    if (d.type === 'drazba' || d.type === 'exekuce') return 'drazba';
    if (d.podil) return 'nic';          // cena za podíl se s ostatními nesrovnává
    var pc = dealInfo(d);
    if (!pc) return 'nic';
    if (pc.pct <= 35) return 'ok';
    if (pc.pct >= 65) return 'vys';
    return 'stred';
  }

  /* POSUN DO STRANY. Štítek smí uhnout o 24 px vlevo nebo vpravo, když
     mu přímo nad bodem (ani pod ním) místo nezbylo. Ocásek přitom
     ZŮSTANE NAD BODEM — proto se posun předává do CSS jako `--ocas`
     a špička se o tutéž vzdálenost vrací zpátky; jinak by štítek
     ukazoval vedle a čtyři ceny u sebe by se nedaly přiřadit.
     Naměřeno na přiblížené Praze (41 nabídek ve výřezu, zoom 16, okno
     420 px): se dvěma polohami jich šlo postavit 8, se šesti 10.
     Málo? Je, ale zbytek nebrání nedostatek poloh — brání mu shluky
     a ovládání mapy, které tam opravdu jsou. Lepší deset čitelných
     cen než dvacet přes sebe. */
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
      /* NULOVÁ VELIKOST A POSUN AŽ V CSS. Leaflet staví značku
         `transform: translate3d(…)` na obalu — kdyby se na témž prvku
         posouvalo ještě ze stylopisu, přepsalo by to polohu a štítky by
         se slily do rohu mapy. Obal je proto bod bez rozměru a vlastní
         štítek se nad něj zvedne uvnitř (.pk-cenovka). Text má různou
         délku, takže šířku stejně nelze spočítat dopředu. */
      iconSize: [0, 0], iconAnchor: [0, 0]
    });
    var mk = L.marker([d.lat, d.lng], { icon: ikona, keyboard: true, title: popis, alt: popis,
      riseOnHover: true, zIndexOffset: 300 });
    mk.on('click', function (e) {
      /* Zastavit se to musí, jinak klepnutí propadne do mapy a ta si
         vybere NEJBLIŽŠÍ tečku — což u překrytých štítků bývá jiná
         nabídka, než na kterou člověk klepl. */
      if (e && e.originalEvent) L.DomEvent.stop(e.originalEvent);
      if (probudMapu()) return;
      gotoInzerat(d);
    });
    mk.on('keypress', function (e) {
      if (e.originalEvent && (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ')) gotoInzerat(d);
    });
    return mk;
  }

  /* ŠÍŘKA ŠTÍTKU SE MĚŘÍ, NEODHADUJE (27. 12.).
     Stálo tu „délka textu × 6,4 px + 18" — a to je u tučného písma
     s tabulkovými číslicemi málo: „440 tis. Kč" vyšlo na 88 px,
     ve skutečnosti má 96. Rozmisťování si proto myslelo, že je mezi
     štítky místo, a dva se na 1 280 px překryly (chytila to
     scripts/test-cenovky.mjs).
     Měří se tedy doopravdy — přes plátno, což nic nekreslí
     a nevyvolá přepočet stránky. Písmo a odsazení se přečtou
     z jednoho skutečného štítku jednou za život stránky; kdyby
     se stylopis změnil, změří se podle něj samo. */
  var _mericCtx = null, _mericFont = '700 12px system-ui', _mericOkraj = 26;
  function sirkaStitku(text) {
    try {
      if (!_mericCtx) {
        var pl = document.createElement('canvas');
        _mericCtx = pl.getContext('2d');
        var zk = document.createElement('span');
        zk.className = 'pk-cenovka';
        zk.style.position = 'absolute';
        zk.style.visibility = 'hidden';
        zk.textContent = '0';
        document.body.appendChild(zk);
        var st = getComputedStyle(zk);
        _mericFont = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
        _mericOkraj = (parseFloat(st.paddingLeft) || 0) + (parseFloat(st.paddingRight) || 0)
          + 2 * (parseFloat(st.borderLeftWidth) || 0) + 6;   // 6 px rezerva na stín a vlas
        document.body.removeChild(zk);
      }
      _mericCtx.font = _mericFont;
      return Math.ceil(_mericCtx.measureText(text).width) + _mericOkraj;
    } catch (e) {
      return text.length * 7.2 + 24;   // kdyby plátno nebylo, raději o kus víc
    }
  }

  /* Které nabídky dostanou štítek. Vrací pole těch, které ho dostaly —
     volající jim pak nekreslí tečku, ať pod štítkem nesvítí puntík. */
  function renderCenovky(singles, shluky) {
    if (!cenovkyLayer) return [];
    cenovkyLayer.clearLayers();
    /* CENOVKY SVÍTÍ OD VÝBĚRU KRAJE, NE OD ČÍSLA (27. 12.).
       Práh na přiblížení byl 11, pak 9 — a pořád pozdě: výběr kraje
       přiblíží jen na 7,75 (naměřeno na 390 px, Středočeský kraj),
       takže po klepnutí na kraj nebylo na mapě nic než tečky. Dokud
       nad nimi stála kolečka s počty, nevadilo to; ta ale skončila
       („nechci tam ty kruhy"), a tečky samy jsou přesně ta kaše,
       kvůli které kolečka kdysi vznikla.
       Rozhoduje proto ZÁMĚR, ne číslo: jakmile si člověk vybere kraj,
       ptá se na nabídky, a odpovědí je cena. Na přehledu republiky
       (zamčené tečky) se nekreslí nic — tam se ptá, kde hledat. */
    var zap = false;
    try { zap = !dotsLocked || map.getZoom() >= PRAH_CENOVEK; } catch (e) { zap = false; }
    if (!zap || !singles || !singles.length) {
      if (map.hasLayer(cenovkyLayer)) map.removeLayer(cenovkyLayer);
      oznamCenovky(false);
      try { window.PK_CENOVKY = { zap: false, kusu: 0 }; } catch (e) {}
      return [];
    }
    /* JEN CO JE OPRAVDU VE VÝŘEZU. `singles` je celý filtr, tedy klidně
       dva tisíce nabídek po celé republice; štítek má smysl jen pro to,
       na co se člověk dívá. */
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
    if (!vidno.length) {
      if (map.hasLayer(cenovkyLayer)) map.removeLayer(cenovkyLayer);
      oznamCenovky(false);
      try { window.PK_CENOVKY = { zap: false, kusu: 0, veVyrezu: 0,
        duvod: 'nic ve výřezu' }; } catch (e) {}
      return [];
    }
    /* ŠTÍTKY SE NESMÍ PŘEKRÝVAT. Dvě ceny přes sebe nepřečte nikdo —
       a na mapě vypadají jako chyba. Rozmisťuje se proto hladově: jde se
       po pořadí důležitosti a štítek se postaví jen tam, kde se vejde
       vedle už postavených. Komu místo nezbude, zůstane tečka; při
       dalším přiblížení se vejde i on.
       POŘADÍ JE PODLE TOHO, CO ČLOVĚK HLEDÁ: nejdřív výhodné ceny, pak
       ostatní, a v rámci skupiny levnější napřed. Kdyby se šlo prostě
       po datech, zakrývaly by nejdražší nabídky ty levné — tedy přesně
       naopak, než proč se na mapu někdo dívá.
       Šířka se odhaduje z délky textu (6,4 px na znak + 18 px rámeček):
       změřit ji doopravdy by znamenalo prvek nejdřív vykreslit a pak
       zase odebrat, a to při každém posunu mapy. */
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
    /* Rozmisťuje se jen začátek pořadí. Projít pět set nabídek
       a u každé zkoušet, jestli se vejde, stojí čas při každém
       posunu mapy — a vejde se jich stejně tolik, kolik je místa.
       Pořadí je podle toho, co člověk hledá (výhodné ceny napřed),
       takže se uříznou ty nejméně zajímavé. */
    if (kandidati.length > STROP_CENOVEK) kandidati = kandidati.slice(0, STROP_CENOVEK);
    /* MÍSTO POD ODZNAKY JE ZABRANÉ. Odznak shluku („11") se kreslí na
       tytéž souřadnice a štítek přes něj by schoval počet — vidět na
       snímku z Prahy, kde „10,5 mil. Kč" leželo přes jedenáctku.
       Obdélníky odznaků se proto do rozvrhu vloží PŘEDEM; štítky se pak
       rozmisťují kolem nich. */
    var obsazeno = [];
    if (shluky && shluky.length) {
      for (var sh = 0; sh < shluky.length; sh++) {
        var bodS;
        try { bodS = map.latLngToContainerPoint([shluky[sh].lat, shluky[sh].lng]); } catch (e) { continue; }
        var vel = velikostOdznaku(shluky[sh].cleny.length) / 2;
        obsazeno.push({ x1: bodS.x - vel, x2: bodS.x + vel, y1: bodS.y - vel, y2: bodS.y + vel });
      }
    }
    /* A STEJNĚ TAK MÍSTO POD OVLÁDÁNÍM MAPY — a okraj mapy vůbec.
       Na snímku z přiblížené Prahy visely dvě ceny přes tlačítka
       „Celá ČR / Okolí / Vrstvy" a tři další byly u kraje uříznuté
       („8,3 mi…"). Štítek u kraje je k ničemu dvakrát: nepřečte se
       a ještě vypadá jako vada vykreslení. Obě věci řeší jedno
       pravidlo — štítek musí být CELÝ uvnitř mapy a nesmí ležet na
       ničem, co nad mapou plave. */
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
    } catch (e) { /* bez obalu se jen nic nerezervuje */ }
    function uvnitrMapy(bx) {
      if (!rozmer) return true;
      return bx.x1 >= 4 && bx.y1 >= 4 && bx.x2 <= rozmer.x - 4 && bx.y2 <= rozmer.y - 4;
    }
    var ozna = [];
    for (var j = 0; j < kandidati.length; j++) {
      var k = kandidati[j];
      var bod;
      try { bod = map.latLngToContainerPoint([k.d.lat, k.d.lng]); } catch (e) { continue; }
      var sir = sirkaStitku(k.text), vys = 24;
      /* DVĚ MÍSTA, KAM SE ŠTÍTEK VEJDE: nad bod (výchozí) a pod něj.
         S jedinou možností zbylo z 42 nabídek na obrazovce jen 6
         štítků — odznaky shluků místo nad body prostě zabraly. Druhá
         poloha je levná a vrací většinu zpátky; dál už se nehledá,
         protože štítek musí u svého bodu zůstat poznatelně. */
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
      /* Pořadí poloh: nejdřív rovnou nad bodem, pak pod ním, teprve
         potom se uhýbá do stran — štítek má u svého bodu zůstat co
         nejblíž, posun je nouzovka, ne výchozí stav. */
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
    /* Průhled pro zkoušky — stejně jako PK_SHLUKY. Z DOM se nedá
       spolehlivě poznat, KTERÁ nabídka ke štítku patří. */
    try {
      window.PK_CENOVKY = { zap: true, kusu: ozna.length, veVyrezu: vidno.length,
        /* Kolik jich muselo zůstat tečkou, protože by leželo přes sebe.
           Z DOM se to nepozná a bez toho čísla by se nedalo poznat, že
           se rozmisťování zaseklo. */
        skryto: vidno.length - ozna.length,
        prah: PRAH_CENOVEK, strop: STROP_CENOVEK,
        stupne: ozna.map(function (x) { return stupenCenovky(x); }),
        /* Kde štítek patří. Z DOM se to spočítat nedá: štítek se
           kreslí NAD svým bodem, takže jeho střed leží o kus výš —
           u kraje to vyjde za hranicí a zkouška by hlásila „cenovka
           mimo kraj" tam, kde je všechno v pořádku. */
        body: ozna.map(function (x) { return { lat: x.lat, lng: x.lng, kraj: x._gkraj || null }; }) };
    } catch (e) {}
    return ozna;
  }
  var lastSingles = [];      // tečky, které NEJSOU ve shluku — jen ty se dají trefit
  var lastShluky = [];       // a hromádky, do kterých se vchází klepnutím
  /* Tečka → hromádka, do které patří. Hledá se pak nejbližší TEČKA (ne
     střed hromádky) a teprve u ní se zeptá, jestli je samotná: členové
     leží až na okraji okruhu, takže měřit k středu znamená sáhnout o 38 px
     jinam. Z toho vycházela tolerance 52 px u myši, a ta je na myš, která
     míří přesně, absurdně velká — kurzor pak ukazoval na hromádku i tam,
     kde nebylo nic. */
  var lastCleny = [];

  /* Hromádky v pixelech: okruh o velikosti prstu, semínka od nejhustšího
     místa, každá tečka se vezme JEN JEDNOU. Tím se nemůže zřetězit —
     hromádka nikdy nepřeroste dvojnásobek okruhu. Volá se dvakrát,
     s různým okruhem i prahem, a co zbylo z prvního průchodu, jde do
     druhého. */
  function hromadky(body, R, MIN) {
    var R2 = R * R, i, j;
    /* Mřížka tu je jen jako rejstřík na hledání sousedů, ne jako pravidlo,
       co s čím patří — buňka je velká jako okruh, takže stačí projít devět
       buněk kolem.
       KLÍČ JE ČÍSLO a rejstřík je Map, ne obyčejný objekt se řetězcovým
       klíčem. Napoprvé tu bylo `cx + '/' + cy` a shlukování celé republiky
       trvalo 44 ms při zoomu 12 (stará mřížka 4,8 ms). Skládání
       třiceti tisíc řetězců za jedno překreslení je při každém posunu
       a přiblížení znát — a plynulost mapy je zrovna to, co se tu
       spravuje. */
    var bunky = new Map();
    var SIR = 1 << 16;      // víc buněk, než se na mapu vejde
    function kl(x, y) { return Math.floor(x / R) * SIR + Math.floor(y / R); }
    for (i = 0; i < body.length; i++) {
      if (body[i].vzato) continue;
      var k = kl(body[i].x, body[i].y);
      var c = bunky.get(k);
      if (c) c.push(i); else bunky.set(k, [i]);
    }
    var volne = [];
    for (i = 0; i < body.length; i++) if (!body[i].vzato) volne.push(i);
    /* SOUSEDÉ SE POČÍTAJÍ JEN JEDNOU. Množina teček do okruhu se
       slučováním nemění — mění se jen to, které z nich jsou už vzaté.
       Napoprvé se okolí počítalo dvakrát: raz na hustotu, raz na semínko.
       Druhý průchod si proto ze seznamu jen odfiltruje vzaté. */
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
    /* Semínka od nejhustšího místa: odznak pak stojí tam, kde se nabídky
       opravdu kupí, a ne na okraji hromádky.
       Pořadí musí být DANÉ, ne dané pořadím v datech — jinak by se odznaky
       při témže pohledu pokaždé rozložily jinak, jakmile robot data
       přeskládá. Při shodné hustotě rozhoduje poloha. */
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

  /* Barva odznaku podle toho, co v něm PŘEVAŽUJE — táž paleta jako tečky
     i legenda.
     DŘÍV TU STÁLO „dražba a exekuce mají přednost i v menšině" a bez
     jakékoli podmínky: stačila jedna jediná exekuce a celý odznak zčervenal.
     U hrstky nabídek to dává smysl — jedna dražba ze tří je třetina a má
     termín, který nikdo nechce přehlédnout. U kraje to byla lež.
     Naměřeno na datech: z 2 014 nabídek je 1 852 na prodej (92 %),
     127 dražeb (6 %) a 35 exekucí (1,7 %). Těch pětatřicet exekucí je
     rozsypaných po republice tak, že skoro každý kraj aspoň jednu má —
     a dvanáct ze čtrnácti krajových odznaků proto svítilo vínově nebo
     oranžově nad kobercem modrých teček. Mapa tvrdila „tady jsou dražby",
     zatímco pod ní bylo z devíti desetin zboží na prodej.
     Přednost tedy zůstává, ale jen dokud je ta menšina znát: od čtvrtiny
     hromádky výš. V pěti nabídkách je jedna dražba vidět, ve čtyřech
     stech je to šum — a ten šum stejně vidět je, protože tečky pod
     odznakem zůstávají všechny a mají svou barvu. */
  var SHLUK_MENSINA = 0.25;
  /* BARVA BUBLINY SE ŠIPKOU NAHORU: INKOUSTOVÁ, NE ZÁKLADNÍ.
     V bublině stojí bílé číslo. Na základních barvách typů je bílá
     slabá — změřeno: dražba 3,67 : 1, „od majitele" 4,89, obecní
     záměr 5,22, a protože se barva ještě míchala s 18 % bílé
     (color-mix), spadlo to na 2,85 / 3,55 / 3,66. Mez pro text téhle
     velikosti je 4,5. Inkoustové varianty (-ink), které web už má
     a používá je pro text na světlém, dávají s bílou 7,0 až 8,3.
     Proč to žádná zkouška nechytila: kontrast se měří z vypočtených
     barev pozadí a `color-mix()` vrací Chromium jako `color(srgb …)`,
     což parser v scripts/test-kontrast.mjs neuměl přečíst — bral to
     jako průhledno a měřil bílou proti podkladu mapy. Parser to teď
     umí a tahle bublina je první, co odhalil. */
  /* V REŽIMU „PODLE CENY" SE BUBLINA ŘÍDÍ CENOU, NE DRUHEM.
     Majitel 2. 11.: „když rozkliknu podle ceny, neočekávám, že tam
     zůstanou bubliny [podle druhu], ale sladí se to dle ceny."
     Měl pravdu a byla to tichá vada: mapa se přebarvila, ale patnáct
     největších shluků zůstalo modrých „na prodej" — a právě ty jsou
     v celostátním pohledu to největší, co je na mapě vidět. Režim se
     tím tvářil, že nefunguje.
     Proč to nechytila zkouška barev: ta čte PLÁTNO (tečky kreslí
     canvas), kdežto bublina je HTML značka vedle plátna. Kontrola
     „barvy druhů v cenovém režimu zmizí" tedy platila, jen ne o tom,
     co bylo nejvíc vidět.
     Bere se MEDIÁN poloh členů, ne průměr: jedna nesmyslně drahá
     nabídka by průměr utáhla a bublina nad čtyřmi sty pozemky by
     lhala. Členové bez ceny za metr se do mediánu nepočítají; když
     ji nemá nikdo, zůstane šedá — táž, jakou mají jejich tečky. */



  /* Klepnutí na shluk mapu PŘIBLÍŽÍ NA JEHO ČLENY, ne o pevný počet
     stupňů: shluk může být dvě tečky vedle sebe i dvacet roztažených přes
     půl okresu a jedno pevné přiblížení by sedělo jen jednomu z toho.
     Když jsou všechny členy na jednom místě (tentýž bod v datech), rámec
     by měl nulovou velikost — tam se jen přiblíží o kus. */
  function otevriShluk(s) {
    var z = map.getZoom();
    var b = L.latLngBounds(s.cleny.map(function (d) { return [d.lat, d.lng]; }));
    var cil = z + 2;
    if (b.isValid() && !b.getNorthEast().equals(b.getSouthWest())) {
      try { cil = map.getBoundsZoom(b, false, L.point(40, 40)); } catch (e) { cil = z + 2; }
    }
    /* NIKDY VEN. Napoprvé tu bylo fitBounds a hned za ním kontrola
       „nezůstal zoom stejný?" — jenže fitBounds animuje, takže se zoom
       četl ještě před změnou a obě volání si šla po krku. Naměřeno:
       klepnutí na shluk mapu ODDÁLILO z 8 na 7,5. Klepnutí na shluk má
       jediný smysl: ukázat, co je uvnitř. Cíl se proto spočítá dopředu
       (getBoundsZoom nic neanimuje) a nikdy není menší než o stupeň blíž.
       Horní mez 16 je tam, kde se pozemky stejně přestanou překrývat. */
    /* A nikdy o víc než tři stupně naráz. Rámec kolem tří nabídek, které
       leží osmnáct pixelů od sebe, vychází na obrovské přiblížení —
       naměřeno: jedno klepnutí přeneslo mapu ze zoomu 8 na 13, tedy
       dvaatřicetkrát blíž. Na to už jednou přišla stížnost („když
       kliknu, extrémně mě to přiblíží"). Kdo chce dál, klepne znovu. */
    cil = Math.max(z + 1, Math.min(16, Math.min(cil, z + 3)));
    map.setView(b.isValid() ? b.getCenter() : L.latLng(s.lat, s.lng), cil, { animate: true });
  }

  function renderDots(vis) {
    /* Stupnice se počítá z TOHO, CO JE PRÁVĚ VIDĚT. Kdyby stála na všech
       datech, po zafiltrování na jeden okres by všechny tečky vyšly
       stejně — a barva by přestala nést informaci právě tam, kde se
       člověk dívá nejpozorněji. */
    /* DOKUD NESTOJÍ MAPA, NENÍ KAM KRESLIT — a není to chyba: výpis se
       vykresluje dřív než ona (viz azBudeMapa() výš). Pojistka sedí
       tady, a ne u volajících, protože volající jsou tři a každý jiný:
       updateMapView(), obsluha zoomend a lockDots(). Ten poslední je
       důvod, proč tu pojistka JE: lockDots() se dostane ke slovu už
       při načtení z openFromUrl(), tedy u každého, kdo přijde
       s odkazem `?q=` nebo `?druh=` — a tam ještě dotLayer neexistuje.
       Naměřeno 22. 10.: „Cannot read properties of null (reading
       'clearLayers')" a na mapě pak chyběly i okruh a hlídané místo.
       Překreslí se to samo: postavMapu() zavolá updateMapView(). */
    if (!dotLayer) return;
    prepocitejStupnici(vis);
    if (rezimBarvy === 'cena') resizeDots();
    dotLayer.clearLayers();
    shlukLayer.clearLayers();
    // Tečky VŽDYCKY všechny: hustota, zeměpis i najetí myší zůstávají.
    vis.forEach(function (d) { dotLayer.addLayer(markers[d._id]); });
    /* PŘEHLED CELÉ REPUBLIKY: JEDNA ZNAČKA NA KRAJ.
       Dřív se tu prostě skončilo — při pohledu na celou ČR se
       neshlukovalo vůbec nic, protože „odznak by na nic neukazoval,
       klepnutí stejně vybírá kraj". Výsledek je vidět na snímku od
       člověka: 1 996 teček přes sebe, z republiky jedna modrá kaše
       a nic, na co se dá zamířit. Naměřeno na telefonu (mapa 350×625,
       zoom 6): všech 1 996 teček na obrazovce a 1 145 z nich má souseda
       blíž než 8 px.
       Shlukovat je zeměpisně by tu smysl nedávalo: při tomhle zoomu
       vyjde odznak se 586 členy někde mezi obcemi a neříká nic. Otázka
       u přehledu republiky totiž není „co je tahle tečka", ale „kde mám
       hledat" — a odpověď na ni je kraj. Klepnutí do mapy tady vybírá
       kraj, takže značka nedělá nic navíc: dělá TOTÉŽ, jen je vidět,
       nese počet a trefí se do ní prst.
       Tečky zůstávají všechny: hustota a zeměpis jsou to, proč mapa je. */
    ladPodklad(dotsLocked);     // přehled republiky je bez dlaždic, viz ladPodklad
    if (dotsLocked) {
      renderCenovky(null);        // přehled republiky: ceny nemají co říct
      lastSingles = vis; lastShluky = []; lastCleny = [];
      var podleKraje = {};
      for (var ki = 0; ki < vis.length; ki++) {
        var kd = vis[ki], kk = kd._gkraj || krajOf(kd);
        if (!kk) continue;
        if (!podleKraje[kk]) podleKraje[kk] = [];
        podleKraje[kk].push(kd);
      }
      /* Těžiště NABÍDEK, ne kraje. Střed kraje umí padnout tam, kde žádné
         nejsou (Středočeský má uprostřed Prahu), a značka by pak
         ukazovala na prázdno. */
      var znacky = Object.keys(podleKraje).map(function (kn) {
        var cl = podleKraje[kn], sl = 0, sn = 0;
        for (var i = 0; i < cl.length; i++) { sl += cl[i].lat; sn += cl[i].lng; }
        return { kraj: kn, cleny: cl, lat: sl / cl.length, lng: sn / cl.length };
      });
      /* PŘEHLED REPUBLIKY NENESE ŽÁDNÉ ODZNAKY (27. 12.).
         Vývoj téhle jedné plochy za jediný den: tmavá kolečka
         s počtem („660", „567") → majitel: „ty číslice nad tím tam
         nechci, je to hnus" → pilulky se jmény krajů → ty se na
         telefonu překrývaly do hromady („Liberecký" uříznutý
         „Ústeckým", „Moravskoslezský" z půlky mimo obrazovku), což
         není vada rozestrkávání, ale počtů: republika zabírá na
         displeji 390 px asi 390 × 200 px, tedy 78 000 px², a čtrnáct
         pilulek potřebuje přes 37 000 px² → majitel: „nechci tam
         nápisy krajů, má to být čisté."
         Čisté to tedy je. Na přehledu republiky nestojí nad mapou
         nic: kde jsou nabídky, ukazují jejich vlastní tečky,
         jak se kraj jmenuje, ukáže popisek při klepnutí,
         a co je v něm, se dozví ten, kdo ho vybere. Shluky se
         odznakem se kreslí až po výběru kraje, tedy od přiblížení,
         kde je na ně místo.
         Odznaky nejsou ani v přiblížení: tam mluví cenovky. */
      /* JEDNA VÝJIMKA: PRAHA (a každý kraj, který je na displeji
         menší než prst). Naměřeno na 390 px: pražský obrys má
         11 × 9 px. Dokud nad ní stál odznak, měla Praha terč 48 px;
         bez odznaku by se na přehledu nedala vybrat vůbec.
         Dostane tedy neviditelný terč 44 px — nic se nekreslí
         (krytí 0,001 je pod prahem vidění, ale plocha zůstane
         klikatelná), takže přehled je pořád čistý a Praha se dá
         trefit. Měří se v pixelech, ne podle jména: až se mapa bude
         kreslit menší nebo větší, pravidlo platí dál. */
      znacky.forEach(function (z) {
        var vrstva = krajByName[z.kraj];
        if (!vrstva || !vrstva.getBounds) return;
        var bb;
        try { bb = vrstva.getBounds(); } catch (e) { return; }
        var hr = map.latLngToContainerPoint(bb.getNorthEast());
        var dl = map.latLngToContainerPoint(bb.getSouthWest());
        var sir = Math.abs(hr.x - dl.x), vys = Math.abs(hr.y - dl.y);
        if (Math.min(sir, vys) >= 44) return;
        var terc = L.circleMarker([z.lat, z.lng], {
          radius: 22, weight: 0, opacity: 0, fillOpacity: 0.001,
          fillColor: '#0F5C3B', className: 'pk-kraj-terc',
          interactive: true, bubblingMouseEvents: false
        });
        terc.bindTooltip(krajTitul(z.kraj), { sticky: true, direction: 'top', className: 'kraj-tip' });
        terc.on('click', function (e) {
          if (e && e.originalEvent) L.DomEvent.stop(e.originalEvent);
          if (probudMapu()) return;
          if (selectedKraj !== z.kraj) krajJustSelected = true;
          selectKraj(z.kraj, false, true);
        });
        shlukLayer.addLayer(terc);
      });
      if (!map.hasLayer(shlukLayer)) shlukLayer.addTo(map);
      try {
        /* Rozpad po druzích. Odznaky nad kraji už nejsou, ale tohle
           je jediné místo, kde se zvenčí dá zjistit, co v kterém
           kraji leží — čtou to zkoušky mapy. */
        window.PK_SHLUKY = { krajove: true, shluky: Object.keys(podleKraje).map(function (kn) {
          var t = {};
          for (var q = 0; q < podleKraje[kn].length; q++) {
            var ty = podleKraje[kn][q].type; t[ty] = (t[ty] || 0) + 1;
          }
          return { kraj: kn, n: podleKraje[kn].length, typy: t }; }), samotne: [] };
      } catch (e) {}
      return;
    }
    /* Průhled pro zkoušky. Kolik odznaků vzniklo a co do nich patří, se
       z DOM poznat nedá: členové shluku leží až na okraji okruhu, tedy
       daleko za kolečkem odznaku. Sonda, která si to počítala z poloh,
       hlásila jako „nedosažitelné" i tečky, které shluk v pořádku
       zastupuje. Web proto říká přímo, co spočítal — stejně jako už
       vystavuje PK_MAPA. */
    /* A JEN Z VYBRANÉHO KRAJE. Tečky mimo něj jsou ztlumené schválně —
       „nejdou rozkliknout, takže by jen přetahovaly pozornost" (viz
       dotStyle). Odznaky se ale počítaly ze všech viditelných, takže
       vybraný kraj zůstal z drobných teček, kdežto kolem něj svítila
       čtyřicítka výrazných koleček s počty. Reflektor přesně naopak, než
       má být — vidět na snímku průchodu Vysočinou. Shlukuje se proto jen
       to, na co se dá klepnout; zbytek zůstává tečkami. */
    var klikatelne = selectedKraj
      ? vis.filter(function (d) { return d._gkraj === selectedKraj; })
      : vis;
    var tPred = (window.performance && performance.now) ? performance.now() : 0;
    var v = shlukni(klikatelne);
    var tShluk = tPred ? performance.now() - tPred : -1;
    /* Co je mimo kraj, zůstává mezi samotnými tečkami: hledání nejbližší
       tečky si je stejně odfiltruje samo (stejná podmínka na _gkraj). */
    lastSingles = selectedKraj
      ? v.samotne.concat(vis.filter(function (d) { return d._gkraj !== selectedKraj; }))
      : v.samotne;
    lastShluky = v.shluky;
    /* CENOVKY MÍSTO TEČEK, KDYŽ JE PŘIBLÍŽENO. Tečka pod štítkem by
       koukala zpod jeho rohu jako smítko, takže komu štítek vznikl,
       tomu se tečka z vrstvy vyjme. Zbytek (nad stropem, mimo výřez,
       bez ceny) zůstává tečkou — mapa nemá nikdy zmizet. */
    /* ŠTÍTEK SMÍ DOSTAT I TO, CO JE V HROMÁDCE (27. 12.).
       Dřív se cenovky nabízely jen samotným tečkám (lastSingles),
       protože nad hromádkami stála kolečka s počty a štítek by jim
       ležel přes číslo. Kolečka skončila — a s nimi ten důvod.
       Naměřeno hned po jejich zrušení: ve Středočeském kraji se
       rozmístila JEDINÁ cenovka z 572 nabídek, protože 560 z nich
       bylo v hromádkách a do výběru se vůbec nedostalo.
       Nabídnou se proto všechny; kolik se jich vejde, rozhodne
       rozmisťování, které hlídá, aby si štítky neležely přes sebe. */
    var sCenovkou = renderCenovky(klikatelne);
    for (var qi = 0; qi < sCenovkou.length; qi++) {
      var mq = markers[sCenovkou[qi]._id];
      if (mq && dotLayer.hasLayer(mq)) dotLayer.removeLayer(mq);
    }
    lastCleny = [];
    for (var ci = 0; ci < v.shluky.length; ci++) {
      var cs = v.shluky[ci];
      for (var cj = 0; cj < cs.cleny.length; cj++) lastCleny.push({ d: cs.cleny[cj], s: cs });
    }
    /* KDYŽ SVÍTÍ CENOVKY, TEČKY POD ODZNAKY UŽ NIC NEŘÍKAJÍ. Tečka je na
       mapě proto, aby bylo vidět, KDE a KOLIK toho je — jenže od chvíle,
       kdy nad hromádkou stojí odznak s počtem a kolem něj ceny, je to
       přesně ta informace, kterou nese odznak. Zůstaly by stovky puntíků
       mezi štítky a z „čistě a přehledně" by nebylo nic (vidět na snímku
       z Prahy, zoom 16: 23 štítků a asi 150 teček mezi nimi).
       Tečku si nechává jen to, co odznak ani štítek nemá — tedy nabídky,
       na které se štítek nevešel. Pod prahem cenovek se nemění nic. */
    /* ČLEN SHLUKU UŽ SVOU TEČKU NEKRESLÍ (26. 12.).
       Dosud se tečky členů schovávaly jen tehdy, když svítily cenovky
       (od zoomu 13). Pod tím prahem se kreslilo OBOJÍ: odznak s počtem
       A pod ním všechny jeho tečky. Naměřeno na Praze po klepnutí na
       kraj (zoom 10, mapa 430×600): 13 odznaků a pod nimi 654 teček,
       z toho 418 s nejbližším sousedem do 8 px. Na snímku je z toho
       modrá kaše s koláčky navrchu — a majitel na ni ukázal jako na
       hlavní vadu mapy.
       Shluk přitom přesně proto vzniká: JEDNA značka za hromádku, na
       kterou se dá klepnout a která nese počet. Hustotu říká pořád,
       jen číslem místo skvrny. Co do shluku nespadlo (samotné nabídky),
       tečku má dál — a po přiblížení se shluky rozpadají, takže teček
       přibývá přesně tak, jak jich ubývá v odznacích. */
    /* ODZNAKY SE NEKRESLÍ (27. 12.) — „nejsou tam žádné počty,
       nechci tam ty kruhy". Shlukování ale zůstává: drží se v něm,
       co leží na sobě, takže klepnutí do hromádky pořád ví, co pod
       ním je (lastCleny), a cenovky se podle něj rozmisťují. Co se
       změnilo, je vykreslení — místo kolečka s počtem je nad
       hromádkou cena, a tečky členů proto zůstávají na mapě.
       Dřív se mazaly, protože je kolečko stejně zakrylo. */
    for (var cq = 0; cq < lastCleny.length; cq++) {
      var mc = markers[lastCleny[cq].d._id];
      if (mc && !dotLayer.hasLayer(mc)) dotLayer.addLayer(mc);
    }
    if (!map.hasLayer(shlukLayer)) shlukLayer.addTo(map);
    try {
      window.PK_SHLUKY = {
        /* ROZPAD PO DRUZÍCH I TADY (27. 12.). Hromádky se nekreslí —
           odznaky s počty majitel zrušil — ale pořád drží, co leží
           na sobě. Zvenčí se to z DOM poznat nedá, takže to web
           hlásí sám; čte to scripts/test-mapa.mjs. */
        shluky: v.shluky.map(function (x) {
          var t = {};
          for (var i = 0; i < x.cleny.length; i++) {
            var ty = x.cleny[i].type || 'sale';
            t[ty] = (t[ty] || 0) + 1;
          }
          return { lat: x.lat, lng: x.lng, n: x.cleny.length, typy: t };
        }),
        /* v.samotne, NE lastSingles: v lastSingles jsou i tečky mimo
           vybraný kraj, které se při klepnutí odfiltrují stejně jako
           u shlukování. Sonda je počítala jako „nedosažitelné" a hlásila
           u Jihočeského kraje 423 z 454, přestože se na ně vůbec nemíří. */
        samotne: v.samotne.map(function (x) { return { lat: x.lat, lng: x.lng }; }),
        /* Kolik to trvalo. Shlukování se počítá při každém posunu i
           přiblížení, takže je to rozdíl mezi plynulou mapou a mapou,
           která „skáče" — a jediný způsob, jak to uhlídat, je měřit to. */
        ms: Math.round(tShluk * 10) / 10,
        vstupu: klikatelne.length,
        /* Kolik odznaků spolu splynulo, protože by si leželo přes sebe,
           a na kolikáté kolo to dopadlo. Bez druhého čísla by se nedalo
           poznat, že se slučování zastavilo na pojistce. */
        slouceno: v.slouceno,
        kol: v.kol,
        doslo: v.doslo
      };
    } catch (e) {}
  }
  /* ---------- VÝBĚR OKOLÍ Z MAPY ------------------------------------
   *
   * Tady bývalo KRESLENÍ VÝBĚRU PRSTEM: po mapě se tahem nakreslil
   * mnohoúhelník a podle něj se filtrovalo. Majitel 2. 11.: „když
   * kliknu na kreslení a přiblížení, je to úplně k ničemu — radši to
   * nahradíme tlačítky, funkcí, kterou používáme u Pozemky v okolí."
   *
   * Co z toho padlo: kreslení muselo na dobu tahu vypnout tažení,
   * dvojklik, pinch i kolečko, protože prst kreslí do SOUŘADNIC MAPY —
   * jakmile se mapa pod rukou pohne, zbytek tvaru vznikne jinde než
   * jeho začátek. Vypnout to všechno ale nestačí: rozjetá animace
   * přiblížení se tím nezastaví, a dokud doběhne, vrací přepočet bodu
   * souřadnice cílového výřezu, zatímco prst jede po tom, co je ještě
   * vidět. Z tvaru pak vznikne vějíř trojúhelníků, který nevybírá nic
   * rozumného. Přesně to měl majitel na obrazovce.
   *
   * ČÍM SE TO NAHRADILO: tlačítko otevře TÝŽ výběr místa a okruhu
   * (otevriVyberMista) jako „Pozemky v okolí" nad mapou. Je to jedna
   * funkce se dvěma cestami k ní — u výpisu a přímo v mapě.
   *
   * CO SE TÍM ZTRATILO, A PŘIZNÁVÁ SE TO: kruh odpovídá na „kolem
   * čeho", ne na „podél téhle řeky" nebo „mezi dálnicí a lesem".
   * Tohle kreslení umělo a okruh to neumí. Rozhodnutí je majitelovo:
   * tvar, který se na přiblížené mapě rozsype, nevybere nic — a to je
   * horší než výběr, který umí jen kruh. */
  var okruhBtn = document.getElementById('map-okruh');
  if (okruhBtn) okruhBtn.addEventListener('click', function () { otevriVyberMista(); });

  /* ---------- VRSTVY ÚŘADŮ NA HLAVNÍ MAPĚ ---------------------------
   *
   * Hranice parcel, územní plán, záplavové území, bonita půdy a ochrana
   * přírody tu byly jen v mapě u JEDNOTLIVÉHO pozemku — tedy až na konci
   * cesty, když si člověk nějaký vybral. Na hlavní mapě, kde se teprve
   * rozhoduje, KAM jet, nebyly vůbec. Přitom „kde je záplavová oblast"
   * nebo „kde je chráněná krajina" je otázka do přehledu, ne do detailu.
   *
   * NA CIZÍ SERVERY SE NESAHÁ, DOKUD SI O VRSTVY ČLOVĚK NEŘEKNE.
   * Stránka pozemku zkouší služby hned při otevření mapy — tam je to
   * obhajitelné, protože mapu otevírá ten, kdo si vybral konkrétní
   * pozemek. Hlavní mapa je ale první, co každý návštěvník uvidí, a
   * ochrana-udaju.html slibuje, že dokud mapu u pozemku neotevře,
   * nepředá se cizím službám nic. Zkouška se proto spustí až po
   * klepnutí na „Vrstvy" — a ten slib platí dál.
   *
   * TLAČÍTKO SE UKÁŽE AŽ PO PŘIBLÍŽENÍ. Nejnižší z vrstev začíná na
   * zoomu 10, takže při pohledu na celou republiku by to byl přepínač,
   * po kterém se nic nestane — a to je horší než přepínač, který tam
   * není. */
  var vrstvyBtn = document.getElementById('map-vrstvy');
  var vrstvyPanel = document.getElementById('map-vrstvy-panel');
  var mapSheet = document.getElementById('map-sheet');
  var vrstvyRada = document.getElementById('map-vrstvy-rada');
  var vrstvyZive = {};
  var vrstvyNacteno = false;
  var VRSTVY_OD_ZOOMU = 10;

  /* SCHOVÁVÁ SE ŘADA, NE TLAČÍTKO. Tlačítko „Vrstvy" otevírá celý panel
     („co je na mapě vidět"), takže musí být po ruce vždycky — podklad
     a barvy teček se dají přepnout i při pohledu na celou republiku.
     Vrstvy úřadů ale při takovém oddálení nevykreslí ani jedna (nejnižší
     začíná na zoomu 10), takže by to byl přepínač, po kterém se nic
     nestane; mizí tedy jen ta jedna řada uvnitř panelu. */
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
        /* NAD PODKLAD, POD TEČKY. Stálo tu bringToBack() s úmyslem
           „vrstva je podklad, ať nepřekryje tečky pozemků" — jenže
           tečky kreslí Leaflet v jiné vrstvě plátna (overlay/marker
           pane), která je nad dlaždicemi vždycky. bringToBack() tedy
           žádné tečky nechránilo a jen poslalo vrstvu POD LETECKOU
           MAPU, kde ji nikdo nevidí.
           Naměřeno v prohlížeči: po zapnutí „Hranice parcel" měl
           kontejner vrstvy z-index 0 a podklad 1 — dlaždice se stáhly
           a byly neviditelné. Tlačítko přitom zezelenalo, takže to
           vypadalo, že vrstva běží. Přesně na tohle si majitel webu
           stěžoval („nefunguje vrstvení a tlačítko hranice parcel").
           Dvojka je mezi podkladem (1) a ostatními vrstvami plátna,
           takže vrstva je vidět a tečky pořád nad ní. */
        if (v.setZIndex) v.setZIndex(2);
        vrstvyZive[def.id] = v;
        b.classList.add('on');
        b.setAttribute('aria-pressed', 'true');
      }
    });
    if (vrstvyPanel) vrstvyPanel.appendChild(b);
  }

  if (vrstvyBtn && vrstvyPanel && mapSheet) {
    /* Panel se zavírá i klepnutím mimo něj — jinak by na malém displeji
       zůstal viset přes mapu a člověk by hledal, čím ho zavřít. */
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

    /* NA SLUŽBY ÚŘADŮ SE NESAHÁ BEZ VYŽÁDÁNÍ — a otevření panelu
       vyžádání NENÍ. Dokud byly vrstvy za vlastním tlačítkem, klepnutí
       na ně znamenalo „chci vrstvy" a zkouška služeb se spustila rovnou.
       Od chvíle, kdy je v jednom panelu i podklad a barvy teček, by to
       znamenalo, že kdo si jen přepne na letecký snímek, pošle pět
       dotazů na servery úřadů. To je proti tomu, co web o sobě píše
       v zásadách soukromí (a hlídá scripts/test-vrstvy-mapa.mjs).
       V řadě proto čeká tlačítko a teprve ono se ptá. */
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
      /* Modul se dotahuje až po klepnutí na „Zkusit, které vrstvy jedou".
         Příznak se přitom NESMÍ nastavit dřív, než je modul v ruce —
         jinak by se po neúspěšném dotažení druhé klepnutí mlčky vrátilo
         a panel by zůstal viset na hlášce. */
      if (!window.PK_VRSTVY) {
        vrstvyPanel.textContent = 'Zkouším, které vrstvy odpovídají…';
        dotahniModul('vrstvy', 'PK_VRSTVY').then(nactiVrstvy, function () {
          vrstvyPanel.textContent = 'Vrstvy se nepodařilo načíst. Zkuste panel zavřít a otevřít znovu.';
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
        /* Mlčet by bylo horší než to říct: člověk by čekal přepínače,
           které nikdy nepřijdou. Věta říká, co se stalo — ne že je něco
           s jeho mapou. */
        if (!vse || !vse.length) {
          vrstvyPanel.textContent = 'Vrstvy úřadů teď neodpovídají. Mapa i tak funguje.';
        }
      }).catch(function () {
        vrstvyPanel.textContent = 'Vrstvy úřadů teď neodpovídají. Mapa i tak funguje.';
      });
    }
    /* Vrstvy úřadů se překreslují podle přiblížení, takže potřebují mapu;
       panel a tlačítko jsou obyčejný DOM a stojí hned. */
    azBudeMapa(function () {
      map.on('zoomend', vrstvyViditelnost);
      vrstvyViditelnost();
    });
  }

  // Vždy: tečky pozemků + obrysy krajů přes ně
  function updateMapView() {
    if (mapaCeka) { clearTimeout(mapaCeka); mapaCeka = 0; }
    /* Dokud nestojí mapa, není co kreslit — a není to chyba: výpis se
       vykresluje dřív než ona. postavMapu() tohle zavolá, až bude.
       Vrstvy (dotLayer, shlukLayer) se zakládají ve frontě, takže
       podmínka na `map` mluví i o nich. */
    if (!map) return;
    if (krajLayer && !map.hasLayer(krajLayer)) krajLayer.addTo(map);
    renderDots(lastVis);
    if (!map.hasLayer(dotLayer)) dotLayer.addTo(map);
    if (krajLayer) krajLayer.bringToBack();
    // Závoj patří úplně dolů — nad dlaždice, pod obrysy krajů i tečky.
    if (maska && map.hasLayer(maska)) maska.bringToBack();
  }
  /* TEČKY SE PŘEKRESLUJÍ AŽ ZA VÝPISEM, NE PŘED NÍM.
     ------------------------------------------------------------------
     syncMarkers() stojí uprostřed renderList(), tedy DŘÍV, než se karty
     zapíšou do stránky. Dokud se uvnitř rovnou kreslila mapa, čekal
     výpis na 1 930 teček, obrysy krajů a závoj — a na telefonu je
     přitom mapa v základním pohledu schovaná
     (.map-app.mv-seznam .map-holder{display:none}), takže se čekalo
     na něco, co nikdo nevidí.

     Naměřeno (telefon 390 px, slabá linka, procesor ×4): updateMapView()
     179–214 ms ve dvou voláních při startu. Data pro výpis (lastVis)
     se nastaví dál okamžitě — odkládá se jen kreslení.

     KDO SI MAPU VYŽÁDÁ, DOSTANE JI HNED. mapaTed() čekající kreslení
     provede okamžitě; volá se odtud všude, kde se po překreslení sahá
     na mapu ve stejném kroku. Bez toho by to byla tichá vada: tečky
     o jeden snímek pozadu se na obrazovce nepoznají, ale v měření ano. */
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
    if (typeof updateKrajHead === 'function') updateKrajHead(); // počet v nadpisu drží krok s filtry
  }

  // Oddálí mapu tak, aby byla vidět celá rozloha nabídek (celá ČR).
  // Přizpůsobí se velikosti displeje – na mobilu i na počítači.
  var czBounds = null;
  function fitAllCZ() {
    if (!map) return;
    if (!czBounds) czBounds = L.latLngBounds(DATA.map(function (d) { return [d.lat, d.lng]; }));
    if (!czBounds.isValid()) return;
    /* REPUBLIKA MÁ VYPLNIT RÁMEC, NE PLAVAT V EVROPĚ (27. 12.).
       Majitel poslal snímek z telefonu: polovinu mapy zabíraly Lipsko,
       Vídeň, Budapešť a Záhřeb, republika seděla uprostřed jako
       ostrůvek. Nebyla to náhoda, byla to matematika fitBounds:
       Česko je 490 km široké a 280 km vysoké, tedy na ležato, kdežto
       mapa na telefonu stojí (350 × 625 px). fitBounds hledá zoom,
       při kterém se rozloha vejde do OBOU rozměrů — a protože užší je
       šířka, vyjde zoom podle ní a nad i pod republikou zbude přes
       200 px cizí krajiny.
       Velké realitní weby to dělají opačně: území vyplní rámec a co
       přeteče, se ořízne. Zoom se proto počítá ze ŠÍŘKY (bounds
       zúžený na vodorovný pruh), svisle se přetečení nechá uříznout.
       Strop 9 zůstává — výš by přehled přestal být přehledem. */
    var sirkovy = L.latLngBounds(
      [czBounds.getCenter().lat - 0.02, czBounds.getWest()],
      [czBounds.getCenter().lat + 0.02, czBounds.getEast()]);
    var zc = 7;
    /* Záporné odsazení: republika smí o kousek přetéct do stran.
       Na telefonu je mapa vysoká 608 px a republika při přesném
       vejití vysoká jen 200 — zbytek je prázdno. Patnáct pixelů
       přetečení na každé straně ji zvětší, Cheb i Ostrava zůstanou
       vidět (oba leží přes 30 km od hranice výřezu). */
    /* ZOOM SE POČÍTÁ, NE HÁDÁ (27. 12.). getBoundsZoom zaokrouhluje
       DOLŮ na krok zoomSnap (0,25), takže uměl republiku zmenšit až
       o 16 % — na snímku 390 px byla široká 365 px a po stranách
       zbývalo prázdno, přestože se o patnáct pixelů směla přetéct.
       Měřítko se proto spočítá přímo z šířky: kolik pixelů má
       republika při zoomu 8 a kolikrát se to musí zvětšit, aby
       vyplnila okno. Zaokrouhluje se na NEJBLIŽŠÍ čtvrtstupeň, ne
       dolů, takže se republika spíš o kousek přetáhne, než aby
       plavala. Strop 9 zůstává — výš by přehled přestal být
       přehledem. */
    try {
      /* Měří se OBRYS, který se kreslí, ne poloha nabídek: v Aši ani
         na Jablunkovsku žádná být nemusí, a republika by se pak
         ořízla přesně tam, kde ji oko hledá. Teprve když obrysy
         nejsou po ruce, rozhodnou data. */
      var ram = czBounds;
      try { if (krajLayer && krajLayer.getBounds && krajLayer.getBounds().isValid()) ram = krajLayer.getBounds(); }
      catch (e) {}
      var stred = ram.getCenter();
      var zap = map.project(L.latLng(stred.lat, ram.getWest()), 8);
      var vych = map.project(L.latLng(stred.lat, ram.getEast()), 8);
      var siroko = Math.abs(vych.x - zap.x);
      /* Celá šířka minus 8 px na každé straně, a ŽÁDNÉ zaokrouhlení:
         Leaflet umí i zlomkový stupeň, tak ať republika sedne na
         pixel přesně. Zaokrouhlení dolů na čtvrtstupeň ji zmenšovalo
         až o 16 %, nahoru zas uřízlo Aš i Ostravu. */
      var okno = Math.max(120, map.getSize().x - 16);
      zc = siroko > 0 ? 8 + Math.log(okno / siroko) / Math.LN2 : 7;
      /* Nekešovat: dokud nestojí vrstva krajů, rozhodují polohy
         nabídek a ty jsou užší než republika. Kdyby se tahle užší
         míra uložila do czBounds, zůstala by tam napořád a země by
         z rámce přetékala — naměřeno na 1 280 px: mapa 845 px
         široká, republika 871, tedy 13 px uříznutých na každé
         straně. Při dalším volání (viz obnovRamec) se spočítá
         znovu, už z obrysů. */
    } catch (e) { zc = 7; }
    zc = Math.max(6, Math.min(9, zc));
    map.setView(czBounds.getCenter(), zc, { animate: false });
  }
  azBudeMapa(fitAllCZ);

  /* ---------- Výběr kraje: nejdřív kraj, teprve pak klikací tečky ----------
     Dokud si člověk nevybere kraj, jsou tečky (pozemky) zamčené a klepnutí
     vždy trefí kraj — i tam, kde přes něj leží kulička. Po výběru kraje se
     přiblížíme a tečky se stanou interaktivní. Nadpis kraje nahoře napoví, kde je.

     Ten zámek NERUŠIT. Změřeno na ostrých datech (webmercator, stejná projekce
     jako Leaflet): při pohledu na celou ČR (zoom 7) je jednoznačně trefitelných
     jen 13,7 % teček — medián tečky má pod prstem 3 další, nejhorší 30. Kdyby
     první klepnutí rovnou otevíralo pozemek, v drtivé většině by otevřelo ten,
     na který člověk nemířil.

     A proto podtitul kraje ukazuje na SEZNAM, ne na tečky: po výběru kraje je
     55–57 % teček zakrytých jinou z víc než poloviny, takže mezi nimi prstem
     vybrat nejde. Zvednutí stropu přiblížení to nespraví — kraj se na telefon
     prostě nevejde blíž (překryv klesne ze 76,8 % jen na 75,5 %). Mapa je tu
     na orientaci, vybírá se ze seznamu. */
  var selectedKraj = null;
  var nearMode = false, userPos = null, userMarker = null, nearCircle = null;
  var krajHintEl = document.getElementById('kraj-hint');
  var krajHeadEl = document.getElementById('kraj-head');
  var nearBtn = document.getElementById('map-near');
  // Sroluj rovnou k mapě, ať je hned vidět, že se něco děje (jinak se zdá, že tlačítko „nic nedělá").
  // Odrolovat k mapě tak, aby začínala POD lepivou hlavičkou. Prosté
  // scrollIntoView ji zarovná na úplný vrch okna, kde jí hlavička ukousne
  // horních ~70 px — přesně pruh, ve kterém je nápověda „Klepněte na kraj"
  // a tlačítko „Celá ČR".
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
  /* „Pozemky v okolí" otevře rovnou mapu, na které si člověk místo ukáže.
     Dřív se nejdřív ptalo na polohu — a když ji prohlížeč nedal (na iPhonu
     se zakázanou polohou vždycky), skončilo to okénkem „napište obec",
     tedy prací navíc místo slíbeného usnadnění. Poloha se tím neztrácí:
     uvnitř výběru je pořád tlačítko „Moje poloha", jen už na ní nic nestojí. */
  if (nearBtn) nearBtn.addEventListener('click', function () { otevriVyberMista(); });
  // Vzdálenost pozemku od uživatele (km) — pro řazení „nejblíž ke mně".
  function kmFromUser(d) {
    return userPos ? kmOd(userPos, d) : Infinity;
  }
  // Vybraný kraj: silnější obrys a lehké podbarvení, ať je jasně vidět,
  // ve kterém kraji se hledá.
  /* VYBRANÝ KRAJ JE ZNAČKOVĚ ZELENÝ, NE MODRÝ (26. 12.).
     Obrys vybraného kraje byl #2E42B4 — sytá modř, která na webu není
     nikde jinde. Vedle značkové zeleně (obrysy krajů, tlačítka, odznaky)
     to vypadalo jako cizí prvek z jiné aplikace, a hlavně to říkalo
     „pozor, chyba" tam, kde se nic nestalo. Výběr se pozná sytější
     zelenou a tlustší čarou; odlišení od nevybraných krajů dělá závoj
     přes ně (styleKrajMimo), ne jiná barva. */
  function styleSelectedKraj(layer) { layer.setStyle({ weight: 2.6, color: '#1F5138', fillColor: '#FFFFFF', fillOpacity: 0 }); layer.bringToFront(); }
  // Ostatní kraje, když je nějaký vybraný: překryjeme je světlým závojem.
  // Podklad pod nimi zešedne a oko jde samo tam, kde jsou nabídky.
  function styleKrajMimo() { return { color: 'rgba(30,38,66,0.16)', weight: 1, fill: true, fillColor: '#F4F2ED', fillOpacity: 0.42 }; }
  // Přebarví kraje podle toho, který je vybraný (nebo žádný).
  function prekresliKraje() {
    if (!krajLayer) return;
    krajLayer.eachLayer(function (l) {
      var k = l.feature && l.feature.properties && l.feature.properties.kraj;
      if (selectedKraj && k === selectedKraj) styleSelectedKraj(l);
      else l.setStyle(selectedKraj ? styleKrajMimo() : styleKraj(k));
    });
  }
  // Zámek teček: dokud není vybraný kraj, klik na tečku ignorujeme (klik pod tečkami vybere kraj).
  var dotsLocked = true;
  function lockDots(lock) {
    var zmena = dotsLocked !== lock;
    dotsLocked = lock;
    mapEl.classList.toggle('kraj-lock', lock);
    // Odznaky se kreslí jen u klikacích teček, takže přepnutí zámku je
    // musí nechat přepočítat — jinak by po výběru kraje chyběly až do
    // prvního přiblížení.
    if (zmena && typeof renderDots === 'function' && lastVis) renderDots(lastVis);
  }
  var BACK_BTN = '<button class="kh-back" type="button" aria-label="Zpět"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg></button>';
  function updateKrajHead() {
    if (krajHeadEl) {
      if (okoliAktivni()) {
        /* Hlavička musí říct PŘESNĚ to, co je pod ní vidět. Dřív tu stálo
           „314 pozemků do 50 km od vás", zatímco v seznamu byla celá
           republika — a padesátka nesouvisela s okruhem, který si člověk
           nastavil. Teď je to jedno číslo: kolik je v okruhu, a ten okruh
           je tentýž, podle kterého se filtruje. */
        var km = mojeMisto.km || 10;
        var vOkruhu = DATA.filter(function (d) { return kmOd(mojeMisto, d) <= km; }).length;
        // Taky bez pádů: „Vaše okolí · Loučeň" sedne na každý název.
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
        /* Dvě různé věty podle toho, co doopravdy platí. Dřív tu stálo
           „vyberte ze seznamu" i tehdy, když se seznam sám přefiltroval;
           teď hlavička říká, jestli kraj platí jen pro mapu, a nabízí
           tlačítko, kterým si ho člověk pustí i do karet. */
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
    /* A TAKY PO PŘIBLÍŽENÍ (25. 12.). Nápověda platí pro pohled na
       republiku — tam se klepnutím vybírá kraj. Jakmile je přiblíženo,
       klepnutí dělá něco jiného a pilulka jen zabírá levý horní roh
       mapy, kde pod ní mizí nabídky. */
    if (krajHintEl) {
      var zoomTed = 7;
      try { zoomTed = map.getZoom(); } catch (e) {}
      krajHintEl.hidden = !!(selectedKraj || okoliAktivni() || zoomTed >= 9);
      /* Podtitulek drží krok s filtry: číslo je to, co je na mapě
         opravdu vidět, ne celá databáze. Kraje se počítají z těch
         nabídek, ne ze čtrnáctky natvrdo — po zafiltrování jich může
         být deset a slíbit čtrnáct by byla lež. */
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
          ? fmt(vid.length) + ' ' + tvarN + (kolik ? ' v ' + kolik + ' ' + tvarK : '')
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
  /* MAPA A VÝPIS JSOU DVĚ VĚCI. Klepnutí na kraj v mapě dosud rovnou
     přefiltrovalo i karty pod ní — člověk si na mapě prohlédl Prahu
     a od té chvíle měl ve výpisu jenom Prahu, aniž by si o to řekl.
     Stížnost zněla: „když kliknu na mapě na Prahu, nechci mít potom
     v hlavních kartách ve filtru Prahu."
     Od teď se to rozděluje: selectedKraj je, co je zvýrazněné NA MAPĚ,
     krajProVypis je, podle čeho se filtrují KARTY. Klepnutí v mapě
     nastaví jen to první a nabídne tlačítko, kterým si člověk kraj do
     výpisu pustí sám. Odkazy zvenčí (?kraj=…, rozcestník krajů, návrat
     z pozemku) nastavují obojí — tam o ten kraj člověk výslovně stál. */
  var krajProVypis = null;
  function selectKraj(k, skipFit, jenMapa) {
    if (selectedKraj === k && !nearMode && (jenMapa ? !krajProVypis : krajProVypis === k)) return;
    clearNear();       // výběr kraje ruší režim „okolí"
    selectedKraj = k;
    krajProVypis = jenMapa ? null : k;
    prekresliKraje();   // vybraný kraj napřed, zbytek pod závoj
    resizeDots();       // a tečky mimo něj se ztiší
    var layer = krajByName[k];
    if (layer) {
      /* PŘIBLÍŽIT NA KRAJ, NE „O KOUSEK" (26. 12.).
         Strop zoomu byl 8 — pro Moravskoslezský kraj tak akorát, pro
         Prahu k ničemu: naměřeno na 430×590, že po klepnutí na odznak
         s 654 nabídkami zůstala Praha tečkou uprostřed republiky
         a mapa vypadala, že se nestalo nic. Strop je teď 11 a rámuje
         se podle SKUTEČNÉ velikosti kraje: velké kraje stejně skončí
         kolem osmičky (dřív se tam zarazily), malé se přiblíží tak,
         aby vyplnily okno. */
      if (!skipFit) map.fitBounds(layer.getBounds(), { maxZoom: 11, padding: [20, 20] });
    }
    setPan(true);      // po výběru kraje jde s mapou volně hýbat (bez zvláštního tlačítka)
    lockDots(false);   // tečky teď klikací
    updateKrajHead();
    renderList();      // seznam pod mapou se musí přepnout na vybraný kraj (clearKraj to dělá taky)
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
    lockDots(true);    // zpět: klikají se zase kraje
    setPan(false);     // na přehledu mapu zase zamkneme (stránka přes ni roluje)
    fitAllCZ();
    updateKrajHead();
    renderList();
  }
  // Je bod přibližně v ČR? (pojistka proti nesmyslné IP poloze, např. přes VPN)
  // Přejde do režimu „okolí" na dané poloze. approx = přibližná (podle IP).
  /* Jediná cesta do režimu okolí — ať se tam člověk dostane přes GPS,
     klepnutím do mapy, nebo napsáním obce. Dřív to byly tři různé cesty
     s různým výsledkem: GPS seznam jen seřadila, klepnutí do mapy na něj
     nesáhlo vůbec. Teď dělají všechny totéž. */
  /* Po vybrání okolí má člověk vidět NABÍDKY, ne zase mapu — proto se dá
     říct, kam se po výběru sjede. Na mobilu je vidět jen jedno z dvojice
     mapa/seznam, takže se napřed přepne na seznam; na širší obrazovce je
     seznam vedle mapy a jen se k němu odroluje. */
  function ukazSeznam() {
    var prep = document.querySelector('.mv-toggle .mvt-btn[data-mv="seznam"]');
    if (prep && prep.offsetParent !== null) prep.click();   // offsetParent = přepínač je vidět (mobil)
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
    // Místo si pamatujeme vždycky — i to přibližné. Jinak by se člověk po
    // návratu na web musel ptát znovu. Že je přibližné, se pozná podle
    // značky na mapě a napíše se to i do hlavičky.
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
    else if (typeof scrollToMap === 'function') scrollToMap();   // ať je mapa s výsledkem opravdu vidět
    updateKrajHead();
    renderList();
    /* Potvrzení („Do 10 km od Loučeň") leželo mimo obraz, takže po
       klepnutí nebylo co číst. Posuneme ho k sobě — až po vykreslení,
       ať se počítá se skutečnou výškou. Dřív to byl celý proužek nad
       výpisem; dnes je to odznak filtru, tedy jediné, co po výběru
       místa na stránce zbývá. */
    if (cil !== 'seznam') setTimeout(function () {
      var odznak = document.querySelector('#ms-chipy .msch[data-okoli]');
      if (odznak) { try { odznak.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }, 420);
    /* JEDNA HLÁŠKA, A TA DŮLEŽITĚJŠÍ. Když se místo nepovedlo uložit,
       nemá smysl hlásit počet pozemků v okolí: na tom se nic nezmění,
       zato o tom, že okolí nepřežije zavření karty, by se nikdo nedověděl.
       Hlášky se v témže místě překrývají — tahle tedy musí být poslední. */
    if (!mistoUlozeno) { hlasNeulozeneMisto('Vybrané okolí'); return; }
    var kolik = DATA.filter(function (d) { return kmOd(mojeMisto, d) <= km; }).length;
    showToast(kolik
      ? ('V okolí do ' + km + ' km ' + (kolik === 1 ? 'je 1 pozemek' : (kolik >= 2 && kolik <= 4 ? 'jsou ' + kolik + ' pozemky' : 'je ' + kolik + ' pozemků')) + '.')
      : ('Do ' + km + ' km tu zatím nic není — zkuste větší okruh.'));
  }
  /** Vypne režim okolí a vrátí celou republiku. Místo zůstane uložené. */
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
  // Nakreslí kruh „okolí" kolem vás a přizpůsobí pohled tak, aby byly vidět
  // nejbližší pozemky (ne jen prázdná mapa kolem vaší polohy).
  // Přibližná poloha podle IP — když GPS není povolená. Zkusí dva zdroje (HTTPS, bez klíče).
  // Zaostři ruční hledání obce (když se poloha nepovede).
  // Obrazovka „poloha se nepovedla" — ukáže se jen jako poslední záchrana,
  // když selže i přibližná poloha podle připojení. Vede rovnou k napsání obce.
  // Najde souřadnice napsané obce/okresu POUZE z našich dat (bez internetu):
  // mapa se vystředí přesně tam, kde pozemky opravdu jsou. Výběr obce řeší
  // js/hledani.js (stejný název má 30 obcí až 309 km od sebe, tak ať to není
  // náhoda a ať je střed medián, ne jeden krajní pozemek). Kraj je poslední
  // záchrana, když se nechytne nic.
  // Stejné srovnání, jaké používá hledání v seznamu (js/hledani.js).
  function normTxt(s) { return HL.norm(s); }
  function geocodeTownLocal(q) {
    var n = normTxt(q); if (n.length < 2) return null;
    var m = HL.misto ? HL.misto(DATA, q) : null;
    if (m) return { lat: m.lat, lng: m.lng };
    for (var kn in KRAJE) { if (normTxt(kn).indexOf(n) >= 0) return { lat: KRAJE[kn].c[0], lng: KRAJE[kn].c[1] }; }
    return null;
  }

  var LOC_PIN = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>';

  /* ==================================================================
     VÝBĚR MÍSTA — vlastní mapa, ne jedno klepnutí

     Jak to bylo: web přepnul hlavní mapu do režimu „klepněte na své
     místo". Kdo klepl vedle, měl hotovo — režim skončil a nedalo se nic
     opravit než začít znovu. Kraj se v tom vybrat nedal vůbec a kdo
     nepovolil polohu, skončil u okénka, které po něm chtělo napsat obec;
     když ji v datech nemáme, nenašlo nic.

     Jak to je teď: samostatná mapa přes celou obrazovku. Značka zůstává
     uprostřed a hýbe se MAPA pod ní — to je způsob, na který jsou lidé
     zvyklí z map v telefonu, a hlavně jde libovolněkrát couvnout.
     K tomu výběr kraje, hledání obce, posuvník okruhu a živý počet
     pozemků, který se mění při každém pohnutí. Potvrdit se dá, až když
     je vidět, co se potvrzuje.
     ================================================================== */
  function otevriVyberMista(nast) {
    nast = nast || {};
    var start = nast.start || (mojeMisto && isFinite(mojeMisto.lat) ? mojeMisto : null);
    var km = (mojeMisto && mojeMisto.km) || 10;
    var zoomStart = 11;
    /* Bez uloženého místa navážeme na kraj, který si člověk vybral na hlavní
       mapě — výběr pak začne tam, kde se díval. Rozhoduje VYBRANÝ KRAJ, ne
       úroveň přiblížení: hlavní mapa se po dorovnání na republiku sama
       dostane na zoom 9, takže podle čísla by se výběr otevíral uprostřed
       polí u Čáslavi a člověk by odtamtud musel odjíždět přes celou zemi.
       Bez vybraného kraje se tedy začíná pohledem na celou ČR a místo se
       ukáže klepnutím (to zároveň přibližuje). Zoom 9 je nejnižší, při
       kterém je desetikilometrový okruh větší než 40 px — tedy vidět. */
    if (!start && selectedKraj) {
      try {
        var mc = map.getCenter();
        start = { lat: mc.lat, lng: mc.lng };
        zoomStart = Math.max(map.getZoom(), 9);
      } catch (e) { start = null; }
    }
    if (!start) { start = { lat: 49.82, lng: 15.47 }; zoomStart = 7; }
    /* Ukázal už člověk, kde to má být? Když ano, dá se potvrdit. Uložené
       místo i místo předané zvenčí se počítají za ukázané — u nich se
       výběr otevírá rovnou na nich. */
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
        /* HLEDÁNÍ OBCE. Komentář nad touhle funkcí hledání slibuje, ale
           v okně nebylo — a bez něj se místo ukazuje jen klepnutím do
           mapy. Při pohledu na celou republiku je přitom 10 km zhruba
           tři pixely: klepnutím se trefíte do okresu, ne do svého okolí,
           a doladit to jde jen roztahováním prsty přes půl obrazovky.
           Souřadnice se počítají z našich vlastních dat — bez internetu,
           mediánem z nabídek, které za návrhem stojí, protože stejný
           název má 30 obcí až 309 km od sebe. */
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
        /* Špendlík MUSÍ ležet ve stejném rámci jako mapa. Dřív byl
           potomkem celého panelu, takže jeho „50 % výšky" počítalo i
           hlavičku a patičku — a protože patička je vyšší, kreslil se
           o 73 px pod skutečným středem mapy. Ukazoval tedy jinam, než
           kam se doopravdy vybíralo. */
        '<div class="vm-mapa-obal">' +
          '<div class="vm-mapa" id="vm-mapa"></div>' +
          /* Ukáže se jen tehdy, když vybraný okruh není na mapě k
             rozeznání. Jinak tam nic není — přes výhled nic viset
             nemá, to byla výtka k dřívějšímu tlačítku „Moje poloha". */
          '<button class="vm-zpet" id="vm-zpet" type="button" hidden>' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-lupa-plus"/></svg>' +
            'Ukázat okruh</button>' +
        '</div>' +
        '<div class="vm-pata">' +
          '<fieldset class="vm-okruh"><legend>Okruh od vybraného místa</legend>' +
            '<span class="vm-okruh-p" aria-hidden="true">Okruh</span>' +
            [2, 5, 10, 20, 50].map(function (v) {
              /* POČET PATŘÍ NA DLAŽDICI. Dřív stál jen u jediného
                 doporučeného okruhu („Zkusit 20 km — je tam 18 pozemků"),
                 takže člověk přepínal naslepo, aby zjistil, kde co je.
                 Čísla pro VŠECHNY okruhy se přitom počítají v jednom
                 průchodu už dnes (poOkruzich v prepocti), takže to
                 nestojí ani výpočet navíc.
                 Prázdné <b> se naplní až v prepocti: při prvním
                 vykreslení ještě není vybrané místo a číslo by lhalo. */
              return '<label class="vm-km"><input type="radio" name="vm-km" value="' + v + '"' +
                (v === km ? ' checked' : '') + '><span>' + v + ' km</span>' +
                '<b class="vm-km-n" data-km="' + v + '" aria-hidden="true"></b></label>';
            }).join('') +
          '</fieldset>' +
          '<div class="vm-pocet" id="vm-pocet" aria-live="polite"></div>' +
          /* „Zobrazit nabídky", ne „pozemky": v okně se vybírá okolí pro
             VŠECHNY nabídky a řádek přímo nad tlačítkem už správně hlásí
             „23 nemovitostí v okruhu 10 km". Dvě slova o téže množině
             na dvou řádcích pod sebou si odporovala. */
          '<button class="vm-ok" type="button" id="vm-ok">Zobrazit nabídky</button>' +
        '</div>' +
      '</div>';
    /* Zaměření do okna, zámek tabulátoru a vrácení na otvírač —
       stejná trojice jako u ostatních oken (oddíl 97). Naměřeno tady:
       zaměření šlo do okna NE, tabulátor utekl, zpátky se nevrátilo. */
    var vmOtvirac = otviracZapamatuj();
    document.body.appendChild(ov);
    document.body.classList.add('vm-otevreno');
    /* PANEL SE UKÁŽE DŘÍV, NEŽ SE POSTAVÍ MAPA.
       ==================================================================
       Změřeno na telefonu 390 px s procesorem zpomaleným 4×: otevření
       okna bylo JEDNA úloha prohlížeče o 339 ms a panel byl vidět až za
       603 ms. Do té doby se nic nehýbalo — a přesně tohle majitel popsal
       jako „občas nereaguje". Rozpad té úlohy: zaostření 101 ms, stavba
       Leafletu (_updateLevels, addLayer) ~48 ms, náš výpočet ~87 ms
       (mistaZDat nad 2 000 nabídkami a první prepocti) a zbytek je
       rozvržení, které si prohlížeč udělá sám.

       Nic z toho nezmizí — jen se to rozdělí. Vložený panel se nechá
       vykreslit a teprve pak se staví mapa a počítají čísla; ta se
       doplní o rámec později a dlaždice okruhu do té doby mlčí, což umí
       od §324.

       NEŽ SE PANEL OŽIVÍ, MUSÍ JÍT ZAVŘÍT. Jinak by člověk klepl na
       křížek a nic by se nestalo, což je horší než čekání. Proto tu
       stojí nouzový zavírač v záchytné fázi; vypne se, jakmile doběhne
       postavMapu() a navěsí se ten pravý. */
    var vmPrvni = ov.querySelector('.vm-x');
    /* ZAMĚŘENÍ PATŘÍ DO OKNA HNED, ne až za dvěma rámci. §331 ho
       přesunula do postavMapu() spolu s pastí na tabulátor — a tím
       vznikla mezera, ve které okno stojí na obrazovce, ale klávesnice
       je pořád ve výpisu za ním. Chytilo to CI 893
       (test-zaostreni: „okno je otevřené, ale zaměření je mimo něj“),
       a je to vada, ne přísnost zkoušky: kdo si otevře okno klávesou,
       tabuluje v tu chvíli po stránce pod ním.
       Samotné .focus() je levné; drahá byla past zamkniTab(), která
       prochází všechny zaměřitelné prvky — ta zůstává odložená. */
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

    /* Odsazení níž zůstává schválně nezměněné: přesunout 670 řádků
       o dvě mezery by udělalo z téhle změny nečitelný rozdíl, ve kterém
       by se skutečná úprava ztratila. Tělo okna končí u „}" před
       requestAnimationFrame na konci funkce. */
    function postavMapu() {
    if (!ov.parentNode) return;          // zavřeno dřív, než se postavilo
    vmOziveno = true;
    zamkniTab(ov);
    /* Zaměření je v okně už ze záchytné fáze (viz výš); past na
       tabulátor se zapíná teprve tady. */

    /* ZOOM VPRAVO DOLE, jako na hlavní mapě. Leaflet ho dává vlevo
       nahoru — tedy přesně do pruhu u levého okraje displeje, kde telefon
       poslouchá gesto „zpět". Kdo tam chtěl přiblížit nebo jen posunout
       mapu, pral se s prohlížečem. Zároveň tam překážel nadpisu okna.
       Popisky česky: Leaflet je jinak pojmenuje anglicky. */
    /* ČTVRTINOVÉ KROKY PŘIBLÍŽENÍ, jako na hlavní mapě. Leaflet umí
       bez tohohle jen celé stupně, a protože jeden stupeň je dvojnásobek,
       „srovnej na okruh" muselo vždycky zaokrouhlit DOLŮ — tedy až
       dvakrát dál, než je potřeba. Naměřeno na telefonu 390 px po
       výběru obce a přepnutí na 2 km: kruh měl v průměru 40 px, ačkoli
       se do mapy vejde 290. Ze čtyřiceti pixelů se velikost okolí
       odhadnout nedá, a přesně na tohle majitel ukazoval.
       Se čtvrtinovými kroky vyjde rám tak, jak je spočítaný; `zoomDelta`
       zůstává 1, aby tlačítka +/− skákala po celých stupních jako
       všude jinde. */
    var m = L.map(ov.querySelector('#vm-mapa'), {
      zoomControl: false, attributionControl: false, preferCanvas: true,
      zoomSnap: 0.25, zoomDelta: 1,
    }).setView([start.lat, start.lng], zoomStart);
    /* TLAČÍTKA +/− DOLEVA (27. 12.). Měřicí čára okruhu míří od
       špendlíku NA VÝCHOD a její štítek („50 km") končí u pravého
       okraje — přesně tam, kde stála tlačítka. Na snímku od majitele
       z popisku koukala jen „50" a zbytek byl pod tlačítky.
       Překlápění štítku dovnitř (vm-meritko-dovnitr) tomu nezabrání:
       hlídá okraj MAPY, o tlačítkách neví. Levý dolní roh je prázdný,
       tak tam ovládání patří. */
    L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Přiblížit', zoomOutTitle: 'Oddálit' }).addTo(m);
    // Stejné okno ven jako u hlavní mapy (PK_MAPA) — testy se odsud musí umět
    // přesunout jinam, když v panelu není žádné hledání.
    try { window.PK_VM_MAPA = m; } catch (e) {}
    /* RÁM MAPY SE MĚNÍ, POHLED NE.
       ------------------------------------------------------------------
       Patička pod mapou roste s obsahem: jak se u malého okruhu objeví
       řádek „Zkusit 20 km", je o řádek vyšší a mapa nad ní o tolik nižší.
       Leaflet si při změně rámu posune pohled o POLOVINU rozdílu
       (invalidateSize → _rawPanBy), takže vybrané místo odjede ze středu.
       Naměřeno v sandboxu na 320×640:
       rám 320×234 → 320×218, patička 79 → 95 px, a střed ujel z 50,53000
       na 50,53176, tedy o osm pixelů, asi 196 m. V CI to padá i na
       390×844, protože se tam text láme jinak.
       Vybrané místo je přitom PŘESNĚ VE STŘEDU (kolem něj kruh), takže
       středu se držet má. Posun, který si Leaflet udělal, se proto rovnou
       vrátí. Tím se drží slib o kus níž: „přepnutí okruhu mapou nehne,
       nikdy" — i když se rám pod rukama změní.

       SMĚR OPRAVY JE ZMĚŘENÝ, NE VYČTENÝ. Napsal jsem ho nejdřív opačně
       (panBy([-dx, -dy]), podle toho, jak jsem čítal _rawPanBy) a posun
       se místo zrušení ZDVOJIL: 0,001760° → 0,003490°, tedy přesně
       dvakrát. Na pořadí znamének v cizí knihovně se nedá hádat; běh
       zkoušky na 320×640 to rozhodl za dvě minuty. */
    m.on('resize', function (e) {
      if (!e || !e.oldSize || !e.newSize) return;
      var dx = Math.round(e.oldSize.x / 2) - Math.round(e.newSize.x / 2);
      var dy = Math.round(e.oldSize.y / 2) - Math.round(e.newSize.y / 2);
      if (dx || dy) m.panBy([dx, dy], { animate: false });
    });
    // (výchozí přiblížení dorovná jdiNa() níž, jakmile je znám okruh)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      subdomains: 'abc', maxZoom: 18, className: 'pk-basemap'
    }).addTo(m);

    /* Obrysy krajů. Bez hledání se místo ukazuje klepnutím do mapy, a to jde
       jen tehdy, když člověk pozná, kam klepe. Při pohledu na celou republiku
       je podkladová mapa v tom měřítku skoro prázdná a ze samotných teček se
       tvar země přečíst nedá — hranice krajů jsou to jediné, podle čeho se dá
       zamířit „sem, to je u nás". */
    if (KRAJE_GEOM) {
      L.geoJSON({ type: 'FeatureCollection', features: Object.keys(KRAJE_GEOM).map(function (k) {
        return { type: 'Feature', properties: { kraj: k }, geometry: KRAJE_GEOM[k] };
      }) }, { interactive: false, renderer: L.svg(),
        style: function () { return { color: '#0F5C3B', weight: 1, opacity: 0.38, fill: false }; } }).addTo(m);
    }
    // Tečky pozemků, ať je vidět, kde vůbec něco je — jinak člověk vybírá naslepo.
    var vrstvaTecek = L.layerGroup().addTo(m);
    DATA.forEach(function (d) {
      if (!isFinite(d.lat) || !isFinite(d.lng)) return;
      if (!visibleBezOkoli(d)) return;   // ať tečky sedí s počtem pod mapou
      /* VE VÝBĚRU MÍSTA JE TEČKA HUSTOTA, NE DRUH (23. 12. 2026).
         Tečky se tu barvily podle druhu nabídky jako na hlavní mapě —
         jenže tady se nevybírá nabídka, tady se ukazuje prstem, kde
         člověk bydlí. Tři tisíce modrých, oranžových a vínových puntíků
         přes sebe z toho udělaly bodový graf; majitel: „mapa s mé okolí
         působí neprofesionálně." Jedna tlumená barva značky říká přesně
         to, co tahle mapa má říct — kde toho je hodně a kde málo — a
         nechá vyniknout to jediné, co je tu barevné: špendlík a kruh
         okruhu. Druh se barví na hlavní mapě, kde se podle něj vybírá
         a kde k tomu je legenda. */
      /* 27. 12.: 0,40 → 0,20. Tahle mapa jich kreslí přes tři tisíce
         na výřez 390 × 480 px a při čtyřicetiprocentním krytí z nich
         byla zelená vyrážka přes celou plochu — majitel to poslal se
         slovy „je to totálně na picu". Má pravdu: v tomhle okně se
         nevybírá nabídka, vybírá se MÍSTO, a tečky mají jen napovědět,
         kde toho je hodně. Nádech to zvládne; vyrážka přebíjí kruh
         i špendlík, tedy to jediné, co se tu ovládá. */
      vrstvaTecek.addLayer(L.circleMarker([d.lat, d.lng], {
        radius: 2, weight: 0, fillColor: '#2F6B4F',
        fillOpacity: 0.2, interactive: false
      }));
    });

    /* Kruh okruhu kreslíme do SVG, ne do plátna: tečky pozemků jsou v plátně
       kvůli rychlosti (je jich přes tisíc), ale čárkovaná čára v něm byla
       sotva znát. Tohle je JEDEN tvar, SVG ho utáhne a čárky jsou vidět. */
    /* BARVA OKRUHU JE JEDNA, A JE TO NAŠE ZELENÁ. Stály tu dva zapsané
       hexy `#8A5512` (tady a u uloženého místa), zatímco okruh na hlavní
       mapě bral `--brand-live`. Týž kruh tedy svítil hnědě v jednom okně
       a zeleně v druhém — a hnědá je na webu barva VAROVÁNÍ, takže
       „vyberte si okolí" vypadalo jako upozornění na problém. */
    var kruh = L.circle([start.lat, start.lng], {
      radius: km * 1000, renderer: L.svg(), color: barvaOkruhu(), weight: 3, opacity: 1,
      dashArray: '9 6', fillColor: barvaOkruhu(), fillOpacity: 0.1, interactive: false
    }).addTo(m);

    /* VYBRANÉ MÍSTO JE ZNAČKA NA MAPĚ, NE STŘED OKNA.
       Dřív tu byl kříž napevno uprostřed mapy a vybrané místo BYLO to,
       co je právě uprostřed. Každé posunutí i přiblížení tedy měnilo
       výběr: kdo si chtěl jen oddálit a podívat se, kam až deset
       kilometrů sahá, tím zároveň vybral jiné místo — a kruh se mu
       přesunul jinam. Odtud „kolo pokrývá jinou vzdálenost, když
       oddaluju". Poloměr kruhu přitom vždycky seděl (změřeno: 10 000 m
       na všech přiblíženích); stěhoval se jeho STŘED.
       Teď se místo drží mapy, ne obrazovky. Posouvat a přibližovat jde
       volně, výběr to nezmění — mění ho jedině klepnutí. */
    var vybraneMisto = { lat: start.lat, lng: start.lng };
    /* ZNAČKA SE DÁ CHYTIT A POSUNOUT. Klepnutím do mapy se místo vybere,
       ale doladit se tím nedá: kdo se trefí o dvě stě metrů vedle, musí
       klepnout znovu a doufat, že se trefí líp. Přetažení je oprava
       výběru, ne nový výběr. */
    /* TÝŽ ŠPENDLÍK JAKO VŠUDE JINDE NA WEBU. Tady byl puntík na tyčce —
       vlastní tvar, který se nikde jinde nevyskytuje. Na mapě pozemku
       (js/pozemek.js) i v náhledech je přitom kapka, tedy to, co každý
       zná z map. Vedle kruhu okruhu z toho puntíku na tyčce vznikal
       obrazec, který nepřipomínal ani špendlík, ani okruh: „pořád je
       ten špendlík nějaký divný". Kapka je táž, jen v měděné barvě
       okruhu, aby bylo vidět, že patří k sobě. */
    var VM_PIN = '<svg viewBox="-14 -36 28 38" width="28" height="38" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +
      /* TŘETÍ A POSLEDNÍ ZAPSANÁ HNĚDÁ. Okruh kolem značky i měřítko
         pod ní jsou od 18. 12. ve značkové zelené; hnědá špendlík
         uprostřed zeleného kruhu vypadala jako cizí prvek, který se
         tam připletl. Barva se bere z téhož místa jako kruh. */
      '<path d="M0 0C-7 -12 -12 -18 -12 -25 A12 12 0 1 1 12 -25 C12 -18 7 -12 0 0Z" fill="' + barvaOkruhu() + '"' +
      ' stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><circle cx="0" cy="-25" r="4.6" fill="#fff"/></svg>';
    var znacka = L.marker([start.lat, start.lng], {
      /* BEZ AUTOMATICKÉHO POSUNU MAPY. Na telefonu leží značka pod
         prstem a ten je od kraje mapy blízko pořád — mapa se pak při
         každém doladění rozjede sama a značka se proti ní skoro nehne.
         Kdo potřebuje jinam, posune si napřed mapu (posun výběr nemění)
         a teprve pak značku přetáhne. */
      draggable: true, autoPan: false,
      keyboard: false, zIndexOffset: 800,
      icon: L.divIcon({ className: 'vm-znacka', html: '<span>' + VM_PIN + '</span>', iconSize: [28, 38], iconAnchor: [14, 38] })
    }).addTo(m);

    /* MĚŘÍTKO OKRUHU. Samotný kruh říká „takhle velké to je" jen tomu, kdo
       si dokáže představit deset kilometrů na mapě. Proto se od středu ke
       kraji kruhu táhne čára a na ní visí číslo — stejně, jako se měří na
       papírové mapě. Teprve tím je velikost okruhu doopravdy vidět. */
    var meritko = L.polyline([[start.lat, start.lng], [start.lat, start.lng]], {
      /* HNĚDÁ TU NEMÁ CO DĚLAT (27. 12.). Čára měřítka byla zapsaná
         natvrdo hnědě, zatímco kruh kolem ní je zelený — a hnědá je
         na webu barva varování. O pár řádků výš je přesně tenhle
         důvod vypsaný u kruhu, jen se tehdy opravil kruh a na čáru
         se zapomnělo. Jedna barva: barvaOkruhu(). */
      renderer: L.svg(), color: barvaOkruhu(), weight: 2.5, opacity: 0.95, interactive: false
    }).addTo(m);
    var stitek = L.marker([start.lat, start.lng], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'vm-meritko', html: '<span></span>', iconSize: [0, 0] })
    }).addTo(m);
    function vykresliMeritko(c, k) {
      // Bod ve vzdálenosti k km na východ od středu — kraj kruhu.
      var dLng = k / (111.320 * Math.cos(c.lat * Math.PI / 180));
      meritko.setLatLngs([[c.lat, c.lng], [c.lat, c.lng + dLng]]);
      /* Popisek patří na KRAJ kruhu, ne doprostřed čáry: uprostřed seděl
         na značce místa a obojí se překrývalo tak, že z „10 km" zbylo
         „0 km". Na kraji navíc odpovídá na tu otázku, kvůli které tam je
         — kam až ten kruh sahá. */
      usadStitek(c, k);
    }

    /* ŠTÍTEK S ČÍSLEM MUSÍ ZŮSTAT V MAPĚ.
       Komentář o řádek výš sliboval, že „přetékající padesátikilometrový
       okruh má popisek čitelný". Nebyla to pravda: štítek visí na kraji
       kruhu, a jakmile je kruh širší než okno, kraj je mimo mapu.
       Naměřeno 7. 11. na telefonu 390 px (okruh 50 km po přepnutí z 10):
       štítek seděl na x = 710 až 764, mapa končila na 390 — tedy
       374 px za okrajem. Na snímku od majitele je z něj vidět poslední
       písmeno. A je to přesně ten stav, kdy je číslo nejpotřebnější:
       kruh je tak velký, že se do okna nevejde.
       Štítek se proto u okraje zarazí a obrátí se dovnitř (čára pod ním
       pokračuje dál, takže je pořád vidět, že kruh přetéká). Mapou se
       při tom NEHÝBE — to je pravidlo, na kterém tenhle panel stojí;
       od toho je tlačítko „Ukázat okruh", které si o posun řekne.
       Počítá se v pixelech okna, ne v souřadnicích, takže to musí
       proběhnout i po přiblížení a posunu mapy (hlidejVidet níž). */
    var REZERVA_STITKU = 12;     // od okraje mapy, ať štítek nelepí na hranu
    function usadStitek(c, k) {
      var el = stitek.getElement();
      var dLng = k / (111.320 * Math.cos(c.lat * Math.PI / 180));
      var kraj = L.latLng(c.lat, c.lng + dLng);
      var dovnitr = false;
      try {
        var sirka = (el && el.firstChild && el.firstChild.offsetWidth) || 54;
        var velikost = m.getSize();
        var bod = m.latLngToContainerPoint(kraj);
        var konec = bod.x + 9 + sirka + REZERVA_STITKU;   // 9 px je odsazení v CSS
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

    /* KRUH JE ZEMĚPISNÁ VĚC a s oddálením se scvrkne — deset kilometrů
       je deset kilometrů, na tom se měnit nedá nic. Špatné je, co se
       kolem toho dělo: při pohledu na celou republiku měl desetikilo-
       metrový okruh pár pixelů, popisek „10 km" se schoval za značku
       místa a zbylo z něj „km", a člověk neměl jak se vrátit — mapa mu
       totiž pod rukama skákat nesmí, kvůli tomu si stěžoval dřív.
       Tak se v tom stavu popisek radši nekreslí vůbec (útržek „km" je
       horší než nic) a nabídne se tlačítko. Rozhodne člověk, ne mapa. */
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
      /* Přetékající padesátikilometrový okruh má popisek čitelný —
         schovává se jen ten, který by skončil na značce. */
      var tecka = okruhJeTecka(c.lat, c.lng);
      if (el) el.style.visibility = tecka ? 'hidden' : '';
      /* Přiblížení i posun mění, kde kraj kruhu v okně leží — štítek se
         proto musí usadit znovu, jinak by zarážka u okraje platila jen
         pro ten jeden pohled, při kterém se přepnul okruh. */
      if (!tecka) usadStitek(c, parseInt(kmSel.value, 10) || 10);
      /* A SÁM KRUH TAKY NE. Při pohledu na celou republiku má
         desetikilometrový okruh 13 px, tedy míň než špendlík — a ten
         pak stojí uprostřed malého kroužku s čárkovaným okrajem.
         Změřeno na telefonu: zoom 7, poloměr 13 px, špendlík 38 px.
         Dohromady to nepřipomíná ani místo, ani okruh; vypadá to jako
         rozbitá ikona. Kruh se v tom stavu nekreslí a místo něj se
         nabízí tlačítko „Ukázat okruh" — to tu bylo už dřív, jen se
         pod tím kroužkem ztrácelo, proč ho člověk má mačkat. */
      kruh.setStyle(tecka ? { opacity: 0, fillOpacity: 0 } : { opacity: 1, fillOpacity: 0.12 });
      meritko.setStyle({ opacity: tecka ? 0 : 0.95 });
    }

    var pocetEl = ov.querySelector('#vm-pocet');
    /* Okruh byl rozbalovací seznam: zvolené číslo se schovalo do řádku
       textu a o tom, jak velké to okolí vlastně je, neřekl nic. Teď je
       z něj řada přepínačů — vidím všechny možnosti naráz — a hlavně se
       velikost kreslí přímo na mapu (viz vykresliMeritko níž). */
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
    /* Přiblížení se řídí okruhem, ne pevným číslem. S pevným zoomem 12 byl
       kruh o poloměru 10 km několikrát širší než obrazovka — na mapě po něm
       nebylo ani vidu a člověk netušil, co vlastně vybírá. */
    function ramecOkruhu(lat, lng, volnost) {
      var k = parseInt(kmSel.value, 10) || 10;
      // průměr + rezerva; „volnost" navíc odsazuje, aby okolí zůstalo vidět
      return L.latLng(lat, lng).toBounds(k * 2000 * 1.35 * (volnost || 1));
    }
    function jdiNa(lat, lng, animovat, volnost) {
      m.fitBounds(ramecOkruhu(lat, lng, volnost), { animate: animovat !== false });
    }

    /* ---------- Hledání obce v okně výběru ----------
       Návrhy se skládají z MÍST, KTERÁ V DATECH OPRAVDU JSOU. Našeptávat
       obce, kde žádný pozemek není, by znamenalo poslat člověka na
       prázdnou mapu — a on by si myslel, že je rozbitý web. */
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
      /* Souřadnice návrhu se počítají z NABÍDEK, které za ním stojí, a to
         MEDIÁNEM. Hledání podle názvu (geocodeTownLocal) umí minout —
         stejných jmen je v Česku třicet a od sebe až 309 km — a když
         minulo, výběr mlčel a nestalo se nic. Takhle souřadnice existují
         vždycky a vedou přesně tam, kde ty pozemky leží. Mediánem, ne
         průměrem: jeden pozemek zapsaný u vzdálené části obce by střed
         odtáhl, prostřední hodnota ne. */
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
        /* Nejdřív místa s víc nabídkami: kdo napíše „Nová", nejspíš míří
           tam, kde je co vidět, ne do vsi s jedním pozemkem. */
        .sort(function (a, b) { return b.pocet - a.pocet; })
        .slice(0, 5);
      /* NAŠEPTÁVAČ ZNAL JEN MÍSTA, KDE UŽ NĚJAKÝ POZEMEK STOJÍ.
         MISTA se skládají z nabídek (mistaZDat), takže kdo napsal svou
         obec bez nabídek, dostal prázdno: ověřeno na „Kraslice",
         „Vernéřov" i „Boží Dar" — ani jeden návrh. A to je přitom ta
         nejčastější otázka, se kterou člověk přijde: „je něco u nás?"
         Odpověď „nic tu není, nejblíž je 12 km" je informace; mlčení
         vypadá jako porouchané hledání.
         Přidá se tedy poslední řádek, který obec najde v geokodéru
         (nominatim, týž, na který chodí pridat.js; v CSP a v zásadách
         soukromí je dávno). Chodí se tam JEN po klepnutí, ne při psaní,
         takže za jedno hledání padne nejvýš jeden dotaz.
         Nabízí se i tehdy, když návrhy jsou, ale žádný se jménem
         nerovná dotazu — „Lipová" je v datech jedna, ve skutečnosti
         jich je víc. */
      var presne = navrhy.some(function (x) { return HL.norm(x.misto) === hledane; });
      if (n.length >= 3 && !presne) navrhy.push({ jinde: true, misto: n, pocet: 0 });
      if (!navrhy.length) return schovejNavrhy();
      navrhyEl.innerHTML = navrhy.map(function (x, i) {
        if (x.jinde) {
          return '<li role="option" id="vm-n' + i + '" aria-selected="false"' +
            ' class="vm-jinde"><b>Najít „' + esc(x.misto) + '" na mapě</b> ' +
            '<span>obec bez nabídek</span></li>';
        }
        /* MEZERY MEZI ZNAČKAMI JSOU TU SCHVÁLNĚ. Bez nich se text
           návrhu slepí: naměřeno „Horka IIokres Kutná Hora1". Ve
           flexu se to nevykreslí, takže na obrazovce není nic vidět —
           ale odečítač i vyhledávač čtou text, a ten nedává smysl.
           Táž vada shodila CI 888 („9otázek"). */
        return '<li role="option" id="vm-n' + i + '" aria-selected="false">' +
          '<b>' + esc(x.misto) + '</b> ' +
          (x.okres ? '<span>okres ' + esc(x.okres) + '</span> ' : '') +
          '<i>' + x.pocet + '</i></li>';
      }).join('');
      navrhyEl.hidden = false;
      qEl.setAttribute('aria-expanded', 'true');
      kurzor = -1;
    }

    /* ZNÁME-LI JMÉNO, NEHÁDÁ SE. najdiNazevMista() vrací NEJBLIŽŠÍ
       místo z dat (se stropem 25 km), což je u středu vybraného
       z našeptávače nebo z geokodéru zbytečná lež: po „Vernéřov" se
       psalo „0 pozemků v okruhu 10 km u obce Dolní Nivy", tedy obec,
       na kterou se nikdo neptal. Když střed přišel se jménem, drží se
       to jméno; po klepnutí do mapy, tažení značky nebo určení polohy
       se zahodí a jméno se zas odvozuje z dat. */
    var nazevMista = null;
    var hledaJinde = false;
    /* Obec, kterou data neznají: zeptat se geokodéru a doletět tam.
       Dvojí klepnutí nespustí dva dotazy (hledaJinde), a když se obec
       nenajde nebo není signál, řekne se to v řádku — ne mlčením. */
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
      /* Klávesnice na telefonu zabírá půl obrazovky; po výběru nemá co
         dělat přes mapu, na kterou se člověk jde podívat. */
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
      /* ČEKÁNÍ, NE ZÁKAZ. aria-busy říká odečítači obrazovky
         „zaneprázdněno" a stylopis podle něj nechá tlačítko
         čitelnější s kurzorem progress (viz vypnutý stav v CSS). */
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
        /* Když poloha nevyjde, nesmí se NESTAT NIC. Naměřeno v prohlížeči
           se zakázanou polohou: tlačítko se rozsvítilo zpátky a tím to
           skončilo — člověk nevěděl, jestli se něco děje, jestli to
           odmítl prohlížeč, nebo jestli je rozbitý web. Teď to stojí
           napsané tam, kde se čte počet (a čte to i odečítač, políčko má
           aria-live), a kurzor jde do pole s hledáním, ať je vidět
           náhradní cesta. */
        if (pocetEl) {
          pocetEl.textContent = (err && err.code === 1)
            ? 'Polohu prohlížeč nedal — je zakázaná. Napište obec, nebo klepněte na mapu.'
            : 'Polohu teď nejde zjistit. Napište obec, nebo klepněte na mapu.';
        }
        try { qEl.focus(); } catch (e) {}
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });
    /* Je okruh doopravdy VIDĚT? Nestačí, že se vejde do okna: při pohledu
       na celou republiku se desetikilometrový kruh „vejde" taky, jenže je
       z něj tečka o pár pixelech a člověk netuší, co vybírá. Proto se
       ptáme na obojí — vejde se, a je aspoň tak velký, aby šel přečíst. */
    /* Hranice je 28 px, ne víc: má oddělit TEČKU od malého kruhu, ne
       vynucovat pohodlné přiblížení. Naměřeno: při pohledu na celou
       republiku (zoom 7) má desetikilometrový okruh asi 3 px — to je
       tečka. Dvoukilometrový okruh na zoomu 11 má 53 px — malý, ale
       čitelný, a tam se přiblížením hýbat nesmí; kvůli tomu si člověk
       stěžoval. */
    var NEJMENSI_OKRUH_PX = 28;
    /* Dva různé důvody, proč okruh není vidět, a každý si žádá něco
       jiného. NEVEJDE SE do okna → popisek s číslem je pořád čitelný,
       jen kruh přetéká. JE Z NĚJ TEČKA → popisek sedí na značce a zbyde
       z „10 km" jen „km", takže se radši nekreslí. */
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
      /* Počítá se TOTÉŽ, co se pak vypíše — tedy se zapnutými filtry
         (kategorie, cena, výměra), jen bez omezení na okolí. Když se
         počítala všechna data, výběr sliboval „5 pozemků v okruhu 10 km"
         a seznam pod ním hlásil, že tam není nic. */
      /* Počítají se rovnou VŠECHNY nabízené okruhy, v tomtéž průchodu.
         Vzdálenost se stejně musí spočítat u každé nabídky, takže to nic
         nestojí navíc — a je z toho vidět, kam se vyplatí sáhnout, když
         v tom zvoleném nic není. */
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
      /* ČÍSLA NA DLAŽDICE OKRUHU. Dokud není místo vybrané, zůstávají
         prázdná — nula u „2 km" by u nevybraného bodu nebyla pravda
         o okolí, ale o středu republiky. */
      kmVstupy.forEach(function (r) {
        var b2 = r.parentNode && r.parentNode.querySelector('.vm-km-n');
        if (!b2) return;
        var kk = parseInt(r.value, 10) || 0;
        b2.textContent = vybranoMisto ? String(poOkruzich[kk] || 0) : '';
      });
      var obec = nazevMista || najdiNazevMista(c.lat, c.lng);
      var okEl = ov.querySelector('#vm-ok');
      /* Potvrdit nejde, dokud člověk místo NEUKÁŽE — jinak by si uložil
         okolí náhodného bodu uprostřed republiky a nevěděl proč.
         Rozhoduje o tom ÚMYSL (klepnutí, tažení, poloha, uložené místo),
         ne velikost kolečka v pixelech. Dřív se ptalo „je okruh aspoň
         40 px?" a kolečko se podle toho schovávalo a zase objevovalo —
         při každém oddálení zmizelo a vypadalo to jako porucha. */
      if (!vybranoMisto) {
        /* KRÁTCE. Stála tu věta na dva řádky („Klepnutím na mapu —
           nebo přetažením značky — ukažte, kde to má být."), která
           popisovala i to, co je ze značky vidět. Zůstalo jen to, co
           musí být řečeno: proč je tlačítko pod tím zhasnuté. */
        pocetEl.innerHTML = '<span class="vm-napred">Ukažte místo na mapě.</span>';
        if (okEl) { okEl.disabled = true; okEl.setAttribute('aria-disabled', 'true'); }
        return;
      }
      if (okEl) { okEl.disabled = false; okEl.removeAttribute('aria-disabled'); }
      /* DVĚ ZELENÁ TLAČÍTKA, JEDNO DO PRÁZDNA. Při nule pod výpisem
         přibude rada („Zkusit 20 km — je tam 18 pozemků"), jenže
         „Zobrazit pozemky" zůstávalo plnou hlavní akcí — takže na
         obrazovce svítila dvě zelená a to větší vedlo na prázdný
         seznam. Pravidlo webu zní jedna hlavní akce na obrazovku:
         při nule je hlavní ta rada a potvrzení ustoupí do vedlejší
         podoby. Nezakazuje se: kdo chce prázdné okolí uložit (třeba
         aby si ho pak hlídal), pořád může. */
      if (okEl) okEl.classList.toggle('vm-ok-tise', n === 0);
      /* Samotné číslo neřekne, jestli jde o běžný prodej nebo o dražby —
         a to je přitom ta informace, kvůli které se okolí sleduje. Rozpad
         se skládá jen z druhů, které v okruhu opravdu jsou. */
      var rozpad = ['drazba', 'exekuce', 'obec', 'majitel', 'sale']
        .filter(function (t) { return podle[t]; })
        .map(function (t) {
          return '<span class="vm-dr"><i class="vm-tecka" style="background:' +
            (TYPE[t] ? TYPE[t].color : '#2E8B57') + '"></i>' + podle[t] + ' ' +
            esc((TYPE[t] ? TYPE[t].label : t).toLowerCase()) + '</span>';
        }).join('');
      /* NULA NESMÍ BÝT SLEPÁ ULIČKA. Pod „0 pozemků v okruhu 2 km" svítilo
         plné tlačítko „Zobrazit pozemky", které vede na prázdný seznam.
         Přitom se z téhož průchodu ví, v jakém okruhu už něco je — tak se
         to rovnou nabídne a jedním klepnutím se tam dá přepnout. */
      var rada = '';
      if (!n) {
        var vetsi = null;
        for (var q = 0; q < meze.length; q++) {
          if (meze[q] > k && poOkruzich[meze[q]] > 0) { vetsi = meze[q]; break; }
        }
        if (vetsi) {
          var pn = poOkruzich[vetsi];
          /* CELÁ RADA JE TO TLAČÍTKO. Dřív nad ním stála ještě věta
             „V okruhu 2 km tu nic není. V 20 km je 5 pozemků." — jenže
             první půlka jen zopakovala řádek nad sebou („0 pozemků
             v okruhu 2 km") a druhá se vejde do popisku tlačítka. Ta věta
             stála dva řádky navíc, o které povyrostla patička a o které
             se zmenšila mapa — tedy mapa poskočila pokaždé, když v okruhu
             nic nebylo. */
          rada = '<span class="vm-rada"><button type="button" class="vm-vetsi" data-km="' + vetsi + '">' +
            'Zkusit ' + vetsi + ' km — ' + (pn >= 2 && pn <= 4 ? 'jsou tam ' : 'je tam ') +
            pn + ' ' + plPozemek(pn) + '</button></span>';
        } else {
          rada = '<span class="vm-rada">Tady není nic ani v nejširším okruhu — zkuste jiné místo.</span>';
        }
      }
      pocetEl.innerHTML = '<span class="vm-hlavni"><b>' + n + ' ' + plPozemek(n) + '</b>' +
        ' v okruhu ' + k + '\u00a0km' +
        (obec ? ' <span class="vm-obec">u obce ' + esc(obec) + '</span>' : '') + '</span>' + rada +
        (rozpad ? '<span class="vm-rozpad">' + rozpad + '</span>' : '');
    }
    /* Klepnutí do mapy je to, čím se místo ukazuje — a nahrazuje hledání,
       které tu dřív bylo. Pohled se vždycky dorovná podle OKRUHU, takže po
       klepnutí je kolečko celé vidět a ve stejné velikosti, ať se klepne
       odkudkoli. Dřív se přibližovalo o tři stupně a výsledek záležel na
       tom, kde člověk začal.
       Tažením se místo vybírá taky — kdo mapou pohne, ukazuje tím, kam
       chce, stejně jako klepnutím. */
    /* Patička mění výšku: jakmile se ukáže počet a pod ním rozpad podle
       druhu, povyroste — a mapa se o tolik zmenší. Leaflet o tom neví,
       takže dál počítá střed podle staré výšky: kolečko se kreslí níž,
       než kam ukazuje špendlík, a měřítko z něj vychází zalomené. Stačí
       mu po každé změně rozměru říct, ať se přeměří. */
    if (typeof ResizeObserver === 'function') {
      try {
        var pata = ov.querySelector('.vm-pata');
        if (pata) new ResizeObserver(function () {
          try { m.invalidateSize({ pan: false }); prepocti(); } catch (e) {}
        }).observe(pata);
      } catch (e) {}
    }
    /* Jen dvě promítnutí bodu, žádné procházení nabídek — tohle se
       smí věšet i na zoom. (Kvůli tomu se odsud kdysi vyhazovalo
       prepocti(): to prochází všech 1 966 nabídek a mapa se sekala.) */
    m.on('zoomend', hlidejVidet);
    /* I posun: kraj kruhu se vůči oknu hýbe i bez přiblížení. Je to
       týchž pár promítnutí bodu jako u zoomu, žádné procházení nabídek. */
    m.on('moveend', hlidejVidet);
    ov.querySelector('#vm-zpet').addEventListener('click', function () {
      if (!vybranoMisto) return;
      var c = stred();
      jdiNa(c.lat, c.lng, true);
      hlidejVidet();
    });
    /* Při tažení se přepočítává nejvýš jednou za 120 ms. Jeden průchod
       nabídkami stojí kolem 3 ms, takže je to plynulé — ale nespustí to
       zase to sekání, kvůli kterému se přepočet z posunu mapy vyhodil
       (tam chodilo šedesát událostí za vteřinu a s nimi i hledání názvu
       nejbližší obce). Mezi přepočty se aspoň překreslí kruh a měřítko,
       ať značka neutíká tomu, co kolem ní je. */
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
    /* Po puštění se dopočítá vždycky — poslední poloha se nesmí ztratit
       jen proto, že spadla do okna mezi dvěma přepočty. */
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
      /* PŘIBLÍŽIT ANO, ALE MÍRNĚ A PLYNULE. Přerovnání tu musí zůstat:
         z pohledu na celou republiku je dvoukilometrový okruh tři pixely,
         takže bez něj není co potvrdit (hlídá to zkouška „klepnutí do mapy
         přiblíží"). Dělalo se ale nejtěsnějším možným rámem a bez animace
         — změřeno: jedno klepnutí skočilo ze zoomu 7 na 12, tedy
         dvaatřicetkrát blíž, a naráz. Člověk ukázal místo a mapa se mu
         přesypala jinam.
         Teď se rámuje s rezervou: okruh zabere zhruba třetinu okna, ne
         celé. Ze zoomu 7 to vyjde na 11 místo 12 — okruh je pořád
         čitelný, ale zůstane kolem něj okolí, podle kterého se člověk
         zorientuje.
         Animovaný přejezd se ZKOUŠEL a zase zrušil: přidal další pohyb
         mapy (a stížnost zněla právě na to, že se mapa hýbe moc) a
         rozjížděl se do dalších kroků, takže po něm mapa doháněla polohu
         ještě ve chvíli, kdy s ní člověk sám hýbal. */
      if (!okruhSeVejde(e.latlng.lat, e.latlng.lng)) jdiNa(e.latlng.lat, e.latlng.lng, false, 3);
    });
    /* NA POSUN A PŘIBLÍŽENÍ SE UŽ NEPŘEPOČÍTÁVÁ.
       Dřív viselo prepocti() na události „move", která při každém tažení
       přijde desítkykrát za vteřinu — a pokaždé se prošly všechny nabídky
       (dnes 1 966) a hledal se název nejbližší obce. Odtud to sekání.
       Teď se počítá jen tehdy, když se opravdu něco změní: nové místo
       nebo jiný okruh. Kruh i měřítko jsou kreslené v zeměpisných
       souřadnicích, takže si při posunu poradí samy. */
    /* Nabídnutý širší okruh se přepne klepnutím. Obsluha visí na okolí,
       protože obsah se překresluje při každém přepočtu. */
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
        /* PŘEPNUTÍ OKRUHU MAPOU NEHNE, DOKUD JE OKRUH VIDĚT.
           Dřív tu stálo „nikdy, za žádnou cenu". Důvod byl dobrý: kdo
           si přiblíží, kam chce, a přepne z 10 km na 50 km, nechce, aby
           mu pohled utekl. Jenže platilo to i ve stavu, kdy z okruhu
           nebylo co vidět — a pak mapa ukazuje celou republiku s pěti
           sty tečkami, zatímco pod ní stojí „23 nemovitostí v okruhu
           10 km u obce Jílové u Prahy". To okno pak nevybírá okolí,
           jen jím jezdí. Majitel 9. 11.: „tohle ježdění po mapě mě
           fakt sere… občas se to bere, jak je to malé, je to špatně
           vidět a je to takové málo profesionální."
           Pravidlo je teď podmíněné, a ta podmínka je úzká schválně:
           mapa se srovná JEN TEHDY, KDYŽ JE Z OKRUHU TEČKA — tedy když
           je menší než NEJMENSI_OKRUH_PX a z obrazovky se o velikosti
           okolí nedá poznat nic. To byl stav z majitelova snímku.
           PŘETÉKÁNÍ SE TÍM NEŘEŠÍ, a to je úmysl: kdo si přiblíží
           a přepne z 10 na 50 km, kruh mu přeteče ven — ale pohled mu
           zůstane, přesně jak si vymínil. Na ten případ je tlačítko
           „Ukázat okruh", které se v něm samo nabídne. Jinými slovy:
           mapa sama opravuje jen to, co nejde vidět vůbec; co jde vidět
           aspoň zčásti, je volba člověka a ta se nepřebíjí. */
        if (!vybranoMisto) return;
        var c = stred();
        if (okruhJeTecka(c.lat, c.lng)) {
          jdiNa(c.lat, c.lng, true);
          hlidejVidet();
        }
      });
    });
    prepocti();
    // Leaflet po vložení do skrytého prvku neví, jak je velký.
    setTimeout(function () {
      m.invalidateSize();
      if (nast.start || (mojeMisto && isFinite(mojeMisto.lat))) {
        nastavMisto(start.lat, start.lng);
        jdiNa(start.lat, start.lng, false);
      }
      prepocti();
    }, 60);

    /* Tlačítko „Moje poloha" tu bývalo — bílá pilulka přes mapu vpravo
       nahoře. Zabíralo výhled zrovna tam, kam se člověk dívá, a když
       poloha nešla, muselo se řešit, co s ním. Místo se ukazuje
       klepnutím do mapy; tak to panel pod mapou rovnou říká. */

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
      /* Kdo výběr zavře bez volby, nic nevybral — a ovládací prvek, který
         ho sem poslal, se o tom musí dozvědět. Jinak by dál tvrdil něco,
         co neplatí (řazení „Nejblíž ke mně" bez známé polohy). */
      if (!potvrzeno && typeof nast.zruseno === 'function') nast.zruseno();
      otviracZamer(vmOtvirac);
    }
    document.addEventListener('keydown', naKlavesu);
    /* Bez obalu by se do zavri() dostala událost kliknutí a chovala se
       jako „už couvnuto v historii" — záznam by v ní zůstal ležet. */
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
    /* Dva rámce schválně: v prvním prohlížeč panel vyrovná, ve druhém
       ho ukáže. Po jediném by se stavba mapy stihla vmáčknout ještě před
       vykreslením a nezměnilo by se nic (změřeno). */
    requestAnimationFrame(function () { requestAnimationFrame(postavMapu); });

  }

  function showLocModal(err) {
    // Minimalistické okno: žádné odstavce ani návody. Buď použij mou polohu,
    // nebo napiš obec. (Systémový dotaz „Povolit polohu?" ukáže prohlížeč sám
    // při volbě „Použít mou polohu"; pokud je zakázaný, zafunguje napsání obce.)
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
    // „Použít mou polohu" zkusí GPS PŘÍMO tady (v rámci kliknutí = prohlížeč smí
    // ukázat systémový dotaz). Nezavíráme a neotevíráme okno dokola — při úspěchu
    // zaměříme, při zákazu jasně napíšeme, ať uživatel nekouká na prázdno.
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
            ? 'Poloha je u tohoto webu vypnutá. Napište prosím obec výše 👆'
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
  // Když přesná GPS nejde: polohu podle IP VĚDOMĚ nepoužíváme — na mobilu/5G
  // ukazuje město operátora (typicky Prahu), takže to lidi mátlo a házelo je
  // do Prahy. Místo toho slušně požádáme o obec — to je přesné a rychlé.
  /* Když poloha nevyjde, nemá smysl chtít po člověku, aby psal název obce
     — hledáme ji jen mezi obcemi, které máme v datech, takže malá vesnice
     prostě nenajde nic a je konec. Otevře se rovnou mapa, kde si místo
     ukáže. Okénko s psaním zůstává jen jako nouzová varianta bez Leafletu. */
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
  /* Žádost o polohu. Tohle bylo rozbité tak, jak se rozbíjí nejhůř — nic
     nespadlo, jen se DESET SEKUND nedělo vůbec nic:
       – hláška „Zjišťuji vaši polohu…" zmizela po 2,6 s,
       – enableHighAccuracy si na telefonu bez zaměření vybere celý limit,
       – a teprve po něm se ukázalo okno „Kde hledat?".
     Kdo mezitím tlačítko zmáčkl podruhé, spustil druhý dotaz a čekal znovu.
     Tři změny: tlačítko samo říká, že se čeká (a nejde zmáčknout dvakrát),
     limit je 6 sekund, a nejdřív se zkouší poloha nepřesná — ta je na
     telefonu skoro okamžitá a na hledání pozemků v okolí úplně stačí. */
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
      fallbackNear(err, nast);   // poloha nevyšla → slušně se zeptáme na obec
    }
    navigator.geolocation.getCurrentPosition(uspech, selhalo,
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 });
  }
  // „Pozemky v okolí" — chováme se přesně jako běžné weby: NEkontrolujeme
  // předem stav povolení, prostě rovnou požádáme prohlížeč o polohu. iOS/Safari
  // pak sám ukáže buď dotaz „Povolit?", nebo (když je poloha vypnutá) svůj
  // vlastní odkaz do Nastavení. Teprve když to prohlížeč zamítne, ukážeme
  // vlastní návod. (Dřívější předběžná kontrola ten systémový dotaz přeskakovala.)
  function enterNear(nast) {
    nast = nast || {};
    if (!navigator.geolocation) {
      showLocModal({ code: 2 });
      if (typeof nast.zruseno === 'function') nast.zruseno();
      return;
    }
    askGeo(nast);
  }
  lockDots(true);      // start: nejdřív se vybírá kraj
  updateKrajHead();

  // Legenda mapy — jen kategorie, které v datech opravdu jsou, + upozornění na
  // blížící se dražby (pulzující body). Vysvětlí barvy přímo nad mapou.
  var legendEl = document.getElementById('map-legend');
  /* LEGENDA SE MUSÍ MĚNIT S REŽIMEM BARVY. Kdyby zůstala u druhů,
     zatímco tečky barví cena, popisovala by něco, co na mapě není —
     a to je horší než nemít legendu vůbec. */
  /* NADPIS NAD VYSVĚTLIVKAMI. Bez něj je to řádek čtyř slov s puntíky
     a nikde není řečeno, že je to klíč k mapě — majitel na to ukázal
     na snímku telefonu. Zní podle toho, co se zrovna barví: u druhů
     „značky" (liší se i tvarem), u ceny „barvy". */
  /* NADPIS NAD VYSVĚTLIVKAMI UŽ NENÍ (26. 12.). Dokud legenda stála
     pod mapou jako mřížka, dával smysl: řekl, že je to klíč k mapě.
     V jednom řádku nad mapou ale „Co znamenají barvy" zabralo třetinu
     šířky a poslední vysvětlivka se usekla uprostřed slova — což
     vypadá rozbitě, ne stručně. Barevné kolečko s popiskem vedle mapy
     je navíc značka, kterou nikdo vysvětlovat nepotřebuje. */
  function nadpisLegendy() { return ''; }
  function prekresliLegendu() {
    if (!legendEl) return;
    if (rezimBarvy === 'cena') {
      var kusy = '';
      for (var i = 0; i <= 4; i++) {
        kusy += '<span class="lg-dot" style="background:' + barvaCeny(i / 4) + '"></span>';
      }
      legendEl.innerHTML = nadpisLegendy()
        + '<span class="lg-item">levné ' + kusy + ' drahé</span>'
        + '<span class="lg-item"><span class="lg-dot" style="background:#8A9A92"></span>cena za m² neznámá</span>';
      return;
    }
    var present2 = {};
    DATA.forEach(function (d) { present2[d.type] = true; });
    var urgentN = DATA.filter(isUrgent).length;
    var lh = '';
    ['sale', 'drazba', 'exekuce', 'obec', 'majitel'].forEach(function (tp) {
      if (present2[tp]) lh += '<span class="lg-item"><span class="lg-dot" style="background:' + TYPE[tp].color + '"></span>' + TYPE[tp].label + '</span>';
    });
    if (urgentN) lh += '<span class="lg-item lg-urgent"><span class="lg-dot lg-ring"></span>končí do ' + DNI_KONCI + ' dní</span>';
    /* A KDYŽ SVÍTÍ CENOVKY, MUSÍ SE VYSVĚTLIT I JEJICH BARVY. Zelený
       a červený štítek vedle sebe jinak vypadají jako ozdoba; přitom
       nesou soud o ceně, a ten se má umět přečíst. Řádek se ukáže jen
       při přiblížení, kde štítky opravdu jsou — jinde by popisoval
       něco, co na mapě není. Slova jsou TÁŽ jako odznak u ceny na
       stránce nabídky, aby se web neoznačoval dvěma jazyky. */
    if (cenovkyZap) {
      /* KRATŠÍ POPISKY (26. 12.). V jednom řádku nad mapou se
         „Výhodná cena / Průměrná cena / Vyšší cena / bez srovnání"
         nevešlo a poslední se usekla. Slovo „cena" u všech tří je
         přitom nadbytečné — stojí hned za slovem „Cenovky". A šedá
         cenovka bez srovnání se nevysvětluje: je to prostě cena. */
      lh += '<span class="lg-sek">Cenovky</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-ok"></span>výhodná</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-stred"></span>průměrná</span>'
        + '<span class="lg-item"><span class="lg-cen pk-cen-vys"></span>vyšší</span>';
    }
    /* Nadpis se přidává AŽ TADY, ne na začátku: `lh` zůstává prázdné,
       když v datech není ani jeden druh, a prázdnou legendu schovává
       `.map-legend:empty`. Se samotným nadpisem by se ten pruh ukázal
       a nevysvětloval by nic. */
    legendEl.innerHTML = lh ? (nadpisLegendy() + lh) : '';
  }
  prekresliLegendu();

  /* Přepínač obarvení. Stojí mezi nástroji mapy, protože je to otázka
     „co je na mapě vidět", ne „co se v ní hledá" — stejně jako podklad. */
  /* BARVY TEČEK: DVĚ TLAČÍTKA, NE JEDEN PŘEPÍNAČ.
     Dokud to byla jedna pilulka „Podle ceny" nad mapou, nedalo se
     z ní poznat, co platí teď — zapnuto/vypnuto se pozná jen podle
     barvy pozadí. V panelu stojí obě možnosti vedle sebe („Podle
     druhu" / „Podle ceny") stejně jako podklad mapy, takže je vidět
     nejen co se dá zapnout, ale i co je zapnuté. */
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

  /* Úchyt pro zkoušky: jaká barva tečce vyšla a v jakém je mapa režimu.
     Web sám ho nepoužívá. */
  try {
    window.PK_BARVY = {
      rezim: function () { return rezimBarvy; },
      prepni: function (r) { nastavBarvy(r); },
      /* Konce stupnice přímo z funkce, která je kreslí. Zkouška tím
         měří, co opravdu vyjde, a ne co je napsané v zarážkách. */
      barva: function (t) { return barvaCeny(t); },
      barvaShluku: function (t) { return barvaShlukuCena(t); },
      /* mapaTed() napřed: kreslení teček je odložené o jeden krok
         (viz syncMarkers), takže kdo se na ně ptá hned po překreslení
         výpisu, by jinak dostal stav o krok pozadu. Na obrazovce se to
         nepozná, v měření ano — a tichá vada ve zkoušce je horší než
         žádná zkouška. */
      barvaTecky: function (i) { mapaTed(); var m = markers[i]; return m ? dotStyle(m._d).fillColor : null; },
      /* Cena za metr i barva k téže tečce — aby šlo ověřit, že barva
         s cenou roste, a ne jen že je pestrá. */
      tecka: function (i) {
        mapaTed();
        var m = markers[i]; if (!m) return null;
        var zm = (window.PK_CENY && window.PK_CENY.zaMetr) || null;
        return { zaM2: zm ? zm(m._d) : null, barva: dotStyle(m._d).fillColor };
      },
      stupnice: function () { return cenovaStupnice ? cenovaStupnice.length : 0; }
    };
  } catch (e) {}


  // Po přiblížení mapy zpřístupníme tečky přímo (netřeba nejdřív vybírat kraj).
  // Na přehledu (oddálené) zůstává výběr kraje — tam se tečky překrývají.
  azBudeMapa(function () {
  map.on('zoomend', function () {
    /* Nápověda „Klepněte na kraj" platí jen pro pohled na republiku —
       po přiblížení se musí uklidit, a o přiblížení se dozví jedině
       odsud. (Dřív se přepočítávala pouze při výběru kraje, takže
       po přiblížení prstem zůstávala viset.) */
    try { updateKrajHead(); } catch (e) {}
    if (nearMode) return;
    if (map.getZoom() >= 10) { if (dotsLocked) lockDots(false); }
    else if (!selectedKraj) { if (!dotsLocked) lockDots(true); }
  });
  });

  // Body ROSTOU s přiblížením (jsou to canvas kroužky s pevnou velikostí v px, takže
  // se při zoomu jinak nezvětšují a působí, že se „zmenšují" a nejdou trefit).
  // Čím víc přiblíženo, tím větší tečka → snadné klepnutí i lepší viditelnost.
  function dotRadiusForZoom() {
    var z = map.getZoom();
    /* OD PŘIBLÍŽENÍ, KDE JSOU CENOVKY, SE TEČKA ZASE ZMENŠÍ.
       Tečka rostla proto, aby se do ní dalo trefit prstem — při zoomu 17
       měla 32 px. Jenže od PRAH_CENOVEK nese cenu štítek (a nahloučené
       odznak), takže prst míří na ně, ne na tečku; třicetipixelové
       puntíky by jen přerůstaly text, který má člověk číst. Naměřeno na
       snímku z Prahy (zoom 17): modré kruhy přes polovinu štítků.
       Trefit se dá dál: tolerance klepnutí má vlastní podlahu 30 px
       (viz obsluha map.on('click')), takže se zmenšením tečky nezmenší. */
    if (z >= PRAH_CENOVEK) return 6;
    // Čím víc přiblíženo, tím výrazně větší tečka → snadné klepnutí prstem.
    return Math.max(3.6, Math.min(16, 3.6 + (z - 8) * 1.5));
  }
  var posledniPolomer = -1, posledniRezim = null;
  function resizeDots() {
    var r = dotRadiusForZoom();
    /* NIC SE NEZMĚNILO, NIC SE NEPŘEKRESLUJE. Smyčka pod tím projde
       všechny tečky (dnes 3 259) a u každé sahá na styl — to je při
       každém zoomu znát. Jenže poloměr se mění po skocích: mezi
       zoomem 13 a 17 je pořád 6 px, takže se ta smyčka v polovině
       případů protočila pro nic. Hlídá se i režim barev, protože
       v režimu „podle ceny" se mění výplň, ne poloměr. */
    if (r === posledniPolomer && rezimBarvy === posledniRezim
        && selMarkerId == null) return;
    posledniPolomer = r; posledniRezim = rezimBarvy;
    DOT_R = r; DOT_R_SEL = r + 2.6;
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i]; if (!m || !m._d || !m.setRadius) continue;
      if (selMarkerId != null && i === selMarkerId) continue; // vybraný necháme zvýrazněný
      // Jediné místo, kde se počítá vzhled tečky, je dotStyle — poloměr, krytí
      // i obrys se musí měnit spolu (jinak zůstane přiblížená mapa průsvitná
      // a oddálená přeplácaná) a ztlumení mimo vybraný kraj taky.
      var st2 = dotStyle(m._d);
      if (m.options.radius !== st2.radius) m.setRadius(st2.radius);
      /* VÝPLŇ TU DŘÍV CHYBĚLA, A TÍM NEFUNGOVALO „PODLE CENY". Přepisovalo
         se krytí, tloušťka a obrys, ale fillColor ne — takže tečka, která
         se jednou nakreslila podle druhu, zůstala barvou druhu napořád.
         Přepínač tedy přepsal legendu a nic víc: na mapě se nezměnilo nic.
         (Zkouška PK_BARVY.barvaTecky si barvu počítala znovu z dotStyle,
         tedy to, co by vyjít MĚLO — proto na to nepřišel ani test.) */
      if (m.options.fillOpacity !== st2.fillOpacity || m.options.weight !== st2.weight
          || m.options.fillColor !== st2.fillColor || m.options.color !== st2.color) {
        m.setStyle({ fillOpacity: st2.fillOpacity, weight: st2.weight,
          color: st2.color, fillColor: st2.fillColor });
      }
    }
  }
  /* Shluky se počítají v pixelech při daném přiblížení, takže se po
     každém zoomu musí přepočítat. Při POSUNU ne: počítá se ve světových
     pixelech, takže tažení mapy na výsledku nic nemění — a překreslovat
     tisíce značek při každém tažení by mapu zaseklo. */
  azBudeMapa(function () {
    /* PŘEPOČÍTAT AŽ KDYŽ ČLOVĚK DOZOOMUJE (27. 12.).
       Stížnost zněla „proč se to tak seká, skáče to když přibližuju"
       a měřením to sedělo: na telefonu (procesor zpomalený 4×) stálo
       každé přiblížení jednu dlouhou úlohu 439 ms a nejhorší snímek
       trval 458 ms — tedy skoro půl sekundy, kdy mapa nereaguje.
       Čas spolykalo shlukování (hromadky + shlukni, 200 ms na čtyři
       kroky) a stavba odznaků (createIcon, 100 ms), a běželo to po
       KAŽDÉM kroku: kdo třikrát ťukne na +, zaplatí to třikrát,
       přestože první dva výsledky nikdo neuvidí.
       Teď se práce odloží o 90 ms a každý další zoom ji posune dál,
       takže se při rychlém přibližování spočítá JEDNOU, až se mapa
       zastaví. Mezitím zůstanou na mapě staré značky — Leaflet je
       při zoomu sám posouvá, takže to není prázdná mapa, jen o chlup
       starší rozmístění. */
    var zoomUkol = null;
    function poZoomu() {
      if (zoomUkol) clearTimeout(zoomUkol);
      zoomUkol = setTimeout(function () {
        zoomUkol = null;
        resizeDots(); prekresliRadar(); renderDots(lastVis);
      }, 90);
    }
    map.on('zoomend', poZoomu);
    resizeDots();
  });

  /* RADAR u dražeb, které končí do sedmi dní.
     Tečky se kreslí do plátna, kde se animovat nedají — musel by se
     překreslovat každý snímek kvůli hrstce bodů. Puls je proto zvlášť:
     prázdné značky s CSS animací, a jen pro urgentní nabídky (dnes jich
     je 14 z necelých dvou tisíc), takže to nic nestojí.
     Ukazuje se jen to, co je zrovna ve výpisu — jinak by radar upozorňoval
     na dražby, které si člověk odfiltroval. */
  var radarVrstva = null;
  var radarIkona = null;
  azBudeMapa(function () {
    radarVrstva = L.layerGroup().addTo(map);
    radarIkona = L.divIcon({ className: 'pk-radar', html: '<span></span><span></span>',
      iconSize: [26, 26], iconAnchor: [13, 13] });
    prekresliRadar();
  });
  function prekresliRadar() {
    if (!radarVrstva) return;   // dokud nestojí mapa, není kam puls kreslit
    radarVrstva.clearLayers();
    /* PŘEHLED REPUBLIKY ZŮSTÁVÁ ČISTÝ (27. 12.). Na mapě celé ČR
       bylo po odchodu krajských odznaků posledních pár tvarů právě
       tohle: hrstka oranžových kruhů rozsetých po zemi, které
       z dálky vypadaly jako šmouhy. Majitel: „nechci tam nápisy
       krajů, má to být čisté."
       Puls proto na přehledu nesvítí — leda když si člověk sám
       zapne filtr „blížící se termín", protože pak je urgence to
       jediné, na co se ptá. Jakmile vybere kraj (tedy přiblíží),
       kreslí se zas: tam o umístění v čase jde a je na něj místo. */
    if (!selectedKraj && !urgentOnly) return;
    for (var i = 0; i < DATA.length; i++) {
      var d = DATA[i];
      if (!isUrgent(d) || !visible(d)) continue;
      if (!isFinite(d.lat) || !isFinite(d.lng)) continue;
      if (selectedKraj && d._gkraj && d._gkraj !== selectedKraj) continue;
      radarVrstva.addLayer(L.marker([d.lat, d.lng], { icon: radarIkona,
        interactive: false, keyboard: false }));
    }
  }

  /* Sítě, které se počítají jako „sítě". Příjezdová cesta mezi ně
     schválně nepatří. */
  var SITE_KLICE = ['elektrina', 'voda', 'kanalizace', 'plyn'];

  /* „Pod obvyklou cenou" — tentýž výpočet pro přepínač i pro slovo
     „levné" napsané do věty. Kdyby to byly dva kusy kódu, dřív nebo
     později si u téhož pozemku protiřečí.
     Nejistý odhad do filtru nepatří: filtr slibuje výběr, ne dohad. */
  /* PODÍL SE NESMÍ CHVÁLIT ZA CENU.
     Odhad se počítá z CELÉ výměry parcely, ale u spoluvlastnického podílu
     kupující dostane jen zlomek — sleva proti odhadu tedy vyjde z podstaty
     věci, ne proto, že je nabídka výhodná. Cenový model to ví a značí to
     příznakem `podil` u odhadu; u sebe napsal, že „tam, kde se o slevě
     mluví, se na něj musí koukat". Na kartách (štítek „−X % proti okolí")
     se na něj koukalo, na čtyřech dalších místech ne.
     Změřeno na ostrých datech: ve filtru „pod obvyklou cenou" bylo 127
     podílů ze 437 (29 %) a mezi doporučenými dostávalo body za slevu 110
     podílů z 280 (39 %). */
  function podObvyklou(d) {
    var od = MODEL ? MODEL.odhad(d) : null;
    return !!(od && od.podleVelikosti && !od.nejisty && !od.podil && od.podOdhadem >= 15);
  }

  var posledniVyber = [];


  /* STAŽENÍ VÝBĚRU JE PRYČ (26. 12. 2026, přání majitele).
     Tlačítko „Stáhnout výběr" i okno s volbami zmizely z obrazovky
     a tímhle mizí i 378 řádků, které je obsluhovaly: vyvozPomocne,
     vyvozVolby, vyvozCastiFiltru, vyvozPopisFiltru, vyvozSada,
     vyvozPopisStav, vyvozVelikost, vyvozZavri, vyvozStahni,
     vyvozKopiruj, popisVyberu a obsluha vrstvy. Všechny sahaly po
     #vyv-vrstva, kterou už žádná stránka nemá, takže se hned na
     prvním řádku vracely — jen se pokaždé načetly a zabraly místo.
     V repozitáři už není ani js/vyvoz.js a jeho dvě zkoušky. */


  function visible(d) {
    var okType = activeType === 'all' || d.type === activeType;
    // Hledá se i podle PARCELNÍHO ČÍSLA. Kdo drží v ruce výpis z katastru,
    // má po ruce číslo parcely, ne název obce — a dokud se prohledávalo jen
    // místo a okres, nenašel nic.
    // Srovnání řeší js/hledani.js: bez ohledu na háčky, pořadí slov a mezery
    // navíc. Dřív se hledal jeden podřetězec, takže „rican" nenašlo Říčany
    // ani jednou z 732 obcí s diakritikou a „Beroun Zdice" nenašlo nic.
    var okSearch = !searchToks.length || HL.vyhovuje(d, searchToks);
    var okMisto = sediMisto(d);
    /* Vybrané místo z našeptávače je přísnější, takže se tohle při něm
       neuplatňuje — jinak by nad výpisem visely dvě hlášky o témže. */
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
    // Kroužek na mapě, popisek v legendě, tlačítko i odznak počítají
    // z jedné konstanty DNI_KONCI — viz isUrgent().
    var okUrgent = !urgentOnly || isUrgent(d);
    var okFav = !favOnly || isFav(d);
    /* Vybavení se bere z popisu nabídky. Co v popisu není, není známé —
       takový pozemek se tedy do výběru „má elektřinu" nedostane, ale
       nikde se netvrdí, že elektřinu nemá. */
    var okVybaveni = true;
    for (var vi = 0; vi < zadaneVybaveni.length; vi++) {
      if (!d.site || d.site.indexOf(zadaneVybaveni[vi]) < 0) { okVybaveni = false; break; }
    }
    var okCelek = !jenCelek || !d.podil;
    /* Filtry pochopené z věty. Sčítají se s ručními: „stavební" v textu a
       „Dražba" naklikaná v čipech znamená stavební dražbu, ne jedno nebo
       druhé. */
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
    /* Kraj z věty („orná půda Vysočina") se použije jako filtr rovnou tady,
       vedle rozbalovátka — ne místo něj. Kdo si vybere kraj v rozbalovátku
       a k tomu napíše jiný do věty, dostane průnik; to je jediné čtení,
       které nikomu nic nepřepíše za zády. */
    if (okDotaz && dotazFiltr.kraj && (d._gkraj || krajOf(d)) !== dotazFiltr.kraj) okDotaz = false;
    /* Cena za metr z věty („orná do 20 Kč/m2"). Tentýž výpočet jako
       u rozbalovátka — pozemek bez výměry do takového filtru nepatří,
       protože se u něj cena za metr spočítat nedá. */
    if (okDotaz && (dotazFiltr.zaMetrDo || dotazFiltr.zaMetrOd)) {
      var _zm = zaMetr(d);      // u podílu z výměry, která kupci připadne
      if (_zm == null) okDotaz = false;
      else if (dotazFiltr.zaMetrDo && _zm > dotazFiltr.zaMetrDo) okDotaz = false;
      else if (dotazFiltr.zaMetrOd && _zm < dotazFiltr.zaMetrOd) okDotaz = false;
    }
    /* „Se sítěmi" bez upřesnění: stačí, že inzerát uvádí aspoň jednu.
       Příjezdová cesta mezi ně nepatří — to není síť. */
    if (okDotaz && dotazFiltr.nejakeSite) {
      var _ms = false;
      for (var mi = 0; mi < SITE_KLICE.length; mi++) {
        if (d.site && d.site.indexOf(SITE_KLICE[mi]) >= 0) { _ms = true; break; }
      }
      if (!_ms) okDotaz = false;
    }
    /* „Levné" znamená totéž co přepínač „Pod obvyklou cenou" — jeden
       výpočet, ať si věta a tlačítko neprotiřečí. */
    if (okDotaz && dotazFiltr.levne && !podObvyklou(d)) okDotaz = false;
    /* I filtr musí počítat z výměry, kterou kupující dostane. Jinak by
       do „do 20 Kč/m²" propadaly podíly, které stojí desetinásobek —
       a byly by to zrovna ty nejvíc klamavé nabídky ze všech. */
    var _fzm = zaMetr(d);
    var okPerM2 = !maxPerM2 || (_fzm != null && _fzm <= maxPerM2);
    var okKraj = krajFiltr === 'all' || (d._gkraj || krajOf(d)) === krajFiltr;
    // „Pod obvyklou cenou" bere tentýž odhad, jaký se ukazuje na kartě —
    // a jen tam, kde se srovnává s podobně velkými pozemky. Jinak by sem
    // spadl každý hektar jen proto, že velké pozemky mají nižší cenu za metr.
    /* OKOLÍ. Do teď to byly dvě poloviční funkce: „Pozemky v okolí" jen
       SEŘADILY seznam podle vzdálenosti (ale zůstalo v něm všech 1953
       pozemků z celé republiky) a „Hlídat lokalitu" jen spočítalo, co
       u vás od minule přibylo — na seznam nesáhlo vůbec. Kdo si tedy
       nastavil, že chce hlídat okolí Křince, měl pod tím dál vypsané
       pozemky z celé republiky. Proto to „moc nefungovalo": web řekl
       „hlídáme Křinec a okolí do 10 km", a ukazoval něco jiného.
       Teď je z toho jedna věc: když je okolí nastavené, seznam i mapa
       ukazují JEN to, co je v okruhu. */
    var okOkoli = !okoliAktivni() || kmOd(mojeMisto, d) <= (mojeMisto.km || 10);
    /* Okruh z věty. Stojí vedle „okolí vašeho místa", ne místo něj:
       kdo si hlídá okolí Křince a napíše „do 30 km od Brna", dostane
       průnik — jediné čtení, které mu nic nepřepíše za zády. */
    var okOkruh = !(dotazFiltr.okruh && okruhStred)
      || kmOd(okruhStred, d) <= dotazFiltr.okruh;
    var okLevne = !levneOnly || podObvyklou(d);
    var okZlevnene = !zlevneneOnly || zlevnila(d);
    // Skryté zmizí ze seznamu — ale jen dokud si je člověk sám nevyžádá
    // (tlačítko „Zobrazit skryté"). Nenávratně se nic neztrácí.
    var okSkryt = ukazSkryte || !jeSkryty(d);
    var okProsle = ukazProsle || !jeProsle(d);
    return okType && okSearch && okMisto && okPresne && okDruh && okKat && okPrice && okArea && okUrgent && okFav && okSkryt
      && okPerM2 && okKraj && okLevne && okZlevnene && okOkoli && okOkruh && okProsle && okVybaveni && okCelek && okDotaz;
  }
  /* KTERÉ OMEZENÍ VYPRÁZDNILO VÝPIS
   *
   * „Zkuste filtry zmírnit" je rada, která neřekne který. Když jich má
   * člověk navrstvených pět (věta, dvě rozbalovátka, pásmo ceny a dvě
   * pilulky), hádá je pak jeden po druhém.
   * Spočítat se to přitom dá stejně jako počty u pilulek: každé omezení
   * se na chvíli vypne, spočítá se, kolik by nabídek bylo, a vypíše se
   * to, po jehož vypnutí jich zbude nejvíc. Když nepomůže ani jedno
   * samo o sobě, neřekne se nic — vymýšlet viníka by bylo horší než
   * mlčet.
   *
   * Jede se přes DATA jednou za omezení. Při dvou tisících nabídkách
   * a patnácti omezeních je to třicet tisíc průchodů, a jen ve chvíli,
   * kdy je výpis prázdný — tedy když člověk stejně čeká na odpověď. */
  /* Ze zadaného textu nechá jen slova, která web POCHOPIL (a ukazuje
     u nich odznaky). Zbytek je volný text, podle kterého se hledá obec.
     Používá se při rušení „hledaného textu": zrušit se má jen to
     hledání místa, ne celá věta. */
  /* CO WEB Z VĚTY NEPOCHOPIL, V SUROVÉM TVARU. Opak bezVolnehoTextu():
     slova z políčka, která si žádná rozpoznaná část nevzala. Je to
     skoro vždycky MÍSTO („Brno", „Kroměříž") — tedy ta část dotazu,
     která výpis zužuje nejvíc, a do 17. 12. jediná, po které v pruhu
     odznaků nezbyla ani stopa. Vrací se surově, jak to člověk napsal,
     ne normalizovaně: odznak „olomouc" by vypadal jako chyba. */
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

  /* VŠECHNA OMEZENÍ NA JEDNOM MÍSTĚ
   *
   * Jeden seznam slouží dvěma věcem naráz: podle něj se pozná, jestli je
   * vůbec něco zapnuté, a podle něj se hledá, které omezení výpis
   * vyprázdnilo. Kdyby to byly dva seznamy, rozejdou se — a přesně to se
   * stalo: kontrola „je zapnutý nějaký filtr" neznala kraj, cenu za metr,
   * vybavení ani NIC z toho, co se pochopí z věty. Čím líp pak web větě
   * rozuměl, tím spíš na „stavební Vysočina do 50 tis" odpověděl
   * „Tady zrovna nic není, zkuste to za pár dní" — přestože filtrů bylo
   * navrstveno pět. */
  function omezeni() {
    var d = dotazFiltr;
    var ven = [];
    /* Dva tvary jména, protože čeština skloňuje: „Nejvíc omezuje CENA"
       a „Zrušit CENU". S jedním tvarem stálo na tlačítku „Zrušit cena".
       Víceslovné podmínky jsou v uvozovkách — v obou větách pak sedí
       beze změny. */
    /* `popis` je text S HODNOTOU pro odznak nad výpisem („Cena do
       300 000 Kč"). `nazev`/`ctvrty` zůstávají obecné — používá je hláška
       u prázdného výpisu („Nejvíc omezuje CENA", „Zrušit CENU"), kde je
       hodnota navíc. Kdo popis nedostane, odznak nemá: text věty a
       vybrané místo mají odznaky vlastní. */
    /* POZOR: popis se plní jen z OVLÁDÁNÍ, ne z toho, co web pochopil
       z napsané věty. Ta má odznaky vlastní (dotazFiltr.casti) a bez
       tohohle rozlišení se zdvojily: „orná do 1 mil" v políčku dělalo
       odznaky „do 1 mil", „Orná půda" a k tomu druhou „Orná půda". */
    function pol(nazev, ctvrty, zapnute, vypni, vrat, popis) {
      if (zapnute) ven.push({ nazev: nazev, ctvrty: ctvrty, vypni: vypni, vrat: vrat, popis: popis || '' });
    }
    function rozsahText(od, doo, jed) {
      if (od && doo) return fmt(od) + '–' + fmt(doo) + ' ' + jed;
      if (doo) return 'do ' + fmt(doo) + ' ' + jed;
      if (od) return 'od ' + fmt(od) + ' ' + jed;
      return '';
    }
    /* Volný text (hledání obce) se ruší SÁM ZA SEBE — ne celá věta.
       Vyhodit i pochopené části by ukázalo číslo, které s tím omezením
       nemá nic společného: po vyčištění políčka zbude vždycky všechno. */
    /* POZOR na past: nastavHledani() schválně ruší vybrané místo (psaní
       ho má rušit). Při zkoušení „co kdyby tohle omezení nebylo" se ale
       nesmí zrušit nic jiného, než co se právě zkouší — jinak by se
       úleva přičetla textu, i když ji způsobilo místo. A hlavně: bez
       obnovení by vybrané místo po každé takové zkoušce tiše zmizelo. */
    /* JMENUJE SE TÍM, CO ČLOVĚK NAPSAL (17. 12.).
       U prázdného výpisu stálo „Nejvíc omezuje hledaný text" a pod tím
       tlačítko „Zrušit hledaný text". Naměřeno na „zahrada Zlín":
       zahrad je na webu 124, ve Zlíně žádná — odpověď je tedy správná,
       ale člověk se z ní nedozvěděl, že na vině je slovo „Zlín", které
       sám napsal. Majitel to shrnul: „je to nepřehledné a nefunguje."
       Název se proto bere z políčka. „Hledaný text" zbyde jen tehdy,
       když se do volného textu nedá ukázat prstem (prázdné zbylo). */
    var volnyNazev = (typeof volnyText === 'function' && volnyText()) || 'hledaný text';
    pol(volnyNazev, volnyNazev, !!searchToks.length,
      (function () { var mf = mistoFiltr;
        return function () { var t = bezVolnehoTextu(); searchEl.value = t; nastavHledani(t); mistoFiltr = mf; }; }()),
      (function () { var t = searchEl.value, mf = mistoFiltr;
        return function () { searchEl.value = t; nastavHledani(t); mistoFiltr = mf; }; }()));
    /* Vybrané místo je vlastní omezení, ne součást textu: „celý okres
       Most" zůstane zapnuté i tehdy, když se text z políčka smaže. */
    pol('vybrané místo', 'vybrané místo', !!mistoFiltr,
      function () { mistoFiltr = null; },
      (function () { var a = mistoFiltr; return function () { mistoFiltr = a; }; }()));
    /* Zúžení na přesný název je taky omezení — a zrovna tohle by byl
       jinak nejhůř dohledatelný viník prázdného výpisu: v políčku je
       napsaný název, který v nabídce je, a přesto nic. */
    pol('přesný název', 'přesný název', !ukazPodobne && !mistoFiltr && !!presnyNazev(),
      function () { ukazPodobne = true; },
      (function () { var a = ukazPodobne; return function () { ukazPodobne = a; }; }()));
    /* ODSTRANITELNÝ ŠTÍTEK. Bez něj by se z filtru na typ nemovitosti
       nedalo dostat ven jinak než hledáním v panelu — a hlavně by se
       u prázdného výpisu neukázal jako viník. */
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
    /* KRAJ MÁ TŘI ZDROJE a odznak musí ukázat kterýkoli z nich:
       výběr na mapě (selectKraj), parametr v odkazu a věta v hledání.
       Kdo přijde z krajské stránky odkazem index.html?kraj=…, vidí
       v seznamu 395 pozemků místo 1 960. Vysvětlení k tomu bylo —
       jenže v hlavičce UVNITŘ MAPY, a na telefonu je výchozí pohled
       seznam, takže mělo nulovou velikost a nikdo ho neviděl.
       Odznak stojí nad oběma pohledy, takže platí pro obojí. */
    /* ODZNAK MLUVÍ O VÝPISU, NE O MAPĚ (26. 12.).
       Stálo tu `|| selectedKraj`, takže po klepnutí na kraj NA MAPĚ
       naskočil nad výpisem odznak „Praha" a k němu „Zrušit filtry" —
       zatímco ve výpisu dál stálo 3 281 nabídek z celé republiky
       a hlavička v mapě sama říkala „výpis zůstává celá ČR". Web si
       tím ve dvou místech odporoval: odznak sliboval filtr, který
       nebyl. Teď odznak nese to, co opravdu filtruje karty —
       `krajFiltr` (panel, odkaz ?kraj=), `krajProVypis` (když si ho
       člověk pustí tlačítkem „Jen tenhle kraj ve výpisu") nebo kraj
       z napsané věty. Výběr na mapě má svoji hlavičku se šipkou zpět. */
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
    pol('vybavení z inzerátu', 'vybavení z inzerátu', !!(zadaneVybaveni.length || d.site.length || d.nejakeSite),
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
    pol('blížící se termín', 'blížící se termín', urgentOnly,   // popisek níž bere DNI_KONCI
      function () { urgentOnly = false; }, (function () { return function () { urgentOnly = true; }; }()),
      'Končí do ' + DNI_KONCI + ' dní');
    pol('„jen uložené"', '„jen uložené"', favOnly,
      function () { favOnly = false; }, (function () { return function () { favOnly = true; }; }()),
      'Jen uložené');
    pol('okolí vašeho místa', 'okolí vašeho místa', okoliZap,
      function () { okoliZap = false; }, (function () { return function () { okoliZap = true; }; }()),
      /* POZOR NA PÁDY — a tenhle odznak je porušoval. Stálo na něm
         „Do 50 km od Pelhřimov", což je stejná bota jako kdysi
         „v Vysočina kraji": po „od" patří druhý pád a skloňovat názvy
         obcí spolehlivě neumíme (Praha → Prahy, Loučeň → Loučně).
         Zkouška to pravidlo hlídá od začátku, jenže se dívala na
         podnadpis tabule; když tabule 29. 10. zmizela a zkouška se
         obrátila na odznak, který po ní tu větu zdědil, vyšlo najevo,
         že ji odznak porušuje. Věta je proto postavená tak, aby název
         zůstal v prvním pádě. */
      ((mojeMisto && mojeMisto.nazev)
        ? PKCisteni.sazba(mojeMisto.nazev) + ' a okolí do '
        : 'Vaše okolí do ') + ((mojeMisto && mojeMisto.km) || 10) + ' km');
    /* Okruh z věty je taky omezení — a bez téhle řádky by u prázdného
       výpisu nikdy nevyšel jako viník, takže by web radil zmírnit něco
       jiného. Odznak vlastní nedostává (`popis` je prázdný): ten má
       z věty, viz dotazFiltr.casti. */
    pol('okruh od místa', 'okruh od místa', !!(d.okruh && okruhStred),
      function () { d.okruh = null; },
      (function () { var a = d.okruh; return function () { d.okruh = a; }; }()));
    return ven;
  }

  /* Je vůbec něco zapnuté? Odpověď rozhoduje o tom, jestli se u prázdného
     výpisu řekne „zmírněte filtry", nebo „tady prostě nic není". */
  function jeNecoZapnute() { return omezeni().length > 0; }

  /* KONEC PANELU FILTRŮ.
     Filtry se používají hned, jenže kdo je naklikal, zůstal stát nahoře
     nad zavřeným panelem — nic mu neřeklo, že se něco stalo, a k výpisu
     se musel dorolovat sám. Tlačítko s živým počtem je ta odpověď:
     průběžně říká, kolik nabídek zbylo, a po klepnutí panel zavře,
     přepne na seznam a sjede k němu.
     Vedle něj jedno zřetelné „Zrušit filtry". Dosud se dalo všechno
     zrušit jen tlačítkem, které se ukazovalo jen tehdy, když výpis
     zůstal PRÁZDNÝ — tedy právě tehdy, když už bylo pozdě. */
  /* Sjet na SAMOTNÉ NABÍDKY, ne na celý blok s mapou. scrollToMap()
     míří na začátek bloku, jenže ten začíná hledáním a filtry — po něm
     zůstal výpis až u spodního okraje okna (naměřeno 762 px z 844).
     Kdo klepne na „Zobrazit 983 pozemků", chce vidět pozemky. */
  /* ROLOVAT SE MUSÍ TÍM, CO SE OPRAVDU ROLUJE.
     Na širokém okně výpis nesedí v okně, ale ve vlastním rámu:
     `aside.map-side` má `overflow-y:auto` — naměřeno na 1280 px 7 824 px
     obsahu na 698 px výšky. `window.scrollTo` v něm neudělá nic.
     Naměřeno 7. 11.: po stisku „další strana" zůstal vrch první karty
     na −6 851 px a `pageYOffset` na nule, a to i po pěti sekundách.
     Do té doby to zachraňovalo zaměření na kartu (focus roluje všechny
     rodiče, okno i rámy) — a to zmizelo ve chvíli, kdy se z nadpisu
     karty stal skutečný odkaz a `tabindex` z <li> odešel. Jedna oprava
     tedy potichu rozbila něco, co na ní viselo, aniž to bylo napsané.
     Na telefonu je `.map-side` `overflow-y:visible` (seznam a mapa se
     přepínají), takže se tam jako dřív roluje okno. */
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
    /* A s panely se zavře i celá řada otvíračů: na telefonu je od
       13. 11. vidět jen po rozkliknutí hledání (viz searchEl výš). */
    var pnl = document.querySelector('.map-controls-panel');
    if (pnl) pnl.classList.remove('mc-hledani');
    /* Přepnout na seznam, ne jen sjet: kdo filtruje, chce vidět nabídky.
       Když už je seznam zapnutý, klepnutí nic nezkazí. */
    var tab = document.querySelector('.mvt-btn[data-mv="seznam"]');
    if (tab && !tab.classList.contains('active')) tab.click();
    scrollNaVypis();
    /* ZAMĚŘENÍ KLÁVESNICE NESMÍ SPADNOUT NA <body>. Tohle tlačítko
       zavřením panelů v klidovém stavu bez zapnutého filtru SAMO ZMIZÍ
       (lišta akcí je od 12. 11. na telefonu vidět jen při otevřeném
       panelu nebo když je co rušit), takže by prohlížeč zaměření
       upustil — táž třída vady jako u „Zrušit filtry" níž.
       Zaměření jde na hlavičku výpisu, kam se zároveň roluje: nese
       počet, na který se člověk filtrováním ptal. preventScroll proto,
       že rolování si už obstaral scrollNaVypis a dvojí posun by
       stránkou cuknul. */
    var hl = document.getElementById('map-count');
    if (hl) { try { hl.focus({ preventScroll: true }); } catch (e3) { try { hl.focus(); } catch (e4) {} } }
  });
  if (akceZrusit) akceZrusit.addEventListener('click', function () {
    resetFilters();
    zavriPanely(null);
    /* ZAMĚŘENÍ KLÁVESNICE NESMÍ SPADNOUT NA <body>. Tohle tlačítko
       zrušením filtrů SAMO ZMIZÍ (prekresliAkceFiltru je schová, když
       není co rušit), takže prohlížeč zaměření upustí — naměřeno
       11. 11. na 390×844: activeElement === body. Kdo jede klávesnicí,
       se tím ocitne na začátku dokumentu a zpátky k filtrům se
       protabuje přes lištu, hledání a pět otvíračů.
       Je to táž zásada jako u vratZamereni() výš, jen tam se ruší VÝPIS
       a tady sám ovladač — proto se o to musí postarat obsluha.
       BERE HO SOUSED V TÉŽE ŘADĚ, KTERÝ ZŮSTÁVÁ. „Zobrazit N" stojí
       vedle a po zrušení filtrů nabídky nikdy nezmizí, takže je vždy
       povolené; výpis by byl horší cíl, protože akce se stala
       v ovládání filtrů a tam má člověk zůstat.
       preventScroll: pohled posouvá scrollNaVypis() o řádek níž, ne
       zaměření — jinak by se stránka hnula dvakrát. */
    /* OD 12. 11. SOUSED NEMUSÍ ZŮSTAT. „Zobrazit N" je na telefonu
       vidět jen při otevřeném panelu, takže po zrušení filtrů se
       zavřeným panelem zmizí celá lišta — a zaměření by spadlo na
       <body> i tak. Proto se nejdřív zkusí soused, a když ten na
       obrazovce není, bere zaměření hlavička výpisu (#map-count,
       `tabindex="-1"`), kam se zároveň roluje. `offsetParent` je
       spolehlivý test, protože display:none ho dá na null. */
    var nahradnik = document.getElementById('map-count');
    var kam = (akceHotovo && !akceHotovo.disabled && akceHotovo.offsetParent)
      ? akceHotovo : nahradnik;
    if (kam) {
      try { kam.focus({ preventScroll: true }); } catch (e) { try { kam.focus(); } catch (e2) {} }
    }
    scrollNaVypis();
  });

  /* ZAVÍRÁNÍ PANELŮ SKUPIN — na všech šířkách, protože od 10. 11. visí
     panel nad obsahem na všech šířkách. Vrstva se musí dát zavřít
     i jinak než trefením se zpátky do otvírače: Escapem a klepnutím
     vedle.
     JEDEN OTEVŘENÝ NAJEDNOU. Pět otevřených panelů nad sebou by se
     překrývalo (jsou absolutně umístěné) a člověk by nevěděl, který
     ovladač patří ke které skupině.
     KLEPNUTÍ V ZACHYCOVACÍ FÁZI, NE `pointerdown` — zůstalo to
     z rozbalování hledání, které tu bylo do 10. 11., a stálo to jednu
     pokaženou zkoušku: na dotek prstu se panel složil ještě před
     dopadem klepnutí, obsah pod prstem vyskočil nahoru a klepnutí
     přistálo na něčem jiném (test-okoli).
     A NEZAVÍRAJÍ okna, která se nad panelem otevírají: okno s rozsahem
     ceny se zavírá tlačítkem uvnitř sebe, a to leží mimo panel
     (test-naseptavac). */
  var NEZAVIRA_PANEL = '.rv-vrstva, .vm-ov, .modal, [role="dialog"], #nav';
  /* CO JE „PANEL FILTRŮ". Dvě třídy, a je to oprava vady, kterou
     nahlásil majitel 18. 12. 2026: „když dám zobrazit, menu na výběr
     se nezavře a je tam pořád a musím ho zavřít ručně."
     Filtry bývaly řada rozbalovátek `details.mf` (druh, typ, cena…);
     dnes je to JEDEN panel `details.ms-filters` („Druh, cena, výměra
     a další") a skupiny v něm jsou obyčejné bloky. Stylopis se na tu
     změnu přepsal (`:has(details.mf[open], details.ms-filters[open])`
     na šesti místech), skript ne — a protože `details.mf` v stránce
     není ANI JEDNO, přestalo panel zavírat všechno naráz: tlačítko
     „Zobrazit N nemovitostí", Escape, klepnutí vedle i odchod
     klávesnicí. Všechna čtyři místa čtou tenhle jeden výběr. */
  var PANELY_FILTRU = 'details.mf, details.ms-filters';
  function zavriPanely(krome) {
    var p = document.querySelectorAll(PANELY_FILTRU);
    for (var i = 0; i < p.length; i++) if (p[i] !== krome && p[i].open) p[i].open = false;
  }
  (function zavirani() {
    var panely = document.querySelectorAll(PANELY_FILTRU);
    if (!panely.length) return;
    for (var i = 0; i < panely.length; i++) {
      /* ZAVÍRÁ SE PŘI KLEPNUTÍ NA SOUHRN, NE V `toggle`.
         `toggle` se vykoná až po otevření a ještě ne hned: naměřeno,
         že hned po klepnutí na druhý otvírač jsou otevřené DVA
         panely, protože zavření prvního čeká ve frontě, a dva
         absolutně umístěné panely přes sebe jsou na jeden snímek
         vidět. Souhrn proto zavírá ostatní rovnou při klepnutí, ještě
         než se ten svůj otevře. Klávesnice tím není ošizená: Enter
         ani mezerník na souhrnu `click` nevynechají.
         A `toggle` SCHVÁLNĚ NEHLÍDÁ. Kdyby hlídal, nedal by se žádný
         panel otevřít ze skriptu jinak než po jednom — každé
         otevření by zavřelo předchozí — a zkoušky, které měří
         ovladače z několika skupin naráz, by měřily jen tu poslední
         (naměřeno: z pěti zůstal jeden). Dvě otevřené naráz nejsou
         vada, kterou by bylo třeba vynucovat kódem: člověk se k nim
         neklepne, a kdo si je otevře prohlížečem (hledání na
         stránce rozbaluje <details> samo), má radši obojí vidět než
         jedno zavřené pod rukou. */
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
      /* ESCAPE ZAVÍRÁ JEN TO NEJVRCHNĚJŠÍ. Nad panelem se otevírají
         další okna a Escape patří jim — jinak by člověku zmizelo
         i to, kam se má po zavření okna vrátit (test-naseptavac). */
      var kde = document.activeElement;
      if (kde && kde.closest && !kde.closest('.map-controls-panel')) {
        /* ZAMĚŘENÍ NA <body> NEPATŘÍ NIKOMU, a tím pádem Escape patří
           panelu. Stávalo se to po klepnutí do prázdného místa panelu
           a po Tabu ven z něj: panel zůstal otevřený, jeho lišta dál
           ležela přes spodek obrazovky a Escape se o ni odmítal
           postarat, protože podmínka výš hleděla jen na to, že
           zaměření není uvnitř. Okno nad panelem má přednost dál. */
        var okno = document.querySelector('.vm-ov:not([hidden]), .modal.open, [role="dialog"]:not([hidden])');
        if (kde !== document.body || okno) return;
      }
      d.open = false;
      var sum = d.querySelector('summary');
      if (sum) sum.focus();
    });
    /* A KDYŽ ZAMĚŘENÍ ODEJDE Z PANELU KLÁVESNICÍ, PANEL SE ZAVŘE.
       Myší se zavírá klepnutím vedle, klávesnicí se do 11. 11.
       nezavíral vůbec: kdo vytabuloval z poslední položky, nechal za
       sebou otevřený panel, jehož lišta je `position:fixed` u spodní
       hrany — a ta pak ležela přes zaměřenou kartu ve výpisu
       (WCAG 2.4.11, zakryté zaměření). Okna nad panelem a hlavní menu
       jsou z toho vyjmutá týmž seznamem jako u klepání. */
    (function zavriPriOdchodu() {
      var obal = document.querySelector('.map-controls-panel');
      if (!obal) return;
      obal.addEventListener('focusout', function (e) {
        var kam = e.relatedTarget;
        /* Bez `relatedTarget` zaměření opustilo celé okno (přepnutí
           karty prohlížeče) — tam se nic zavírat nemá. */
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

  /* Které omezení výpis vyprázdnilo. Zkusí se každé zvlášť vypnout
     a spočítá se, kolik by nabídek zbylo; vypíše se to, po jehož vypnutí
     jich je nejvíc. Když nepomůže ani jedno samo o sobě, neřekne se nic —
     vymýšlet viníka by bylo horší než mlčet. */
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

  /** Projde pozemek všemi filtry KROMĚ okolí — aby šlo poctivě spočítat,
      kolik by jich bylo ve větším okruhu (a ne kolik jich je celkem). */
  function visibleBezOkoli(d) {
    var byl = okoliZap; okoliZap = false;
    try { return visible(d); } finally { okoliZap = byl; }
  }
  /* Pro počty u štítků druhu: všechno ostatní platí, jen druh se
     nebere v potaz — jinak by štítek, na který se neklikne, hlásil nulu
     jen proto, že je vypnutý. */
  function visibleBezDruhu(d) {
    var byl = druhVybrane; druhVybrane = [];
    try { return visible(d); } finally { druhVybrane = byl; }
  }
  /* Počty u dlaždic typu nemovitosti se počítají PROTI OSTATNÍM
     FILTRŮM, ale bez tohohle — jinak by u nevybraných kategorií stála
     vždycky nula a nešlo by poznat, že tam něco je. Totéž co u druhu
     pozemku o řádek výš. */
  function visibleBezKategorie(d) {
    var byl = katVybrane; katVybrane = [];
    try { return visible(d); } finally { katVybrane = byl; }
  }
  /* CENA ZA METR SE POČÍTÁ Z VÝMĚRY, KTERÁ KUPUJÍCÍMU PŘIPADNE.
     U spoluvlastnického podílu je cena jen za zlomek pozemku, a u části
     z nich je v inzerátu výměra celé parcely — dělit tou celou výměrou
     znamená vyrobit číslo, které neplatí pro nikoho. (U těch ostatních
     je výměra už podílová a dělit se nesmí; rozhoduje `vymera_podilu`.) V Praze tím vycházel podíl 1/13 lesa jako
     nejlevnější pozemek ze všech (75 Kč/m²), přestože je ve skutečnosti
     nejdražší z té pětice (969 Kč/m²). Pořadí bylo obrácené.
     Výpočet je v js/ceny.js, ať ho mapa i stránka pozemku mají stejný.
     Když velikost podílu neznáme, nevrací se nic — a takový pozemek se
     v řazení podle ceny za metr neplete dopředu, protože o něm nevíme. */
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
  /* ČTVRŤ U VELKÝCH MĚST a pravidlo „obec se neopakuje po okresu"
     bydlí v js/karta-nabidky.js (mistoRadek) — kreslí týž řádek
     i na kartě Hlídání a na tipech. Kopie tady se 9. 11. zrušila. */
  function mistoRadek(d) {
    return (window.PKKarta && window.PKKarta.mistoRadek) ? window.PKKarta.mistoRadek(d) : '';
  }
  // „Rozprostření": u řazení Doporučené nechceme 5 dražeb (nebo 2× stejná obec)
  // za sebou. Zachová pořadí podle skóre, jen bere vždy nejlepší kousek, který
  // není stejného typu ani ze stejné obce jako ten předchozí. Výsledek = pestrá,
  // reprezentativní ukázka (prodej i dražba) místo jednotvárného shluku.
  /* FRONTY PODLE TYPU, NE JEDNA HROMADA. Pořadí i výběr zůstávají do
     písmene stejné — mění se jen to, jak se hledá další kousek.
     Dřív se z hromádky 3 281 nabídek pokaždé hledalo odpředu a vybraná
     se vysplicovala; čím víc jich ubylo, tím delší byly zbytečné
     průchody přes nabídky téhož typu. V profilu startu to dělalo
     192 ms (telefon, procesor ×4) a padalo to do rámce, v němž
     prohlížeč teprve kreslil první kartu výpisu.
     Typy jsou jen tři až pět (prodej, dražba, exekuce, od obce, od
     majitele), takže stačí držet jednu frontu na typ a brát z nich
     nejmenší vhodný index: místo průchodu celou hromadou se kouká na
     pět začátků. Výsledek je TÝŽ — hledá se pořád nejmenší index,
     který se liší typem i obcí, pak aspoň obcí, pak cokoli.
     Že se obě cesty na ostrých datech shodují položku po položce,
     přeměřuje scripts/test-poradi-pozemku.mjs. */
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
    /* Začátek fronty se posune za to, co už je vybrané. Dělá se to až
       při pohledu do fronty, takže každá položka se přeskočí jednou. */
    function posun(q, fi) { while (zac[fi] < q.length && vybrano[q[zac[fi]]]) zac[fi]++; }
    /* Nejmenší index v téhle frontě, který není z obce `lastPlace`. */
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
      // Kdo chce vidět, co přibylo, ať to má — dřív se podle data řadit nedalo vůbec.
      arr.sort(function (a, b) { return String(b.first_seen || '').localeCompare(String(a.first_seen || '')); });
    }
    else if (sortMode === 'area_asc') {
      // Malé parcely: zahrádka, přístup k pozemku, rozšíření zahrady.
      arr.sort(function (a, b) { return (a.area || Infinity) - (b.area || Infinity); });
    }
    else if (sortMode === 'drazba_asc') {
      /* Nejdřív končící dražba. Kdo chce dražit, potřebuje vědět, co hoří —
         a co je po termínu nebo termín nemá, patří za to. */
      arr.sort(function (a, b) {
        var da = daysUntil(a.extra), db = daysUntil(b.extra);
        var pa = (da == null || da < 0) ? Infinity : da;
        var pb = (db == null || db < 0) ? Infinity : db;
        return pa - pb;
      });
    }
    else if (sortMode === 'sleva_desc') {
      /* Největší sleva proti srovnatelným pozemkům v okolí — ne proti
         absolutní ceně. Nabídky, u kterých odhad nemáme (nebo je
         nedůvěryhodný), jdou dozadu: co neumíme spočítat, nemůžeme řadit. */
      var slevaVal = function (d) {
        var o = MODEL ? MODEL.odhad(d) : null;
        // Podíl dozadu: jeho sleva proti odhadu není sleva (viz podObvyklou).
        return (o && o.podleVelikosti && !o.pochybna && !o.nejisty && !o.podil) ? (o.podOdhadem || 0) : -1;
      };
      arr.sort(function (a, b) { return slevaVal(b) - slevaVal(a); });
    }
    else if (sortMode === 'nahodne') {
      // Úplně zamíchané — bez našeho názoru na to, co je dobrá nabídka.
      if (window.PKPoradi) window.PKPoradi.nahodne(arr, pkey);
    }
    else {
      /* Doporučené. Kvalita rozhoduje o pásmu a uvnitř pásma se pořadí
         každý den posune dál. Samo o sobě to ale nestačilo: horní pásma
         mají dohromady 64 nabídek, takže osm míst ve výpisu obsadila
         napořád. Posledních pár míst proto patří střídačce napříč celou
         nabídkou — podrobně v js/poradi.js. */
      if (window.PKPoradi) {
        window.PKPoradi.prostridej(arr, demand, pkey, window.PKPoradi.denIndex(),
          window.PKPoradi.KROK_ZA_DEN, window.PKPoradi.prihozeniSeance());
      }
      else arr.sort(function (a, b) { return demand(b) - demand(a); });
      declump(arr);
      /* Posledních pár míst na obrazovce patří řadě, ne pásmům. Bez toho
         se do osmimístného výpisu dostalo jen 64 nabídek z 1 947 — a to
         i po roce, protože horní pásma ta místa obsadila napořád. */
      if (window.PKPoradi && window.PKPoradi.stridacka) {
        window.PKPoradi.stridacka(arr, LIST_LIMIT, window.PKPoradi.MIST_NA_STRIDACKU,
          window.PKPoradi.denIndex(), pkey, window.PKPoradi.prihozeniSeance(),
          function (d) { return !jeProsle(d); });
      }
    }
    // Co už proběhlo, patří dolů — ať v jakémkoli řazení. Mrtvý záznam
    // nahoře je horší než žádný.
    arr.sort(function (a, b) { return (jeProsle(a) ? 1 : 0) - (jeProsle(b) ? 1 : 0); });
    // Zvýrazněné (placené) inzeráty nahoru — stabilní dořazení zachová pořadí uvnitř skupin.
    arr.sort(function (a, b) { return (isFeatured(b) ? 1 : 0) - (isFeatured(a) ? 1 : 0); });
    return arr;
  }

  // Interní skóre pro řazení „Doporučené" a výběr špičky (★ Doporučujeme).
  // Čím výhodnější cena/m² a zajímavější typ, tím vyšší. Není to počet lidí —
  // slouží jen k pořadí, žádné vymyšlené „sledující" se nikde nezobrazují.
  /* SKÓRE SE POČÍTÁ PŘI SESTAVENÍ, NE V TELEFONU.
     Formule žije v cenovém modelu (js/ceny.js, poptavka) a sestavení ji
     projede přes všechny nabídky do pole `dm` — viz
     scripts/generate-data-rezy.mjs. Důvod: výchozí pořadí „Doporučené"
     se řadí podle tohohle čísla, takže ho web potřeboval pro VŠECHNY
     nabídky, kdežto na obrazovce jich je 24. Naměřeno v prohlížeči na
     telefonu 390 px: na jedno vykreslení 3 899 volání odhadu ceny pro
     1 925 různých pozemků, a odhad prohledává okolí — podle profilu to
     byla nejdražší položka startu.
     ZÁLOŽNÍ CESTA ZŮSTÁVÁ a je to tatáž formule, jen spočítaná tady:
     kdo dostane data bez pole `dm` (náhradní data o pár set řádků výš,
     starý soubor z mezipaměti prohlížeče), uvidí totéž pořadí, jen si
     na něj počká. Když se nepostavil cenový model, spočítá se skóre bez
     bodů za slevu — pořadí podle typu nabídky zůstane, jako zůstávalo
     i dřív. A kdyby se nenačetl ani js/ceny.js, dostanou všechny
     nabídky touž hodnotu a výpis zůstane v pořadí dat; dřív by v té
     chvíli vyšlo pořadí podle typu. Je to tvrzení o stránce, která
     v tu chvíli nemá ani odhady, ani percentily, ani verdikt o ceně,
     takže pořadí výpisu je tam ta nejmenší ze škod. */
  function demand(d) {
    if (d._demand != null) return d._demand;
    if (typeof d.dm === 'number') { d._demand = d.dm; return d._demand; }
    d._demand = MODEL ? MODEL.poptavka(d)
      : (window.PK_CENY && window.PK_CENY.poptavka ? window.PK_CENY.poptavka(d, null) : 15);
    return d._demand;
  }

  var LIST_LIMIT = 8;
  /* KOLIK NABÍDEK SI ČLOVĚK MŮŽE DOČÍST. Výpis ukazoval osm z dvou tisíc
     a pod nimi řádku „+ 1 988 dalších příležitostí najdete na mapě" —
     klepnutí na ni přepnulo na mapu. Na telefonu je přitom výchozí pohled
     SEZNAM, takže kdo si chtěl nabídky jen pročítat, dostal osm a dál
     musel do mapy, kde se čte špatně (tečky se překrývají, viz zámek
     krajů). Web tím působil prázdně, i když má 2 019 nabídek.
     Teď se dá dočítat po dvanácti. Strop je, protože karta nese náhled
     i odznaky: devadesát šest karet je ještě plynulých, dva tisíce ne —
     a kdo prošel osm obrazovek, hledá stejně spíš filtrem než rolováním. */
  /* STRÁNKY, NE DONEKONEČNA PRODLUŽOVANÝ SEZNAM.
   *
   * Dřív se začínalo na osmi a tlačítko přidávalo dalších dvanáct na
   * konec. Mělo to dvě vady. Ta zjevná: člověk jel pořád dolů, klepl,
   * jel dál a nikdy nebyl na konci. A ta horší, které si nikdo nevšiml —
   * seznam měl STROP 96 POLOŽEK a pak už jen oznámil, že zbytek je na
   * mapě. Při 1 994 nabídkách se jich tedy 1 898 v seznamu nedalo
   * zobrazit vůbec.
   *
   * Stránkami se obojí řeší naráz: konec stránky je konec, klepnutí
   * vrátí na začátek výpisu a projít jdou všechny nabídky.
   *
   * POZOR, LIST_LIMIT ZŮSTÁVÁ OSM. Neřídí stránku, ale střídání
   * doporučených na první obrazovce (viz stridacka výš) — to je jiný
   * systém a velikost stránky s ním nemá co dělat. */
  var NA_STRANKU = 24;
  var stranka = 0;
  var posledniOtiskFiltru = null;
  // Ukazatel u „Cena, výměra a řazení" — kolik doplňkových filtrů je aktivních,
  // ať uživatel pozná, že něco filtruje, i když je panel sbalený.
  /* ROZBALOVÁNÍ HLEDÁNÍ TU BYLO DO 10. 11. A JE PRYČ — a je to velká
     úspora kódu za lepší chování.
     ------------------------------------------------------------------
     Na úzkém displeji bylo vidět jen pole s lupou a všechno ostatní
     (okolí, druhy nabídek, „Druh, cena, výměra a další") se ukázalo až
     po klepnutí do pole. Ušetřilo to nad výpisem 365 px z 844, jenže
     schovávalo to FILTRY, tedy hlavní funkci webu: naměřeno, že na
     320, 390 i 768 px měly nulovou velikost, dokud se do hledání
     neklepne, a nikoho nenapadne klepat do hledání kvůli filtrům.
     Šlo s tím 125 řádků: přepínání třídy na <body>, tlačítko „Filtry",
     tlačítko „Hotovo", zavírání Escapem, zavírání klepnutím mimo
     a zavírání Enterem v poli.
     CO Z TOHO ZŮSTALO, zůstalo v zavirani() níž, protože to platí
     i pro panely jednotlivých skupin: zavírá se v ZACHYCOVACÍ fázi
     `click`, ne na `pointerdown` (na dotek prstu se panel složil ještě
     před dopadem klepnutí a obsah pod prstem vyskočil — chytila to
     zkouška test-okoli), a nezavírá klepnutí v oknech, která se nad
     panelem otevírají (test-naseptavac: okno s rozsahem ceny se zavírá
     tlačítkem uvnitř sebe, a to leží mimo panel). */


  var msfBadge = document.getElementById('msf-badge');
  /* Číslo v odznaku u zavřeného panelu.
     Dřív mělo VLASTNÍ ruční výčet a rozcházelo se se skutečností:
     neznalo kraj, cenu za metr, „pod obvyklou cenou", okolí ani vybrané
     místo, zato počítalo řazení (které nic nefiltruje) a každou síť
     zvlášť. Číslo tedy klidně ukazovalo „2" u pěti zapnutých filtrů.
     Teď se počítá z TÉHOŽ seznamu, ze kterého se kreslí odznaky —
     kolik odznaků je vidět, tolik jich číslo hlásí. */
  function zapnutaOmezeni() {
    return omezeni().filter(function (o) { return o.popis; });
  }
  function pocetFiltru() {
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    return casti.length + (mistoFiltr ? 1 : 0) + zapnutaOmezeni().length;
  }
  /* POČET U KAŽDÉHO OTVÍRAČE — kolik voleb je zapnutých v JEHO skupině.
     Jména jsou tatáž, jakými se omezení pojmenovávají v omezeni(),
     takže odznak nemůže počítat něco, co výpis nefiltruje, ani naopak.
     Co do žádné skupiny nepatří (hledaný text, vybrané místo, kraj,
     okolí, „jen uložené"), se u otvíračů nepočítá — v žádném z nich se
     to ani nenastavuje. Celkový odznak u akcí počítá všechno, takže
     součet skupin může být menší; jsou to dvě různé otázky („co je
     zapnuté v téhle skupině" a „kolik toho výpis omezuje"), ne dvě
     odpovědi na jednu.
     ŽE JMÉNA SEDÍ, SE MĚŘÍ V PROHLÍŽEČI, ne tvrdí v komentáři: každou
     skupinu zapne scripts/test-filtry-radek.mjs a ptá se, jestli se
     u jejího otvírače ukázal počet. Překlep ve jménu by tedy spadl,
     místo aby tiše ukazoval nulu. */
  var SKUPINY_FILTRU = [
    ['mf-druh', ['druh nabídky']],
    ['mf-typ', ['typ nemovitosti']],
    ['mf-pozemek', ['druh pozemku']],
    ['mf-cena', ['cena', 'výměra', 'cena za metr']],
    ['ms-filters', ['vybavení z inzerátu', '„jen celé pozemky"',
      '„pod obvyklou cenou"', '„zlevněné"', 'blížící se termín']]
  ];
  /* STAV PILULKY SE PÍŠE DVĚMA ZPŮSOBY NARÁZ: TŘÍDOU PRO OKO
     A `aria-pressed` PRO ODEČÍTAČ.
     Řádek „Druh nabídky" (Vše · Prodej · Dražba · Exekuce · Obec ·
     Přímo od majitele) nesl vybranou volbu JEN třídou .active, tedy
     barvou a výplní. Naměřeno 11. 11. na 390×844: u všech pilulek
     `aria-pressed` i `role` prázdné, takže odečítač přečte „Prodej,
     tlačítko" a vybranou volbu nepozná — a kdo nerozlišuje barvy, ten
     na obrazovce taky ne (WCAG 1.4.1 a 4.1.2).
     Stav se přepíná na ČTYŘECH místech (výchozí stav, klepnutí, obnova
     z úložiště a obnova ze zpětného tlačítka); čtyři kopie by se
     rozešly při první změně, tak je tu jedna funkce. */
  /* „1 zapnutý filtr / 2 zapnuté filtry / 5 zapnutých filtrů" —
     české počítání má tři tvary a web je drží na jednom místě
     (plPozemek o kus výš dělá totéž pro nabídky). */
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
    /* POČET SE POČÍTÁ NA JEDNOM MÍSTĚ, ne tady podruhé. Od 10. 11. tu
       stál týž vzorec opsaný ručně (text + místo + omezení), zatímco
       `pocetFiltru()` o pár řádků výš dělala totéž a nikdo ji nevolal.
       Dvě kopie jednoho vzorce se rozejdou při první změně — a odznak
       u akcí by pak hlásil jiné číslo než odznaky nad výpisem, které
       z téhož počtu vycházejí. */
    var n = pocetFiltru();
    if (msfBadge) {
      if (n > 0) { msfBadge.textContent = n; msfBadge.hidden = false; }
      else { msfBadge.hidden = true; }
    }
    /* ČÍSLO SAMO NEŘEKNE, ČEHO SE TÝKÁ. Odečítač přečetl u otvírače
       „Cena 2, tlačítko, sbaleno" a u akcí holé „1" — dvojka může být
       dva filtry, dvě volby nebo dvě nabídky (WCAG 1.3.1 a 2.4.6).
       Naměřeno 11. 11. na 390×844: všech pět odznaků skupin i souhrn
       nesly jen číslici a žádný skrytý text.
       SLOVO JDE DO SOUSEDA, NE DO ODZNAKU. V odznaku by se přičetlo
       k jeho textu a dvě zkoušky, které z něj počet čtou číslem
       (test-naseptavac, test-filtry-radek), by dostaly „1 zapnutý
       filtr" místo 1. Sourozenec se pozná atributem, ne třídou —
       nová třída bez pravidla ve stylopisu by se hlásila hlídači
       mrtvých jmen. */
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

  /* POZNÁMKY SE STÁHNOU Z ÚČTU JEDNOU ZA NAČTENÍ. Značka „Poznámka" na
     kartě se čte z prohlížeče, aby bylo vykreslování okamžité — jenže
     v novém nebo vyčištěném prohlížeči tam nic není, dokud se poznámky
     nestáhnou. Bez tohohle by poznámka napsaná na telefonu nebyla na
     počítači ve výpisu vidět vůbec, a právě o to tu šlo.
     Stahuje se odsud, ne z bootu: výpis se vykresluje i cestami, které
     bootem neprojdou (sdílený odkaz, obnovený filtr), a značka má být
     vidět při každé z nich. */
  /* ULOŽENÉ POZEMKY SE STÁHNOU Z ÚČTU STEJNĚ JAKO POZNÁMKY — a ze
     stejného důvodu: v novém prohlížeči nejsou, dokud se nestáhnou.
     Sloučení (co nahrát, co naopak smazat, protože to člověk odebral
     jinde) dělá js/ulozene-ucet.js. */
  /* MODUL AŽ TEHDY, KDYŽ JE CO SLUČOVAT. Sloučení s účtem dává smysl
     jen přihlášenému; nepřihlášenému `sync()` stejně nic neudělá (viz
     js/ulozene-ucet.js), takže se kvůli němu nestahuje nic. */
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
  /* Modul uložených se dotáhne a teprve pak se udělá, co se mělo.
     Když se stažení nepovede, neudělá se nic — a to je v pořádku:
     uložené pozemky žijí v prohlížeči i bez něj, modul jen přidává
     přenos na účet. */
  function sUlozenymi(pak) {
    dotahniModul('ulozene-ucet', 'PKUlozeneUcet').then(pak).catch(function () {});
  }

  /* POZNÁMKY TAKY AŽ TEHDY, KDYŽ JSOU. Modul kreslí na kartě odznak
     „Poznámka" a slučuje poznámky s účtem. Prvnímu návštěvníkovi bez
     účtu neudělá ani jedno: v prohlížeči žádnou poznámku nemá. Dotahuje
     se proto jen tehdy, když v úložišti poznámka je (vrátivší se
     návštěvník) nebo když je kdo přihlášený (může je mít na účtu).
     Po dotažení se výpis překreslí, aby odznak naskočil. */
  var poznStazeno = false;
  function stahniPoznamky() {
    if (poznStazeno) return;
    if (!jePrihlasen() && !mamVUlozisti('pk_poznamky_v1')) return;
    poznStazeno = true;   // nastavit PŘED voláním, ať se překreslení nezacyklí
    dotahniModul('poznamky', 'PKPoznamky').then(function () {
      if (!window.PKPoznamky) return;
      /* Odznak na kartě se čte z prohlížeče, takže překreslit se musí
         i tehdy, když sloučení s účtem nic nezmění nebo neběží. */
      renderList();
      if (!window.PKPoznamky.sync) return;
      window.PKPoznamky.sync().then(function (zmen) {
        if (zmen) renderList();
      }).catch(function () {});
    }).catch(function () {});
  }

  /* NÁVRAT Z PAMĚTI PROHLÍŽEČE. Poznámka se píše na stránce pozemku,
     takže cesta je vždycky výpis → pozemek → napíšu → zpátky. Při
     běžném načtení se výpis vykreslí znovu a značka je hned vidět
     (změřeno). Jenže prohlížeč umí stránku vrátit z paměti tak, jak
     byla — žádný skript se znovu nespustí — a pak by na kartě visel
     stav z doby PŘED napsáním. Na telefonu je to ta obvyklá cesta,
     ne výjimka. Překresluje se jen při persisted; při obyčejném načtení
     už vykreslil boot a druhé kolo by bylo zbytečné. */
  window.addEventListener('pageshow', function (e) {
    if (!e || !e.persisted) return;
    var l = document.getElementById('opp-list');
    if (!l || !l.children.length) return;   // ještě se nestihlo nic vykreslit
    poznStazeno = false;                    // ať se poznámky z účtu doberou znovu
    renderList();
  });

  /* OHLÁŠENÍ POČTU VÝSLEDKŮ. Naměřeno (oddíl 93): po napsání „Brno"
     do hledání se na stránce změní 19 míst a v živé oblasti není ani
     jedno — kdo nevidí, napsal hledání a nedozvěděl se nic, ani „nic
     nenalezeno". U vybraného druhu to bylo 0 z 13. Hlásí se proto
     počet, a u napsané věty i to, co se z ní vzalo: odznaky
     „Rozpoznáno z hledání" (#ms-chipy) jsou jinak vidět jenom očima,
     a právě ony říkají, jak web věty rozumí.
     TŘI PODMÍNKY, ABY TO BYLA POMOC A NE OTRAVA:
      · čeká se 700 ms, takže psaní po písmenech nehlásí každý úhoz;
      · hlásí se, jen když se změnil DOTAZ, ne počet. Posun mapy mění
        „na mapě" a opakovat po každém tažení „15 pozemků" je otrava.
        Naopak porovnávat jen tu větu by bylo horší, než se zdálo:
        naměřeno, že „Brno" dalo týž počet 15 jako výchozí výpis, takže
        by se napsané hledání neohlásilo vůbec — člověk by napsal dotaz
        a neslyšel nic. Podpisem je proto stav, který si web sám
        zapisuje do adresy (stavProAdresu()) BEZ výřezu mapy.
      · PRVNÍ vykreslení se nehlásí vůbec. To by odečítači skočilo do
        čtení stránky, kterou si člověk právě otevřel — počet si
        přečte v nadpisu výpisu, kam právě došel.
     Oblast samotná je v index.html a je ve stromu od začátku prázdná;
     proč to tak musí být, stojí v oddílu 92 u showToast(). */
  var ohlasT = null, ohlasPodpis = null;
  function ohlasVysledky(matched) {
    var el = document.getElementById('vysledky-stav');
    if (!el) return;
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    var vzato = [];
    if (mistoFiltr) vzato.push(popisMista());
    for (var i = 0; i < casti.length; i++) if (casti[i].popis) vzato.push(casti[i].popis);
    var veta = (matched === 0 ? 'Nic nenalezeno' : fmt(matched) + ' ' + plPozemek(matched) + ' ve výpisu')
      + (vzato.length ? '. Z hledání vzato: ' + vzato.join(', ') : '');
    var podpis;
    try {
      var stav = stavProAdresu();
      stav.poloha = null;   // výřez mapy není nový dotaz
      podpis = JSON.stringify(stav) + '|' + favOnly + '|' + ukazSkryte + '|' + ukazProsle;
    } catch (e) { podpis = veta; }
    /* ZÁKLAD SE BERE HNED, NE AŽ V ČEKAJÍCÍM HLÁŠENÍ. Naměřeno:
       když se „první vykreslení se nehlásí" rozhodovalo teprve uvnitř
       setTimeoutu, stačilo napsat dotaz do 700 ms od prvního
       vykreslení — čekající hlášení se tím zrušilo a za „první" se
       vzal ten dotaz. Člověk napsal hledání a neohlásilo se nic. */
    if (ohlasPodpis === null) { ohlasPodpis = podpis; return; }
    clearTimeout(ohlasT);
    ohlasT = setTimeout(function () {
      if (podpis === ohlasPodpis) return;
      ohlasPodpis = podpis;
      el.textContent = veta;
    }, 700);
  }

  /* ZAMĚŘENÍ KLÁVESNICE MUSÍ PŘEŽÍT PŘEKRESLENÍ VÝPISU.
     Naměřeno (oddíl 96) tak, že se před klepnutím prvek zaměřil a po
     překreslení se přečetlo document.activeElement:

       křížek „Tenhle mě nezajímá" na kartě → body
       „Zobrazit skryté (1)" v hlavičce     → body

     Kdo jede klávesnicí, zmáčkne na kartě ✕ a skončí na začátku
     dokumentu: aby se dostal zpátky tam, kde byl, musí protabovat
     hlavičku, hledání i filtry. Přitom karta sama o vině není — výpis
     se celý přestaví (`listEl.innerHTML = ''`) a nářadí v hlavičce
     taky, takže zaměřený prvek prostě přestane existovat a prohlížeč
     zaměření upustí na <body>.

     NIC SE NEKRADE. Vrací se jen tehdy, když zaměření doopravdy spadlo
     na <body> — kdo píše do hledání (a renderList běží při každém
     úhozu), o kurzor nepřijde. */
  function zapamatujZamereni() {
    var a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement) return null;
    var karta = a.closest ? a.closest('.opp-item') : null;
    var karty = karta ? [].slice.call(listEl.querySelectorAll('.opp-item')) : null;
    /* DLAŽDICE FILTRU SE POZNÁ PODLE SVÉHO KLÍČE, NE PODLE id — ŽÁDNÉ
       NEMÁ. Panely „Druh pozemku" a „Typ nemovitosti" se při každém
       překreslení výpisu staví znovu (`innerHTML`), takže zaměřená
       dlaždice přestane existovat. Naměřeno 11. 11. na 390×844: po
       Enteru na „Jiný pozemek" skončilo zaměření na <body>, a to u osmi
       dlaždic z osmi — kdo zaškrtává tři druhy, protabuje řádek
       otvíračů třikrát. Klíč nese `data-druh`, respektive `data-kat`
       (viz prekresliDruhy a prekresliKategorie), a podle něj se dá
       táž dlaždice najít v nově vykresleném panelu. */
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
    /* JEDINÁ POJISTKA, A VYBRALO JI MĚŘENÍ. Nejdřív tu byly dvě: k téhle
       ještě `if (z.prvek.isConnected) return` s poznámkou „prvek přežil,
       není co řešit". Sabotáž ji odhalila jako MRTVOU — když prvek
       překreslení přežije, podrží si i zaměření, takže se vrátí už na
       řádku níž. Změřeno i na nářadí, které nastrojeDoHlavicky()
       PŘESTĚHUJE (appendChild v Chromiu zaměření neupustí: #mc-rychly
       po překreslení zaměřený zůstal). A kdyby někdy přežil a zaměření
       přesto upustil, ta pojistka by vrácení ZABRÁNILA, tedy škodila. */
    var a = document.activeElement;
    if (a && a !== document.body && a !== document.documentElement && a.isConnected) return;
    function dej(el) {
      if (!el) return false;
      /* preventScroll: vracíme zaměření, ne pohled. Bez toho by
         prohlížeč k prvku odskrolloval a člověk by si myslel, že mu
         stránka ujela sama. */
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      return document.activeElement === el;
    }
    // Nářadí v hlavičce se přestaví se stejnými id — stačí je najít znovu.
    if (z.id && dej(document.getElementById(z.id))) return;
    /* Dlaždice filtru podle klíče. Hledá se PRŮCHODEM, ne selektorem:
       klíčem je jméno druhu nebo kategorie („Zastavěná plocha
       a nádvoří"), tedy text s mezerami a diakritikou, který by se do
       selektoru musel složitě escapovat. */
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
      /* Když karta zmizela (právě se skryla), bere se ta, co nastoupila
         na její místo — tedy stejné místo v seznamu, jako kdyby člověk
         viděl. Na konci seznamu předchozí. */
      var nova = ta || karty[z.poradi] || karty[z.poradi - 1] || karty[0];
      if (nova) {
        if (z.naKarte && z.trida && dej(nova.querySelector('.' + z.trida))) return;
        /* Nezbývá-li v nové kartě týž ovladač, bere se odkaz v nadpisu.
           Do 7. 11. tu stálo `dej(nova)`, tedy zaměření na samo <li> —
           a to od chvíle, kdy se z nadpisu karty stal skutečný odkaz,
           nejde: <li> nemá `tabindex`. Zaměření proto propadalo až na
           poslední záchyt v hlavičce výpisu, ačkoli karta ve výpisu
           byla. Tahle větev je vzácná (všechny karty mají tytéž
           ovladače), ale mrtvá být nemá. */
        if (dej(nova.querySelector('.opp-odkaz'))) return;
      }
    }
    /* Poslední záchyt: „Zobrazit skryté" v hlavičce výpisu. Je to
       zároveň cesta zpátky k tomu, co se právě skrylo. */
    dej(document.getElementById('mc-skryte'));
  }

  /* Odpočet, po kterém se shodí třída příjezdu karet — drží se mimo
     renderList, aby se při rychlém překreslování nehromadil. */
  var prijezdCas = null;
  function renderList() {
    /* POČITADLO PRO ZKOUŠKU. Web ho sám nepoužívá. Je tu proto, že
       zbytečné druhé překreslení celého výpisu se na obrazovce nepozná
       — jen stojí telefon skoro sekundu práce. Změřit to zvenčí jinak
       nejde; viz scripts/test-jedno-vykresleni.mjs. */
    try { window.PK_VYKRESLENI = (window.PK_VYKRESLENI || 0) + 1; } catch (e) {}
    /* I odsud, ne jen z refreshFavBtn(): do „jen uložené" se dá dostat
       i hlasem (viz pol('„jen uložené"', …)), a ta cesta tlačítko
       nepřekresluje. Je to jedno přiřazení, ne přestavba. */
    recentViditelnost();
    var zamereni = zapamatujZamereni();
    stahniPoznamky();
    stahniUlozene();
    // Adresa drží krok s filtry — odtud se sdílí (viz zapisAdresu()).
    zapisAdresu();
    /* Počty u štítků druhu se přepočítávají při každém překreslení —
       závisí na ostatních filtrech, takže statické číslo by lhalo,
       jakmile se zapne cokoli dalšího. */
    prekresliDruhy();
    prekresliKategorie();
    updateFilterBadge();
    vykresliOkruhNaMape();
    ulozFiltr();
    /* NÁŘADÍ VEN, NEŽ SE SEZNAM VYSYPE.
       Dnes už sedí v hlavičce výpisu, takže ho `innerHTML = ''`
       nemá jak smazat — tohle je pojistka na stránku, která se
       otevřela ještě s předchozí podobou (nářadí mezi kartami):
       smazání by bylo nadobro, getElementById by vracel null a nářadí
       by se po prvním sáhnutí na filtr už nevrátilo.
       Našla to zkouška test-rozvrzeni („Cannot read properties of null
       (reading 'hidden')"), ne já — ruční kontrola po PRVNÍM vykreslení
       je v pořádku a vada se ukáže až napodruhé. */
    nastrojeDoHlavicky(false);
    listEl.innerHTML = '';
    var vis = [], visIds = [];
    DATA.forEach(function (d) {
      if (visible(d)) { vis.push(d); visIds.push(d._id); }
    });
    syncMarkers(visIds);
    prekresliRadar();   // radar u urgentních dražeb sleduje týž filtr jako výpis
    // Seznam drží vybraný kraj. Bez toho si člověk klikl na „Jihomoravský kraj"
    // (nebo přišel odkazem ?kraj=…), mapa se přiblížila k Brnu — a pod ní se
    // nabízely pozemky z Kroměříže a Písku.
    // Kraj se bere PODLE GEOMETRIE (_gkraj), stejně jako u teček na mapě a
    // u počtu v hlavičce. Dřív se tu filtrovalo podle okresu (krajOf) — a
    // protože se u 7 záznamů okres a poloha neshodnou, hlavička slibovala
    // jiné číslo, než kolik seznam ukázal (u 9 ze 14 krajů, o 1–3 nabídky).
    /* Podle krajProVypis, ne selectedKraj: na mapě si člověk může
       prohlížet kraj, aniž by si tím zúžil karty. Viz selectKraj(). */
    if (krajProVypis) vis = vis.filter(function (d) { return (d._gkraj || krajOf(d)) === krajProVypis; });
    var matched = vis.length;
    sortVis(vis);
    /* Co je právě na obrazovce — v tomhle pořadí a s těmihle filtry.
       Odtud bere vývoz do tabulky; kdyby si sahal na DATA, vyvezl by
       něco jiného, než co člověk vidí. */
    posledniVyber = vis;
    // „Výhodná cena" jen pro skutečně nejlevnější špičku (podle Kč/m²),
    // ne pro třetinu — aby badge nesvítil skoro všude.
    var pv = vis.map(perM2Val).filter(function (x) { return isFinite(x) && x > 0; }).sort(function (a, b) { return a - b; });
    var dealMax = pv.length >= 5 ? pv[Math.min(2, pv.length - 1)] : 0;
    // „★ Doporučujeme" jen pro JEDINOU nejlepší nabídku — ať odznak něco znamená
    // (dřív svítil na 3 kartách za sebou = vypadalo to jako spam).
    var hotIds = {};
    if (vis.length >= 5) {
      /* Pojistka navíc: i kdyby se skóre někdy počítalo jinak, štítek
         „Doporučujeme" nesmí nikdy sednout na nabídku, kterou sami
         označujeme za pochybnou. Doporučit a zároveň varovat nejde. */
      /* NEJDŘÍV ŘADIT, POTOM HLEDAT — ne naopak.
         Dokud se nejdřív filtrovalo, sáhlo se po odhadu ceny pro KAŽDOU
         viditelnou nabídku: na čisté úvodní stránce je vidět celá
         databáze, takže 1 926 odhadů na jedno vykreslení, a to jen proto,
         aby se z nich vzala JEDNA. Teď se pořadí udělá podle skóre (to je
         po předpočítání zdarma, viz demand()) a odhad se vytáhne až
         u nabídek odshora, dokud jedna neprojde — obvykle u první.
         Výsledek je týž prvek: oba způsoby berou nabídku s nejvyšším
         skóre, která projde oběma podmínkami, a při shodě skóre tu
         dřívější (řazení v JS je stabilní). */
      var hotPoradi = vis.slice().sort(function (a, b) { return demand(b) - demand(a); });
      for (var hI = 0; hI < hotPoradi.length; hI++) {
        var hD = hotPoradi[hI];
        var hO = MODEL ? MODEL.odhad(hD) : null;
        if (hO && (hO.pochybna || hO.nejisty)) continue;
        /* A nikdy na úředně stanovenou cenu — viz poptavka() v js/ceny.js. */
        if (MODEL && MODEL.spravniCena && MODEL.spravniCena(hD)) continue;
        hotIds[hD._id] = true;
        break;
      }
    }
    /* ZMĚNA FILTRU VRACÍ NA PRVNÍ STRANU.
     *
     * Nulovat to v každé obsluze zvlášť nejde uhlídat — filtrů je přes
     * dvacet a na ten jediný, co se zapomene, se přijde až tím, že
     * člověk po zapnutí „Dražba" skončí na páté straně z pěti. Místo
     * toho se porovná OTISK FILTRŮ: skládá ho js/odkaz.js, tedy totéž,
     * co se píše do adresy, jen bez výřezu mapy (ten se mění při každém
     * posunu a stranu měnit nemá). Kdo přidá nový filtr do toho seznamu,
     * dostane tohle zadarmo. */
    if (window.PKOdkaz) {
      var _st = stavProAdresu(); _st.poloha = null;
      var otisk = PKOdkaz.zapis(_st);
      if (otisk !== posledniOtiskFiltru) { posledniOtiskFiltru = otisk; stranka = 0; }
    }
    /* Když se filtrem seznam zkrátí, nesmí člověk zůstat na stránce,
       která už neexistuje — vypadalo by to jako „nic nenalezeno". */
    var stran = Math.max(1, Math.ceil(matched / NA_STRANKU));
    if (stranka >= stran) stranka = stran - 1;
    if (stranka < 0) stranka = 0;
    var odKusu = stranka * NA_STRANKU;
    var top = vis.slice(odKusu, odKusu + NA_STRANKU);
    var kolik = odKusu + top.length;
    var karticky = [];

    /* Množina už otevřených se čte JEDNOU na celou stránku výpisu, ne
       u každé karty — schránka je synchronní a dvacet čtení za překreslení
       by stálo víc než celé vykreslení. */
    var videneKlice = (window.PKVideno && window.PKVideno.mnozina) ? window.PKVideno.mnozina() : {};

    top.forEach(function (d, rank) {
      var t = TYPE[d.type];
      var perM2 = zaMetr(d);
      var hot = !!hotIds[d._id];
      var jeVidene = PKKlic.jeMezi(videneKlice, d);
      var li = document.createElement('li');
      /* JEN JMÉNA, KTERÁ NĚKDO ČTE. Stálo tu navíc
         `(hot ? ' is-hot' : '') + (isFeatured(d) ? ' is-featured' : '')`
         a na ta dvě jména není v celém repozitáři jediné pravidlo,
         jediné `classList.contains` ani jediná zmínka ve zkoušce.
         Komentář u .opp-item v css/styles.css přitom patnáct řádků
         popisoval barevné obtažení karty podle druhu, které na webu
         nikdy nebylo — kdo přišel za tím jménem, hledal pravidlo,
         které neexistuje.
         Výpočty za nimi se NERUŠÍ: `hot` kreslí odznak .opp-hot níž
         a isFeatured() řadí výpis, barví značku na mapě a kreslí
         odznak „Zvýrazněno".
         DRUH (`d.type`) NA KARTĚ ZŮSTÁVÁ, i když na něj taky není
         jediné pravidlo ve stylopisu. ČTE HO ZKOUŠKA:
         scripts/test-barvy.mjs podle něj u každé karty ve výpisu zjistí,
         který druh to je, a pak ověří, že puntík odznaku má barvu
         SVÉHO druhu z palety. Dělá to `DRUHY.find((c) =>
         e.classList.contains(c))`, tedy jménem z pole — hledání
         `classList.contains('sale')` ho nenajde a já jsem na to právě
         takhle narazil: jméno jsem smazal jako mrtvé a zkouška pak
         měřila nulu karet. */
      li.className = 'opp-item ' + d.type + (jeVidene ? ' je-videne' : '');
      li.setAttribute('data-id', d._id);
      /* Klíč pozemku na kartě. _id je číslo z dat a mezi běhy robota se
         mění; klíč je to, pod čím si web pamatuje oblíbené, viděné
         i poznámky. Díky němu se dá o kartě poznat, ke kterému pozemku
         patří, bez prohledávání dat — a zkouška může ověřit, že značka
         „Poznámka" visí na SPRÁVNÉ kartě, ne na kterékoli. */
      li.setAttribute('data-pk', pkey(d));
      /* KARTA NENÍ TLAČÍTKO A UŽ SE ZA NĚJ NEVYDÁVÁ.
         Stálo tu `role="button"`, `tabindex="0"` a `aria-label`
         složený z druhu, místa a výměry. Mělo to tři vady naráz
         a všechny byly změřené v prohlížeči 6. 11.:

         · CENA SE NEPŘEČETLA. Přístupné jméno karty bylo „Dražba ·
           Hradec Králové · 2 481 m²" — a u role="button" je jméno
           to jediné, co odečítač o ovladači řekne. Uvnitř karty přitom
           stálo „59 000 Kč" a „24 Kč/m²". Nejdůležitější číslo na
           celém webu bylo pro nevidomého neviditelné.
         · UVNITŘ TLAČÍTKA BYLA DVĚ DALŠÍ TLAČÍTKA. „Uložit" a „Skrýt"
           jsou skutečné <button>y. Podle ARIA má role="button"
           potomky jen ozdobné, takže se k nim odečítač nemá jak
           dostat. (Chromium je ve svém stromu ukazuje — proto se
           na to nepřišlo dřív; NVDA ani VoiceOver se tím neřídí.)
         · NIKDE ŽÁDNÝ ODKAZ. Na kartě nebyl jediný <a href>, celé
           otvírání dělal JS. Prostřední tlačítko myši tedy neudělalo
           nic, Ctrl+klepnutí taky ne a v stavovém řádku se při najetí
           neukázalo, kam to vede. Na výpisu nabídek, kde si lidé
           běžně otvírají pět pozemků do pěti karet, je to drahé.

         Místo toho je odkazem NADPIS karty (.opp-odkaz níž), který se
         přes stylopis roztáhne přes celou kartu — klepnout jde pořád
         kamkoli. Hlídá to scripts/test-karta-odkaz.mjs. */
      var days = daysUntil(d.extra);
      // Dražba po termínu vypisovala PRÁZDNO a vypadala jako živá nabídka.
      // countdownText() přitom „proběhlo" umí — jen se nikdy nezavolalo,
      // protože podmínka pouštěla dál jen budoucí termíny. Kdo klikne na
      // dražbu, která byla minulý měsíc, se podruhé nevrátí.
      /* ODZNAK MUSÍ ŘÍCT, CO ZA TŘI DNY JE.
         Stálo tu holé „za 3 dny" — a z toho se nepozná, jestli za tři
         dny něco začíná, končí, nebo jestli to je stáří inzerátu.
         Majitel webu se zeptal doslova „co znamená za 3 dny".
         Termín v datech má jen dražba a exekuce (naměřeno na ostrých
         datech: 101 + 9 nabídek, jiný druh termín nenese), takže to
         slovo je vždycky „Dražba" a nemůže lhát.
         countdownText() samotný se nemění: na stránce pozemku stojí
         pod nadpisem „Dražba", kde je kontext jasný. */
      var cd = days == null ? ''
        : (days < 0 ? '<span class="opp-cd opp-proběhlo">Dražba proběhla</span>'
                    : '<span class="opp-cd' + countdownClass(days) + '">Dražba ' + countdownText(days) + '</span>');
      /* DRUH JE NADPIS KARTY, PARCELA PATŘÍ K MÍSTU.
         Dřív stály vedle sebe v jednom podřádku („Ostatní plocha ·
         parc. 123/4"), což je dohromady věta o ničem: druh říká, CO se
         prodává, parcelní číslo KDE to je. Druh je proto nadpis — jako
         na Sreality, kde v nadpisu stojí typ a výměra — a parcela stojí
         na řádku s obcí a okresem, kde se podle ní dá dohledat
         v katastru. */
      /* U POZEMKU DĚLÁ NADPIS DRUH, u ostatního kategorie — a to není
         nedůslednost. „Orná půda" řekne kupujícímu víc než „Pozemek",
         kdežto u bytu `druh` nemá smysl vůbec a u domu je to nanejvýš
         druh pozemku POD ním, takže by v nadpisu stála „Zastavěná
         plocha a nádvoří" tam, kde se prodává dům. Celé odůvodnění je
         u nadpisKategorie() v js/kategorie.js. */
      var druhCap = katNadpis(d)
        || (d.druh ? d.druh.charAt(0).toUpperCase() + d.druh.slice(1) : '');
      var sub = hasParcel(d) ? 'parc. ' + d.parcel : '';
      // Řádek s výměrou a Kč/m² (cena je zvlášť, velká, nahoře v těle karty)
      var figs =
        /* U PODÍLU JE VÝMĚRA CELÉ PARCELY, ALE CENA JEN ZA ZLOMEK.
           Když vedle sebe stojí holé „25 000 Kč" a „445 m²", každý si je
           vydělí — a vyjde mu cena, kterou nikdo neplatí. Cenu za metr
           u podílu neznámé velikosti proto neukazujeme vůbec (viz
           js/ceny.js), jenže ta dvě čísla svádějí k dělení i tak.
           Stačí u výměry říct, čeho se týká. */
        /* A ŘÍCT TO SPRÁVNĚ. Štítek „celá parcela" visel u KAŽDÉHO
           podílu — jenže u většiny z nich výměra celá parcela není:
           robot umí z textu inzerátu dokázat, že uložená výměra je už
           ta podílová (`vymera_podilu`), a v datech to platí u 400
           z 507 podílů. Těm 400 tedy karta tvrdila, že pozemek je
           zlomek toho, co je napsáno. Štítek proto říká, co ta výměra
           opravdu je. */
        (hasArea(d)
          ? '<span class="m">' + fmt(d.area) + '\u00a0m²'
            /* ŠTÍTEK ŘÍKÁ, ČEHO SE TA VÝMĚRA TÝKÁ. U podílu je to buď celá
               parcela, nebo už podílová výměra (viz výš). U bytu a garáže
               je to podlahová plocha — holé „54 m²" vedle pozemků, kde
               totéž číslo znamená plochu parcely, je dvojsmysl přesně
               toho druhu, jaký tady podíly už jednou vynutily.
               Podíl má přednost: upozornění, že v ceně je zlomek, váží
               víc než to, jaká plocha se měří. */
            + (d.podil
                ? '<i class="m-celek">' + (d.vymera_podilu ? 'výměra podílu' : 'celá parcela') + '</i>'
                : (katVymera(d) ? '<i class="m-celek">' + esc(katVymera(d)) + '</i>' : ''))
            + '</span>'
          : '<span class="m">výměra neuvedena</span>') +
        // Vzdálenost se ukazuje vždycky, když je od čeho měřit — dřív jen při
        // řazení „podle okolí", takže si jí nikdo nevšiml.
        /* A ŘÍKÁ, OD ČEHO SE MĚŘÍ. Štítek psal holé „39 km" a nikde na
           obrazovce nestálo, od čeho: uložené místo se po návratu na web
           obnoví, ale okolí se schválně NEZAPNE (viz okoliZap), takže
           odznak s hlídaným místem nad výpisem není. Číslo tedy viselo
           ve vzduchu — majitel se musel zeptat, co těch 39 km znamená,
           a měl pravdu, že se to z karty poznat nedalo.
           Titulek sám by nestačil: na telefonu se nemá kde ukázat,
           takže to musí být vidět v textu.
           CENU TOHO ZNÁM. Měřeno na 24 kartách s reverzí (vrácení textu
           srovná výpis zpátky na pixel): „od vás" stojí +298 px z 9 899
           na 430 px, +244 z 9 490 na 390 px, +80 na 360 px a +25 na
           320 px — nejvíc 3 % výpisu za to, že číslo jde přečíst.
           Delší „vzdušnou čarou ode mě" by stálo +590 px, tedy obrazovku
           a půl, a je proto jen v titulku. */
        (function () {
          /* VZDÁLENOST JEN TAM, KDE NĚCO ZNAMENÁ. Ukazovala se u každé
             karty, jakmile web znal nějaké místo — a majitel na to:
             „když mám vyplněnou polohu, nemá to ukazovat, jak daleko to
             je ode mě, bez smyslu." Má pravdu: uložené místo seznam
             neomezuje ani neřadí (viz okoliZap výš), takže „107 km od
             vás" u bytu v Mostě je číslo bez otázky. Smysl dostane ve
             dvou případech: když je seznam PODLE vzdálenosti seřazený
             (číslo vysvětluje pořadí), nebo když je zapnuté okolí
             (číslo říká, kde v tom okruhu nabídka leží). */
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
      /* CENA ZA METR PATŘÍ K CENĚ, NE K VÝMĚŘE.
         Stála v prvním řádku jako rámeček vedle výměry, zatímco cena
         měla řádek sama pro sebe. Dvě čísla, která se spolu porovnávají
         („kolik to stojí" a „kolik to stojí za metr"), byla od sebe
         nejdál, co na kartě šlo, a to za metr navíc vypadalo jako
         odznak, ne jako cena.
         VÝŠKU TO NEUŠETŘILO A NETVRDÍM TO. Naměřeno 26. 10. na 390 px:
         text pod fotkou 143 px před i po. Řádky byly tři a zůstaly tři
         — výměra a cena za metr se do prvního řádku vešly vedle sebe.
         Je to změna čitelnosti, ne místa.
         Je to zároveň to, co o kartě tvrdí komentář o kus níž od
         samého začátku („cena a čísla stojí na účaří v jednom řádku") —
         kód to dělal jinak a komentář o tom léta lhal. */
      var perM2Html = perM2 ? '<span class="opp-perm2"' + zaMetrTitul(d) + '>' + fmt(perM2) + ' Kč/m²</span>' : '';
      // Stavové odznaky pohromadě na jednom řádku
      var chips = [];
      // (ztišení přebytečných barev řeší jednaBarva() na konci sestavení)
      var kdeKarty = '';
      /* Pro zkoušku se odkládá SUROVÝ výsledek modelu (úroveň a místo),
         ne hotová věta. Kdyby se odkládala věta, porovnávala by zkouška
         značku s týmž výrazem, který ji vyrobil — a prošla by, i kdyby
         se do odznaku psal okres nabídky. Vyzkoušeno: přesně tahle
         sabotáž mi jednou prošla. */
      var srovnaniModel = null;
      if (isFeatured(d)) chips.push('<span class="opp-feat">Zvýrazněno</span>');
      if (cd) chips.push(cd);
      /* ZMĚNA CENY JE FAKT, NE ODHAD. Odznak „−52 % proti okolí" je
         model, který se může mýlit; „majitel sám šel dolů o 25 %" je
         doložená věc — nabídka leží a prodávající už jednou ustoupil.
         Proto stojí mezi odznaky hned nahoře. Text skládá js/zlevneni.js,
         ať se karta, stránka pozemku a tabulka nerozejdou. */
      var _zm = window.PKZlevneni ? window.PKZlevneni.zmena(d) : null;
      /* Skok nad PKZlevneni.MEZ_PODEZRELA není sleva, ale pravděpodobně
         chyba zdroje — dostane proto odznak „k ověření", ne zelené
         „Zlevněno". Zelená na kartě zve ke kliknutí a u 125 000 → 9 000
         by zvala na cenu, která v inzerátu nestojí. */
      if (_zm) chips.push('<span class="' + (_zm.podezrela ? 'opp-overit'
        : (_zm.dolu ? 'opp-zlevneno' : 'opp-zdrazeno'))
        + '" title="' + esc(window.PKZlevneni.popis(_zm, fmt)) + '">'
        + esc(window.PKZlevneni.text(_zm)) + '</span>');
      /* Odznak výhodné ceny. Když umíme spočítat obvyklou cenu v okolí,
       * řekneme to rovnou takhle — „o 92 % pod obvyklou v okrese" je
       * údaj, kdežto „levnější než 92 % podobných" je pořadí v žebříčku
       * a člověk si pod tím nic nepředstaví. Percentil zůstává jako
       * záloha tam, kde na odhad není dost srovnání. */
      // Varování o nevěrohodné ceně patří na KARTU, ne jen do detailu.
      // Kdo do detailu neklikne, dozví se to až pozdě — a zrovna tuhle
      // informaci potřebuje vidět hned.
      /* Odznak „cena k ověření" se přidává na dvou místech (nevěrohodná
         cena za m² a odhad, kterému nevěříme). Na téže kartě by pak mohl
         být dvakrát — proto sem patří obojí. */
      var _odhadPochybny = MODEL && (function () {
        var x = MODEL.odhad(d);
        return !!(x && x.podleVelikosti && (x.pochybna || x.nejisty));
      })();
      /* U známého podílu se obecné „cena k ověření" nepřidává: odznak
         „podíl" níž říká totéž, jen přesně a jedním slovem. Dva odznaky
         o téže věci jen zabírají řádek. */
      /* ÚŘEDNĚ STANOVENÁ CENA NENÍ ANI VAROVÁNÍ, ANI VÝHODA — JE TO FAKT.
         U státní půdy podle § 12 stanoví cenu úřad, ne trh, a je proto
         zlomkem tržní (u orné půdy medián 8 Kč/m² proti 74, u zahrady 40
         proti 791 — web to sám uvádí na cena-pozemku.html). Karta z toho
         dělala poplach: naměřeno na ostrých datech, že ze 204 takových
         nabídek dostalo 136 odznak „ověřit cenu" („to už nebývá sleva,
         ale spoluvlastnický podíl… chyba v inzerátu") a dalších 11
         „cena k ověření". Ověřovat tu není co; cena je taková ze zákona.
         Odznak to proto říká rovnou, a to týmž neutrálním stylem jako
         „podíl" — taky fakt o tom, co a za co se prodává. */
      var _uredni = !!(MODEL && MODEL.spravniCena && MODEL.spravniCena(d));
      var varujemeOCene = !!(MODEL && MODEL.neduveryhodna(d) && !_odhadPochybny && !d.podil && !_uredni);
      if (_uredni) {
        chips.push('<span class="opp-urad" title="Cenu stanovil úřad podle § 12 zákona o Státním pozemkovém úřadu, ne trh — za tuhle cenu prodává SPÚ oprávněné osobě. S cenami na trhu se neporovnává.">úřední cena (§ 12)</span>');
      }
      if (varujemeOCene) {
        chips.push('<span class="opp-overit" title="Cena za m² je hluboko pod obvyklou — bývá to spoluvlastnický podíl, pozemek bez přístupu nebo chyba v inzerátu">cena k ověření</span>');
      }
      var _od = (MODEL && !_uredni) ? MODEL.odhad(d) : null;
      /* Sleva se tvrdí jen tam, kde se srovnávalo s podobně velkými pozemky
         (jinak by každý dvanáctihektarový vyšel jako trhák) A ZÁROVEŇ kde
         je uvěřitelná. „−91 % proti okolí" není sleva, je to varování:
         u orné půdy za 6 Kč/m² jde skoro jistě o spoluvlastnický podíl,
         jinou výměru v dražbě nebo špatně načtenou cenu. Dřív měly tyhle
         nabídky zelený odznak se slevou a sedávaly úplně nahoře. */
      /* SLOVO PODLE TOHO, CO SE PRODÁVÁ (27. 12.). Všechny věty níž
         mluvily o „pozemcích" — i u bytu, domu nebo garáže, kterých
         je v datech třetina. Percentil i odhad se počítají
         v přihrádce podle skupiny nabídky, takže byt se srovnává
         s byty; věta to teď říká taky. */
      var _slovo = (window.PK_CENY && window.PK_CENY.slovoNabidky)
        ? window.PK_CENY.slovoNabidky(d) : 'pozemků';
      var _tehoz = (window.PK_CENY && window.PK_CENY.druhNabidky)
        ? window.PK_CENY.druhNabidky(d) : ' téhož druhu';
      if (_od && _od.podleVelikosti && _od.pochybna) {
        chips.push('<span class="opp-overit" title="Cena je o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou cenou podobných ' + _slovo + ' — to už nebývá sleva, ale spoluvlastnický podíl, jiná výměra v dražbě nebo chyba v inzerátu. Ověřte si podklady.">' +
          'ověřit cenu</span>');
      } else if (_od && _od.podleVelikosti && _od.nejisty && _od.podOdhadem >= 25 && !_od.podil) {
        /* Odhad, kterému sami nevěříme (ceny srovnávaných pozemků se liší
           násobky). Zelený odznak by tvrdil jistotu, kterou nemáme. */
        chips.push('<span class="opp-overit" title="Cena vychází o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou, jenže ceny podobných ' + _slovo + ' v okolí se mezi sebou liší násobky — odhad je proto jen hrubý. Ověřte si podklady.">' +
          'cena k ověření</span>');
      } else if (_od && _od.podleVelikosti && _od.podOdhadem >= 25 && !_od.podil) {
        /* U známého podílu se o slevě nemluví: cena za metr je nízká
           z podstaty věci, protože v ceně je zlomek pozemku a výměra je
           celá. Odznak „podíl" níž to řekne rovnou. */
        // Na kartě musí odznak vyjít na JEDEN řádek i na úzkém displeji.
        // „o 65 % pod obvyklou" verzálkami se na mobilu lámalo na dva.
        /* Na odznaku je „okolí", protože delší text se na mobilu láme —
           ale KDE to okolí je, musí jít zjistit. Odhad se počítá nejdřív
           v okrese, a když tam není dost nabídek, v kraji; na ostrých
           datech je krajských skoro polovina. Místo je proto v popisku
           (title), odkud ho vezme i odečítač obrazovky, a v data-kde,
           kde si ho sáhne ověřit zkouška. */
        srovnaniModel = { uroven: _od.uroven, kde: _od.kde };
        kdeKarty = kdeSrovnani(_od);
        chips.push('<span class="opp-deal" data-kde="' + esc(kdeKarty) + '" title="Cena je o ' + _od.podOdhadem +
          '\u00a0% pod obvyklou cenou podobných ' + _slovo + ' ' + esc(kdeKarty || 'v okolí') + '">−' + _od.podOdhadem + '\u00a0% proti okolí</span>');
      } else if (perM2 && dealMax && perM2 <= dealMax && !varujemeOCene && !_uredni) {
        /* `!_uredni`: u státní půdy podle § 12 je cena za metr nejnižší
           na webu z podstaty věci, takže by tahle větev („patří k těm
           nejlevnějším na obrazovce") označila za výhodné právě ty
           nabídky, u kterých cena o trhu nevypovídá. Odznak „úřední cena
           (§ 12)" výš říká, co to je. */
        /* NA JEDNÉ KARTĚ NESMÍ STÁT „CENA K OVĚŘENÍ" A „VÝHODNÁ CENA" ZÁROVEŇ.
           Tahle větev se chytá jen podle ceny za metr — je to „tři
           nejlevnější na obrazovce" — a tři podmínky nad ní, které hlídají
           důvěryhodnost, všechny vyžadují `odhad.podleVelikosti`. Když
           odhad vyjde NULL (málo srovnatelných pozemků téže velikosti
           v okrese i v kraji), nabídka jimi proklouzne až sem. Odznak
           „cena k ověření" se přitom přidává o kus výš a na jiném
           pravidle (MODEL.neduveryhodna), takže se obě hlášky sešly na
           téže kartě: varuj a zároveň doporuč.

           Naměřeno na ostrých datech přes celou ČR a všech 77 okresů:
           odznak padne 137×, z toho 3× na kartu, která o téže ceně
           zároveň varuje. Všechny tři jsou stavební pozemky bez odhadu —
           Český Brod za 3,3 Kč/m² (11 000 Kč za 3 315 m²) a Jizerní
           Vtelno za 6,7. U toho prvního píše sám inzerent „dva stavební
           pozemky ve velmi žádané lokalitě města", takže 11 000 Kč není
           prodejní cena; stránka pozemku k němu proto žádný verdikt
           neukazuje. Jen karta na mapě ho vedla jako trhák.

           Totéž pravidlo už drží „★ Doporučujeme" o kus níž („Doporučit
           a zároveň varovat nejde") i okresní stránky
           (scripts/generate-region-pages.mjs). Chybělo jen tady. */
        var _di = dealInfo(d);
        srovnaniModel = _di ? { uroven: _di.uroven, kde: _di.kde } : null;
        kdeKarty = kdeSrovnani(_di);
        /* I v popisku se říká, z kolika nabídek to vyšlo — stejný důvod
           jako na stránce pozemku (js/pozemek.js): u 42 % verdiktů je
           vzorek menší než dvacet. V popisku to nic nestojí, protože
           ten se stejně rozbaluje až pod prstem. */
        var _zKolika = (_di && _di.sample > 0) ? ' (' + _di.sample + ' ' + (_di.sample >= 2 && _di.sample <= 4 ? 'nabídky' : 'nabídek') + ')' : '';
        /* S ČÍM SE SROVNÁVALO, PATŘÍ DO VĚTY — A JE TO JEN TÝŽ TYP.
           Percentil se počítá v přihrádce `type|druh|okres`, takže
           u dražby je to vyvolávací cena proti vyvolávacím cenám, ne
           proti tomu, za kolik se pozemky prodávají. Stránka pozemku to
           psala („…pozemků téhož druhu V DRAŽBĚ v okrese Litoměřice"),
           karta ne — a byla to tedy ta nepravdivá z obou vět o témže
           pozemku. Kolik karet se to týká: tahle větev je v řadě až
           čtvrtá, takže se do ní mimo prodej dostane 129 nabídek a jen
           u dvou z nich by věta nesla procento; zbylých 127 má obecnější
           tvar „patří k nejnižším", kterému typ chyběl stejně. */
        var _skup = (window.PK_CENY && window.PK_CENY.skupinaText)
          ? ' ' + window.PK_CENY.skupinaText(d.type) : '';
        chips.push('<span class="opp-deal" data-kde="' + esc(kdeKarty) + '" title="' +
          (_di && _di.cheaper >= 70
            ? (_di.nejlevnejsi
                ? 'Nejlevnější z\u00a0' + _di.sample + '\u00a0' + _slovo + _tehoz + _skup + ' ' + esc(kdeKarty || 'v okolí')
                : 'Levnější než ' + _di.cheaper + '\u00a0% ' + _slovo + _tehoz + _skup + ' ' + esc(kdeKarty || 'v okolí') + _zKolika)
            : 'Cena za m² patří k nejnižším u ' + _slovo + _tehoz + _skup + ' ' + esc(kdeKarty || 'v okolí')) + '">' +
          (_di && _di.cheaper >= 70
            ? (_di.nejlevnejsi ? 'nejlevnější v\u00a0okolí' : 'levnější než ' + _di.cheaper + '\u00a0%')
            : 'výhodná cena') + '</span>');
      }
      /* Podíl patří na kartu, ne až do detailu. Bez něj vypadá cena za
         metr jako trhák — přitom se kupuje zlomek pozemku, ne pozemek.
         Tvrdí se jen to, co v popisu stojí, proto „podle inzerátu". */
      if (d.podil) {
        chips.push('<span class="opp-podil" title="Podle popisu inzerátu se prodává spoluvlastnický podíl, ne celý pozemek — velikost podílu si ověřte v katastru">'
          + (d.zlomek ? 'podíl ' + esc(d.zlomek) : 'podíl') + '</span>');
      }
      if (hot) chips.push('<span class="opp-hot">Doporučujeme</span>');
      // „Nové od minulé návštěvy" — první odznak v řadě, ať je hned vidět,
      // co člověk ještě neviděl.
      if (jeNovy(d)) chips.unshift('<span class="opp-nove">Nové</span>');
      /* MOJE POZNÁMKA ÚPLNĚ PRVNÍ. Poznámka byla doteď vidět jen uvnitř
         toho jednoho inzerátu — člověk si ji napsal, za týden procházel
         výpis a nic mu nepřipomnělo, že u téhle nabídky už něco ví.
         Je to zároveň jediný odznak, který napsal ON; ostatní říkají, co
         o pozemku víme my. Proto stojí před „Nové" a proto nese slovo,
         ne jen ikonu: ikona na kartě plné odznaků zapadne. */
      var poznTxt = '';
      if (window.PKPoznamky && window.PKPoznamky.text) {
        try { poznTxt = window.PKPoznamky.text(d) || ''; } catch (e) { poznTxt = ''; }
      }
      /* Nejvýš tři odznaky. Karta jich uměla vyrobit pět a na mobilu pak
       * každý zabral vlastní řádek — místo přehledu vznikl sloupec štítků.
       * Pořadí výš je zároveň pořadím důležitosti, takže se ořezává odzadu:
       * „Doporučujeme" ustoupí termínu dražby i slevě. */
      if (chips.length > 3) chips = chips.slice(0, 3);
      chips = jednaBarva(chips);
      if (jeSkryty(d)) li.classList.add('je-skryty');
      li.innerHTML =
        /* TLAČÍTKA JSOU DĚTI KARTY, NE NÁHLEDU — a stálo to jednu
           ztmavlou stránku. Na ploché kartě (telefon) má náhled
           112×70 px a tři překryvné prvky se na něm nepotkaly jen tak
           tak: „Skrýt" leželo 4 px od jeho středu, kam míří prst při
           otevírání nabídky, a na odznaku kategorie. Chtěl jsem je
           proto zavěsit na kartu, a šlo to zkusit stylem —
           `.opp-media{position:static}`. Jenže uvnitř náhledu jsou
           absolutně umístěné i SAMOTNÝ SNÍMEK (.opp-map) a jeho
           ztmavení (.opp-mgrad): statický náhled je pustil na kartu
           taky, takže se tmavý obdélník roztáhl přes celou kartu
           a výpis zčernal. Naměřeno snímkem obrazovky, a hlídač
           test-skryt-videt to hlásil jako „tlačítko se nekreslí".
           Správné místo je tedy ve značce, ne ve stylu: obě tlačítka
           jsou dětmi <li class="opp-item">, který je `position:
           relative`, a náhled si dál ořezává jen svůj snímek.
           Na širokém displeji se tím nemění nic — tam náhled zabírá
           celou šířku karty nahoře, takže „vpravo nahoře" je pořád
           nad fotkou. */
        '<div class="opp-media">' +
          mapThumb(d) +
        '</div>' +
          /* JMÉNO ZAČÍNÁ TÍM, CO JE NA TLAČÍTKU VIDĚT (WCAG 2.5.3).
             Do 11. 11. tu stálo „Odebrat z uložených", zatímco na
             tlačítku svítilo „Uloženo" — a to v něm není ani jako
             podslovo. Kdo web ovládá hlasem, řekl „klepni Uloženo"
             a nestalo se nic; kdo poslouchá odečítač, slyšel jiné
             slovo, než vidí soused vedle. Totéž platilo u křížku
             („Skrýt" proti „Tenhle mě nezajímá") o kus níž. */
          '<button type="button" class="opp-fav' + (isFav(d) ? ' on' : '') + '" aria-label="' + (isFav(d) ? 'Uloženo — odebrat z uložených' : 'Uložit pozemek') + '">' + BM_SVG +
          /* Záložka má taky slovo, ze stejného důvodu jako křížek vedle:
             ikona sama o sobě neřekne, jestli ukládá, sdílí nebo hlásí.
             Dvojice „Skrýt / Uložit" se na snímku přečte bez učení. */
          '<span class="os-t">' + (isFav(d) ? 'Uloženo' : 'Uložit') + '</span></button>' +
          '<button type="button" class="opp-skryt" aria-label="' + (jeSkryty(d) ? 'Vrátit do seznamu' : 'Skrýt — tenhle mě nezajímá') + '" title="' + (jeSkryty(d) ? 'Vrátit do seznamu' : 'Skrýt — tenhle mě nezajímá') + '">' +
          /* ZNAK JE VE <span>, A NENÍ TO OZDOBA. Kroužek pod ním kreslí
             ::before jako absolutně umístěný prvek; pravidlo
             „.opp-skryt > *{position:relative}" ho má přebít, jenže holý
             textový uzel není prvek, takže na něj neplatilo — a kroužek
             se kreslil PŘES křížek. Na kartě pak byl bílý puntík, a nic
             v něm. (Záložka pro uložení tuhle vadu nemá: její obsah je
             <svg>, tedy prvek.) */
          /* KŘÍŽEK SÁM O SOBĚ NEŘEKNE NIC — a tenhle křížek navíc něco
             MAŽE z výpisu. Web má vlastní pravidlo, že ikona potřebuje
             popisek (stojí u tlačítek nad mapou), a já ho tu porušil:
             na kartě byl holý ✕, u kterého se nedalo poznat, jestli
             zavírá kartu, maže poznámku nebo odebírá z uložených.
             Majitel webu to řekl natvrdo: „jak mám vědět, co znamená
             křížek". Teď je u znaku slovo. */
          '<span class="os-ic" aria-hidden="true">' + (jeSkryty(d) ? '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-vratit"/></svg>' : '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg>') + '</span>' +
          '<span class="os-t">' + (jeSkryty(d) ? 'Vrátit' : 'Skrýt') + '</span></button>' +
        /* ROZVRŽENÍ TEXTU POD FOTKOU — TŘI ŘÁDKY, NE PĚT.
           Karta měla pod velkým náhledem pět samostatných odstavců za
           sebou (cena / název / okres / druh / výměra) a každý jiné
           písmo i jiný odstup. Naměřeno na 390px displeji: 218 px textu
           pod 222px fotkou, z toho pět zalomení. Teď:
           · 1. řádek: co se prodává a kolik toho je — druh tučně, za
             ním výměra a vzdálenost jemně,
           · 2. řádek: kde to je — obec · okres,
           · 3. řádek: cena a za ní drobně cena za metr. Dvě čísla,
             která se spolu porovnávají, patří na jedno účaří.
           Cena je největším písmem na kartě, jen není první shora: nad
           ní je to, podle čeho se pozemek pozná.
           TENHLE KOMENTÁŘ DŘÍV LHAL. Sliboval rozvržení, kde je
           nadpisem karty NÁZEV MÍSTA a druh s okresem tvoří jeden jemný
           řádek — kód pod ním ale dělal pravý opak (nadpis = druh,
           místo až druhé) a cena stála na řádku sama. Srovnáno 26. 10.
           podle toho, co kód doopravdy skládá; ze slibu zbyla ta část
           o číslech na jednom účaří a ta se tím zároveň splnila. */
        '<div class="opp-body">' +
          /* 1. ŘÁDEK — CO SE PRODÁVÁ A KOLIK TOHO JE. Druh tučně, za ním
             výměra, cena za metr a vzdálenost jemně. */
          '<div class="opp-nadpis">' +
            /* JMÉNO NABÍDKY VEDE SLOVESEM — „Prodej vinice", ne „Vinice".
               Předloha od majitele (reality.idnes, Sreality) to tak má
               na kartě i na detailu, a hlavně: stránka za touhle kartou
               říká totéž. Skládá to jediná funkce v js/cisteni.js, ze
               které si bere jméno i sestavení (scripts/generate-parcel-pages.mjs),
               takže se karta a stránka nemůžou rozejít. */
            '<b class="opp-druh"><a class="opp-odkaz" href="' + esc(inzeratUrl(d))
              + '" aria-label="' + esc(jmenoOdkazu(d, druhCap)) + '">'
              + PKCisteni.sazba(esc(PKCisteni.hlavaNabidky(druhCap || 'Pozemek', d.type))) + '</a></b>' +
            '<span class="opp-figures">' + figs + '</span>' +
          '</div>' +
          /* 2. ŘÁDEK — KDE TO JE. „Už otevřeno" stojí u NÁZVU MÍSTA, ne
             u ceny: oko po kartách jede přes místo. Je to potlačený
             štítek, ne varování — neznamená „prodáno" ani „nezajímavé",
             jen „tenhle jsi už viděl", aby se nemuselo klepat podruhé. */
          '<div class="opp-meta">' +
            /* JMÉNO OBCE PROJDE SAZBOU AŽ TADY, PŘI VÝPISU. V datech
               musí zůstat obyčejná mezera — podle `place` se hledá,
               porovnává a skládá adresa. Viz PKCisteni.sazba(). */
            '<span class="opp-place">' + PKCisteni.sazba(d.place) +
              (jeVidene ? '<i class="opp-videne" title="Tenhle pozemek jste už otevřeli">už otevřeno</i>' : '') +
            '</span>' +
            /* MEZERA V HTML MEZI JMÉNEM MÍSTA A OKRESEM. Ve flexu se
               nevykreslí, ale text stránky z ní bude dávat smysl —
               a bez ní se u místa, které končí číslicí („Praha 6"),
               slepí v předčítání i ve výběru textu „6okres Praha".
               Naměřeno 4. 11. na index.html („6okres"). */
            (mistoRadek(d) ? ' <span class="opp-loc">' + mistoRadek(d) + '</span>' : '') +
            /* PARCELNÍ ČÍSLO PROJDE SAZBOU A ESCAPEM. Text sem jde z dat
               („parc. nově dle GP p.č. 1442/10, p.č. 1442/9"), tedy
               cestou, která sestavením neprojde — a právě na něm padla
               11. 11. zkouška sazby v prohlížeči: za „č." tu zůstávala
               obyčejná mezera, kterou statická stránka nese nezlomitelnou.
               Escape je tu proto, že branka z textů vyhazuje < > ", ale
               ampersand v nich zůstává; sám se nevykreslí špatně, do
               innerHTML ale nemá co nehotové lézt. */
            (sub ? '<span class="opp-sub">' + PKCisteni.sazba(esc(sub)) + '</span>' : '') +
          '</div>' +
          /* 3. ŘÁDEK — CENA. Největší písmo na kartě a až pod tím, co se
             prodává a kde: podle ceny se rozhoduje, podle zbytku vybírá. */
          /* CENA A CENA ZA METR NA JEDNOM ÚČAŘÍ, ALE VE DVOU PRVCÍCH.
             Napoprvé jsem cenu za metr vložil DOVNITŘ .opp-price —
             a zkouška klíče uložených to chytla: textContent toho
             prvku začal vracet „7 700 000 Kč12 500 Kč/m²", tedy dvě
             čísla slepená bez mezery. Nebyla to jen vada zkoušky:
             takhle to přečte i odečítač obrazovky a takhle se to
             zkopíruje. Pět zkoušek navíc z .opp-price počítá cenu.
             Prvky jsou proto dva a drží je vedle sebe obal. */
          '<div class="opp-cenarad">' +
            '<div class="opp-price">' + fmt(d.price) + ' Kč' + '</div>' + perM2Html +
          '</div>' +
          /* MOJE POZNÁMKA — HNED POD CENOU, NE AŽ ÚPLNĚ DOLE (26. 12.).
             Majitel: „když přidám poznámku, měla by být jasně vidět
             a bít do očí, ne takto schovaná dole." Do té doby to byl
             třináctkový šedý text pod odznaky, na konci karty, odlišený
             jen svislicí — na jeho snímku („Ahoj") je to poslední věc,
             které si oko všimne. Teď stojí hned za cenou, na světle
             zelené plošce, šestnáctkou a v plné barvě textu. Pořád je
             to JEDINÝ text na kartě, který napsal člověk, takže se
             odlišuje i plochou, ne jen odsazením.
             Delší poznámka se sbalí na dva řádky a rozklikne se
             tlačítkem vedle — viz pozn. o měření u poznOrez níž. */
          (poznTxt ? '<div class="opp-pozn-radek" title="Moje poznámka k tomuhle pozemku">' +
            /* ČTEČCE OBRAZOVKY SE MUSÍ ŘÍCT, ČÍ TEN TEXT JE. Vidící to
               pozná podle plošky a značky; kdo poslouchá, slyší mezi
               našimi údaji najednou „Plot je rozbitý" a nemá podle
               čeho poznat, že to napsal sám. */
            '<span class="visually-hidden">Moje poznámka: </span>' +
            '<span class="opp-pozn-zn" aria-hidden="true">' +
              '<svg class="ik" viewBox="0 0 24 24"><use href="#i-poznamka"/></svg>' +
            '</span>' +
            '<span class="opp-pozn-txt">' + esc(poznTxt) + '</span>' +
            '<button type="button" class="opp-pozn-vic" aria-expanded="false">víc</button>' +
          '</div>' : '') +
          (chips.length ? '<div class="opp-chips">' + chips.join('') + '</div>' : '') +

        '</div>';
      // Ťuknutí kamkoli na kartu (i na snímek) → samostatná stránka inzerátu.
      // Na mapu se dostaneš z inzerátu (snímek nebo tlačítko „Zobrazit na mapě").
      /* JEDNA CESTA NA POZEMEK PRO CELÝ WEB. Karta si tu skládala
         adresu sama a tím míjela gotoInzerat() — a s ním TŘI věci:
         · předání pozemku přes sessionStorage, takže se stránka
           vykreslila okamžitě, ne až po stažení dat;
         · zapamatování, KDE člověk ve výpisu byl, aby ho „zpět" vrátilo
           tam a ne na začátek stránky (naměřeno: odchod na 1 004 px,
           návrat na 0);
         · rozlišovače „v" (výměra) a „l" (id inzerátu od majitele).
           Bez „v" otevře dvojice pozemků se shodným klíčem tu první —
           v datech je takových dvojic 21.
         Adresa zůstává OBECNÁ (pozemek.html?p=…), ne vlastní vygenerovaná
         stránka: kdyby generátor selhal, odkazovalo by se na soubory,
         které neexistují, a každé klepnutí ve výpisu by skončilo na 404.
         Vlastní stránka se neztrácí — detail ji nastavuje jako kanonickou
         a posílá ji tlačítko Sdílet. */
      function openInzerat() { gotoInzerat(d); }
      li.addEventListener('click', function (e) {
        /* KLEPNOUT JDE POŘÁD KAMKOLI NA KARTU, i když odkaz je jen
           nadpis: .opp-odkaz::after se ve stylopisu roztáhne přes celou
           kartu. Tohle klepnutí chytá obojí — plochu karty i samotný
           odkaz, protože událost z odkazu probublá sem.

           PROČ SE VLASTNÍ CHOVÁNÍ ODKAZU RUŠÍ. gotoInzerat() dělá tři
           věci, které prosté přejití na adresu neumí: předá pozemek
           přes sessionStorage (stránka se vykreslí okamžitě, nečeká se
           na stažení dat), zapamatuje si, kde ve výpisu člověk stál,
           a uloží pohled mapy pro „zpět". Kdyby se nechal odkaz
           odejít sám, o všechno tohle by člověk přišel.

           ČTYŘI KLÁVESY SE NECHÁVAJÍ PROJÍT. Ctrl, Cmd, Shift a Alt
           s klepnutím znamenají „otevři jinam" — novou kartu, nové
           okno, stažení. Právě kvůli tomu tu ten odkaz je, takže by
           bylo absurdní je zrušit. Kdo takhle otevře pozemek na nové
           kartě, přijde o okamžité vykreslení z sessionStorage a
           stránka si data stáhne sama; to je správná daň.

           KLÁVESNICE SE UŽ NEŘEŠÍ ZVLÁŠŤ. Dřív tu visel `keydown`,
           který na Enteru a mezerníku volal openInzerat() — karta byla
           `role="button"` a jinak se aktivovat nedala. Měl k tomu
           pojistku `e.target !== li`, protože bez ní kradl Enter třem
           tlačítkům uvnitř karty („Uložit", „Skrýt", „víc") a místo
           uložení odcházel na stránku pozemku. Teď je nadpis skutečný
           odkaz: Enter na něm pošle obyčejné klepnutí, které dojde sem,
           a mezerník odroluje stránku, jak se od odkazu čeká. Celá ta
           třída vad tím mizí, ne že by se jen opravila. */
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openInzerat();
      });
      li.addEventListener('mouseenter', function () { highlightList(d._id); });
      var poznVic = li.querySelector('.opp-pozn-vic');
      if (poznVic) poznVic.addEventListener('click', function (e) {
        /* Bez tohohle řádku by klepnutí probublalo na kartu a místo
           rozbalení poznámky by odešlo na stránku pozemku — tedy přesně
           tam, odkud majitel nechtěl chodit. Stejně to dělá „Uložit"
           i „Skrýt" o kus níž. */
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
        favBtn.setAttribute('aria-label', on ? 'Uloženo — odebrat z uložených' : 'Uložit pozemek');
        /* A SLOVO NA TLAČÍTKU TAKY. Při vykreslení karty se píše „Uložit"
           nebo „Uloženo" podle stavu, jenže klepnutí měnilo jen třídu
           a popisek pro odečítač — viditelný text zůstal starý. Karta se
           překresluje jen při zapnutém filtru „jen uložené", takže
           u uloženého pozemku dál stálo „Uložit" a tlačítko si se svým
           vlastním popiskem odporovalo. Změřeno klepnutím: text „Uložit",
           popisek „Odebrat z uložených". */
        var slovo = favBtn.querySelector('.os-t');
        if (slovo) slovo.textContent = on ? 'Uloženo' : 'Uložit';
        /* A ŤUKNUTÍ MUSÍ BÝT VIDĚT (26. 12.). Majitel: „často chybí
           animace, třeba přidávání do oblíbených." Třída se shodí
           sama, jakmile animace doběhne — jinak by druhé klepnutí
           na týž knoflík už nic nespustilo. */
        if (on) {
          favBtn.classList.remove('prave');
          /* Vynucené přepočítání: bez něj prohlížeč obě změny třídy
             v jednom snímku slije dohromady a animace se nespustí. */
          void favBtn.offsetWidth;
          favBtn.classList.add('prave');
          setTimeout(function () { favBtn.classList.remove('prave'); }, 500);
        }
        /* VE VÝPISU ULOŽENÝCH KARTA PO ODEBRÁNÍ ODEJDE STEJNĚ JAKO
           PŘI SKRYTÍ (27. 12. 2026) — scvrkne se a vyblédne, teprve
           pak se výpis překreslí. Jinak by zmizela v jednom snímku
           a nebylo by poznat, která to byla. Platí jen při odebrání:
           uložení ve výpisu uložených kartu nikam neposílá. */
        if (favOnly) {
          var bezPoh = false;
          try { bezPoh = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
          catch (eP) { bezPoh = false; }
          if (!on && !bezPoh && li && li.classList) {
            li.classList.add('odchazi');
            setTimeout(function () { renderList(); }, 200);
          } else {
            renderList();
          }
        }
      });
      var skrytBtn = li.querySelector('.opp-skryt');
      if (skrytBtn) skrytBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var bylSkryty = jeSkryty(d);
        /* ZÁPIS HNED, PŘEKRESLENÍ AŽ ZA KARTOU (27. 12. 2026).
           Skrytí bylo skok: karta byla, a v dalším snímku nebyla —
           nebylo poznat, která z deseti zmizela ani kam se poděla.
           Teď se karta scvrkne a odejde (0,2 s) a výpis se překreslí
           po ní. Do paměti se ale skrytí zapisuje OKAMŽITĚ, ještě před
           animací: kdyby se odkládalo, stačilo by během té pětiny
           vteřiny zavřít list a pozemek by zůstal ve výpisu.
           Kdo má v systému vypnutý pohyb, nečeká — překreslí se rovnou
           (totéž pravidlo má css u @keyframes oppOdchod). */
        prepniSkryty(d);
        var bezPohybu = false;
        try { bezPohybu = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
        catch (ePoh) { bezPohybu = false; }
        if (!bylSkryty && !bezPohybu && li && li.classList) {
          li.classList.add('odchazi');
          setTimeout(function () { renderList(); }, 200);
        } else {
          renderList();
        }
        /* Vrácení se nabídne jen při SKRÝVÁNÍ. Při vracení do seznamu je
           výsledek vidět rovnou — karta se objeví — a hláška s tlačítkem
           „Vrátit" by u ní znamenala pravý opak toho, co by člověk čekal. */
        if (!bylSkryty) {
          showToast('Pozemek skrytý z výpisu', { text: 'Vrátit', fn: function () {
            if (odskryj(d)) renderList();
          } });
        }
      });
      /* Pro zkoušku: co o TÉHLE kartě řekl model, ne co se vypsalo. */
      karticky.push({ srovnani: srovnaniModel, okres: d.okres });
      listEl.appendChild(li);
    });
    try { window.PK_KARTY = karticky; } catch (e) {}

    /* KARTY PŘIPLUJÍ (26. 12.). Majitel: „často chybí animace […]
       všude zkontroluj tyto chyby, kde nejsou animace." Výměna
       celého výpisu (stránka, filtr, řazení) byla do téhle chvíle
       skok v jednom snímku. Třída se po doběhnutí shazuje, jinak by
       se animace podruhé nespustila; recept je v css/styles.css
       u @keyframes oppPriplouti. */
    try {
      listEl.classList.remove('prijizdi');
      void listEl.offsetWidth;
      listEl.classList.add('prijizdi');
      if (prijezdCas) clearTimeout(prijezdCas);
      prijezdCas = setTimeout(function () { listEl.classList.remove('prijizdi'); }, 600);
    } catch (e) {}

    /* TLAČÍTKO „VÍC" JEN TAM, KDE SE POZNÁMKA OPRAVDU NEVEŠLA.
       Odhadovat to podle počtu znaků nejde: „Příjezd je přes sousedův
       pozemek" a „aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" mají stejnou délku
       a jiný počet řádků. Ptáme se proto prohlížeče, jestli text
       přetéká svůj dvouřádkový ořez (scrollHeight > clientHeight).
       PROČ AŽ TADY A V JEDNOM PRŮCHODU. Čtení rozměru si vynutí
       přepočet rozvržení. Kdyby se střídalo se zápisem uvnitř smyčky
       nad kartami, vynutí se jednou za kartu — na 24 kartách tedy
       24×. Proto nejdřív všechna ČTENÍ do pole a teprve pak všechny
       ZÁPISY: přepočet je jeden. (Tutéž vadu jsem na tomhle webu už
       jednou dělal, viz docs/optimalizace.md o nastrojeDoHlavicky.) */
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
    /* Nadpis nad prázdným seznamem nesmí nic slibovat. „Doporučené
       příležitosti · 0 na mapě" a pod tím prázdno je protimluv —
       a ještě se to tváří, že web něco doporučil. */
    var pripisky = '';
    /* TLAČÍTKA MAJÍ VLASTNÍ ŘÁDEK, ne konec věty. Dokud visela na konci
       nadpisu jako podtržená slůvka, lámala se mezi sebe — a protože
       měla kvůli dotyku 44 px na výšku a řádek jen 28, PŘEKRÝVALA SE
       o 16 px. V tom pruhu rozhodovalo pořadí v kódu, ne to, kam
       člověk klepl: klepnutí na „Stáhnout tabulku" spustilo rychlý
       výběr. Naměřeno na 390×844: tři tlačítka, dva průniky
       (111×16 px a 80×16 px). */
    var tlacitka = '';
    var novych = pocetNovych();
    if (novych) pripisky += ' <span class="mc-nove">' + fmt(novych) + ' ' +
      (novych === 1 ? 'nový od minule' : (novych >= 2 && novych <= 4 ? 'nové od minule' : 'nových od minule')) + '</span>';
    // Když se zrovna listují uložené, řekneme rovnou, kde bydlí.
    if (favOnly) pripisky += ' <span class="mc-pozn">'
      + (jePrihlasen() ? 'uloženo na vašem účtu' : 'uloženo jen v tomhle prohlížeči') + '</span>';
    /* „Doporučené" není žebříček, pořadí se každý den zamíchá. Stávalo
       to v závorce u volby řazení, kde to přečetl jen ten, kdo rozbalil
       seznam — a v zavřeném rozbalovači se text ještě ořízl. Tady to
       vidí každý, komu se tak právě řadí, a je to výchozí pořadí. */
    if (sortMode === 'demand' && matched) pripisky += ' <span class="mc-pozn">pořadí se střídá každý den</span>';
    if (matched === 0) pripisky = '';
    // Text je ve <span>, aby podtržení zůstalo u písmen — tlačítko samo je
    // vyšší kvůli dotyku (viz .mc-skryte v css/styles.css).
    if (skryte.length) tlacitka += '<button type="button" class="mc-nastroj" id="mc-skryte">' +
      ikonaNastroje(ukazSkryte ? 'zakryt' : 'odkryt') +
      (ukazSkryte ? 'Schovat skryté' : 'Zobrazit skryté (' + skryte.length + ')') + '</button>';
    /* Kolik dražeb po termínu se právě nepočítá. Počítá se přes filtry bez
       okolí a bez tohoto pravidla, ať to číslo odpovídá tomu, co by se
       ukázalo po klepnutí — ne celé republice. */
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
    /* BEZ SLOVA „ZOBRAZIT", A JE TO ZMĚŘENÉ. Na telefonu 390 px má pruh
       nad výpisem 370 px místa a tlačítka se do něj skládají vedle sebe.
       „Zobrazit dražby po termínu (1)" je 213 px a „Stáhnout výběr
       (1 930)" 167 — dohromady 386, tedy o 16 px víc, než se vejde.
       Zalomilo se to pod sebe a pruh vyrostl z 98 na 148 px: první
       nabídka spadla o 50 px a CENA se už nevešla na první obrazovku
       (končila na 857 px z 844). Bez toho slova má tlačítko 157 px,
       dohromady 330 a pruh zůstává na 98. Slovo „Zobrazit" přitom
       nenese nic: číslo v závorce říká, že se něco skrývá.
       Stav „Schovat dražby po termínu" (178 px) se vedle vývozu vejde
       taky. Hlídá scripts/test-prvni-obrazovka.mjs. */
    if (proslychStranou || ukazProsle) tlacitka += '<button type="button" class="mc-nastroj" id="mc-prosle">' +
      ikonaNastroje('prosle') +
      (ukazProsle ? 'Schovat dražby po termínu'
                  : 'Dražby po termínu (' + proslychStranou + ')') + '</button>';
    /* Kolik podobných názvů se právě nepočítá. Musí to být vidět:
       zúžit výpis a mlčet o tom je horší než vrátit moc — člověk pak
       neví, jestli nabídka není, nebo se jen skrývá. Počítá se přes
       tytéž filtry, aby to číslo sedělo s tím, co se po klepnutí ukáže. */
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
    /* NÁPIS LEZL Z TLAČÍTKA VEN. Majitel poslal snímek z iPhonu po
       hledání „Praha": „Zobrazit i podobné názvy (11" a konec za hranou
       obrazovky. Naměřeno: políčko má na 390 px 173 px, nápis potřebuje
       219 — tedy 46 px přes. Na 430 px 36 px přes, na 320 px nejvíc.
       Je to táž vada, kterou už jednou dostaly dražby po termínu
       i „Stáhnout výběr" — a tenhle ovladač u toho jen nebyl, protože
       se ukazuje jen po hledání obce, které zkoušky nedělaly.
       Léčí se stejným receptem: sloveso „Zobrazit i" pryč (číslo
       v závorce říká, že se něco skrývá), doplněk do .mc-dl (mizí do
       360 px) a počet do .mc-pocet (mizí do 480 px, protože jeho
       šířku neurčuje sazba, ale DATA — v Praze je podobných 110,
       jinde jedna). Celé znění drží aria-label. */
    if (podobnychStranou || ukazPodobne) tlacitka += '<button type="button" class="mc-nastroj" id="mc-podobne"'
      + ' aria-label="' + (ukazPodobne ? 'Jen přesný název'
          : 'Zobrazit i podobné názvy (' + podobnychStranou + ')') + '">'
      + ikonaNastroje('podobne')
      + (ukazPodobne
          ? '<span class="mc-popis">Jen přesný<span class="mc-dl"> název</span></span>'
          : '<span class="mc-popis">Podobné<span class="mc-dl"> názvy</span>'
            + '<span class="mc-pocet"> (' + podobnychStranou + ')</span></span>')
      + '</button>';
    /* ČÍSLA SE PÍŠOU JEDNÍM ZPŮSOBEM. V hlavičce stránky stálo
       „1 996 pozemků", o kus níž „1996 na mapě" a v přepínači pohledů
       „Seznam (1996)" — tři různé zápisy téhož čísla na jedné obrazovce.
       fmt() dává nezlomitelnou mezeru po tisících, jako všude jinde. */
    /* VÝVOZ DO TABULKY. Kdo vybírá víc pozemků najednou, stejně si je
       přepisuje do tabulky — a dosud je musel opisovat z obrazovky.
       Na tlačítku stojí POČET, ať je předem jasné, co se stáhne; a
       stahuje se právě to, co je vyfiltrované, ne celá databáze. */
    /* „Stáhnout výběr", ne „tabulku": dá se stáhnout i jako body do
       navigace, takže by slovo tabulka slibovalo jen půlku. */
    /* „STÁHNOUT VÝBĚR" PRYČ (26. 12., přání majitele). Tlačítko
       otevíralo vrstvu s volbou CSV/GeoJSON; vrstva i její obsluha
       šly pryč s ním. */
    /* RYCHLÝ VÝBĚR. Nabízí se jen tehdy, když je co třídit — pod pěti
       nabídkami je rychlejší projít seznam než pouštět vrstvu. */
    /* RYCHLÝ VÝBĚR JE ZPÁTKY PILULKA — A TENTOKRÁT SPRÁVNĚ.
       Chvíli to byl pruh přes celou šířku se dvěma řádky textu, protože
       samotné jméno „Rychlý výběr" neříkalo nic. Jenže ten pruh stál
       mezi kartami uprostřed výpisu a vypadal tam jako reklama;
       majitel webu: „tohle je taky uprostřed, udělej to tak, jak to
       vypadá v zahraničí." Velké inzertní weby (Zillow, Rightmove,
       Idealista) mají nad výsledky JEDEN řádek ovládání a pod ním už
       jen nabídky — nic mezi nimi.
       Tlačítko tedy jde nahoru k „Uloženým" a řazení a má tvar jako
       ony. Vysvětlování se tím neztratilo: jméno „Procházet po jednom"
       říká, co se stane, a co znamená doprava a doleva, stojí
       na tlačítkách pod kartou. */
    if (matched >= 5) tlacitka = '<button type="button" class="mc-nastroj mc-rychly" id="mc-rychly"'
      + ' aria-label="Procházet po jednom">'
      + ikonaNastroje('rychly') + '<span class="mc-popis">Procházet<span class="mc-dl"> po jednom</span></span></button>' + tlacitka;
    /* ODDĚLOVAČ PATŘÍ DOVNITŘ ZNAČKY. Na telefonu se tahle část
       schovává (číslo stojí v liště nad výpisem), a kdyby „ · " stálo
       venku, zbyla by za nadpisem osamocená tečka. */
    /* NADPIS JE VLASTNÍ DÍLEK, NE ZAČÁTEK VĚTY.
       Na telefonu sdílí řádek s „Uloženými" a řazením, kam se
       „Doporučené příležitosti · 1 930 na mapě" nevejde. Kdyby to byl
       plynulý text, zalomil by se tam, kde zrovna došla šířka; takhle
       se zalomí po dílcích — nadpis, za ním číslo. Pravidla k tomu
       stojí u .map-count v css/styles.css.
       ZNAČKA PROTO VLASTNÍ JMÉNO NEMÁ. Dřív tu stálo `class="mc-hl"`
       a komentář tvrdil, že „stylopis ho na telefonu schová" — žádné
       pravidlo .mc-hl ale ve stylopisu nikdy nebylo (ověřeno i v min),
       nadpis se neschovává a schovávat se nemá, protože zalamování po
       dílcích ten problém řeší jinak. Jméno, které nikdo nečte, posílá
       čtenáře hledat pravidlo, které neexistuje.

       POČET SE NEOPISUJE DO DRUHÉ VĚTY, A MÁ TO DŮVOD. Nejdřív tu
       stála ještě krátká podoba „1 930 pozemků" a dlouhá se celá
       schovávala — jenže patnáct zkoušek čte počet z TOHOTO prvku
       přes innerText, tedy jen to, co je doopravdy vykreslené, a hledá
       v něm „N na mapě". Se schovanou .mc-sub jim vycházelo −1.
       Jedno číslo na jednom místě je i tak správně; dvě podoby téhož
       čísla by se dřív nebo později rozešly. */
    /* ŘAZENÍ SE TU UŽ NEKRESLÍ — A TO JE CELÁ OPRAVA Z 31. 10.
       Do téhle chvíle tu vznikalo tlačítko .mc-razeni: atrapa
       rozbalovače, protože skutečná volba stála v panelu filtrů.
       Klepnutí na ni tedy muselo panel otevřít a teprve v něm klepnout
       na pravý ovladač — dvě místa pro jednu volbu a tři pohyby na
       obrazovce po jednom klepnutí. Majitel to poslal vyfocené:
       „proč tam toto zůstává, když rozkliknu filtr, ať je to pryč,
       a navíc se to seká a rozklikává dvě tabulky."
       Pravý rozbalovač se přestěhoval sem nad výpis (#map-sort
       v index.html) a kreslí ho js/dropdown.js JEDNOU při startu.
       Překreslení výpisu se ho proto nesmí dotknout — tenhle prvek
       nese už jen počet a přípisky.
       ODDĚLOVAČ " · " TÍM TAKY ZMIZEL: stál před počtem, aby ho oddělil
       od jména řazení, které tu bývalo. Před prvním slovem v řádku
       nemá co oddělovat. (Vidět nebyl — .mc-sep měl display:none —
       ale v textu prvku byl, a patnáct zkoušek čte počet právě odtud.) */
    countEl.innerHTML = (matched === 0 ? '<span>Nic nenalezeno</span>' : '')
      /* ČÍSLO MÁ VLASTNÍ ZNAČKU, ABY MOHLO BÝT VELKÉ. Majitel 2. 11.
         poslal vyfocené a zakroužkované: „v zeleném označení by měl
         být víc vidět počet pozemků." Naměřeno na telefonu: počet byl
         13 px šedě (88,95,91), zatímco každý ovladač kolem něj 16 px
         černě nebo bíle na zelené — odpověď na otázku „kolik jich tam
         je" byla ta nejdrobnější věc na obrazovce.
         MEZERA PŘED „na mapě" MUSÍ ZŮSTAT V TÉMŽE TEXTOVÉM UZLU.
         Patnáct zkoušek čte z tohohle prvku innerText a hledá v něm
         „N na mapě"; kdyby se slovo odstěhovalo do vlastní značky,
         mohla by se mezi ně vložit druhá mezera nebo zalomení. */
      + (matched ? '<span class="mc-sub"><b class="mc-cislo">' + fmt(matched)
          + '</b> na mapě</span>' : '')
      + pripisky;
    /* A KDYŽ NENÍ CO ŘADIT, ŘAZENÍ SE SCHOVÁ. Dřív mizelo samo —
       bylo součástí téhle hlavičky, a ta se při nulovém výběru celá
       přepsala na „Nic nenalezeno". Teď stojí vedle ní, takže se o to
       musí říct. Schovává se OBAL (.cdd), ne samotný <select>: ten je
       po vylepšení 1×1 px a vidět je tlačítko, které mu dropdown.js
       postavil vedle. */
    var obalRazeni = sortEl && ((sortEl.closest && sortEl.closest('.cdd')) || sortEl);
    if (obalRazeni) obalRazeni.hidden = (matched === 0);
    /* „Zobrazit N pozemků" psalo do 10. 11. DVOJE ruční přepisování:
       tohle místo do zrušeného #msr-hotovo a prekresliAkceFiltru() do
       #mcf-hotovo-t. Zbylo to druhé, a s ním jedna věta pro jedno
       tlačítko. */
    ohlasVysledky(matched);
    /* Tlačítka do VLASTNÍHO obalu, ne do hlavičky. Vedle nich stojí
       „Uložené" a rozbalovač řazení, které se nepřekreslují — kdyby se
       přepisoval celý pruh, zmizely by uprostřed výběru. */
    var akceEl = document.getElementById('mc-akce') || countEl;
    if (akceEl !== countEl) akceEl.innerHTML = tlacitka;
    else if (tlacitka) countEl.innerHTML += '<span class="mc-akce">' + tlacitka + '</span>';
    var rb = akceEl.querySelector('#mc-rychly');
    if (rb) rb.addEventListener('click', function (e) { e.stopPropagation(); otevriRychly(); });
    pripravModulPoRuce(rb, 'rychly', 'PKRychly');
    var sb = akceEl.querySelector('#mc-skryte');
    if (sb) sb.addEventListener('click', function (e) {
      e.stopPropagation(); ukazSkryte = !ukazSkryte; renderList();
      /* Totéž co u „Uložené": ukázat ty inzeráty, ne nechat člověka
         stát tam, kde byl. Funkce je o kus níž, proto přes window. */
      try { naZacatekVypisu(); } catch (e2) {}
    });
    var pb = akceEl.querySelector('#mc-prosle');
    if (pb) pb.addEventListener('click', function (e) { e.stopPropagation(); ukazProsle = !ukazProsle; renderList(); });
    var qb = akceEl.querySelector('#mc-podobne');
    if (qb) qb.addEventListener('click', function (e) { e.stopPropagation(); ukazPodobne = !ukazPodobne; renderList(); });
    /* AŽ TEĎ, KDYŽ JE ŘADA HOTOVÁ. srovnejOvladani() se dlouho volalo
       jediným místem — při změně uložených — a to je jen jedna ze dvou
       příčin, proč se počet políček mění. Tou druhou je právě tohle
       překreslení: „Stáhnout výběr", „Zobrazit skryté" i „Dražby po
       termínu" se objevují a mizí podle toho, co je ve výpisu.
       Naměřeno: „Uložené" drželo celý řádek (16–374 px), přestože
       vedle něj „Stáhnout výběr" stálo — třída `msv-siroky` na něm
       zbyla z okamžiku, kdy bylo samo. */
    srovnejOvladani();
    if (matched === 0) {
      /* Dřív to byl vlastní výčet, který neznal kraj, cenu za metr,
         vybavení ani nic z toho, co se pochopí z věty — takže na
         „stavební Vysočina do 50 tis" web odpověděl „Tady zrovna nic
         není", přestože filtrů bylo pět. Teď se ptá téhož seznamu,
         podle kterého se hledá viník. */
      var anyFilter = jeNecoZapnute();
      var emptyMsg;
      if (okoliAktivni()) {
        /* Prázdný okruh je nejčastější důvod, proč hlídání „nefunguje":
           v okolí malé obce prostě nic není. Není to chyba a nemá se to
           řešit zrušením filtrů — má se nabídnout větší okruh, a rovnou
           s tím, kolik by v něm bylo. */
        var km0 = mojeMisto.km || 10;
        var vetsi = [5, 10, 20, 50, 100].filter(function (k) { return k > km0; });
        var navrh = null;
        for (var vi = 0; vi < vetsi.length; vi++) {
          var kolik = DATA.filter(function (d) { return visibleBezOkoli(d) && kmOd(mojeMisto, d) <= vetsi[vi]; }).length;
          if (kolik > 0) { navrh = { km: vetsi[vi], kolik: kolik }; break; }
        }
        /* Pozor na pády. „Do 2 km od Loučeň" je stejná bota jako kdysi
           „v Vysočina kraji" — a skloňovat názvy obcí spolehlivě neumíme
           (Praha → Prahy, Loučeň → Loučně, Brno → Brna…). Věta je proto
           postavená tak, aby název zůstal v prvním pádě. */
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
        emptyMsg = 'Zatím nemáte uložený žádný pozemek. Klepněte u nabídky na záložku a najdete ho tady.';
      } else if (anyFilter) {
        emptyMsg = 'Nic neodpovídá vybraným filtrům. Zkuste je zmírnit — třeba zvýšit cenu, zvětšit rozsah výměry nebo vybrat „Vše".';
        /* „Zmírněte filtry" je rada, která neřekne KTERÝ. Když jich je
           navrstvených pět, hádá se pak jeden po druhém. Spočítat se to
           přitom dá: viník je to omezení, po jehož vypnutí zbude nejvíc
           nabídek. */
        if (vinik) {
          /* „Bez tohoto filtru" schválně: rod se s názvem mění („bez NÍ"
             u ceny, „bez NĚJ" u kraje) a jedna věta pro všechny by byla
             u poloviny z nich špatně. */
          emptyMsg = 'Nic nesedí všem podmínkám naráz. Nejvíc omezuje <b>' + esc(vinik.nazev) + '</b>'
            + ' — bez tohoto filtru by ' + (vinik.n === 1 ? 'zbyla <b>1</b> nabídka' : 'jich bylo <b>' + fmt(vinik.n) + '</b>') + '.';
        }
        /* Nejčastější příčina prázdného výsledku je jedno přehozené
           písmeno v názvu obce. Říct „nic nemáme" je v tu chvíli
           zavádějící — nabídneme opravu. Hledá se jednou; stálo to
           tři milisekundy dvakrát a hlavně by se ty dvě odpovědi mohly
           časem rozejít. */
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
      /* Patka se stranami. „Strana 3 z 84" je tu schválně i slovy: samo
         „‹ ›" neřekne, kde člověk je ani kolik toho ještě je. */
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
          /* NAHORU NA ZAČÁTEK VÝPISU, ne na vrch stránky: další strana
             má začít tam, kde ta minulá začínala. Bez toho by člověk
             přistál doprostřed nové strany. */
          scrollNaVypis();
          /* A kurzor na první kartu — kdo jede klávesnicí nebo čtečkou,
             musí vědět, že se obsah vyměnil.
             ZAMĚŘUJE SE ODKAZ, NE <li>. Od chvíle, kdy se z nadpisu
             karty stal skutečný odkaz, <li> žádný `tabindex` nemá —
             `focus()` na něm tedy neudělal nic a po přelistování zůstal
             kurzor na <body>. Naměřeno 7. 11. na 1280 px.
             `preventScroll`, aby zaměření nepřebilo rolování nahoru,
             které se právě rozjelo (scrollNaVypis výš). */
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
    nastrojeDoHlavicky();   // nářadí patří do hlavičky výpisu, ne mezi nabídky
    prepocitejCipy();   // čísla u kategorií musí sedět s tím, co je vidět
    prekresliVybaveni(); // pilulky „co je u pozemku" a jejich počty
    prekresliOvladani(); // políčka a přepínače podle toho, co opravdu platí
    prekresliChipy();    // odznaky toho, co web pochopil z napsané věty
    prekresliAkceFiltru(matched);   // „Zobrazit N pozemků" a „Zrušit filtry" na konci panelu
    vratZamereni(zamereni);   // zaměření klávesnice nesmí spadnout na <body>
    renderOdesly();      // doslov k uloženým: co z nich odešlo z nabídky
  }

  /* ===== CO Z ULOŽENÝCH ODEŠLO Z NABÍDKY =====
     Majitel 2. 11.: „pokud má člověk u pozemku poznámku nebo oblíbené
     a někdo ho prodal, mělo by být vidět historie smazaných."
     Měl pravdu a dosud to nešlo rozeznat: uložený pozemek, který
     z nabídky odešel, prostě z „Uložených" vypadl. Dvě úplně jiné
     věci — „smazal jsem si ho sám" a „prodal se" — vypadaly stejně.
     Seznam staví sestavení do data/zmizele.json z vlastních stránek
     ukončených nabídek (ty na webu zůstávají, takže se dá i otevřít).
     STAHUJE SE LÍNĚ A JEN KOMU TO K ČEMU JE: 63 kB (15,5 kB po gzipu)
     se nesmí stáhnout tomu, kdo si nic neuložil a nic nenapsal. */
  var ODESLY_SLIB = null, ODESLY_DATA = null;
  function dejOdesle() {
    if (ODESLY_SLIB) return ODESLY_SLIB;
    ODESLY_SLIB = loadJSON('data/zmizele.json').then(function (z) {
      ODESLY_DATA = (z && Array.isArray(z.zmizele)) ? z : { zmizele: [], dni: 90 };
      return ODESLY_DATA;
    }).catch(function () { ODESLY_DATA = { zmizele: [], dni: 90 }; return ODESLY_DATA; });
    return ODESLY_SLIB;
  }
  /* Klíč uloženého pozemku je `pkey#vVÝMĚRA` (js/klic.js), ale co si
     člověk uložil dřív, může být i prostý pkey, a pozemek bez výměry
     v datech má `pkey#v0…`. Porovnání proto má dvě úrovně:
       · PŘESNĚ — celý klíč. Tak se páruje všechno, co výměru má.
       · HRUBĚ (jen pkey) — a JEN tam, kde výměra chybí na jedné ze
         stran. Hrubé porovnání pro všechno by uložený pozemek spárovalo
         s cizí nabídkou, která má týž pkey a jinou výměru: v datech je
         26 takových pkey a leží pod nimi 59 různých nabídek (viz
         js/pozemek.js, odkud ta čísla jsou). Člověk by se dozvěděl, že
         mu z nabídky odešlo něco, co tam pořád je. */
  function tvaryKlicu(seznam) {
    var presne = {}, hrube = {};
    (seznam || []).forEach(function (k) {
      if (!k) return;
      k = String(k);
      presne[k] = 1;
      var i = k.indexOf('#v');
      if (i < 0) hrube[k] = 1;                               // starý tvar
      else if (k.charAt(i + 2) === '0') hrube[k.slice(0, i)] = 1;  // bez výměry
    });
    return { presne: presne, hrube: hrube };
  }
  /* Rozbaleno na požádání (tlačítko pod seznamem). Drží se mimo
     funkci, protože ta se překresluje při každé změně uložených. */
  var odeslyVse = false;
  function renderOdesly() {
    var box = document.getElementById('odesly');
    if (!box) return;
    /* Jen v pohledu „Uložené". Jinde by to byl druhý seznam vedle
       nabídek, a to je přesně ta přeplácanost, co šla pryč. */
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
      /* Nejvýš deset: kdo si uložil padesát pozemků před čtvrt rokem,
         by jinak dostal pod výpis druhý výpis. */
      /* Deset je první dávka, ne strop — zbytek je za tlačítkem níž.
         Majitel 25. 12.: „nejde vidět, musí to být viditelné“, a platí
         to na celém webu, ne jen na hlídání, kde to zakroužkoval. */
      var ukazat = odeslyVse ? nalez : nalez.slice(0, 10);
      /* BEZ SLOVESA a BEZ PKFeed. Dvě pasti v jedné větě:
         „už v nabídce není/nejsou" se mění podle počtu, a tvar
         podstatného jména tady NESMÍ dělat PKFeed.mnozne — ten modul se
         na úvodní stránce dotahuje až s hlídáním, takže by do té doby
         padal do záložního „pozemků" a stálo by tam „1 pozemků".
         (Naměřeno: právě takhle to napsané bylo.) Tvar skládá místní
         plPozemek(), kterou hlídá scripts/test-mnozstvi.mjs. */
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
          + '</a>'
          /* JDE TO ODEBRAT (26. 12.). Majitel: „ukazují se mi i inzeráty,
             co vypršely, ve skrytých a uložených, a nejdou zrušit, takže
             by se neměly zobrazovat." Seznam sám užitečný je — kdo si
             pozemek uložil, má právo vědět, že zmizel z nabídky — ale
             bez způsobu, jak ho pustit, je to vězení. Křížek odebere
             tenhle jeden, tlačítko pod seznamem všechny najednou. */
          + '<button type="button" class="odesly-x" data-klic="' + esc(x.klic)
          + '" aria-label="Odebrat z uložených">'
          + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg>'
          + '</button></li>';
      });
      html += '</ul>';
      if (nalez.length > ukazat.length) {
        html += '<p class="odesly-vic vic-pocet">a ' + (nalez.length - ukazat.length) + ' další</p>'
          + '<p class="vic-akce"><button type="button" class="vic-btn" id="odesly-vse">'
          + 'Zobrazit všech ' + nalez.length + '</button></p>';
      }
      /* Přiznání na konci, ne drobným písmem: seznam nemůže být delší,
         než jak dlouho stránky ukončených nabídek na webu zůstávají. */
      html += '<p class="odesly-akce"><button type="button" class="odesly-vsechny" id="odesly-smaz">'
        + 'Odebrat všechny z\u00a0uložených</button></p>';
      html += '<p class="odesly-pozn">Stránka u\u00a0každé zůstává, takže si ji můžete otevřít. '
        + 'Dál než ' + (z.dni || 90) + '\u00a0dní dozadu ale historie nejde — starší stránky se mažou.</p>';
      box.innerHTML = html;
      box.hidden = false;
      var vse = box.querySelector('#odesly-vse');
      if (vse) vse.addEventListener('click', function () { odeslyVse = true; renderOdesly(); });
      /* Odebrání nesahá na data nabídek — jen na uložené klíče
         v prohlížeči (a na poznámky u téhož pozemku, aby po něm
         nezbyl osiřelý zápisek, který by ho do seznamu vrátil). */
      function pustKlic(k) {
        var hruby = String(k || '').split('#v')[0];
        var zmena = false;
        for (var i = favs.length - 1; i >= 0; i--) {
          var f = String(favs[i]);
          if (f === k || f.split('#v')[0] === hruby) { favs.splice(i, 1); zmena = true; }
        }
        if (window.PKPoznamky && PKPoznamky.vsechny) {
          try {
            var vse2 = PKPoznamky.vsechny();
            for (var kl in vse2) {
              if (kl === k || String(kl).split('#v')[0] === hruby) {
                if (PKPoznamky.smaz) { PKPoznamky.smaz(kl); zmena = true; }
              }
            }
          } catch (e) {}
        }
        return zmena;
      }
      Array.prototype.forEach.call(box.querySelectorAll('.odesly-x'), function (b2) {
        b2.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          if (pustKlic(b2.getAttribute('data-klic'))) {
            saveFavs(); refreshFavBtn(); renderList(); renderOdesly();
            showToast('Odebráno z uložených.');
          }
        });
      });
      var smazVse = box.querySelector('#odesly-smaz');
      if (smazVse) smazVse.addEventListener('click', function () {
        var zmena = false;
        nalez.forEach(function (x) { if (pustKlic(x.klic)) zmena = true; });
        if (zmena) {
          saveFavs(); refreshFavBtn(); renderList(); renderOdesly();
          showToast('Odebráno ' + nalez.length + '\u00a0' + plPozemek(nalez.length) + ' z uložených.');
        }
      });
    });
  }
  /* „1. 11." místo „2026-11-01". Datum je ze sestavení, tedy vždy
     v tomhle tvaru; co by se nerozpadlo na tři čísla, se napíše, jak
     přišlo, místo aby z toho byl „NaN. NaN." */
  function denCeskyKratky(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    return Number(m[3]) + '.\u00a0' + Number(m[2]) + '.\u00a0' + m[1];
  }

  /* NÁŘADÍ PATŘÍ DO HLAVIČKY VÝPISU, NE MEZI NABÍDKY.
     Historie tohohle jednoho pruhu je poučná a stojí za zapsání:
       1. Stál NAD výpisem a odsouval první nabídku o 106 px.
       2. Šel tedy pod seznam — a tím zmizel: naměřeno 9 625 px, až za
          všemi kartami. Majitel se ozval, že funkce zmizely.
       3. Vkládal se proto mezi karty (za druhou). Na dosah byl, ale
          seděl uprostřed výpisu jako reklama mezi nabídkami. Majitel:
          „tohle je taky uprostřed, udělej to tak, jak to vypadá
          v zahraničí."
     Čtvrtá podoba je ta, kterou mají velké inzertní weby: nad výsledky
     JEDEN řádek ovládání (řazení, uložené, nástroje) a pod ním už jen
     nabídky. Nad výpisem to tentokrát nevadí, protože z pruhu jsou
     pilulky vedle „Uložených" — ne dvouřádkový banner, kvůli kterému
     ta první stížnost vznikla. Kolik to stojí pixelů první nabídce,
     měří test-prvni-obrazovka.
     Volá se i PŘED vysypáním seznamu: kdyby se nářadí z dřívější
     podoby stránky našlo uvnitř #opp-list, `innerHTML = ''` by ho
     smazalo nadobro (prvky, ne jen text) a getElementById by pak
     vracel null. */
  /* MĚŘENÍ AŽ V DALŠÍM RÁMCI (25. 12.). Řádek nářadí si sahá na
     scrollWidth a clientWidth, aby věděl, jestli má za pravou hranou
     nakreslit stín „pokračuje to". Čtení těchhle dvou čísel ale nutí
     prohlížeč spočítat rozvržení CELÉ stránky hned teď — a tahle
     funkce se volá dvakrát při každém vykreslení výpisu, jednou
     dokonce těsně před tím, než se seznam vysype a postaví znovu.
     V profilu startu z toho bylo 189 ms, a je to čistá režie: to
     rozvržení se za okamžik stejně zahodí.
     Přesun prvku do hlavičky (to podstatné) se dělá hned, měření se
     odloží o rámec. Kdo rámce nemá, měří rovnou jako dřív.
     `zmerit === false` měření vynechá úplně — pro volání na začátku
     vykreslení, kde se měří ještě starý seznam. */
  function nastrojeDoHlavicky(zmerit) {
    var a = document.getElementById('mc-akce');
    /* VLASTNÍ ŘÁDEK, ALE JEN JEDEN — A POSOUVÁ SE DO STRANY.
       Zkusil jsem pilulky přidat rovnou k „Uloženým" a řazení, do
       řádku, který na stránce stejně už je: vyšlo to na nula pixelů
       navíc, jenže řádek se tím posunul a „Uložené" i řazení z něj
       vyjely ven. Primární ovládání se schovávat nesmí.
       Nářadí má tedy řádek vlastní, zalomit se nesmí (tři pilulky pod
       sebou daly 94 px) a posouvá se do strany jako řádky filtrů na
       velkých inzertních webech. Stojí to 52 px — a první nabídka
       pořád začíná nad mezí, kterou si web klade (test-prvni-obrazovka).
       Stín za pravou hranou říká, že řádek pokračuje; dělá to táž
       funkce jako u pruhu naposledy prohlédnutých, ne druhá kopie. */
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
    stranka = 0;   // jiný výběr = zpátky na první stranu
    if (searchEl) searchEl.value = '';

    minPrice = 0; maxArea = 0;
    /* A ZAMETACÍ PRŮCHOD PŘES omezeni(). Ten výčet výš byl ruční, a proto
       neúplný: „cena za metr" a „pod obvyklou cenou" v něm chyběly úplně.
       Naměřeno: po klepnutí na „Zrušit filtry" zůstalo z 1 953 nabídek
       1 087, respektive 299, a odznak u panelu dál hlásil „1". Tlačítko
       tedy neudělalo to, co má napsané.
       omezeni() je jediný úplný seznam toho, co web SÁM považuje za
       zapnuté — visibilita „Zrušit filtry" se odvozuje z něj. Teď z něj
       vychází i zrušení, takže se ty dvě věci nemůžou rozejít.
       Průchod je sám o sobě opatrný: každá položka vypíná jen sebe, a co
       je už vypnuté, v seznamu vůbec není. */
    omezeni().forEach(function (o) { if (typeof o.vypni === 'function') o.vypni(); });
    [cenaEl, cenaOdEl, areaEl, areaDoEl].forEach(function (el) { if (el) el.value = ''; });
    // Rozsahy ceny a výměry se vymažou i tady — políčka jsou teď v okně
    // přes celou obrazovku, ale patří k témuž filtru.
    zadaneVybaveni = []; jenCelek = false;
    if (cenaEl) cenaEl.dispatchEvent(new Event('pk-reset'));
    if (urgentEl) { urgentEl.classList.remove('on'); urgentEl.setAttribute('aria-pressed', 'false'); }
    filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
      pilulkaStav(b, b.getAttribute('data-type') === 'all');
    });
    refreshFavBtn();
    renderList();
  }

  // Sdílený odkaz ?p=<klíč> otevře konkrétní pozemek a odscrolluje na mapu
  // Otevři konkrétní pozemek: přiblíž mapu na jeho okolí, otevři detail a
  // sroluj mapu do zorného pole. Sdílí ho sdílený odkaz i „Nejvýhodnější".
  // Otevři samostatnou stránku inzerátu (jako listing na realitce). Používá se
  // z mapy (klik na tečku), z „Nejvýhodnějších", „Naposledy prohlédnutých" i
  // z „Podobných pozemků" — všude vede pozemek na svou vlastní stránku.
  function gotoInzerat(d) {
    if (!d) return;
    // Předáme pozemek přes sessionStorage, ať se stránka inzerátu zobrazí OKAMŽITĚ
    // (nemusí čekat na stažení celého seznamu). Plynulé, bez „zaseknutí".
    try {
      /* VŠECHNO, CO STRÁNKA POZEMKU UMÍ UKÁZAT. Dřív tu bylo jen dvanáct
         polí a chyběly zrovna ty, které se na stránce vypisují: site
         (sítě z inzerátu, 1 208 nabídek), podil a zlomek (kupuje se jen
         zlomek pozemku — nejdůležitější věc, jakou lze o nabídce říct,
         528 nabídek), features a access od majitele, fotky, popis i cast
         (čtvrť). Stránka se z handoffu vykreslí okamžitě a s tím, co
         přišlo — takže kdo na pozemek klepl na mapě, viděl HORŠÍ stránku
         než ten, kdo si tentýž odkaz otevřel přímo. */
      sessionStorage.setItem('pk_open', JSON.stringify({
        place: d.place, okres: d.okres, cast: d.cast, parcel: d.parcel, druh: d.druh,
        price: d.price, area: d.area, type: d.type, lat: d.lat, lng: d.lng,
        /* ADRESA INZERÁTU SE NEPŘEDÁVÁ, a je to změřené: s ní i bez ní
           doskočí odkaz na zdroj po klepnutí na kartu stejně rychle
           (2 229 proti 2 217 ms na pomalé 4G) — stránka pozemku si ho
           bere z řezu svého okresu, který dorazí hned za stránkou.
           Úvod ji proto ani nestahuje (nabidkyProUvod výš). */
        extra: d.extra, featured: d.featured,
        // Bez kontaktu se z okamžitě vykreslené stránky nedá majiteli ozvat.
        contact: d.contact,
        site: d.site, features: d.features, access: d.access,
        podil: d.podil, zlomek: d.zlomek, photos: d.photos,
        description: d.description, _lid: d._lid
      }));
      // Zapamatuj si přesné místo/přiblížení mapy, ať „zpět" vrátí uživatele
      // TAM, kde skončil (ne na výchozí pohled na celou ČR).
      var c = map.getCenter();
      sessionStorage.setItem('pk_map_return', JSON.stringify({
        lat: c.lat, lng: c.lng, z: map.getZoom(), kraj: selectedKraj || null,
        /* Kraj na mapě a kraj ve výpisu jsou dvě věci (viz selectKraj);
           návrat musí vrátit obojí tak, jak to bylo. */
        krajVypis: krajProVypis || null, t: Date.now(),
        /* Kam až byl člověk posunutý. Bez toho se vracel na začátek
           stránky, i když odcházel od páté karty odspoda. */
        y: Math.round(window.scrollY || window.pageYOffset || 0)
      }));
    } catch (e) {}
    /* U inzerátu od majitele se přidává i jeho ID. Klíč „?p=" je složený
       z místa, parcely a souřadnic — jakmile majitel cokoli z toho opraví,
       starý odkaz přestane sedět. ID se nemění, a stránka pozemku podle
       něj inzerát najde v živých datech (findTarget v js/pozemek.js). */
    /* „v" (výměra) rozliší dva pozemky, které sdílejí klíč — v datech
       je 21 takových dvojic a bez toho by odkaz otevřel tu první z nich,
       tedy cizí cenu i výměru. */
    /* ROZLIŠOVAČE „v" A „c" PATŘÍ K SOBĚ. Dosud se posílala jen výměra
       a u dvojic, které se liší POUZE cenou, to nestačí: v Stínavě jsou
       dva lesní pozemky po 7 994 m² za 260 000 a 270 000 Kč. Změřeno
       v prohlížeči: klepnutí na kartu za 270 000 otevřelo stránku
       s 260 000 a tlačítko „Inzerát" na ní vedlo na inzerát toho
       druhého pozemku. findTarget() v js/pozemek.js „c" umí odjakživa,
       jen mu ho nikdo neposílal. */
    location.href = inzeratUrl(d);
  }
  /* TÁŽ ADRESA PRO ODKAZ NA KARTĚ I PRO KLEPNUTÍ MYŠÍ.
     Karta ve výpisu nese skutečný <a href> (třída .opp-odkaz, viz níž).
     Kdyby si ten odkaz adresu skládal sám, rozešel by se s gotoInzerat()
     při první změně rozlišovačů — a přesně to se tu už jednou stalo
     (celý příběh je v komentáři u openInzerat). Proto složení adresy
     stojí na jednom místě a obojí si ho bere odsud. */
  function inzeratUrl(d) {
    return 'pozemek.html?p=' + encodeURIComponent(pkey(d)) + '&ll=' + d.lat + ',' + d.lng
      + (isFinite(d.area) ? '&v=' + Math.round(d.area) : '')
      + (isFinite(d.price) ? '&c=' + Math.round(d.price) : '')
      + (d._lid ? '&l=' + encodeURIComponent(d._lid) : '');
  }
  /* CO ODKAZ ŘEKNE TOMU, KDO HO SLYŠÍ, A NE VIDÍ.
     Kdo prochází stránku odečítačem obrazovky po odkazech, slyší jen
     jejich jména — ne to, co je kolem nich na kartě. Jméno proto nese
     celou nabídku včetně CENY: podle ní se člověk rozhoduje, jestli má
     kartu vůbec otevřít. Bez ceny v tomhle řetězci je výpis pro
     nevidomého seznam míst bez čísel.
     Cena se tím na kartě ocitne dvakrát: jednou v názvu odkazu, jednou
     jako vlastní text karty, který se při plynulém čtení přečte taky.
     Je to vědomá daň — opakované číslo je menší škoda než žádné. */
  function jmenoOdkazu(d, druhCap) {
    var casti = [PKCisteni.hlavaNabidky(druhCap || 'Pozemek', d.type), d.place];
    if (isFinite(d.price)) casti.push(fmt(d.price) + '\u00a0Kč');
    casti.push(hasArea(d) ? areaTxt(d) : 'výměra neuvedena');
    return casti.join(', ');
  }
  // „Zobrazit na mapě" / sdílený odkaz: přiblíž mapu tak, aby byl pozemek
  // VYZNAČENÝ OHRANIČENÍM (ne jen tečkou) a pěkně zarámovaný na celou obrazovku.
  function openParcel(target) {
    if (!target) return;
    var k = krajOf(target);
    if (k) selectKraj(k, true);
    highlightShape(target);                 // špendlík na místě pozemku
    /* PŘIBLÍŽENÍ, VE KTERÉM JE JEŠTĚ POZNAT, KDE TO JE (23. 12. 2026).
       Stálo tu 17, tedy pohled na jednu ulici: nabídka uprostřed a kolem
       ní prázdná mapa bez jediné jiné ceny. Majitel: „přecházení na mapu
       z různých sekcí mě hodí do mapy, je to nepřehledné, hodně
       přiblížené." Na 15 je vidět čtvrť nebo celá vesnice — tedy sousední
       nabídky, ze kterých se teprve pozná, jestli je ta cena dobrá, a
       cenovky okolo (ty se kreslí od 14. stupně výš). Vyznačená parcela
       je na 15 pořád dobře vidět: ohraničení kreslí highlightShape a
       špendlík drží barvu i tvar. Kdo chce blíž, přiblíží si — zpátky
       na přehled se dostává hůř. */
    function frame() {
      map.invalidateSize();
      map.setView([target.lat, target.lng], 15, { animate: false });
    }
    frame();
    updateMapView();
    highlightMarker(target._id);
    highlightList(target._id);
    if (holderEl) setTimeout(function () { holderEl.scrollIntoView({ block: 'center' }); }, 150);
    // Znovu zarámuj po dorovnání rozměrů mapy (po scrollu/layoutu) — ať to
    // spolehlivě sedne PŘÍMO na pozemek, ne jen „někam nad mapu".
    setTimeout(frame, 500);
  }
  // Po použití sdíleného odkazu uklidíme adresu na čisté „/", ať další
  // znovunačtení začne na výchozím stavu (celá ČR), ne zase na tom pozemku.
  function cleanUrl() { try { history.replaceState(null, '', location.pathname); } catch (e) {} }

  /* ---------- RYCHLÝ VÝBĚR ----------
   *
   * Třídění po jedné kartě, palcem. Logika (co je další, co dělá který
   * směr, jak se vrací zpět) je v js/rychlovyber.js, aby se dala zkoušet
   * bez prohlížeče; tady zbývá karty vykreslit a chytat prst.
   *
   * Balíček se staví z TOHO, CO JE PRÁVĚ VIDĚT — tedy po filtrech a ve
   * stejném pořadí jako seznam. Kdo si nastavil „Jižní Morava do tří
   * milionů", má třídit přesně to. */
  var rvStav = null, rvVrstva = null, rvOdlet = null;
  /* Přidala pozemek mezi uložené POZNÁMKA na právě zobrazené kartě?
     Jen tehdy se to dá odvolat, když kartu člověk potom odmítne; viz
     rvRozhodni(). Nuluje se u každé karty i po každém rozhodnutí,
     takže se nemůže vztahovat k jiné nabídce než k té na obrazovce.
     Napoprvé tu stál KLÍČ pozemku a odvolání ho ještě porovnávalo —
     jenže se nepodařilo vymyslet, jak to porovnání vyvolat: balíček
     rychlého výběru už uložené nabídky vynechává. Porovnání tedy nic
     nehlídalo a šlo pryč, viz docs/optimalizace.md §314. */
  var rvFavZPoznamky = false;

  /* ČÍM SE ROZHODUJE, MUSÍ BÝT I NA KARTĚ PROCHÁZENÍ (27. 12. 2026).
     Karta ve výpisu nese pod cenou řádek odznaků — „Dražba za 1 měs.",
     „Zlevněno o 10 %", „−46 % proti okolí", „podíl", „ověřit cenu" —
     a právě podle nich se člověk rozhoduje, jestli nabídku otevře.
     Na kartě procházení po jednom nestál ani jeden: byl tam druh,
     místo, cena a Kč/m². Jenže procházení po jednom je místo, kde se
     rozhoduje NEJRYCHLEJI, jedním mávnutím prstu — a rozhodovalo se
     tam s nejmenším počtem údajů z celého webu. U té dražby bytu
     v Mostě za 1 950 000 Kč zůstalo schované, že je o 46 % pod
     obvyklou cenou a že se draží za měsíc.
     Odznaky skládá táž úvaha i týmiž třídami jako výpis (.opp-cd,
     .opp-zlevneno, .opp-deal, .opp-overit, .opp-podil), takže obě
     karty mluví jedním jazykem a nemůžou si odporovat. Dvě věci
     z výpisu tu nejsou schválně: „Doporučujeme" a „Zvýrazněno" se
     počítají z toho, co je zrovna ve výpisu vidět — tady se prochází
     balíček, ne obrazovka, a číslo by nesedělo. */
  function rvFakta(d) {
    var f = [];
    try {
      var dny = daysUntil(d.extra);
      if (dny != null) f.push('<span class="opp-cd' + countdownClass(dny) + '">'
        + (dny < 0 ? 'Dražba proběhla' : 'Dražba ' + countdownText(dny)) + '</span>');
    } catch (e) {}
    try {
      var zm = window.PKZlevneni ? window.PKZlevneni.zmena(d) : null;
      if (zm) f.push('<span class="' + (zm.podezrela ? 'opp-overit'
        : (zm.dolu ? 'opp-zlevneno' : 'opp-zdrazeno')) + '">'
        + esc(window.PKZlevneni.text(zm)) + '</span>');
    } catch (e) {}
    try {
      var ur = !!(MODEL && MODEL.spravniCena && MODEL.spravniCena(d));
      var od = (MODEL && !ur) ? MODEL.odhad(d) : null;
      /* Tytéž tři větve a tytéž meze jako ve výpisu — kdyby se rozešly,
         tvrdila by jedna karta „výhodná cena" tam, kde druhá říká
         „ověřit cenu". */
      if (ur) f.push('<span class="opp-urad">úřední cena (§\u00a012)</span>');
      else if (od && od.podleVelikosti && od.pochybna) f.push('<span class="opp-overit">ověřit cenu</span>');
      else if (od && od.podleVelikosti && od.nejisty && od.podOdhadem >= 25 && !od.podil)
        f.push('<span class="opp-overit">cena k\u00a0ověření</span>');
      else if (od && od.podleVelikosti && od.podOdhadem >= 25 && !od.podil)
        f.push('<span class="opp-deal">−' + od.podOdhadem + '\u00a0% proti okolí</span>');
    } catch (e) {}
    if (d.podil) f.push('<span class="opp-podil">' + (d.zlomek ? 'podíl ' + esc(d.zlomek) : 'podíl') + '</span>');
    return f.length ? '<div class="rv-fakta opp-chips">' + f.join('') + '</div>' : '';
  }

  function rvPrvek(id) { return document.getElementById(id); }
  /* Kdo si vypnul pohyb v nastavení systému, nemá na co čekat — karta se
     vymění rovnou. Stejné pravidlo drží i css (prefers-reduced-motion),
     tohle je jen jeho druhá polovina: bez něj by se čekalo na animaci,
     která se nekoná. */
  function rvBezPohybu() {
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  /* ÚVODNÍ OKÉNKO RYCHLÉHO VÝBĚRU ODEŠLO (18. 12. 2026, na pokyn
     majitele „odstraň přebytečné rádce a texty, co jen otravují").
     Říkalo třemi řádky — a před prvním použitím, s kartou i tlačítky
     schovanými za sebou — přesně to, co stojí na třech tlačítkách
     pod kartou: „Uložit", „Tenhle ne", „Zpět". K tomu zůstává jedna
     věta pod tlačítky (.rv-napoveda), která dodává to jediné, co
     z tlačítek vidět není: že totéž jde posunutím prstem. */
  /* POZNÁMKY SE DOTAHUJÍ SPOLU S RYCHLÝM VÝBĚREM. Karta rychlého výběru
     nabízí „Přidat poznámku" — a ta nabídka se kreslí jen tehdy, když
     je PKPoznamky na stránce (viz rvKarta níž). Od chvíle, kdy se
     poznámky dotahují podle stavu prohlížeče, by ta nabídka komukoli
     bez poznámky zmizela. Chytila to scripts/test-rychly-prohlizec.mjs
     („na kartě je nabídka Přidat poznámku": vyzva:false).
     Zkusí se JEN JEDNOU: kdyby se dotažení nepovedlo, nesmí se
     otevírání zacyklit — rychlý výběr má jet i bez poznámek. */
  var rvPoznamkyZkusit = true;
  var rvOtvirac = null, rvZamcen = false;

  function otevriRychly() {
    rvVrstva = rvPrvek('rv-vrstva');
    if (!rvVrstva) return;
    /* OTVÍRAČ SE PAMATUJE HNED, ne až za dotažením modulu. Naměřeno:
       otevriRychly() se při prvním otevření volá dvakrát (podruhé až
       je modul v prohlížeči) a při tom druhém volání už zaměření na
       tlačítku není — zapamatovat se musí při tom prvním. */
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
    /* Zámek tabulátoru se připíná jednou — otevriRychly() se volá
       i podruhé, když se dotahuje modul (oddíl 97). */
    if (!rvZamcen) { zamkniTab(rvVrstva); rvZamcen = true; }
    rvVrstva.hidden = false;
    document.body.style.overflow = 'hidden';
    var z = rvPrvek('rv-zavrit');
    if (z) { try { z.focus(); } catch (e) {} }
    vrstvaOtevrena('rychly', function () { zavriRychly(true); });
  }
  /* Jedna dávka, ne celý výpis. Napoprvé se sypaly všechny nabídky
     a v hlavičce stálo „Zbývá 1 955" — to není síto, to je běžící pás.
     Po dvaceti kartách se člověk rozhodne, jestli chce další. */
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
    renderList();   // uložené a skryté se musí projevit i ve výpisu
    /* Zaměření zpátky na otvírač. Je to AŽ ZA renderList(): ten výpis
       přestaví a sám zaměření vrací (oddíl 96) — kdyby se vracelo
       dřív, přepsal by ho. */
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
  /* Dva sourozenci pro okno stahování. Čeština má u počtu tři tvary
     a správné je dělá PKFeed.mnozne. Psát si tu vlastní podmínku by
     skončilo u tvaru, který repozitář zakazuje, protože do něj nula
     spadne jako „0 řádky" (viz scripts/test-mnozstvi.mjs). */
  function tvarRadku(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['řádek', 'řádky', 'řádků']) : 'řádků';
  }
  function tvarBodu(n) {
    var F = window.PKFeed;
    return F && F.mnozne ? F.mnozne(n, ['bod', 'body', 'bodů']) : 'bodů';
  }

  /* Hlavička: kolikátá karta z dávky, pruh a bilance. Kreslí se zvlášť od
     karty, protože karta při rozhodnutí odlétá a mění se až po animaci —
     kdežto počet má naskočit hned. */
  function rvHlavicka(zmena) {
    if (!rvStav) return;
    var d = PKRychly.aktualni(rvStav);
    var delka = PKRychly.delkaDavky(rvStav);
    var hotovych = delka - PKRychly.zbyva(rvStav);
    var zb = rvPrvek('rv-zbyva');
    if (zb) zb.textContent = d ? ('Karta ' + PKRychly.poradi(rvStav) + ' z ' + delka)
      : (delka ? 'Dávka hotová' : 'Není co třídit');
    var pr = rvPrvek('rv-pruh');
    if (pr) pr.style.width = (delka ? Math.round(hotovych / delka * 100) : 0) + '%';
    var souh = PKRychly.souhrn(rvStav);
    var bil = rvPrvek('rv-bilance');
    if (bil) {
      bil.innerHTML = souh.celkem
        /* ZNAČKA ULOŽENÉHO JE NA CELÉM WEBU ZÁLOŽKA, ne srdce. Tady
           stálo ♥ a ✕ — dva znaky z písma místo dvou ikon ze sady,
           a navíc srdce, které web nikde jinde nepoužívá (§219). */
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
      /* Na konci dávky nesmí pod tlačítky viset hláška o poslední kartě
         („Schováno z výpisu") ani návod, jak kartou posunout — karta
         žádná není a obojí pak mate. */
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
    /* Dvě ztlumené karty vzadu říkají beze slov, že se bere z balíčku.
       Jsou ozdoba, ne obsah — čtečka je přeskočí. */
    var duchu = Math.min(2, PKRychly.zbyva(rvStav) - 1);
    var duchove = '';
    for (var i = duchu; i >= 1; i--) duchove += '<div class="rv-duch rv-duch' + i + '" aria-hidden="true"></div>';
    deck.innerHTML = '<div class="rv-stoh">' + duchove
      /* data-pk nese klíč pozemku: podle něj se pozná, že se rozhodnutá
         nabídka nevrátila do balíčku (scripts/test-rychly-prohlizec.mjs).
         Podle jména obce by to poznat nešlo — obcí s víc pozemky jsou
         v datech stovky. */
      + '<article class="rv-karta" id="rv-karta" data-pk="' + esc(pkey(d)) + '"'
        /* data-druh je druhý díl klíče uložených (js/klic.js): syrový
           `druh` z dat, ne složený název, který karta tiskne.
           Od 24. 12. ho karta ukáže jako „Dražba bytu", a z toho se
           klíč poskládat nedá — čte ho odtud
           scripts/test-rychly-prohlizec.mjs. */
      + ' data-druh="' + esc(String(d.druh == null ? '' : d.druh)) + '">'
      + '<div class="rv-obraz">' + obraz
        + '<span class="opp-badge ' + d.type + '">' + esc((TYPE[d.type] || {}).label || '') + '</span>'
        /* CESTA K CELÉMU INZERÁTU PŘÍMO Z PROCHÁZENÍ (27. 12. 2026).
           Dosud odsud nevedla žádná: kdo narazil na pozemek, který ho
           zaujal, musel ho uložit, dojet dávku do konce, najít ho mezi
           uloženými a teprve odtamtud otevřít. Odkaz stojí v rohu
           snímku jako „Uložit" na kartě ve výpisu a otevírá se
           v novém listu — rozdělaná dávka tím nepřijde vniveč.
           Prstu nepřekáží: posunutí kartou začíná tahem, ne klepnutím,
           a odkaz si tah nebere (zastaví se jen klepnutí). */
        + '<a class="rv-otevrit" href="' + esc(inzeratUrl(d)) + '" target="_blank" rel="noopener"'
          + ' aria-label="Otevřít celý inzerát v novém listu">'
          + 'Otevřít inzerát</a>'
        + '<span class="rv-razitko ano" aria-hidden="true">Uloženo</span>'
        + '<span class="rv-razitko ne" aria-hidden="true">Tenhle ne</span></div>'
      /* POŘADÍ KARTY NABÍDKY (24. 12. 2026). Karta rychlého procházení
         je táž nabídka jako ve výpisu, ač ji člověk třídí prstem — četla
         se ale obráceně: nejdřív cena, pak ulice, okres, a teprve dole
         malým písmem „byt" a dvě pilulky s čísly. Teď stojí v tomtéž
         pořadí jako kartě nabídky: co se prodává a kolik toho je,
         kde to je (se špendíkem), a pak až cena největším písmem.
         Jméno skládá táž funkce jako na kartě i na stránce nabídky
         (PKCisteni.hlavaNabidky), takže se nemůžou rozejít. */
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
        + rvFakta(d)
        /* POZNÁMKA ROVNOU NA KARTĚ. Při třídění po jedné je právě ta
           chvíle, kdy člověk ví, proč si pozemek nechává — a dosud to
           neměl kam napsat; musel ho uložit, dojet dávku, najít ho ve
           výpisu a otevřít. Políčko se rozbalí až klepnutím, ať karta
           zůstane čitelná; když poznámka už je, je vidět rovnou. */
        + (window.PKPoznamky ? ('<div class="rv-pozn-box">'
            + '<button type="button" class="rv-pozn-vyzva" id="rv-pozn-vyzva"'
              + (poznTed ? ' hidden' : '') + '>Přidat poznámku</button>'
            + '<textarea class="rv-pozn" id="rv-pozn" rows="2" maxlength="2000"'
              + (poznTed ? '' : ' hidden')
              + ' placeholder="Proč si ho nechávám…"'
              + ' aria-label="Moje poznámka k pozemku">' + esc(poznTed) + '</textarea>'
            /* TLAČÍTKO I TADY (18. 12. 2026). Majitel: „u přidat poznámku
               není žádné tlačítko ani potvrzení nebo uložení, abych
               doopravdy věděl, že se to uložilo." Ukládá se dál samo,
               ale je vidět, kdy je hotovo: vypnuté tlačítko s fajfkou
               čte „Uloženo". Na kartě je menší než na stránce nabídky,
               protože celá karta má být pořád čitelná. */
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

  /* Poznámka na kartě rychlého výběru. Ukládá se do téhož místa jako na
     stránce pozemku (js/poznamky.js), takže ji člověk hned vidí ve výpisu
     i na stránce pozemku — není to druhá poznámka vedle té pravé. */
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
    /* Nová karta, nový list: co přidala poznámka u předchozího pozemku,
       se k tomuhle nevztahuje. */
    rvFavZPoznamky = false;
    /* POZNÁMKA ZNAMENÁ ZÁJEM — A ZÁJEM PATŘÍ K ULOŽENÝM (2. 11.).
       Majitel: „pokud si někdo napíše poznámku, automaticky by se měl
       pozemek uložit do oblíbených." Totéž dělá stránka pozemku
       (js/pozemek.js), jen tam není co odvolávat; tady ano, viz
       rvFavZPoznamky u rvRozhodni(). JEN JEDNÍM SMĚREM: smazání
       poznámky pozemek z uložených neodebírá. */
    /* Jediné místo, které rozhoduje o nápisu na tlačítku — ať se nápis
       a stav nerozejdou. Vypnuté znamená „není co ukládat". */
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
        /* Co tlačítko neřekne. „Uloženo" na něm stojí; vedle má smysl
           jen to navíc — že pozemek přibyl mezi uložené, že se smazalo,
           nebo že se to nepovedlo. */
        stav.textContent = ok
          ? (t.trim() ? (pridano ? 'i mezi vaše pozemky' : '') : 'smazáno')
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
    /* Dokud je prst na tlačítku, odchod z pole mlčí: pořadí je
       pointerdown → blur → click, takže by `blur` uložil dřív a na
       klepnutí by nezbylo nic, co potvrdit. */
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
    /* PSANÍ NENÍ POSOUVÁNÍ KARTY. Bez tohohle by se kartou při psaní
       táhlo a pozemek by odletěl doprostřed věty. */
    ['touchstart', 'touchmove', 'touchend', 'click'].forEach(function (u) {
      pole.addEventListener(u, function (e) { e.stopPropagation(); }, { passive: true });
    });
  }

  /* Konec dávky. Říká tři věci, které dřív nikde nestály: co se stalo,
     kde to člověk najde, a že to jde vzít zpátky. */
  function rvKonecHtml() {
    var souh = PKRychly.souhrn(rvStav);
    var dal = PKRychly.zbyvaPoDavce(rvStav);
    var vety = [];
    if (souh.ulozeno) vety.push('<b>' + souh.ulozeno + '</b> ' + tvarPozemku(souh.ulozeno)
      + ' máte mezi uloženými (v menu „Uložené").');
    if (souh.skryto) vety.push('<b>' + souh.skryto + '</b> ' + tvarPozemku(souh.skryto)
      + ' se schovalo z výpisu; vrátí je tlačítko „Zobrazit skryté" nad seznamem.');
    if (!souh.celkem) vety.push('Nerozhodli jste nic — ve výpisu zůstalo všechno tak, jak bylo.');
    return '<div class="rv-konec"><h3>' + (souh.celkem ? 'Dávka hotová' : 'Není co třídit') + '</h3>'
      + '<p>' + vety.join(' ') + '</p>'
      + (dal ? '<p>Nerozhodnutých zbývá ' + fmt(dal) + ' ' + tvarNabidek(dal) + '.</p>'
        + '<button type="button" class="rv-dalsi" id="rv-dalsi">Projít dalších '
        + Math.min(dal, PKRychly.DAVKA) + '</button>' : '')
      + '</div>';
  }

  /* Prst. Modul gesta nezná — dostane jen SMĚR, takže je jedno, jestli
     přišel odsud, z tlačítka, nebo z klávesnice. */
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
      /* RAZÍTKO UŽ PŘI TAHU. Dokud se neukázalo, člověk tahal kartu
         naslepo a o výsledku se dozvěděl, až když zmizela. */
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
  /* Rozhodnutí se do úložiště zapíše HNED, animace je jen doprovod.
     Kdyby se čekalo na její konec, zavření vrstvy uprostřed odletu by
     rozhodnutí ztratilo. */
  function rvRozhodni(smer) {
    if (!rvStav) return;
    if (rvOdlet) { clearTimeout(rvOdlet); rvOdlet = null; rvKresli(); }
    var karta = rvPrvek('rv-karta');
    var v = PKRychly.rozhodni(rvStav, smer);
    if (!v) return;
    if (v.akce === 'uloz') { if (!isFav(v.pozemek)) toggleFav(v.pozemek); }
    else {
      if (!jeSkryty(v.pozemek)) prepniSkryty(v.pozemek);
      /* ROZPOR, KTERÝ BY SI WEB VYROBIL SÁM. Poznámka na kartě pozemek
         uloží (viz rvPoznamka). Kdo potom kartu odmítne, měl by mít
         pozemek schovaný z výpisu A ZÁROVEŇ uložený mezi svými — dva
         protikladné stavy z jednoho sezení. „Tenhle ne" je rozhodnutí
         a vyhrává; odvolává se ale JEN to, co přidala poznámka na téhle
         kartě, ne pozemek uložený dřív a vědomě. */
      if (rvFavZPoznamky && isFav(v.pozemek)) toggleFav(v.pozemek);
    }
    rvFavZPoznamky = false;
    rvHlaska(v.akce === 'uloz' ? 'Uloženo mezi vaše pozemky' : 'Schováno z výpisu',
      v.akce === 'uloz' ? 'uloz' : 'skryj');
    if (v.akce === 'uloz') {
      var ano = rvPrvek('rv-ano');
      if (ano) {
        ano.classList.remove('zabralo');
        void ano.offsetWidth;          // ať se animace pustí i při rychlém klepání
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
    /* Vrácení musí stav OPRAVDU odvolat, ne jen posunout kartu zpátky —
       jinak by „zpět" lhalo. */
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
    if (za) za.addEventListener('click', function () { zavriRychly(); });   // bez obalu by se předal click jako „zHistorie"
    /* „Projít dalších 20" vzniká až na konci dávky, takže se na něj
       poslouchá přes balíček karet, ne přímo. */
    var deck = rvPrvek('rv-deck');
    if (deck) deck.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#rv-dalsi') : null;
      if (b) rvNalozDavku();
    });
    document.addEventListener('keydown', function (e) {
      if (!rvStav || !rvVrstva || rvVrstva.hidden) return;
      /* Kdo píše poznámku, posouvá kurzor, ne kartu. Bez téhle výjimky
         by šipka uprostřed věty pozemek uložila nebo schovala. */
      var cil = e.target;
      var pise = cil && (cil.tagName === 'TEXTAREA' || cil.tagName === 'INPUT');
      if (e.key === 'Escape') { if (pise) { try { cil.blur(); } catch (x) {} return; } zavriRychly(); return; }
      if (pise) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); rvRozhodni(PKRychly.VLEVO); }
      if (e.key === 'ArrowRight') { e.preventDefault(); rvRozhodni(PKRychly.VPRAVO); }
    });
  }());

  /* ---------- STAV MAPY V ADRESE (sdílené odkazy) ----------
   *
   * Kdo si nastavil „exekuce do 300 000 kolem Kolína", neměl jak to
   * někomu poslat: adresa zůstávala pořád stejná. Teď se do ní zapisuje
   * výřez i filtry, takže odkaz z adresního řádku ukáže příjemci totéž.
   *
   * Co se do adresy smí a co ne, rozhoduje js/odkaz.js — tam je i důvod,
   * proč tam nepatří moje poloha ani moje uložené pozemky. Tady zbývá
   * jen stav posbírat a zase rozdat.
   *
   * OBNOVA JDE PŘES SAMOTNÉ OVLADAČE, ne přes proměnné. Nastavit
   * rozbalovátko a poslat mu `change` znamená projít přesně tím kódem,
   * kterým projde člověk, když klepne — takže nemůže vzniknout druhá
   * cesta, co by se časem rozešla s tou první. */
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
      /* Řazení není filtr, ale je to druhá půlka toho, co člověk vidí.
         „Nejblíž ke mně" se nesdílí: stojí na mojí poloze, kterou
         příjemce nemá — dostal by seznam v náhodném pořadí a nepoznal
         by proč. Pošle se mu tedy výchozí. */
      sortMode: sortMode === 'near' ? '' : sortMode,
      hledani: searchEl ? searchEl.value : '',
      mistoObec: mistoFiltr && mistoFiltr.place ? mistoFiltr.place : '',
      mistoOkres: mistoFiltr && mistoFiltr.okres ? mistoFiltr.okres : ''
    };
  }
  var adresaCeka = null, adresaDrzi = false;
  /* FILTROVÁ ČÁST ADRESY, aby se poznala ZÁMĚRNÁ změna od mimoděčné.
     ------------------------------------------------------------------
     Stav mapy (`m=šířka,délka,zoom`) se mění pokaždé, když někdo
     posune mapu nebo si web sám srovná výřez. Filtry se mění jen
     tehdy, když si o to člověk řekne. Rozdíl mezi tím rozhoduje
     o tom, jestli se zapíše NOVÁ položka historie, nebo se přepíše
     ta dosavadní — viz zapisAdresu() níž. */
  function filtrZHashe(h) {
    return String(h || '').replace(/^#/, '').split('&')
      .filter(function (k) { return k.indexOf('m=') !== 0; }).join('&');
  }
  var posledniFiltr = filtrZHashe(location.hash);
  /* Zapisuje se se zpožděním: při tažení mapy chodí moveend v jednom
     kuse a psát do historie při každém pohybu je zbytečná práce. */
  function zapisAdresu() {
    if (adresaDrzi || !window.PKOdkaz) return;
    if (adresaCeka) clearTimeout(adresaCeka);
    adresaCeka = setTimeout(function () {
      adresaCeka = null;
      try {
        /* KOTVU NEPŘEPISOVAT. Kdo přijde na index.html#podminky, má
           v adrese odkaz na právní informace — a první překreslení
           seznamu by ho přepsalo stavem mapy. Odkaz na podmínky by tím
           přestal jít poslat dál. Píše se tedy jen do prázdného hashe
           nebo do takového, který už stav mapy je. */
        if (location.hash && !PKOdkaz.jeStavMapy(location.hash)) return;
        var h = PKOdkaz.zapis(stavProAdresu());
        /* Jednorázové příkazy (?p=, ?kraj=, ?obec=) si adresu uklízí sama
           cleanUrl(); do jejich půlky adresy se tu nesahá. */
        var nova = location.pathname + location.search + (h ? '#' + h : '');
        /* ZPĚT MÁ VRÁTIT FILTR, NE VYHODIT Z WEBU.
           ----------------------------------------------------------
           Do 7. 11. se adresa VŽDY jen přepisovala (replaceState).
           Zapnutí filtru tedy do historie nepřidalo nic a šipka zpět
           člověka poslala na stránku, ze které na web přišel.
           Naměřeno na telefonu 390 px: history.length 3 → 3 a po
           stisku zpět byl prohlížeč na kontakt.html.

           Pushovat při KAŽDÉ změně adresy ale nejde: výřez mapy se
           zapisuje při každém posunu, takže by se historie zaplnila
           desítkami položek a odejít z webu by chtělo čtyřicet stisků.
           Rozhoduje proto FILTROVÁ část adresy (bez `m=`): změnila-li
           se, byl to záměr člověka a dostane svou položku; změnil-li
           se jen výřez, adresa se přepíše jako dřív.

           Stav zpátky dosadí obnovZAdresy() přes posluchač hashchange
           o kus níž — ten se při pohybu v historii vyvolá sám, protože
           se mění hash. Vlastní zápis ho nevyvolá (replaceState ani
           pushState hashchange neposílají), takže se nic nezacyklí. */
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

  /* A TEĎ UŽ TO MÁ KDO SPUSTIT.
     ------------------------------------------------------------------
     zapisAdresu() se do 10. 11. volalo z JEDINÉHO místa — z renderList().
     Adresa se tedy měnila jen při překreslení výpisu, tedy při změně
     filtru. Posun ani přiblížení mapy do ní nenapsaly nic, ačkoli
     komentáře nad i pod tímhle řádkem s tím počítaly („při tažení mapy
     chodí moveend v jednom kuse", „odkaz.js zapisuje výřez při každé
     jeho změně").

     Naměřeno 10. 11. na 390 px: po načtení „#m=49.82677,15.50882,9",
     po posunu mapy o 80 px TÝŽ hash, po přiblížení zase týž — a teprve
     po klepnutí na filtr „#m=49.68540,15.72968,10&tn=pozemek". Komu se
     tedy líbil výřez, který si sám nastavil, zkopíroval odkaz na výřez
     úplně jiný, a šipka zpět mu vrátila taky ten cizí.

     Druhá, tišší škoda byla ve zkouškách: hash se plnil jen z prvního
     vykreslení výpisu, a to na pomalém běžci CI proběhlo DŘÍV, než se
     mapa postavila — do adresy tam pak nestihl napsat nikdo a
     test-zpet.mjs hlásil prázdný hash (běhy 1108, 1110, 1116).

     Zapisuje se se zpožděním 350 ms (viz zapisAdresu výš) a pohyb mapy
     mění jen `m=`, takže se adresa přepisuje (replaceState) a historie
     se posunem mapy neplní. */
  azBudeMapa(function () {
    try { map.on('moveend zoomend', zapisAdresu); } catch (e) {}
  });

  /* ADRESA, SE KTEROU ČLOVĚK PŘIŠEL — ne ta, kterou si web mezitím
     zapsal sám.
     ------------------------------------------------------------------
     Čte se hned při načtení skriptu, tedy dřív, než se vůbec postaví
     mapa. Důvod je naměřený: js/odkaz.js zapisuje výřez mapy do hashe
     (#m=šířka,délka,zoom) při každé jeho změně, a první takovou změnou
     je ustavení mapy při startu. Obnova z adresy ale běží AŽ POTOM —
     takže si web obnovoval stav, který si o vteřinu dřív sám napsal.

     Naměřeno (telefon 390 px, slabá linka, procesor ×4): stránka se
     otevřela s hashem „" (prázdným) a obnova už v něm našla
     „#m=49.83342,15.48104,9". Výsledkem bylo DRUHÉ celé překreslení
     výpisu a zbytečné srovnání mapy tam, kde už stála.

     Sdílený odkaz tím nepřichází o nic: ten hash v adrese JE, když se
     stránka otevírá, takže se zachytí. */
  var ADRESA_PRI_OTEVRENI = (function () { try { return location.hash || ''; } catch (e) { return ''; } })();

  /* Obnova z adresy. Vrací true, když se z ní něco vzalo — volající pak
     nesmí mapu srovnat na celou ČR, jinak by sdílený výřez zmizel dřív,
     než si ho člověk stihne prohlédnout. */
  function obnovZAdresy(adresa) {
    var zdroj = adresa || ADRESA_PRI_OTEVRENI;
    if (!window.PKOdkaz || !PKOdkaz.jeStavMapy(zdroj)) return false;
    var st = PKOdkaz.cti(zdroj);
    var neco = false;
    /* Po dobu obnovy se do adresy nepíše: každý `change` níž spustí
       renderList() a ten by adresu přepsal rozpracovaným stavem. */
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
      /* Přepínače: klepne se jen tam, kde se stav liší — jinak by se
         zapnutý filtr klepnutím zase vypnul. */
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
      /* Typ nemovitosti ze sdíleného odkazu. Táž cesta jako u druhu
         pozemku o řádek výš: nejdřív dlaždice (ta srovná i svůj vzhled),
         a když v panelu není — třeba protože příjemce má data, kde ta
         kategorie chybí — tak jen stav, ale POUZE pro známý klíč.
         Neznámá hodnota v odkazu by jinak vyprázdnila výpis. */
      (st.katVybrane || []).forEach(function (k) {
        if (katVybrane.indexOf(k) >= 0) return;
        var b = katEl && katEl.querySelector('[data-kat="' + k.replace(/"/g, '') + '"]');
        if (b) { b.click(); neco = true; }
        else if (KAT && KAT.KLICE.indexOf(k) >= 0) { katVybrane.push(k); neco = true; }
      });
      /* Vybavení a „jen celé pozemky" sedí ve stejné řádce pilulek a
         postavVybaveni() je překresluje ze stavu, takže stačí stav. */
      if ((st.zadaneVybaveni || []).length) { zadaneVybaveni = st.zadaneVybaveni.slice(); neco = true; }
      if (st.jenCelek) { jenCelek = true; neco = true; }
      if (st.ukazPodobne) { ukazPodobne = true; neco = true; }
      /* „krajmapa" je kraj NA MAPĚ — tak se i obnovuje, bez sahání na
         karty. Filtr výpisu se sdílí zvlášť pod klíčem „kraj"
         (rozbalovátko nad mapou), takže příjemce uvidí totéž co odesílatel. */
      if (st.selectedKraj) { try { selectKraj(st.selectedKraj, true, true); neco = true; } catch (e) {} }
      if (st.poloha) {
        /* Výřez se dosadí, až mapa stojí — ale `neco` se nastaví hned:
           ta návratová hodnota rozhoduje, jestli se má výpis překreslit
           a jestli se pak vyrovnávat na celou ČR, a to platí bez ohledu
           na to, kdy dojede knihovna. */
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
      /* Po obnově ze zpětného kroku je filtr v adrese TEN NOVÝ. Bez
         tohohle by ho následující překreslení považovalo za změnu
         a přidalo do historie další položku — zpět by pak jelo
         napůl dopředu. */
      posledniFiltr = filtrZHashe(location.hash);
    }
    if (neco) { try { if (typeof postavVybaveni === 'function') postavVybaveni(); renderList(); } catch (e) {} }
    return neco;
  }
  /* ODKAZ NA STAV FUNGUJE I NA UŽ OTEVŘENÉ STRÁNCE.
     ------------------------------------------------------------------
     V nabídce vede „Exekuce" na index.html#t=exekuce. Kdo přijde
     odjinud, tomu se stránka načte a stav se vezme z adresy při startu.
     Kdo ale UŽ NA ÚVODNÍ STRÁNCE JE, tomu se jen změnila adresa —
     a bez tohohle se nestalo vůbec nic: filtr se nenastavil a odkaz
     vypadal rozbitě (naměřeno 30. 10.: hash „#t=exekuce", vybraný druh
     pořád „Vše", počet 1 897 beze změny).
     Vlastní zápis adresy sem nepřijde: ten jde přes
     history.replaceState, a ten událost hashchange nevyvolá. */
  window.addEventListener('hashchange', function () {
    if (adresaDrzi) return;
    /* Couvnutí ze zavřené vrstvy není příchod z odkazu — viz
       vrstvaPraveCouvla u obsluhy popstate nahoře. */
    try { if (window.PK_VRSTVA_COUVLA && window.PK_VRSTVA_COUVLA()) return; } catch (e) {}
    try {
      /* PRÁZDNÁ ADRESA JE TAKY STAV — TEN VÝCHOZÍ.
         ----------------------------------------------------------
         Tahle podmínka se dřív ptala jen „je v adrese stav mapy?",
         takže po couvnutí na adresu BEZ hashe se neobnovilo nic
         a filtr zůstal zapnutý. Projevilo se to jako náhodný pád
         zkoušky „Zpět po zapnutí filtru" v CI (běhy 1110 a 1113,
         1114 prošel) a reprodukoval jsem to 9. 11. doma: stačí, aby
         první záznam v historii neměl hash — pak je po kroku zpět
         adresa prázdná. Naměřeno: před 3 432, s filtrem 3 339,
         po zpět 3 339 a adresa „", kdežto s hashem „#m=…" se filtr
         zruší správně.
         Pro člověka je to tohle: přijde z vyhledávače, hned klepne
         na filtr a dá zpět — a filtr mu zůstane, i když adresa už
         o něm nic neříká. Prázdná adresa proto znamená „nic
         nastaveného", tedy resetFilters() a dosazení ničeho.
         Cizí kotva (#sekce) se dál přeskakuje: ta nepatří webu
         ani mapě a sahat kvůli ní na filtry by bylo horší. */
      var hStav = location.hash || '';
      var prazdnaAdresa = (hStav === '' || hStav === '#');
      if (!prazdnaAdresa && (!window.PKOdkaz || !PKOdkaz.jeStavMapy(hStav))) return;
      /* NEJDŘÍV ZRUŠIT, PAK DOSADIT — jinak krok zpět nic neudělá.
         ----------------------------------------------------------
         obnovZAdresy() dosazuje jen to, co v adrese STOJÍ: je to řada
         podmínek `if (st.neco)`. Adresa přitom výchozí hodnoty
         schválně vynechává (viz js/odkaz.js), takže „žádný druh
         v adrese" znamená „Vše" — a to se jako hodnota nikam nedosadí.

         Naměřeno 7. 11. na telefonu 390 px: po zapnutí „Prodej"
         a stisku zpět zůstal vybraný druh „Prodej", počet 2 236
         a adresa se zpátky přepsala na `&t=sale`. Krok zpět tedy
         vypadal, že nedělá nic.

         resetFilters() je táž cesta, kterou jde tlačítko „Zrušit
         filtry" — tedy jediný úplný seznam toho, co web považuje za
         zapnuté (viz jeho komentář). Po něm se dosadí, co v adrese
         je, a stav sedí.

         Běží pod `adresaDrzi`, aby si překreslení uprostřed nezapsalo
         rozdělaný stav do adresy. */
      adresaDrzi = true;
      try { if (typeof resetFilters === 'function') resetFilters(); }
      finally { adresaDrzi = false; }
      obnovZAdresy(hStav);
    } catch (e) {}
  });
  function openFromUrl() {
    /* ?q=&druh=&maxc=&mina=&zlevnene= — použij uložené hledání (odkaz ze
       stránky „Hlídání") nebo odkaz z některé statické stránky.
       `zlevnene` sem přibylo kvůli stránce „Co je nového": odkaz
       „Všechny zlevněné na mapě" sliboval zapnutý filtr, a protože ho
       adresa neznala, mapa se otevřela se VŠEMI nabídkami. Tichá lež
       v odkazu — tatáž past jako u názvu filtru ceny (`maxc`). */
    if (/[?&](q|druh|maxc|mina|zlevnene)=/.test(location.search)) {
      var gp = function (n) { var mm = new RegExp('[?&]' + n + '=([^&]*)').exec(location.search); try { return mm ? decodeURIComponent(mm[1]) : ''; } catch (e) { return mm ? mm[1] : ''; } };
      var qv = gp('q'), dv = gp('druh'), mc = parseInt(gp('maxc'), 10) || 0, ma = parseInt(gp('mina'), 10) || 0;
      if (qv && searchEl) { searchEl.value = qv; nastavHledani(qv); }
      // Cena a výměra jsou rozbalovací seznamy. Odkaz z „Hlídání" může nést
      // i částku, která mezi nabízenými není — pak ji do seznamu doplníme,
      // jinak by se filtr tiše nenastavil a člověk by viděl jiné výsledky,
      // než na jaké si odkaz uložil.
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
      /* Přepínač se zapíná klepnutím, ne přiřazením do proměnné: tlačítko
         má vlastní vzhled i aria-pressed a stav se drží na třech místech.
         Klepne se jen tehdy, když je filtr vypnutý — jinak by ho odkaz
         vypnul. Stejně to dělá i obnova sdíleného stavu výš. */
      if (/[?&]zlevnene=1/.test(location.search) && !zlevneneOnly && zlevneneEl) zlevneneEl.click();
      if (dv) {
        /* V odkazu smí být víc druhů oddělených čárkou. Srovnává se bez
           diakritiky: odkaz z hlídání může nést „orna puda" přepsané
           ručně, bez háčků, a druh se pak tiše nenastavil.
           Nadřazené skupiny se uznávají dál — staré odkazy na ně vedou. */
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
    /* ?obec=<obec>&okres=<okres> — odkaz ze stránky okresu („kde je
       v okrese nabídek nejvíc"). Přes ?q= to udělat nejde: mapa hledá po
       ZAČÁTCÍCH slov, takže „Brno" ukáže i Brno-venkov a každou obec,
       která tím slovem začíná — naměřeno na ostrých datech: u sedmi obcí
       (Brno, Ostrava, Plzeň, Kyjov, Konice, Desná, Police) by odkaz
       slíbil jedno číslo a mapa ukázala jiné, u Brna 17 proti 39.
       Tohle je PŘESNÉ místo: tentýž filtr, jaký nastaví volba
       z našeptávače (mistoFiltr), tedy shoda celého názvu obce i okresu. */
    var mo = /[?&]obec=([^&]+)/.exec(location.search);
    if (mo) {
      var dekod = function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } };
      var obec = dekod(mo[1]);
      var mok = /[?&]okres=([^&]+)/.exec(location.search);
      if (searchEl) searchEl.value = obec;
      nastavHledani(obec);
      /* AŽ ZA nastavHledani: to volbu místa schválně ruší (psaní ji má
         rušit), takže se musí nastavit po něm. */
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
    /* ?okres=<okres> — odkaz ze stránky okresu („Otevřít okres X na mapě").
       VEDL NA CELÝ KRAJ. Do 7. 11. nesly všechny okresní stránky v tom
       odkazu `?kraj=<kraj>`, takže na stránce okresu Benešov, která
       nahoře hlásí 35 nemovitostí, se po klepnutí otevřel celý
       Středočeský kraj: naměřeno 405 nemovitostí ve výpisu a v hlavičce
       mapy „Středočeský kraj". Odkaz slíbil okres a dodal kraj —
       jedenáctkrát větší výběr, než na jaký si člověk klepl.

       OKRES SE NEDÁ UDĚLAT PŘES ?kraj=: krajů má mapa obrysy
       (data/kraje.json), okresů ne. Zužuje se proto týmž filtrem, jakým
       to dělá volba „celý okres X" z našeptávače (mistoFiltr), a mapa
       se srovná na rámeček nabídek toho okresu.

       TEXT DO POLÍČKA SE NEPÍŠE. Vybrané místo je samostatné omezení,
       ne součást hledaného textu (viz omezeni() výš), a přes
       nastavHledani() by jméno okresu nejdřív prošlo rozborem věty —
       u některých jmen by se tedy rozpadlo na druh nebo kraj. Odznak
       „celý okres Benešov" s křížkem nad výpisem je na to to pravé
       místo: říká, co je zapnuté, a jde zrušit jedním klepnutím. */
    var mokr = /[?&]okres=([^&]+)/.exec(location.search);
    if (mokr) {
      var okrN = ''; try { okrN = decodeURIComponent(mokr[1]).trim(); } catch (e) { okrN = ''; }
      if (okrN) {
        mistoFiltr = { typ: 'okres', okres: okrN };
        if (typeof lockDots === 'function') lockDots(false);
        renderList();
        /* RÁMEČEK Z NABÍDEK, NE Z NÁZVU. geocodeTownLocal() hledá OBEC,
           a tři okresy se žádnou nejmenují (Praha-východ, Praha-západ,
           Brno-venkov) — tam by hledání podle jména minulo a mapa by
           zůstala na celé ČR. Rámeček z vlastních nabídek je navíc to,
           co člověk na mapě okresu opravdu chce vidět. */
        var jdiNaOkres = function () {
          if (typeof map === 'undefined' || !map) return false;
          var body = [];
          for (var oi = 0; oi < DATA.length; oi++) {
            var dd = DATA[oi];
            if (!dd || !isFinite(dd.lat) || !isFinite(dd.lng)) continue;
            if (normOkresu(dd) !== HL.norm(okrN)) continue;
            body.push([dd.lat, dd.lng]);
          }
          if (!body.length) return true;   // mapa tu je, jen okres nic nemá
          try {
            setPan(true);     // po přiblížení na okres jde s mapou hýbat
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
    // ?kraj=<název> — přiblíž mapu na daný kraj (odkaz z krajských/okresních stránek).
    var mk = /[?&]kraj=([^&]+)/.exec(location.search);
    if (mk) {
      var kraj = ''; try { kraj = decodeURIComponent(mk[1]).trim(); } catch (e) { kraj = ''; }
      if (kraj) {
        /* KRAJ POTŘEBUJE OBRYSY, A TY VZNIKAJÍ TEPRVE S MAPOU.
           `krajByName` plní vrstva krajů (viz kolem řádku 2856), takže
           dokud mapa nestojí, je ta tabulka PRÁZDNÁ a hledání jména
           v ní nenajde nic. Dřív to vycházelo náhodou: boot() se cestou
           k tomuhle místu osmkrát zastavil, aby předpočítal skóre
           pořadí, a mapa se mezitím postavila. Jak se skóre začalo
           počítat při sestavení, těch osm zastavení zmizelo —
           a ?kraj=Jihomoravský se tiše zahodil. Naměřeno: 1 926 pozemků
           ve výpisu místo kraje, bez odznaku, i po pěti sekundách.
           Přistihla to scripts/test-uvod.mjs.
           Teď se to neopírá o načasování: když obrysy ještě nejsou,
           řekne se o mapu a výběr se zařadí do fronty, kterou mapa po
           svém vzniku vyprázdní (azBudeMapa). Odkaz zvenčí na kraj si
           mapu vyžádá tak jako tak — člověk, který přišel na kraj, ji
           chce vidět. */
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
    // ?lid=<id> — otevři konkrétní živý inzerát od majitele (z „Můj inzerát").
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
    // Odkaz rozeslaný před sjednocením klíčů: zkusíme ještě starý tvar.
    if (!target) DATA.forEach(function (d) { if (!target && pkeyLegacy(d) === key) target = d; });
    if (!target) { cleanUrl(); return false; }
    openParcel(target);
    cleanUrl();
    return true;
  }
  // „Nejvýhodnější právě teď" — přidaná hodnota ukázaná čísly: pozemky, které
  // vyšly nejlevněji oproti podobným nabídkám. Reálná data, žádné sliby.
  /* A POČÍTÁ SE PO DÁVKÁCH, NE NAJEDNOU (25. 12.).
     Verdikt o ceně je pro jednu nabídku zadarmo (24 karet výpisu = 1 ms),
     jenže tipy se vybírají ze VŠECH: 3 281 nabídek, 344 ms na čtyřikrát
     zpomaleném procesoru — změřeno obalením MODEL.percentil. A padalo
     to do rámce, v němž prohlížeč teprve kreslil první kartu výpisu,
     takže největší vykreslený prvek (cena v první kartě) čekal
     na dopočítání tipů, které jsou na telefonu hluboko pod ohybem:
     LCP 1 420 ms proti prvnímu vykreslení ve 432.
     Dávka je 400 nabídek a mezi nimi se vlákno pustí ke slovu
     (dechni()), takže ze souvislých 344 ms je osm kousků po zhruba
     čtyřiceti. Výsledek je TÝŽ — pořadí ani výběr se nemění, jen se
     počítá v pauzách. Oddíl je do té doby hidden, jako byl vždycky. */
  async function renderDeals() {
    var grid = document.getElementById('deals-grid');
    var sec = document.getElementById('vyhodne');
    if (!grid || !sec) return;
    // Jen jeden nejvýhodnější z každého druhu — ať to není 6× stejná levná
    // orná půda, ale pestrá ukázka (stavební, zahrada, louka…). Pestřejší =
    // uvěřitelnější a užitečnější.
    var byGroup = {};
    /* NEJLEPŠÍ PŘÍLEŽITOST SE NEDĚLÁ Z CIZÍHO CENÍKU. Verdikt o ceně
       srovnává s nabídkami téhož druhu v okrese — a naměřeno 23. 10.:
       jeden velkoobchodník drží 900 z 1 932 nabídek (47 %), takže
       ze 231 nabídek, které by se sem dostaly, je 126 jeho a jejich
       „výhodnost" je měřená proti jeho vlastním cenám. Po vyřazení
       těch, kde je nad polovinou srovnání od jednoho inzerenta, zbývá
       107 nabídek a z toho 23 jeho — tedy přesně tolik, kolik vyjde
       z poctivého srovnání.
       Na stránce pozemku se verdikt ukáže dál, jen s přiznáním, s čím
       se srovnával (js/pozemek.js). Tady ne: „nejlepší příležitost" je
       doporučení, a doporučovat se nemá to, o čem víme, že se to
       neporovnalo s trhem. */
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
    if (top.length < 3) { sec.hidden = true; return; } // radši nic než pár náhod
    // Číslo v postranním sloupci má sedět s tím, co je vidět — ne slibovat čtyři,
    // když se dneska našly tři.
    var rn = document.getElementById('deals-n');
    if (rn) {
      rn.textContent = String(top.length);
      var rl = rn.nextElementSibling;
      if (rl) rl.textContent = top.length === 1 ? 'tip dnes' : (top.length >= 2 && top.length <= 4 ? 'tipy dnes' : 'tipů dnes');
    }
    /* Pro zkoušku: co o tipech říká MODEL, ne co se vypsalo do stránky.
       Bez toho by kontrola porovnávala text sama se sebou. */
    try {
      window.PK_TIPY = top.map(function (o) {
        return { uroven: o.di.uroven, kde: o.di.kde, okres: o.d.okres, cheaper: o.di.cheaper };
      });
    } catch (e) {}
    /* TÁŽ KARTA JAKO VE VÝPISU, NE DRUHÝ DRUH KARTY. Tipy měly vlastní
       stavbu i vlastní vzhled a vedle zbytku webu to bylo vidět.
       Naměřeno na téže stránce (390 px, .opp-item proti .deal-card):
         · karta ve výpisu má stín --e1, tip NEMĚL ŽÁDNÝ;
         · nadpis 16/400 proti 20/600, cena 24/700 proti 16/700;
         · karta má náhled (mapový výřez), tip neměl nic.
       Teď se skládá z TÝCHŽ součástek (.opp-media, .opp-body,
       .opp-nadpis, .opp-druh, .opp-meta, .opp-cenarad), takže se
       vzhled nemá kde rozejít: co se změní ve výpisu, změní se i tady.
       Vlastní zůstává jedna věc — věta o tom, proč je to tip. */
    grid.innerHTML = top.map(function (o) {
      var d = o.d;
      /* Cena za metr i nadpis podle kategorie se počítaly tady; obojí
         teď dělá karta sama (js/karta-nabidky.js), takže ty dva výpočty
         odsud zmizely — zůstaly by nepoužité. */
      /* TÁŽ KARTA JAKO VE VÝPISU — a od 9. 11. doslova: náhled i tělo
         skládá js/karta-nabidky.js, takže se nemají kde rozejít.
         Vlastní zůstala jedna věc: věta o tom, proč je to tip. */
      /* „nejlevnější z 34 bytů" místo „levnější než 100 % bytů".
         Sto procent zahrnovalo i tu nabídku samu, takže věta sama
         sobě odporovala; u té jedné, pod kterou už nic levnějšího
         není, se to řekne rovnou (viz js/ceny.js). */
      var verdiktHtml =
          '<div class="deal-verdikt">'
            + (o.di.nejlevnejsi
              ? 'nejlevnější z\u00a0' + o.di.sample + '\u00a0'
              : 'levnější než ' + o.di.cheaper + '\u00a0% ')
            + ((window.PK_CENY && window.PK_CENY.slovoNabidky)
              ? window.PK_CENY.slovoNabidky(d) : 'pozemků')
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

  // Sekce „Pozemky od lidí" — nabídky vložené majiteli (type:'majitel').
  // Dokud žádné nejsou, ukáže vlídný prázdný stav („buďte první"). Jakmile
  // se objeví (přes user-listings.json), vypíšou se jako karty a otevřou na mapě.
  function renderUserListings() {
    var wrap = document.getElementById('user-listings');
    if (!wrap) return;
    var items = DATA.filter(function (d) { return d.type === 'majitel'; });
    var cta = document.querySelector('.odl-cta');
    if (!items.length) {
      // Prázdný stav rovnou s tlačítkem — a schováme zdvojený CTA box níž.
      /* `in`, NE `is-visible`. Na `.is-visible` není ve stylopisu jediné
         pravidlo; viditelnost dělá `.reveal.in{opacity:1}`. Blok se
         přitom staví AŽ po dotažení dat, takže ho pozorovatel z bootu
         (`querySelectorAll('.reveal')` na začátku souboru) nemá jak
         odhalit — a přepsání className mu navíc smaže `in`, kdyby ho
         přidat stihl. Naměřeno: oddíl „Pozemky přímo od majitelů" měl
         na telefonu 259 px a na monitoru 227 px obsahu při opacity 0,
         tedy pod nadpisem zela děra. */
      wrap.className = 'odl-wrap odl-empty reveal in';
      /* OBRYS, NE PLNÁ ZELEŇ — A JE TO ROZHODNUTÍ, NE ÚSTUPEK.
         Web si sám klade strop: sytou značkovou plochu smí na úvodní
         stránce nést nejvýš tři akce (scripts/test-hierarchie.mjs).
         Obsazené byly tlačítko v hlavičce, „Zobrazit N pozemků" pod
         filtry a tohle. Když majitel řekl, že „Procházet po jednom" je
         jedna z hlavních věcí na webu, musela jedna ze tří ustoupit —
         a tahle je nejslabší ze všech: je to PRÁZDNÝ STAV (ukazuje se,
         jen dokud žádný vložený pozemek není), stojí v čárkovaném boxu
         a vede na „Přidat nemovitost", tedy na totéž, co nese trvalé
         tlačítko v hlavičce. Dvakrát tatáž akce v plné zeleni je přesně
         to, čemu ten strop brání. Výzvou být nepřestala, jen obrysem. */
      wrap.innerHTML = '<b>Zatím tu žádné nejsou — buďte první.</b>' +
        '<span>Vložte svůj pozemek a objeví se tady i na mapě mezi ostatními, hned jak ho ověříme.</span>' +
        '<a href="pridat.html" class="btn-secondary odl-empty-btn">Přidat nemovitost zdarma →</a>';
      if (cta) cta.style.display = 'none';
      return;
    }
    if (cta) cta.style.display = '';
    /* Viz poznámka u prázdného stavu výš: `in`, ne `is-visible`. */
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
  /* ---------- Našeptávač obcí ----------
     Kdo neví, jak se obec jmenuje v katastru, dnes tipoval. Teď dostane
     na výběr rovnou s počtem nabídek — a klepnutím se mapa zaměří tam,
     kde ty pozemky opravdu jsou. */
  var navrhyEl = document.getElementById('map-search-navrhy');
  var opravaNavrhu = null;
  var navrhyData = [], navrhyKurzor = -1;
  function zavriNavrhy() {
    if (opravaEl) { opravaEl.hidden = true; opravaEl.style.top = ''; opravaEl.style.bottom = ''; }
    if (!navrhyEl) return;
    /* Naměřené hodnoty se musí uklidit všechny: při příštím rozbalení se
       měří znovu a starý směr nebo starý odsun by na okamžik probliknul. */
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
      // Čtečka musí vědět, na čem člověk stojí — samotná barva jí nestačí.
      pol[k].setAttribute('aria-selected', k === i ? 'true' : 'false');
    }
    navrhyKurzor = i;
    if (i >= 0 && pol[i] && pol[i].scrollIntoView) pol[i].scrollIntoView({ block: 'nearest' });
  }
  function vyberNavrh(i) {
    var n = navrhyData[i];
    if (!n) return;
    if (n.slovnik) {
      /* Slovníkové slovo se k větě PŘIDÁ, nenahradí ji: kdo píše
         „beroun stav…", chce „beroun stavební", ne jen „stavební". */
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
    /* AŽ ZA nastavHledani: to volbu schválně ruší (psaní ji má rušit),
       takže se musí nastavit po něm. */
    mistoFiltr = n.typ === 'okres'
      ? { typ: 'okres', okres: n.text }
      : { typ: 'obec', place: n.text, okres: n.okres || '' };
    zavriNavrhy();
    renderList();
    // Mapa ať se rovnou podívá tam, kam člověk ukázal.
    var pos = geocodeTownLocal(n.text);
    if (pos && typeof map !== 'undefined' && map) {
      try { map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 10), { animate: true }); } catch (e) {}
    }
  }
  /* Kromě obcí nabízí našeptávač i to, co web z věty umí vyčíst: druh
     pozemku, typ nabídky, sítě. Bez toho by o té schopnosti nikdo nevěděl
     — dá se napsat „stavební do 1 mil", ale nikde to nestojí. Nabízí se
     jen to, pod čím něco je; počet se počítá za aktuálního stavu filtrů. */
  function navrhySlovnik(text) {
    if (!window.PKDotaz) return [];
    var n = window.PKDotaz.norm(text);
    if (n.length < 2) return [];
    var ven = [];
    /* NEJEN POSLEDNÍ SLOVO, ALE CELÝ KONEC VĚTY (25. 12.). Nabídka se
       hledala podle posledního slova, takže kdo napsal přesně to, co
       mu našeptávač sám nabídl — „Orná půda" — nedostal nic: „puda"
       není začátek žádného tvaru. Totéž „ostatní plocha", „trvalý
       travní porost", „stavební pozemek". Zkouší se proto konec věty
       o třech, dvou a jednom slově, a bere se nejdelší, co se trefí;
       delší shoda je vždycky přesnější („orna puda" > „puda").
       Kolik slov shoda zabrala, se musí pamatovat: výběr z nabídky je
       z věty nahrazuje a jedno uklizené slovo z dvojice by nechalo
       na řádku půlku dotazu. */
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
      /* POČÍTAT SE MUSÍ TÍM, ČÍM SE FILTRUJE. Tady stálo
         `druhGroup(x.druh) === d[0]`, jenže filtr používá druhSedi(),
         který zná i nadřazené skupiny. „Zemědělská půda" není druh
         v katastru, takže se jí ta rovnost nikdy nerovnala: počet vyšel
         0, a nabídka s nulou se do našeptávače nepřidává. Největší
         kategorie webu — 1 182 nabídek, tedy 59 % všeho — se proto
         nenabízela vůbec, přesně ta, kterou mapa umí odfiltrovat jako
         jediná navíc (viz NADRAZENE výš). */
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
    /* Kraje se nabízejí taky — jinak by o tom, že se dá napsat „Vysočina",
       nikdo nevěděl. Praha se v nabídce jmenuje plným názvem, protože
       holé „Praha" je hledání místa, ne kraj (viz js/dotaz.js). */
    /* A věci, které web umí, ale nikoho by nenapadlo je do políčka psát:
       „levné" (= pod obvyklou cenou) a „sítě" (= aspoň jedna uvedená). */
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
    /* Pět slov: nejdelší tvar ve slovníku má čtyři („na stavbu
       rodinneho domu") a katastrální název pět („zastavena plocha
       a nadvori"). Levné to je: delší konce se jen porovnávají
       s tvary, přes nabídky jde až shoda. */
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
    /* JEDNO PÍSMENO VEDLE A NAŠEPTÁVAČ ZMLKNE. Když se nic neshodlo,
       seznam se prostě zavřel — a člověk nevěděl, jestli tu obec
       nemáme, nebo jestli má překlep. Oprava přitom na webu je
       (HL.mysleliJste), jenže se používala teprve v hlášce „nic
       nenalezeno" PO odfiltrování, tedy až když už bylo pozdě.
       Teď se zkusí hned: najde-li se oprava, vypíšou se rovnou NÁZVY
       k ní — opravený dotaz v návrzích, označený, ať je vidět, že se
       hledalo něco jiného, než co je napsané. */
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
    /* Hlavička s opravou leží VEDLE seznamu, ne v něm. Uvnitř by to byl
       <li> bez role v listboxu (čtečka by hlásila položku, která se
       nedá vybrat) a hlavně by posunula indexy: oznacNavrh() jede přes
       children, takže by šipka dolů označila jiný návrh, než který by
       se pak Enterem vybral. */
    ukazOpravu(opravaNavrhu, searchEl.value);
    navrhyEl.hidden = false;
    searchEl.setAttribute('aria-expanded', 'true');
    navrhyKurzor = -1;
    /* Teprve teď, když je seznam v DOM a vidět: změřit, kolik místa nad
       klávesnicí zůstalo, a seznam tomu přizpůsobit. */
    srovnejNaKlavesnici();
  }
  /* Řádek „Mysleli jste…" nad návrhy. Vyrábí se až když je potřeba,
     ať prázdný prvek nesedí v DOM na každé stránce. */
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
  /* Aby se seznam vešel nad vyjetou klávesnici — a aby ho nepřekryla
     hláška „Mysleli jste…“. Obojí počítá společná funkce v js/hledani.js,
     stejně to potřebuje i vyhledávání cen pozemků. 320 px je strop z CSS,
     ať se bez klávesnice nic nemění. */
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
      e.preventDefault();   // ať políčko nestihne ztratit zaměření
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
  /* FILTRY SE OTEVŘOU KLEPNUTÍM DO HLEDÁNÍ (13. 11.).
     Majitel zakroužkoval řádek pěti otvíračů nad výpisem: „to v modrém
     tam nemá být, taky ukázat 3 900 pozemků tam také nemá být. Člověk
     má vidět jen ty funkce dole, a když rozklikne vyhledávání, bude
     tam prostě to původní řazení, kde člověk vyklikával co chce."
     Třída na panelu je jediné, co se tu drží; co je vidět, rozhoduje
     stylopis (css/styles.css, blok do 1040 px). Zpátky se zavře
     tlačítkem „Zobrazit N nemovitostí", které s filtry přijde — a
     které se mimo tenhle stav nikde neukazuje.
     JEN KDYŽ TU FILTRY JSOU. Na mapové stránce ani v hlídání tenhle
     panel není, a `if` to ošetří bez další větve. */
  var panelOvladani = document.querySelector('.map-controls-panel');
  if (searchEl && panelOvladani && document.getElementById('mc-rada')) {
    var otevriFiltry = function () { panelOvladani.classList.add('mc-hledani'); };
    searchEl.addEventListener('focus', otevriFiltry);
    searchEl.addEventListener('click', otevriFiltry);
  }
  /* Odznaky toho, co se z věty vzalo. Zrušení odznaku znamená vyškrtnout
     ta slova z políčka — jinak by se filtr vrátil při dalším úhozu. */
  var chipyEl = document.getElementById('ms-chipy');
  /* Odznaky nastavených filtrů. Držené zvlášť, protože klepnutí na křížek
     potřebuje TU SAMOU funkci `vypni`, se kterou se odznak vykreslil. */
  var chipyNaklikane = [];
  function prekresliChipy() {
    if (!chipyEl) return;
    var casti = (dotazFiltr && dotazFiltr.casti) || [];
    /* Co je NAKLIKANÉ v panelu, bylo při zavřeném panelu vidět jen jako
       číslo v odznaku („2"). Že člověk „špatně vidí, jaké filtry má
       nastavené", byla pravda: číslo neřekne co. Teď má každý zapnutý
       filtr vlastní odznak s hodnotou („Cena do 300 000 Kč") a křížkem.
       Text věty a vybrané místo mají odznaky vlastní, proto se sem
       neberou — poznají se podle toho, že nemají `popis`. */
    chipyNaklikane = omezeni().filter(function (o) { return o.popis; });
    /* OKOLÍ MÁ VLASTNÍ ODZNAK, PROTOŽE JEHO KŘÍŽEK DĚLÁ VÍC.
       Ostatní odznaky ruší svou `vypni` — jenže tu volá i hledání
       viníka u prázdného výpisu (nejvicOmezuje), vždycky s vrácením
       zpátky. Kdyby `vypni` u okolí rovnou zapomněla hlídané místo,
       zahodilo by ho pouhé přepočítání čísel. Odznak okolí proto
       vypadne z té řady a kreslí se sám; jeho křížek volá zrusMisto(). */
    var okoliOdznak = null;
    chipyNaklikane = chipyNaklikane.filter(function (o) {
      if (o.nazev !== 'okolí vašeho místa') return true;
      okoliOdznak = o.popis; return false;
    });
    /* ODZNAK PRO TO, CO WEB NEPOCHOPIL (17. 12.).
       Majitel: „hledání je nepřehledné a nefunguje." Naměřeno na
       úvodu: po napsání „Brno" spadne výpis z 3 930 na 80 a v pruhu
       odznaků NENÍ NIC — nejsilnější část dotazu není vidět a nedá se
       zrušit jinak než smazáním celého políčka. U „dražba Olomouc"
       svítí jen „Dražba", kdežto „Olomouc" (kvůli kterému je výsledek
       prázdný, protože v okrese Olomouc žádná dražba není) chybí.
       Teď má odznak i zbytek věty a jeho křížek z políčka vezme
       přesně ta slova, nic víc. */
    var volny = volnyText();
    if (!casti.length && !volny && !mistoFiltr && !okoliOdznak && !chipyNaklikane.length) {
      chipyEl.hidden = true; chipyEl.innerHTML = ''; return;
    }
    var html = '';
    /* Okolí stojí první: je to jediný filtr, který se nastavuje mimo
       tenhle pruh (na mapě ve výběru místa), takže je zároveň jediná
       stopa po tom, že je vůbec zapnutý. */
    if (okoliOdznak) {
      html += '<button type="button" class="msch" data-okoli="1" aria-label="Zrušit okolí: ' +
        esc(okoliOdznak) + '">' + esc(okoliOdznak) +
        '<span class="msch-x" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zavrit"/></svg></span></button>';
    }
    /* Vybrané místo stojí první: je to ze všech filtrů ten nejsilnější
       a musí jít zrušit jedním klepnutím, jako každý jiný odznak. */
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
      nastavHledani('');          // ruší i mistoFiltr
      renderList();
      return;
    }
    if (b.hasAttribute('data-okoli')) {
      /* Jediný křížek, který zruší celé hlídané místo — viz zrusMisto(). */
      zrusMisto();
      return;
    }
    /* Křížek u nepochopeného zbytku vezme z políčka PŘESNĚ ta slova,
       která na odznaku stojí, a nic jiného: zbytek věty („les do 500
       tis") má své vlastní odznaky a ty se tím rušit nesmí. */
    if (b.hasAttribute('data-volny')) {
      searchEl.value = bezVolnehoTextu();
      nastavHledani(searchEl.value);
      renderList();
      return;
    }
    if (b.hasAttribute('data-omez')) {
      var o = chipyNaklikane[+b.getAttribute('data-omez')];
      /* Vypíná se TOU SAMOU funkcí, se kterou se odznak vykreslil —
         nikoli vlastní kopií logiky, která by se s ní časem rozešla. */
      if (o && typeof o.vypni === 'function') { o.vypni(); renderList(); }
      return;
    }
    var cast = (dotazFiltr.casti || [])[+b.getAttribute('data-i')];
    if (!cast) return;
    /* Vyškrtnout z textu slova, která k odznaku patří. Hledá se v témže
       srovnání, v jakém se to poznávalo, aby „Do 1 MIL" zmizelo stejně
       jako „do 1 mil".
       Škrtají se slova, ze kterých odznak VZNIKL, ne jeho popisek: ten
       bývá jiný („bez podílu" → „jen celé pozemky", „s elektřinou" →
       „Elektřina"), slova se pak nepotkala a křížek nedělal vůbec nic.
       Popisek zůstává jako záloha pro starší tvar dat. */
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
  /* KŘÍŽEK V POLI. Dosud se napsané hledání rušilo jedině tím, že
     člověk smazal písmenko po písmenku: odznaky pod polem ruší jen to,
     co web z věty rozpoznal jako FILTR, a samotný text pod ně nespadá.
     Na „Praha" je to vidět nejlíp — výpis je zúžený, a není čím to
     vzít zpátky.
     Dělá TOTÉŽ co prázdné pole, ne víc: volá tytéž tři funkce jako
     psaní. Kdyby si to dělal po svém, rozešly by se dvě cesty k témuž
     stavu a jedna z nich by jednou zapomněla třeba na mistoFiltr.
     ZAMĚŘENÍ SE VRACÍ DO POLE. Po klepnutí na tlačítko, které se hned
     schová, by zaměření spadlo na <body> — a kdo píše na klávesnici,
     by začínal od začátku stránky. */
  function prepniHledaniX() {
    /* Prvek se hledá při každém volání, ne jednou do proměnné:
       nastavHledani() se volá i při obnově filtru, což je dřív, než se
       tenhle kus souboru vykoná. Jedno getElementById za úhoz. */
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
  /* Po startu jednou: pole může být vyplněné z uloženého filtru nebo
     z adresy ještě dřív, než se tenhle kus kódu vůbec vykoná. */
  prepniHledaniX();

  if (sortEl) sortEl.addEventListener('change', function () {
    if (sortEl.value === 'near') {
      /* Řazení podle vzdálenosti potřebuje vědět odkud. Když člověk polohu
         nepovolí, otevře se výběr místa — a když ho zavře bez volby, není
         od čeho měřit. Nabídka se proto vrátí na to, podle čeho je seznam
         doopravdy seřazený; jinak by tvrdila „Nejblíž ke mně" u výpisu,
         který je řazený úplně jinak. */
      var predtim = sortMode;
      enterNear({
        duvod: 'Bez polohy nevíme, odkud měřit. Ukažte místo na mapě.',
        zruseno: function () { sortMode = predtim; if (sortEl) sortEl.value = predtim; },
      });
      return;
    }
    /* „Náhodně" zamíchá znovu i tehdy, když už je vybrané — kdo na to
       klepne podruhé, čeká nové pořadí, ne totéž. */
    if (sortEl.value === 'nahodne' && window.PKPoradi) window.PKPoradi.zamichejZnovu();
    sortMode = sortEl.value; renderList();
  });
  // Cena/výměra jsou teď textová pole — reaguj i na psaní (input) a na reset.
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
  /* ---------- Co je u pozemku zavedené ----------
     Elektřina, voda, kanalizace, plyn, příjezd — a „jen celé pozemky".
     Všechno se čte z POPISU nabídky (js/vybaveni.js dělá vlastní rozbor
     při sběru dat). Proto tu platí dvě pravidla:
       · Pilulka, pod kterou není ani jedna nabídka, se vůbec nezobrazí.
         Nabízet filtr, po kterém zůstane prázdno, je horší než ho nemít.
       · Nikde se netvrdí, že zbytek nabídky elektřinu NEMÁ. U nabídek bez
         popisu se to prostě neví a poznámka pod pilulkami to říká nahlas. */
  function postavVybaveni() {
    vybaveniEl = document.getElementById('mc-vybaveni');
    if (!vybaveniEl || !window.PKVybaveni) return;
    var rada = vybaveniEl.querySelector('.mcv-rada');
    /* POSTAVIT ZNOVU ZNAMENÁ POSTAVIT ZNOVU, NE PŘIDAT DALŠÍ ŘADU.
       Tahle funkce se volá dvakrát: jednou při sestavení filtrů a podruhé,
       když se stav obnovuje z adresy (sdílený odkaz, krok zpět, filtr
       „obec a okolí do 50 km"). Pilulky se přitom jen připojovaly na konec,
       takže v panelu stálo Elektřina, Voda, Kanalizace, Plyn, Příjezd,
       Jen celé pozemky — a pak táž šestice znovu. Navíc rostlo pole
       VYBAVENI_PILULKY, takže prekresliVybaveni() přepočítávalo počty
       dvakrát a klepnutí na jednu z dvojice přepnulo jen tu svou.
       Držena je jedna řada: před stavěním se vyprázdní obojí. Stav
       (zapnuté pilulky) se neztratí — ten sedí v zadaneVybaveni a
       jenCelek a dosadí ho prekresliVybaveni() hned za tím. */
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
    /* Počty se počítají BEZ vlastního omezení té které pilulky — jinak by
       zapnutá pilulka hlásila počet sama za sebe a ostatní nuly. */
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
      /* „Jen celé" má smysl jen tehdy, když nějaké podíly vůbec známe —
         jinak by to tvrdilo výběr tam, kde se nevybírá nic. */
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

  /* ---------- Cena a výměra: v panelu, jako všechno ostatní
     Políčka od–do stojí ve značkování panelu a od 29. 10. tam i zůstávají.

     Co tu bylo: souhrnná řada („Cena · libovolná") a za ní celoobrazovkové
     okno, do kterého se políčka přestěhovala. Mělo to svůj důvod —
     histogram, který v okně nabízel rozmezí ke klepnutí, potřeboval celou
     šířku. Graf majitel zrušil o pár minut dřív a pak napsal tohle:
     „nechápu, proč mě to hází na tuhle stránku, proč mě to nenechá
     v menu. Prostě ať mi tam vyskočí klávesnice na psaní."

     Má pravdu: bez grafu zbylo v okně přes celou obrazovku dvě políčka
     a tlačítko. Dvě klepnutí navíc (otevřít, zavřít) a odchod z panelu,
     ve kterém člověk zrovna nastavuje ostatní filtry — za nic.
     Políčka tedy zůstávají v panelu, klepnutí do nich vyvolá klávesnici
     a počet hlásí „Zobrazit N pozemků" dole v panelu, jako u všech
     ostatních filtrů.

     Zmizel tím i poslední čtenář modulu js/rozsah.js — ten už tu není
     (`popis` sázel souhrn „do 500 tis." do té souhrnné řady a nikdo
     jiný si o něj neřekl). */

  /* OVLÁDÁNÍ PODLE MODELU — opačný směr než prectiRozsahy().
     Filtr se dá vypnout TŘEMI cestami: tlačítkem v panelu, křížkem na
     štítku nad výpisem a „Zrušit filtry". Jenom ta první o tom ovládání
     řekla, takže model a panel se rozešly. Naměřeno na pěti filtrech, u
     čtyř z nich: po křížku se počet vrátil na 1 953 (filtr tedy opravdu
     přestal platit), ale „Pod obvyklou cenou" i „Končí do 14 dní" dál
     vypadaly zapnuté a v políčkách ceny a výměry zůstala čísla 500 000
     a 5 000. Jen „do 100 Kč/m²" bylo v pořádku — jeho vypni() si políčko
     mazalo samo.

     A tady je ta „zvláštnost", kvůli které to vypadá rozbitě: tlačítko se
     přepíná podle modelu (levneOnly = !levneOnly), takže další klepnutí na
     ně filtr ZAPNE — a vzhled se nezmění, protože už zapnuté vypadalo.
     Člověk klepne na tlačítko, které je „zapnuté", ono zůstane „zapnuté",
     a výpis se přitom rázem zmenší.

     Řeší se to jako u druhů, vybavení a posuvníků: jedno překreslení
     z modelu, volané z renderList(). Kdo příště přidá filtr, dostane
     srovnané ovládání zadarmo. */
  /* Do rozepsaného čísla se nesahá: renderList() se volá i při psaní
     (prectiRozsahy), a přepsat políčko pod rukou by uťalo kurzor. Proto
     se mění jen to, co se od modelu OPRAVDU liší — „0500" se rozumí jako
     500 a nechá se na pokoji. */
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
    /* Okolí má vlastní vypínač (vypniOkoli), který uklidí i značku v mapě.
       Sem patří jen vzhled tlačítka — kdyby okolí zhaslo křížkem na
       štítku, zůstalo by svítit. */
    if (nearBtn) nearBtn.classList.toggle('on', !!okoliZap);
    /* Štítky druhu nabídky: křížek na „Dražba" nastaví activeType zpátky
       na „all", ale sám štítek nepřebarví. */
    if (filtersEl) {
      filtersEl.querySelectorAll('.filter-chip').forEach(function (b) {
        pilulkaStav(b, b.getAttribute('data-type') === activeType);
      });
    }
  }

  /* Popisek tlačítka se píše z téže konstanty jako filtr. V HTML zůstává
     výchozí text kvůli tomu, kdo si stránku otevře bez skriptu — že se obě
     čísla shodují, hlídá scripts/test-okoli.mjs. */
  /* JEN TEXT, NE CELÝ OBSAH. textContent na tlačítku smazal i zaškrtávací
     čtvereček <span class="mcp-v"> — „Končí do 14 dní" pak jako jediný
     přepínač žádný neměl, kdežto „Pod obvyklou cenou" ano. Naměřeno
     v prohlížeči: maPuntik false proti true. Text má proto vlastní obal. */
  if (urgentEl) {
    var urgT = urgentEl.querySelector('.mcp-t');
    if (urgT) urgT.textContent = 'Končí do ' + DNI_KONCI + ' dní';
    else urgentEl.textContent = 'Končí do ' + DNI_KONCI + ' dní';
  }
  if (urgentEl) urgentEl.addEventListener('click', function () { urgentOnly = !urgentOnly; urgentEl.classList.toggle('on', urgentOnly); urgentEl.setAttribute('aria-pressed', String(urgentOnly)); renderList(); });
  /* KLEPNUTÍ NA „ULOŽENÉ" NEBO „SKRYTÉ" MÁ UKÁZAT TY INZERÁTY (26. 12.).
     Majitel: „když člověk klikne na uložené a skryté, měly by se mu
     zobrazit přímo ty inzeráty, ne že se zobrazí někde náhodně, kde byl
     předtím." Výpis se přepnul, jenže stránka zůstala odrolovaná tam,
     kde zrovna byla — u dvacáté karty, která po přepnutí patří něčemu
     jinému. Posouvá se tedy na začátek výpisu, pod lepivou hlavičku;
     když už je člověk výš, nikam se nehýbe (skákat NAHORU by bylo
     stejně nepříjemné jako zůstat dole). */
  function naZacatekVypisu() {
    if (!listEl) return;
    try {
      var hd = document.querySelector('header');
      var vys = hd ? hd.getBoundingClientRect().height : 0;
      var cil = listEl.getBoundingClientRect().top + window.pageYOffset - vys - 12;
      if (window.pageYOffset > cil) window.scrollTo({ top: Math.max(0, cil), behavior: 'smooth' });
    } catch (e) {
      try { listEl.scrollIntoView({ block: 'start' }); } catch (e2) {}
    }
  }
  if (favEl) favEl.addEventListener('click', function () {
    favOnly = !favOnly; refreshFavBtn(); renderList(); naZacatekVypisu();
  });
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
  /* PRVNÍ ODDECH. Do téhle chvíle se postavila mapa, kraje, filtry
     a ovládání; teď to prohlížeč vykreslí a teprve pak se pustíme do
     výpisu — to je ta nejdražší část (naměřeno 865 ms, z toho 491 ms
     řazení dvou tisíc nabídek). */
  await dechni();
  /* SKÓRE PO DÁVKÁCH — UŽ JEN PRO DATA BEZ PŘEDPOČÍTANÉHO ČÍSLA.
     Pořadí výpisu se opírá o demand(). Dokud se skóre počítalo v
     prohlížeči, sáhlo pro každou nabídku po odhadu ceny z okolí — pro dva
     tisíce nabídek okolo tří set milisekund, a uvnitř řazení v jednom
     kuse. Dělalo se to proto předem po dávkách a mezi nimi se dýchalo.
     Od té doby to počítá sestavení do pole `dm` (viz demand()), takže
     tahle smyčka nemá co dělat — a osm oddechů mezi dávkami přitom
     stálo osm vykreslení. Projede se tedy jen to, co předpočítané číslo
     nemá: u čerstvých dat nic, u náhradních nebo starých z mezipaměti
     všechno jako dřív. */
  var dopocitat = DATA.filter(function (d) { return typeof d.dm !== 'number'; });
  for (var rozehrej = 0; rozehrej < dopocitat.length; rozehrej += 250) {
    var konecDavky = Math.min(rozehrej + 250, dopocitat.length);
    for (var vD = rozehrej; vD < konecDavky; vD++) demand(dopocitat[vD]);
    if (konecDavky < dopocitat.length) await dechni();
  }
  /* ULOŽENÝ FILTR SE DOSADÍ JEŠTĚ PŘED PRVNÍM VYKRESLENÍM.
     Dřív se obnovoval až o sto řádků níž, a protože ovládací prvky pak
     ukazovaly jiný stav než výpis, muselo se hned vykreslit podruhé.
     Naměřeno na telefonu 390 px s procesorem ×4, medián ze tří běhů:
     bez uloženého filtru strávilo hlavní vlákno úlohami 1 961 ms,
     s uloženým 2 398 ms — tedy 437 ms práce navíc, a to u KAŽDÉHO, kdo
     se na web vrací (uloží se při prvním doteku filtru). Zkouška
     scripts/test-jedno-vykresleni.mjs měřila jen čistou adresu bez
     uloženého filtru, takže o tom druhém vykreslení nevěděla.
     Pořadí je bezpečné: obnovFiltr() sahá jen na ovládací prvky, které
     se vyhledaly kolem řádku 1044, a na proměnné filtrů. Nic mezi tímhle
     místem a starým voláním filtry nečte — renderHeroLegenda() si čísla
     bere z DATA, ne z vykresleného výpisu (má to u sebe napsané). */
  obnovFiltr();
  renderList();
  renderRecent();
  /* DRUHÝ ODDECH: výpis je na obrazovce, zbytek startu (živý proužek,
     místo na mapě, legenda, pásy pod mapou) už počká na další úlohu. */
  await dechni();
  // ---------------------------------------------------------------
  // ŽIVÝ PROUŽEK V ÚVODU
  // Nahoře stálo jen „1 953 pozemků · 77 okresů". Je to pravda, ale nic
  // to neříká o tom, jestli se tu něco DĚJE — a přesně to člověk na první
  // obrazovce potřebuje vědět, dřív než začne cokoli dělat.
  // Tři fakta, všechna počítaná ze skutečných dat při každém načtení:
  // nejbližší termín dražby, kolik pozemků přibylo, a nejvýhodnější
  // dnešní nabídka. Když se některé spočítat nedá, ten kousek se
  // nezobrazí — radši nic než výplň.
  // ---------------------------------------------------------------
  /* Kolik je čeho. Čísla se počítají z týchž dat, která se kreslí — kdyby
     se braly odjinud, dřív nebo později by si legenda a mapa odporovaly. */
  function renderHeroLegenda() {
    var box = document.getElementById('hh-legenda');
    if (!box) return;
    var podle = {};
    DATA.forEach(function (d) { podle[d.type] = (podle[d.type] || 0) + 1; });
    [].slice.call(box.querySelectorAll('.hh-l')).forEach(function (el) {
      var t = el.getAttribute('data-druh');
      var n = podle[t] || 0;
      // Druh, který v datech není, se netváří, že je: řádek zmizí.
      if (!n) { el.hidden = true; return; }
      el.hidden = false;
      var b = el.querySelector('b');
      if (b) b.textContent = fmt(n);
    });
  }


  /* Zápis data návštěvy. Rozhodující bylo, že se výš už přečetlo do
   * proměnné; tohle je jen opatrnost navíc — když se stránka mezitím
   * rozbije, návštěva se nezapíše a přehled „co je nové" zůstane. */
  (function () {
    var dnes = new Date();
    var iso = dnes.getFullYear() + '-' +
      String(dnes.getMonth() + 1).padStart(2, '0') + '-' +
      String(dnes.getDate()).padStart(2, '0');
    setTimeout(function () {
      zapisUloz(NAVSTEVA_KLIC, iso);
      /* A vedle data i to, co z dnešního přírůstku už v prohlížeči bylo.
         Bere se to z DATA, ne z vykresleného seznamu: seznam ukazuje osm
         položek a filtry ho zužují, ale stažené je celé. Kdyby se počítal
         jen výpis, zítra by se za nové vydávalo všechno, co dnes neprošlo
         filtrem. */
      var klice = [];
      for (var i = 0; i < DATA.length && klice.length <= VIDENO_STROP; i++) {
        if (DATA[i].first_seen === iso) klice.push(PKKlic.klicPozemku(DATA[i]));
      }
      zapisUloz(VIDENO_KLIC, klice.length > VIDENO_STROP
        ? { den: iso, vse: true }
        : { den: iso, klice: klice });
    }, 1200);
  }());

  /* Poslední nastavení filtrů. Kdo si vybral „Ústecký kraj, stavební,
   * do milionu", nechce to příště klikat znovu. Ukládá se jen to, co si
   * člověk sám nastavil — vyhledávací text ne, ten je jednorázový.
   * FILTR_KLIC je nahoře u ostatních klíčů úložiště. */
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
    /* Dřív se ukládal jeden řetězec. Uložené nastavení z té doby se
       nesmí zahodit — jeden druh se prostě vezme jako jednoprvkový výběr. */
    if (f.druh) druhVybrane = Array.isArray(f.druh) ? f.druh.slice() : [f.druh];
    /* JEN ZNÁMÉ KLÍČE. Uložený filtr leží v prohlížeči a přežije i to,
       že se kategorie přejmenuje nebo zmizí — neznámý klíč by pak
       vyprázdnil výpis a nebylo by poznat proč. */
    if (Array.isArray(f.kategorie) && KAT) {
      katVybrane = f.kategorie.filter(function (k) { return KAT.KLICE.indexOf(k) >= 0; });
    }
    if (f.cena) maxPrice = f.cena;
    if (f.plocha) minArea = f.plocha;
    urgentOnly = !!f.urgent;
    // Řazení „podle vzdálenosti" se neobnovuje — potřebuje polohu, o kterou
    // se musí požádat znovu, a bez ní by seznam vyšel v náhodném pořadí.
    if (f.razeni && f.razeni !== 'near') sortMode = f.razeni;
    // Ovládací prvky musí ukázat totéž, co je nastavené — jinak by filtr
    // tiše platil a člověk by nechápal, proč vidí jen část nabídek.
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
  /* Obnova filtru se volá výš, PŘED prvním vykreslením — tady už by
     znamenala druhé překreslení celého výpisu (437 ms na telefonu). */

  /* HLÍDANÉ MÍSTO SE KRESLÍ NA MAPU — A JINDE NIKDE (29. 10.).
   * Nad výpisem stála tabule: nadpis „od minule přibylo…", pod ním
   * „Hlídané místo: Pelhřimov · okolí do 50 km · je tu 94 pozemků"
   * a pět ovladačů. Naměřeno 236 px na telefonu — a odznak filtru
   * hned pod ní nesl touž větu v 44 px („Do 50 km od
   * Pelhřimov"). Majitel: „ta tam nemá být, člověk si má vybrat a pak
   * tam má být jen tlačítko s křížkem na zrušení."
   * Kam se poděly její části:
   *   okruh            → posuvník ve výběru místa (tam se místo vybírá)
   *   Ukázat jen okolí → tlačítko „Pozemky v okolí"
   *   Změnit místo     → totéž tlačítko (výběr se otevře na uloženém místě)
   *   Zrušit místo     → křížek na odznaku
   *   „od minule přibylo" → zrušeno; co přibylo, hlásí jen hlídání
   *                        (viz hlidaniHlaska() — a proč, stojí tam)
   */
  /* OKRUH Z VĚTY NA MAPĚ. Bez tohohle by se stalo přesně to, co se
     u hlídaného místa už jednou stalo: text nad výpisem by řekl „do 30 km
     od Brna", seznam by se zkrátil — a na mapě by se nestalo nic, takže
     by to vypadalo rozbitě. Kruh se kreslí barvou webu, aby se nepletl
     s měděným kruhem hlídaného místa; ten znamená něco jiného. */
  var okruhKruh = null, okruhPodpis = '';
  function vykresliOkruhNaMape() {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined' || !L.circle) return;
    var podpis = (dotazFiltr.okruh && okruhStred)
      ? (okruhStred.lat + ',' + okruhStred.lng + ',' + dotazFiltr.okruh) : '';
    /* Překresluje se jen při změně. Jinak by každé překreslení výpisu
       (tedy i přepnutí řazení) zacuklo mapou zpátky na okruh. */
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

  /** Zarámuje mapu na hlídaný okruh, ať je vidět přesně to, co se hlídá. */
  function ramujMisto() {
    if (!mistoKruh || typeof map === 'undefined' || !map) return;
    try { map.fitBounds(mistoKruh.getBounds(), { padding: [30, 30], maxZoom: 13, animate: true }); }
    catch (e) { map.setView([mojeMisto.lat, mojeMisto.lng], 11, { animate: true }); }
  }


  /** Zrušit hlídané místo úplně — křížek na odznaku a nic jiného.
   *  Vypnutí okolí a zapomenutí místa bývaly dvě tlačítka („Zobrazit
   *  celou ČR" a „Zrušit místo"). Bez tabule by z toho zbyl stav, který
   *  není nikde vidět: místo uložené, okolí vypnuté, na obrazovce nic.
   *  Jeden křížek tedy dělá obojí. */
  function zrusMisto() {
    ulozMisto(null);
    /* A TAKY BOD, OD KTERÉHO SE MĚŘÍ. Karty píšou vzdálenost z
       `userPos || mojeMisto`; vypniOkoli() sundá značku z mapy, ale
       `userPos` nechává (a má — při pouhém vypnutí okolí místo dál
       existuje a vzdálenost od něj dává smysl). Když se ale místo
       ruší celé, zbyla by na kartách vzdálenost od něčeho, co už
       není. Naměřeno: po zrušení pořád 5 karet se vzdáleností. */
    userPos = null;
    vypniOkoli();
  }

  /* CO PŘIBYLO — A JEN TOMU, KDO SI O TO ŘEKL.
     Tady stála hláška „Ve vašem okolí přibyly 3 pozemky od minule",
     postavená na zapamatovaném místě. To si ale web ukládal SÁM při
     každém vstupu do okolí: stačilo jednou klepnout do mapy nebo se
     nechat najít podle IP, a na další návštěvě se web ozval s hláškou,
     o kterou nikdo nestál. Majitel 2. 11.: „nechápu, jak se to web
     dozvěděl, když tam nemám nastavené hlídání ani nic takového."
     Měl pravdu a nebyla to drobnost: web mluvil, jako by si člověk
     něco nastavil, i když jen prošel mapou.

     Teď se hláška bere JEN z hlídání, tedy odtamtud, kde si ji člověk
     opravdu nastavil (hlidani.html, tabulka saved_searches). Co je
     v hlídání nové, počítá tentýž kód jako stránka hlídání i výpis
     novinek — PKFeed.zeHlidani —, takže se čísla nemohou rozejít.

     NEPŘIHLÁŠENÉMU SE NEVOLÁ NIKAM. Hlídání leží na účtu; kdo
     přihlášený není, žádné mít nemůže, takže se po něm ani neptáme.
     A modul s výpočtem se dotahuje až tehdy, když nějaké hlídání
     opravdu je — pro ostatní je to nula bajtů i nula dotazů. */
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
        /* Bez slovesa schválně: „je/jsou" se podle počtu mění taky
           a dvojí skloňování v jedné větě je dvojí příležitost
           k chybě. Tvar podstatného jména dělá PKFeed.mnozne. */
        showToast('Hlídání: ' + celkem + '\u00a0'
          + F.mnozne(celkem, ['nový pozemek', 'nové pozemky', 'nových pozemků']),
          { text: 'Ukázat', fn: function () { location.href = 'hlidani.html'; } });
      });
    }).catch(function () {});
  }
  vykresliMistoNaMape();

  renderHeroLegenda();
  /* OZDOBA A PÁSY POD MAPOU AŽ PO PRVNÍM VYKRESLENÍ.
     Celý boot() běžel v JEDNÉ úloze prohlížeče: od chvíle, kdy dorazí
     data, se stránka zasekne a nepřekreslí ani neodpoví na klepnutí.
     Naměřeno na čtyřikrát zpomaleném CPU (telefon 390×844, 5 kol):
     nejdelší úloha 837–1 027 ms, první položka výpisu v 1 697 ms.
     Souhvězdí nad nadpisem, pásy nabídek a inzeráty od majitelů v tom
     mají dohromady okolo sta milisekund — a ani jedno z toho není to,
     na co člověk čeká: výpis a mapa. Na telefonu jsou pásy navíc pod
     ohybem, takže je do prvního vykreslení nikdo nevidí.
     Dvě rámy, ne nula: první nechá prohlížeč vykreslit, co je hotové,
     v druhé doběhne zbytek. Kdo requestAnimationFrame nemá, dostane
     všechno rovnou jako dřív. */
  (function (dokonci) {
    if (typeof requestAnimationFrame !== 'function') { dokonci(); return; }
    requestAnimationFrame(function () { requestAnimationFrame(dokonci); });
  }(function () {
    renderDeals();
    renderUserListings();
    /* Hláška o novinkách taky až tady: na první obrazovce má být výpis,
       ne okénko přes něj. A hlavně — showToast() si vezme jedno místo
       dole a hlášky se tam překrývají; tahle tedy nesmí přebít tu
       o nepovedeném uložení, která se ozývá během startu. */
    hlidaniHlaska();
  }));
  /* Záznam o návratu z pozemku se čte JEDNOU a sáhnou si do něj oba:
     obnova výřezu mapy i obnova pozice ve stránce. Dřív si ho bral jen
     první z nich a druhý o něm nevěděl. */
  var navratZPozemku = null;
  try { navratZPozemku = JSON.parse(sessionStorage.getItem('pk_map_return') || 'null'); } catch (e) {}
  try { sessionStorage.removeItem('pk_map_return'); } catch (e) {}
  if (navratZPozemku && (!navratZPozemku.t || Date.now() - navratZPozemku.t > 30 * 60 * 1000)) {
    navratZPozemku = null;    // starší než půl hodiny už není návrat, to je nová návštěva
  }
  if (navratZPozemku) pkVraciSeZPozemku = true;

  /* Vrátit člověka tam, kde ve výpisu byl. Zkouší se několikrát, protože
     karty dotékají a stránka mezitím roste; jakmile ale člověk sám
     pohne, přestane se to plést. */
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
        /* Skok na nulu není „člověk si roluje sám" — to dělá obsluha
           pageshow. Přerušit se kvůli ní by znamenalo neudělat nic. */
        if (ted !== 0 && nasePosledni >= 0 && Math.abs(ted - nasePosledni) > 24) { hotovo = true; return; }
        var max = Math.max(0, document.body.scrollHeight - window.innerHeight);
        window.scrollTo(0, Math.min(cil, max));
        nasePosledni = Math.round(window.scrollY || 0);
      }, ms);
    });
    return true;
  }

  // Návrat z detailu pozemku (tlačítko „zpět"): vrať mapu přesně tam, kde uživatel skončil.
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
    /* Mapu máme; pozici ve stránce vrací vratPozici() za všech okolností
       (i když výřez obnovila adresa), tak se tu o ni nestaráme.
       Když záznam pozici nenese (starší podoba), aspoň ukážeme mapu. */
    if (typeof ret.y !== 'number' && holderEl) {
      [60, 240, 500].forEach(function (ms) { setTimeout(function () { holderEl.scrollIntoView({ block: 'center' }); }, ms); });
    }
    return true;
  }
  /* Pořadí: jednorázový příkaz v ?parametru je nejsilnější (přišel teď),
     pak sdílený stav mapy z adresy, a teprve nakonec návrat tam, kde
     člověk minule skončil. */
  var deepLinked = openFromUrl() || obnovZAdresy() || restoreMapReturn();
  /* POZICE SE VRACÍ VŽDYCKY, AŤ MAPU OBNOVIL KDOKOLI. Byla schovaná
     uvnitř restoreMapReturn(), jenže ten se volá až jako třetí v pořadí
     — a po návratu z pozemku se skoro vždycky nedostane ke slovu:
     adresa totiž nese stav mapy (#m=…, zapisuje ho js/odkaz.js při
     každé změně výřezu), takže obnovu provede obnovZAdresy() a zbytek
     se přeskočí. Naměřeno: open:false, adresa:true — a pozice nikde.
     Proto se záznam o návratu čte zvlášť a pozice se vrací za všech
     okolností. */
  vratPozici(navratZPozemku);
  // Po dopočítání rozměrů mapy znovu vyrovnáme na celou ČR (pokud nejde o
  // sdílený odkaz na konkrétní parcelu, který si drží vlastní přiblížení).
  azBudeMapa(function () {
    setTimeout(function () { map.invalidateSize(); if (!deepLinked) fitAllCZ(); }, 300);
  });
  bootDobehl = true;
  /* A TEPRVE TEĎ MAPOVÁ KNIHOVNA — výpis je vykreslený a data dole.
     Když je mapa vidět, řeklo se o ni už v mapovém bloku a tohle je
     prázdné volání (chciMapu() si to pamatuje). */
  chciMapu();
  /* Příznak pro zkoušky. Stojí tady, a ne jen v postavMapu(), kvůli
     případu, kdy mapa vznikla JEŠTĚ BĚHEM boot(): tam se dohánění
     přeskakuje (zbytek boot() to udělá sám), takže hotová je teprve
     teď. Kdyby se nastavoval dřív, zkouška by se na mapu podívala
     uprostřed stavby. */
  if (map) { try { window.PK_MAPA_HOTOVA = true; } catch (e) {} }
  }

  /* ---------- Načtení reálných dat s bezpečnou zálohou ---------- */
  // Výchozí cache (ne 'no-store') — aby fungoval <link rel=preload> a vracející
  // se návštěvník nestahoval data znovu. Čerstvost řeší ETag při novém nasazení.
  /* „no-cache" = použij kopii z prohlížeče, ale VŽDYCKY se serveru zeptej,
     jestli pořád platí. Bez toho si telefon nechá data/opportunities.json
     klidně deset minut (GitHub Pages je tak posílá) a člověk kouká na včerejší
     pozemky i po opravě. „no-store" by soubor stahoval celý pokaždé znovu;
     takhle při shodě přijde jen prázdná odpověď „nezměnilo se". */
  function loadJSON(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  /* ÚVOD STAHUJE ŘEZ BEZ ADRES INZERÁTŮ (data/mapa.json). Je to týž
     soubor jako data/opportunities.json bez jediného pole `url`, které
     tahle stránka k ničemu nepoužívá — 58,6 místo 77,3 kB přes drát,
     tedy o čtvrtinu méně. Vyrábí ho scripts/generate-data-rezy.mjs.
     Kdyby ten soubor na serveru nebyl (špatné nasazení), vezme se celek:
     stránka pak jen stáhne o 18,7 kB víc, místo aby skončila
     v nouzovém režimu se čtrnácti záložními nabídkami. */
  function nabidkyProUvod() {
    return loadJSON('data/mapa.json').then(function (j) {
      if (j && (Array.isArray(j) ? j.length : (j.opportunities || []).length)) return j;
      return loadJSON('data/opportunities.json');
    });
  }  /* ZLEVNĚNÍ SE STAHUJE SOUBĚŽNĚ, ne po. Kdyby se čekalo až na hotová
     data, odznak by na kartách doskočil později a výpis by poskočil.
     ŽE TO NIC NESTOJÍ, JE ZMĚŘENÉ, ne odhadnuté. Na pomalé 4G (1,6 Mb/s,
     150 ms RTT) a čtyřnásobně zpomaleném procesoru skončil ve všech pěti
     bězích požadavek na zlevneni.json (7 kB) asi 900 ms PŘED
     opportunities.json (635 kB) — 7 505 vs 8 441 ms. Promise.all tedy
     čeká na velký soubor a na tenhle vůbec. Měřilo se to uvnitř jednoho
     načtení schválně: porovnání mediánů mezi běhy ukazovalo +589 ms,
     což byl rozptyl mezi běhy, a málem jsem podle toho opravoval něco,
     co není rozbité.
     Když soubor chybí, nic se nestane — karty se vrátí k tomu, co ví
     z posledního běhu robota (cena_drive). */
  /* ŽIVÉ INZERÁTY NESMÍ DRŽET CELÝ VÝPIS.
     ------------------------------------------------------------------
     Dotaz do databáze na inzeráty od majitelů stál v téhle řadě jako
     všechno ostatní, jenže na rozdíl od souborů z našeho serveru jde
     na cizí službu — a ta má na bezplatném tarifu studený start.
     Dokud neodpověděla, neukázala se ANI JEDNA z 1 930 nabídek, které
     už dávno ležely v prohlížeči.

     Naměřeno (telefon 390 px, slabá linka 1,6 Mb/s, procesor ×4):

       databáze odpoví hned  …  první nabídka za  4 264 ms
       databáze mlčí  5 s    …  první nabídka za  9 187 ms
       databáze mlčí 20 s    …  první nabídka za 23 686 ms
       databáze mlčí vůbec   …  první nabídka NIKDY

     Poslední řádek je ta vada: fetch bez stropu nikdy neskončí, takže
     výpis zůstal navždy u šedých obdélníků. A nebyla to teorie —
     přesně tohle hlásil majitel webu jako „stránka je extrémně pomalá
     a dlouho se načítá".

     Čeká se proto nejvýš ZIVE_STROP. Co nestihne, to se nepočká:
     1 930 nabídek ze statického souboru je ten web, inzeráty od
     majitelů jsou přídavek. Že se vynechaly, si drží příznak níž —
     hlídá ho scripts/test-zive-strop.mjs.

     LHŮTA JE STEJNÁ JAKO NA STRÁNCE POZEMKU (2 500 ms, ziveInzeraty()
     v js/pozemek.js). Tam tahle oprava vznikla dřív a tady chyběla —
     dvě různá čísla pro tutéž otázku by se rozešla jako všechno
     zdvojené.

     V ČEM JE STRÁNKA POZEMKU DÁL: ta se z pozdní odpovědi ještě
     PŘEKRESLÍ, kdežto tady se zahodí. Je to vědomý dluh, ne přehlédnutí:
     celá mapa i výpis běží uvnitř boot(), který dostane data jednou
     a dvakrát se zavolat nedá (postavil by mapu znovu). Doplnit to
     znamená vyvést z boot() přípojku na dodatečné nabídky — zapsáno
     v docs/co-chybi.md. Dnes to nikoho nepálí: inzerátů od majitelů
     je v datech nula. */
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
        /* Příznak pro zkoušku. Do konzole se nic nepíše schválně:
           scripts/test-konzole.mjs hlídá, že návštěvník čistou konzoli
           má, a pomalá cizí služba není chyba našeho webu. */
        try { window.PK_ZIVE_VYNECHANA = true; } catch (e) {}
      }
      var arr = Array.isArray(j) ? j : (j && j.opportunities);
      /* Když se skutečná data nenačtou, web se do téhle chvíle beze slova
       * přepnul na čtrnáct záložních nabídek a tvářil se, že to je celá
       * republika — v úvodu svítilo „14 pozemků". To je horší než hlásit
       * chybu: člověk si odnese, že u nás nic není, a už se nevrátí.
       * Záloha zůstává (prázdná mapa je taky k ničemu), ale MUSÍ to být
       * vidět. */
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
      /* INZERÁTY OD LIDÍ CHODÍ DVĚMA CESTAMI A OBĚ VEDOU PŘES TÝŽ PŘEVODNÍK.
         ----------------------------------------------------------------
         1) ŽIVĚ z RPC public_listings() při načtení stránky. Má strop
            2,5 s (ZIVE_STROP výš): na pomalé mobilní síti se nestihne.
         2) ZE STATICKÉHO data/user-listings.json, které v noci obnoví
            scripts/stahni-inzeraty.mjs.

         Dřív byla druhá cesta mrtvá — soubor ležel prázdný od 14. 10. —
         a navíc si skládala nabídku SAMA (jen `u.type = 'majitel'`),
         zatímco živá cesta šla přes PKCisteni.majitele(). Dvě různá
         skládání téhož znamenají, že se na pomalém připojení ukázalo
         něco jiného než na rychlém: statická cesta neznala fotky,
         vybavení, sítě ani přístup, protože ty umí dosadit jen
         převodník. Teď jdou obě cesty přes něj.

         OBOJÍ SE PŘIDÁ A DUPLICITY SE NEŘEŠÍ TADY. Napoprvé jsem sem
         napsal vlastní odstraňovač podle `_lid` — a sabotáž ukázala, že
         je k ničemu: zahodit ho nic nerozbilo. Duplicity totiž už
         odstraňuje boot() přes PKHlidani.bezDuplicit(), a to schválně
         na JEDNOM místě, protože se musí počítat stejně na mapě i
         v hlídání (dokud to byly dvě kopie, mapa hlásila 1 940 pozemků
         a hlídání 1 953). Druhý odstraňovač by byl přesně ta třetí
         kopie. Když tedy živá cesta dojede a nese týž inzerát jako
         soubor, přidá se dvakrát a bezDuplicit ho srovná na jeden. */
      var users = Array.isArray(ul) ? ul : (ul && ul.listings);
      PKCisteni.majitele(live).forEach(function (d) { base.push(d); });
      PKCisteni.majitele(users || []).forEach(function (d) { base.push(d); });

      /* BEZPEČNOST — jedna branka pro VŠECHNA data. Bydlela tady, a tím jen
         pro tuhle mapu; stránka pozemku, hlídání ani Můj inzerát ji neměly.
         Teď je to js/cisteni.js a používají ji všichni. Chybí-li ten soubor,
         tohle spadne — schválně: raději prázdná stránka, kterou si zkoušky
         hned všimnou, než nevyčištěná data podstrčená návštěvníkům. */
      base = PKCisteni.pozemky(base);
      /* HISTORIE CENY K NABÍDKÁM. Klíč je tentýž pkey jako všude jinde
         (bez ceny), takže se sleva nepřipíchne k jiné nabídce — a nedá
         se splést s klíčem SE cenou, kterým se odkazuje na stránky.
         Dosazuje se až po vyčištění: duplicity už jsou pryč, takže se
         nepracuje nadarmo. */
      if (zl && zl.nabidky) {
        var _h = 0;
        base.forEach(function (d) {
          /* PODLE KLÍČE POZEMKU, ne nabídky: úvodní stránka stahuje řez
             bez adres inzerátů (nabidkyProUvod výš) a klíč archivu
             adresu nese. data/zlevneni.json je od 20. 10. klíčovaný
             týmž klíčem, pod kterým si lidé pozemky ukládají. */
          var h = zl.nabidky[window.PKKlic.klicPozemku(d)];
          if (h && h.length > 1) { d.h = h; _h++; }
        });
        if (window.PK_DEBUG) console.log('historie ceny: ' + _h);
      }
      boot(base, kraje || null, j && j.updated, j && j.updated_at, j && j.sources, (j && j.chyba) || null);
    });
})();
