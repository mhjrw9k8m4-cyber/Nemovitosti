/* Samostatná stránka inzerátu pozemku (pozemek.html).
   Načte data, najde pozemek podle ?p=<klíč>&ll=<lat>,<lng> a vykreslí detail.
   Pomocné funkce jsou záměrně zrcadlené z js/main.js, aby stránka fungovala
   nezávisle na mapové aplikaci. */
(function (global) {
  'use strict';

  /* Barva kategorie má JEDEN zdroj, a tím je CSS. Dřív byla opsaná tady,
     znovu v pozemek.js a potřetí v pravidlech stylu — a když se paleta
     měnila, mapa a karty si u téhož pozemku přestaly odpovídat. Tady se
     tedy jen přečte proměnná ze stylu; hodnota v kódu je záloha pro případ,
     že by styl ještě nebyl načtený. Hlídá to scripts/test-barvy.mjs. */
  function tokenBarva(nazev, zaloha) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(nazev).trim();
      return v || zaloha;
    } catch (e) { return zaloha; }
  }
  var TYPE = {
    sale:    { label: 'Na prodej',    color: tokenBarva('--c-sale', '#4361B8'), link: { label: 'Nabídka SPÚ',          url: 'https://spu.gov.cz/nabidky' } },
    drazba:  { label: 'Dražba',       color: tokenBarva('--c-drazba', '#CC6B33'), link: { label: 'Dražební portál',     url: 'https://www.portaldrazeb.cz/' } },
    exekuce: { label: 'Exekuce',      color: tokenBarva('--c-exekuce', '#8C2F1E'), link: { label: 'Ověřit v katastru', url: 'https://www.ikatastr.cz/' } },
    obec:    { label: 'Obecní záměr', color: tokenBarva('--c-obec', '#12AEBE'), link: { label: 'Úřední deska obce',    url: 'https://www.uredni-deska.cz/' } },
    majitel: { label: 'Přímo od majitele',  color: tokenBarva('--c-majitel', '#8B4FE0'), link: { label: 'Ověřit v katastru',    url: 'https://www.ikatastr.cz/' } }
  };

  /* CO ZNAMENÁ POLE `pz` — JEDNOU VĚTOU POD MAPOU.
     'u' = bod na ulici, kterou inzerát uvedl; 'o' = střed obce.
     Chybí = souřadnice poslal sám zdroj (dražby, ÚZSVM), a tam se
     nepíše nic. Text se drží tady, u ostatních popisků stránky, ne
     u mapy: je to řeč webu, ne nastavení mapy. */
  var PRESNOST_TEXT = {
    u: 'Bod je na uvedené ulici, ne na konkrétním domě či parcele — přesnou polohu inzerát neuvádí.',
    o: 'Bod je uprostřed obce, ne na nemovitosti — inzerát uvádí jen obec, přesnou polohu ne.',
  };

  function fmt(n) { return (n == null ? '' : n.toString()).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function hasArea(d) { return typeof d.area === 'number' && d.area > 0; }
  function areaTxt(d) { return hasArea(d) ? fmt(d.area) + '\u00a0m²' : 'neuvedena'; }
  function hasParcel(d) { return d.parcel && d.parcel !== '—' && d.parcel !== ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* Dvě podoby jedné ikony u zvětšení mapy: rohy mířící ven znamenají
     „na celou obrazovku", rohy dovnitř „zpátky do stránky". Jsou to
     jména ze sady (scripts/ikony.mjs), ne opisy cest — vykreslení si
     bere první, přepínač obě. */
  var IK_VEN = '#i-cela-obrazovka';
  var IK_DOVNITR = '#i-zmensit';

  /* Rozřazení druhů je v js/ceny.js — visí na něm cenový model, takže
     tady (ani v mapě) nesmí být vlastní kopie. Byly tři a stačilo by
     doplnit druh do jedné z nich; web by pak na stránce pozemku psal
     jiný druh, než podle kterého se počítá obvyklá cena. */
  function druhGroup(s) {
    return (window.PK_CENY && window.PK_CENY.druhGroup) ? window.PK_CENY.druhGroup(s) : 'Jiný pozemek';
  }

  /* Termíny dražeb — společné s mapou, viz js/terminy.js. Dřív tu byla
     doslovná kopie z js/main.js; dvě kopie téhož výpočtu se v tomhle
     projektu už jednou rozešly a je to chyba, kterou nikdo nevidí. */
  /* IKONY DO DLAŽDIC S KLÍČOVÝMI ÚDAJI.
     Kreslené tahem, 1,8 px, currentColor — stejná rodina jako ikony
     jinde na webu (.ic v css/styles.css). Jsou to OZDOBNÉ značky, ne
     informace: co dlaždice říká, stojí v ní slovem, takže jdou ven
     z přístupného stromu (aria-hidden). Kdo je nevidí, nepřijde o nic. */
  var IKONY = {
    plocha: '<svg class="ik" viewBox="0 0 24 24"><use href="#i-vymera"/></svg>',
    cena: '<svg class="ik" viewBox="0 0 24 24"><use href="#i-cena"/></svg>',
    druh: '<svg class="ik" viewBox="0 0 24 24"><use href="#i-druh"/></svg>',
    kalendar: '<svg class="ik" viewBox="0 0 24 24"><use href="#i-kalendar"/></svg>',
    podil: '<svg class="ik" viewBox="0 0 24 24"><use href="#i-podil"/></svg>',
  };
  var T = window.PK_TERMINY;
  function daysUntil(extra) { return T.daysUntil(extra); }
  function countdownText(days) { return T.countdownText(days); }
  function countdownClass(days) { return T.countdownClass(days); }
  function zdrojText(extra) { return T.zdrojText(extra); }
  /* Text jen pro odečítač obrazovky: odkaz vede pryč z webu a otevře se
     v novém okně. Vidící to pozná podle šikmé šipky (viz CSS). */
  var VEN = '<span class="visually-hidden"> — otevře se v novém okně mimo Parcelku</span>';

  /* Krátký klíč (obec, parcela, okres) tady BÝVAL a nezůstal schválně.
     Nerozlišoval pozemky (ve 310 případech padlo víc pozemků na jeden)
     a přitom se jmenoval pkey stejně jako ten úplný v js/main.js, takže
     se jím omylem hledal pozemek podle adresy i ukládaly oblíbené.
     Identita pozemku je pkeyPlny() o pár řádků níž — jedna, a tatáž
     jako na mapě. */
  /* Název vlastní stránky pozemku. Tentýž výpočet dělá generátor v Node —
     kdyby se rozešly, odkazovalo by se na neexistující soubor.

     RUČNÍ TABULKA DIAKRITIKY TU BYLA A ROZEŠLA SE. Do 8. 11. stálo
     tady patnáct českých písmen vypsaných rukou
     (á č ď é ě í ň ó ř š ť ú ů ý ž), kdežto Node v scripts/text.mjs
     odjakživa rozkládá písmo na znak a znaménko (NFD) a znaménko
     škrtá. Na češtině to vyšlo nastejno, na čemkoli jiném ne:

       „Fügnerova"  →  Node f-u-gnerova → „fugnerova"
                       prohlížeč ü nezná → „f-gnerova"

     Prohlížeč tedy skládal adresu souboru, který na webu NENÍ, a kdo
     na tu kartu klikl, dostal 404. Jindřich Fügner má ulici
     v desítkách měst; našlo se to teprve s domy a byty z Bezrealitek,
     protože mezi 2 000 pozemky žádné takové jméno nebylo.
     Vypsat písmena znamená vypsat JEN TA, NA KTERÁ SI VZPOMENU —
     a cizí jméno v ulici je přesně ten případ, na který si nikdo
     nevzpomene. Rozklad na znaménka žádný seznam nepotřebuje
     a `normalize` umí každý prohlížeč od roku 2015 (Safari 10).
     Že se ty dva výpočty nerozejdou, měří
     scripts/test-stranky-pozemku.mjs — ten tuhle vadu taky našel. */
  function pkSlug(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  /* Klíč pozemku počítá js/klic.js — jedno místo pro celý web. Byl tu
     opsaný podruhé a dvě kopie téhož výpočtu se rozejdou; tady by se to
     projevilo tím, že by stránka odkazovala na soubor, který neexistuje. */
  var pkeyPlny = window.PKKlic.pkey;
  function souborPozemku(d) {
    return 'pozemek-' + pkSlug(d.okres) + '-' + pkSlug(d.place) + '-' + window.PKKlic.otisk(pkeyPlny(d)) + '.html';
  }
  /* ČTVRŤ U VELKÝCH MĚST. U velkých měst uvádí zdroj jen celou obec
     („Praha" = 496 km²), takže je ten řádek k ničemu. Robot k ní
     dopočítá čtvrť ze souřadnic (pole `cast`, viz
     scripts/fetch-opportunities.mjs). Do `place` se nesahá: je v klíči
     pozemku, a s ním v uložených oblíbených i ve sdílených adresách.
     Stejný výpočet má i mapa (js/main.js) — že se ty dva nerozejdou,
     hlídá scripts/test-ctvrt.mjs. */
  /* Titul se předává, nebere se z dokumentu: funkci vytahuje
     a pouští scripts/test-ctvrt.mjs mimo prohlížeč (porovnává ji
     s touž funkcí v js/main.js) a sáhnutí po #pz-titul-data by ji tam
     shodilo. Bez titulu se chová jako dřív — a tak se chová i kopie
     na mapě, kde žádný nadpis s okresem není. */
  function mistoRadek(d, titul) {
    /* OKRES JEN JEDNOU. Nadpis stránky nese u 1 433 z 1 944 nabídek
       i okres — rozlišení shodných titulků ho tam přidá, aby se dvě
       stejně velké parcely v „Chlumu" daly rozeznat. Řádek pod ním ho
       pak psal podruhé: „… — Luhačovice, okres Zlín" a hned pod tím
       „okres Zlín". Čtvrť (d.cast) tam ale pořád patří, ta v nadpisu
       není. */
    var vNadpisu = !!d.okres && String(titul || '').indexOf(', okres ' + d.okres) >= 0;
    var okr = (d.okres && !vNadpisu) ? 'okres ' + esc(d.okres) : '';
    if (d.cast) return esc(d.cast) + (okr ? ' · ' + okr : '');
    /* Když je „místo" totéž co okres (zdroj nic bližšího neuvedl),
       stálo na kartě „Brno-venkov" a hned pod tím „okres Brno-venkov".
       Dvakrát totéž, a to druhé navíc tvrdí, že jde o obec. Radši nic:
       název je vidět v nadpisu o řádek výš. Když ale čtvrť známe,
       řádek smysl má — proto se tahle výjimka řeší až za ní. */
    if (d.place && d.okres && String(d.place).trim() === String(d.okres).trim()) return '';
    return okr;
  }
  /* JAK DALEKO DO MĚSTA. Nepočítá se tady: hotovou větu vepsal do
     stránky generátor (js/okruh.js → #pz-okoli-data), takže ji stránka
     ukazuje i bez JavaScriptu a oba výpisy nemůžou říct nic jiného. */
  /* DALŠÍ POZEMKY V TÉŽE OBCI. Věta i adresa přicházejí hotové ze
     generátoru (ostrůvek #pz-obec-data), stejně jako vzdálenosti: číslo
     v té větě je slib a smí ho skládat jen jedno místo. Přes ostrůvek
     jde čistý text, značky se stavějí tady a přes esc(). */
  function vObciHtml() {
    var el = document.getElementById('pz-obec-data');
    if (!el) return '';
    var o = null;
    try { o = JSON.parse(el.textContent || 'null'); } catch (e) { return ''; }
    if (!o || typeof o.text !== 'string' || typeof o.url !== 'string') return '';
    return '<a href="' + esc(o.url) + '">' + esc(o.text) + '</a>';
  }
  /* VÍC POZEMKŮ NA JEDNOM MÍSTĚ. Věta i čísla přicházejí hotové ze
     generátoru (ostrůvek #pz-blok-data) — stejně jako u obce a dálek:
     číslo v té větě je slib a smí ho skládat jen jedno místo
     (scripts/bloky.mjs → scripts/generate-parcel-pages.mjs). Přes
     ostrůvek jde čistý text, značky se stavějí tady a přes esc(). */
  function blokHtml() {
    var el = document.getElementById('pz-blok-data');
    if (!el) return '';
    var o = null;
    try { o = JSON.parse(el.textContent || 'null'); } catch (e) { return ''; }
    if (!o || typeof o.text !== 'string' || !(o.pocet > 2)) return '';
    return '<div class="pz-blok">'
      + '<b>Nekupujete jen tuhle parcelu.</b> '
      + esc(o.text)
      + ' <span class="pz-blok-pozn">Jsou to vzdušné čáry mezi nabídkami, ne hranice parcel — '
      + 'a každou může prodávat někdo jiný. Na mapě je uvidíte pohromadě.</span>'
      + '</div>';
  }
  function dalkyText() {
    var el = document.getElementById('pz-okoli-data');
    if (!el) return '';
    try { var t = JSON.parse(el.textContent || '""'); return typeof t === 'string' ? t : ''; }
    catch (e) { return ''; }
  }
  function katastrUrl(d) { return 'https://ikatastr.cz/#zoom=18&lat=' + d.lat + '&lon=' + d.lng + '&info=' + d.lat + ',' + d.lng; }
  function mapyUrl(d) { return 'https://mapy.cz/zakladni?x=' + d.lng + '&y=' + d.lat + '&z=18&source=coor&id=' + d.lng + ',' + d.lat; }
  var SPU_OFFERS = 'https://spu.gov.cz/nabidky/prehled-cela-cr';
  function isSPU(d) { return d.type === 'sale' && !d.url && /SPÚ|státní půd/i.test(d.extra || ''); }
  function isDeepLink(url) {
    try { var u = new URL(url); return (u.pathname && u.pathname.replace(/\/+$/, '').length > 1) || !!u.search; }
    catch (e) { return false; }
  }
  function sourceLink(d) {
    if (d.url) {
      if (isDeepLink(d.url)) return { url: d.url, label: d.type === 'sale' ? 'Inzerát' : 'K dražbě' };
      return { url: d.url, label: d.type === 'sale' ? 'Web prodejce' : 'Dražební portál' };
    }
    if (isSPU(d)) return { url: SPU_OFFERS, label: 'Nabídka SPÚ' };
    /* Exekuce bez odkazu na zdroj mířila do insolvenčního rejstříku. To je
       ale jiné řízení: insolvence je úpadek dlužníka, exekuce vymáhání
       jednotlivého dluhu — v ISIR se exekuce na pozemku nedohledá. Vlastní
       rádce (exekuce-pozemku.html) přitom říká správně, že exekuční poznámku
       a zástavní právo ukáže list vlastnictví a katastr je „vždy zdroj
       pravdy". Posíláme tedy na katastr, přímo na tu parcelu. */
    if (d.type === 'exekuce' && typeof d.lat === 'number' && typeof d.lng === 'number') {
      return { url: katastrUrl(d), label: 'Ověřit v katastru' };
    }
    return { url: TYPE[d.type].link.url, label: TYPE[d.type].link.label };
  }

  /* Rádce „Co byste měli vědět" je společný s druhou půlkou webu —
   * js/radce.js. Mapa i stránka pozemku ho tu měly každá po svém, takže
   * stačilo změnit jednu z nich a u téhož pozemku by si protiřečily.
   * Přesně to se stalo u cenového srovnání; podruhé to dělat nebudu. */
  function goodToKnowHtml(d) {
    if (!window.PK_RADCE) return '';
    return window.PK_RADCE.html(d, MODEL);
  }

  // Cenový model je společný s mapou (js/ceny.js) — dřív tu byla vlastní
  // kopie výpočtu a rozešla se: stránka pozemku hlásila „Výhodná cena"
  // i u nabídek, které mapa už odmítala jako nevěrohodné.
  var MODEL = null;
  /* Jak přesný je cenový model podle druhu — naměřený medián chyby, který
     veze s sebou řez dat (scripts/generate-data-rezy.mjs). Drží se stranou
     od DATA proto, že model se staví i z plných dat, kde řez není; když
     se nezměří, u čísla se prostě nenapíše rozmezí. */
  /* Stránka si přesnost nese s sebou (window.PK_POZEMEK.ch) — to je
     jediná cesta, která platí vždycky. Řez okresu ji veze taky, jenže
     na něj se nemusí dojít: u nabídky se živými inzeráty nebo bez řezu
     se sáhne po plných datech a ta ji nenesou. */
  var PRESNOST = null;
  function buildIndex(DATA) {
    /* OSTRŮVEK SE ČTE AŽ TEĎ, ne při načtení souboru. Změřeno 22. 10.:
       při čtení v těle modulu byl `window.PK_POZEMEK` u šesti stránek
       z osmnácti ještě prázdný (pořadí skriptů), takže se model postavil
       bez naměřené přesnosti — a věta o tom, jak daleko odhad mine, se
       na nich neukázala. Na dvanácti ostatních to vyšlo jen proto, že
       tam přesnost mezitím dorazila z řezu okresu.
       Přednost má řez: nese tytéž hodnoty a platí i pro šablonu bez
       ostrůvku. */
    if (!PRESNOST && window.PK_POZEMEK && window.PK_POZEMEK.ch) PRESNOST = window.PK_POZEMEK.ch;
    MODEL = (window.PK_CENY && window.PK_CENY.postav) ? window.PK_CENY.postav(DATA, null, PRESNOST) : null;
  }
  // (Tmavá varianta verdiktu tu bývala jako priceBarHtml — na téhle stránce
  //  se nikdy nevykreslovala, používá se světlá pzVerdictHtml níž. Smazáno.)

  // Odhad obvyklé ceny v okolí. Ukazuje se jen tam, kde má co říct — tedy
  // když je cena aspoň o 15 % pod obvyklou hladinou. Kdyby se vypisoval
  // vždycky, byla by to u poloviny nabídek jen další řádka s číslem.
  function odhadHtml(d) {
    // Tentýž blok jako v okně na mapě (js/ceny.js) — jen s delším koncem,
    // na stránce pozemku je na vysvětlení místo.
    return window.PK_CENY.blokOdhadu(MODEL, d, { fmt: fmt, esc: esc, trida: ' pz-odhad', dlouhy: true });
  }


  // Přibližný tvar parcely (pro záložní plán, když se nenačte satelit)
  /* polyFor a planSvg (vymyšlený obrys parcely a záložní „plán") jsou
     pryč — nic je nevolalo a kreslit čáru, kterou si lze splést s hranicí
     pozemku, tenhle web nechce; viz js/snimek.js a js/main.js. */
  /* Velký snímek nahoře. Skládání dlaždic a obrys rozsahu dělá js/snimek.js —
     tentýž kód používá i náhled na kartě, aby se ty dva obrázky nerozešly. */
  /* „ostatní plocha" → „Ostatní plocha". Jen první písmeno: zbytek
     může nést vlastní jméno („orná půda v k. ú. …") a velké písmeno
     uprostřed by bylo horší než malé na začátku. */
  function velkeNaZacatku(t) {
    var s = String(t == null ? '' : t);
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  /* OVLÁDÁNÍ GALERIE. Listování samo dělá prohlížeč (scroll-snap),
     tenhle kód jen (1) posouvá o jednu fotku při klepnutí na šipku,
     (2) drží tečky a počítadlo na té fotce, která je právě vidět, a
     (3) schovává šipku na kraji, aby nenabízela, co nejde.
     Když se skript nenačte, galerie listuje prstem dál — šipky jsou
     navíc, ne místo. Proto se staví z JS až po vykreslení. */
  function zapojGalerii(host) {
    var g = host.querySelector('.pz-gallery');
    if (!g) return;
    var fotek = g.querySelectorAll('.pz-shot').length;
    if (fotek < 2) return;
    var vlevo = host.querySelector('.pzg-vlevo');
    var vpravo = host.querySelector('.pzg-vpravo');
    var tecky = host.querySelectorAll('.pzg-tecka');
    var ted = host.querySelector('.pzg-ted');
    function kolikata() {
      var sir = g.clientWidth || 1;
      /* NA KONCI JE POSLEDNÍ FOTKA, I KDYŽ MATEMATIKA ŘÍKÁ JINAK.
         Počítadlo dělilo posun šířkou okna — jenže galerie má po
         stranách odsazení, takže na úplném konci je posun o kousek
         menší než (počet − 1) × šířka a zaokrouhlení spadlo o jedna
         níž. Na dvanácti fotkách pak poslední hlásila „11 / 12"
         a nešlo se dostat na dvanáctku. Když je posuvník doražený
         doprava, je to poslední fotka, a nic se nepočítá. */
      var konec = g.scrollWidth - g.clientWidth;
      /* Tolerance není kosmetika: šířky jsou zlomkové, takže doraz
         bývá o pár pixelů jinde, než kolik vyjde z výpočtu (naměřeno
         4 px na 658px okně). Dva procenta šířky jsou pořád kus
         poslední fotky, ne té předchozí. */
      if (konec > 0 && g.scrollLeft >= konec - Math.max(4, sir * 0.02)) return fotek - 1;
      return Math.max(0, Math.min(fotek - 1, Math.round(g.scrollLeft / sir)));
    }
    function obnov() {
      var i = kolikata();
      if (ted) ted.textContent = String(i + 1);
      for (var k = 0; k < tecky.length; k++) tecky[k].classList.toggle('je', k === i);
      /* OBĚ ŠIPKY JSOU VIDĚT POŘÁD (26. 12.). Dřív se ta krajní
         schovávala — na první fotce šlo jet jen doprava. Majitel:
         „proč nejde jezdit na obě strany a jde jet jen na jednu
         stranu, vypadá to divně." Měl pravdu i opticky: fotka
         s jednou šipkou je nesouměrná a vypadá jako rozbitá. Galerie
         se proto zacyklila (za poslední fotkou je zase první) a obě
         šipky zůstávají. Počítadlo „3 / 9" pořád říká, kde člověk je,
         takže se nikdo neztratí. */
    }
    function skoc(kam) {
      var sir = g.clientWidth || 1;
      var i = ((kolikata() + kam) % fotek + fotek) % fotek;
      /* Poslední fotka: doraz, ne výpočet — ze stejného důvodu jako
         v kolikata(). Jinak by na ní zbyl proužek té předchozí. */
      if (i === fotek - 1) { g.scrollTo({ left: g.scrollWidth }); return; }
      /* BEZ `behavior` — plynulost zadává stylopis (`.pz-gallery`
         scroll-behavior v css/styles.css) a tam se taky vypíná při
         „omezeném pohybu". Ze skriptu by to tu volbu přebilo. */
      g.scrollTo({ left: i * sir });
    }
    if (vlevo) vlevo.addEventListener('click', function () { skoc(-1); });
    if (vpravo) vpravo.addEventListener('click', function () { skoc(1); });
    /* Klávesnice: galerie je zaostřitelná (tabindex), tak ať na šipky
       slyší i ten, kdo myš nepoužívá. */
    g.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { skoc(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { skoc(1); e.preventDefault(); }
    });
    var ceka = 0;
    g.addEventListener('scroll', function () {
      if (ceka) return;
      ceka = requestAnimationFrame(function () { ceka = 0; obnov(); });
    }, { passive: true });
    window.addEventListener('resize', obnov);
    obnov();
  }

  function heroLayers(d) {
    var col = TYPE[d.type].color;
    /* FOTKY → listovací galerie (swipe na mobilu).
       Dvě cesty, jak se k fotce dostat, a nemíchají se:
       · `d.photos` je od majitele, z našeho úložiště — tvar adresy
         hlídá PKCisteni, protože ji píše cizí člověk;
       · PK_FOTKA.url(d) je fotka inzerátu z Bezrealitek (§470). Tam
         se adresa SKLÁDÁ z pevné předpony a názvu souboru, který prošel
         kontrolou v js/fotka.js — není co čistit, protože nic z adresy
         nepřišlo volně od uživatele. */
    var PF = global.PK_FOTKA;
    var zInzeratu = (PF && PF.urls) ? PF.urls(d) : ((PF && PF.url && PF.url(d)) ? [PF.url(d)] : []);
    var fotky = (d.photos && d.photos.length) ? d.photos : zInzeratu;
    if (fotky.length) {
      var shots = fotky.map(function (p, i) {
        /* esc() i na adresu: do atributu se dosud vypisovala tak, jak
           přišla. Dokud fotky chodily jen ze statických dat, kde žádné
           nejsou, nebylo to kde vyzkoušet — jenže handoff z mapy je teď
           nese, a uvozovka v adrese by z atributu utekla. Tvar adresy
           navíc hlídá PKCisteni (jen https adresa našeho úložiště);
           tohle je druhá pojistka, ne první. */
        return '<img class="pz-shot" src="' + esc(p) + '" alt="Fotka nemovitosti ' + (i + 1) + '" loading="' + (i === 0 ? 'eager' : 'lazy') + '" decoding="async">';
      }).join('');
      /* ŽE SE FOTKY DAJÍ PŘETÁČET, MUSÍ BÝT VIDĚT.
         Galerie listovala odjakživa (scroll-snap, prst doleva), ale
         na obrazovce po ní nebyla ani stopa — jen početkač „9" v rohu,
         který vypadá jako štítek, ne jako ovládání. Majitel 23. 12.:
         „měl by být button na přepínání fotek a aby bylo jasné, že tam
         člověk ty fotky může přetačovat". Přibývá tedy trojí znamení:
         dvě šipky, řada teček a počítadlo, které už říká „1 / 9", ne
         jen „9". Listuje se dál i prstem — šipky jsou navíc, ne místo. */
      var teckyHtml = '';
      /* Nad deset fotek už tečky nejsou řada, ale čárkovaný proužek:
         na 390px displeji by jich bylo půl pixelu širokých. Tam nese
         polohu samo počítadlo. */
      if (fotky.length > 1 && fotky.length <= 10) {
        teckyHtml = '<span class="pzg-tecky" aria-hidden="true">'
          + fotky.map(function (x, i) { return '<i class="pzg-tecka' + (i === 0 ? ' je' : '') + '"></i>'; }).join('')
          + '</span>';
      }
      var sipky = fotky.length > 1
        ? '<button type="button" class="pzg-sip pzg-vlevo" aria-label="Předchozí fotka">'
          + '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg></button>'
          + '<button type="button" class="pzg-sip pzg-vpravo" aria-label="Další fotka">'
          + '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></button>'
        : '';
      var cnt = fotky.length > 1
        ? '<span class="opp-count pzg-pocet">' + GALLERY_SVG
          + '<b class="pzg-ted">1</b> / ' + fotky.length + '</span>'
        : '';
      /* TVAR PRO NULU: `n < 5` by ji poslalo do „fotky" (nula fotek
         není „0 fotky"). Hlídá to scripts/test-mnozstvi.mjs. */
      var plFotka = fotky.length === 1 ? ' fotka'
        : (fotky.length >= 2 && fotky.length <= 4 ? ' fotky' : ' fotek');
      return '<div class="pz-gallery" tabindex="0" role="group" aria-label="Fotky nemovitosti, '
        + fotky.length + plFotka + '">'
        + shots + '</div>' +
        '<span class="opp-mgrad"></span>' + sipky + teckyHtml +
        '<span class="opp-badge ' + d.type + '">' + esc(TYPE[d.type].label) + '</span>' + cnt;
    }
    var S = global.PK_SNIMEK;
    return S.html(d, { sirka: 384, vyska: 256, barva: col, id: 'hero' }) +
      '<span class="opp-mgrad"></span>' +
      '<span class="opp-badge ' + d.type + '">' + esc(TYPE[d.type].label) + '</span>' +
      /* MODUL KATEGORIÍ SE BERE Z GLOBÁLU, NE Z `KAT`. Napsal jsem tu
         nejdřív `S.popis(d, KAT)` — jenže `KAT` je deklarované až
         v jiné funkci o dva tisíce řádků níž, takže tahle řádka
         sahala po proměnné, která tu není. V prohlížeči z toho byla
         `ReferenceError: KAT is not defined` a shodila celé
         vykreslení náhledu. Chytil to test-mapa („stránka neshodila
         žádnou chybu"), ne čtení kódu. */
      S.popis(d, global.PKKategorie);
  }

  // Oblíbené (sdílené s hlavní aplikací přes stejný localStorage klíč)
  var FAV_KEY = 'pk_fav_v1';
  function favs() { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } }
  /* ULOŽENÉ POZEMKY: klíč musí být tentýž jako na mapě (js/main.js),
     protože obojí zapisuje do TÉHOŽ úložiště (pk_fav_v1). Tady se dlouho
     bral krátký pkey (obec, parcela, okres) — ten ale nestačí ani na
     rozlišení pozemků: v datech má 1 957 pozemků jen 1 265 různých
     krátkých klíčů a ve 310 případech padne víc pozemků na jeden.
     „Úštěk|—|Litoměřice" jsou čtyři různé pozemky za 13 500, 140 000,
     385 000 a 269 000 Kč — uložením jednoho se označily všechny čtyři.
     A protože mapa ukládá klíč se souřadnicemi, pozemek uložený na mapě
     se tady netvářil jako uložený a šel do seznamu podruhé.
     pkeyPlny() přidává souřadnice a je to týž výpočet jako v main.js;
     kolizí je 21 místo 310. Že se ty dvě poloviny nerozejdou, hlídá
     scripts/test-mapa-pozemku.mjs. */
  /* A POŘÁD TO NEBYLO DOST. S pkeyPlny zbylo 26 klíčů, pod kterými leží
     59 různých nabídek — v Jirnech pět stavebních parcel za 6,6 až 11,2
     milionu. Uložení jedné označilo všech pět. Klíč je proto
     PKKlic.klicPozemku (pkey + výměra), 26 kolizí → 4; co se liší jen
     cenou, rozlišit nejde, protože cena v klíči být nesmí. Starý tvar se
     dál čte, aby o dřív uložené pozemky nikdo nepřišel. */
  function isFav(d) { return window.PKKlic.jeMezi(favs(), d); }
  function toggleFav(d) {
    var arr = favs(), stary = window.PKKlic.klicVe(arr, d);
    var klic = stary !== null ? stary : window.PKKlic.klicPozemku(d);
    if (stary !== null) arr.splice(arr.indexOf(stary), 1);
    else arr.push(klic);
    /* ZÁPIS, KTERÝ SE NEPOVEDE, SE MUSÍ PŘIZNAT. Na mapě (js/main.js)
       to tlačítko dělá, tady mlčelo: na plné schránce prohlížeče se
       přepnulo na „Uloženo" a hláška řekla „Uloženo mezi oblíbené",
       jenže v prohlížeči nebylo nic — po načtení stránky znovu
       „Uložit". Vracet se nemá co (favs() čte schránku při každém
       volání, v paměti se nic nedrží), takže stačí říct volajícímu,
       že se to nestalo: null místo true/false. */
    try { localStorage.setItem(FAV_KEY, JSON.stringify(arr)); }
    catch (e) { return null; }
    /* A na účet, je-li kam — stejně jako na mapě (js/main.js).
       Zápis do prohlížeče je hotový výš, takže na tomhle volání nic
       nestojí a nečeká se na ně. */
    if (global.PKUlozeneUcet) { try { global.PKUlozeneUcet.zmena(klic, stary === null); } catch (e) {} }
    return stary === null;
  }

  /* Pořadí jako v js/main.js a ze stejného důvodu: živá oblast musí být
     v přístupnostním stromu dřív, než se jí změní obsah. Podrobně
     u showToast() tam. */
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = '';
    t.hidden = false;
    requestAnimationFrame(function () { t.textContent = msg; t.classList.add('show'); });
    setTimeout(function () { t.classList.remove('show'); t.hidden = true; }, 2200);
  }

  var GALLERY_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-fotky"/></svg>';
  var PIN_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>';
  var MAP_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-mapa"/></svg>';
  /* DETAIL DRAŽBY BYL CHUDŠÍ NEŽ DETAIL PRODEJE. Zbyl z něj jednořádkový
     odpočet „Termín za 16 dní" a nic víc. Kdo zvažuje dražbu, potřebuje
     vědět čtyři věci: kdy to je, za kolik se začíná, kolik se skládá
     dopředu a kde jsou závazné podmínky.
     Tři z nich umíme říct přesně — datum máme u všech 104 dražeb
     i exekucí a vyvolávací cenu taky. Dražební jistotu v datech NEMÁME
     ani u jedné, tak se to řekne rovnou a pošle se pro ni tam, kde
     opravdu je. Odhadovat ji by bylo horší než ji neuvést: podle ní se
     posílají peníze. */
  var MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června',
    'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  function datumText(extra) {
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(extra || '');
    if (!m) return '';
    return (+m[3]) + '.\u00a0' + MESICE[(+m[2]) - 1] + '\u00a0' + m[1];
  }
  function pzZmenaCenyHtml(d) {
    var Z = window.PKZlevneni;
    var z = Z ? Z.zmena(d) : null;
    if (!z) return '';
    return '<div class="pz-zmena' + (z.podezrela ? ' overit' : (z.dolu ? ' dolu' : ' nahoru')) + '">'
      + esc(Z.text(z)) + ' <span>' + esc(Z.popis(z, fmt)) + '</span></div>';
  }

  /* HISTORIE CENY. Dvojice [den, cena] vepsané do stránky při sestavení
     (window.PK_POZEMEK.h, staví scripts/cenova-historie.mjs z archivu).
     Je to jediná věc na webu, kterou se o pozemku nedočtete nikde jinde:
     že prodávající už jednou ustoupil, o kolik a kdy.
     KROKY SKLÁDÁ js/zlevneni.js, tentýž modul jako kartu na mapě —
     včetně obou mezí: pod 3 % se mlčí (zaokrouhlení u zdroje) a nad
     50 % se neříká „zlevněno", protože takový skok u pozemku bývá
     chyba zdroje. Kdyby se pravidlo napsalo podruhé tady, karta
     a historie by o téže ceně tvrdily dvě různé věci. */
  function pzHistorieHtml() {
    var P = window.PK_POZEMEK, Z = window.PKZlevneni;
    var h = P && P.h;
    if (!h || !Z || h.length < 2) return '';
    var radky = [], zmen = 0;
    for (var i = 0; i < h.length; i++) {
      var den = h[i][0], c = +h[i][1];
      var k = i > 0 ? Z.krok(+h[i - 1][1], c, den) : null;
      if (k) zmen++;
      radky.push('<li class="pz-hist-radek' + (i === h.length - 1 ? ' ted' : '') + '">'
        + '<span class="pz-hist-den">' + esc(Z.lidsky(den)) + '</span>'
        + '<b class="pz-hist-cena">' + fmt(c) + '\u00a0Kč</b>'
        + (k ? '<span class="pz-hist-zmena ' + (k.podezrela ? 'overit' : (k.dolu ? 'dolu' : 'nahoru'))
          + '">' + (k.podezrela ? '' : (k.dolu ? '−' : '+')) + k.procent + '\u00a0%</span>' : '')
        + '</li>');
    }
    /* Když všechny kroky spadly pod mez (samé zaokrouhlení), není co
       ukazovat — jen by to vypadalo, že se cena měnila, a neměnila. */
    if (!zmen) return '';
    return '<div class="pz-historie">'
      + '<h3 class="pz-hist-nadpis">Historie ceny</h3>'
      + '<ul class="pz-hist">' + radky.join('') + '</ul>'
      + '<p class="pz-hist-pozn">Ceny si zapisujeme sami při každém průchodu zdrojů'
      + ' — jiný web tuhle historii nemá. První řádek je nejstarší cena, kterou o pozemku víme;'
      + ' starší mohla být a my ji nevidíme.</p>'
      + '</div>';
  }

  function pzDrazbaHtml(d, days) {
    if (d.type !== 'drazba' && d.type !== 'exekuce') return '';
    var kdy = datumText(d.extra);
    if (days == null && !kdy) return '';
    var prosle = days != null && days < 0;
    var blizko = days != null && days >= 0 && days <= 7;
    var slovo = d.type === 'exekuce' ? 'Nucená dražba' : 'Dražba';
    /* Čeština: „za 2 dny", ale „za 5 dní". Strojové „za 2 dní" si web
       hlídá testem čestiny jinde, tak ať se to nerozjede zrovna tady. */
    var hlava = prosle ? slovo + ' už proběhla'
      : (days === 0 ? slovo + ' je dnes'
        : (days === 1 ? slovo + ' je zítra'
          : slovo + ' za ' + days + ' ' + (days >= 2 && days <= 4 ? 'dny' : 'dní')));
    var cenaSlovo = d.type === 'drazba' ? 'Vyvolávací cena' : 'Odhadní cena';
    var deep = d.url && isDeepLink(d.url);
    return '<div class="pz-drazba' + (prosle ? ' prosle' : (blizko ? ' blizko' : '')) + '">' +
      '<div class="pzd-hlava">' + CLOCK_SVG + '<b>' + hlava + '</b>' +
        (kdy ? '<span class="pzd-kdy">' + kdy + '</span>' : '') + '</div>' +
      (prosle
        ? '<p class="pzd-pozn">Záznam tu zůstává kvůli historii. U dražebníka si ověřte, jestli se vydražilo, nebo bude další kolo.</p>'
        : '<p class="pzd-pozn">' +
            (d.price > 0 ? '<b>' + cenaSlovo + ' ' + fmt(d.price) + ' Kč.</b> ' : '') +
            '<b>Dražební jistotu</b> a závazné podmínky uvádí <b>dražební vyhláška</b> — tu v datech nemáme, ' +
            'přečtěte si ji u dražebníka. Jistota musí být připsaná <b>před zahájením</b>, ne v den dražby.</p>') +
      (deep ? '<a class="pzd-odkaz" href="' + esc(d.url) + '" target="_blank" rel="noopener">Podmínky u dražebníka' + VEN + '</a>' : '') +
      '</div>';
  }

  var CLOCK_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-hodiny"/></svg>';
  var HEART_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zalozka"/></svg>';
  var POZN_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-poznamka"/></svg>';
  /* Fajfka se kreslí tady, ne z listu ikon: list (#i-…) ji nemá a kvůli
     jedné cestě není proč do něj sahat — vykresluje se na dvou místech
     v tomhle souboru. Tah bere barvu po tlačítku (currentColor). */
  /* Fajfka je z listu ikon (scripts/ikony.mjs, i-hotovo). Kreslila se
     tady i v tom druhém souboru, tedy dvakrát tatáž kresba — a list ji
     přitom má. Dokud ikona nemá JMÉNO, má každé místo svou vlastní:
     přesně tak kdysi vznikly čtyři různé lupy (hlídá
     scripts/test-ikony.mjs). */
  var FAJFKA_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-hotovo"/></svg>';
  var SHARE_SVG = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sdilet"/></svg>';

  // Cenový verdikt (světlá verze). Počítá ho společný model js/ceny.js —
  // tenhle soubor měl dřív vlastní kopii výpočtu a ta se s mapou rozešla.
  /* Popis od inzerenta z ostrůvku v HTML stránky.
     JMÉNO MUSÍ BÝT JINÉ NEŽ pzPopisHtml. Napoprvé jsem tuhle funkci
     pojmenoval stejně — a protože deklarace funkcí se v JavaScriptu
     přepisují tiše, zůstala jen jedna a stránka spadla na
     „Cannot read properties of undefined (reading 'description')".
     Jsou to dvě různé věci: majitel píše o svém pozemku ve formuláři,
     inzerent v cizím inzerátu, ze kterého si text bere robot. Text se do stránky
     vepsal při generování (scripts/generate-parcel-pages.mjs); čte se
     přes JSON.parse z <script type="application/json">, takže uvozovky
     ani lomená závorka v textu nemohou rozbít stránku. */
  function pzPopisInzerentaHtml(d) {
    var t = '';
    /* POPIS JE OD 14. 10. PŘÍMO V HTML. Dřív ležel jen v datovém
       ostrůvku pro skript, takže stránku bez JavaScriptu (a vyhledávač,
       který ji nevykreslí) míjelo to jediné, čím se liší od dvou tisíc
       ostatních. Teď ho generátor píše do statického článku a tady se
       jen přečte — žádná druhá kopie v dokumentu není.
       Ostrůvek se pořád umí přečíst kvůli ARCHIVU: ukončené stránky se
       záměrně nepřegenerovávají a drží si podobu z doby, kdy nabídka
       platila. */
    var vHtml = document.getElementById('pz-popis-text');
    if (vHtml) t = String(vHtml.textContent || '');
    else {
      var el = document.getElementById('pz-popis-data');
      if (!el) return '';
      try { t = String(JSON.parse(el.textContent) || ''); } catch (e) { return ''; }
    }
    t = t.trim();
    if (t.length < 60) return '';
    /* Nadpis podle toho, co se prodává: u bytu „o nemovitosti",
       u pozemku „o pozemku". Jedno místo pro obě strany webu —
       nadpisPopisu v js/kategorie.js; statická část stránky
       (scripts/generate-parcel-pages.mjs) se ptá téže funkce. */
    var nad = (window.PKKategorie && window.PKKategorie.nadpisPopisu)
      ? window.PKKategorie.nadpisPopisu(d) : 'Co o pozemku píše inzerent';
    return '<h2 class="pz-sect-h">' + esc(nad) + '</h2>'
      + '<p class="pz-popis-inzerent">' + esc(t) + '</p>';
  }

  /* SROVNATELNÉ POZEMKY — důkaz pod verdikt.
     Verdikt o kus výš říká „dražší než 98 % pozemků téhož druhu
     v kraji". Je spočítaný správně, ale ověřit se nedá: kdo mu
     nevěří, musí odejít na mapu. Tohle pod něj postaví čtyři
     konkrétní nabídky, se kterými se ten pozemek porovnával, i s
     cenami a s odkazy — pořadí ve větě si tak může každý v seznamu
     přepočítat.
     Seznam přichází HOTOVÝ z generátoru (ostrůvek #pz-srovnani-data),
     stejně jako vzdálenosti a počet pozemků v obci: pravidla výběru
     i pořadí skládá jedno místo (scripts/srovnatelne.mjs), tady se
     jen vypisuje. Dvě místa, která počítají pořadí, by se jednou
     rozešla a stránka by si ve dvou větách odporovala.
     Názvy obcí chodí z cizích inzerátů, proto všechno přes esc(). */
  function pzSrovnaniHtml() {
    var el = document.getElementById('pz-srovnani-data');
    if (!el) return '';
    var s = null;
    try { s = JSON.parse(el.textContent || 'null'); } catch (e) { return ''; }
    if (!s || typeof s.v !== 'string' || !s.r || !s.r.length) return '';
    var radky = s.r.map(function (x) {
      var cena = '<b class="srv-c">' + fmt(x.m) + '\u00a0Kč/m²</b>';
      var kde = x.ja
        ? '<span class="srv-kde">tenhle pozemek</span>'
        : '<a class="srv-kde" href="' + esc(x.s) + '">' + esc(x.o) + '</a>';
      var detail = fmt(x.vym) + '\u00a0m²' + (x.km ? ' · ' + x.km + '\u00a0km' : '');
      return '<li class="srv-radek' + (x.ja ? ' srv-ja' : '') + '">'
        + kde + cena + '<span class="srv-detail">' + detail + '</span></li>';
    }).join('');
    return '<section class="srv">'
      + '<h2 class="pz-sect-h">'
      + (s.p ? 'Srovnatelné spoluvlastnické podíly' : 'Srovnatelné pozemky v okolí') + '</h2>'
      + '<p class="srv-veta">' + esc(s.v)
      + (s.p ? ' Ceny jsou za metr, který kupujícímu připadne — výměra je celá parcela.' : '')
      + '</p>'
      + '<ul class="srv-seznam">' + radky + '</ul>'
      + '<p class="srv-pozn">Týž druh pozemku, výměra v poměru do trojnásobku, '
      + 'vzdušnou čarou do 25 km. Když se tolik srovnatelných nenajde, '
      + 'tahle část stránky není.</p>'
      + '</section>';
  }

  /* KAM DÁL. Naměřeno na hotové stránce: z vykresleného detailu nevedl
     ani jeden odkaz na okres, kraj ani druh pozemku. Okresní odkaz ve
     stránce byl, ale jen ve statické části, kterou tenhle skript při
     načtení celou přepíše — takže ho viděl pouze vyhledávač.
     Seznam přichází HOTOVÝ z generátoru (ostrůvek #pz-kamdal-data):
     jen on ví, které regionální stránky dnes opravdu vznikly (okres má
     mez tří nabídek, kraj patnácti, druh i rozpočet čtyřiceti), takže se
     tady nemůže objevit odkaz do prázdna.
     Jména obcí ani krajů sem nechodí z cizích inzerátů, ale přes esc()
     jde všechno — ostrůvek je obyčejný text ve stránce. */
  /* NADPIS STRÁNKY. Chodí hotový z generátoru (ostrůvek
     #pz-titul-data): „Trvalý travní porost 4 889 m² — Bystřice".
     Tenhle skript tu dřív psal jen jméno obce — jenže detail přepisuje
     celý #pz-detail, takže se servírovaný a vykreslený nadpis
     rozcházely a ten vykreslený sdílelo 65 % stránek s jinou
     (osmnáct se jmenovalo „Slatina"). Skládat titul i tady by byla
     druhá kopie pravidla, které navíc umí rozlišit shodné titulky.
     Když ostrůvek není (pozemek.html otevřený z mapy, inzerát od
     majitele), zůstává jméno obce — lepší to odsud nejde. */
  /* NADPIS JE „CO", DRUHÝ ŘÁDEK JE „KDE" — tak to mají velké realitní
     weby a má to důvod. Titulek stránky vzniká jako „Ostatní plocha
     6 336 m² — Benešov, okres Benešov": jedna věta, která odpovídá
     na dvě otázky najednou. V nadpisu se z ní na telefonu stanou dva
     až tři řádky velkého písma a místo se v nich ztratí.
     Reality.idnes i Sreality to dělí: tučný řádek říká, co se prodává
     a jak je to velké („Prodej bytu 2+1 61 m²"), a hned pod ním tišší
     řádek říká kde („Na Vyhlídce, Kaplice, okres Český Krumlov").
     Dělí se na pomlčce, kterou tam dal generátor; když v titulku není,
     zůstane všechno v nadpisu jako dřív. */
  /* NADPIS, KDYŽ STRÁNKA NENÍ PŘEDEM SESTAVENÁ (27. 12. 2026).
     Většina nabídek má svou vlastní stránku a v ní ostrůvek s titulkem
     („Prodej trvalého travního porostu 24 m² — Dýšina, okres
     Plzeň-město"). Nabídka, která ji nemá, se otevírá dynamicky přes
     pozemek.html?p=… — a tam zbývala jako nadpis OBEC, protože to byla
     poslední záloha v řadě. U dražby bytu v Mostě tak stálo nahoře
     „tř. Budovatelů", ačkoli karta, ze které se na stránku kleplo,
     nese „Dražba bytu · 76 m²" a obec má až v řádku pod sebou.
     Záloha proto skládá nadpis TOUTÉŽ cestou jako karta
     (PKKategorie → PKCisteni.hlavaNabidky) a připojí výměru.
     Obec se neztratí: stojí v řádku „kde to je" hned pod nadpisem. */
  function hlavaZDat(d) {
    if (!d) return '';
    var co = '';
    try {
      var kat = window.PKKategorie ? window.PKKategorie.nadpisKategorie(d) : null;
      var zaklad = kat || (d.druh ? d.druh.charAt(0).toUpperCase() + d.druh.slice(1) : '') || 'Pozemek';
      co = window.PKCisteni ? window.PKCisteni.hlavaNabidky(zaklad, d.type) : zaklad;
    } catch (e) { co = ''; }
    if (!co) return d.place || '';
    /* Nezlomitelná mezera i před jednotkou: „24 m²" se nesmí zlomit
       mezi číslo a m², stejně jako nikde jinde na webu. */
    if (d.area > 0) co += ' ' + String(d.area).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0m²';
    return co;
  }

  function titulCasti() {
    var t = titulStranky();
    if (!t) return { co: '', kde: '' };
    var i = t.indexOf(' — ');
    if (i < 0) return { co: t, kde: '' };
    return { co: t.slice(0, i), kde: t.slice(i + 3) };
  }

  function titulStranky() {
    var el = document.getElementById('pz-titul-data');
    if (!el) return '';
    try { var t = JSON.parse(el.textContent || '""'); return typeof t === 'string' ? t : ''; }
    catch (e) { return ''; }
  }

  function kamDalHtml() {
    var el = document.getElementById('pz-kamdal-data');
    if (!el) return '';
    var a = null;
    try { a = JSON.parse(el.textContent || 'null'); } catch (e) { return ''; }
    if (!a || !a.length) return '';
    var dlazdice = a.filter(function (x) { return x && x.t && x.u; }).map(function (x) {
      return '<a class="kd-polozka" href="' + esc(x.u) + '">'
        + '<span class="kd-t">' + esc(x.t) + '</span>'
        + (x.p ? '<span class="kd-p">' + esc(x.p) + '</span>' : '')
        + '</a>';
    }).join('');
    if (!dlazdice) return '';
    /* A JEDNA DLAŽDICE NAVÍC, KTEROU GENERÁTOR POSLAT NEMŮŽE. Kdo si
       tenhle pozemek nevybral, má odkud pokračovat — ale všechny
       cesty vedou na další výpis. Chybělo to jediné, co ho přivede
       zpátky, až se objeví něco jiného: hlídání. Stálo to 27. 10.
       na konci stránky jako samostatný zelený pás, jenže ten měřil
       310 px z 3 716 a stránka přetekla mez „vejde se do 4,4
       obrazovky" (scripts/test-poradi-pozemku.mjs). Dlaždice v už
       hotové mřížce stojí 56 px, a hlavně stojí přesně tam, kam se
       dívá ten, kdo hledá, kam dál. Odkaz je pevný, ne z ostrůvku:
       stránka hlidani.html existuje vždycky. */
    dlazdice += '<a class="kd-polozka" href="hlidani.html">'
      + '<span class="kd-t">Hlídat nové nabídky</span>'
      + '<span class="kd-p">e-mail, jakmile přibude</span></a>';
    return '<nav class="pz-kamdal" aria-labelledby="pz-kamdal-h">'
      + '<h2 class="pz-sect-h" id="pz-kamdal-h">Kam dál</h2>'
      + '<div class="kd-mriz">' + dlazdice + '</div>'
      + '</nav>';
  }

  /* JEDNO ROZHODNUTÍ O CENĚ, DVĚ MÍSTA, KDE SE UKÁŽE.
     Verdikt o ceně je to jediné, co tenhle web o nabídce ví a zdroj
     ne — a ležel až na druhé obrazovce. Naměřeno 27. 10. na telefonu
     390×844 na vzorku 24 stránek pozemků: verdikt má 15 z nich
     a začíná průměrně na y = 1 157 px (nejdál 1 385), kdežto cena
     stojí na 580. Pět set sedmdesát sedm pixelů pod cenou, tedy pod
     ohybem, je na hlavní argument stránky pozdě.
     Řeší se to odznakem u ceny, který na verdikt odkazuje — NE druhým
     výpočtem. Slovo na odznaku i barva se rozhodnou tady, jednou,
     a berou si je obě místa; kdyby se rozhodovalo dvakrát, dřív nebo
     později by u ceny stálo něco jiného než o dvě obrazovky níž. */
  function cenovyStupen(d, pc) {
    if (!MODEL || !hasArea(d) || !d.price) return null;
    if (d.podil) return { cls: 'warn', badge: 'Prodává se podíl' };
    if (MODEL.neduveryhodna(d)) return { cls: 'warn', badge: 'Cena k ověření' };
    var p = pc || MODEL.percentil(d);
    if (!p) return null;
    if (p.pct <= 35) return { cls: 'good', badge: 'Výhodná cena' };
    if (p.pct >= 65) return { cls: 'bad', badge: 'Vyšší cena' };
    return { cls: 'mid', badge: 'Průměrná cena' };
  }

  /* KARTA S KŘIVKOU VÝVOJE CENY V OKRESE.
     Jen obal — čáru kreslí js/graf-cen.js do prvku s data-graf-cen,
     z téže řady, jakou o témž okrese ukazuje okresní stránka. Dva
     výpočty hladiny na webu nejsou a nebudou; tahle karta je jen další
     místo, kde se ten jeden ukazuje.
     RODÍ SE BEZ NADPISU A BEZ RÁMU. Klidnou řadu má 23 okresů ze 77
     a bez ní se nekreslí NIC (ani prázdný rámeček — tak to má
     graf-cen.js rozhodnuté). Kdyby se nadpis a rám ukázaly hned,
     většina stránek pozemků by nesla prázdnou kartu s nadpisem
     o ničem. Přidá je třída .ma-graf, kterou nasadí pzVyvojCeny()
     teprve po odpovědi z PKGrafCen.postav. */
  /* Řetěz záloh pro graf vývoje ceny: kraj pozemku a celá ČR.
     Vrací „úroveň|název|kde" oddělené středníkem — tvar, kterému
     rozumí js/graf-cen.js. */
  /* Skupina, podle které se nabídka srovnává — u pozemku druh,
     u bydlení kategorie. Jedno místo pro celou stránku; když modul
     cen ještě není, vrátí se prázdno a graf se prostě nenakreslí. */
  function pzSkupina(d) {
    var C = global.PK_CENY;
    return (C && C.skupinaNabidky) ? (C.skupinaNabidky(d) || '') : '';
  }

  function pzZalohyGrafu(d) {
    var C = global.PK_CENY;
    var ven = [];
    var kraj = C && C.OKRES_KRAJ ? C.OKRES_KRAJ[d.okres] : null;
    if (kraj) ven.push('kraj|' + kraj + '|' + (C.kdeText ? C.kdeText('kraj', kraj) : 'v kraji ' + kraj));
    ven.push('cr||v celé ČR');
    return ven.join(';');
  }

  function pzVyvojHtml(d) {
    if (!d || !d.okres) return '';
    return '<section class="pz-vyvoj" id="pz-vyvoj">'
      + '<h2 class="pz-sect-h">Vývoj ceny v okolí</h2>'
        /* KARTA JE ZÁROVEŇ MÍSTO PRO GRAF, ne jeho obal. Kdyby graf
           ležel uvnitř skryté karty, nešel by líně načíst:
           IntersectionObserver prvek s display:none nikdy neohlásí —
           nemá rozměr ani polohu. Prázdná karta má proto jen vodorovné
           odsazení (výšku nula, žádný rámeček) a je vidět; rám, výplň
           i nadpis jí přidá třída .ma-graf, až čára opravdu vznikne. */
      + '<div class="pz-vyvoj-karta" data-graf-cen data-strucne data-uroven="okres"'
        + ' data-nazev="' + esc(d.okres) + '" data-kde="v okrese ' + esc(d.okres) + '"'
        /* SKUPINA TÉHLE NABÍDKY (26. 12.) — graf musí být o tomtéž
           druhu nemovitosti, jaký je na stránce. Proč, stojí
           u vyberRadu() v js/graf-cen.js. */
        + ' data-skupina="' + esc(pzSkupina(d)) + '"'

        /* ZÁLOHY: KRAJ, A KDYŽ ANI TEN, TAK CELÁ ČR. Klidnou řadu má
           21 okresů ze 48, takže bez záloh neměla většina nabídek graf
           vůbec — a právě to majitel hlásil. Kraj se bere z téže
           tabulky, podle jaké se počítá cena (PK_CENY.OKRES_KRAJ), a
           název území se skládá tímtéž kdeText(), jaký píše věty
           o ceně; dvě tabulky krajů by se rozešly. */
        + ' data-zalohy="' + esc(pzZalohyGrafu(d)) + '"></div>'
        /* ODKAZ JEN NA CELOSTÁTNÍ STRÁNKU. Na okresní se odsud
           neodkazuje: ta vzniká až od tří nabídek v okrese (MIN_OKRES
           v scripts/generate-region-pages.mjs), takže by si JS musel
           tipovat, jestli cíl existuje — a vygenerovaná stránka ten
           odkaz už jednou mít může a jednou nemusí. Právě tahle past
           se tu 28. 10. opravovala u seznamu parametrů. */
      + '<p class="pz-vyvoj-dal"><a href="cena-pozemku.html">Ceny pozemků v celé ČR</a></p>'
      + '</section>';
  }

  function pzVerdictHtml(d) {
    if (!MODEL || !hasArea(d) || !d.price) return '';
    /* Známý podíl dostane VLASTNÍ verdikt, ne mlčení. Bez něj by se
       stránka o ceně nezmínila vůbec a člověk by si nízkou cenu za metr
       přebral po svém — nejspíš jako výhodnou koupi. Přesně to web dřív
       říkal nahlas: „Levnější než 96 % podobných pozemků." */
    if (d.podil) {
      /* DVĚ RŮZNÉ SITUACE, NE JEDNA. Verdikt dosud všem podílům tvrdil
         „výměra je uvedená celá" — a to u většiny z nich není pravda:
         robot umí z textu inzerátu DOKÁZAT, že uložená výměra je už ta
         podílová (příznak `vymera_podilu`, viz vymeraVCene v js/ceny.js),
         a v datech ho má 400 z 507 podílů, tedy 79 %. Těm web radil
         nevěřit číslu, které je přitom správné, a ještě naznačoval, že
         pozemek je zlomek toho, co je napsáno. Cenový model si ty dva
         případy rozlišuje odjakživa (zaMetrPopis má pro každý svou
         větu) — jen verdikt o kus výš ne. */
      var jePodilova = !!d.vymera_podilu;
      return '<div class="pz-verdict warn">' +
        '<div class="pv-top"><span class="pv-badge">Prodává se podíl</span><span class="pv-cmp">Cena za m²</span></div>' +
        '<div class="pv-text">Inzerát mluví o <b>spoluvlastnickém podílu' + (d.zlomek ? ' ' + esc(d.zlomek) : '') + '</b>. ' +
        (jePodilova
          ? 'Uvedená výměra je <b>ta podílová</b> — tedy ta, která vám připadne; celá parcela je větší. ' +
            'Cena za metr tím pádem srovnatelná je. Pozor na něco jiného: podíl znamená, že o pozemku ' +
            '<b>rozhodujete společně s dalšími vlastníky</b>. <b>Velikost podílu</b> si ověřte v katastru a u zdroje.'
          : 'V ceně je pak jen <b>zlomek pozemku</b>, kdežto výměra je uvedená celá — cena za metr proto ' +
            'vychází nízká sama od sebe a s celými pozemky se srovnat nedá. <b>Velikost podílu</b> si ověřte ' +
            'v katastru a u zdroje.') +
        '</div>' +
        '</div>' + odhadHtml(d);
    }
    if (MODEL.neduveryhodna(d)) {
      return '<div class="pz-verdict warn">' +
        '<div class="pv-top"><span class="pv-badge">Cena k ověření</span><span class="pv-cmp">Cena za m²</span></div>' +
        '<div class="pv-text">Cena za m² se <b>výrazně liší</b> od obvyklé u tohoto druhu pozemku. ' +
        'Často jde o <b>spoluvlastnický podíl</b>, nebo je na pozemku stavba — ověřte u zdroje ' +
        'a v katastru, co se přesně prodává.</div>' +
        '</div>' + odhadHtml(d);
    }
    var pc = MODEL.percentil(d);
    /* DRAŽBA A EXEKUCE: MÍSTO MLČENÍ SE ŘEKNE, PROČ POŘADÍ NENÍ.
       Přihrádka percentilu je dělená podle typu nabídky, a to je
       správně: vyvolávací cena je z podstaty věci pod trhem, takže
       srovnat ji s nabídkovými cenami by u skoro každé dražby vydalo
       „levnější než 95 %" — tvrzení, které nic neříká. Jenže dražeb
       téhož druhu v jednom okrese je nejvýš pár (naměřeno 1. 11.:
       největší přihrádka 4 kusy, verdikt tedy 0 z 26 dražeb a 0 z 22
       exekucí), takže stránka o ceně nenapsala VŮBEC NIC a člověk
       neměl žádné vodítko ani vysvětlení.
       Web přitom sám jinde říká: „místo mlčení se přizná, s čím se
       srovnávalo" (js/ceny.js, blok odhadu). Tady se to tedy přizná
       taky — včetně počtu, aby to šlo ověřit i zpochybnit. Odhad
       obvyklé ceny pod tím zůstává, ten u dražby smysl má: srovnává
       cenu za metr s hladinou, ne pořadí mezi nabídkami. */
    if (!pc && d && d.type && d.type !== 'sale') {
      var vz = MODEL.vzorekPrihradky ? MODEL.vzorekPrihradky(d) : null;
      var coTo = d.type === 'drazba' ? 'Dražby' : 'Exekuce';
      var cena = d.type === 'drazba' ? 'Vyvolávací cena' : 'Uváděná cena';
      var kolik = vz
        ? ' Srovnatelných' + (d.type === 'drazba' ? ' dražeb' : ' exekucí')
          + ' téhož druhu je ' + (window.PK_CENY && window.PK_CENY.kdeText
            ? window.PK_CENY.kdeText(vz.uroven, vz.kde) : 'v okolí')
          + ' jen ' + vz.n + ' — na pořadí je to málo.'
        : '';
      return '<div class="pz-verdict info">'
        + '<div class="pv-top"><span class="pv-badge">Bez pořadí</span>'
        + '<span class="pv-cmp">' + cena + '</span></div>'
        + '<div class="pv-text">' + coTo + ' <b>neřadíme mezi nabídky</b>: '
        + cena.toLowerCase() + ' není cena, kterou si řekl prodávající, '
        + 'a bývá pod trhem.' + kolik + '</div>'
        + '</div>' + odhadHtml(d);
    }
    if (!pc) return odhadHtml(d);
    var pct = pc.pct;
    /* Jedno místo pro všechny tři výpisy — viz skupinaText v js/ceny.js. */
    var typeWord = (window.PK_CENY && window.PK_CENY.skupinaText)
      ? window.PK_CENY.skupinaText(d.type) : 'v prodeji';
    var cls, badge, text;
    /* KDE se to srovnávalo, musí být vidět. „Dražší než 78 % podobných
       pozemků" si každý přečte jako „než pozemky v okolí" — a dokud se
       počítalo celostátně, nebyla to pravda. Teď to místo stojí ve
       větě, takže se to dá ověřit i zpochybnit. */
    var kdeTxt = (window.PK_CENY && window.PK_CENY.kdeText && pc.uroven)
      ? ' ' + window.PK_CENY.kdeText(pc.uroven, pc.kde) : '';
    /* Z KOLIKA NABÍDEK TO VYŠLO, SE MUSÍ ŘÍCT.
       „Levnější než 82 % pozemků téhož druhu v okrese Tábor" zní jako
       statistika trhu. Model přitom stačí deset srovnatelných nabídek
       (pod to verdikt nedá vůbec) — a naměřeno na ostrých datech:
       verdikt o ceně dostane 1 159 z 1 950 nabídek a u 489 z nich,
       tedy u 42 %, stojí na vzorku menším než dvacet. Medián je 21.
       „Levnější než 82 %" z dvanácti nabídek je něco jiného než z dvou
       set a člověk, který se podle toho rozhoduje o kupní ceně, má
       nárok ten rozdíl vidět. Číslo model vrací (pc.sample) a stránka
       ho dosud zahazovala.
       Je to ve stejné větě, ne na novém řádku: KDE se srovnávalo tam
       stojí z téhož důvodu a dva řádky drobného písma pod verdiktem
       už nikdo nečte. */
    var zKolika = (pc.sample > 0) ? ' (' + pc.sample + ' ' + (pc.sample >= 2 && pc.sample <= 4 ? 'nabídky' : 'nabídek') + ')' : '';
    /* Slovo a barva ze společné funkce — viz cenovyStupen výš. Tady
       zůstává jen VĚTA, protože tu odznak u ceny nenese. */
    var stupen = cenovyStupen(d, pc);
    cls = stupen.cls; badge = stupen.badge;
    /* 27. 12.: i tady slovo podle toho, co se prodává. U bytu se
       percentil počítá proti bytům, ne proti pozemkům — a věta to
       musí říct stejně jako karta ve výpisu (js/ceny.js). */
    var slovo = (window.PK_CENY && window.PK_CENY.slovoNabidky)
      ? window.PK_CENY.slovoNabidky(d) : 'pozemků';
    var tehoz = (window.PK_CENY && window.PK_CENY.druhNabidky)
      ? window.PK_CENY.druhNabidky(d) : ' téhož druhu';
    /* Krajní případ se pojmenuje, ne opíše procentem: „nejlevnější
       z 34 bytů" místo „levnější než 100 % bytů", což by zahrnovalo
       i tuhle nabídku samu (viz js/ceny.js). */
    if (pc.nejlevnejsi) { text = '<b>Nejlevnější</b> z\u00a0' + pc.sample + '\u00a0' + slovo + tehoz + ' ' + typeWord + kdeTxt + '.'; }
    else if (pc.nejdrazsi) { text = '<b>Nejdražší</b> z\u00a0' + pc.sample + '\u00a0' + slovo + tehoz + ' ' + typeWord + kdeTxt + '.'; }
    else if (pct <= 35) { text = 'Levnější než <b>' + pc.cheaper + '\u00a0%</b> ' + slovo + tehoz + ' ' + typeWord + kdeTxt + zKolika + '.'; }
    else if (pct >= 65) { text = 'Dražší než <b>' + pct + '\u00a0%</b> ' + slovo + tehoz + ' ' + typeWord + kdeTxt + zKolika + '.'; }
    else { text = 'Cena za m² je zhruba <b>uprostřed</b> ' + slovo + tehoz + ' ' + typeWord + kdeTxt + zKolika + '.'; }
    /* A S ČÍM SE TO SROVNÁVALO. Naměřeno 23. 10.: jeden velkoobchodník
       drží 900 z 1 932 nabídek (47 %) a u 563 z 876 verdiktů je nad
       polovinou srovnávaných nabídek od něj — v některých okresech
       i 86 až 100 %. Věta „levnější než 78 % pozemků v okrese" je pak
       pravda o nabídkách, ale ne o trhu: je to jeho cenník. Číslo
       model vrací (pc.podilInz) a kdo se podle verdiktu rozhoduje
       o kupní ceně, má nárok to vědět. Nad devět desetin už se verdikt
       nevydá vůbec (MEZ_JEDEN_INZERENT v js/ceny.js). */
    var mezPriznat = (window.PK_CENY && window.PK_CENY.MEZ_PRIZNAT_INZERENTA) || 0.5;
    var odJednoho = (pc.podilInz > mezPriznat)
      ? '<div class="pv-pozn">Z toho <b>' + Math.round(pc.podilInz * 100)
        + '\u00a0%</b> nabídek je od jednoho inzerenta — spíš jeho cenník než celý trh.</div>'
      : '';
    return '<div class="pz-verdict ' + cls + '">' +
      '<div class="pv-top"><span class="pv-badge">' + badge + '</span><span class="pv-cmp">Cena za m²</span></div>' +
      '<div class="pv-text">' + text + '</div>' + odJednoho +
      /* HISTOGRAM TU UŽ NENÍ. Majitel poslal 29. 10. potřetí snímek
         Sreality a řekl to natvrdo: na stránce pozemku má být TEN graf,
         co mají oni, a ten náš pryč. Byly tu totiž dva — křivka vývoje
         ceny (předloha) a pod ní sloupcový histogram rozdělení cen,
         který na předloze není. Dva grafy o ceně na jedné stránce si
         berou pozornost navzájem a ten větší vyhrával, takže se čtenář
         ke křivce vůbec nedostal.
         Verdikt ZŮSTÁVÁ, jen jako věta: „Levnější než 79 % pozemků
         téhož druhu…" plus cena za metr a medián. To, co histogram
         kreslil, tedy v textu je — jen to nezabírá 60 px navíc
         a karta klesla z 214 na 152 px.
         KÓD HISTOGRAMU JE SMAZANÝ CELÝ (302 řádků), ne jen odpojený:
         kreslil ho jen tenhle soubor a nikdo jiný. Napsal jsem sem
         nejdřív, že ho „kreslí i rychlý prohlížeč na úvodní stránce" —
         a to byla nepravda, ověřená grepem až potom. */
      '</div>' + odhadHtml(d);
  }

  /* HISTOGRAM ROZDĚLENÍ CEN TU BYL A JE PRYČ (29. 10.).
     Majitel poslal potřetí snímek Sreality a řekl to natvrdo: na
     stránce pozemku má být TEN graf, co mají oni, a ten náš pryč.
     Byly tu totiž dva grafy o ceně — křivka vývoje (předloha) a pod
     ní sloupcový histogram rozdělení cen, který na předloze není.
     Větší z nich bral pozornost a ke křivce se čtenář nedostal.

     Smazal se CELÝ, ne jen jeho volání: kreslil ho jen tenhle soubor
     a nikdo jiný (ověřeno grepem přes js/). Nechat ho ležet by
     znamenalo mrtvý kód a komentář, který o něm lže — obojí si tenhle
     repozitář hlídá. Verdikt zůstává jako VĚTA („Levnější než 79 %
     pozemků téhož druhu…" plus cena za metr a medián), takže to, co
     histogram kreslil, na stránce pořád stojí — jen to nezabírá
     60 px navíc. Karta verdiktu klesla z 214 na 152 px.
     Pokud se histogram jednou bude hodit jinde (například v rychlém
     prohlížeči na úvodní stránce, kde žádná křivka není), je celý
     v historii gitu u tohohle commitu. */
  /* Kolik rad k tomuhle pozemku je — ať je ze souhrnu poznat, že se pod ním
     něco skrývá, a kolik toho je. */
  function pzGtkKolik(d) {
    if (!window.PK_RADCE || !window.PK_RADCE.rady) return '';
    var n = 0;
    try { n = (window.PK_RADCE.rady(d, MODEL).radky || []).length; } catch (e) { n = 0; }
    if (!n) return '';
    // Krátce, ať se to vejde vedle nadpisu i na úzký telefon.
    return n + ' ' + (n === 1 ? 'věc' : (n >= 2 && n <= 4 ? 'věci' : 'věcí'));
  }

  // „Co byste měli vědět" (světlá verze). Obsah počítá společný rádce
  // js/radce.js — tenhle soubor tu měl TŘETÍ kopii těch rad.
  /* Kdy robot naposledy obešel zdroje. Po čtyřech dnech se to řekne
     důrazněji — stejná mez jako na úvodní stránce, ať si web neodporuje. */
  function ukazCasDat(updated) {
    var el = document.getElementById('pz-cas');
    if (!el) return;
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(updated || '');
    if (!m) return;
    var dnesStr = new Date().toISOString().slice(0, 10);
    var kdy = m[0] === dnesStr ? 'dnes' : (+m[3]) + '.\u00a0' + (+m[2]) + '.\u00a0' + m[1];
    var dni = Math.floor((Date.now() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 86400000);
    el.innerHTML = 'Údaje jsou kopie ze zdroje, zkontrolováno <b>' + kdy + '</b>'
      + (isFinite(dni) && dni >= 4 ? ' — tedy před ' + dni + ' dny' : '')
      + '. Než se rozjedete, ověřte si u zdroje, že nabídka pořád platí.';
    if (isFinite(dni) && dni >= 4) el.classList.add('je-stara');
    el.hidden = false;
  }

  function pzGtkHtml(d) {
    if (!window.PK_RADCE) return '';
    return window.PK_RADCE.htmlSvetla(d, MODEL);
  }

  // Sítě, vybavení a přístup — ukáže se jen když to majitel vyplnil (u inzerátů
  // od lidí). U dat z veřejných zdrojů tyhle údaje nemáme, tak se sekce neukáže.
  var FEAT_ICON = {
    'Elektřina': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-elektrina"/></svg>',
    'Voda': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-voda"/></svg>',
    'Kanalizace': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-kanalizace"/></svg>',
    'Plyn': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-plyn"/></svg>',
    'Oplocení': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-oploceni"/></svg>',
    // „Příjezd" nese klíč 'cesta' z PKVybaveni — je to nejčastější nález
    // z textu inzerátu (1 092 nabídek), takže bez ikony by vyčníval.
    'Příjezd': '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-prijezd"/></svg>'
  };
  /* SMÍM TU STAVĚT? To je u pozemku ta nejdražší otázka — a Parcelka na ni
     odpovědět neumí: rozhoduje o tom územní plán obce a ten jako jedna
     vrstva pro celou republiku NEEXISTUJE. Každá obec s rozšířenou
     působností ho vydává zvlášť a ve vlastním formátu, takže se nedá ani
     stáhnout, ani přes mapu překrýt. Dělat, že to web umí, by byl další
     slib bez krytí.
     Co udělat jde: zkrátit odchod na jedno klepnutí. Tlačítko proto říká
     „NAJÍT územní plán" — hledá, neukazuje ho. Do dotazu jde obec i okres,
     protože stejných názvů obcí je v republice spousta. */
  function planHledatUrl(d) {
    // U některých záznamů je obec totožná s okresem — pak by se dotaz
    // zdvojil („Brno-venkov okres Brno-venkov").
    var obec = d.place || '';
    var okres = (d.okres && d.okres !== obec) ? ' okres ' + d.okres : '';
    var q = 'územní plán ' + obec + okres;
    return 'https://search.seznam.cz/?q=' + encodeURIComponent(q.trim());
  }
  /* U části záznamů je „místo" ve skutečnosti okres (zdroj nic bližšího
     neuvedl). Pak stálo u odkazu „najít územní plán obce Brno-venkov" —
     jenže Brno-venkov je okres a žádná taková obec není. Věta, která
     plete okres s obcí, podkopává důvěru ve všechno ostatní, co web
     o katastru tvrdí. */
  function planHledatText(d) {
    var obec = d.place || '';
    if (!obec) return 'najít územní plán';
    if (d.okres && obec === d.okres) return 'najít územní plán v okrese ' + obec;
    return 'najít územní plán obce ' + PKCisteni.sazba(obec);
  }
  /* Přístup k pozemku kreslí TÁŽ ikona jako vybavení „Příjezd" — je to
     táž věc. Dokud se tvary psaly na místě, měla každá svou cestu. */
  var ACCESS_SVG = FEAT_ICON['Příjezd'];
  /* ======================================================== MAPA S VRSTVAMI
     Detail pozemku měl nahoře nehybný letecký snímek a tím to končilo.
     Na otázku „smím tu stavět?" se ale obrázkem odpovědět nedá: člověk si
     musí umět položit územní plán PŘES ten pozemek, přepnout na hranice
     parcel a odjet o pár set metrů, jestli ta louka není v záplavě.
     Proto je tu skutečná mapa — a proto se zapíná až když se k ní člověk
     doroluje: nahoře na stránce je podstatná cena a termín, ne dlaždice.

     Obrys pozemku se tu nekreslí. Vlastní hranici neznáme (je v katastru)
     a vymyšlený pětiúhelník by se na letecké mapě od hranice parcely
     nedal odlišit — tutéž věc už jednou zvážil js/snimek.js a dopadlo to
     stejně. Kdo hranici chce, zapne si vrstvu „Hranice parcel", která ji
     má z katastru. */
  /* Adresy dlaždic drží js/snimek.js — tam, kde je i adresa nehybného
     snímku nad stránkou. Tady by to byla druhá kopie téhož. */
  /* Značka ke každé mapové vrstvě. Tvary jsou ze sady (scripts/ikony.mjs).
     ODKAZ SE PÍŠE CELÝ, I S MŘÍŽKOU A PŘEDPONOU. Sestavení sady
     (scripts/sjednot-ikony.mjs) hledá v modulu celý odkaz na symbol
     a podle toho vkládá do stránky tvary. Kdyby se tu skládal
     z kousků (předpona zvlášť, jméno zvlášť), nenašlo by se nic
     a dlaždice by měly <use> bez cíle — tedy prázdné místo
     místo značky. Přesně to se stalo napoprvé: „Hranice parcel" ikonu
     měly (kreslí se i jinde na stránce), „Územní plán" ne.
     Poslední řádek je záloha pro vrstvu, která by v tabulce chyběla. */
  var IKONY_VRSTEV = {
    'katastr': '#i-vymera', 'uzemni-plan': '#i-budova', 'zaplavy': '#i-voda',
    'bpej': '#i-druh', 'ochrana': '#i-stit'
  };

  var ZAKLADY = (global.PK_SNIMEK && global.PK_SNIMEK.podklady) || [];

  /* Řádek se souřadnicemi pod mapou. Obě tlačítka mají 44 px — jedou se
     mačkat venku u pozemku, ne u stolu. Číslo stojí v <code>, aby šlo
     označit prstem i myší a aby bylo vidět, že se má vzít doslova. */
  function sourHtml(d) {
    if (!isFinite(d.lat) || !isFinite(d.lng)) return '';
    var sour = d.lat.toFixed(5) + ', ' + d.lng.toFixed(5);
    /* DVĚ SKUPINY, NE ČTYŘI VOLNÉ PRVKY. Když popisek, číslo a obě
       tlačítka visely v jednom pružném řádku, zalomilo se to, jak
       zrovna vyšla šířka: „Kopírovat" zůstalo nahoře u čísla
       a „Navigovat" spadlo samo na druhou linku přes celou šířku.
       Takhle se lámou jako celek — údaj nahoře, akce pod ním. */
    /* Modifikátor `pz-sour-mapa` tu stál bez jediného pravidla ve
       stylopisu — vypadal jako varianta, kterou něco kreslí jinak,
       a žádná taková varianta není. */
    return '<div class="pz-sour">' +
        '<span class="pz-sour-radek">' +
          '<span class="pz-sour-k">Souřadnice</span>' +
          '<code id="pz-sour-text">' + esc(sour) + '</code>' +
        '</span>' +
        '<span class="pz-sour-akce">' +
        '<button type="button" class="pz-sour-kop" id="pz-sour-kop" data-sour="' + esc(sour) + '">' +
          '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-kopirovat"/></svg>' +
          '<span>Kopírovat</span></button>' +
        '<a class="pz-sour-nav" id="pz-sour-nav" href="#" rel="nofollow">' +
          '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-navigovat"/></svg>' +
          '<span>Navigovat</span></a>' +
        '</span>' +
      '</div>';
  }

  function pzMapaHtml(d) {
    if (!isFinite(d.lat) || !isFinite(d.lng)) return '';
    return '<h2 class="pz-sect-h">' + ((window.PKKategorie && window.PKKategorie.nadpisMapy)
        ? window.PKKategorie.nadpisMapy(d) : 'Pozemek na mapě') + '</h2>' +
      '<div class="pzm" id="pzm">' +
        '<div class="pzm-mapa" id="pzm-mapa" role="application" aria-label="Mapa pozemku, kterou lze posouvat a přibližovat">' +
          /* NA CELOU OBRAZOVKU. Na telefonu je mapa vysoká 300 bodů —
             s vrstvou územního plánu přes letecký snímek se v takovém
             okénku nedá nic poznat. Zvětšení je rozdíl mezi hračkou
             a nástrojem, a stojí to jeden přepínač. */
          '<button type="button" class="pzm-cela-btn" id="pzm-cela" title="Na celou obrazovku">' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cela-obrazovka"/></svg>' +
            /* Nápis BEZ TŘÍDY schválně: skript si ho najde jako jediný <span>
             v tlačítku a překlápí mu text. Třída by musela mít pravidlo ve
             vloženém stylopisu (scripts/test-mrtva-jmena.mjs), a ten je na
             svém stropu 240 pravidel — jméno, které nic nekreslí, by tam
             bralo místo opravdovému. */
            '<span>Zvětšit mapu</span>' +
          '</button>' +
          /* PŘEPÍNAČ PODKLADU PATŘÍ NA MAPU (25. 12. 2026).
             Předloha (snímek 3, „Lokalita") ho má v levém horním rohu
             mapy; u nás stál v panelu POD mapou pod popiskem
             „Podklad". Změřeno na telefonu 430 px: mapa 300 px a pod
             ní 560 px ovládání — víc ovládání než mapy, a přepnutí
             na leteckou vyžadovalo odrolovat pod to, co má člověk
             zrovna vidět. Na mapě je přepínač u věci, kterou mění,
             a panel se o jeho výšku zkrátí. */
          '<div class="pzm-zaklad" role="group" aria-label="Podklad mapy">' +
            ZAKLADY.map(function (z, i) {
              return '<button class="pzm-z' + (i === 0 ? ' on' : '') + '" type="button" data-zaklad="' + z.id +
                '" aria-pressed="' + (i === 0) + '">' + esc(z.nazev) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="pzm-panel">' +
          /* ZPÁTKY NA POZEMEK — V PRUHU POD MAPOU, NE NA MAPĚ.
             Mapa jde posouvat a přibližovat, ale nic nevedlo zpátky: kdo
             si odjel podívat se, kudy se k pozemku jede, musel stránku
             načíst znovu, aby ho zase našel. Velká mapa na úvodu na to má
             „Celá ČR", výběr okolí „Ukázat okruh"; tady nebylo nic.

             PROČ POD MAPOU. Nejdřív to bylo plovoucí tlačítko vpravo
             nahoře — a leželo na přibližování (naměřeno 8 px překryvu na
             390px displeji). Přesunulo se tedy dolů vlevo, kde bylo
             volno, a majitel poslal další snímek: pořád překáží. Má
             pravdu, a problém není v tom, KDE nad mapou stojí: mapa je
             na telefonu vysoká 300 bodů a každý plovoucí ovladač z ní
             ukusuje. Na 430×300 zabíralo 130×44 bodů, tedy 6 % plochy,
             a leželo přes snímek i přes hranice parcel.
             V pruhu pod mapou nepřekáží ničemu a stojí vedle ostatního
             ovládání mapy, kam patří. Ukazuje se dál jen tehdy, když je
             k čemu — dokud je pozemek v záběru, není ho vidět.

             A JE PRVNÍ V PRUHU, NE POSLEDNÍ. „Je pořád na dohled" byla
             nedoložená věta: tlačítko stálo až za podkladem, za vrstvami
             a za posuvníkem průhlednosti. Naměřeno na telefonu 390×844
             po popojetí mapou: mapa končila na 555 px a tlačítko začínalo
             na 828 px — tedy v posledních šestnácti bodech obrazovky,
             a svou výškou 44 px přetékalo 28 px pod okraj. Kdo mapou
             popojel, neviděl ho; majitel ho právem hlásil jako chybějící.
             Hned pod mapou je naopak tam, kde se po něm sáhne. */
          '<button type="button" class="pzm-zpet-btn" id="pzm-zpet" hidden ' +
            'aria-label="Vrátit mapu na pozemek" title="Zpátky na pozemek">' +
            '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>' +
            '<span>Na pozemek</span>' +
          '</button>' +
          /* POPISKY NAD SKUPINAMI. Panel byl řada ovladačů bez jmen:
             dvě pilulky, jedno tlačítko a posuvník vedle sebe, a nic
             neřeklo, co je podklad a co vrstva úřadu. Majitel:
             „s tím nastavením mapy je to suché, chce to vylepšit."
             Verzálky 12/600 jsou týž popisek, jaký nese panel filtrů
             nad výpisem — jedna řeč na celém webu. */

          /* Přepínače vrstev se dopisují, jak které služby odpovídají —
             proto aria-live: kdo nevidí, dozví se, že něco přibylo. */
          '<div class="pzm-grp pzm-grp-v">' +
            '<span class="pzm-cap">Vrstvy úřadů</span>' +
            '<div class="pzm-vr" id="pzm-vr" aria-live="polite">' +
              '<span class="pzm-hleda"><span class="mnb-ceka" aria-hidden="true"></span>Zkouším mapové vrstvy úřadů…</span>' +
            '</div>' +
          '</div>' +
          /* POSUVNÍK PRŮHLEDNOSTI TU BYL 30. 10. DOPOLEDNE A ODPOLEDNE
             UŽ NE. Majitel: „ta průhlednost je zbytečná, odstraň ji."
             Vrstvy úřadů se kreslí s KRYTÍ_VRSTVY (viz níž) a nedá se
             to měnit — což je i tak to, co s tím skoro každý udělal:
             nechal, jak to je. Kdo chce vidět, co je pod vrstvou,
             vypne ji jedním klepnutím na tutéž dlaždici. */
        '</div>' +
        /* ODKUD TEN BOD JE. Dokud to stránka neřekla, četl se špendlík
           jako zaměřené místo nemovitosti — a u inzerátů to zaměřené
           místo nikdo nezná. Věta se vypisuje jen tam, kde je bod
           opravdu dopočítaný; u dražeb a ÚZSVM, které souřadnice
           posílají, se nic nepíše, protože by to lhalo opačným
           směrem. */
        (PRESNOST_TEXT[d.pz]
          ? '<p class="pzm-presnost">' + PRESNOST_TEXT[d.pz] + '</p>' : '') +
        '<p class="pzm-popis" id="pzm-popis" hidden></p>' +
        '<div class="pzm-leg" id="pzm-leg" hidden></div>' +
      '</div>' +
      /* SOUŘADNICE A NAVIGACE POD MAPOU. Na prohlídku se jezdí autem
         a do navigace se zadává bod, ne „okres Benešov". Stránka
         souřadnice zná — staví z nich mapu i odkazy do katastru —
         a dřív je vypisovala nahoře mezi parametry, tedy dva tisíce
         pixelů od mapy. Tady jsou v kontextu: pod obrázkem místa,
         vedle ostatního ovládání mapy.
         Podoba je ta, kterou berou Mapy.cz, Google i Seznam navigace:
         desetinné stupně s TEČKOU a čárkou mezi nimi. S desetinnou
         čárkou by se při vložení rozpadly na čtyři čísla. */
      sourHtml(d) +
      /* Odkaz na plán obce zůstává i kdyby žádná vrstva nejela: územní plán
         vydává každá obec zvlášť a to, co je v celostátní vrstvě, nemusí být
         to, co platí na úřadě. Tohle je jediná věta na stránce, která se
         nesmí ztratit — proto stojí mimo mapu, ne v ní. */
      '<p class="pzm-pod">Vrstvy jsou náhled z veřejných služeb úřadů, ne potvrzení. Rozhoduje platný výkres na úřadě — ' +
        '<a href="' + esc(planHledatUrl(d)) + '" target="_blank" rel="noopener">' + esc(planHledatText(d)) + VEN + '</a>.</p>';
  }

  /** Zapne mapu v detailu. Bez Leafletu ukáže aspoň nehybný snímek. */
  function zapniMapu(d) {
    var obal = document.getElementById('pzm');
    if (!obal) return;
    /* Druhá pojistka k počítadlu výš: na rám, který už mapu má, se
       podruhé sahat nesmí. Leaflet si značku nechává v _leaflet_id. */
    if (obal._leaflet_id) return;
    var L = global.L;
    if (!L || !L.map) {
      /* Leaflet se nenačetl (blokovaný skript, offline). Prázdný rám by
         vypadal jako rozbitá stránka, tak tam dáme tentýž snímek jako
         nahoře — statický, ale poctivý. */
      obal.innerHTML = global.PK_SNIMEK
        ? global.PK_SNIMEK.html(d, { sirka: 640, vyska: 400, barva: TYPE[d.type].color, id: 'pzmfb' })
        : '';
      obal.classList.add('pzm-nahrada');
      return;
    }

    if (!ZAKLADY.length) { obal.hidden = true; return; }
    var z = global.PK_SNIMEK && global.PK_SNIMEK.priblizeni ? global.PK_SNIMEK.priblizeni(d, 640, 420) : 16;
    var m = L.map('pzm-mapa', {
      center: [d.lat, d.lng], zoom: Math.max(13, Math.min(18, z)),
      /* Kolečko myši se nezabírá hned: stránka je dlouhá a mapa uprostřed,
         která při rolování začne zoomovat, je past. Povolí se, až člověk
         do mapy klepne — tím dal najevo, že s ní pracuje. */
      /* Zoom si Leaflet sám dává vlevo nahoru — tedy do pruhu u levého
         okraje displeje, kde telefon poslouchá gesto „zpět", a pod
         připíchnutou hlavičku. Vpravo dole je volno (zvětšení na celou
         obrazovku sedí vpravo nahoře) a obě ostatní mapy na webu už to
         tak mají. */
      scrollWheelZoom: false, zoomControl: false
    });
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Přiblížit', zoomOutTitle: 'Oddálit' }).addTo(m);
    m.on('click', function () { m.scrollWheelZoom.enable(); });
    global.PK_PZ_MAPA = m;

    /* Tlačítko „Na pozemek" se ukáže, až se pohled od značky odlepí.
       Rozhoduje o tom VIDITELNOST ZNAČKY, ne vzdálenost v kilometrech:
       dokud je pozemek v záběru, člověk ví, kde je, a nic nepotřebuje.
       Přibližování se počítá taky — na dvacetinásobek oddálená mapa má
       značku pořád „v záběru", jenže to už je pohled na okres. */
    var domaStred = L.latLng(d.lat, d.lng);
    var domaZoom = m.getZoom();
    var zpetBtn = document.getElementById('pzm-zpet');
    /** Jsme na tom pohledu, se kterým stránka otevřela? */
    function jsmeDoma() {
      return m.getBounds().pad(-0.12).contains(domaStred)
        && Math.abs(m.getZoom() - domaZoom) < 1.5;
    }
    /* KDYŽ MAPOU POHNE WEB SÁM, POSUNE SE S NÍ I DOMOV.
       Katastrální hranice se zapínají samy (níž v tomhle souboru) a
       kreslí se až od přiblížení 16 — na velkém pozemku přitom stránka
       otevírá na 15, takže si je mapa sama přiblíží. „Domov" se ale
       zapamatoval při zakládání mapy, tedy PŘED tím přiblížením, a
       tlačítko „Na pozemek" pak vracelo na pohled, který člověk nikdy
       neviděl — o stupeň dál, a s katastrem, který v něm zmizí.
       Naměřeno v CI 4. 11. na pozemku Dívčice (23,8 ha): stránka
       otevřela na 15, vrstva ji přiblížila na 16 a stisk vrátil 15.
       Posouvá se jen dokud je člověk doma: jakmile si odjede sám, je
       domov jeho výchozí pohled a nikdo mu s ním nehýbe. */
    function posunDomov(z) { if (jsmeDoma()) domaZoom = z; }
    function hlidejZpet() {
      if (!zpetBtn) return;
      zpetBtn.hidden = jsmeDoma();
    }
    m.on('moveend zoomend', hlidejZpet);
    hlidejZpet();
    if (zpetBtn) {
      /* ANIMOVAT SE SMÍ JEN KRÁTKÁ CESTA — a není to vkus, je to vada.
         ----------------------------------------------------------------
         Stálo tu `{ animate: true }` bez výjimky. Naměřeno v CI 5. 11.
         (běh 41970801758) instrumentací, která u každého volání zapisuje
         střed PŘED a PO, s časem:

           t=2587  setView na pozemek  49.13217,14.32699 → (beze změny)
           t=2587  panBy −933/+1423 px, animate:true  ← Leaflet uvnitř
           t=2674  moveend → 49.11217,14.30700   ← mapa DORAZILA, správně
           t=2853  moveend → 49.10304,14.29785   ← a za 179 ms odjela

         Mezi 2674 a 2853 není ANI JEDNO volání, kterým se mapou hýbe.
         Co se stalo: posun 1 423 px je mnohem víc, než je rám mapy
         (348×300 px), takže Leaflet animovaný posun odmítne dokončit
         a usadí mapu skokem — ale `panBy`, které si sám předtím
         rozjel, pak dojede a odtáhne ji o svůj posun. Člověk vidí, jak
         mu mapa z pozemku sama uteče, a tlačítko „Na pozemek" zůstane
         viset.

         Krátká cesta se animovat má: je to ta jemná oprava, když se
         člověk odsune o kousek. Dlouhá ne — klouzat tři obrazovky není
         ani příjemné. Animuje se proto jen tehdy, když se posun vejde
         do rámu mapy; jinak skok. Tím se Leaflet nikdy nedostane do
         situace, kdy animaci sám odmítne. */
      zpetBtn.addEventListener('click', function () {
        var blizko = false;
        try {
          var odkud = m.latLngToContainerPoint(m.getCenter());
          var kam = m.latLngToContainerPoint(domaStred);
          var r = m.getSize();
          blizko = Math.abs(kam.x - odkud.x) <= r.x && Math.abs(kam.y - odkud.y) <= r.y;
        } catch (e) { blizko = false; }
        m.setView(domaStred, domaZoom, { animate: blizko });
        hlidejZpet();
      });
    }

    // podklad
    var zaklad = null;
    function nastavZaklad(id) {
      var def = ZAKLADY.filter(function (x) { return x.id === id; })[0] || ZAKLADY[0];
      if (zaklad) m.removeLayer(zaklad);
      zaklad = L.tileLayer(def.url, { attribution: def.uvedeni, maxZoom: def.max }).addTo(m);
      zaklad.bringToBack();
      obal.querySelectorAll('.pzm-z').forEach(function (b) {
        var on = b.getAttribute('data-zaklad') === def.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    nastavZaklad(ZAKLADY[0].id);
    obal.querySelectorAll('.pzm-z').forEach(function (b) {
      b.addEventListener('click', function () { nastavZaklad(b.getAttribute('data-zaklad')); });
    });

    /* Měřítko není ozdoba: u pozemku je to jediné, z čeho se dá na mapě
       poznat, jestli je ta parcela jako zahrádka, nebo jako pole. */
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(m);

    /* A PÍŠE SE ČESKY. Leaflet do měřítka napíše „100 m" s obyčejnou
       mezerou, takže se číslo může odtrhnout od jednotky — a to je
       pravidlo, které web drží všude jinde (scripts/sazba.mjs při
       sestavení, 20 840 nezlomitelných mezer). Tady se při sestavení
       nedá udělat nic: ten text vzniká až v prohlížeči a Leaflet si ho
       přepisuje při KAŽDÉM pohybu mapy, takže jednorázová oprava by
       vydržela do prvního posunu. Hlídá se to proto pozorovatelem.
       (CSS by to neřešilo: scripts/test-sazba-dom.mjs čte texty v DOM,
       ne vypočtené styly — a právem, protože pravidlo je o textu.) */
    var meritko = m.getContainer().querySelector('.leaflet-control-scale');
    if (meritko && global.MutationObserver) {
      var srovnejMeritko = function () {
        [].forEach.call(meritko.querySelectorAll('.leaflet-control-scale-line'), function (e) {
          var t = e.textContent;
          /* Druhý průchod (ten, který si pozorovatel vyvolá sám) už
             obyčejnou mezeru nenajde, takže se smyčka zastaví. */
          var novy = t.replace(/(\d)[ \t]+(?=[a-zA-Z])/g, '$1\u00a0');
          if (novy !== t) e.textContent = novy;
        });
      };
      new global.MutationObserver(srovnejMeritko)
        .observe(meritko, { childList: true, subtree: true, characterData: true });
      srovnejMeritko();
    }

    /* KOLO NEJISTOTY — a je to to, co majitel nahlásil 19. 12.:
       „vyznačený bod nesedí na místo, kde je nemovitost, ale je trochu
       vedle." Špendlík je ostrý tvar a tvrdí „tady to je". U nabídek,
       kde souřadnice nejsou od zdroje, ale dopočítané z adresy (pole
       `pz`), to není pravda: bod je na ulici, nebo ve středu obce.
       Kolo kolem něj ukáže, o jak velkém okolí se mluví — a špendlík
       zůstává, protože je to pořád nejlepší odhad středu.
       Poloměry: ulice 180 m (běžná délka úseku ulice v zástavbě),
       obec 900 m (poloměr průměrné české obce). Obojí je řád, ne
       měření — proto přerušovaná čára, ne plný kruh. */
    /* KOLO JEN TAM, KDE SE VEJDE DO MAPY (19. 12. 2026, podruhé).
       Napoprvé tu kolo bylo u obou přesností a u obce mělo 900 m, tedy
       1,8 km napříč. Aby bylo vidět, mapa se na ně oddalovala — a tím
       se 2 059 stránek ze 3 361 otevíralo v měřítku 1 km, odkud
       nemovitost nevidíte. Majitel to nahlásil obratem jako „mapa
       blbne". Měl pravdu: poctivost, kterou nejde použít, není
       poctivost, je to jen horší mapa.
       Zůstává proto kolo u BODU NA ULICI, kde má 180 m a do mapy se
       vejde při témž přiblížení, jaké by stránka měla tak jako tak.
       U obce ho nahrazuje věta pod mapou — ta řekne totéž a nic
       nerozbije. Mapa se kvůli kolu nikam neposouvá. */
    var PRESNOST_METRY = { u: 180 };
    var okruh = PRESNOST_METRY[d.pz];
    if (okruh) {
      L.circle([d.lat, d.lng], {
        radius: okruh, interactive: false,
        color: TYPE[d.type].color, weight: 1.5, opacity: 0.55, dashArray: '5 5',
        fillColor: TYPE[d.type].color, fillOpacity: 0.07,
      }).addTo(m);
    }

    // špendlík na bodu z dat
    L.marker([d.lat, d.lng], {
      keyboard: false,
      icon: L.divIcon({ className: 'pzm-pin', iconSize: [26, 34], iconAnchor: [13, 34],
        html: '<svg viewBox="-14 -36 28 38" width="26" height="34" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M0 0C-7 -12 -12 -18 -12 -25 A12 12 0 1 1 12 -25 C12 -18 7 -12 0 0Z" fill="' + TYPE[d.type].color +
          '" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><circle cx="0" cy="-25" r="4.6" fill="#fff"/></svg>' })
    }).addTo(m);

    // ——— vrstvy úřadů ———
    var vrstvy = document.getElementById('pzm-vr');
    var popis = document.getElementById('pzm-popis');
    /* JEDNO KRYTÍ PRO VŠECHNY VRSTVY, NEMĚNNÉ. Šedesát pět procent je
       hodnota, se kterou se vrstva čte a zároveň je pod ní vidět
       letecký snímek; byla to výchozí poloha zrušeného posuvníku. */
    var KRYTI_VRSTVY = 0.65;
    var zive = {};          // id → Leaflet vrstva, jen ty zapnuté
    var pridano = 0;

    /* JMÉNO ZŮSTÁVÁ, PRÁCE SE ZMĚNILA. Funkce se jmenovala podle
       krytí, protože ho nastavovala podle posuvníku. Posuvník je
       pryč (viz výš) a zbylo to podstatnější: hláška o vrstvě, která
       je sice zapnutá, ale v tomhle přiblížení se nekreslí. */
    function prepocitejKryti() {
      /* ZAPNUTÁ VRSTVA, KTEROU NENÍ VIDĚT. Katastr kreslí hranice parcel
         až od zoomu 16; nad tím je snímek prázdný. Přepínač přitom
         svítí, takže to vypadá, že vrstva nefunguje — a přesně tak to
         přišlo jako stížnost („a tady chybí rozdělení parcel"). Mapa se
         sama přiblíží ve chvíli zapnutí, ale kdo si pak oddálí, aby
         viděl okolí, spadne pod hranici znovu a nic mu to neřekne.
         Tak to řekneme — a dáme to na jedno klepnutí zpátky. */
      if (popis) {
        var texty = [], daleko = [];
        Object.keys(zive).forEach(function (k) {
          if (zive[k]._pkPopis) texty.push(zive[k]._pkPopis);
          var def = zive[k]._pkDef;
          if (def && def.odPriblizeni && m.getZoom() < def.odPriblizeni) daleko.push(def);
        });
        popis.textContent = texty.join(' ');
        popis.hidden = !texty.length && !daleko.length;
        if (daleko.length) {
          var jmena = daleko.map(function (x) { return x.nazev; });
          var potreba = Math.max.apply(null, daleko.map(function (x) { return x.odPriblizeni; }));
          var rada = document.createElement('span');
          rada.className = 'pzm-daleko';
          var veta = document.createElement('span');
          veta.textContent = (jmena.length === 1 ? jmena[0] + ' se' : jmena.join(' a ') + ' se')
            + ' v tomhle přiblížení nekreslí — úřady je vydávají až zblízka.';
          var tl = document.createElement('button');
          tl.type = 'button';
          tl.className = 'pzm-priblizit';
          tl.textContent = 'Přiblížit';
          tl.addEventListener('click', function () { posunDomov(potreba); m.setZoom(potreba); });
          rada.appendChild(veta);
          rada.appendChild(tl);
          popis.appendChild(rada);
        }
      }
    }
    /* Bez tohohle by se hláška objevila jen ve chvíli zapnutí vrstvy.
       Oddálení je ale právě ten okamžik, kdy hranice zmizí. */
    m.on('zoomend', prepocitejKryti);

    /* VYSVĚTLIVKY. Zapnutý územní plán je bez klíče jen barevná skvrna.
       Obrázek vydává sama služba; když ho nevydá, nesmí zbýt prázdný
       rámeček s popiskem — zmizí celý, stejně jako mizí přepínač vrstvy,
       kterou se nepovedlo načíst. */
    var legendy = document.getElementById('pzm-leg');
    function prepocitejLegendy() {
      if (legendy) legendy.hidden = legendy.querySelectorAll('.pzm-leg-k:not([hidden])').length === 0;
    }
    function pridejLegendu(zapis) {
      if (!legendy || !global.PK_VRSTVY || !global.PK_VRSTVY.legendaAdresa) return;
      var url = global.PK_VRSTVY.legendaAdresa(zapis.sluzba);
      if (!url) return;
      var f = document.createElement('figure');
      f.className = 'pzm-leg-k';
      f.setAttribute('data-id', zapis.def.id);
      f.hidden = true;
      var pop = document.createElement('figcaption');
      pop.textContent = zapis.def.nazev;
      var img = document.createElement('img');
      img.alt = 'Vysvětlivky k vrstvě ' + zapis.def.nazev;
      img.onload = function () { f.hidden = false; prepocitejLegendy(); };
      img.onerror = function () { if (f.parentNode) f.parentNode.removeChild(f); prepocitejLegendy(); };
      f.appendChild(pop); f.appendChild(img);
      legendy.appendChild(f);
      img.src = url;
    }
    function odeberLegendu(id) {
      if (!legendy) return;
      var f = legendy.querySelector('.pzm-leg-k[data-id="' + id + '"]');
      if (f && f.parentNode) f.parentNode.removeChild(f);
      prepocitejLegendy();
    }

    /* Zeptá se služeb na bonitu v pořadí, v jakém jsou v datech — první,
       která odpoví čitelně, platí. Když neodpoví ani jedna, řekne se to;
       mlčet by znamenalo, že si člověk může myslet, že se to načítá. */
    function zjistiBonitu(zapis, vrstva) {
      var sluzby = (zapis.def && zapis.def.sluzby) || [];
      var i = 0;
      function dal() {
        if (i >= sluzby.length) { dopis('Bonitu se u tohohle bodu nepodařilo zjistit — buď tu BPEJ vedená není, nebo služba zrovna neodpovídá.'); return; }
        var u = global.PKBpej.dotazUrl(sluzby[i++], d.lat, d.lng);
        if (!u) { dal(); return; }
        /* NEUKLÁDAT. Odpověď je údaj o JEDNOM konkrétním bodu, který si
           návštěvník vybral — tedy záznam o tom, na který pozemek se
           díval. Nechávat ho ležet v mezipaměti prohlížeče není k ničemu
           dobré (dotaz odejde jednou za zapnutí vrstvy) a je to stopa
           navíc. „no-store" zároveň splňuje pravidlo, které hlídá
           scripts/test-cerstvost.mjs: co se stahuje, se neservíruje ze
           staré kopie. */
        fetch(u, { mode: 'cors', cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; })
          .then(function (t) {
            var o = global.PKBpej.precti(t);
            if (!o.kod && !o.trida) { dal(); return; }
            /* CO SE NAPÍŠE. Kód sám je pětimístné číslo, které člověku
               neřekne nic. Třída ochrany ano, a je to ta odpověď, kvůli
               které se na bonitu ptá: u I. a II. třídy stát vynětí ze
               zemědělského půdního fondu povoluje jen výjimečně, takže
               se na takovém poli nestaví, i kdyby to územní plán
               dovoloval. Proto se u nich píše i ta věta.
               Úřední cena se tu NEPOČÍTÁ — tabulka z vyhlášky 298/2014
               Sb. v repozitáři není a vymýšlet ceny půdy web nesmí. */
            var v = [];
            if (o.kod) v.push('BPEJ na tomhle místě: ' + o.kod + '.');
            if (o.trida === 'I.' || o.trida === 'II.') {
              v.push('Třída ochrany ' + o.trida + ' — nejkvalitnější půda, vynětí ze'
                + ' zemědělského půdního fondu stát povoluje jen výjimečně.');
            } else if (o.trida) {
              v.push('Třída ochrany ' + o.trida + ' z pěti (I. je nejkvalitnější).');
            }
            dopis(v.join(' '));
          })
          .catch(function () { dal(); });
      }
      function dopis(veta) {
        if (!zive[zapis.def.id]) return;          // mezitím si ji vypnul
        vrstva._pkPopis = (zapis.def.popis || '') + ' ' + veta;
        prepocitejKryti();
      }
      dal();
    }

    function pridejPrepinac(zapis) {
      var def = zapis.def;
      /* PŘI OPAKOVÁNÍ SE UŽ PŘIDANÁ VRSTVA PŘESKAKUJE. „Zkusit znovu"
         dozkouší všechny vrstvy, i ty, které vyšly napoprvé — kdyby se
         jejich přepínač přidal podruhé, měl by člověk na panelu dvojí
         katastr a zapnutá vrstva by se odpojila od svého tlačítka. */
      if (vrstvy.querySelector('.pzm-v[data-id="' + def.id + '"]')) return;
      if (!pridano++) vrstvy.innerHTML = '';
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pzm-v';
      b.setAttribute('data-id', def.id);
      b.setAttribute('aria-pressed', 'false');
      /* ZNAČKA U KAŽDÉ VRSTVY. Pět stejných pilulek vedle sebe se
         rozliší až přečtením; se značkou se pozná tvar dřív než text —
         týž důvod, pro který ji má každý ovladač nad výpisem. */
      b.innerHTML = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="'
        + (IKONY_VRSTEV[def.id] || '#i-vrstvy') + '"/></svg><span></span>';
      b.lastChild.textContent = def.nazev;
      b.addEventListener('click', prepni);
      function prepni() {
        if (zive[def.id]) {
          m.removeLayer(zive[def.id]);
          delete zive[def.id];
          b.classList.remove('on');
          b.setAttribute('aria-pressed', 'false');
          odeberLegendu(def.id);
        } else {
          var v = global.PK_VRSTVY.leafletVrstva(zapis, L);
          if (!v) return;
          v._pkPopis = def.popis || '';
          v._pkDef = def;
          v.setOpacity(KRYTI_VRSTVY);
          v.addTo(m);
          zive[def.id] = v;
          b.classList.add('on');
          b.setAttribute('aria-pressed', 'true');
          /* Katastrální mapa se kreslí až od určitého přiblížení. Když se
             zapne z výšky, nestane se nic a vypadá to jako rozbité —
             tak se mapa přiblíží sama, aby bylo co vidět. */
          if (def.odPriblizeni && m.getZoom() < def.odPriblizeni) {
            posunDomov(def.odPriblizeni);
            m.setZoom(def.odPriblizeni);
          }
          pridejLegendu(zapis);
          /* BONITA: KE KRESBĚ PATŘÍ I ČÍSLO.
             Vrstva BPEJ obarví půdu, ale kód nenese — dlaždice je obrázek.
             Kdo si ji zapne, ptá se „jaká je tady půda", a na to se dá
             odpovědět přesně: zeptat se téže služby na TENHLE bod
             (GetFeatureInfo) a vypsat kód, který vrátí.

             Dotaz odchází až teď, tedy po vyžádání vrstvy — žádný nový
             cizí server nad rámec toho, o co si člověk právě řekl.

             Úřední cena se z kódu NEPOČÍTÁ: tabulka je v příloze vyhlášky
             298/2014 Sb. a v repozitáři není. Vypsat se dá kód, ne cena.
             Čtení odpovědi hlídá scripts/test-bpej.mjs. */
          if (def.id === 'bpej' && global.PKBpej && typeof fetch === 'function'
              && typeof d.lat === 'number' && typeof d.lng === 'number') {
            zjistiBonitu(zapis, v);
          }
        }
        prepocitejKryti();
      }
      vrstvy.appendChild(b);
      /* HRANICE PARCEL SE ZAPNOU ROVNOU.
         Vlastní obrys pozemku v datech nemáme, takže po dojezdu na mapu
         stál uprostřed jen špendlík — a na otázku „kde přesně ten
         pozemek začíná a končí" neodpověděl. Hranice z katastru to
         řeknou, jenže dokud byly schované za přepínačem, většina lidí
         se k nim nedostala: nevědí, že je co zapnout.
         Zapíná se JEN tahle jediná vrstva. Územní plán ani záplavy
         přes snímek samy od sebe nepatří — ty si člověk vyžádá. */
      if (def.id === 'katastr' && !zive[def.id]) prepni();
    }

    /* ZKUSIT ZNOVU, MÍSTO ČEKÁNÍ NA PŘÍŠTÍ NÁVŠTĚVU.
       Mrtvá vrstva se pamatuje v sessionStorage na půl hodiny
       (js/mapove-vrstvy.js), aby se u každého dalšího pozemku nečekalo
       znovu pět vteřin na službu, která stejně neodpoví. Hláška to ale
       říkala doslova — „zkusíme to znovu, až sem přijdete příště" —
       a člověk, kterému zrovna spadl územní plán, neměl jak si ho
       vyžádat. Výpadky těch služeb bývají krátké, takže tlačítko
       většinou stačí.
       Opakování je PŘÍDAVNÉ: paměť se zapomene, dozkouší se všechno
       a přepínače, které na panelu už jsou, se přeskočí (viz
       pridejPrepinac). Zapnutá vrstva tím o nic nepřijde. */
    function poznamkaPryc() {
      var st = vrstvy.querySelectorAll('.pzm-nic');
      for (var i = 0; i < st.length; i++) st[i].parentNode.removeChild(st[i]);
    }
    function pozn(text, lzeZnovu) {
      var s = document.createElement('span');
      s.className = 'pzm-nic';
      s.textContent = text;
      if (lzeZnovu) {
        var b = document.createElement('button');
        b.type = 'button';
        /* VLASTNÍ VZHLED NEDOSTÁVÁ. Vložený styl předlohy jde do 1 941
           stránek a jeho strop (40 kB zdroje) je skoro plný — dvě nová
           pravidla ho přetáhla o 79 znaků a zkouška scripts/test-vlozeny-styl.mjs
           to ohlásila. `pzm-z` je drobné tlačítko, které v ovládání mapy
           už existuje, a sedí sem: je to podnět, ne hlavní akce.
           `pzm-znovu` zůstává bez pravidla, jen jako úchyt pro zkoušku. */
        b.className = 'pzm-z pzm-znovu';
        b.textContent = 'Zkusit znovu';
        b.addEventListener('click', function () {
          b.disabled = true;
          b.textContent = 'Zkouším…';
          if (global.PK_VRSTVY.zapomen) global.PK_VRSTVY.zapomen();
          nabidniVrstvy();
        });
        s.appendChild(document.createTextNode(' '));
        s.appendChild(b);
      }
      vrstvy.appendChild(s);
    }
    function nabidniVrstvy() {
      global.PK_VRSTVY.pripravene({ lat: d.lat, lng: d.lng }, pridejPrepinac).then(function (vse) {
        var mrtve = (vse && vse.mrtve) || [];
        poznamkaPryc();
        if (!vse.length) {
          /* Nula vrstev. Mlčet by bylo horší než to říct: člověk by čekal
             přepínače, které nikdy nepřijdou. Věta říká, co se stalo, a ne
             že je něco s jeho pozemkem. */
          if (!pridano) vrstvy.innerHTML = '';
          pozn('Vrstvy úřadů teď neodpovídají. Mapa i tak funguje; územní'
            + ' plán obce najdete odkazem pod mapou.', true);
          return;
        }
        /* Něco jede, něco ne. Když se z pěti přepínačů ukáže jeden a nikde
           nestojí proč, vypadá nabídka náhodně — a člověk neví, jestli
           územní plán neumíme, nebo jestli se právě něco pokazilo. */
        if (mrtve.length) {
          /* Celá slova, ne lepení koncovky: „neodpovídá" + „jí" dalo
             „neodpovídájí". Čeština se koncovkami nedolepuje. */
          pozn(mrtve.length === 1
            ? 'Vrstva ' + mrtve[0] + ' teď neodpovídá.'
            : 'Vrstvy ' + mrtve.join(', ') + ' teď neodpovídají.', true);
        }
      }).catch(function () {
        poznamkaPryc();
        if (!pridano) vrstvy.innerHTML = '';
      });
    }

    /* VRSTVY ÚŘADŮ SE DOTAHUJÍ AŽ TEĎ — tedy až se staví mapa, a ta se
       staví teprve, když je na dohled (viz pripravMapu níž). Nahoře na
       stránce je cena, popis a vybavení, takže kdo nedoroluje, nestáhne
       nic.
       Změřeno (Object.defineProperty na window, telefon 390 i monitor
       1280): PK_VRSTVY se při načtení nepřečte ANI JEDNOU a po rolování
       k mapě dvakrát; PKBpej se čte teprve tehdy, až vrstvy vrátí
       přepínač BPEJ. Dohromady 3 410 B brotli (mapove-vrstvy 1 892,
       bpej 1 518) na každé z 1 949 stránek.
       BPEJ SE DOTAHUJE SPOLU S VRSTVAMI, ne vlastním spouštěčem: čte se
       uvnitř pridejPrepinac(), tedy ve chvíli, kdy už se přepínače
       kreslí — a čekat tam na stažení by znamenalo přepínač, který
       chvíli nefunguje.
       Když se dotažení nepovede, vrstvy se chovají jako dřív, tedy jako
       by modul nebyl: řádek se vyprázdní a mapa jede dál. */
    Promise.all([
      dotahniModul('vrstvy', 'PK_VRSTVY').catch(function () { return false; }),
      dotahniModul('bpej', 'PKBpej').catch(function () { return false; }),
    ]).then(function () {
      if (global.PK_VRSTVY) nabidniVrstvy();
      else vrstvy.innerHTML = '';
    });

    /* VELIKOST MAPY. Jedno „invalidateSize" po 60 ms nestačí: na telefonu
       se výška mění ještě dlouho potom (načtou se písma, doskáče lišta
       prohlížeče, rozbalí se panel s přepínači). Leaflet si přitom
       velikost pamatuje z okamžiku, kdy vznikl — a pak kreslí dlaždice
       jen na část plochy a nahoře i dole zůstane pruh pozadí.
       Tentýž kámen úrazu jako u výběru místa na hlavní stránce, kde
       panel po otevření povyrostl a mapa o tom nevěděla. */
    function premer() { try { m.invalidateSize({ pan: false }); } catch (e) {} }

    /* Zvětšení na celou obrazovku. Velikost dotáhne premer() přes
       ResizeObserver, takže se tu o ni nikdo starat nemusí. */
    var celaBtn = document.getElementById('pzm-cela');
    /* IKONA SE MUSÍ PŘEKLOPIT TAKY. Tlačítko nemá žádný text — veze
       jedinou ikonu se čtyřmi rohy mířícími VEN, tedy „zvětšit". Po
       zvětšení se měnil jen popisek pro odečítač a bublina na myši,
       zatímco ikona dál zvala ke zvětšení mapy, která už přes celou
       obrazovku byla. U tlačítka bez textu je ikona celé jeho sdělení,
       takže to nebyla kosmetika, ale nepravdivý ovladač: vedle sebe
       stálo „Zmenšit mapu zpět do stránky" a šipky ven.
       Rohy se proto obracejí dovnitř. */
    function nastavCelou(zap) {
      obal.classList.toggle('pzm-cela-zap', zap);
      document.body.classList.toggle('pzm-cela-telo', zap);
      if (celaBtn) {
        celaBtn.setAttribute('aria-label', zap ? 'Zmenšit mapu zpět do stránky' : 'Zvětšit mapu na celou obrazovku');
        celaBtn.title = zap ? 'Zpět do stránky' : 'Na celou obrazovku';
        /* Od 25. 12. nese tlačítko i text — ten musí říkat totéž co
           ikona, jinak by u zvětšené mapy stálo „Zvětšit mapu". */
        var popis = celaBtn.querySelector('span');
        if (popis) popis.textContent = zap ? 'Zmenšit mapu' : 'Zvětšit mapu';
        /* Tvar se nepřepisuje, přepíná se JMÉNO ikony ze sady. Dokud
           se kreslilo na místě, měnil se tu atribut d — po přechodu na
           sadu by querySelector('path') nenašel nic a tlačítko by po
           zvětšení zůstalo s ikonou „zvětšit". */
        var pouziti = celaBtn.querySelector('use');
        if (pouziti) pouziti.setAttribute('href', zap ? IK_DOVNITR : IK_VEN);
      }
      zmerDno();
      setTimeout(premer, 60);
      setTimeout(premer, 320);
      setTimeout(zmerDno, 340);
    }
    /* KDO MAPU KRESLÍ, MÁ BÝT VIDĚT. Ve zvětšení leží mapa přes celou
       obrazovku a ovládání nad ní plave v kartách u spodního okraje —
       jenže přesně tam Leaflet staví měřítko a uvedení zdrojů (Esri,
       ČÚZK). Zpod karet se proto zvednou právě o jejich výšku; tu
       nejde napsat do stylu, protože se mění s počtem vrstev i délkou
       věty o přesnosti, a tak se změří tady a předá stylu proměnnou. */
    function zmerDno() {
      if (!obal.classList.contains('pzm-cela-zap')) {
        obal.style.removeProperty('--pzm-dno');
        return;
      }
      var vys = 0;
      ['pzm-panel', 'pzm-presnost', 'pzm-leg'].forEach(function (t) {
        var e = obal.querySelector('.' + t);
        if (e && !e.hidden) { var r = e.getBoundingClientRect(); if (r.height) vys += r.height + 12; }
      });
      obal.style.setProperty('--pzm-dno', Math.round(vys) + 'px');
    }
    if (global.ResizeObserver) {
      try { new ResizeObserver(zmerDno).observe(obal); } catch (e) {}
    }
    if (celaBtn) celaBtn.addEventListener('click', function () {
      nastavCelou(!obal.classList.contains('pzm-cela-zap'));
    });
    /* Escape zavírá. Bez toho je na počítači mapa přes celou obrazovku
       past: jediná cesta ven je trefit malé tlačítko v rohu. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && obal.classList.contains('pzm-cela-zap')) nastavCelou(false);
    });
    setTimeout(premer, 60);
    setTimeout(premer, 600);
    if (global.ResizeObserver) {
      try { new ResizeObserver(premer).observe(document.getElementById('pzm-mapa')); } catch (e) {}
    }
    global.addEventListener('resize', premer);
    global.addEventListener('orientationchange', function () { setTimeout(premer, 250); });
  }

  /* MAPOVÁ KNIHOVNA SE DOTAHUJE, AŽ JE MAPA NA DOHLED.
     Naměřeno: vendor/leaflet/leaflet.js má 144 kB, přes drát (brotli)
     36,1 kB — a stránka pozemku si ho dřív brala značkou <script defer>
     ve všech 2 001 případech, tedy i u každého, kdo k mapě dolů nikdy
     nesjede. Mapa je na stránce pod cenou, popisem a vybavením.

     Tahle funkce dřív Leaflet NENAČÍTALA, jen na něj čekala v cyklu po
     100 ms a po šesti sekundách to vzdala. Teď se o načtení stará sama.

     HOTOVO() SE VOLÁ I PŘI NEÚSPĚCHU, a to schválně: o tom, co se stane
     bez knihovny, rozhoduje zapniMapu() — vloží do rámu tentýž nehybný
     snímek jako nahoře, protože prázdný rám vypadá jako rozbitá stránka.
     První podoba téhle změny volala hotovo() jen při úspěchu a tím tu
     náhradu vyřadila; chytil to test-mapa-pozemku.mjs, oddíl E.

     Adresa stojí v <meta name="pk-leaflet" data-src>, ne tady, aby jí
     scripts/orazitkuj-verze.mjs dalo razítko ?v= jako každému jinému
     odkazu; bez razítka by se po výměně knihovny vracejícím návštěvníkům
     servírovala stará. */
  /* ODLOŽENÝ MODUL: TÁŽ ÚMLUVA JAKO NA ÚVODNÍ STRÁNCE.
     Adresa stojí v `<meta name="pk-odlozeny" data-klic="…" data-src="…">`,
     takže jí scripts/orazitkuj-verze.mjs dá razítko ?v= jako každému
     jinému odkazu. Slib se schovává, aby se modul nestahoval dvakrát
     (stránka se vykresluje dvakrát — z handoffu a pak z plných dat).
     Když se stažení nepovede, slib se SMAŽE: příští pokus to zkusí
     znovu, místo aby se opíral o odmítnutý slib. */
  var moduly = {};
  function dotahniModul(klic, jmeno) {
    if (global[jmeno]) return Promise.resolve(true);
    if (moduly[klic]) return moduly[klic];
    var zn = document.querySelector('meta[name="pk-odlozeny"][data-klic="' + klic + '"]');
    var adresa = zn && zn.getAttribute('data-src');
    if (!adresa) return Promise.resolve(false);
    moduly[klic] = new Promise(function (dej, chyba) {
      var s = document.createElement('script');
      s.src = adresa;
      s.onload = function () { dej(!!global[jmeno]); };
      s.onerror = function () { delete moduly[klic]; chyba(new Error(klic)); };
      document.head.appendChild(s);
    });
    return moduly[klic];
  }

  var leafletSlib = null;   // null = nezkoušeno; jinak Promise<boolean>
  function sLeafletem(hotovo) {
    if (global.L && global.L.map) return hotovo();
    if (!leafletSlib) {
      leafletSlib = new Promise(function (dej) {
        /* STYL SE DOTAHUJE SPOLU S KNIHOVNOU, ne značkou <link> v hlavičce.
           Naměřeno pokrytím stylů: vendor/leaflet/leaflet.css má 14 806 B
           a na stránce pozemku se z něj použije 0 B — mapa je dole pod
           cenou, popisem a vybavením a staví se teprve, až je na dohled.
           Přesto ten soubor blokoval první vykreslení na 2 055 stránkách.
           Teď jde dolů až s knihovnou, a to PŘED ní: Leaflet si po startu
           měří rozměry dlaždic, a kdyby styl dorazil až po něm, byly by
           chvíli posunuté. Proto se na dojetí stylu čeká — ale jen do
           chvíle, než se ohlásí; chyba ani tady běh nezastaví, o náhradní
           podobu se stará zapniMapu(). */
        var styl = document.querySelector('meta[name="pk-leaflet-css"]');
        var adresaStylu = styl && styl.getAttribute('data-src');
        function knihovna() {
          var zn = document.querySelector('meta[name="pk-leaflet"]');
          var adresa = (zn && zn.getAttribute('data-src')) || 'vendor/leaflet/leaflet.js';
          var s = document.createElement('script');
          s.src = adresa;
          s.onload = function () { dej(); };
          s.onerror = function () { dej(); };
          document.head.appendChild(s);
        }
        if (!adresaStylu || document.querySelector('link[href^="vendor/leaflet/leaflet.css"]')) {
          knihovna();
          return;
        }
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = adresaStylu;
        l.onload = knihovna;
        l.onerror = knihovna;
        document.head.appendChild(l);
      });
    }
    leafletSlib.then(hotovo);
  }

  /** Mapa se staví, až když je na dohled — nahoře na stránce je cena, ne dlaždice. */
  /* KAŽDÉ VYKRESLENÍ ZAČÍNÁ NOVOU PŘÍPRAVU MAPY — a ta stará se musí
     zahodit. Stránka se vykresluje dvakrát: nejdřív z handoffu (aby
     nebyla chvíli prázdná) a pak znovu z plných dat. Příprava mapy je
     přitom ve dvou krocích, mezi kterými uplyne čas: počká se, až se
     rám dostane do zorného pole, a pak se dotáhne Leaflet. Když druhé
     vykreslení stihne začít dřív, než doběhne stahování Leafletu,
     počkají si na něj DVĚ přípravy — a obě pak zavolají L.map() na
     tomtéž rámu. Ten druhý dostane „Map container is already
     initialized" a stránka skončí chybou v konzoli.
     Počítadlo je proto jediná pravda o tom, které vykreslení je
     aktuální; co je starší, se tiše zahodí. Chytá to test-mapa.mjs
     („stránka neshodila žádnou chybu") — jenže až po klepnutí do mapy,
     tedy v běhu, kde na pořadí závisí. Proto navíc druhá pojistka
     v zapniMapu(). */
  /* STAŽENÍ ULOŽENÝCH NESMÍ ZÁVISET NA TOM, CO SE STIHLO NAČÍST DŘÍV.
     Dřív tu stálo jen `if (global.PKUlozeneUcet && ...sync) sync()`
     — jedna zkouška při vykreslení. Jenže tenhle skript běží už při
     parsování stránky, kdežto js/auth.js má `defer`, takže se vykonává
     teprve po něm: při prvním vykreslení (z ostrůvku dat v HTML) tedy
     PKAuth často ještě není a `sync()` tiše neudělá nic. Důsledek je
     přesně to, čemu měl ten kód zabránit: pozemek uložený na telefonu
     hlásí na počítači „Uložit".
     Naměřeno 23. 10., když na web přišla CSP: načasování se posunulo
     a dvě zkoušky (test-ulozene-ucet, test-poznamky) spadly na tom, že
     ze účtu nestáhl nic — ne na hlavičce, na tomhle závodu. Proto se
     o to pokusí znovu po 'load', kdy už odložené skripty proběhly.
     Pokus se počítá jen ten úspěšný, takže se nestahuje dvakrát. */
  var ulozeneStazeno = false;
  function stahniUlozene(d, favBtn) {
    function srovnejTlacitko() {
      var on = isFav(d);
      favBtn.classList.toggle('on', on);
      var span = favBtn.querySelector('span');
      if (span) span.textContent = on ? 'Uloženo' : 'Uložit';
    }
    function zkus() {
      if (ulozeneStazeno) return true;
      var m = global.PKUlozeneUcet;
      if (!m || !m.sync || !m.prihlasen || !m.prihlasen()) return false;
      ulozeneStazeno = true;
      m.sync().then(function (zmen) { if (zmen) srovnejTlacitko(); }).catch(function () {});
      return true;
    }
    if (zkus()) return;
    if (global.addEventListener) {
      global.addEventListener('load', function () { zkus(); }, { once: true });
      /* A ještě jednou krátce po něm. POZOR NA DŮVOD: `prihlasen()` o žádnou obnovu neříká — je to
         synchronní čtení schránky (js/auth.js:53 a 58). Tohle je
         pojistka proti POŘADÍ SKRIPTŮ, ne proti prošlému tokenu.
         Změřeno 29. 10.: config.js i auth.js mají `defer`, takže
         v `DOMContentLoaded` je PKAuth už přihlášený a první pokus
         uspěje; tahle cesta se dnes nepoužije. Zůstává proto, aby
         změna pořadí skriptů nezabila doplnění z účtu mlčky. */
      global.setTimeout(zkus, 400);
    }
  }

  var mapaVerze = 0;
  function pripravMapu(d) {
    var moje = ++mapaVerze;
    var obal = document.getElementById('pzm');
    if (!obal) return;
    function ted() {
      sLeafletem(function () {
        if (moje !== mapaVerze) return;   // mezitím se vykreslilo znovu
        zapniMapu(d);
      });
    }
    if (!global.IntersectionObserver) { ted(); return; }
    var io = new IntersectionObserver(function (zaznamy) {
      if (moje !== mapaVerze) { io.disconnect(); return; }
      if (!zaznamy.some(function (z) { return z.isIntersecting; })) return;
      io.disconnect();
      ted();
    }, { rootMargin: '300px 0px' });
    io.observe(obal);
  }

  /* POPIS OD MAJITELE SE NIKDE NEUKAZOVAL.
     Formulář u toho pole píše „nepovinné — ale hodně pomůže zájemcům",
     kontrola v prohlížeči po něm chce aspoň větu, server ho uloží (až
     2 000 znaků) a js/main.js ho i načte do d.description. A tím to
     skončilo: v celém webu nebylo ani jedno místo, které by ho vypsalo.
     Majitel tedy psal text, který nikdo nikdy neuvidí.
     U stažených nabídek je text od inzerenta, ne od majitele, a vypisuje
     ho pzPopisInzerentaHtml() z ostrůvku v HTML stránky. Tahle sekce tedy
     patří nabídkám od majitelů — a proto se ptá na obsah, ne na typ.
     Odstavce se zachovají: člověk je psal, ať je má i na stránce. */
  function pzPopisHtml(d) {
    var t = String(d.description == null ? '' : d.description).trim();
    if (!t) return '';
    var odstavce = t.split(/\n\s*\n|\n/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x; });
    if (!odstavce.length) return '';
    return '<h2 class="pz-sect-h">Co o pozemku píše majitel</h2>' +
      '<div class="pz-popis">' + odstavce.map(function (x) {
        return '<p>' + esc(x) + '</p>';
      }).join('') + '</div>';
  }

  /* SÍTĚ SE ČTOU ZE DVOU MÍST A STRÁNKA ZNALA JEN JEDNO.
     Brala jen d.features, což jsou sítě zaškrtnuté majitelem ve
     formuláři. U stažených nabídek je ale robot vytáhl z textu inzerátu
     a uložil jako klíče do d.site — a těch je 1 208 z 1 971. U šedesáti
     procent pozemků tedy stránka o elektřině, vodě, plynu ani příjezdu
     nenapsala ani slovo, ačkoli karta na mapě je ukazovala. A to je
     přesně naopak, než má být: karta je přehled, stránka je místo, kde
     se člověk rozhoduje.
     Spojuje to PKVybaveni.nazvy(), aby obě poloviny webu říkaly totéž.
     U vytaženého textu se ale musí připsat, ODKUD to je: robot čte
     inzerát, nekontroluje pozemek. */
  function pzFeaturesHtml(d) {
    var jmena = (global.PKVybaveni && global.PKVybaveni.nazvy) ? global.PKVybaveni.nazvy(d)
      : (Array.isArray(d.features) ? d.features : []);
    var chips = jmena.map(function (f) {
      return '<span class="pz-feat">' + (FEAT_ICON[f] || '') + esc(f) + '</span>';
    });
    if (d.access) chips.push('<span class="pz-feat pz-feat-acc">' + ACCESS_SVG + esc(d.access) + '</span>');
    if (!chips.length) return '';
    var zTextu = Array.isArray(d.site) && d.site.length;
    return '<h2 class="pz-sect-h">Sítě a vybavení</h2>' +
      '<div class="pz-feats">' + chips.join('') + '</div>' +
      '<p class="pz-feat-zdroj">' + (zTextu
        ? 'Vyčteno z textu inzerátu, ne z úřední evidence — u zdroje si to ověřte.'
        : 'Uvádí majitel pozemku.') + '</p>';
  }

  /* UKONČENÁ STRÁNKA SE UŽ NEPŘEKRESLUJE.
     Generátor na stránku zmizelé nabídky přidá pruh „Tato nabídka už
     není aktuální" a nechá na ní všechno, co o pozemku víme. Je to
     rozhodnutí o TÉHLE adrese: je odložená, nemá se indexovat a nemá
     se tvářit jako živá nabídka. Ve třech případech přitom nabídka
     v datech pořád je — dostala jen jiný soubor (stránky se rozlišují
     otiskem klíče) — a tahle stránka ji pak vykreslila jako živou,
     i když o sobě o kus výš tvrdila opak. Dvě adresy s týmž obsahem
     a jedna z nich si odporuje. Rozhoduje pruh. */
  function strankaUkoncena() {
    return !!document.querySelector('.pz-konec');
  }

  /* PŘESUN ROZHODOVACÍ SADY DO PŘIPNUTÉHO PRUHU (jen ≥1100 px).
     Proč skriptem a ne stylem: `.pz-akce-hlavni` a `.pz-bok` jsou dva
     různé uzly stromu a pruh vpravo zabírá `grid-row:1 / span 99` —
     mřížka do jednoho připnutého prvku dva sourozence z různých míst
     nespojí a `position:fixed` by se při rolování odlepil od ceny.
     Kotva je komentář, ne prázdný <div>: komentář nic nekreslí, takže
     se v levém sloupci po přesunu nedělá mezera navíc.
     Přesun běží ve stejném úkolu jako vykreslení, tedy před prvním
     vykreslením obrazovky — nic se tím neposouvá a CLS se nemění
     (hlídá scripts/test-stabilita.mjs). */
  function pripniAkce(host) {
    var bok = host.querySelector('.pz-bok');
    if (!bok || !global.matchMedia) return;
    /* DO PRUHU JDOU I PARAMETRY, NEJEN AKCE.
       Pruh nesl jenom cenu a dvě tlačítka — karta vysoká 270 px
       v 340px sloupci na stránce, která měří přes tři tisíce.
       Přitom právě tři údaje pod cenou (výměra, cena za metr, druh)
       jsou to, podle čeho se člověk rozhoduje, a v připnutém pruhu
       zůstanou na očích i při rolování popisem. Z pruhu je tím celá
       rozhodovací sada: cena → parametry → akce.
       Na telefonu se neděje nic: `.pz-bok` má `display:contents`
       a kusy se do něj stěhují až od 1100 px, takže pořadí bloků
       (hlídá scripts/test-poradi-pozemku.mjs) zůstává beze změny. */
    var klice = host.querySelector('.pz-klice');
    var nadpisKlicu = klice && klice.previousElementSibling
      && klice.previousElementSibling.classList
      && klice.previousElementSibling.classList.contains('pz-sect-h')
      ? klice.previousElementSibling : null;
    var akce = host.querySelector('.pz-akce-hlavni');
    /* Každý kus má svou kotvu, aby se při zužení okna vrátil přesně
       tam, odkud odešel. Pořadí v poli je pořadí v pruhu. */
    var kusy = [nadpisKlicu, klice, akce].filter(Boolean).map(function (el) {
      var kotva = document.createComment('bok');
      el.parentNode.insertBefore(kotva, el);
      return { el: el, kotva: kotva };
    });
    if (!kusy.length) return;
    var siroko = global.matchMedia('(min-width:1100px)');
    function uloz() {
      var vpravo = !!siroko.matches;
      for (var i = 0; i < kusy.length; i++) {
        var k = kusy[i];
        if (vpravo) { if (k.el.parentNode !== bok) bok.appendChild(k.el); }
        else if (k.el.parentNode === bok && k.kotva.parentNode) {
          k.kotva.parentNode.insertBefore(k.el, k.kotva.nextSibling);
        }
      }
      if (akce) akce.classList.toggle('pz-akce-v-boku', vpravo);
      if (nadpisKlicu) nadpisKlicu.classList.toggle('pz-bok-nadpis', vpravo);
      bok.classList.toggle('pz-bok-sada', vpravo);
    }
    uloz();
    /* Změna šířky okna (i otočení tabletu) musí blok vrátit zpátky do
       toku — jinak by na telefonu po zúžení zůstal v pruhu, který tam
       není. addListener je kvůli starším Safari, kde `change` na
       MediaQueryList ještě nebyl. */
    if (siroko.addEventListener) siroko.addEventListener('change', uloz);
    else if (siroko.addListener) siroko.addListener(uloz);
  }

  /* DLOUHÉ ČÍSLO SE DO DLAŽDICE NEVEJDE — A NEMÁ, KDE SE ZLOMIT.
     Naměřeno na 390 px na pozemek-praha-zapad-jesenice-17ku2kl.html:
     „23 458 Kč/m²" je 164,1 px široké, dlaždice má vnitřních 141 px
     a z toho 28 px drží značka v pravém horním rohu, takže na číslo
     zbývá 113 px. Text tím přejel přes značku a „²" uřízl okraj karty
     (přesah 22 px za dlaždici). Zlomit se nedá: mezery v číslech jsou
     podle typografického pravidla nezlomitelné (U+00A0), takže celá
     hodnota je jeden kus — a i kdyby nebyla, zlomené „23 458 / Kč/m²"
     je horší než o dva stupně menší číslo.

     POČÍTAT ZNAKY NESTAČÍ, a bylo to první, co jsem zkusil. Při devíti
     znacích je „Podíl 1/2" 105,0 px (vejde se), „12 630 m²" 123,4 px
     a „neuvedena" 130,8 px (nevejde se ani jedno): číslice jsou
     tabulkové a stejně široké, písmena ne. Rozhoduje proto naměřená
     šířka, ne délka řetězce.

     DVA STUPNĚ DOLŮ, OBA ZE STUPNICE (24 → 20 → 16 px). První stupeň
     zároveň schová značku — je to tlumená ozdoba s aria-hidden, kdežto
     uříznuté číslo je ten údaj, kvůli kterému člověk na stránku přišel.
     Po prvním stupni je „23 458 Kč/m²" 136,8 px a vejde se do 141 px
     uvolněných po značce; druhý stupeň (109,4 px) drží i ceny
     přes 100 000 Kč/m². Když ani ten nestačí, zůstane menší číslo
     a text se aspoň nekreslí přes značku.

     MĚŘÍ SE ZNOVU PŘI ZMĚNĚ ŠÍŘKY MŘÍŽKY, ne okna: sloupce jsou jeden,
     dva, nebo čtyři (viz .pz-klice), takže o tom, co se vejde,
     nerozhoduje jen šířka displeje. Hlídá to scripts/test-parametry.mjs. */
  /* KŘIVKU VÝVOJE CENY MU MUSÍME PODAT SAMI.
     js/graf-cen.js si svá místa hledá JEDNOU při startu stránky
     (querySelectorAll nad hotovým dokumentem) — jenže detail nabídky
     vzniká až tady, z JS. Prvek tedy v té chvíli ještě neexistoval
     a graf by se nenakreslil vůbec: žádná chyba, žádný prázdný rámeček,
     prostě nic. Modul proto vystavuje `postav` a dostane prvek rovnou.

     A KRESLÍ SE HNED, NE AŽ NA DOHLED. Do 28. 10. se čekalo, až bude
     karta na dohled (IntersectionObserver se záložkou 300 px), a stálo
     tu, že se tím „pod rukama nic nepřeskládá". NAMĚŘENO, ŽE TO BYLA
     NEPRAVDA: karta vyroste z nuly na 496 px (390×844) a protože nad
     řádkem s hlavní akcí, odsune ho o tolikéž. Tlačítko „nahoru", které
     si polohu akce bere při přeměření, pak ustupovalo špatnému místu —
     shodila to zkouška test-nahoru.

     Teď se kreslí při vykreslení detailu a místo má výšku rezervovanou
     ve stylopisu (.pz-vyvoj.ceka), takže se po dokreslení nic neposune.
     Daň je stažení historie cen na každé stránce pozemku: 69 kB
     v souboru, 8,4 kB po gzipu. Za to, že se pod prstem nehýbe
     tlačítko, to stojí.

     Chybí-li modul (starší mezipaměť prohlížeče), nestane se nic —
     graf je navíc, nesmí shodit stránku. */
  function pzVyvojCeny(host) {
    var misto = host.querySelector('[data-graf-cen]');
    var sekce = host.querySelector('#pz-vyvoj');
    if (!misto || !global.PKGrafCen || !global.PKGrafCen.postav) return;
    /* Rezervace výšky platí jen po dobu čekání. Kdyby se graf
       nenakreslil (nedojde soubor s historií), zůstalo by po ní
       prázdné místo — proto se třída v obou případech sundá. */
    if (sekce) sekce.classList.add('ceka');
    function hotovo() { if (sekce) sekce.classList.remove('ceka'); }
    function ted() {
      var slib = global.PKGrafCen.postav(misto);
      if (!slib || !slib.then) { hotovo(); return; }
      slib.then(function (nakreslil) {
        hotovo();
        /* ODKRÝVÁ SE JEN PO ÚSPĚCHU. Nenakreslená karta zůstane
           schovaná: nadpis „Vývoj ceny v okolí" nad prázdným rámečkem
           by tvrdil, že o vývoji něco víme, a u 54 okresů ze 77 to
           není pravda. */
        if (nakreslil && sekce) sekce.classList.add('ma-graf');
      });
    }
    ted();
  }



  function render(d) {
    if (strankaUkoncena()) return;
    var t = TYPE[d.type];
    /* Cena za metr, který kupující opravdu dostane. U spoluvlastnického
       podílu je v inzerátu výměra celé parcely, ale cena jen za zlomek —
       dělit celou výměrou znamená ukázat jako fakt číslo, které neplatí
       pro nikoho. Výpočet drží js/ceny.js, ať ho mapa i tahle stránka
       mají stejný; když velikost podílu neznáme, neukáže se nic. */
    var _zm = global.PK_CENY && global.PK_CENY.zaMetr ? global.PK_CENY.zaMetr(d) : null;
    var perM2 = _zm == null ? null : Math.round(_zm);
    var perM2Pozn = global.PK_CENY && global.PK_CENY.zaMetrPopis ? global.PK_CENY.zaMetrPopis(d) : '';
    /* POPISEK JEN TAM, KDE NĚCO ŘÍKÁ.
       Nad částkou stálo verzálkami „CENA" — a to je popisek formuláře,
       ne inzerátu: u prodeje je nad cenou slovo „cena" tautologie
       a hlavně to je přesně ten „suchý, úřední" dojem, na který si
       majitel webu stěžoval. U dražby a exekuce je to naopak jeden
       z nejdůležitějších údajů na stránce: „Vyvolávací cena" NENÍ cena,
       za kterou se pozemek prodá, a „Odhadní cena" taky ne. Tam popisek
       zůstává — jen už nekřičí verzálkami (viz .pz-pl v pozemek.html). */
    var priceLabel = d.type === 'drazba' ? 'Vyvolávací cena'
      : (d.type === 'sale' || d.type === 'majitel' ? '' : 'Odhadní cena');
    var days = daysUntil(d.extra);
    // „Zobrazit na mapě" vede na SKUTEČNOU mapu (Mapy.cz letecká) na daném místě,
    // ne na naši tečkovanou mapu. Přesný obrys pozemku je pak přes „Katastr".
    var mapHref = 'https://mapy.cz/letecka?x=' + d.lng + '&y=' + d.lat + '&z=18&source=coor&id=' + d.lng + ',' + d.lat;
    /* PANORAMA Z ULICE. Letecký snímek ukáže tvar a okolí shora, ale ne
       to, co o pozemku rozhodne při prohlídce: jestli k němu vede
       zpevněná cesta, co stojí hned vedle a jak to tam vypadá z očí.
       Jeden odkaz navíc ušetří cestu přes půl republiky.
       Panorama ale NENÍ všude — mimo zastavěné území bývá nejbližší
       snímek stovky metrů daleko. Proto to tlačítko neslibuje pohled na
       parcelu, ale „nejbližší panorama"; když v okolí žádné není,
       Mapy.cz ukážou mapu a člověk se dozví, že snímek neexistuje —
       což je taky odpověď. */
    var panoHref = 'https://mapy.cz/zakladni?x=' + d.lng + '&y=' + d.lat + '&z=18&pano=1&source=coor&id=' + d.lng + ',' + d.lat;
    var src = sourceLink(d);
    var favOn = isFav(d);

    /* TŘI ČÍSLA NAHOŘE, ZBYTEK POD NIMI.
       Všech šest údajů stálo jako stejně vypadající řádky popisek-vlevo,
       hodnota-vpravo. Změřeno: na počítači bylo mezi popiskem a hodnotou
       435 px prázdna (na telefonu 133 px), takže oko muselo u každého
       řádku přeskočit půl obrazovky — a protože měly všechny řádky tutéž
       velikost i váhu, nic nevedlo. Výsledek vypadal jako výpis
       z databáze, ne jako nabídka pozemku.
       Výměra, cena za metr a druh jsou to, podle čeho se člověk
       rozhoduje; ty tedy stojí nahoře jako tři buňky s velkým číslem
       a popiskem pod ním. Zbytek (parcela, souřadnice, kategorie, zdroj)
       je dohledávka a zůstává řádkem — jen už s popiskem a hodnotou
       vedle sebe, ne na opačných koncích. */
    var klice = [];
    /* U PODÍLU MUSÍ BÝT NAPSANÉ, ČEHO SE TA VÝMĚRA TÝKÁ — a správně.
       Stálo tu „celá parcela — kupuje se jen podíl" u VŠECH podílů,
       a dlaždice hned vedle přitom u většiny z nich říká pravý opak:
       „Výměra je ta podílová, tedy ta, která vám připadne — celá parcela
       je větší." Dvě sousední dlaždice na jedné obrazovce si tak
       odporovaly. U 400 z 507 podílů robot z textu inzerátu dokázal,
       že uložená výměra je už ta podílová (`vymera_podilu`), takže
       poznámka vlevo byla nepravdivá u čtyř pětin z nich. */
    /* A U BYTU NEBO GARÁŽE JE TA VÝMĚRA PODLAHOVÁ PLOCHA, ne parcela.
       Holé „54 m²" v dlaždici, která na dvou tisících jiných stránkách
       znamená plochu pozemku, je dvojsmysl přesně toho druhu, jaký tady
       jednou vynutily podíly. Rozhoduje `mera` v js/kategorie.js, ne
       podmínka opsaná sem. Podíl má přednost: upozornění, že v ceně je
       zlomek, váží víc. */
    var KAT = global.PKKategorie || null;
    var popisMery = KAT ? KAT.popisVymery(d) : '';
    klice.push({ k: 'Výměra', v: areaTxt(d), ikona: 'plocha',
      pozn: (d.podil && hasArea(d))
        ? (d.vymera_podilu ? 'váš podíl — celá parcela je větší' : 'celá parcela — kupuje se jen podíl')
        : (hasArea(d) ? popisMery : '') });
    /* V dlaždici krátká věta, ne celé souvětí — proč a co si ověřit,
       stojí ve verdiktu o kus níž (viz zaMetrKratce v js/ceny.js). */
    var perM2Kratce = global.PK_CENY && global.PK_CENY.zaMetrKratce
      ? global.PK_CENY.zaMetrKratce(d) : '';
    if (perM2) klice.push({ k: 'Cena za m²', v: fmt(perM2) + '\u00a0Kč/m²', ikona: 'cena',
      pozn: perM2Kratce || perM2Pozn || '' });
    /* VELKÉ PÍSMENO NA ZAČÁTKU. V datech je druh psaný malým („ostatní
       plocha", „orná půda") — je to hodnota v tabulce, ne věta. V té
       dlaždici ale stojí jako údaj sám o sobě, vedle „6 336 m²"
       a „314 Kč/m²", takže malé počáteční písmeno vypadalo, jako by
       tam spadlo omylem. Mění se jen vykreslení, ne data. */
    /* TŘETÍ DLAŽDICE ŘÍKÁ, CO TO JE — a u bytu to není druh pozemku.
       `druh` je u nepozemkové nabídky prázdný nebo je to nanejvýš druh
       parcely POD stavbou, takže dlaždice tvrdila „Druh pozemku: —"
       u věci, o které se ví, že je to byt. Popisek i hodnota se proto
       u nich berou z kategorie; u pozemků zůstává všechno, jak bylo. */
    var coJe = KAT ? KAT.nadpisKategorie(d) : null;
    klice.push(coJe
      ? { k: 'Typ nemovitosti', v: esc(coJe), ikona: 'druh', pozn: '' }
      : { k: 'Druh pozemku', v: esc(velkeNaZacatku(d.druh || '—')), ikona: 'druh', pozn: '' });

    /* ČTVRTÁ DLAŽDICE: TERMÍN, NEBO CO VLASTNĚ KUPUJETE.
       Tři dlaždice říkaly, CO se prodává a ZA KOLIK. Čtvrtá doplňuje
       tu věc, která u daného typu nabídky rozhoduje nejvíc:

       · u dražby a exekuce TERMÍN. Je to polovina rozhodnutí — kdo se
         podívá o den později, čte historii. Datum nese `extra`
         a vytahuje ho js/terminy.js, týmž výpočtem jako mapa. Mají ho
         všechny: změřeno 148 ze 148 dražeb a exekucí.

       · u ostatních VLASTNICTVÍ, tedy jestli se prodává celý pozemek,
         nebo jen podíl. U pozemku to mění úplně všechno (s podílem se
         nedá stavět ani plotit bez ostatních spoluvlastníků) a dosud
         to stálo jen jako řádek v tabulce pod dlaždicemi. Podílů je
         v datech 507 z 1 982.

       CO TU SCHVÁLNĚ NENÍ: „v nabídce od". Napsal jsem ji jako první
       a je to lež: 79,2 % nabídek (1 569 z 1 982) má v `first_seen`
       jedno a totéž datum, protože se ten sloupec vyplnil najednou,
       když vznikl. „V nabídce 33 dní" by u čtyř pětin stránek bylo
       číslo vycucané z toho, kdy jsme si začali psát poznámky —
       ne z toho, kdy nabídka vznikla. Stejný závěr je o kus níž
       u data zkontrolování (viz komentář u pz-cas). */
    /* Jestli termín dražby stojí v dlaždici, se pozná jen odsud — a ví
       to o kus níž řádek se zdrojem, aby datum nepsal podruhé. */
    var terminVDlazdici = false;
    var ctvrtaJeVlastnictvi = (function () {
      var dny = daysUntil(d.extra);
      if (dny != null && (d.type === 'drazba' || d.type === 'exekuce')) {
        var ymd = T.auctionYMD(d.extra);
        var den = ymd ? (+ymd.slice(6, 8)) + '.\u00a0' + (+ymd.slice(4, 6)) + '.\u00a0' + ymd.slice(0, 4) : '';
        if (den) {
          klice.push({ k: 'Termín dražby', v: esc(den), ikona: 'kalendar',
            pozn: countdownText(dny) || '' });
          terminVDlazdici = true;
          return false;
        }
      }
      /* A TŘETÍ MOŽNOST: ŽÁDNÁ ČTVRTÁ DLAŽDICE.
         U pozemku, který se prodává celý a není v dražbě, by čtvrtá
         dlaždice říkala „Celý pozemek" — tedy že tu NENÍ nic zvláštního.
         To je výplň, ne údaj: zabere na telefonu celý další řádek
         mřížky (naměřeno 134 px) a nikomu nic nového neřekne. Dlaždice
         se proto ukáže jen tam, kde má co říct — u dražby termín,
         u podílu podíl. Tři dlaždice jsou lepší než čtvrtá prázdná.
         (Zadání znělo „3–4 dlaždice"; tohle je ta trojka.)

         VYSVĚTLIVKA JEN TAM, KDE SE JINDE NEVYSVĚTLÍ. U podílu říká
         celou věc verdikt o kus níž („Prodává se podíl"), takže ji
         dlaždice neopakuje. Když se verdikt neukáže (chybí výměra nebo
         cena, není co srovnávat), vysvětlivka v dlaždici zůstává. */
      if (!d.podil) return false;
      var jeVerdikt = !!(MODEL && hasArea(d) && d.price);
      klice.push({ k: 'Vlastnictví', ikona: 'podil',
        v: 'Podíl' + (d.zlomek ? '\u00a0' + esc(d.zlomek) : ''),
        pozn: jeVerdikt ? '' : 'rozhodují i ostatní spoluvlastníci' });
      return true;
    }());

    var facts = [];
    if (hasParcel(d)) facts.push({ k: 'Parcela', v: 'č. ' + esc(d.parcel) });
    /* A KDYŽ V DATECH NENÍ, ZKUSÍ SE TEXT INZERÁTU. Číslo vepsal
       generátor do window.PK_POZEMEK.pc a vzal ho z popisu jen tehdy,
       když v něm bylo JEDNO a výměra hned za ním sedla na výměru
       nabídky (pravidla i naměřené počty jsou v
       scripts/parcely-z-textu.mjs). U 1 675 nabídek z 1 948 parcelní
       číslo chybí, takže je to u čtvrtiny z nich ta jediná cesta, jak
       pozemek vůbec dohledat v katastru.
       MUSÍ U TOHO STÁT, ODKUD JE. Podle parcelního čísla se podepisuje
       smlouva; tohle není z katastru, je to z inzerátu. */
    else if (!hasParcel(d) && window.PK_POZEMEK && window.PK_POZEMEK.pc) {
      facts.push({ k: 'Parcela', v: 'č. ' + esc(window.PK_POZEMEK.pc),
        pozn: 'podle textu inzerátu, neověřeno v katastru' });
    }
    /* SOUŘADNICE NEJSOU V PARAMETRECH, ALE POD MAPOU — a je to schválně.
       Stály tady, mezi „Parcela" a „Kategorie", jako jediný řádek se
       dvěma velkými tlačítky: 230 px z necelých 400, které celá tabulka
       měla. A hlavně 2 100 px nad mapou — měřeno na telefonu 390 px je
       tabulka parametrů na 634 px a „Pozemek na mapě" až na 2 697.
       „Jak se tam dostanu" je otázka, která se čte u mapy, ne mezi
       údaji; tam teď ten řádek stojí (viz pzMapaHtml). Tabulka zůstává
       tím, čím má být: čtyři krátké údaje pod sebou. */
    /* ŘÁDEK „KATEGORIE" TU UŽ NENÍ — byl to týž údaj podruhé.
       Odznak s druhem nabídky („Na prodej", „Dražba") vykresluje
       heroLayers() na úplný začátek stránky, a to v OBOU větvích,
       s fotkami i bez nich — je tedy na stránce vždycky. Řádek
       „Kategorie: Na prodej" ho opakoval o 745 px níž (naměřeno na
       telefonu 390 px: odznak na 141 px, tabulka na 886 px), uvnitř
       bloku mezi klíčovými údaji a verdiktem, tedy na tom nejdražším
       místě stránky. Tabulka tím zhubla na to, co opravdu přidává:
       parcelní číslo a odkud ten údaj je. */
    /* ŘÁDEK „STAV / ZDROJ" TU UŽ NENÍ — přestěhoval se pod cenu
       (viz zdrojRadek níž). Odkud ten údaj je, je otázka k ceně:
       „1 990 000 Kč, a kdo to říká". Naměřeno na stránce 1440 px:
       cena stála na y 168, zdroj na y 854 — tedy o obrazovku a půl
       níž, v tabulce, kde se na něj nikdo neptal. V datech je to
       přitom jediná věta o původu nabídky (1 624× inzerát Bezrealitky,
       204× prodej státní půdy SPÚ § 12, 75× dražba přes OK dražby,
       33× dražba bez dražebníka, 9× inzerát Farmy.cz). */
    var zdrojRadek = d.extra ? zdrojText(d.extra) : '';
    if (zdrojRadek && terminVDlazdici) {
      zdrojRadek = zdrojRadek.replace(/\s*\d{1,2}\.\s*\d{1,2}\.\s*\d{4}/, '')
        .replace(/\s+/g, ' ').replace(/^[\s·–-]+|[\s·–-]+$/g, '');
      /* Bez dražebníka zbyde „dražba" — to už stojí v odznaku. */
      if (!/[·–]/.test(zdrojRadek)) zdrojRadek = '';
    }
    /* ŽÁDNÝ ŘÁDEK „INZERÁT UVÁDÍ" TADY UŽ NENÍ — a schválně.
       Stával tu výčet „elektřina, voda, kanalizace, plyn" jako další
       řádek téhle tabulky. Od chvíle, kdy sekce „Sítě a vybavení"
       ukazuje sítě z OBOU zdrojů (od majitele i vytažené z textu
       inzerátu, viz pzFeaturesHtml), by to byla tatáž informace dvakrát
       těsně pod sebou — jen jednou jako čárkovaný výčet v tabulce a
       podruhé jako štítky s ikonami. Zůstávají štítky: čtou se rychleji
       a je u nich napsané, odkud ta informace je, což čárkovaný výčet
       v tabulce parametrů neunesl. */
    /* Podíl je to nejdůležitější, co se o nabídce dá říct: kupuje se
       zlomek pozemku, ne pozemek. Bez toho vypadá cena za metr jako
       trhák. */
    if (d.podil) {
      /* V TABULCE FAKT, NE VĚTA. Stálo tu celé „inzerát mluví
         o spoluvlastnickém podílu 1/12 — ověřte si ho v katastru"
         a o sto padesát pixelů níž začíná verdikt větou „Inzerát mluví
         o spoluvlastnickém podílu 1/12." Dvakrát totéž na jedné
         obrazovce, jen jednou v tabulce a podruhé v rámečku, který je
         na to udělaný.
         Tabulka parametrů má nést údaj; proč a co si ověřit patří do
         verdiktu. Když se verdikt neukáže (chybí výměra nebo cena,
         takže není co srovnávat), vrátí se do řádku i to upozornění —
         jinak by se o ověření nedočetl nikdo. */
      var budeVerdikt = !!(MODEL && hasArea(d) && d.price);
      var dovetek = budeVerdikt ? ''
        : (d.zlomek ? ' — ověřte si ho v katastru' : ' — ověřte si velikost podílu v katastru');
      /* DVAKRÁT TOTÉŽ NA JEDNÉ OBRAZOVCE UŽ NE. Od chvíle, kdy je
         vlastnictví čtvrtou dlaždicí, říkal řádek v tabulce hned pod ní
         přesně to samé („Podíl 1/2" × „spoluvlastnický podíl 1/2") —
         naměřeno 47 px navíc a dvě tvrzení o jedné věci. Řádek proto
         zůstává jen tam, kde dlaždice o vlastnictví není, tedy u dražeb
         s termínem. Výhrada „ověřte si velikost podílu v katastru"
         se tím ale ztratit nesmí: když se nevejde do řádku, připíše se
         k dlaždici. */
      if (!ctvrtaJeVlastnictvi) {
        facts.push({ k: 'Vlastnictví', v: 'spoluvlastnický podíl'
          + (d.zlomek ? ' <b>' + esc(d.zlomek) + '</b>' : '') + dovetek });
      } else if (dovetek) {
        for (var ki = 0; ki < klice.length; ki++) {
          if (klice[ki].k !== 'Vlastnictví') continue;
          klice[ki].pozn = (d.zlomek ? 'velikost podílu' : 'velikost podílu')
            + ' si ověřte v katastru';
          break;
        }
      }
    }

    /* HLAVNÍ AKCE PATŘÍ NAHORU, NE NA ČTVRTOU OBRAZOVKU. Odkaz na
       skutečnou nabídku (nebo na majitele) byl na telefonu 360×800 až
       na y 3 078 z 3 748 px a „Uložit" dokonce na 3 386 — tedy obojí
       za mapou, kalkulačkou i poznámkou. Kvůli tomu přitom člověk na
       stránku jde: rozhodnout se a pak jít na inzerát.
       Nahoru jdou právě DVĚ tlačítka. Vedlejší odkazy (Mapy.cz,
       panorama, katastr, sdílení) zůstávají dole — nahoře by z toho
       byla zeď šesti tlačítek, tedy přesně to „přeplácané na sílu". */
    var hlavniAkce = (d.type === 'majitel'
      ? (d._lid
          ? '<a class="pz-btn primary" href="zpravy.html?l=' + encodeURIComponent(d._lid)
            + '&new=1&p=' + encodeURIComponent(d.place || '')
            + '&ok=' + encodeURIComponent(d.okres || '') + '">Napsat majiteli</a>'
          : '') +
        (function () {
          var odkaz = PKCisteni.kontaktOdkaz(d.contact);
          if (!odkaz) return '';
          var tr = PKCisteni.jeEmail(d.contact) ? 'E-mail: ' : 'Telefon: ';
          return '<a class="pz-btn' + (d._lid ? ' ghost' : ' primary') + '" href="' + odkaz + '">'
            + tr + esc(d.contact) + '</a>';
        })()
      : '<a class="pz-btn primary" href="' + esc(src.url) + '" target="_blank" rel="noopener">'
        + esc(src.label) + VEN + '</a>');

    var html =
      '<div class="pz-media">' + heroLayers(d) + '</div>' +

      '<div class="pz-head">' +
        /* NADPIS SE NESMÍ ZLOMIT MEZI ČÍSLO A JEDNOTKU. Na 390px
           displeji stálo „Ostatní plocha 14 272" na prvním řádku a
           „m² — Lukavec u Lovosic" na druhém. Mezeru před jednotkou
           proto nahrazuje nezlomitelná — sazba to dělá všude jinde,
           tady šel titulek mimo ni (skládá ho generátor do ostrůvku
           s daty). */
        /* POZNÁMKA MÁ ZKRATKU HNED U NADPISU. Políčko na poznámku leží
           mezi „mými věcmi" dole (a tam zůstává — pořadí stránky hlídá
           scripts/test-poradi-pozemku.mjs), jenže na telefonu je to
           přes dva tisíce pixelů daleko. Kdo si jde zapsat, co na
           pozemku viděl, se k tomu nesmí prorolovat celou stránkou.
           Tlačítko tedy nic nepřesouvá — jen k tomu políčku skočí,
           zaostří ho a na chvíli ho zvýrazní, aby bylo vidět, kam
           člověk přistál. Vyrábí se skryté a odkryje ho až skript,
           který ví, že políčko na stránce opravdu je. */
        '<h1 class="pz-place">' + esc(titulCasti().co || titulStranky() || hlavaZDat(d)).replace(/(\d)\s+(m²|ha)\b/g, '$1\u00a0$2') + '</h1>' +
        /* ŘÁDEK „KDE TO JE". Tlačítko k poznámce odsud 26. 10. odešlo
           pod cenu (viz komentář u .pz-priceblock níž), takže v řádku
           zůstal jediný prvek. Obal zůstává: drží odsazení i ikonu
           špendlíku a na monitoru z něj je táž řádka jako dřív. */
        /* PRÁZDNÝ <span> TU BÝVAL JAKO VÝPLŇ, aby `space-between`
           odstrčilo tlačítko doprava. Jenže řádek s okresem na stránce
           často NENÍ (titulek ho už obsahuje — ze vzorku 25 stránek
           u 15, tedy u tří pětin) a tlačítko pak viselo samo u pravého
           okraje levého sloupce: na 1280 px na x 610–776, s nadpisem
           nad ním vlevo a vzdáleností pod ním vlevo. Nemělo mezi čím
           být. Bez té výplně zůstane v řádku jediný prvek a flex ho
           položí doleva, pod nadpis — tam, kde začíná všechno ostatní.
           Hlídá to scripts/test-poznamky.mjs. */
        '<div class="pz-head-radek">' +
          /* „Kde" se bere z titulku, protože tam je i obec; mistoRadek
             umí jen čtvrť a okres a vznikl v době, kdy obec nesl nadpis.
             Když titulek pomlčku nemá, platí dál původní cesta. */
          (function () {
            /* Bez sestaveného titulku nese nadpis druh a výměru
               (viz hlavaZDat), takže obec a ulice z něj zmizely —
               v řádku „kde to je" proto musí stát. Jinak by u dražby
               bytu v Mostě zbylo jen „okres Most" a adresa
               „tř. Budovatelů" by na stránce nebyla vůbec. */
            var kde = titulCasti().kde;
            if (!kde) {
              var zbytek = mistoRadek(d, '');
              kde = [esc(d.place || ''), zbytek].filter(Boolean).join(' · ');
            }
            /* `kde` z titulku je holý text, kdežto složená záloha má
               části už prohnané escapem (mistoRadek je tak vrací).
               Druhý escape by z „&" udělal „&amp;amp;", takže se
               escapuje jen ta cesta, která ho ještě neviděla. */
            return kde ? '<div class="pz-okres">' + PIN_SVG
              + (titulCasti().kde ? esc(kde) : kde) + '</div>' : '';
          }()) +
        '</div>' +
        /* NEJDŘÍV ÚDAJ, AŽ POTOM VÝHRADA. Řádek začínal slovy
           „vzdušnou čarou:" — dvojtečka a technická poznámka na prvním
           místě, než se člověk vůbec dozví, jak je to daleko. Výhrada
           ale zmizet nesmí: 2,3 km vzdušnou čarou může být autem
           klidně 6 km, a tvrdit jen „2,3 km" by byl slib, který
           stránka neumí držet. Jde tedy dozadu a potichu. */
        (dalkyText()
          ? '<div class="pz-dalky">' + esc(dalkyText())
            + '<span class="pz-dalky-pozn">vzdušnou čarou</span></div>'
          : '') +
        (vObciHtml() ? '<div class="pz-vobci">' + vObciHtml() + '</div>' : '') +
      '</div>' +

      /* BOČNÍ SLOUPEC. Na širokém displeji se z téhle jedné nádoby stane
         připnutý pruh vpravo (css/styles.css, @media min-width:1100px) —
         cena zůstane na očích, i když člověk roluje popisem. Na telefonu
         má `display:contents`, takže se tváří, že tu není, a pořadí bloků
         zůstává do puntíku takové, jaké bylo. Jedna nádoba je potřeba
         proto, že mřížka umí do sloupce posadit jen SOUVISLÝ prvek —
         dva sourozence z různých míst stromu do jednoho připnutého
         pruhu nespojí. */
      '<div class="pz-bok">' +
      '<div class="pz-priceblock">' +
        (priceLabel ? '<div class="pz-pl">' + priceLabel + '</div>' : '') +
        '<div class="pz-price"><span class="pv">' + fmt(d.price) + ' Kč</span>' +
          (perM2 ? '<span class="pm"' + (perM2Pozn ? ' title="' + esc(perM2Pozn) + '"' : '') + '>' + fmt(perM2) + ' Kč/m²</span>' : '') + '</div>' +
        /* ZMĚNA CENY PATŘÍ POD CENU, NE MEZI ODZNAKY. Na kartě je na ni
           jeden řádek, tady je místo říct celou věc: o kolik, z čeho
           a kdy. Je to jediný údaj na stránce, který si člověk nemůže
           ověřit jinde — minulou cenu vidí jen od nás — tak ať je aspoň
           úplný. Větu skládá js/zlevneni.js, stejně jako pro kartu. */
        pzZmenaCenyHtml(d) +
        /* ODKUD JE TO, PATŘÍ K TOMU, KOLIK TO STOJÍ. Drobným písmem
           a potichu — není to údaj, podle kterého se vybírá, ale ten,
           bez kterého se číslu nad ním nedá věřit.
           DATUM DRAŽBY SE TU NEOPAKUJE: když ho má dlaždice „Termín
           dražby", zbyde ze zápisu jen dražebník („nucená dražba ·
           OK dražby"). A kdyby po vyškrtnutí datumu zbylo jen slovo
           „dražba", neřekne řádek nic, co by nestálo v odznaku nad
           snímkem — pak se vynechá celý. */
        (zdrojRadek ? '<div class="pz-zdroj">Zdroj: ' + esc(zdrojRadek) + '</div>' : '') +
        /* ODZNAK S ODKAZEM, NE S VLASTNÍM TVRZENÍM. Nese jedno slovo
           („Výhodná cena") a vede na verdikt, kde stojí celá věta
           i to, z kolika nabídek a kde se srovnávalo. Kdyby celou tu
           větu nesl sám, měla by stránka dvě místa, která o ceně
           mluví — a to druhé by se jednou rozešlo s modelem. */
        (function () {
          var st = cenovyStupen(d);
          if (!st) return '';
          /* Třída stupně se na odznak NEPŘEDÁVÁ: nenese barvu (viz
             .pz-stupen v css/styles.css), rozlišuje slovo. */
          return '<a class="pz-stupen" href="#pz-verdict">'
            + '<span class="pz-stupen-t">' + esc(st.badge) + '</span>'
            + '<span class="pz-stupen-vic">jak to víme</span></a>';
        }()) +
      '</div>' +
      '</div>' +

      /* HLAVNÍ AKCE HNED POD CENOU (17. 12.).
         Majitel poslal vyfocenou stránku inzerátu: „tlačítko na inzerát
         je vždy dole, je lepší, když bude úplně nahoře."
         NAMĚŘENO PŘED ZÁSAHEM na 390 px: cena na 545 px, tlačítko
         „Inzerát" a „Uložit" na 2 644 px ze 3 622 — tedy ve třech
         čtvrtinách stránky. Komentář, který tu stál, přitom tvrdil, že
         akce je „pořád v první polovině" (1 640 z 3 879); od té doby
         stránce přibyl vývoj ceny, verdikt, mapa i popis inzerenta
         a to číslo zestárlo, aniž si toho kdokoli všiml.
         CO SE TÍM OPOUŠTÍ: pořadí „co to je → za kolik → co o tom říká
         člověk, který to zná → co s tím chci dělat". Dávalo smysl, ale
         platilo jen pro toho, kdo stránku čte celou odshora; kdo na ni
         přišel z výpisu a chce k inzerátu, musel odrolovat tři čtvrtiny
         obsahu. Majitel rozhodl pro druhé.
         NA MONITORU SE NEMĚNÍ NIC: `.pz-akce-hlavni` si vedle ceny
         vyzvedne připnutý pruh vpravo (třída `pz-akce-v-boku`, viz
         funkce o dva tisíce řádků výš), takže tam akce stála u ceny
         i dosud. Tohle je změna pro telefon. */
      '<div class="pz-akce-hlavni">' + hlavniAkce +
        '<button class="pz-btn ulozit' + (favOn ? ' on' : '') + '" type="button" id="pz-fav">'
          + HEART_SVG + '<span>' + (favOn ? 'Uloženo' : 'Uložit') + '</span></button>' +
      '</div>' +

      /* „NEKUPUJETE JEN TUHLE PARCELU" PATŘÍ ZA CENU, NE PŘED NI.
         Blok o okolí stál mezi řádkem místa a cenou — tedy přesně
         uprostřed trojice CO → KDE → ZA KOLIK, kterou má podle
         pravidla pod tímhle komentářem číst člověk vcelku. Na telefonu
         to bylo měřitelné: 2. 11. 2026 na 390×844 odsunul odznak
         cenového stupně na y = 877 px, tedy pod ohyb, a shodil tím
         zkoušku scripts/test-cenovy-stupen.mjs (7 z 8 stránek vzorku
         mělo odznak nad ohybem, osmá právě tenhle blok). Blok se tím
         neztrácí — jen jde za cenu, kam kontext patří. Na monitoru se
         nemění nic: cena je ve připnutém pruhu vpravo (grid-column 2),
         takže v levém sloupci zůstává pořadí textů doslova stejné. */
      blokHtml() +

      /* ZKRATKA K POZNÁMCE AŽ POD CENOU — a je to změna, ne původní stav.
         Tlačítko stálo mezi řádkem místa a cenou, tedy přesně uprostřed
         té jediné trojice, kterou má návštěvník přečíst vcelku: CO se
         prodává → KDE to je → ZA KOLIK. Reality.idnes i Sreality mají
         tuhle trojici bez jediného přerušení a nástroje až za ní;
         majitel poslal obojí vyfocené. Tlačítko je proto za cenou.
         Pořád musí být vidět bez rolování — to hlídá
         scripts/test-poznamky.mjs a je to důvod, proč nejde ještě níž. */
      '<button type="button" class="pz-pozn-skok" id="pz-pozn-skok" hidden>'
        + POZN_SVG + '<span class="pz-pozn-skok-t">Přidat poznámku</span></button>' +

      /* HISTORIE POD CENOU, NE MEZI PORADAMI. Celá sekce se vynechá,
         když o pozemku známe jedinou cenu — a to je většina. */
      pzHistorieHtml() +

      /* Po termínu se blok jen vynechával, takže stránka vypadala jako
         běžná nabídka a o tom, že dražba už proběhla, nepadlo slovo.
         Kdo sem přijde po starším odkazu, musí se to dozvědět hned. */
      pzDrazbaHtml(d, days) +

      /* PARAMETRY HNED POD CENOU — „key facts", jak tomu říkají velké
         weby s nemovitostmi. Byly až za popisem od inzerenta, tedy na
         telefonu na čtvrté obrazovce: výměra, cena za metr a druh
         pozemku jsou přitom to, podle čeho se člověk rozhoduje, jestli
         má číst dál. Rightmove, Zillow i Idealista to mají shodně:
         snímek, cena, klíčové údaje, a teprve pak povídání.
         Mapa zůstává AŽ ZA NIMI (napřed co to je, pak kde to je) —
         hlídá to scripts/test-poradi-pozemku.mjs. */
      /* Nadpis se řídí kategorií: na stránce domu stálo „Parametry
         pozemku" nad tabulkou, kde hned druhý řádek říká „Typ
         nemovitosti: Dům". Rozhoduje js/kategorie.js, ne tahle
         stránka — stejně jako u nadpisu nad popisem inzerenta. */
      '<h2 class="pz-sect-h">' + ((window.PKKategorie && window.PKKategorie.nadpisParametru)
        ? window.PKKategorie.nadpisParametru(d) : 'Parametry pozemku') + '</h2>' +
      '<div class="pz-klice">' +
        klice.map(function (f) {
          /* ZNAČKA JDE AŽ NAKONEC, i když leží v pravém horním rohu.
             Umístění dělá CSS (position:absolute), takže na pořadí ve
             stromu nezáleží pro vzhled — zato záleží pro čtení: hodnota
             a popisek mají jít první. A ještě jedna věc, na kterou se
             přišlo až měřením: dvě zkoušky čtou popisek dlaždice jako
             `el.querySelector('span')`. Kdyby značka stála první, vrátil
             by ten dotaz prázdný text a kontroly by přestaly měřit
             výměru — tiše, protože by prostě nenašly žádnou dlaždici. */
          return '<div class="pz-klic">'
            + '<b>' + f.v + '</b><span>' + f.k + '</span>'
            + (f.pozn ? '<i>' + esc(f.pozn) + '</i>' : '')
            + (f.ikona && IKONY[f.ikona] ? '<span class="pz-klic-ic" aria-hidden="true">' + IKONY[f.ikona] + '</span>' : '')
            + '</div>';
        }).join('') +
      '</div>' +
      /* Prázdný rámeček by vypadal jako chybějící obsah: když u pozemku
         není ani parcelní číslo, ani souřadnice, ani zdroj, nevykreslí
         se tabulka vůbec. */
      (facts.length
        ? '<div class="pz-specs">' +
            /* `pozn` je vysvětlivka k hodnotě, ne další údaj: u parcelního
               čísla z inzerátu u ní MUSÍ stát, odkud je. Dřív řádek nic
               takového neumožňoval a vysvětlivka by musela být v hodnotě,
               tedy stejně velkým písmem jako samo číslo. */
            facts.map(function (f) { return '<div class="pz-spec"><span class="k">' + f.k + '</span><span class="v">' + f.v
              + (f.pozn ? '<small class="pz-spec-pozn">' + esc(f.pozn) + '</small>' : '') + '</span></div>'; }).join('') +
          '</div>'
        : '') +

      /* SÍTĚ A PŘÍSTUP PATŘÍ K PARAMETRŮM, NE ZA MAPU.
         U pozemku je „vede tam cesta?" a „je u toho elektřina?" otázka
         ANO/NE: pozemek bez přístupu je bez ohledu na cenu něco jiného
         než pozemek s ním, a banka na něj nemusí půjčit (říká to i vlastní
         rádce pristupova-cesta-pozemek.html). Je to tedy údaj, který
         rozhoduje DŘÍV než cena — a stál až za mapou a za popisem
         inzerenta. Naměřeno na telefonu 390 px: parametry na 699 px,
         sítě na 2 458 px, tedy na třetí obrazovce a 1 456 px pod tím,
         k čemu patří. Jsou krátké (dvě značky a věta, dohromady 110 px),
         takže se verdikt posune jen o kousek.
         Když o sítích nevíme nic, nevykreslí se nic — ne prázdný nadpis
         (viz pzFeaturesHtml). */
      pzFeaturesHtml(d) +

      /* RÁDCE JEŠTĚ PŘED TLAČÍTKEM. Vypisuje, co je u tohohle pozemku
         k ověření — a to se má člověk dozvědět DŘÍV, než odejde na
         inzerát, ne až se vrátí. Je sbalený, takže ho to stojí jeden
         řádek; hlídá to scripts/test-mapa-pozemku.mjs. */
      '<details class="pz-gtk-obal">' +
        '<summary class="pz-gtk-sum">' +
          '<h2 class="pz-sect-h">Co byste měli vědět</h2>' +
          '<span class="pz-gtk-kolik">' + pzGtkKolik(d) + '</span>' +
          '<span class="pz-gtk-akce"><span class="zav">Rozbalit</span><span class="otv">Skrýt</span></span>' +
        '</summary>' +
        pzGtkHtml(d) +
      '</details>' +

      /* VÝVOJ CENY HNED POD CENOU — PODLE PŘEDLOHY.
         Majitel poslal 29. 10. snímek Sreality znovu s tím, že tenhle
         graf na webu pořád nevidí. Měření ukázalo proč: graf byl AŽ ZA
         MAPOU, tedy na 2 336 px z 3 731 (2,8. obrazovka), kdežto
         histogram verdiktu na 1 263 (1,5.) — kdo roluje, potká napřed
         histogram a graf už nehledá.
         Dřív tu karta jednou stála a musela pryč, protože měřila
         392–460 px a odsunula mapu i rádce pod polovinu stránky.
         Teď se vejde: kresba je ve stručném režimu 104 px místo 150
         (předloha má 54) a poznámka pod ní jedna věta místo pěti,
         takže celá sekce klesla z 534 px na zhruba 250.
         Pořadí je tím totožné s předlohou: cena → vývoj ceny →
         verdikt o této konkrétní nabídce → zbytek. */
      pzVyvojHtml(d) +


      '<div id="pz-verdict">' + pzVerdictHtml(d) + '</div>' +

      /* DŮKAZ HNED POD VERDIKT, ne na konec stránky. Tvrzení a to, z
         čeho vzniklo, patří k sobě — kdo verdikt čte, má mít seznam
         na očích, ne o tři obrazovky níž. */
      pzSrovnaniHtml() +

      /* A MAPA AŽ ZA CENOU. Graf vývoje a verdikt o nabídce patří
         k sobě: obojí je o ceně a čte se jedním dechem. Mapa stála
         chvíli mezi nimi a odsunula verdikt na třetí obrazovku —
         což je přesně to, co se u verdiktu opravovat nemá.
         Teď je pořadí: co to je → na co si dát pozor → jak se tu
         vyvíjejí ceny → jak je na tom TAHLE nabídka → kde to je.
         Rádce zůstává nad tím vším (sbalený, 53 px), aby byl v první
         polovině stránky — hlídá to test-mapa-pozemku. */
      pzMapaHtml(d) +


      /* POPIS OD INZERENTA. Dosud na stránce pozemku nestálo ani slovo od
         toho, kdo ho zná — jen čísla a věty, které si web poskládal sám.
         Text přichází z inzerátu, je zbavený kontaktů (celé věty s telefonem
         nebo e-mailem se zahazují, viz scripts/fetch-opportunities.mjs)
         a leží v ostrůvku JSONu rovnou v téhle stránce, aby si kvůli němu
         nemusela nic stahovat. Když chybí, nezobrazí se nic — ne prázdný
         nadpis.

         A STOJÍ NAD TLAČÍTKY, NE POD NIMI. Pořadí na stránce je pořadí
         rozhodování: co to je → za kolik → co o tom říká člověk, který
         to zná → co s tím chci dělat. Dřív se tlačítko „Inzerát"
         nabízelo DŘÍV, než se dal přečíst jediný řádek od inzerenta —
         tedy ve chvíli, kdy o pozemku vím jen čísla. Akce tím neodjela
         daleko: na telefonu je pořád v první polovině stránky (změřeno
         1 352 → 1 640 px z 3 879). */
      pzPopisInzerentaHtml(d) +

      /* SOUKROMÁ POZNÁMKA. Kdo obchází deset pozemků, po týdnu si
         nepamatuje, který měl rozbitý plot. Web uměl jen „uložit",
         tedy ANO/NE bez jediného slova proč. */


      /* RÁDCE: ZABALENÝ, ALE V INZERÁTU — NE AŽ POD PATIČKOU.
         Zabalený je proto, že je to zeď textu: změřeno na telefonu měl
         detail 3 218 px a samotný rádce z toho 1 050, tedy třetinu
         stránky. Jenže zabalit ho nestačilo — skončil úplně dole, až za
         tlačítky „Otevřít v katastru", „Uložit" a „Sdílet", tedy za
         místem, kde člověk stránku opouští. Kdo se doroloval tak daleko,
         viděl nad patičkou šedý nadpis a šel pryč; nikdo ho neotevíral.
         Teď stojí mezi parametry a mapou, tedy uvnitř toho, co si člověk
         o pozemku čte. Souhrn taky vypadá jako ovládací prvek (viz
         .pz-gtk-sum v pozemek.html): slovo „Rozbalit", počet rad a šipka.
         Nadpis zůstává nadpisem i uvnitř souhrnu, ať se nerozpadne
         osnova stránky pro odečítače a vyhledávače. */

      pzPopisHtml(d) +


      /* KOLIK TO BUDE STÁT DOHROMADY. Stránka říká cenu pozemku, ale ta
         není celá pravda: k ní se přičte vklad do katastru, smlouva,
         úschova a případně provize. Dosud se to člověk dozvěděl jen
         z článku, kde si to musel sečíst sám. Odkaz nese cenu s sebou,
         takže se kalkulačka otevře už vyplněná. */
      (d.price ? (function () {
        var c = encodeURIComponent(String(Math.round(d.price)));
        /* Dva odkazy na jednom řádku, ne dva odstavce: jsou to dvě strany
           téže otázky („kolik to stojí" a „na kolik si půjčím") a každá
           vlastní krabička by z detailu udělala rozcestník. */
        /* A třetí: až se člověk rozhodne, přijde smlouva. Odkaz nese, co
           o pozemku víme — cenu, výměru a druh, a parcelní číslo jen
           tehdy, když ho opravdu známe.
           KATASTRÁLNÍ ÚZEMÍ SE NEPOSÍLÁ, PROTOŽE HO NEMÁME. V datech
           nabídek není; je tam obec, a ta se s katastrálním územím
           často neshoduje. Poslat obec jako katastrální území by bylo
           pohodlné a byla by to nejhorší možná chyba — podklad by
           určoval jiný pozemek. Zůstane tedy prázdné a stránka si
           o ně řekne. */
        var q = ['cena=' + c];
        if (hasArea(d)) q.push('vymera=' + encodeURIComponent(String(Math.round(d.area))));
        if (d.druh) q.push('druh=' + encodeURIComponent(String(d.druh)));
        if (d.parcel && !/^[\s—-]*$/.test(String(d.parcel))) q.push('parcela=' + encodeURIComponent(String(d.parcel)));
        /* A KDYŽ ČÍSLO ZE ZDROJE NENÍ, POŠLE SE TO Z TEXTU INZERÁTU —
           ALE OZNAČENÉ. Parcelní číslo chybí u 86 % nabídek a bez něj
           podklad nejde dokončit; z popisu ho umíme přečíst u 214
           (pravidla v scripts/parcely-z-textu.mjs).
           Zvažoval jsem, že se posílat nebude: komentář o pár řádků výš
           říká „poslat obec jako katastrální území by byla nejhorší
           možná chyba" a tohle číslo taky neznáme z katastru. Jenže ten
           případ je jiný. Obec není katastrální území, zatímco tohle
           číslo v inzerátu stojí a výměra u něj sedí na nabídku. A hlavně:
           kdyby se neposlalo, člověk napíše TOTÉŽ číslo z TÉHOŽ inzerátu,
           jen bez varování. Posílá se proto s příznakem, podle kterého
           u pole stojí, odkud je a že se má ověřit. */
        else if (window.PK_POZEMEK && window.PK_POZEMEK.pc) {
          q.push('parcela=' + encodeURIComponent(String(window.PK_POZEMEK.pc)));
          q.push('parcela_z=inzerat');
        }
        return '<p class="pz-naklady">'
          + '<a href="kolik-stoji-koupe-pozemku.html?cena=' + c + '">Kolik koupě stojí dohromady</a>'
          + ' · <a href="hypoteka-na-pozemek.html?cena=' + c + '">Spočítat splátku hypotéky</a>'
          + ' · <a href="kupni-smlouva-pozemek.html?' + q.join('&') + '">Podklad pro smlouvu</a>'
          + '</p>';
      }()) : '') +


      '<div class="pz-cta">' +
        /* Vedlejší cesty ven. Hlavní tlačítko (inzerát nebo majitel)
           je nahoře u ceny; tady zůstalo, co se hodí AŽ když se člověk
           rozhodl, že ho pozemek zajímá: podívat se na něj v mapách
           a projít se kolem v panoramatu. */
        '<a class="pz-btn ghost" href="' + mapHref + '" target="_blank" rel="noopener">' + MAP_SVG + 'Otevřít v Mapy.cz' + VEN + '</a>' +
        '<a class="pz-btn ghost" href="' + panoHref + '" target="_blank" rel="noopener" title="Otevře Mapy.cz na nejbližším panoramatu z ulice. Mimo obce nemusí být nasnímané.">' + MAP_SVG + 'Nejbližší panorama' + VEN + '</a>' +      '</div>' +
      /* ZPOŽDĚNÍ DAT. Tohle na stránce chybělo úplně: člověk viděl cenu
         a termín, ale ne to, že se dívá na KOPII pořízenou někdy dřív.
         U dražby nebo exekuce je to rozdíl mezi „stihnu to" a marnou
         cestou. Datum je jediné, co se dá tvrdit poctivě — kdy robot
         naposledy obešel zdroje. Datum u JEDNOTLIVÉ nabídky se tvrdit
         nedá: pole „poprvé viděno" má sice každý záznam, jenže všech
         1 965 má tutéž hodnotu, protože se sloupec nastavil najednou.
         „V nabídce od" by tedy u všech lhalo stejně. */
      /* MOJE POZNÁMKA AŽ TADY. Stála na y 1 439 z 3 748, tedy dřív, než
         si člověk pozemek vůbec prohlédl — a psal si ji přitom až
         potom, co se rozhodl. Teď je u ostatních vlastních věcí. */
      '<section class="pz-pozn-box" aria-labelledby="pz-pozn-nadpis">' +
        '<div class="pz-pozn-hlava">' +
          '<h2 id="pz-pozn-nadpis">Moje poznámka</h2>' +
        '</div>' +
        /* JMÉNO POLE, NE JEN PLACEHOLDER. Naměřeno (oddíl 95): ze 946
           ovladačů na dvanácti typech stránek bylo tohle jediné, které
           nemělo přístupné jméno — spoléhalo na placeholder. Ten ale
           jméno pole není: zmizí, jak se začne psát, a odečítače ho
           berou jen jako záložní zdroj. Ukazuje se proto na nadpis
           oddílu („Moje poznámka"), který už tu stojí — vlastní text
           by byl druhé místo, kde se totéž říká, a ta dvě se rozejdou. */
        '<textarea id="pz-pozn-text" class="pz-pozn-pole" rows="3" maxlength="2000" ' +
          'placeholder="Co jste tu viděli — příjezd, sousedi, co říkal majitel…" ' +
          'aria-labelledby="pz-pozn-nadpis" aria-describedby="pz-pozn-kde"></textarea>' +
        /* TLAČÍTKO, I KDYŽ SE UKLÁDÁ SAMO (18. 12. 2026).
           Majitel: „u přidat poznámku není žádné tlačítko ani potvrzení
           nebo uložení, abych doopravdy věděl, že se to uložilo."
           Mělo to pravdu: uložení oznamovala jen šedá dvanáctka
           „uloženo" NAD políčkem, v hlavičce oddílu — tedy na telefonu
           většinou mimo obraz, protože při psaní zabere spodek displeje
           klávesnice. Člověk psal do pole, které se tvářilo, že s tím
           nic nedělá.
           Samo se ukládá dál (nic se nesmí ztratit, když člověk odejde),
           ale od teď je tu i tlačítko a stav stojí VEDLE NĚJ, pod
           políčkem — tam, kam se člověk dívá. Vypnuté tlačítko znamená
           „není co ukládat", a hned za ním stojí, co se naposledy stalo. */
        '<div class="pz-pozn-akce">' +
          '<button type="button" class="pz-pozn-ulozit" id="pz-pozn-ulozit" disabled>' +
            FAJFKA_SVG + '<span class="pz-pozn-ulozit-t">Uložit poznámku</span></button>' +
          '<span class="pz-pozn-stav" id="pz-pozn-stav" role="status" aria-live="polite"></span>' +
        '</div>' +
        /* VĚTA SE MUSELA ZMĚNIT SPOLU S CHOVÁNÍM. Stálo tu „zůstává jen
           v tomhle prohlížeči, nikam se neodesílá, nevidíme ji ani my".
           Od chvíle, kdy se poznámky vážou na účet, by to byla lež —
           a lež zrovna v tom jediném místě, kde se člověk rozhoduje,
           co o cizích lidech napíše. Píše se proto obojí, podle toho,
           jestli je přihlášený; text dosadí skript níž. */
        '<p class="pz-pozn-kde" id="pz-pozn-kde"></p>' +
      '</section>' +

      '<p class="pz-cas" id="pz-cas" hidden></p>' +

      /* VAROVÁNÍ U INZERÁTU OD MAJITELE — stejná věta jako na mapě
         (js/main.js). Stojí těsně před tlačítky, tedy u okamžiku, kdy
         se člověk chystá majiteli volat. */
      (d.type === 'majitel' ? '<p class="pz-pozor" role="note">Nikdy neposílejte zálohu ani rezervační poplatek předem. Nabídky od majitelů neověřujeme — vlastníka i parcelu si potvrďte v katastru a peníze posílejte až přes advokátní nebo notářskou úschovu.</p>' : '') +

      '<div class="pz-actions">' +
        '<a class="pz-abtn" href="' + katastrUrl(d) + '" target="_blank" rel="noopener">' + PIN_SVG + 'Otevřít v katastru' + VEN + '</a>' +
        '<button class="pz-abtn" type="button" id="pz-share">' + SHARE_SVG + 'Sdílet</button>' +
      '</div>' +

      /* Rozcestník až nakonec: kdo odsud odchází, odchází dál do webu,
         ne zpátky na mapu. */
      kamDalHtml();

    var host = document.getElementById('pz-detail');
    host.innerHTML = html;
    /* AKCE K CENĚ, KDYŽ JE NA TO MÍSTO. Na širokém displeji je pravý pruh
       připnutý — cena zůstane na očích i po odrolování k popisu — ale
       rozhodnout se podle něj nešlo: „Inzerát" a „Uložit" ležely v levém
       sloupci a při rolování zmizely, takže člověk musel rolovat zpátky
       nahoru k tomu, kvůli čemu na stránku šel. Přesouvá se JEDEN A TÝŽ
       prvek, ne jeho kopie: kopií by na stránce bylo dvakrát
       id="pz-fav" a „Uložit" by se přestalo hlásit ke kliknutí.
       Na telefonu se nedělá nic — blok zůstane přesně tam, kde byl, a
       pořadí bloků hlídá scripts/test-poradi-pozemku.mjs na 360 px. */
    try { zapojGalerii(host); } catch (e) {}
    try { pripniAkce(host); } catch (e) {}
    /* AŽ ZA PŘIPNUTÍM: pripniAkce na monitoru PŘESOUVÁ blok s cenou do
       pravého pruhu, takže se napřed musí ustálit rozvržení a teprve
       pak měřit, co se do dlaždice vejde. */
    try { zapisNaposledy(d); } catch (e) {}
    try { zapocitejZhlednuti(d); } catch (e) {}

    try { pzVyvojCeny(host); } catch (e) {}

    /* Mapa se staví až po vykreslení: potřebuje prvek v dokumentu a vlastní
       rozměr. Sama si pak počká, než se k ní člověk doroluje. */
    try { pripravMapu(d); } catch (e) {}

    // titulek stránky a vlastní adresa v kanonickém odkazu
    /* Titulek taky z ostrůvku, ať se servírovaná a vykreslená podoba
       neliší ani tady: stránka se jmenovala „Bystřice — 190 550 Kč ·
       Parcelka", zatímco v HTML stálo „Trvalý travní porost 4 889 m²
       — Bystřice | Parcelka". Bez ostrůvku (z mapy) zůstává to starší. */
    try {
      var _t = titulStranky();
      document.title = _t ? _t + ' | Parcelka'
        : d.place + ' — ' + fmt(d.price) + ' Kč · Parcelka';
    } catch (e) {}
    /* Kanonická adresa je VLASTNÍ stránka pozemku, ne obecná pozemek.html
       s dotazem. Sdílený odkaz tím vede tam, kde má každá nabídka svůj
       titulek, popis i náhled — přes „?p=…" viděl Facebook u všech 1 927
       nabídek totéž. Výpočet musí sedět s generátorem
       (scripts/generate-parcel-pages.mjs), proto je to týž obyčejný djb2. */
    try { nastavKanonickou('https://www.parcelaka.cz/' + vlastniAdresa(d)); } catch (e) {}

    // uložit
    var favBtn = document.getElementById('pz-fav');
    if (favBtn) favBtn.addEventListener('click', function () {
      var on = toggleFav(d);
      /* null = schránka to nevzala. Tlačítko se tedy NEPŘEPÍNÁ: to, co
         na něm stojí, dál platí — a hláška řekne proč. Táž věta jako
         na mapě, protože je to táž příhoda. */
      if (on === null) { toast('Nepovedlo se uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.'); return; }
      favBtn.classList.toggle('on', on);
      favBtn.querySelector('span').textContent = on ? 'Uloženo' : 'Uložit';
      /* Týž poskok jako ve výpisu (26. 12.) — viz css/styles.css,
         „Uložení má být vidět". */
      if (on) {
        favBtn.classList.remove('prave');
        void favBtn.offsetWidth;
        favBtn.classList.add('prave');
        setTimeout(function () { favBtn.classList.remove('prave'); }, 500);
      }
      toast(on ? 'Uloženo mezi oblíbené' : 'Odebráno z oblíbených');
    });
    /* A STÁHNOUT, CO JE NA ÚČTU. Bez tohohle by pozemek uložený na
       telefonu hlásil na počítači „Uložit" — tedy že uložený není.
       Tlačítko se po stažení srovná podle toho, co doopravdy platí. */
    if (favBtn) stahniUlozene(d, favBtn);
    // sdílet
    var shareBtn = document.getElementById('pz-share');
    if (shareBtn) shareBtn.addEventListener('click', function () {
      /* Sdílí se VLASTNÍ stránka pozemku, ne adresa, na které zrovna stojíme.
         Přes „?p=…" ukazoval náhled u všech nabídek totéž — a sdílení je
         přesně ta chvíle, kdy na náhledu záleží nejvíc. */
      var url = location.origin + '/' + vlastniAdresa(d);
      var title = 'Pozemek ' + d.place + ' — Parcelka';
      var text = t.label + ' · ' + d.place + ', okres ' + d.okres + ' · ' + areaTxt(d) + ' · ' + fmt(d.price) + '\u00a0Kč';
      if (navigator.share) { navigator.share({ title: title, text: text, url: url }).catch(function () {}); }
      else if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(function () { toast('Odkaz zkopírován'); }); }
      else { toast(url); }
    });

    /* ---- soukromá poznámka ---- */
    var poznEl = document.getElementById('pz-pozn-text');
    if (poznEl && global.PKPoznamky) {
      var stavEl = document.getElementById('pz-pozn-stav');
      /* KDE TA POZNÁMKA LEŽÍ, ZÁLEŽÍ NA PŘIHLÁŠENÍ — a člověk to musí
         vědět DŘÍV, než začne psát, ne až potom. Proto se věta dosazuje
         podle skutečného stavu, ne jako jeden text pro obě situace. */
      var kdeEl = document.getElementById('pz-pozn-kde');
      function rekniKde() {
        if (!kdeEl) return;
        if (global.PKPoznamky.prihlasen && global.PKPoznamky.prihlasen()) {
          kdeEl.innerHTML = 'Uloží se <b>k vašemu účtu</b>, takže ji uvidíte '
            + 'i na jiném telefonu a mezi uloženými pozemky. '
            + 'Čte ji jen váš účet — nikdo další, ani majitel pozemku.';
        } else {
          kdeEl.innerHTML = 'Zůstává <b>jen v tomhle prohlížeči</b>. '
            + 'Nikam se neodesílá, nevidíme ji ani my — a do jiného telefonu '
            + 'se nepřenese. Po přihlášení ji web uloží k účtu.';
        }
      }
      rekniKde();
      /* Doplnění z účtu může dorazit až po vykreslení; pak se políčko
         i věta srovnají podle toho, co doopravdy platí.
         A TAKY SE NA NĚJ MUSÍ POČKAT. Tenhle skript běží už při
         parsování stránky, kdežto js/auth.js má `defer` — při prvním
         vykreslení (z ostrůvku dat v HTML) proto přihlášení často ještě
         není po ruce, `sync()` tiše vrátí null a u pole zůstane věta pro
         nepřihlášeného: „zůstává jen v tomhle prohlížeči". Tedy nepravda
         o tom, kde ta poznámka skončí. Stejný závod jako u uložených
         pozemků výš; naměřeno 23. 10., když na web přišla CSP a
         načasování se posunulo. */
      function zUctuDopln() {
        if (!global.PKPoznamky.sync) return true;
        if (!(global.PKPoznamky.prihlasen && global.PKPoznamky.prihlasen())) return false;
        global.PKPoznamky.sync().then(function (n) {
          rekniKde();
          if (n == null) return;
          var zUctu = global.PKPoznamky.text(d);
          /* Nepřepisovat, co má člověk rozepsané pod rukou. */
          if (document.activeElement !== poznEl && zUctu && zUctu !== poznEl.value) {
            poznEl.value = zUctu;
            puvodni = zUctu;
          }
        }).catch(function () {});
        return true;
      }
      if (!zUctuDopln() && global.addEventListener) {
        global.addEventListener('load', function () {
          /* Ještě jednou krátce po 'load'. POZOR NA DŮVOD:
             `prihlasen()` o žádnou obnovu neříká — je to
             synchronní čtení schránky (js/auth.js:53 a 58). Tohle je
             pojistka proti POŘADÍ SKRIPTŮ, ne proti prošlému tokenu.
             Změřeno 29. 10.: config.js i auth.js mají `defer`, takže
             v `DOMContentLoaded` je PKAuth už přihlášený a první pokus
             uspěje; tahle cesta se dnes nepoužije. Zůstává proto, aby
             změna pořadí skriptů nezabila doplnění z účtu mlčky. */
          if (!zUctuDopln()) global.setTimeout(zUctuDopln, 400);
        }, { once: true });
      }
      poznEl.value = global.PKPoznamky.text(d);
      var puvodni = poznEl.value;
      var cas = null;
      var prstNaTlacitku = false;
      var ulozitEl = document.getElementById('pz-pozn-ulozit');
      var ulozitT = ulozitEl ? ulozitEl.querySelector('.pz-pozn-ulozit-t') : null;
      var zhasni = null;
      function rekni(t, chyba, hotovo) {
        if (stavEl) {
          stavEl.textContent = t;
          stavEl.classList.toggle('chyba', !!chyba);
          /* Zelená jen na okamžik po uložení. Kdyby svítila pořád,
             přestane se číst — a pak je to zase jen šedý text. */
          stavEl.classList.toggle('hotovo', !!hotovo);
          if (hotovo) {
            clearTimeout(zhasni);
            zhasni = setTimeout(function () { stavEl.classList.remove('hotovo'); }, 2600);
          }
        }
        srovnejTlacitko();
      }
      /* Vypnuté tlačítko = není co ukládat. Je to jediné místo, které
         o tom rozhoduje, ať se nápis a stav nerozejdou. */
      function srovnejTlacitko() {
        if (!ulozitEl) return;
        var zmeneno = poznEl.value !== puvodni;
        var jeText = !!poznEl.value.trim();
        ulozitEl.disabled = !zmeneno;
        /* Fajfka patří jen ke stavu „Uloženo". U prázdného políčka, kde
           není co uložit, by slibovala něco, co se nestalo. */
        ulozitEl.classList.toggle('je-ulozeno', !zmeneno && jeText);
        if (ulozitT) ulozitT.textContent = zmeneno
          ? (jeText ? 'Uložit poznámku' : 'Smazat poznámku')
          : (jeText ? 'Uloženo' : 'Uložit poznámku');
      }
      /* ČAS MÍSTO DRUHÉHO „ULOŽENO". Na tlačítku stav je; kdyby ho text
         vedle jen zopakoval, přestane se číst obojí. Čas říká něco
         navíc — kdy naposledy. */
      function kdy() {
        var h = new Date();
        return 'naposledy v ' + h.getHours() + ':' + String(h.getMinutes()).padStart(2, '0');
      }
      /* Po otevření stránky se neříká čas: uložilo se to kdysi jindy
         a vymyšlený čas by lhal. Stav nese tlačítko („Uloženo"). */
      if (puvodni) rekni('');
      srovnejTlacitko();
      /* POZNÁMKA ZNAMENÁ ZÁJEM — A ZÁJEM PATŘÍ K ULOŽENÝM (2. 11.).
         Majitel: „pokud si někdo napíše poznámku, automaticky by se měl
         pozemek uložit do oblíbených." Kdo si k pozemku píše, proč si ho
         nechává, o něj stojí — a dosud mu zůstal jen uvnitř inzerátu:
         ve výpisu, v porovnání ani v „Uložených" nebyl.
         JEN JEDNÍM SMĚREM. Smazání poznámky pozemek z uložených
         NEODEBÍRÁ (podmínka `t.trim()`) a odebrání z uložených nemaže
         poznámku: obojí by bylo rušení něčeho, o co člověk nežádal. */
      function ulozTed(rucne) {
        var t = poznEl.value;
        if (t === puvodni) {
          /* Klepnutí na tlačítko musí vždycky něco říct. Když se mezitím
             poznámka uložila sama, je odpovědí právě to — ne ticho. */
          if (rucne === true) {
            rekni(t.trim() ? kdy() : 'nic tu není', false, !!t.trim());
            toast(t.trim() ? 'Poznámka je uložená' : 'Poznámka je prázdná');
          }
          return;
        }
        var ok = global.PKPoznamky.uloz(d, t);
        var pridano = false;
        if (ok && t.trim() && !isFav(d)) {
          pridano = toggleFav(d) === true;
          /* Tlačítko se musí přepnout taky, jinak na něm dál stojí
             „Uložit" u pozemku, který uložený je. */
          if (pridano) {
            var fb = document.getElementById('pz-fav');
            if (fb) {
              fb.classList.add('on');
              var sp = fb.querySelector('span');
              if (sp) sp.textContent = 'Uloženo';
            }
          }
        }
        puvodni = t;
        /* Prázdná poznámka se SMAŽE, a říká se to — „uloženo" u prázdného
           pole by znamenalo, že se někam uložilo prázdno. A když poznámka
           pozemek zároveň uložila, musí to být vidět: tiché uložení by
           byla změna za zády. */
        rekni(ok ? (t.trim() ? (kdy() + (pridano ? ' · pozemek přidán k uloženým' : '')) : 'smazáno')
          : 'nepovedlo se uložit — paměť prohlížeče je plná', !ok, ok);
        /* Hláška jen po klepnutí na tlačítko. Při psaní by vyskakovala
           každých šest set milisekund a překryla by půlku stránky. */
        if (rucne === true) {
          toast(!ok ? 'Poznámku se nepovedlo uložit — paměť prohlížeče je plná. Uvolněte ji v Moje data.'
            : (t.trim() ? (pridano ? 'Poznámka uložena · pozemek přidán k uloženým' : 'Poznámka uložena')
              : 'Poznámka smazána'));
        }
      }
      /* Ukládá se po chvíli klidu, ne po každém písmenu: zápis do
         schránky je synchronní a při psaní by se do něj šlo třicetkrát
         za větu. A pak ještě při odchodu z pole a při opuštění stránky,
         ať se neztratí poslední věta. */
      poznEl.addEventListener('input', function () {
        rekni('…');
        clearTimeout(cas);
        cas = setTimeout(ulozTed, 600);
      });
      poznEl.addEventListener('blur', function () {
        if (prstNaTlacitku) return;
        clearTimeout(cas); ulozTed();
      });
      /* ODCHOD Z POLÍČKA NESMÍ TLAČÍTKU SEBRAT PRÁCI. Pořadí událostí je
         pointerdown → blur → click: kdyby uložil `blur`, klepnutí by už
         nemělo co ukládat, tlačítko by se mezitím vyplo a člověk by
         neviděl potvrzení, kvůli kterému na ně sahal. Zatímco je prst na
         tlačítku, `blur` tedy mlčí a ukládá až `click` — a říká to
         nahlas. Když prst odjede pryč bez klepnutí, uloží to za 600 ms
         ten běžný odklad, který se tu schválně neruší. */
      if (ulozitEl) {
        ulozitEl.addEventListener('pointerdown', function () { prstNaTlacitku = true; });
        ulozitEl.addEventListener('click', function () {
          prstNaTlacitku = false;
          clearTimeout(cas);
          ulozTed(true);
        });
        window.addEventListener('pointerup', function () {
          setTimeout(function () { prstNaTlacitku = false; }, 0);
        });
      }
      window.addEventListener('pagehide', function () { clearTimeout(cas); ulozTed(); });

      /* ZKRATKA K POZNÁMCE U NADPISU. Políčko zůstává dole mezi „mými
         věcmi"; nahoře je jen cesta k němu. Tlačítko se odkrývá TEĎ,
         tedy až je jisté, že políčko na stránce je — skryté tlačítko je
         lepší než tlačítko, které nikam nevede. */
      var skokEl = document.getElementById('pz-pozn-skok');
      if (skokEl) {
        var skokT = skokEl.querySelector('.pz-pozn-skok-t');
        /* Popisek říká, co se stane: dokud poznámka není, „Přidat";
           jakmile je, „Moje poznámka" — a je na první obrazovce vidět,
           že si člověk u téhle nabídky už něco zapsal. */
        function obnovSkok() {
          var ma = !!(poznEl.value || '').trim();
          if (skokT) skokT.textContent = ma ? 'Moje poznámka' : 'Přidat poznámku';
          skokEl.classList.toggle('ma-text', ma);
          skokEl.setAttribute('aria-label', ma
            ? 'Moje poznámka k tomuhle pozemku — přejít na ni'
            : 'Přidat poznámku k tomuhle pozemku');
        }
        obnovSkok();
        poznEl.addEventListener('input', obnovSkok);
        skokEl.hidden = false;
        skokEl.addEventListener('click', function () {
          var box = poznEl.closest ? poznEl.closest('.pz-pozn-box') : null;
          /* KDO SI VYPNE POHYB, TOMU SE NEROLUJE PLYNULE — a rozhoduje
             o tom STYLOPIS, ne tenhle řádek. `behavior` se proto
             nezadává vůbec: bez něj platí `scroll-behavior` z css
             (plynule), které `@media (prefers-reduced-motion:reduce)`
             vypíná. Do 11. 11. si to tady počítal každý soubor sám
             (pět kopií dotazu na médium, čtrnáct míst bez něj). */
          try { (box || poznEl).scrollIntoView({ block: 'center' }); }
          catch (e) { (box || poznEl).scrollIntoView(); }
          /* Zaostření AŽ PO doskoku: na telefonu vyskočí klávesnice
             a stránkou to hne, takže kdyby se zaostřilo hned, přistál
             by člověk jinde, než kam se rolovalo.
             JAK DLOUHO SE SKÁČE, ROZHODUJE STYLOPIS — a tenhle řádek si
             to u něj ZJISTÍ, místo aby si médium počítal sám: na <html>
             je scroll-behavior „smooth" a @media (prefers-reduced-motion:
             reduce) ho v css přepíná na „auto". Kdo má pohyb vypnutý,
             zaostří se tedy hned, a pravidlo zůstává na jednom místě.
             VADA, KTEROU TO OPRAVUJE (nalezeno 11. 11.): stála tu
             proměnná `klidne`, jejíž definice (vlastní kopie dotazu na
             médium) při úklidu pohybu zmizela — a `klidne` nebylo
             definováno NIKDE. Klepnutí na „Přidat poznámku" od té chvíle
             padalo na ReferenceError uprostřed obsluhy, takže se políčko
             nezaostřilo VŮBEC (nikomu, ne jen tomu s vypnutým pohybem)
             a box se ani nerozsvítil. Našla to scripts/test-poznamky.mjs
             na kontrole „políčko je zaostřené HNED". */
          var plynule = false;
          try { plynule = getComputedStyle(document.documentElement).scrollBehavior === 'smooth'; }
          catch (e) { plynule = true; }
          setTimeout(function () {
            try { poznEl.focus({ preventScroll: true }); } catch (e) { poznEl.focus(); }
          }, plynule ? 420 : 0);
          /* Krátké zvýraznění: po doskoku má být poznat, KAM se přišlo.
             Bez toho vypadá doskok doprostřed stránky jako překlep. */
          if (box) {
            box.classList.add('pz-pozn-sviti');
            setTimeout(function () { box.classList.remove('pz-pozn-sviti'); }, 1400);
          }
        });
        /* Po stažení poznámky z účtu se popisek srovná podle toho, co
           doopravdy platí (sync doběhne až po vykreslení). */
        if (global.PKPoznamky.sync) {
          global.PKPoznamky.sync().then(function () { obnovSkok(); }).catch(function () {});
        }
      }
    }

    /* ---- souřadnice: kopírování a navigace ---- */
    var sourKop = document.getElementById('pz-sour-kop');
    if (sourKop) sourKop.addEventListener('click', function () {
      var txt = sourKop.getAttribute('data-sour') || '';
      function hotovo() { toast('Souřadnice zkopírovány'); }
      /* Záložní cesta pro prohlížeče bez schránky (a pro stránku
         otevřenou bez HTTPS, kde clipboard API mlčí): text se vybere,
         ať ho jde zkopírovat ručně. Nic nedělat by bylo nejhorší. */
      function rucne() {
        try {
          var r = document.createRange();
          r.selectNodeContents(document.getElementById('pz-sour-text'));
          var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
          toast('Souřadnice označeny — zkopírujte je');
        } catch (e) { toast(txt); }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(hotovo).catch(rucne);
      } else { rucne(); }
    });
    var sourNav = document.getElementById('pz-sour-nav');
    if (sourNav) {
      /* KAŽDÝ TELEFON CHCE JINOU ADRESU. „geo:" otevře navigaci na
         Androidu, ale iPhone ji neumí a odkaz by prostě nic neudělal —
         to je horší než odkaz, který vede na mapu v prohlížeči. Proto
         se podle zařízení vybere: geo: na Androidu, maps.apple.com na
         iPhonu a Mapy.cz všude jinde (na počítači navigace nedává
         smysl, ale bod na mapě ano). */
      var ua = navigator.userAgent || '';
      /* Pět desetinných míst je asi metr — víc než dost na to, aby
         navigace našla pozemek, a hlavně bez toho, aby v odkazu svítilo
         15.014667000000031, což je jen zbytek po dvojkové aritmetice. */
      var la = d.lat.toFixed(5), ln = d.lng.toFixed(5);
      var cil;
      if (/Android/i.test(ua)) {
        cil = 'geo:' + la + ',' + ln + '?q=' + la + ',' + ln +
          '(' + encodeURIComponent(d.place || 'Pozemek') + ')';
      } else if (/iPhone|iPad|iPod/i.test(ua)) {
        cil = 'https://maps.apple.com/?ll=' + la + ',' + ln + '&q=' +
          encodeURIComponent(d.place || 'Pozemek');
      } else {
        cil = mapHref;
        sourNav.target = '_blank'; sourNav.rel = 'noopener nofollow';
      }
      sourNav.href = cil;
    }

    /* Zapiš, že se tenhle pozemek OTEVŘEL — výpis podle toho označí
       karty, které už člověk viděl. Až tady, po vykreslení: dokud
       nevíme, co se vykreslilo, není co značit. */
    try { if (global.PKVideno) global.PKVideno.oznac(d); } catch (e) {}
  }

  /* LIŠTA S CENOU A HLAVNÍ AKCÍ U SPODNÍHO OKRAJE TU BYLA A JE PRYČ.
     Na mobilu se po odrolování ceny přilepila ke spodnímu okraji kopie
     ceny a tlačítka „Inzerát". Vzniklo to z měření (stránka má 3 106 px,
     tedy 3,7 obrazovky, a hlavní tlačítka jsou až ve druhé polovině),
     jenže majitel webu to opakovaně odmítl: obojí už na stránce jednou
     je, lišta byla jejich kopie a na telefonu stála přes obsah.
     Je to tedy rozhodnutí, ne opomenutí — kdyby se to mělo vracet, ať
     se to vrací s jiným řešením než s pruhem přes obsah.
     S ní odešla i její zkouška (byla to jediná, co lištu měřila)
     a pravidlo, které kvůli ní zvedalo kolečko „Nahoru". */

  /* Adresa a indexování.
     Stránka detailu je jedna šablona pro všechny pozemky, rozlišená až
     parametrem ?p=. Kanonická adresa v HTML proto ukazuje na holou
     šablonu — jenže ta bez parametru vypíše „Pozemek nenalezen", takže
     vyhledávači se jako jediná nabízela prázdná stránka. Když pozemek
     najdeme, přepíšeme kanonickou adresu na tu jeho; když nenajdeme,
     řekneme vyhledávači, ať si tuhle stránku neukládá. */
  function nastavKanonickou(url) {
    var l = document.querySelector('link[rel="canonical"]');
    if (!l) { l = document.createElement('link'); l.setAttribute('rel', 'canonical'); document.head.appendChild(l); }
    l.setAttribute('href', url);
  }
  function neindexovat() {
    var m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'robots'); document.head.appendChild(m); }
    m.setAttribute('content', 'noindex,follow');
  }

  // I když pozemek nenajdeme, stránka musí mít hlavní nadpis. Bez něj neví,
  // kde je, ani čtečka pro nevidomé, ani vyhledávač — a je to přesně stav,
  // do kterého spadne každý starý odkaz na stažený inzerát.
  function renderEmpty() {
    /* STRÁNKA, KTERÁ UŽ OBSAH MÁ, SE NEPŘEPISUJE.
       Naměřeno v prohlížeči: 128 stránek ukončených nabídek hlásilo
       „Pozemek nenalezen". Generátor je přitom schválně nemaže a
       nechává na nich všechno, co o pozemku víme — cenu, výměru,
       parcelu, zdroj, tři podobné pozemky v okrese a pruh „Tato
       nabídka už není aktuální" i s datem. Důvod je v generátoru
       napsaný: smazaná stránka vrátí 404 a neřekne nic, a hlavní
       aktivum webu jsou zaindexované adresy.
       Jenže nabídka v datech logicky NENÍ (proto je stránka ukončená),
       tenhle skript ji nenašel a celý #pz-detail přepsal hláškou. Pro
       člověka to byla prázdná stránka, pro vyhledávač měkká
       čtyřistačtyřka — tedy přesně to, čemu se mělo předejít.
       Totéž platí, když se jen nepovede stáhnout řez dat: statická
       část je pořád lepší než hláška. Proto se tu nejdřív podíváme,
       jestli stránka něco má. */
    var hotovy = document.getElementById('pz-detail');
    if (hotovy && hotovy.querySelector('.pz-staticky')) return;
    /* „Nabídka", ne „pozemek": pod tímhle odkazem bývá i dům, chata
       nebo byt a stránka netuší která, protože záznam nenašla. */
    document.title = 'Nabídka nenalezena — Parcelka';
    neindexovat();
    document.getElementById('pz-detail').innerHTML =
      '<div class="pz-empty">' +
      '<div class="pz-empty-ico" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-info"/></svg></div>' +
      '<h1>Nabídka nenalezena</h1>' +
      '<p>Tuhle nabídku se nepodařilo najít — možná už byla stažena.</p>' +
      '<a class="btn-primary" href="index.html#mapa">Zpět na mapu a seznam nabídek</a></div>';
  }

  function kmBetween(la1, ln1, la2, ln2) {
    var R = 6371, r = Math.PI / 180;
    var dLat = (la2 - la1) * r, dLng = (ln2 - ln1) * r;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  /* ADRESA, NA KTEROU SE DÁ ODKÁZAT. Stažené nabídky mají vlastní
     vygenerovanou stránku (pozemek-<okres>-<obec>-<otisk>.html). Inzerát
     od majitele ŽÁDNOU NEMÁ: generátor staví stránky ze statických dat
     a živý inzerát v nich není. Sdílelo se přesto jméno takového souboru
     — tlačítkem „Sdílet" i kanonickou adresou v hlavičce — takže odkaz,
     který majitel pošle zájemci, vedl na nenalezenou stránku. */
  function vlastniAdresa(d) {
    if (d && d.type === 'majitel') {
      return d._lid
        ? 'pozemek.html?l=' + encodeURIComponent(d._lid)
        : 'pozemek.html?p=' + encodeURIComponent(pkeyPlny(d)) + '&ll=' + d.lat + ',' + d.lng;
    }
    return souborPozemku(d);
  }

  function findTarget(DATA) {
    var qs = location.search;
    /* Inzerát od majitele se hledá podle SVÉHO ID, ne podle klíče
       složeného z místa a parcely: to je jediný údaj, který se nezmění,
       když majitel opraví cenu nebo název obce. Klíč „?p=" zůstává —
       odkazy rozeslané dřív ho nesou — ale ID má přednost. */
    var mid = /[?&]l=([^&]+)/.exec(qs);
    if (mid) {
      var lid = null;
      try { lid = decodeURIComponent(mid[1]); } catch (e) {}
      if (lid) {
        var podle = DATA.filter(function (d) { return d._lid === lid; });
        if (podle.length) return { d: podle[0], presne: true };
      }
    }
    var mp = /[?&]p=([^&]+)/.exec(qs);
    var ml = /[?&]ll=([^&]+)/.exec(qs);
    var key = null, ll = null;
    if (mp) { try { key = decodeURIComponent(mp[1]); } catch (e) {} }
    /* Vlastní stránka pozemku (pozemek-<okres>-<obec>-<otisk>.html) si klíč
       nenese v adrese — předá ho rovnou. Adresa má přednost, aby starší
       rozeslané odkazy „?p=…" fungovaly i tehdy, kdyby se na takové
       stránce otevřely. */
    /* Výměra (a cena) jako ROZLIŠOVAČ. Klíč sám nestačí: když parcelní
       číslo v datech chybí a dvě nabídky v téže obci padnou po
       zaokrouhlení na stejné souřadnice, mají klíč shodný, ačkoli jde
       o různé pozemky. Naměřeno na 1 966 nabídkách: 32 takových skupin,
       v 21 se liší cenou nebo výměrou. Bez rozlišovače se brala prostě
       první, takže odkaz na tu druhou ukázal cizí cenu i výměru. */
    var vym = null, cen = null;
    var mv = /[?&]v=(\d+)/.exec(qs);
    if (mv) vym = parseInt(mv[1], 10);
    var mc = /[?&]c=(\d+)/.exec(qs);
    if (mc) cen = parseInt(mc[1], 10);
    if (key == null && window.PK_POZEMEK && window.PK_POZEMEK.k) {
      key = window.PK_POZEMEK.k;
      var lp = window.PK_POZEMEK.ll;
      if (!ml && lp && isFinite(lp[0])) ll = [lp[0], lp[1]];
      if (vym == null && isFinite(window.PK_POZEMEK.v)) vym = window.PK_POZEMEK.v;
      if (cen == null && isFinite(window.PK_POZEMEK.c)) cen = window.PK_POZEMEK.c;
    }
    if (ml) { try { var parts = decodeURIComponent(ml[1]).split(','); ll = [parseFloat(parts[0]), parseFloat(parts[1])]; } catch (e) {} }

    /* Klíč z adresy (?p=) i ten, který do stránky vepsal generátor
       (PK_POZEMEK.k), jsou POLNÍ klíče SE SOUŘADNICEMI — obojí je skládá
       pkeyPlny() / stejný výpočet v js/main.js. Porovnávalo se to tu
       s krátkým pkey(), takže shoda nikdy nenastala a pozemek se hledal
       až náhradní cestou „nejbližší bod do 500 m". Fungovalo to, ale
       zbytečně: se správným klíčem sedne 1 910 z 1 931 pozemků přesně
       a jen u 21 (shodná obec, parcela, okres i souřadnice) rozhoduje
       vzdálenost — a těm generátor stejně dělá jednu společnou stránku. */
    /* Nejdřív PŘESNĚ podle úplného klíče, a jen když nic, tak podle
       zkráceného (bez souřadnic). Starší nebo ručně upravené odkazy
       mohou nést kratší podobu a nemá smysl je odmítnout: u zkrácené
       podoby padne víc pozemků na jeden klíč, ale právě pro ten případ
       je pod tím rozhodování podle souřadnic. Odkazy, které web vyrábí
       sám, obsahují úplný klíč a sednou hned první cestou. */
    var cand = key != null ? DATA.filter(function (d) { return pkeyPlny(d) === key; }) : [];
    if (key != null && !cand.length) {
      cand = DATA.filter(function (d) {
        return [d.place || '', d.parcel || '', d.okres || ''].join('|') === key;
      });
    }
    /* Vrací se i TO, JAK se pozemek našel. Nález podle klíče je jistota,
       nález „nejbližší bod do 500 m" je jen odhad pro odkaz, jehož klíč
       se mírně změnil — a u inzerátu od majitele (ten ve statických
       datech není vůbec) je to skoro vždy CIZÍ pozemek: jiná cena, jiná
       výměra, jiné místo. Volající to musí umět rozlišit. */
    if (cand.length === 1) return { d: cand[0], presne: true };
    /* Víc nálezů na jeden klíč → rozhodne výměra, a při shodě i cena.
       Vzdálenost od souřadnic (o řádek níž) tu nepomůže: souřadnice mají
       ty pozemky po zaokrouhlení stejné, právě proto se klíč shoduje. */
    if (cand.length > 1 && vym != null) {
      var podleVymery = cand.filter(function (d) { return Math.round(d.area || 0) === Math.round(vym); });
      if (podleVymery.length > 1 && cen != null) {
        var presneji = podleVymery.filter(function (d) { return Math.round(d.price || 0) === Math.round(cen); });
        if (presneji.length) podleVymery = presneji;
      }
      if (podleVymery.length) return { d: podleVymery[0], presne: true };
    }
    if (cand.length > 1 && ll && isFinite(ll[0])) {
      cand.sort(function (a, b) { return kmBetween(ll[0], ll[1], a.lat, a.lng) - kmBetween(ll[0], ll[1], b.lat, b.lng); });
      return { d: cand[0], presne: true };
    }
    if (cand.length > 1) return { d: cand[0], presne: true };
    // žádná shoda podle klíče — zkus nejbližší podle souřadnic (klíč se mohl mírně změnit)
    if (ll && isFinite(ll[0])) {
      var best = null, bestD = Infinity;
      DATA.forEach(function (d) { var dd = kmBetween(ll[0], ll[1], d.lat, d.lng); if (dd < bestD) { bestD = dd; best = d; } });
      if (best && bestD < 0.5) return { d: best, presne: false };
    }
    return null;
  }

  function loadJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  /* DVĚ VĚCI, KTERÉ SE MĚLY DÍT PŘI PROHLÍŽENÍ POZEMKU — a neděly se
     ani jedna, protože obě visely na jednom místě, kam se nedalo dojít.
     Mapa měla kdysi vlastní panel s detailem (showDetail v js/main.js).
     Ten panel si zapisoval „Naposledy prohlédnuté" a u inzerátů od
     majitelů počítal zhlédnutí. Jenže klepnutí na pozemek dnes vede na
     tuhle stránku a showDetail zůstal jediný volaný odkud? Z pruhu
     „Naposledy prohlédnuté". Do toho pruhu se ale dostane jen to, co
     showDetail zapsal — kruh, do kterého se nedá vstoupit. Výsledek:
     pruh se nikdy neukázal a počítadlo zhlédnutí stálo na nule, zatímco
     profil slibuje „Zhlédnutí celkem".
     Zapisuje se to proto tam, kde se pozemek OPRAVDU prohlíží. */
  var KLIC_NAPOSLEDY = 'pk_recent_v1';
  function zapisNaposledy(d) {
    if (!d || !d.place) return;
    /* Týž klíč jako pkey() v js/main.js — pruh na úvodní stránce podle
       něj hledá pozemek v datech. Kdyby se ty dva výpočty rozešly, pruh
       by zůstal prázdný a nikde by to nekřiklo. */
    var k = pkeyPlny(d);
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem(KLIC_NAPOSLEDY) || '[]') || []; } catch (e) {}
    if (!Array.isArray(arr)) arr = [];
    arr = arr.filter(function (x) { return x !== k; });
    arr.unshift(k);
    try { localStorage.setItem(KLIC_NAPOSLEDY, JSON.stringify(arr.slice(0, 8))); } catch (e) {}
  }
  /* Zhlédnutí jen u inzerátů od majitelů (u stažených nabídek nemáme co
     počítat) a jen jednou za návštěvu webu, ať se číslo nenafukuje
     obnovením stránky. Volá se anonymně — bump_view je v databázi
     povolená i nepřihlášeným, protože zhlédnutí dělají hlavně oni. */
  var KLIC_ZHLEDNUTI = 'pk_videno_v1';
  function zapocitejZhlednuti(d) {
    if (!d || d.type !== 'majitel' || !d._lid) return;
    /* POČKAT NA PKAuth. Tenhle skript je v pozemek.html obyčejný, kdežto
       js/config.js a js/auth.js mají defer — v okamžiku okamžitého
       vykreslení z handoffu tedy global.PKAuth JEŠTĚ NEEXISTUJE. První
       verze se v tu chvíli jen tiše vrátila, a protože inzerát od majitele
       ve statických datech není, druhé vykreslení už nepřišlo: zhlédnutí
       se nezapočítalo NIKDY. Skripty s defer se spustí před
       DOMContentLoaded, takže jedna ta událost stačí — žádné vyčkávání
       v cyklu. */
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { posliZhlednuti(d); }, { once: true });
    } else {
      posliZhlednuti(d);
    }
  }
  function posliZhlednuti(d) {
    if (!(global.PKAuth && global.PKAuth.ready && global.PKAuth.rpc)) return;
    var videne = {};
    try { videne = JSON.parse(sessionStorage.getItem(KLIC_ZHLEDNUTI) || '{}') || {}; } catch (e) {}
    if (videne[d._lid]) return;
    /* Zapsat AŽ TĚSNĚ PŘED odesláním. Kdyby se to značilo dřív a odeslání
       pak neproběhlo, zhlédnutí by po celou návštěvu propadalo. */
    videne[d._lid] = 1;
    try { sessionStorage.setItem(KLIC_ZHLEDNUTI, JSON.stringify(videne)); } catch (e) {}
    try { global.PKAuth.rpc('bump_view', { p_id: d._lid }, false); } catch (e) {}
  }

  /* SPODNÍ LIŠTA S CENOU A AKCÍ JE PRYČ (30. 10.).
     =====================================================================
     Byla to připnutá karta u spodní hrany s cenou a tlačítkem, okoukaná
     od Rightmove a Zillow. Majitel ji nechal zrušit: „pořád tam dole
     bliká ta kravina ‚K dražbě‘." Před tím ji 29. 10. popsal jako
     „vidíš, jak to blbne dole, buguje se to přes všechno" a tehdy jsem
     ji jen předělal na plovoucí kartu a zjednodušil přepínání na jedno
     pravidlo. Nestačilo to a má pravdu i věcně:

       · POŘÁD SE OBJEVUJE A MIZÍ. Svítí, jakmile sjede cena z obrazovky,
         a zhasíná, když se k ní člověk vrátí — kdo listuje nahoru
         a dolů, kouká na blikání. Naměřeno na 390×844: jedno projetí
         stránky tam a zpět = dvě přepnutí, a s nimi i skok výšky
         stránky 3 727 ↔ 3 823 px (odsazení body.ma-listu 96 px).
       · NA iPHONU SE K TOMU PŘIDÁ PROHLÍŽEČ. Safari při rolování
         vysouvá a zasouvá svoje lišty, takže připnutá karta u spodní
         hrany poskakuje s nimi; to se z webu opravit nedá.
       · LEŽÍ PŘES OBSAH. Na majitelově snímku kryla řádek „Obvyklá cena
         v okolí do 25 km".

     Co se tím neztrácí: hlavní akce je ve stránce (řada .pz-akce-hlavni)
     a kulatý návrat nahoru zůstal — kdo dočte, má se čím vrátit. Na
     širokém displeji je pořád připnutý pruh s cenou vpravo (.pz-bok).
     Hlídá scripts/test-nahoru.mjs („u spodní hrany nestojí připnutá
     lišta"), ať se nevrátí oklikou. */

  function fillVerdict(d) {
    var el = document.getElementById('pz-verdict');
    if (!el) return;
    el.innerHTML = pzVerdictHtml(d);
  }

  // 1) OKAMŽITĚ vykresli z předaného pozemku (sessionStorage) — bez čekání na data.
  var quick = null;
  /* I předaný pozemek projde brankou. Zapsala ho sice mapa, která čistí taky,
     ale v úložišti prohlížeče leží mezitím kdokoli mohl sáhnout — a hlavně
     tady nemá být místo, kde se na cizí čištění spoléhá. */
  try { quick = PKCisteni.pozemek(JSON.parse(sessionStorage.getItem('pk_open') || 'null')); } catch (e) {}
  // předaný pozemek použij jen když sedí na adresu (?p=), ať se neukáže špatný
  var mp = /[?&]p=([^&]+)/.exec(location.search);
  var wantKey = null; if (mp) { try { wantKey = decodeURIComponent(mp[1]); } catch (e) {} }
  var rendered = false;
  /* Tady totéž: ?p= nese klíč se souřadnicemi, takže se s krátkým pkey()
     nikdy nesrovnal a okamžité vykreslení z sessionStorage se PŘESKAKOVALO
     vždy, když se na stránku přišlo přes ?p=. Stránka pak čekala na data,
     přestože je měla po ruce. */
  function sediNaAdresu(d, chtenyKlic) {
    if (chtenyKlic == null) return true;
    return pkeyPlny(d) === chtenyKlic
      || [d.place || '', d.parcel || '', d.okres || ''].join('|') === chtenyKlic;
  }
  if (quick && quick.place && sediNaAdresu(quick, wantKey)) {
    quick._id = 0;
    render(quick);
    rendered = true;
  }

  /* ŽIVÉ INZERÁTY OD MAJITELŮ. Statická data (data/opportunities.json)
     je NEOBSAHUJÍ — leží v databázi a mapa si je tahá zvlášť
     (public_listings v js/main.js). Tahle stránka je nečetla, takže
     inzerát od majitele se otevřel JEN klepnutím na mapě, kde se pozemek
     předá přes sessionStorage. Po obnovení stránky, ze záložky nebo
     z odkazu, který majitel poslal zájemci, se místo něj ukázal nejbližší
     STAŽENÝ pozemek do 500 m (cizí cena, cizí výměra), nebo „Pozemek
     nenalezen" — a na sdílení toho odkazu je celý inzerát postavený.

     Čeká se na PKAuth: js/config.js i js/auth.js mají v pozemek.html
     defer, tenhle skript ne. */
  var pozdeji = null, cekajici = null;
  function ziveInzeraty() {
    return new Promise(function (hotovo) {
      var poslano = false;
      function dej(v) {
        if (poslano) {
          // Pozdní odpověď. Když se ještě nestihlo nastavit, co s ní, počká si.
          if (v && v.length) { if (pozdeji) pozdeji(v); else cekajici = v; }
          return;
        }
        poslano = true;
        hotovo(v);
      }
      /* LHŮTA. Bez ní by na pomalé nebo spadlé databázi čekala i stránka
         obyčejné stažené nabídky — a těch je většina, přes devatenáct set.
         Odpověď, která přijde pozdě, se ale nezahazuje: stránka se z ní
         překreslí. */
      var cas = setTimeout(function () { dej([]); }, 2500);
      function zkus() {
        var A = global.PKAuth;
        if (!(A && A.ready && A.rpc)) { clearTimeout(cas); return dej([]); }
        A.rpc('public_listings', {}, false).then(function (res) {
          clearTimeout(cas);
          dej(res && res.ok && Array.isArray(res.data) ? PKCisteni.majitele(res.data) : []);
        }, function () { clearTimeout(cas); dej([]); });
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', zkus, { once: true });
      else zkus();
    });
  }

  // 2) Dotáhni celá data pro cenové srovnání (a jako záloha, když handoff chybí).
  function zpracuj(j, zive, jenPresne, radkyModelu) {
    /* Táž branka jako na mapě (js/cisteni.js). Tady chyběla, a nebylo to
       jen pro pořádek: adresa inzerátu se sice escapovala, takže atribut
       nešlo rozbít, ale „javascript:" v ní zůstalo — na podstrčených datech
       tu vznikl odkaz, který po klepnutí spustí cizí kód. Texty vycházely
       dobře díky esc() na každém místě výpisu; u href esc() nepomůže,
       protože schéma odkazu je platný obsah atributu. */
    var DATA = PKCisteni.pozemky((j && (j.opportunities || j.items || (Array.isArray(j) ? j : []))) || []);
    /* Do TÝCHŽ dat, ze kterých se počítá cenové srovnání i „podobné
       pozemky" — přesně jako na mapě (js/main.js je přidává do base před
       PKCisteni.pozemky). Kdyby je stránka pozemku držela stranou, obě
       strany by u téhož pozemku tvrdily jinou cenovou hladinu. */
    if (zive && zive.length) DATA = DATA.concat(zive);
    DATA.forEach(function (d, i) { d._id = i; });
    /* CENOVÝ MODEL SE STAVÍ Z TÉŽE HROMÁDKY JAKO NA MAPĚ — tedy BEZ
       DUPLICIT. Mapa odstraňuje duplicity hned na začátku boot()
       (js/main.js: odstranDuplicity) a model staví až z toho, co zbude;
       generátor okresních a krajských stránek taky (PKH.bezDuplicit).
       Stránka pozemku to nedělala, takže model stavěla z 2 018 nabídek
       místo 1 995 — a tentýž pozemek pak dostal na mapě a na své vlastní
       stránce JINÝ verdikt.

       Naměřeno na ostrých datech: ze 1 995 nabídek by se percentil
       rozešel u 315 (16 %) a odhad u 405 (20 %). Nejsou to zaokrouhlovací
       rozdíly: u Valašské Senice mapa říkala „3. percentil, vzorek 30,
       kraj Zlínský" a stránka „10. percentil, vzorek 10, okres Vsetín" —
       jiné číslo, jiný vzorek, jiná úroveň srovnání. Stačí, aby odebraná
       duplicita srazila okresní vzorek pod deset, a srovnání přeskočí
       o celou úroveň výš.

       Duplicitu určuje js/hlidani-logika.js, ne vlastní pravidlo: právě
       proto, že se to musí počítat stejně na všech stranách. Pro hledání
       pozemku na téhle stránce (findTarget) se používá pole PŘED
       odstraněním — kdo přijde s odkazem na tu podruhé vypsanou nabídku,
       má svou stránku dostat, ne „Pozemek nenalezen". */
    var PROMODEL = DATA;
    if (radkyModelu) {
      /* Model z malého souboru (data/model.json). Duplicity v něm už
         nejsou — odstranil je generátor řezů týmž pravidlem jako mapa —
         takže se tu nic dalšího nedělá. Že z toho vyjde znak za znakem
         totéž co z plných dat, měří scripts/test-model-vstup.mjs. */
      PROMODEL = radkyModelu;
    } else if (window.PKHlidani && window.PKHlidani.bezDuplicit) {
      PROMODEL = window.PKHlidani.bezDuplicit(DATA);
    } else {
      /* NAHLAS. Tiché ustoupení na DATA by znamenalo jiný verdikt než na
         mapě, a nikde by to nebylo vidět. V stránce pozemku stojí
         js/hlidani-logika.js jako obyčejný skript PŘED tímhle, takže se
         to stát nemá; kdyby se to pořadí rozešlo, chytí to
         scripts/test-konzole.mjs („stránka neshodila chybu"). */
      console.error('js/pozemek.js: chybí PKHlidani.bezDuplicit — cenový model by se '
        + 'rozešel s mapou (model z ' + DATA.length + ' nabídek včetně duplicit)');
    }
    buildIndex(PROMODEL);
    /* PŘEKRESLIT, i když už se něco vykreslilo — ale jen podle PŘESNÉHO
       nálezu. Vykreslení z handoffu je zkratka, aby stránka nebyla chvíli
       prázdná; plná data ze souboru jsou to pravé, a dřív se druhé
       vykreslení přeskakovalo vždy. Kdo na pozemek klepl na mapě, tím
       neviděl sekci „Sítě a vybavení" ani řádek „Vlastnictví:
       spoluvlastnický podíl" — a stačilo stránku znovu načíst, aby se
       objevily.
       Nález „nejbližší do 500 m" ale handoff přepsat NESMÍ: inzerát od
       majitele ve statických datech není, takže by se stránka převlékla
       do cizího pozemku. Tenhle cizí nález se dosud aspoň nevykresloval,
       jenže počítal se z něj cenový verdikt — na inzerátu od majitele
       tedy mohla stát věta o ceně sousedního pozemku. */
    /* HLEDÁ SE V TÉMŽE SEZNAMU, JAKÝ UKAZUJE VÝPIS — tedy BEZ DUPLICIT.
       Odstranění duplicit nejen zahazuje, ono i SKLÁDÁ: u dražby, kterou
       hlásí dva zdroje, se k té s celou výměrou přebere parcelní číslo
       z té druhé (js/hlidani-logika.js, lepsiZeDvou). Vznikne tím záznam,
       jaký v datech samostatně NENÍ — a právě ten je na kartě ve výpisu.
       Naměřeno na ostrých datech: 20 karet z 1 955 má klíč, který se
       v syrových datech nevyskytuje.
       Stránka pozemku přitom hledala v syrových datech, takže u těch
       dvaceti přesná shoda nikdy nenastala a padalo se na náhradní
       „nejbližší bod do 500 m" — a to je v obci s víc dražbami CIZÍ
       pozemek. Změřeno na kartě Rohatce: karta 1 043 887 Kč, stránka
       2 795 918 Kč. Tím se rozešel i klíč pozemku, takže poznámka
       napsaná na stránce se ukládala pod klíč, který na kartě nikdo
       nehledá — a odznak „Poznámka" se ve výpisu neukázal. Přesně na to
       si člověk, který web používá, stěžoval.
       Syrové záznamy zůstávají v seznamu ZA nimi: kdo přijde se starším
       odkazem na tu podruhé vypsanou nabídku, má svou stránku dostat,
       ne „Pozemek nenalezen". */
    var hledaci = DATA;
    if (window.PKHlidani && window.PKHlidani.bezDuplicit) {
      var bez = window.PKHlidani.bezDuplicit(DATA);
      /* Značka místo hledání v poli: porovnávat 2 012 × 1 955 záznamů
         kus po kuse by na telefonu stálo zbytečný čas. */
      bez.forEach(function (d) { try { d.__vbez = true; } catch (e) {} });
      hledaci = bez.concat(DATA.filter(function (d) { return !d.__vbez; }));
      bez.forEach(function (d) { try { delete d.__vbez; } catch (e) {} });
    }
    var nalez = findTarget(hledaci);
    /* PRVNÍ KOLO JEN NA PŘESNÝ NÁLEZ. Živé inzeráty od majitelů leží
       v databázi a čekat na její odpověď u všech stažených nabídek by
       znamenalo držet stránku na statické kostře kvůli něčemu, co se jich
       vůbec netýká. Sedí-li pozemek ve statických datech přesně, je hotovo
       hned; nesedí-li, teprve pak má smysl na databázi počkat — a to je
       právě případ inzerátu od majitele. */
    if (jenPresne && !(nalez && nalez.presne)) return false;
    var target = quick;
    if (nalez && (nalez.presne || !rendered)) target = nalez.d;
    if (target) {
      if (!rendered || target !== quick) render(target);
      fillVerdict(target);   // cenový verdikt teď máme z čeho spočítat
      // Až PO vykreslení — dřív ten odstavec na stránce ještě není.
      try { ukazCasDat(j && j.updated); } catch (e) {}
    } else if (!rendered) {
      renderEmpty();
    }
    return !!(nalez && nalez.presne);
  }
  // Obojí se pouští naráz, ať se nečeká jedno na druhé.
  var zivePrislib = ziveInzeraty();

  /* DVA MALÉ SOUBORY MÍSTO JEDNOHO VELKÉHO.
     Stránka pozemku si dřív brala celá data (638 kB, 56,5 kB přes drát),
     přestože z nich potřebuje dvě věci: SEBE a CELOSTÁTNÍ CENOVÝ MODEL.
     Sebe má v řezu svého okresu (8,6 kB průměrně, 1,6 kB přes drát),
     model v data/model.json (38,7 kB, 11,5 kB přes drát) — a ten je pro
     všechny stránky týž, takže se po první stránce bere z cache.
     Dohromady tedy asi 13 kB místo 56,5 kB a surově 42 kB místo 638 kB.

     ŽE Z TOHO VYJDE TOTÉŽ, NENÍ ÚVAHA: scripts/test-model-vstup.mjs staví
     model z plných dat i z malého souboru a porovnává všech 13 965 volání
     na všech nabídkách. Zkratka, která dá jiné číslo, by znamenala přesně
     tu vadu, kterou už jednou stálo 310 stránek — jiný verdikt na mapě
     a na stránce pozemku (scripts/test-shoda.mjs).

     Kdyby některý z těch dvou souborů nedojel, sáhne se po plných datech.
     Totéž když přijde živý inzerát od majitele: ten musí do modelu
     stejně jako na mapě, ale duplicitu mezi ním a stahovanou nabídkou
     rozhodne jen pravidlo, které zná obec — a tu malý vstup nenese.
     Přidat ji by stálo 11,4 → 19,0 kB přes drát kvůli případu, který
     dnes nenastává (v data/user-listings.json je nula inzerátů), takže
     se v tom případě radši dotáhne celek. */
  function plnaData() {
    loadJSON('data/opportunities.json').then(function (j) {
      var sedlo = zpracuj(j, [], true);
      zivePrislib.then(function (zive) {
        if (!sedlo || zive.length) zpracuj(j, zive, false);
        // Živá data po lhůtě: zpracuje se totéž ještě jednou, už s nimi.
        pozdeji = function (z) { zpracuj(j, z, false); };
        if (cekajici) { var z = cekajici; cekajici = null; pozdeji(z); }
      });
    });
  }

  var REZ = (window.PK_POZEMEK && window.PK_POZEMEK.r) || null;
  if (!REZ) {
    /* Šablona pozemek.html s ?p= (inzerát od majitele) řez nemá: neví se
       dopředu, o který pozemek jde. Tam zůstává dnešní cesta. */
    plnaData();
  } else {
    Promise.all([loadJSON(REZ), loadJSON('data/model.json')]).then(function (r) {
      var jRez = r[0];
      var radky = (r[1] && window.PK_CENY && window.PK_CENY.rozbalModel)
        ? window.PK_CENY.rozbalModel(r[1]) : null;
      if (r[1] && r[1].chyba) PRESNOST = r[1].chyba;
      if (!jRez || !radky) { plnaData(); return; }
      var sedlo = zpracuj(jRez, [], true, radky);
      zivePrislib.then(function (zive) {
        if (zive && zive.length) { plnaData(); return; }
        if (!sedlo) zpracuj(jRez, [], false, radky);
        pozdeji = function (z) {
          if (z && z.length) plnaData();
          else zpracuj(jRez, [], false, radky);
        };
        if (cekajici) { var z = cekajici; cekajici = null; pozdeji(z); }
      });
    });
  }

  // mobilní menu
  /* Mobilní menu má vlastní modul — js/menu.js. Tenhle kód tu byl
     ve své nejlepší podobě (se zavřením Escapem i klepnutím mimo), ale
     byl jen jedním ze čtrnácti výskytů v jedenácti různých podobách,
     a nejrozšířenější z nich (js/pozemek.js, 1 999 stránek) neumělo
     ani to Escape. Teď je to na jednom místě; hlídá scripts/test-menu.mjs. */
})(window);
