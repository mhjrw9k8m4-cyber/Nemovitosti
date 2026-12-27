/* Cenový model — jediné místo, kde se počítá, co je pozemek zhruba hodný.
 *
 * Proč zvlášť: mapa (js/main.js) i stránka pozemku (js/pozemek.js) měly každá
 * vlastní kopii srovnávání cen. Kopie se rozešly — stránka pozemku hlásila
 * „Výhodná cena" i u nabídek, které mapa už odmítala jako nevěrohodné.
 * Teď je model jeden a testuje se sám o sobě (scripts/test-ceny.mjs).
 *
 * Co model umí a co NEUMÍ — tohle je důležité a píše se to i uživateli:
 * pracujeme s cenami NABÍDKOVÝMI (inzeráty) a s vyvolávacími cenami dražeb.
 * Za kolik se pozemek nakonec opravdu prodal, ve veřejných zdrojích není.
 * Odhad proto říká „obvyklá nabídková cena podobných pozemků v okolí“,
 * ne „tržní cena“. Kdo si to splete, přeplatí.
 *
 * Používá se přes globální PK_CENY (žádné moduly — web je prosté skripty).
 */
(function (root) {
  'use strict';

  function hasArea(d) { return typeof d.area === 'number' && d.area > 0; }

  /* KOLIK METRŮ ZA TY PENÍZE OPRAVDU DOSTANU.
   *
   * U spoluvlastnického podílu stojí v inzerátu výměra CELÉ parcely, ale
   * cena jen za zlomek. Kdo dělí cenu celou výměrou, dostane číslo, které
   * neplatí pro nikoho: ani pro kupce podílu, ani pro srovnání s celými
   * pozemky. A právě tohle číslo se na webu ukazovalo jako „Kč/m²"
   * a řadilo se podle něj.
   *
   * Změřeno v Praze: prvních pět nabídek podle ceny, z toho čtyři podíly.
   * Lesní pozemek za 579 000 Kč se 7 770 m² svítil jako 75 Kč/m² —
   * nejlevnější ze všech. Jenže je to podíl 1/13, takže kupujícímu
   * připadne 598 m² a platí 969 Kč/m². Ve skutečnosti nejdražší z té
   * pětice. Pořadí bylo přesně obrácené.
   *
   * Proto se počítá z výměry, která kupujícímu připadne. Když velikost
   * podílu neznáme (inzerát ji neuvádí), nevrací se NIC — raději žádné
   * číslo než číslo, o kterém víme, že neplatí. */
  function zlomekPodilu(d) {
    if (!d) return null;
    if (!d.podil) return 1;
    var m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(d.zlomek || ''));
    if (!m) return null;
    var citatel = +m[1], jmenovatel = +m[2];
    if (!(citatel > 0) || !(jmenovatel > 0) || citatel > jmenovatel) return null;
    return citatel / jmenovatel;
  }
  /** Výměra, která kupujícímu opravdu připadne. null = nevíme. */
  function vymeraVCene(d) {
    if (!hasArea(d)) return null;
    /* U ČÁSTI PODÍLŮ UŽ JE ULOŽENÁ VÝMĚRA TA PODÍLOVÁ — a dělit ji
       zlomkem podruhé znamená tisknout cenu za metr násobně vyšší.
       Komentář o pár řádků níž (u MEZ_NEUVERITELNA) tuhle
       nejednoznačnost přiznával: „nevíme, které z těch dvou čísel
       v inzerátu je špatně — jestli je cena za celou parcelu, nebo je
       výměra už jen podílová". U jednoho zdroje to text inzerátu říká,
       a dá se to SPOČÍTAT:
         „k.ú. Rudice LV č. 65 o výměře 1976 m², podíl 1/2
          • Parcela č. 3591 - o výměře 3952 m²"
       Parcela 3 952 m², podíl polovina, uložená výměra 1 976 — tedy už
       ta polovina. Web tiskl 29 Kč/m², správně je 15. U podílu 3/20
       to byl sedminásobek.
       Příznak `vymera_podilu` nasazuje robot a jen tam, kde to inzerát
       DOKAZUJE (dvě nezávislé cesty, viz scripts/parcely-z-textu.mjs).
       Naměřeno na datech z 10. 10.: 359 z 522 podílů. Kde se to
       dokázat nedá, zůstává starý výpočet. */
    if (d.vymera_podilu) return d.area;
    var z = zlomekPodilu(d);
    return z == null ? null : d.area * z;
  }
  /* STROP UVĚŘITELNOSTI. Nad ním se cena za metr NEVRACÍ — platí tu
   * stejná věta jako u neznámého podílu o pár řádků výš: raději žádné
   * číslo než číslo, o kterém víme, že neplatí.
   *
   * Naměřeno na ostrých datech (1 957 nabídek, z toho 516 podílových):
   *   nabídky BEZ podílu   medián 54, 99 % 13 500, maximum 23 498 Kč/m²
   *   podíly, jak se počítají tady   medián 150, 99 % 10 906, maximum 370 703
   *   tytéž podíly, kdyby se nedělilo   medián 38, 99 % 1 032, maximum 5 078
   *
   * Nad 30 000 Kč/m² jsou přesně dvě nabídky a obě jsou podíly:
   *   Jihlava, zahrada 256 m² za 1 300 000 Kč, podíl 1/73 → 370 703 Kč/m²
   *   Praha, stavební 2 992 m² za 12 490 000 Kč, podíl 3/69 → 96 013 Kč/m²
   * U té jihlavské by z toho vyšlo, že celá ta zahrada má hodnotu
   * 94,9 milionu. Taková zahrada v Jihlavě není. Nevíme, které z těch
   * dvou čísel v inzerátu je špatně — jestli je cena za celou parcelu,
   * nebo je výměra už jen podílová — takže se netvrdí ani jedno.
   *
   * Proč pevné číslo a ne percentil z dat: percentil by s počtem
   * nesmyslů v datech sám vyrostl a strážce by se tiše rozpustil.
   * Pevné číslo naopak stárne, až trh poroste — proto k němu patří
   * zkouška, která přeměří skutečné maximum nabídek bez podílu a ozve
   * se, až se k mezi přiblíží (scripts/test-strop-ceny.mjs). Dnes je
   * mezi maximem a mezí 28 %. */
  var MEZ_NEUVERITELNA = 30000;
  /* A TÁŽ MEZ PRO BYDLENÍ, protože 30 000 Kč/m² je mez POZEMKOVÁ.
   *
   * Naměřeno 8. 11. na datech bez podílů: byt má medián 122 421 Kč/m²
   * podlahové plochy, tedy čtyřnásobek té meze. Pozemková mez by
   * z 1 209 bytů pustila 109 a u zbylých 1 100 by web napsal
   * „cena za metr neuvedena" u čísla, které v inzerátu stojí. Je to
   * tatáž třída vady jako strop v sítu u zdroje: mez posazená na
   * jedné komoditě a použitá na druhou.
   *
   *   byty    n=1182  med 122 421  p90 198 113  p99 260 021  max 357 143
   *   garáže  n=  25  med  46 000  p90  81 250  p99 108 333  max 108 333
   *
   * 500 000 je nad naměřeným maximem o 40 % — táž rezerva, jakou má
   * pozemková mez nad svým maximem (23 125 proti 30 000, tedy 30 %).
   * Platí pro kategorie, u kterých výměra znamená podlahovou plochu
   * (KAT_PODLAHOVA níž). Stárne stejně jako ta pozemková, a stejně ji
   * přeměřuje scripts/test-strop-ceny.mjs. */
  var MEZ_NEUVERITELNA_BYDLENI = 500000;
  /* JE TO POZEMEK? Nabídka bez kategorie je pozemek — tak vznikla
     všechna dnešní data a tak je zapsaný i výchozí stav v js/kategorie.js
     (VYCHOZI = 'pozemek'). Pravidlo stojí tady, protože je to nejnižší
     místo, kde se o pozemkovosti rozhoduje: cena za metr i filtr celých
     dat pro cenový model (jenPozemky níž) z něj čtou totéž. */
  function jePozemek(o) { return !o || !o.kat || o.kat === 'pozemek'; }

  /* KDE MÁ Kč/m² JASNÝ VÝZNAM — A KDE SE O NĚM MLČÍ.
   *
   * Do 8. 11. se model stavěl JEN z pozemků a byty s domy se o cenu
   * nedozvěděly nic: verdikt dostalo 1 618 z 3 874 nabídek (42 %)
   * a cenu za metr 1 954 (50 %). Bylo to správné mlčení, ne vada —
   * jedna nabídka bytu v pozemkové přihrádce pokřiví číslo všem
   * pozemkům v ní, ne jen sobě. Jenže od chvíle, kdy je polovina webu
   * bydlení, znamená to, že se web polovině svých nabídek nevyjádří
   * k tomu hlavnímu.
   *
   * ROZDĚLENÍ NENÍ „POZEMEK / NEPOZEMEK", ALE PODLE TOHO, CO VÝMĚRA
   * ZNAMENÁ. js/kategorie.js to u každé kategorie říká polem `mera`:
   *   'pozemek'    — plocha parcely (pozemek)
   *   'podlahova'  — podlahová plocha (byt, garáž)
   *   'obe'        — NEVÍME (dům, areál, farma)
   * U domu ze zdrojů nevyplývá, jestli uložené číslo je parcela, nebo
   * zastavěná plocha — naměřený medián 881 m² při 6 618 Kč/m² vypadá
   * na parcelu, ale „vypadá" není měření. Kč/m² se u nich proto
   * netvrdí dál a js/kategorie.js o nich mlčí i v popisku
   * (popisVymery vrací prázdno). Dům dostane srovnání celkové ceny,
   * až na něj bude vzorek na okres; dnes je jich 540 na 77 okresů,
   * z toho 13 okresů má aspoň deset.
   *
   * SEZNAM SE TU OPISUJE SCHVÁLNĚ, ze stejného důvodu jako jePozemek()
   * výš: js/ceny.js se nahrává i na stránkách, kde js/kategorie.js
   * není, a tahat tam kvůli jednomu seznamu druhý modul by stálo váhu
   * stránky. Že se ty dva seznamy nerozešly, hlídá
   * scripts/test-kategorie.mjs. */
  var KAT_PODLAHOVA = { byt: 1, garaz: 1 };
  function maPodlahovou(o) { return !!(o && o.kat && KAT_PODLAHOVA[o.kat]); }
  /** Dá se u téhle nabídky Kč/m² vůbec tvrdit? */
  function meritelnaVymera(o) { return jePozemek(o) || maPodlahovou(o); }

  /* SKUPINA, PODLE KTERÉ SE SROVNÁVÁ: u pozemku DRUH („Orná půda"),
   * u bydlení KATEGORIE („Byt").
   *
   * Tohle je celý trik, proč nevznikl druhý model vedle prvního. Model
   * indexuje přihrádky klíčem `typ|skupina|okres`; dokud skupinu
   * počítal druhGroup() ze samotného druhu, spadl byt do „Jiný
   * pozemek" (druhGroup je pozemkový soudce a co nepozná, hodí tam).
   * Jak skupina zná kategorii, byt se do pozemkové přihrádky
   * nedostane — a celá dosavadní mašinerie (okres → kraj → stát,
   * percentily, tabulka přesnosti, „kde je chyba přes polovinu, mlč")
   * platí beze změny a bez jediné kopie.
   *
   * druhGroup() zůstává, jak byla: čistá funkce JEDNOHO TEXTU
   * s mezipamětí podle řetězce. Volá se ze 43 míst a scripts/test-ceny
   * měří, že je čistá — měnit jí signaturu kvůli modelu by bylo
   * 43 příležitostí něco rozbít. */
  var SKUPINA_KAT = { dum: 'Dům', byt: 'Byt', chata: 'Chata', farma: 'Farma',
    areal: 'Areál', komercni: 'Komerční objekt', garaz: 'Garáž', jine: 'Jiná nemovitost' };
  function skupinaNabidky(o) {
    if (o && o.kat && o.kat !== 'pozemek') return SKUPINA_KAT[o.kat] || 'Jiná nemovitost';
    return druhGroup(o && o.druh);
  }
  /** Cena za metr, který kupující opravdu dostane. null = nevíme. */
  /* DVOJČE. Tahle funkce stojí doslovně i v js/hlidani-logika.js. Rozesílání
     upozornění běží v Node, kde se prohlížečový modul js/ceny.js
     nenačte, takže si pravidlo musí nést s sebou.
     Když se kopie rozejdou, nic nespadne — jen začne web tvrdit jiné
     číslo než mail o téže nabídce. Hlídá to scripts/test-strop-ceny.mjs:
     prožene obě kopie celými daty a výsledek musí být na znak stejný. */
  /* A JE TO CENA ZA METR POZEMKU, NE ZA METR ČEHOKOLI.
   *
   * Celý web s tím číslem počítá jako s pozemkovým poměrem: strop
   * uvěřitelnosti 30 000 Kč/m² (u pozemků je naměřené maximum 23 498),
   * percentilová stupnice barev na mapě, filtr „jen levné", řazení podle
   * ceny za metr, verdikt o ceně, vývoz do tabulky i upozornění mailem
   * a do telefonu — všude se jedno číslo srovnává napříč nabídkami.
   *
   * U bytu je Kč/m² podlahové plochy číslo stejně běžné, ale je to JINÁ
   * VELIČINA: byt za 35 000 Kč/m² a pole za 35 Kč/m² v jedné stupnici
   * znamená, že každý pozemek vyjde jako zdarma a „jen levné" přestane
   * dávat smysl. Strop by navíc většinu bytů tiše zahodil sám (běžná
   * cena bytu je nad 30 000 Kč/m²), takže by se web tvářil, že u nich
   * cenu za metr spočítat neumí — a to je lež z nedopatření, ne
   * rozhodnutí.
   *
   * U nepozemkové nabídky se proto nevrací NIC. Je to tatáž věta jako
   * u podílu neznámé velikosti o pár řádků výš: raději žádné číslo než
   * číslo, o kterém víme, že neplatí. Vlastní cenu za metr podlahové
   * plochy — s vlastním popiskem a vlastní stupnicí — dostanou byty
   * a domy spolu s cenovým modelem podle kategorie; do té doby se o nich
   * tohle číslo neříká. Které kategorie jsou pozemkové, rozhoduje `mera`
   * v js/kategorie.js; že se to nerozešlo, hlídá
   * scripts/test-kategorie.mjs. */
  function zaMetr(d) {
    if (!jePozemek(d)) return null;
    var v = vymeraVCene(d);
    if (!(v > 0) || !d || !(d.price > 0)) return null;
    var zm = d.price / v;
    return zm > mezNeuveritelna(d) ? null : zm;
  }
  /* PROČ `zaMetr()` ZŮSTÁVÁ POZEMKOVÁ, i když model už byty umí.
   *
   * Zkusil jsem 8. 11. pustit do zaMetr() i byty a garáže a hlídač
   * scripts/test-kategorie.mjs to zarazil — právem. Tahle funkce totiž
   * není popisek na kartě: TÝMŽ ČÍSLEM se nabídky SROVNÁVAJÍ MEZI
   * SEBOU. Změřeno, kdo ho čte: řazení podle ceny za metr
   * (perM2Val v js/main.js), filtr „jen levné", stupnice barev na
   * mapě, karta ve výpisu, porovnání (js/porovnani.js),
   * rádce (js/radce.js) a hlídání
   * „do N Kč/m²". Byt za 122 421 Kč/m² podlahové plochy v jedné
   * stupnici s polem za 44 Kč/m² znamená, že každý pozemek vyjde jako
   * zdarma — a nespadne nic, čísla se jen tiše pokřiví. Hlídání
   * „do 30 000 Kč/m²" by navíc začalo posílat upozornění na levné
   * garáže tomu, kdo si hlídá pozemky.
   *
   * CO SE TEDY 8. 11. ZMĚNILO: přihrádky modelu (skupinaNabidky výš)
   * a brána u odhadu. Verdikt o ceně se počítá VŽDY v přihrádce
   * vlastní kategorie — byt se srovnává s byty téhož okresu — takže
   * tam se nic nemísí a odhad naskočil z 1 618 nabídek na 2 836.
   * Vlastní cena za metr podlahové plochy u bytu je samostatná práce:
   * chce to oddělit „číslo k zobrazení" od „klíče ke srovnání" na
   * všech těch místech výš, a to je širší zásah než tenhle. */
  /** Která mez „neuvěřitelné" ceny za metr na tuhle nabídku platí. */
  function mezNeuveritelna(d) {
    return maPodlahovou(d) ? MEZ_NEUVERITELNA_BYDLENI : MEZ_NEUVERITELNA;
  }

  /* CENA ZA METR JEN DO VĚTY O TÉHLE NABÍDCE — nikdy ke srovnání.
   *
   * `zaMetr()` výš zůstává pozemková ze dvou odstavců výš uvedeného
   * důvodu: tím číslem se nabídky srovnávají MEZI SEBOU. Rádce ale
   * o bytu říká „o 32 % pod obvyklou cenou" a takové tvrzení se bez
   * čísel nedá přepočítat ani ověřit. Naměřeno 8. 11.: u bytů a garáží
   * věta čísla neměla vůbec, protože `zaMetr()` vrátil null — hlásil to
   * scripts/test-radce.mjs („bez čísel: tř. Budovatelů, Praha").
   *
   * Tohle číslo se počítá v TÉŽE přihrádce, v jaké vyšel verdikt nad
   * ním (byt proti bytům téhož okresu — viz skupinaNabidky a percentil),
   * takže se žádná stupnice přes kategorie nemíchá. Je to „číslo
   * k zobrazení", ne „klíč ke srovnání", a tím se ty dvě práce
   * oddělují: kdo potřebuje srovnávat, bere `zaMetr()`.
   *
   * U pozemku vrací totéž co `zaMetr()`; u čeho model neumí změřit
   * výměru (dům, areál — neví se, jestli je číslo parcela, nebo
   * zastavěná plocha) vrací null, protože tam není ani o čem mluvit. */
  function zaMetrVeSkupine(d) {
    if (!meritelnaVymera(d)) return null;
    var v = vymeraVCene(d);
    if (!(v > 0) || !d || !(d.price > 0)) return null;
    var zm = d.price / v;
    return zm > mezNeuveritelna(d) ? null : zm;
  }
  /** Vysvětlení k číslu, když je přepočtené z podílu (jinak prázdné). */
  function zaMetrPopis(d) {
    if (!d || !d.podil) return '';
    var z = zlomekPodilu(d);
    if (z == null) return '';
    /* U nabídek, kde je uložená výměra už podílová, se nic
       nepřepočítává — a věta to nesmí tvrdit. */
    if (d.vymera_podilu) {
      return 'Jde o spoluvlastnický podíl' + (d.zlomek ? ' ' + d.zlomek : '') +
        '. Výměra je ta podílová, tedy ta, která vám připadne — '
        + 'celá parcela je větší.';
    }
    return 'Přepočteno na spoluvlastnický podíl' + (d.zlomek ? ' ' + d.zlomek : '') +
      ' — tolik platíte za metr, který vám připadne. Výměra v inzerátu je celá parcela.';
  }

  /** Totéž v jedné krátké větě — pro místa, kde dlouhé vysvětlení stojí
   *  hned vedle.
   *
   *  Na stránce pozemku se o podílu dalo přečíst ČTYŘIKRÁT na jedné
   *  obrazovce: v dlaždici výměry, v dlaždici ceny za metr, v řádku
   *  „Vlastnictví" a ve verdiktu — a dlaždice s cenou za metr nesla
   *  celé souvětí z zaMetrPopis(), které verdikt o tři sta pixelů níž
   *  opakuje skoro doslova. Dlaždice má říct, CO to číslo je; proč a co
   *  si u toho ověřit, patří do verdiktu, který je na to udělaný.
   *  Dlouhá věta zůstává tam, kde je sama za sebe: v bublině u čísla
   *  ve výpisu, na mapě a na stránkách okresů. */
  function zaMetrKratce(d) {
    if (!d || !d.podil) return '';
    if (zlomekPodilu(d) == null) return '';
    return d.vymera_podilu ? 'za metr, který vám připadne' : 'přepočteno na váš podíl';
  }

  /* CENA, KTEROU NESTANOVIL TRH.
   *
   * Do srovnávací hladiny patří jen běžné nabídky — proto se vynechávají
   * dražby (vyvolávací cena je pod trhem z podstaty věci) a exekuce.
   * Prodej státní půdy podle § 12 zákona č. 503/2012 je ale taky `sale`,
   * a přitom to nabídková cena není: SPÚ prodává oprávněné osobě za cenu
   * stanovenou úředně, ne za cenu, na které se shodnou dva lidé na trhu.
   *
   * Změřeno na 1 988 nabídkách: SPÚ jich je 204 (10 %), všechny vedené
   * jako `sale`. Zemědělská půda od SPÚ má medián 8,3 Kč/m², zbytek trhu
   * 44,7 Kč/m² — PĚTINÁSOBNÝ rozdíl. Když se to počítá dohromady, je
   * medián okresu průměrem dvou různých světů, a v okrese, kde SPÚ nabízí
   * zrovna hodně, spadne na svoje číslo: Česká Lípa 8,3 Kč/m² (23 z 26
   * nabídek orné půdy je od SPÚ), Znojmo 8,2, České Budějovice 6,3.
   *
   * Nabídky samotné na webu zůstávají — jsou to skutečné příležitosti
   * a mají i svůj odkaz „Nabídka SPÚ ↗". Jen neurčují, co je „obvyklá
   * cena", přesně jako to neurčuje vyvolávací cena dražby. */
  function spravniCena(d) {
    return !!d && /SPÚ|státní půd/i.test(d.extra || '');
  }

  /* PAMĚŤ NA SKUPINU DRUHU. Funkce je čistá — z jednoho textu vyjde vždy
     totéž — a volá se nesrovnatelně častěji, než kolik má různých vstupů:
     naměřeno na jednom načtení úvodní stránky 3 954 volání na 13 různých
     hodnot `druh`, tedy 304× tentýž výpočet. Přitom to pokaždé znamená
     toLowerCase() a až deset hledání podřetězce; v profilu startu
     (telefon 390 px, procesor ×4) to dělalo 29 ms.
     STROP TU JE ZÁMĚRNĚ. Druhy přicházejí z dat, a kdyby se v nich někdy
     objevily tisíce různých textů, neměla by paměť růst bez konce. Nad
     stropem se počítá jako dřív — pomaleji, ale vždycky správně, a to je
     ta důležitější vlastnost. Že se obě cesty shodují i za stropem,
     přeměřuje scripts/test-ceny.mjs.

     A PROČ Map A NE OBYČEJNÝ OBJEKT: napsal jsem to napoprvé jako `{}`
     a hned to spadlo na vlastní kontrole. Druh „constructor" by z takové
     paměti vytáhl funkci Object, „__proto__" prototyp a „toString"
     funkci — tedy nikoli text, a ten by šel do stránky. Druhy přitom
     přicházejí z dat, ne z našeho kódu. Map žádné jméno klíče nedědí
     a navíc rozlišuje null, undefined i prázdný text bez toho, aby se
     klíč musel kódovat. */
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

  /* Okres → kraj. Bylo to jen v js/main.js, takže cenový model o krajích
   * nevěděl a odhad rovnou padal na celostátní medián. Patří to sem —
   * používá to model i mapa. */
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

  /* Kraj v 6. pádu. Skládat větu jako „v " + název + " kraji" dává
   * „v Středočeský kraji" — a u Vysočiny dokonce „v Vysočina kraji".
   * Čeština tohle neodpustí a čtenář si toho všimne dřív než čehokoli
   * jiného, co na té stránce stojí. */
  var KRAJ_KDE = {
    'Praha': 'v Praze',
    'Středočeský': 've Středočeském kraji',
    'Jihočeský': 'v Jihočeském kraji',
    'Plzeňský': 'v Plzeňském kraji',
    'Karlovarský': 'v Karlovarském kraji',
    'Ústecký': 'v Ústeckém kraji',
    'Liberecký': 'v Libereckém kraji',
    'Královéhradecký': 'v Královéhradeckém kraji',
    'Pardubický': 'v Pardubickém kraji',
    'Vysočina': 'na Vysočině',
    'Jihomoravský': 'v Jihomoravském kraji',
    'Olomoucký': 'v Olomouckém kraji',
    'Zlínský': 've Zlínském kraji',
    'Moravskoslezský': 'v Moravskoslezském kraji'
  };
  /** „ve Středočeském kraji" / „na Vysočině" / „v okrese Benešov". */
  function kdeText(uroven, nazev) {
    /* Okolí se jmenuje poloměrem, ne obcí: je to kruh kolem pozemku,
       ne správní jednotka, a tvářit se jinak by bylo nepřesné. */
    if (uroven === 'okoli') return 'v okolí do ' + nazev;
    if (uroven === 'okres') return 'v okrese ' + nazev;
    return KRAJ_KDE[nazev] || ('v kraji ' + nazev);
  }

  /* S ČÍM SE TA CENA SROVNÁVALA — a není to vždycky trh.
     Percentil („levnější než 78 %") se počítá v přihrádce
     `type|druh|okres`, tedy JEN proti nabídkám téhož typu: dražba se
     srovnává s dražbami, prodej s prodeji. U dražby je to vyvolávací
     cena proti vyvolávacím cenám, ne proti tomu, za kolik se pozemky
     prodávají — a to je docela jiné tvrzení. Stránka pozemku to říkala
     („pozemků téhož druhu V DRAŽBĚ v okrese Litoměřice"), karta na mapě
     a tipy na úvodní stránce ne: tam stálo jen „pozemků téhož druhu
     v okrese Litoměřice". Týž pozemek tak o sobě na dvou místech webu
     tvrdil dvě různé věci a to na kartě bylo to nepravdivé.
     Větu skládá tohle jedno místo, aby se ta tři znovu nerozešla. */
  function skupinaText(type) {
    if (type === 'drazba') return 'v dražbě';
    if (type === 'exekuce') return 'v nabídce';
    return 'v prodeji';
  }

  /* JAKÝM SLOVEM SE TA NABÍDKA POČÍTÁ (27. 12.).
     Karta i mapa psaly u KAŽDÉ nabídky „levnější než 92 % pozemků
     téhož druhu v prodeji v okrese Praha" — i u bytu, i u domu,
     i u garáže. V datech je dnes 994 bytů, 260 domů, 43 garáží
     a 33 chat, tedy skoro třetina webu, a u všech ta věta tvrdila,
     že se cena srovnává s pozemky. Nesrovnává: percentil se počítá
     v přihrádce `type|skupina|okres`, tedy byt proti bytům.
     Slovo je ve druhém pádě množného čísla, protože tak se do té
     věty hodí („levnější než 92 % BYTŮ"). Táž slova jako ve
     slovníku rádce (js/radce.js), jen jedno místo pro celý web. */
  var SLOVO_2P = { pozemek: 'pozemků', dum: 'domů', byt: 'bytů', chata: 'chat',
    garaz: 'garáží', areal: 'areálů', komercni: 'komerčních objektů',
    farma: 'usedlostí', jine: 'nemovitostí' };
  function slovoNabidky(o) {
    var k = o && o.kat ? String(o.kat) : 'pozemek';
    return SLOVO_2P[k] || 'nemovitostí';
  }
  /* A jestli má u toho slova smysl dodávat „téhož druhu". U pozemku
     ano: druh (orná půda, les, zahrada) mění cenu o řády a přihrádka
     ho rozlišuje. U bytu je „druh" prázdné slovo — přihrádka je
     prostě „byt". */
  function druhNabidky(o) {
    return (!o || !o.kat || o.kat === 'pozemek') ? ' téhož druhu' : '';
  }

  function median(serazene) {
    if (!serazene.length) return null;
    var n = serazene.length, p = Math.floor(n / 2);
    return n % 2 ? serazene[p] : (serazene[p - 1] + serazene[p]) / 2;
  }

  /* Postaví z dat indexy cen za m². Vrací objekt s metodami, ne globální stav —
   * ať se dá v testu postavit několik modelů vedle sebe. */
  /* Dvě hranice, o které se opírá celý web — mapa, karty i stránka pozemku.
     Jsou tady, a ne na třech místech v kódu, protože přesně takhle se už
     jednou rozešel cenový verdikt mezi mapou a stránkou. */
  var MEZ_SLEVA = 15;      // od kolika % pod obvyklou cenou se o slevě vůbec mluví

  /* POPTÁVKA — skóre, podle kterého web řadí výchozí pořadí „Doporučené"
     a podle kterého vybírá tu jedinou nabídku se štítkem „Doporučujeme".
     Žila v js/main.js. Je tady ze dvou důvodů.

     Ten první je výkon. Výchozí pořadí se řadí podle tohohle čísla, takže
     ho web potřebuje pro VŠECHNY nabídky — na obrazovce jich je přitom 24.
     Naměřeno v prohlížeči na telefonu 390 px: na jedno vykreslení úvodní
     stránky 3 899 volání odhadu ceny pro 1 925 různých pozemků. Odhad
     prohledává okolí, takže to byla podle profilu nejdražší položka
     startu. Číslo je funkcí JEN DAT (model se staví jako postav(DATA,
     null, PRESNOST), nic od uživatele do něj nejde), takže se dá spočítat
     při sestavení a poslat hotové — pole `dm` v data/mapa.json.

     Ten druhý je, proč to není opsané v generátoru: dvě kopie formule by
     se rozešly, přesně jako kdysi celý cenový verdikt mezi mapou
     a stránkou pozemku (viz hlavička souboru). Je proto jedna a tady;
     sestavení i prohlížeč volají tuhle. Odhad se dává ARGUMENTEM, aby
     funkce nemusela vědět, jak se k němu dojde — model má svou vlastní
     poptavka(d), která si ho obstará sama, a prohlížeč má přes čeho se
     dobrat skóre i ve chvíli, kdy se cenový model nepostavil vůbec.

     Že se předpočítané číslo v datech rovná spočítanému, přeměřuje
     scripts/test-poptavka.mjs. */
  var POPTAVKA_TYP = { drazba: 22, exekuce: 18, obec: 12, sale: 8, majitel: 10 };
  function poptavka(d, o) {
    var typeBonus = POPTAVKA_TYP[d.type] || 0;
    /* Dřív se tu počítalo (900 − cena za m²) / 18 — tedy ČÍM LEVNĚJŠÍ ZA METR,
       TÍM VÝŠ, bez ohledu na druh pozemku a na okolí. Orná půda za 6 Kč/m²
       tím porazila všechno ostatní a web ji vystrčil nahoru se štítkem
       „Doporučujeme" — přitom je to skoro jistě spoluvlastnický podíl.
       Doporučení se teď opírá o SLEVU PROTI SROVNATELNÝM POZEMKŮM, ne
       o absolutní cenu, a odmění jen pásmo, kde je sleva uvěřitelná.
       Nad hranicí uvěřitelnosti se body nedávají vůbec: co neumíme
       vysvětlit, to nemůžeme doporučit. */
    var body = 0;
    /* Body jen za slevu, které věříme. „Nejistá" znamená, že se ceny
       srovnávaných pozemků liší násobky — z jiné poloviny dat by vyšlo
       jiné číslo, takže doporučovat podle něj nemůžeme. */
    // Podíl body za slevu nedostane — viz podObvyklou. Bez toho bylo mezi
    // bodovanými 110 podílů z 280 a web je sám doporučoval nahoru.
    /* Státní půda podle § 12 body za slevu nedostane ze stejného důvodu
       jako podíl: rozdíl proti trhu u ní nevznikl na trhu, cenu stanovil
       úřad. Naměřeno: dvě takové nabídky měly plných 45 bodů, tedy mezi
       vším viditelným nejvíc — „Doporučujeme" se dává jedné nabídce na
       výřez, takže by to byly právě ony. */
    if (o && o.podleVelikosti && !o.pochybna && !o.nejisty && !o.podil
        && o.podOdhadem >= MEZ_SLEVA && !spravniCena(d)) {
      // 15 % → 0 bodů, 50 % a výš → plných 45.
      body = Math.min(45, Math.round((o.podOdhadem - MEZ_SLEVA) * 45 / 35));
    }
    return Math.max(6, Math.round(9 + typeBonus + body));
  }
  var MEZ_POCHYBNA = 60;   // od kolika % už to není sleva, ale důvod k ověření
  /* KDY ODHADU SAMI NEVĚŘÍME.
   *
   * Když se ceny srovnávaných pozemků mezi sebou liší málo, je medián
   * pevný. Když se liší o násobky, je medián náhoda — a číslo pod ním
   * taky. Měřítkem je mezikvartilové rozpětí dělené mediánem: 0 znamená
   * „všechny stejné", 1,2 znamená „prostřední polovina se liší o 1,2
   * mediánu" — a protože dolní kvartil je vždy pod mediánem, znamená to
   * taky, že horní kvartil je nejmíň 2,2krát vyšší než dolní. Naměřeno
   * na označených odhadech: nejmíň 2,6krát, obvykle 4,8krát. Text „ceny
   * se mezi sebou liší násobky" tedy není nadsázka u žádného z nich.
   *
   * ČÍM SE HRANICE OVĚŘILA. Ne dojmem, a ne ani srovnáním modelu se sebou:
   * desetinovým křížovým měřením, ve kterém model cenu odhadovaného
   * pozemku NEVIDÍ (postaví se z devíti desetin dat a odhaduje tu
   * desátou). U označených odhadů je medián chyby 44–51 %, u ostatních
   * 23–24 % — tedy dvojnásobek, a shodně při šesti různých rozdělení do
   * desetin (poměr 1,90 až 2,11). Tolik se mýlit a tvrdit přitom částku
   * na korunu nelze.
   *
   * HRANICE SE MUSELA PŘEPOČÍTAT, když se první krok srovnání změnil na
   * deset nejbližších pozemků do 25 km. Dřív se srovnávalo s celým
   * okresem nebo krajem, kde jsou ceny roztahanější (medián rozptylu
   * 0,80), a hranice 2 tam dávala smysl. V okolí je rozptyl těsnější
   * (medián 0,47), takže 2 najednou označovalo jen 4 % odhadů — a u těch
   * byla chyba 32 % proti 26 % u neoznačených, tedy skoro žádný rozdíl.
   * Příznak tím přestal cokoli oddělovat. Měření na pěti hranicích:
   *
   *   hranice  označeno  chyba označených / ostatních  štítků „pod odhadem"
   *   0,75     33 %      44 % / 21 %                   43 %  (moc)
   *   1,0      20 %      52 % / 22 %                   29 %  (moc)
   *   1,2      14 %      46 % / 23 %                   18 %
   *   1,5       8 %      46 % / 25 %                   12 %  (slabší odstup)
   *   2,0       5 %      32 % / 26 %                    6 %  (neoddělí nic)
   *
   * 1,2 je nejnižší hranice, u které „nejistých" zůstává menšina štítků
   * „pod odhadem" (18 % ze 488) — nad ní by z varování byl šum — a zároveň
   * nejvyšší, u které odstup chyby drží dvojnásobek při každém rozdělení.
   *
   * Velikost vzorku NIC nepředpovídá (rozchod 13 % u vzorku do deseti
   * nabídek, 15 % u dvaceti) — proto se hlídá rozptyl, ne počet. */
  var MEZ_ROZPTYL = 1.2;
  /* Od jaké naměřené chyby druhu se částka přestane tvrdit. Padesát
     procent je úsudek, ne zlom v datech: nad ním odhad mine typicky
     o víc než polovinu ceny, a to už není vodítko. Dnes to odděluje
     ornou půdu (22 %), louku (31 %), stavební (35 %), vinici (42 %)
     a les (45 %) od ostatní plochy (61 %) a „jiného pozemku" (284 %). */
  var MEZ_CHYBA_DRUHU = 50;

  /* ROZBALENÍ SLOUPCOVÉHO VSTUPU MODELU (data/model.json).
   *
   * Stránka pozemku nepotřebuje celá data — z uložených nabídek čte
   * model jen pět polí (okres, druh, typ, výměra, cena). Generátor řezů je
   * proto ukládá sloupcově a se slovníky: 42,6 kB místo 638 kB surově
   * a 12,0 kB místo 56,5 kB přes drát. Tady se to zpátky rozbalí na
   * pole objektů, jaké postav() čeká.
   *
   * Nic se nedopočítává a nic nezaokrouhluje: výměra a cena jsou celá
   * čísla ze zdroje, takže model z tohohle vstupu vyjde znak za znakem
   * stejně jako z plných dat. Měří to scripts/test-model-vstup.mjs na
   * všech nabídkách, ne na vzorku.
   *
   * Vrací null, když vstup nemá tvar, jaký má mít — volající pak ví, že
   * má sáhnout po plných datech, místo aby postavil model z ničeho.
   */
  /* Nad touhle mezí se k verdiktu píše, že většina srovnání je od
     jednoho inzerenta, a úvodní stránka takovou nabídku nenabízí jako
     nejlepší příležitost. Stojí tu, a ne v postav(), protože ji čte
     i js/pozemek.js a js/main.js — jedno číslo, jedno místo. */
  var MEZ_PRIZNAT_INZERENTA = 0.5;

  function rozbalModel(j) {
    if (!j || !Array.isArray(j.a) || !Array.isArray(j.c)) return null;
    var okresy = j.okresy || [], druhy = j.druhy || [], typy = j.typy || [];
    /* Kategorie nabídky (byt, garáž, …) — bez ní by byt z malého souboru
       spadl do přihrádky pozemku; viz skupinaNabidky níž. Starší soubor
       sloupec nemá, pak je kategorie prázdná a vyjde pozemek jako dřív. */
    var kategorie = j.kategorie || [], k = j.k || [];
    var o = j.o || [], d = j.d || [], t = j.t || [], a = j.a, c = j.c;
    var la = j.la || [], lo = j.lo || [];
    /* Otisk inzerenta: slovník jmen a sloupec indexů, −1 = neznámý.
       Bez něj by stránka pozemku počítala srovnávací hladinu z jiných
       podkladů než mapa (hladina slučuje nabídky jednoho inzerenta, viz
       postav níž) — a o témž pozemku by tvrdily jiný verdikt. */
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
        /* Příznak podílu ve vstupu není a nemá být: model ho čte vždy
           z nabídky, o které se rozhoduje, ne z uložených polí. */
      };
    }
    return ven;
  }

  /* DO MODELU JEN POZEMKY — A FILTRUJE SI TO MODEL SÁM.
     ==================================================================
     Od 5. 11. nese web všechny nemovitosti, ne jen pozemky. Tenhle
     model ale počítá JEDNU VĚC: obvyklou cenu za metr POZEMKU. Z ní
     vychází medián okresu, percentil nabídky i verdikt „levné".

     Byt má výměru podlahovou a v ceně domu je stavba, takže jedna
     taková nabídka v přihrádce pokřiví číslo VŠEM ostatním, kdo v ní
     jsou — ne jen sobě. To je horší než nemít odhad vůbec.

     PROČ TADY, A NE U VOLAJÍCÍCH: `postav()` se volá z devíti míst
     (js/main.js, js/pozemek.js a pět generátorů). Devět míst znamená
     devět příležitostí zapomenout, a zapomenutý filtr se nijak
     neprojeví — jen čísla tiše ujedou. Model je definicí model cen
     pozemků, takže si vstup hlídá sám.

     PRAVIDLO JE TOTÉŽ CO `PKKategorie.jePozemkova`: `kat` chybí (což
     je výchozí pozemek) nebo je 'pozemek'. Tady se opisuje schválně —
     js/ceny.js se nahrává i na stránkách, kde js/kategorie.js není,
     a tahat tam kvůli jedné podmínce dva moduly by stálo váhu stránky.
     Že se ty dva pojmy nerozešly, hlídá scripts/test-kategorie.mjs. */
  function jenPozemky(DATA) {
    if (!Array.isArray(DATA)) return DATA;
    return DATA.filter(jePozemek);
  }
  /* Vstup modelu od 8. 11.: nabídky, u kterých Kč/m² něco znamená —
     pozemky (plocha parcely) a byty s garážemi (podlahová plocha).
     Dům, areál a farmu to pouští dál nepustí: jejich výměra je podle
     js/kategorie.js `mera: 'obe'`, tedy neznámo co, a medián z toho by
     byl číslo bez významu. Že se byt nemůže dostat do pozemkové
     přihrádky, nezajišťuje tenhle filtr, ale skupinaNabidky() výš —
     filtr řeší jen to, co do modelu nepatří vůbec.
     jenPozemky() zůstává: volá ji scripts/presnost-odhadu.mjs a měřidla,
     která porovnávají varianty POZEMKOVÉHO odhadu. */
  function doModelu(DATA) {
    if (!Array.isArray(DATA)) return DATA;
    return DATA.filter(meritelnaVymera);
  }

  function postav(DATA, okresKraj, chybaDruhu) {
    DATA = doModelu(DATA);
    okresKraj = okresKraj || OKRES_KRAJ;
    /* JAK PŘESNÝ TENHLE MODEL JE, PODLE DRUHU. Přijde z data/model.json
       jako { "Orná půda": { ch: 22, z: 543, n: 567 }, … } — křížově
       naměřený medián chyby v procentech, u kolika nabídek odhad vznikl
       a kolik jich v té skupině je (scripts/presnost-odhadu.mjs).
       KDYŽ TO VOLAJÍCÍ NEPŘEDÁ, nic se nepředstírá: u čísla se nenapíše
       rozmezí a nic se neumlčí. Radši žádné tvrzení o nejistotě než
       vymyšlené. */
    chybaDruhu = chybaDruhu || null;
    /* KDY PŘIHRÁDKA PŘESTÁVÁ BÝT SROVNÁNÍM VŮBEC.
     *
     * Devět desetin nabídek od jednoho inzerenta už není trh, je to
     * cenník — percentil by říkal „levnější než 78 % pozemků" o tom,
     * co jeden prodejce nacenil sám proti sobě. Tam se verdikt nevydá.
     *
     * NIŽŠÍ MEZ BYLA ZMĚŘENÁ A ZAMÍTNUTÁ. Při polovině zbylo z 912
     * verdiktů 313 a z celé republiky zůstaly u orné půdy JEN DVA
     * okresy, které vůbec nějaký verdikt dají (Praha-východ
     * a Praha-západ, a jejich hladiny se liší o devět procent) — tedy
     * funkce, která se tváří, že existuje, a nefunguje nikde.
     * Naměřeno (23. 10., 1 932 nabídek po odečtení duplicit):
     *
     *     mez    verdiktů   „Výhodná cena"   z toho velkoobchodníkových
     *     bez         912             236                 130 (55 %)
     *     0,9         876             231                 126
     *     0,8         824             214                 110
     *     0,7         621             183                  83
     *     0,6         427             142                  48
     *     0,5         313             107                  23
     *
     * Místo mlčení se proto PŘIZNÁ, s čím se srovnávalo: percentil vrací
     * i `podilInz` — podíl největšího inzerenta v té přihrádce — a kde
     * je nad polovinou, napíše se to pod verdikt. Úvodní stránka takové
     * nabídky navíc nenabízí jako „nejlepší příležitosti": tvrdit
     * „nejvýhodnější" o ceně, kterou nacenil jeden prodejce proti sobě,
     * je horší než ji neukázat.
     *
     * Druhá zkoušená cesta — sloučit nabídky jednoho inzerenta na jeho
     * medián („jeden inzerent, jeden hlas") — vyšla HŮŘ, a to měřením:
     * z 912 verdiktů zbylo 740, odznak „Výhodná cena" naopak vyskočil
     * z 193 na 289 a z toho 170 (59 %) by patřilo zrovna tomu
     * velkoobchodníkovi. Je to pravda (jeho ceny JSOU pod trhem), ale
     * jako „nejlepší příležitosti" by se na úvodní stránce vysypal
     * cenník jednoho prodejce. Odmítnuto. */
    var MEZ_JEDEN_INZERENT = 0.9;
    var podleTypu = {};     // type|druh  → ceny za m² (na věrohodnost)
    /* TÉŽ, ALE MÍSTNĚ. Percentil bral pozemky téhož druhu z CELÉ
       republiky. Odhad o kus níž to schválně nesmí — stojí u něj, že
       „medián orné půdy za celou republiku nevypovídá o konkrétním
       okrese nic". Odznak se tím neřídil, a tak si web na jedné
       obrazovce odporoval: „Vyšší cena — dražší než 78 % podobných"
       a hned pod tím „o 26 % pod obvyklou cenou v okrese Praha-západ".
       Změřeno na 1 973 nabídkách: ze 1 403 odznaků by 410 (33 %) při
       místním srovnání vyšlo JINAK. Nejde o pár výjimek, ale o třetinu
       verdiktů. Srovnává se proto stejně jako u odhadu — okres, pak
       kraj, dál ne. */
    var typOkres = {};      // type|druh|okres → ceny za m²
    var typKraj = {};       // type|druh|kraj  → ceny za m²
    var nabidkyOkres = {};  // druh|okres → ceny za m² POUZE z běžných nabídek
    var nabidkyKraj = {};
    var nabidkyCR = {};
    /* Přihrádky po půl stupni (asi 55 × 35 km). Hledá se v devíti
       sousedních, takže kruh 25 km se do nich vždycky vejde — a místo
       dvou tisíc nabídek se projde pár desítek. Bez toho by úvodní mapa
       počítala vzdálenosti dva miliony krát. */
    var OKOLI_PRIHRADKA = 0.5;
    var okoliPrihradky = {};

    DATA.forEach(function (d) {
      if (!hasArea(d) || !d.price) return;
      /* ÚŘEDNĚ STANOVENÁ CENA SE DO MODELU NEDOSTANE VŮBEC — ani do
         percentilu. Model odpovídá na jedinou otázku: „kolik tady
         pozemky stojí". Na to je cena, kterou stanovil úřad, špatné
         pozorování ve VŠECH přihrádkách, ne jen v té srovnávací. Kdyby
         se vynechávala až o kus níž, počítal by se z ní percentil
         („dražší než 78 % podobných") — a ten by u zahrad srovnával trh
         s cenami dvacetkrát nižšími. Viz spravniCena výš.
         Zároveň to drží data/model.json a plná data v souladu: malý
         soubor je sloupcový a pole `extra` nenese, takže tyhle nabídky
         vůbec neveze — kdyby je plná data počítala, dal by každý jiný
         výsledek a scripts/test-model-vstup.mjs by to ohlásil. */
      if (spravniCena(d)) return;
      var g = skupinaNabidky(d), m2 = d.price / d.area;
      (podleTypu[d.type + '|' + g] = podleTypu[d.type + '|' + g] || []).push(m2);
      if (d.okres) {
        var ko = d.type + '|' + g + '|' + d.okres;
        pridejDoHladiny(typOkres, ko, m2, d.inz);
        var kk = okresKraj[d.okres];
        if (kk) pridejDoHladiny(typKraj, d.type + '|' + g + '|' + kk, m2, d.inz);
      }
      // Do srovnávací hladiny patří jen běžné nabídky. Vyvolávací cena dražby
      // je pod trhem z podstaty věci — kdyby se počítala do průměru, srovnávali
      // bychom dražby samy se sebou a žádný rozdíl by nevyšel.
      if (d.type !== 'sale') return;
      /* SPOLUVLASTNICKÉ PODÍLY V HLADINĚ ZŮSTÁVAJÍ — a stálo to za změření.
       *
       * Vypadá to jako chyba: u podílu je cena za zlomek, ale výměra celá,
       * takže jeho Kč/m² není cena za metr země. Web to sám jinde říká —
       * podílu se odhad ani percentil nedělá, protože „s celými pozemky se
       * to srovnat nedá". Jako srovnávací vzorek se ale používá dál, a to
       * zavání dvojím metrem. Je jich přitom dost: 516 z 1 861 nabídek na
       * prodej (27,7 %) a jejich medián leží na 72 % hladiny celých
       * pozemků (38 proti 53 Kč/m²).
       *
       * Změřeno metodou „vynech jeden" — hladina se postaví bez té nabídky,
       * kterou zrovna odhadujeme, a odhad se porovná s její skutečnou
       * nabídkovou cenou. Na téže množině 1 095 celých pozemků:
       *
       *     s podíly v hladině    medián chyby 30,1 %
       *     bez podílů            medián chyby 31,3 %
       *     bez podílů je odhad blíž u 350, DÁL u 415, stejně u 330
       *     a 53 nabídek by o odhad přišlo úplně (vzorek klesne pod mez)
       *
       * A JEŠTĚ TŘETÍ MOŽNOST, kterou tohle měření původně nemělo:
       * nechat je v hladině, ale PŘEPOČÍTANÉ přes zaMetr, tedy cenou za
       * metr, který kupujícímu opravdu připadne. Zní to jako nejlepší ze
       * všech — vzorek se neztratí a zkreslení se spraví. Změřeno (tři
       * desetinásobná rozdělení, cílem jsou celé pozemky):
       *
       *     A surové (dnes)     medián chyby 23,1 · 23,6 · 22,5 %
       *     B podíly vynechat   medián chyby 23,2 · 25,0 · 23,9 %
       *     C přepočítané       medián chyby 39,3 · 39,5 · 41,0 %
       *
       * Přepočet je tedy o dvě třetiny HORŠÍ než nedělat nic. Důvod je
       * vidět pár desítek řádků výš u stropu uvěřitelnosti: přepočtené
       * podíly mají medián 150 Kč/m² proti 54 u celých pozemků, tedy
       * skoro trojnásobek. Nejsou „správnější", jsou jinak pokřivené —
       * u podílu se nedá věřit vztahu ceny a výměry v inzerátu. Surové
       * číslo je aspoň pokřivené dolů stejně u všech a medián to unese.
       *
       * Vynechat je tedy odhad ZHORŠÍ. Medián je proti jednotlivým
       * pokřiveným číslům odolný, kdežto ztráta 28 % vzorku v okrese už
       * odolná není. Hezká úvaha proti měření prohrála; nechávat se tu
       * řídit úvahou by znamenalo zhoršit číslo, podle kterého se lidé
       * rozhodují. (scripts/ tohle neměří, je to na 25 s výpočtu —
       * kdo to bude chtít zopakovat, ať postaví model dvakrát a porovná
       * chybu, ne dojem.) */
      // Ukládá se i výměra: cena za m² s velikostí pozemku klesá, takže
      // dvanáctihektarový pozemek nejde poměřovat mediánem postaveným
      // z tisícimetrových parcel — vyšel by vždycky jako trhák.
      var z = { a: d.area, m: m2 };
      /* ---- OKOLÍ: tytéž ceny, ale se souřadnicemi ----
         Hranice okresu je úřední čára a cena se po ní neláme. Naměřeno
         křížově na desetinách (scripts/mericka-odhadu.mjs, čtyři různá
         rozdělení dat): odhad z deseti nejbližších nabídek téhož druhu
         do 25 km má medián chyby o 1,7 až 3,0 p.b. nižší než dnešní
         žebřík okres → kraj, a znaménkový test je pokaždé pro
         (např. 388 nabídek blíž proti 319 dál).
         Souřadnice se zaokrouhlují na čtyři desetinná místa (asi 11 m),
         protože na tutéž přesnost je ukládá data/model.json — jinak by
         model z malého souboru dal jiné číslo než z plných dat. */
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

    /* PŘIHRÁDKY SEŘADIT PODLE ŠÍŘKY. Přihrádka měří půl stupně (asi
       56 km) a hledá se v devíti najednou, tedy v pásmu přes sto šedesát
       kilometrů — z toho je ale okruh 25 km jen úzký proužek. Když jsou
       sousedé v přihrádce seřazení, dá se ten proužek najít půlením
       a zbytek se vůbec neprochází. Pořadí uvnitř stejné šířky rozhoduje
       délka, výměra a cena — ať je dáné daty, ne pořadím v souboru. */
    Object.keys(okoliPrihradky).forEach(function (k) {
      okoliPrihradky[k].sort(function (x, y) {
        return (x.lat - y.lat) || (x.lng - y.lng) || (x.a - y.a) || (x.m - y.m);
      });
    });

    function serad(idx) { Object.keys(idx).forEach(function (k) { idx[k].sort(function (a, b) { return a - b; }); }); }
    serad(podleTypu);
    /* JEDEN INZERENT, JEDEN HLAS — a jen v srovnávací hladině, ne v odhadu.
     *
     * Percentil tvrdí „levnější než X % srovnatelných nabídek". To má být
     * výpověď o TRHU, tedy o rozhodnutích prodávajících — a jeden
     * prodávající, který vypsal devět set parcel podle jednoho cenníku,
     * udělal jedno rozhodnutí, ne devět set.
     *
     * Naměřeno 23. 10. na ostrých datech (1 932 nabídek po odečtení
     * duplicit): 900 z nich (47 %) je od jednoho velkoobchodníka — druhý
     * největší inzerent má šest nabídek a 594 inzerentů má jedinou.
     * V 28 ze 47 přihrádek okres+druh s aspoň deseti nabídkami drží
     * nadpoloviční většinu, místy 86 až 100 %. Když se jeho nabídky
     * z hladiny vyndaly úplně, změnil se percentil u 209 ze 474 verdiktů
     * (44 %), průměrně o 6,6 p.b., a 33 pozemků by získalo odznak
     * „Výhodná cena", který dnes nemají — žádný by o něj nepřišel.
     * Zkreslení má tedy jeden směr: ostatní vypadají dražší, než jsou.
     *
     * PROČ SLOUČIT, A NE VYHODIT. Vyhodit ho znamená zahodit polovinu
     * srovnání a přihrádky spadnou pod mez deseti; slučování nechá
     * od každého inzerenta jeho medián, takže vzorek zůstane a váha
     * zmizí. Platí to pro všechny stejně, bez prahu, který by se musel
     * ladit: inzerent s jedinou nabídkou se sloučením nezmění.
     *
     * A PROČ JEN TADY. Odhad ceny (nabidkyOkres/Kraj/CR o kus výš) je
     * PŘEDPOVĚĎ, ne výpověď o trhu — a u předpovědi platí, co se měřilo
     * dřív u podílů: víc pozorování je lepší, i když jsou pokřivená
     * (viz „Vynechat je tedy odhad ZHORŠÍ" výš). Proto se v odhadu
     * nic neslučuje a zůstává tam každá nabídka.
     *
     * Nabídka bez otisku (`inz`) se počítá sama za sebe. To je u nabídky
     * od jednotlivce pravda a u nabídky bez popisu je to jediné, co se
     * dá tvrdit — otisk se bere z textu inzerátu, viz
     * scripts/text-inzeratu.mjs. */
    function pridejDoHladiny(idx, k, m2, inz) {
      var b = idx[k] || (idx[k] = { samostatne: [], podleInz: null });
      if (!inz) { b.samostatne.push(m2); return; }
      if (!b.podleInz) b.podleInz = {};
      (b.podleInz[inz] = b.podleInz[inz] || []).push(m2);
    }
    var podilNejvetsiho = {};     // klíč přihrádky → podíl největšího inzerenta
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
    /* JAK RYCHLE KLESÁ CENA ZA METR S VELIKOSTÍ POZEMKU
     *
     * Dosud se srovnávalo jen s pozemky podobné výměry (třetina až
     * trojnásobek) a uvnitř toho okna se na velikost nehledělo. U stavebních
     * pozemků je to hrubé: dvousetmetrová parcela a šestisetmetrová jsou
     * „podobné", ale metr je na té malé výrazně dražší.
     *
     * Proto se z celostátních dat pro každý druh spočítá sklon v log-log
     * (o kolik klesne cena za m², když je pozemek dvakrát větší) — a každá
     * srovnávací nabídka se přepočítá na výměru toho pozemku, který zrovna
     * odhadujeme.
     *
     * POUŽIJE SE JEN TAM, KDE TO SEDÍ. U stavebních pozemků sklon vysvětluje
     * čtvrtinu rozptylu (R² 0,24) a chyba odhadu klesla z 52,7 % na 44,7 %.
     * U orné půdy nebo zahrad nevysvětluje skoro nic (R² pod 0,05) a přepočet
     * by odhad zhoršil — tam se drží původní okno. Rozhoduje tedy měření na
     * datech, ne dojem: hranice je R² ≥ 0,15. Ověřeno protiproti všem druhům,
     * žádný si nepohoršil (scripts/test-ceny.mjs). */
    /* ZKOUŠENO A ZAMÍTNUTO: FITOVAT SKLON BEZ SPOLUVLASTNICKÝCH PODÍLŮ.
     *
     * Výš stojí, proč podíly zůstávají ve srovnávací hladině. Fit sklonu
     * je ale JINÉ rozhodnutí nad týmiž daty a svedlo by se měřit zvlášť:
     * u podílu je cena za zlomek, ale výměra celá, takže velký podíl
     * vypadá jako levný velký pozemek — a přesně to sklon zkresluje.
     *
     * Na datech to vyšlo nečekaně ostře. U lesního pozemku je podílů 84
     * z 222 a sklon se bez nich změní z −0,147 (R² 0,03) na −0,380
     * (R² 0,16) — les by tedy mez prolezl a přepočet na výměru dostal.
     * U stavebních se nestane nic (−0,612 proti −0,600), podílů je tam
     * 10 z 262.
     *
     * JENŽE ODHAD SE TÍM NEZLEPŠÍ. Měřeno křížově na desetinách (model
     * se vždy postaví bez té desetiny, kterou odhaduje) na 1 131 celých
     * pozemcích na prodej:
     *
     *     dnes                     medián chyby 30,9 %
     *     bez podílů ve fitu       medián chyby 30,6 %
     *     párově: lepší u 134, HORŠÍ u 154, medián rozdílu 0,00 p.b.
     *     les: medián 34,7 % → 31,5 %, ale párově 44 lepších : 51 horších
     *     stavební: 41,9 % → 42,4 %
     *
     * U lesa se tedy zlepší medián, ale znaménkový test jde proti
     * (p ≈ 0,54, čistá náhoda) — stejný důvod, kterým tu níž padlo
     * snížení MIN_VZOREK na 3. Že měřidlo rozdíl pozná, je ověřeno
     * sabotáží: vnutit sklon −1,2 všem druhům zhorší chybu na 63,9 %
     * a 754 nabídek proti 272. Zůstává to tedy, jak to je. */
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

    /* ---- CENY Z OKOLÍ POZEMKU ----
       Vrátí SEŘAZENÉ pole cen za m² z OKOLI_K nejbližších nabídek téhož
       druhu do OKOLI_R km, přepočtených na výměru odhadovaného pozemku
       týmž sklonem, jakým to dělá ceny(). Když jich tolik není, vrátí
       null a odhad pokračuje okresem a krajem jako dřív.

       Nefiltruje se tu podle výměry (jak to dělá ceny() svým oknem):
       změřená varianta brala deset nejbližších bez ohledu na velikost
       a přepočet sklonem si s rozdílem poradí. Filtrovat navíc by
       znamenalo měřit něco jiného, než co se naměřilo. */
    var OKOLI_K = 10;
    var OKOLI_R = 25;
    function kmVzdalenost(aLat, aLng, bLat, bLng) {
      var R = 6371, r = Math.PI / 180;
      var dx = (bLat - aLat) * r, dy = (bLng - aLng) * r;
      var h = Math.sin(dx / 2) * Math.sin(dx / 2)
        + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dy / 2) * Math.sin(dy / 2);
      return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
    }
    /* DESET NEJBLIŽŠÍCH SE VYBÍRÁ, NETVŘÍDÍ SE CELÉ OKOLÍ.
       Původně se pro každou nabídku vyrobil objekt pro KAŽDÉHO souseda
       v přihrádce 0,5° × 0,5° (tři na tři, tedy pásmo přes sto kilometrů)
       a to celé se setřídilo — kvůli deseti položkám. Při dvou tisících
       nabídkách to dělá statisíce zbytečných objektů a s nimi úklid paměti.
       Teď se drží deset nejlepších v jednom poli, které se nealokuje
       znovu, a vkládá se do něj rozřazováním. Pořadí rozhoduje týž klíč
       (vzdálenost, výměra, cena), takže výsledek je znak za znakem stejný
       — hlídá to scripts/test-ceny.mjs na všech nabídkách. */
    var nejVzd = new Array(OKOLI_K), nejA = new Array(OKOLI_K), nejM = new Array(OKOLI_K);
    /* HRUBÉ SÍTO PŘED VÝPOČTEM VZDÁLENOSTI. Haversin je šest goniometrických
       funkcí; rozdíl dvou čísel je skoro zadarmo. Co leží dál než 25 km
       v zeměpisné šířce nebo délce, nemůže být v okruhu 25 km, takže se
       nemusí počítat vůbec.

       MEZ SE NEODHADUJE OD STOLU, POČÍTÁ SE. Stupeň šířky měří vždycky
       zhruba 111,32 km, stupeň délky ale jen 111,32 × cos(šířka) — u nás
       kolem 70 km, u pólu skoro nic. Pevné číslo by tedy fungovalo jen pro
       Česko a tiše by zařízlo sousedy kdekoli výš na severu. Počítá se
       proto ze šířky té nabídky, s pětiprocentní rezervou nahoru. */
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
          /* Půlením na prvního souseda, který už není příliš na jih. */
          var lo = 0, hi = pole.length, dolni = lat - SITO_LAT;
          while (lo < hi) { var stred = (lo + hi) >> 1; if (pole[stred].lat < dolni) lo = stred + 1; else hi = stred; }
          var horni = lat + SITO_LAT;
          for (var n = lo; n < pole.length; n++) {
            var x = pole[n];
            if (x.lat > horni) break;      // dál už jsou jen vzdálenější
            /* Sám sebe do srovnání ne: porovnávat cenu s cenou téhož
               pozemku by odhad vždycky přitáhlo k ní. */
            if (x.lat === lat && x.lng === lng && x.a === d.area && x.m * x.a === d.price) continue;
            var dlng = x.lng - lng; if (dlng < 0) dlng = -dlng;
            if (dlng > sitoLng) continue;
            var vzd = kmVzdalenost(lat, lng, x.lat, x.lng);
            if (vzd > OKOLI_R) continue;
            /* Horší než desátý? Pak není co řešit. */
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

    /* Výměra a cena za m² zůstávají spolu; řadí se až vybraný výřez.
       Když pro druh máme spolehlivý sklon, ceny se přepočítají na výměru
       odhadovaného pozemku a okno se rozšíří (desetina až desetinásobek) —
       přepočet si s rozdílem poradí líp než ořezání vzorku. */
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

    /* Kolik srovnatelných pozemků musí být, aby se z nich počítalo.
     *
     * Zkoušel jsem to snížit na 3 — vypadalo to slibně, dokud se měřila
     * jen srovnávací hladina. Přes skutečný odhad a s vynecháním měřené
     * nabídky z modelu to ale nepotvrdilo NIC: u 803 nabídek, kde odhad
     * vyšel v obou případech, byl práh 3 lepší u 168 a horší u 143
     * (znaménkový test p = 0,17, tedy klidně náhoda), medián rozdílu 0,00.
     * Zisk byl jen zdánlivý: přibylo 66 nových odhadů, jenže ty měly
     * medián chyby 64,7 % a nejhorší 3 996 %. Práh tedy zůstává 8 —
     * nepřesný odhad navíc není lepší než žádný.
     *
     * Co opravdu předpovídá spolehlivost, není počet srovnání, ale jejich
     * rozptyl — viz MEZ_ROZPTYL výš. */
    var MIN_VZOREK = 8;
    /* ZKOUŠENO A ZAMÍTNUTO: MÍCHAT OKRESNÍ MEDIÁN S KRAJSKÝM.
     *
     * Odhad bere PRVNÍ úroveň, která má aspoň MIN_VZOREK srovnání —
     * okres s osmi nabídkami se tedy použije celý, kdežto se sedmi
     * propadne na kraj. Taková mez vypadá hrubě a učebnicová oprava je
     * míchat obě úrovně podle velikosti vzorku (w = n/(n+K)).
     *
     * Měřeno stejně jako výš, křížově na desetinách, v obou podobách
     * (vážený průměr i geometrický):
     *
     *     dnes      30,9 %
     *     K = 4     32,4 %     K = 16    33,3 %
     *     K = 8     32,8 %     K = 64    34,0 %
     *
     * Čím víc kraje, tím hůř — a monotónně, takže to není náhoda.
     * Kontrola K = 0 (tedy čistý okres) vyšla na číslo totožné s dneškem,
     * čímž je ověřeno, že se opravdu měřila ta změna a ne nic.
     *
     * Vysvětlení je prosté: ceny půdy jsou extrémně místní. Krajský
     * medián je složený z jiné směsi obcí, takže i osm okresních srovnání
     * nese víc informace než sto krajských. Učebnice tu prohrála.
     *
     * (Stejně padla i úroveň OBCE před okresem: při prahu 8 by na ni
     * dosáhlo jen 71 nabídek ze 2 018 a všech sedm skupin je zemědělských
     * — tedy tam, kde je odhad už nejpřesnější. U stavebních, kde je
     * chyba 42 %, ani jedna. Navíc `place` je u Bezrealitky často název
     * ulice, ne obce.) */
    /* Obvyklá cena za m² pro tenhle pozemek — MÍSTNÍ, ne celostátní.
     * Nejdřív okres, pak kraj, pak celá ČR, a jako poslední záchrana
     * medián stejného typu a druhu.
     *
     * Na místě záleží. Celostátní medián trvalého travního porostu je
     * 39 Kč/m², jenže louka u Prahy za 1 000 Kč/m² je normální cena, ne
     * chyba. Když se proti celostátnímu mediánu poměřovalo, označilo to
     * 34 běžných nabídek v Praze, Turnově nebo Ostravě za podezřelé. */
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

    /* Cena hluboko POD místní hladinou není skvělá koupě — je to skoro jistě
     * spoluvlastnický podíl nebo chyba v inzerátu. U zemědělské půdy pravidlo
     * prakticky nezabírá; bije tam, kde je rozptyl obrovský, tedy u stavebních
     * pozemků.
     *
     * Shora se ÚMYSLNĚ nic neoznačuje, i když to tu chvíli bylo. Poměr k místní
     * hladině totiž neměří kvalitu dat, ale MĚSTO: zahrada v Klatovech za
     * 1 775 Kč/m² vyjde 56× nad hladinou a je to úplně běžná cena, kdežto statek
     * v Tišnově vedený jako orná půda vyjde 632× — a mezi těmi dvěma nevede
     * žádná čára. Při prahu 25× to označovalo 34 normálních nabídek v Praze,
     * Turnově nebo Ostravě za podezřelé.
     * To, kvůli čemu tu horní mez vznikla — nevydat nesmyslný odhad — řeší
     * kontrola přímo v odhadu (cena víc než osminásobek odhadu = nesrovnatelný
     * pozemek), a ta je přesná, protože porovnává dvě stejná čísla. */
    function neduveryhodna(d) {
      if (!hasArea(d) || !d.price) return false;
      var med = hladina(d);
      return med ? (d.price / d.area) < med / 50 : false;
    }

    /* PODÍL SE S CELÝMI POZEMKY SROVNÁVAT NEDÁ.
     *
     * Změřeno na ostrých datech: ze 629 nabídek, které web označoval za
     * výhodné, jich 194 (31 %) mělo v popisu napsáno, že jde o podíl —
     * a na úvodní stránce se rovnou nabízely jako nejlepší příležitosti.
     * Chválit je za cenu, která se s ostatními nedá srovnat, je horší
     * než o ní mlčet.
     *
     * POZOR NA DŮVOD. Dřív tu stálo, že u podílu „stojí v inzerátu
     * výměra CELÉ parcely, ale cena jen za zlomek, takže cena za metr
     * vyjde nízká z podstaty věci". To už neplatí jako důvod: u 400
     * z 507 podílů robot z textu dokázal, že uložená výměra je ta
     * podílová (`vymera_podilu` o pár desítek řádků výš), a vymeraVCene
     * tím pádem u všech podílů vrací metry, které kupující dostane.
     * Čísla jsou tedy srovnatelná — a přesto se nesrovnávají, a to
     * právem: podíl se prodává se slevou, protože se o pozemku
     * rozhoduje společně s dalšími vlastníky. Naměřeno na orné půdě:
     * medián 51 Kč/m² bez podílu, 40 Kč/m² s podílem, tedy o pětinu
     * níž. Srovnávat podíl s celými pozemky by z té slevy udělalo
     * „výhodnou cenu", což je tatáž chyba jako dřív, jen z jiné
     * příčiny.
     *
     * CO BY ŠLO: srovnávat podíly MEZI SEBOU. Změřeno — 470 z 503
     * podílů má v ČR aspoň deset podílů téhož druhu a 97 jich má aspoň
     * deset i ve svém okrese, takže vzorek by na to byl. Je to ale
     * změna cenového modelu, která vrátí podíly do „nejlepších
     * příležitostí" na úvodní stránce, odkud je tenhle kód schválně
     * vyřadil — takže to není oprava chyby, ale rozhodnutí. */
    function nesrovnatelna(d) { return !!(d && d.podil); }

    /* Percentil ceny za m² proti stejnému typu a druhu. null, když není dost
     * srovnání, když je cena nevěrohodná — nebo když se ta cena s ostatními
     * srovnávat nedá (podíl, viz výš). */
    /* Vrací se i to, s čím se srovnávalo (uroven, kde) — bez toho se pod
       číslo nedá napsat, odkud je, a „dražší než 78 % podobných pozemků"
       si každý přečte jako „v okolí". Když místní vzorek nestačí, vrací
       se null: radši žádný verdikt než verdikt o cizím kraji. Tímhle
       o odznak přijde 160 z 1 403 nabídek — stejná daň, jakou už platí
       odhad, a ze stejného důvodu. */
    function percentil(d) {
      if (!hasArea(d) || !d.price || neduveryhodna(d) || nesrovnatelna(d)) return null;
      /* ÚŘEDNĚ STANOVENÁ CENA NEDOSTANE VERDIKT O TRHU.
         Do srovnávacích přihrádek se takové nabídky nedostanou (viz
         spravniCena výš) — ale POČÍTAT se percentil pro ně dal dál,
         a vyšel z toho nesmysl: cena, kterou stanovil úřad podle § 12,
         srovnaná s nabídkovými cenami na trhu. Naměřeno na ostrých
         datech: 162 ze 204 takových nabídek dostalo verdikt a u orné
         půdy to bylo „Výhodná cena — levnější než 98 % pozemků téhož
         druhu V PRODEJI v okrese Nymburk". Výhodná není: za tu cenu
         prodá Státní pozemkový úřad jen oprávněné osobě a s trhem se
         neporovnává. Web to přitom na cena-pozemku.html sám vysvětluje
         — tenhle verdikt mu odporoval. */
      if (spravniCena(d)) return null;
      var g = skupinaNabidky(d);
      var kOkres = d.type + '|' + g + '|' + d.okres;
      var kKraj = d.type + '|' + g + '|' + okresKraj[d.okres];
      /* PROČ TU NENÍ TŘETÍ, CELOSTÁTNÍ ÚROVEŇ — a proč ji nemá smysl
         dopisovat. Dražba ani exekuce verdikt o ceně nedostanou: 53
         dražeb a 51 exekucí na 77 okresů znamená, že v žádné přihrádce
         `type|skupina|okres` ani `type|skupina|kraj` nestojí deset
         srovnání. Nabízí se tedy sáhnout po celé republice — jenže
         naměřeno 8. 11. na ostrých datech, kolik nabídek má největší
         CELOSTÁTNÍ přihrádka mimo prodej:

             drazba|Jiný pozemek           9
             drazba|Stavební / zastavěná   8
             exekuce|Orná půda             8
             drazba|Louka / travní porost  7

         Mez je deset, takže ani celostátně by verdikt nevyšel u jediné
         nabídky — byla by to mrtvá úroveň. A u prodejů ji přidat nelze:
         celostátní srovnání bylo to, co se odsud měřením odstranilo
         (viz typOkres výš: ze 1 403 odznaků by 410 vyšlo jinak).

         Je to tedy mez OBJEMU DAT, ne vada modelu. Dražba místo
         verdiktu dostane na stránce vlastní blok („vyvolávací cena
         není cena, kterou si řekl prodávající, a bývá pod trhem") —
         to je pravdivější než percentil z osmi nabídek. Až dražeb
         přijde řádově víc, verdikt se objeví sám, bez změny kódu. */
      var zdroje = [
        { pole: typOkres[kOkres], klic: kOkres, uroven: 'okres', kde: d.okres },
        { pole: typKraj[kKraj], klic: kKraj, uroven: 'kraj', kde: okresKraj[d.okres] }
      ];
      for (var z = 0; z < zdroje.length; z++) {
        var arr = zdroje[z].pole;
        if (!arr || arr.length < 10) continue;
        /* PŘIHRÁDKU, KTEROU DRŽÍ JEDINÝ INZERENT, NEPOUŽIJEME. */
        if (podilNejvetsiho[zdroje[z].klic] > MEZ_JEDEN_INZERENT) continue;
        if (arr[arr.length - 1] <= arr[0] * 1.2) continue;
        /* „DRAŽŠÍ NEŽ" ZNAMENÁ DRAŽŠÍ, NE „DRAŽŠÍ NEBO STEJNĚ DRAHÝ".
           ------------------------------------------------------------
           Počítalo se `arr[i] <= val`, a v té přihrádce leží i nabídka,
           o které se právě mluví — změřeno na všech 1 276 verdiktech
           z data/model.json: není mezi nimi jediný, kde by se nabídka
           srovnávala bez sebe samé. Každá tedy byla „dražší" i sama
           než sebe a k tomu než všechny stejně drahé.
           Kolik to dělá: medián 4 procentní body, nejvíc 24 — a u 108
           verdiktů to měnilo i odznak („Výhodná / Průměrná / Vyšší cena").
           Čím menší vzorek, tím víc: při deseti nabídkách, což je spodní
           mez modelu, je nabídka sama deset bodů.
           Teď se počítají obě strany zvlášť a OSTŘE: kolik je levnějších
           a kolik dražších. Shodně drahé nabídky nepatří ani k jedněm
           (bylo jich 11) — „dražší než" o nich není pravda.
           STROP 2 AŽ 98 % TÍM ODPADL. Byl to zálepek přes to, že
           `<=` umělo napsat „dražší než 100 % nabídek" — včetně sebe.
           Ostrá nerovnost sto procent nikdy nevrátí: aspoň jedna nabídka
           v přihrádce (ta vlastní) není ani pod, ani nad. A nula se
           nepotká s nulou: přihrádky užší než 20 % se o řádek výš
           přeskočí, takže vždycky je co srovnávat. */
        var val = d.price / d.area, pod = 0, nad = 0;
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] < val) pod++;
          else if (arr[i] > val) nad++;
        }
        var pct = Math.round(pod / arr.length * 100);
        var levnejsich = Math.round(nad / arr.length * 100);
        /* STO PROCENT SE NEŘÍKÁ (27. 12.). Na kartě stálo „levnější
           než 100 % bytů v prodeji v okrese Praha" — nesmysl, do
           kterého se počítá i ta nabídka sama. Vzniklo to
           zaokrouhlením: 199 dražších z 200 je 99,5 %, a to se
           zaokrouhlí na sto.
           Procento se proto zastaví na 99 a pro tu jedinou nabídku,
           pod kterou už žádná levnější není, jde ven příznak
           `nejlevnejsi` — věta o ní pak zní „nejlevnější z 34
           bytů", což je totéž tvrzení, jen pravdivé. Zrcadlově
           i nahoře: `pct` 100 by znamenalo „dražší než všechny
           včetně sebe". */
        if (levnejsich > 99) levnejsich = 99;
        if (pct > 99) pct = 99;
        /* A CO KDYŽ SI TA DVĚ ČÍSLA ODPORUJÍ? Percentil srovnává cenu za
           metr s místními nabídkami; odhad navíc PŘEPOČÍTÁVÁ NA VELIKOST,
           protože cena za metr s rostoucí výměrou klesá. Malý pozemek
           v levném okrese proto může být nad místním mediánem a zároveň
           pod odhadem pro svou velikost — obojí pravda, jenže na stránce
           by vedle sebe stálo „Vyšší cena" a „o 22 % pod obvyklou".
           Zúžení srovnávací skupiny na okres a kraj snížilo takové
           případy ze 16 na 11 z 1 400. Zbytek se neukáže vůbec: verdikt,
           který si stránka o dva odstavce níž sama vyvrátí, je horší než
           žádný. Číslo se tím nezahazuje — rada pod ním ho řekne dál,
           a s konkrétními korunami.

           PRVNÍ PODOBA TÉHLE POJISTKY HLÍDALA JEN KRAJNÍ VERDIKT, a tím
           jí propadl ten prostřední. Naměřeno na 1 987 nabídkách: u 39
           z 981 verdiktů stálo na jedné obrazovce tohle (Koloveč,
           okres Domažlice, stavební pozemek 1 161 m²):

               Průměrná cena · Cena za m² je zhruba UPROSTŘED pozemků
               téhož druhu v prodeji v Plzeňském kraji (10 nabídek).
               Nabídková cena              1 295 000 Kč
               Obvyklá cena v Plzeňském kraji  4 122 087 Kč
               o 69 % NÍŽ

           Obě věty se odvolávají na týž kraj a týž druh a čtou se jako
           odpověď na tutéž otázku, přitom jedna říká „uprostřed" a druhá
           „o 69 % níž". Rozdíl mezi nimi je jediný a na obrazovce
           nenápadný: percentil bere všechny výměry, odhad jen podobné.
           Medián rozdílu u těch 39 je 27 %, maximum 71 %.

           Pravidlo je proto jedno a platí pro celou stupnici: když odhad
           tiskne slevu (pod −15 %), smí verdikt být jen ten nízký.
           Všechno ostatní, včetně „Průměrné ceny", si s tiskanou slevou
           odporuje. Cena: 981 → 942 verdiktů (−4 %). Opačný směr se
           nehlídá podle viditelnosti, ale podle pravdivosti: odhad nad
           cenou se netiskne vůbec, a přesto se „Výhodná cena" nesmí
           ukázat, když pozemek je pro svou velikost drahý. */
        var od = odhad(d);
        if (od && od.podleVelikosti && !od.podil) {
          if (pct > 35 && od.podOdhadem >= 15) return null;
          if (pct <= 35 && od.podOdhadem <= -15) return null;
        }
        /* CELÉ POLE CEN VEN, NE JEN PROCENTO. Model ho má v ruce
           (počítá z něj `below`) a stránka z něj uměla vykreslit jen
           jeden puntík na proužku. Z týchž čísel jde nakreslit, jak
           ceny v okrese doopravdy leží — kolik nabídek je kde, kde je
           medián a jak daleko je ta naše.
           Posílá se ODKAZ na sdílené pole, ne kopie: je setříděné
           a sdílí ho všechny nabídky v přihrádce, takže kdo ho dostane,
           NESMÍ do něj sahat. Kopírovat ho pro každou z 1 957 nabídek
           by bylo plýtvání pamětí za nic. */
        return { pct: pct, cheaper: levnejsich, sample: arr.length,
          nejlevnejsi: pod === 0, nejdrazsi: nad === 0,
          uroven: zdroje[z].uroven, kde: zdroje[z].kde, hodnoty: arr,
          /* Kolik ze srovnávaných nabídek je od jednoho inzerenta.
             Posílá se vždycky; co s tím stránka udělá, rozhoduje
             MEZ_PRIZNAT_INZERENTA. */
          podilInz: podilNejvetsiho[zdroje[z].klic] || 0 };
      }
      return null;
    }

    /* Odhad obvyklé nabídkové ceny. Bere medián Kč/m² u stejného druhu —
     * nejdřív v okrese, pak v kraji. Dál NE.
     *
     * Celostátní medián tu původně byl jako poslední záchrana a na ostrých
     * datech se ukázalo, že by z něj padalo 56 ze 73 odhadů. Jenže medián
     * orné půdy za celou republiku nevypovídá o konkrétním okrese nic —
     * je to číslo, které jen vypadá jako odhad. Radši žádný odhad než
     * takový: kdo podle něj jednou přeplatí, už se nevrátí.
     *
     * Vrací se i to, z čeho se počítalo, aby se pod číslo dalo napsat,
     * jak jsme k němu došli. */
    /* ODHAD SE PRO TUTÉŽ NABÍDKU POČÍTÁ JEDNOU.
       Je to čistý výpočet nad modelem a nad tou nabídkou — podruhé vyjde
       totéž. Jenže se volá pořád dokola: naměřeno při načtení úvodní
       stránky 6 004 volání na 1 996 nabídek (tedy třikrát na každou:
       z výpisu, z odznaků a z pruhu nahoře) a každá změna filtru přidá
       dalších zhruba 1 500, protože seznam se překresluje celý. Uvnitř
       přitom každé volání čtyřikrát profiltruje a setřídí ceny okolí.
       Naměřeno profilerem: nejdražší jméno při načítání stránky.
       Pamatuje se to ve WeakMapě klíčované NABÍDKOU, takže se paměť
       uvolní s daty a nová data (postav se volá znovu) mají pokaždé
       vlastní. Výsledek se nikde nepřepisuje — ověřeno hledáním; kdyby
       ano, sdílel by se ten přepis dál. */
    var pametOdhadu = (typeof WeakMap === 'function') ? new WeakMap() : null;
    function odhad(d) {
      if (!pametOdhadu || !d || typeof d !== 'object') return odhadSpocti(d);
      if (pametOdhadu.has(d)) return pametOdhadu.get(d);
      var v = odhadSpocti(d);
      pametOdhadu.set(d, v);
      return v;
    }
    /* Naměřená chyba druhu, nebo null. */
    function chybaProDruh(g) {
      var z = chybaDruhu && chybaDruhu[g];
      return z && typeof z.ch === 'number' ? z.ch : null;
    }
    /* DRUH, U KTERÉHO SE ČÍSLO NEMÁ TVRDIT. Medián chyby přes polovinu
       znamená, že odhad mine typicky o víc než polovinu ceny — u „jiného
       pozemku" je to dnes 284 %. Percentilový verdikt („dražší než 70 %
       podobných") u takového pozemku zůstává: ten se neopírá o model,
       ale o seřazené ceny, a poctivý je. Mlčí se jen o ČÁSTCE. */
    function nepresnyDruh(g) {
      var ch = chybaProDruh(g);
      return ch != null && ch > MEZ_CHYBA_DRUHU;
    }
    /* MODEL SE MUSÍ ZAVŘÍT I NA DOTAZU, NE JEN NA VSTUPU.
     * ----------------------------------------------------------------
     * `postav()` si vstup filtruje na pozemky (`jenPozemky`), takže se
     * do srovnávacích přihrádek nedostane byt ani stavba. Jenže ODPOVÍDAT
     * model umí komukoli: `odhad(d)` se volá na celá data, a u bytu
     * tedy porovnával jeho Kč/m² s mediánem POZEMKŮ v okrese.
     *
     * Naměřeno naostro 5. 11., když robot přinesl prvních 30
     * nepozemkových nabídek: rádce o dvou z nich napsal vyčíslený
     * rozdíl proti obvyklé ceně („o X % pod obvyklou") a hlídač
     * scripts/test-radce.mjs to chytil — té větě chyběla cena za metr,
     * protože ta se u nepozemkové nabídky schválně nepočítá. Kdyby ta
     * věta čísla nesla, nikdo by si toho nevšiml a web by kupujícímu
     * tvrdil, že byt je pod cenou pozemků v okolí.
     *
     * Pojistka je proto na obou stranách: filtr vstupu zůstává (jedna
     * cizí nabídka v přihrádce pokřiví číslo všem ostatním) a tady se
     * přidává mlčení na dotaz. Vlastní model pro byty a domy je
     * samostatná práce — a než bude, je mlčení jediná pravdivá
     * odpověď. */
    function odhadSpocti(d) {
      if (!meritelnaVymera(d)) return null;
      if (!hasArea(d) || !d.price || neduveryhodna(d)) return null;
      var g = skupinaNabidky(d);
      var zdroje = [
        { pole: nabidkyOkres[g + '|' + d.okres], uroven: 'okres', kde: d.okres },
        { pole: nabidkyKraj[g + '|' + okresKraj[d.okres]], uroven: 'kraj', kde: okresKraj[d.okres] }
      ];
      /* Nejdřív srovnání s podobně velkými pozemky (třetina až trojnásobek
       * výměry). Když jich není dost, ustoupí se k srovnání bez ohledu na
       * velikost — a řekne se to, aby si člověk mohl číslo přebrat. */
      /* Kroky se POČÍTAJÍ AŽ VE CHVÍLI, KDY NA NĚ DOJDE. Dřív se všechny
         čtyři spočítaly dopředu a smyčka pod tím se skoro vždycky vrátila
         hned u prvního — tři čtvrtiny práce se tedy zahodily. Uvnitř
         ceny() je přitom filtrace a setřídění celého okolí. Pořadí
         zůstává: napřed podle velikosti (okres, kraj), potom bez ohledu
         na ni. */
      var kroky = [];
      /* OKOLÍ JDE PRVNÍ. Je to nejtěsnější srovnání, jaké máme: deset
         nejbližších pozemků téhož druhu. Když jich tolik do 25 km není
         (řídké okresy), ustoupí se na okres a kraj jako dřív. */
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
        /* Poslední kontrola, a zásadní: sedí ta nabídka vůbec do téhle
         * hladiny? Vyvolávací cena dražby BÝVÁ hluboko pod odhadem — o to
         * tu jde a dolů se proto nic neořezává. Ale když je cena výrazně
         * NAD místní hladinou, nejde o srovnatelný pozemek: bývá na něm
         * stavba, nebo se špatně přečetla výměra. Na ostrých datech takhle
         * vznikaly perly jako „576 000 Kč, odhad 8 062 Kč, 7 045 % nad
         * odhadem". Takový odhad radši nevydáme vůbec. */
        if (d.price > castka * 8) return null;
        var pod = castka > 0 ? Math.round((castka - d.price) / castka * 100) : 0;
        /* Jak jednotné jsou ceny, ze kterých medián vznikl. Pole je už
           seřazené (viz ceny()), takže kvartily jsou jen dva indexy. */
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
          // O kolik je cena pozemku pod odhadem, v procentech odhadu.
          podOdhadem: pod,
          /* HRANICE UVĚŘITELNOSTI. Sleva přes MEZ_POCHYBNA procent není
             známka výhodné koupě — je to známka toho, že se ten pozemek
             s okolím srovnat nedá. Nejčastěji je to SPOLUVLASTNICKÝ PODÍL
             (v inzerátu je výměra celé parcely, ale cena jen za zlomek),
             dražba s jinou výměrou než uvádí popis, nebo špatně načtená
             cena. Doubravník na webu svítil jako „o 95 % pod obvyklou" —
             stavební pozemek za 59 Kč/m². Takový stavební pozemek není.
             Rozlišit skutečný trhák od podílu z dat NEJDE. Proto se to ani
             netvrdí: tyhle nabídky se neoznačují jako výhodné, ale jako
             „ověřit cenu". Hranice je úsudek, ne měření — rozdělení slev
             je plynulé a žádný zlom v datech není (změřeno na 1414
             nabídkách s odhadem podle velikosti). */
          /* `podil` je VLASTNÍ důvod, ne podtyp pochybnosti. Zkoušel jsem
             ho do `pochybna` přimíchat — a existující kontrola to právem
             shodila: pochybných by bylo 560 z 1471 (38 %), a to už není
             varování, ale šum. „Pochybná" má dál znamenat jedinou věc:
             tahle sleva je moc velká na to, aby byla pravda.
             Že se podíl nesmí chválit jako výhodná koupě, zařídí
             percentil (ten u něj nevznikne vůbec) a `podil` u odhadu —
             tam, kde se o slevě mluví, se na něj musí koukat. */
          podil: nesrovnatelna(d),
          pochybna: pod >= MEZ_POCHYBNA,
          // Jak moc se srovnávané ceny mezi sebou liší (mezikvartil/medián).
          rozptyl: rozptyl,
          /* Odhad, kterému sami nevěříme: srovnávané pozemky se cenou liší
             tak, že by z jiné poloviny dat vyšlo výrazně jiné číslo.
             Neskrývá se — jen se u něj nepíše částka, kterou bychom tím
             tvrdili přesněji, než jak to umíme. */
          /* Křížově naměřená chyba modelu PRO TENHLE DRUH, v procentech.
             null, když se nezměřila (volající ji nepředal) nebo když
             v tom druhu odhad nikdy nevznikne — u zahrad je to dnes
             0 z 59. */
          chybaDruhu: chybaProDruh(g),
          nejisty: (rozptyl != null && rozptyl > MEZ_ROZPTYL) || nepresnyDruh(g)
        };
      }
      return null;
    }

    /* HLADINA MÍSTA SAMA O SOBĚ — bez konkrétního pozemku.
     *
     * Celý model do téhle chvíle uměl odpovědět jen na otázku „co je
     * obvyklé pro TENHLE pozemek". Pro časovou řadu je ale potřeba něco
     * jiného: „jaká je hladina v okrese Blansko u orné půdy", bez
     * ohledu na jakoukoli nabídku. Počítá se to tady, a ne v tom
     * skriptu, který řadu staví, aby se pravidlo o tom, co se do
     * hladiny započítává, nerozešlo s tím, co webu ukazuje dnes —
     * přesně tak se už jednou rozešel cenový verdikt mezi mapou
     * a stránkou pozemku.
     *
     * Velikost se schválně NEFILTRUJE (ceny(…, 0, …)): u konkrétního
     * pozemku se srovnává s podobně velkými, ale hladina okresu má
     * popsat celý okres. Vzorek pod MIN_VZOREK vrací null — radši
     * v grafu díra než bod, který nic neznamená. */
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
      /* Celý naměřený záznam { ch, z, n } — blokOdhadu z něj píše větu
         o přesnosti, takže potřebuje i počty, ne jen procento. */
      presnostDruhu: function (g) { return (chybaDruhu && chybaDruhu[g]) || null; },
      neduveryhodna: neduveryhodna,
      percentil: percentil,
      /* KOLIK SROVNATELNÝCH NABÍDEK V PŘIHRÁDCE VŮBEC JE — i když je
         jich málo. `percentil` pod deseti kusy vrátí null a NEŘEKNE
         proč; stránka pak o ceně mlčela úplně. U dražeb a exekucí to
         není okrajový případ, ale pravidlo: přihrádka je dělená podle
         typu nabídky (viz kOkres níž), a vyvolávacích cen téhož druhu
         v jednom okrese je nejvýš pár. Naměřeno 1. 11. na ostrých
         datech: 0 z 26 dražeb a 0 z 22 exekucí s cenou a výměrou
         dostane verdikt, největší přihrádka má 4 kusy. Aby stránka
         mohla místo mlčení říct, s čím by se srovnávalo a kolik toho
         je, vrací se počet i bez té desítky. */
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
      /* Skóre pro pořadí výpisu. Formule je na úrovni modulu (poptavka
         výš), tohle je jen ta pohodlná cesta: obstarám si odhad sám. */
      poptavka: function (d) { return poptavka(d, odhad(d)); },
      medianTypu: medianTypu,
      /* Ven kvůli scripts/mericka-odhadu.mjs: měřidlo porovnává varianty
         odhadu a potřebuje týž sklon, jaký používá model sám. */
      sklon: SKLON
    };
  }

  /* Vysvětlující blok k odhadu — JEDNO místo pro mapu i stránku pozemku.
   *
   * Byl dvakrát: v js/main.js (okno na mapě) a v js/pozemek.js (stránka
   * pozemku). A rozešly se přesně tak, jak se kopie rozcházejí vždycky:
   * na stránce se u hluboké slevy psalo „takový rozdíl bývá spoluvlastnický
   * podíl nebo jiná výměra, ověřte si to", kdežto v okně na mapě totéž
   * číslo svítilo jako dobrá zpráva („o 96 % níž"). Tentýž pozemek, dvě
   * různá čtení podle toho, kam člověk klepl.
   *
   * volby: fmt (formátování čísel), esc (ošetření textu), trida (navíc
   * k .md-odhad), dlouhy (na stránce pozemku i věta o tom, čím odhad není).
   */
  function blokOdhadu(model, d, volby) {
    volby = volby || {};
    var fmt = volby.fmt || function (x) { return String(x); };
    var esc = volby.esc || function (x) { return x; };
    if (!model) return '';
    var o = model.odhad(d);
    /* Jen srovnání s podobně velkými pozemky. Cena za m² s výměrou klesá,
       takže velký pozemek by proti mediánu z malých parcel vyšel jako
       trhák vždycky — a nebyla by to pravda. */
    if (!o || !o.podleVelikosti) return '';
    var kde = kdeText(o.uroven, o.kde);
    /* Umí model tenhle druh natolik, aby se dala tvrdit částka? */
    var chD = model.chybaProDruh ? model.chybaProDruh(o.druh) : null;
    var mlciOCastce = chD != null && chD > (model.MEZ_CHYBA_DRUHU || 50);
    /* Nabídková, vyvolávací, uváděná — nebo úředně stanovená. U státní
       půdy podle § 12 to není cena, kterou si někdo řekl; stanovil ji
       úřad. Říct jí „nabídková" je nepřesné i v tom nejsmířlivějším
       čtení. */
    var coJe = model.spravniCena && model.spravniCena(d) ? 'Cena stanovená úředně'
      : d.type === 'drazba' ? 'Vyvolávací cena'
      : (d.type === 'exekuce' ? 'Uváděná cena' : 'Nabídková cena');

    /* U SPOLUVLASTNICKÉHO PODÍLU SE SROVNÁNÍ NETISKNE VŮBEC.
     *
     * Dřív se tisklo, a text pod ním to vzápětí popíral. Čtenář viděl
     * tohle:
     *     Uváděná cena                     28 000 Kč
     *     Obvyklá cena v okolí do 25 km   293 289 Kč
     *     o 90 % níž — jenže inzerát mluví o spoluvlastnickém podílu…
     *
     * Jenže těch 293 289 Kč je cena CELÉ parcely (5 023 m² × 58 Kč/m²),
     * kdežto 28 000 Kč je cena za její šestinu. Rozdíl mezi nimi není
     * sleva, je to ten zlomek — a tučné „o 90 % níž" si oko přečte dřív
     * než větu, která ho ruší. Odznak na kartě i percentil tohle
     * nedělají, protože se obojí u podílu schválně mlčí (nesrovnatelna);
     * blok odhadu byl jediné místo, kde se to číslo pořád tisklo.
     *
     * Naměřeno: blok se ukazuje u 544 nabídek a 184 z nich (34 %) je
     * podíl. Vytištěná „sleva" u nich má medián 30 % a maximum 90 %;
     * u třiceti z nich web tvrdil slevu přes polovinu.
     *
     * Přepočítat to na podíl by nepomohlo: medián by se překlopil na
     * −215 % (tedy „dražší") a u podílu 9/792 z lesa by vyšlo −4 244 %.
     * Cena podílu prostě není cena pozemku krát zlomek. Takže se nic
     * netvrdí — jen se řekne, co tu stojí CELÉ pozemky, a to je údaj,
     * který na stránce jinde není.
     *
     * Mez „aspoň 15 % pod odhadem" tu neplatí: žádné procento se
     * netiskne, takže by gatovala něco, co neexistuje. Blok se proto
     * u podílu ukáže vždycky, když je z čeho počítat hladinu. */
    if (o.podil) {
      return '<div class="md-odhad' + (volby.trida || '') + '">' +
        '<div class="mo-rozdil mo-pochybna"><b>Srovnání s okolím tu neděláme</b> — v ceně je jen ' +
        '<b>spoluvlastnický podíl</b>, kdežto výměra v inzerátu je celá parcela. ' +
        'Rozdíl proti obvyklé ceně by byl ten zlomek, ne sleva.</div>' +
        '<p class="mo-pozn">Kolik tu stojí <b>celé</b> pozemky: medián <b>' + fmt(Math.round(o.zaM2)) +
        '\u00a0Kč/m²</b> — z <b>' + o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) +
        ') a podobné výměry ' + kde + '. Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
        (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
        '</p></div>';
    }
    /* U ÚŘEDNĚ STANOVENÉ CENY SE SLEVA NETISKNE — ZE STEJNÉHO DŮVODU
       JAKO U PODÍLU. Rozdíl proti trhu je tu obrovský (u orné půdy
       medián 8 Kč/m² proti 74 na trhu, u zahrady 40 proti 791), ale není
       to sleva: za tu cenu prodává Státní pozemkový úřad oprávněné
       osobě podle § 12. Tučné „o 82 % níž" si oko přečte dřív než
       cokoli pod ním, a vysvětlení, které se pod tím tisklo („takový
       rozdíl bývá spoluvlastnický podíl nebo jiná výměra, ověřte si
       to"), bylo navíc nepravdivé: ověřovat tu není co.
       Co tu stojí celé pozemky na trhu, se řekne dál — to je údaj,
       který na stránce jinde není. */
    if (model.spravniCena && model.spravniCena(d)) {
      return '<div class="md-odhad' + (volby.trida || '') + '">' +
        '<div class="mo-radek"><span class="mo-k">' + coJe + '</span><span class="mo-v">' + fmt(d.price) + '\u00a0Kč</span></div>' +
        '<div class="mo-rozdil mo-pochybna"><b>Se trhem to nesrovnáváme</b> — tuhle cenu nestanovil trh, ' +
        'ale úřad: Státní pozemkový úřad prodává podle <b>§ 12</b> oprávněné osobě. ' +
        'Rozdíl proti obvyklé ceně proto není sleva.</div>' +
        '<p class="mo-pozn">Kolik tu stojí pozemky <b>na trhu</b>: medián <b>' + fmt(Math.round(o.zaM2)) +
        '\u00a0Kč/m²</b> — z <b>' + o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) +
        ') a podobné výměry ' + kde + '. Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
        (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
        '</p></div>';
    }
    /* Pod 15 % se o slevě nemluví: jinak by to u poloviny nabídek byla
       další řádka s číslem. */
    if (o.podOdhadem < 15) return '';
    return '<div class="md-odhad' + (volby.trida || '') + '">' +
      '<div class="mo-radek"><span class="mo-k">' + coJe + '</span><span class="mo-v">' + fmt(d.price) + ' Kč</span></div>' +
      /* U DRUHU, KTERÝ MODEL NEUMÍ, SE ČÁSTKA NEVYDÁVÁ. Medián chyby přes
         polovinu znamená, že číslo mine typicky o víc než polovinu ceny —
         napsat ho vedle skutečné ceny by bylo tvrzení, které neuneseme.
         Percentilový verdikt („dražší než 70 % podobných") u takového
         pozemku zůstává: ten se neopírá o model, ale o seřazené ceny.
         Kontext se nezatajuje — medián i vzorek stojí o kus níž, jen bez
         částky a bez rozdílu v procentech. */
      /* KDE PLATÍ, STOJÍ NA DRUHÉM ŘÁDKU. „Obvyklá cena v okolí do
         25 km" se na telefonu zalomilo tak, že vedle velkého čísla
         zbylo osamocené „25 km" (vyfoceno 30. 10.). Rozsah je navíc
         upřesnění, ne jméno údaje — patří tedy pod něj, menším
         písmem, jako druhý řádek popisku. */
      '<div class="mo-radek mo-hlavni"><span class="mo-k">Obvyklá cena<span class="mo-kde">' + kde + '</span></span><span class="mo-v">'
        + (mlciOCastce ? 'neuvádíme' : fmt(o.castka) + '\u00a0Kč') + '</span></div>' +
      // U pochybného rozdílu se nesmí jásat: tentýž údaj, jiné čtení.
      /* Podíl patří mezi důvody k tlumenému podání stejně jako pochybná
         sleva: text pod tím varuje, tak nesmí být vysázený jako radostná
         zpráva. */
      /* `o.podil` tu už být nemůže — podíl se vrátil o kus výš. */
      (mlciOCastce ? '' :
      '<div class="mo-rozdil' + (o.pochybna || o.nejisty ? ' mo-pochybna' : '') + '"><b>o\u00a0' + o.podOdhadem + '\u00a0% níž</b>' +
        (o.pochybna ? ' — takový rozdíl bývá spoluvlastnický podíl nebo jiná výměra, ověřte si to'
          : o.nejisty ? ' — ale ceny podobných pozemků ' + kde + ' se mezi sebou liší násobky, takže tohle číslo je jen hrubé vodítko'
                    : ', tedy zhruba o ' + fmt(o.rozdil) + '\u00a0Kč') + '</div>') +
      '<p class="mo-pozn">Spočítáno z mediánu <b>' + fmt(Math.round(o.zaM2)) + ' Kč/m²</b> — z <b>' +
      o.vzorek + '</b> nabídek stejného druhu (' + esc(o.druh.toLowerCase()) + ') a podobné výměry ' + kde + '. ' +
      'Jsou to ceny <b>nabídkové</b>, ne za kolik se pozemky opravdu prodaly' +
      (volby.dlouhy ? ' — to ve veřejných zdrojích není. Berte to jako vodítko, ne jako odhad znalce.' : '.') +
      '</p>' + vetaOPresnosti(model, o, fmt, mlciOCastce) + '</div>';
  }

  /* JAK DALEKO TO OBVYKLE MINE — a řekne se to u čísla, ne v dokumentaci.
   *
   * Číslo vedle percentilu se tvářilo přesněji, než jak to umíme.
   * Křížovým měřením (scripts/presnost-odhadu.mjs) vyjde medián chyby
   * u orné půdy 22 %, u stavebního pozemku 35 %, u lesa 45 %. Na pozemku
   * za dva miliony je 35 % plus minus 700 tisíc — a to u druhu, kvůli
   * kterému na takový web lidé chodí nejčastěji. Dokud to u čísla
   * nestálo, tvrdil web víc, než ví.
   *
   * ROZMEZÍ SE POČÍTÁ Z TÉHOŽ ČÍSLA, kterým se model měří: medián
   * absolutní procentní chyby. Není to interval spolehlivosti a netváří
   * se tak — „mine typicky o X %" znamená, že u poloviny nabídek je
   * chyba menší a u poloviny větší.
   *
   * KDYŽ SE PŘESNOST NEZMĚŘILA (řez dat ji nenese, třeba na záložní
   * cestě přes plná data), nenapíše se nic. Vymyšlená nejistota je horší
   * než žádná.
   */
  function vetaOPresnosti(model, o, fmt, mlciOCastce) {
    if (!model || !model.presnostDruhu) return '';
    var z = model.presnostDruhu(o.druh);
    if (!z || typeof z.ch !== 'number') return '';
    var dolni = Math.round(o.zaM2 * (1 - z.ch / 100));
    var horni = Math.round(o.zaM2 * (1 + z.ch / 100));
    return '<p class="mo-pozn">Jak přesné to bývá: u tohoto druhu mine odhad typicky o <b>'
      + z.ch + '\u00a0%</b>'
      + (dolni > 0 ? ', tedy zhruba <b>' + fmt(dolni) + '\u2013' + fmt(horni) + '\u00a0Kč/m²</b>' : '')
      + '. Změřeno křížově na ' + z.n + ' nabídkách téhož druhu'
      + (z.z < z.n ? ' (u ' + (z.n - z.z) + ' z nich odhad nevznikne vůbec)' : '') + '.'
      + (mlciOCastce ? ' Proto u tohoto druhu obvyklou cenu neuvádíme — pořadí mezi podobnými pozemky platí dál.' : '')
      + '</p>';
  }

  /* KOLIK NABÍDEK UŽ JE NA CENU OKRESU DOST.
     Není to mez pro počítání (to je MIN_VZOREK = 8, nejmenší vzorek, ze
     kterého se medián vůbec smí vzít), ale mez pro JISTOTU: pod ní se
     u čísla píše „na cenu okresu je to málo, berte to jako hrubé
     vodítko". Stojí to tady, protože ji potřebují tři místa — generátor
     stránek okresů, soubor s historií cen a graf v prohlížeči — a tři
     opsané dvacetpětky se jednou rozejdou. Rozejdou-li se, bude na téže
     stránce číslo s výhradou a nad ním graf bez ní, oba z téhož vzorku. */
  var DOST_NABIDEK = 25;

  root.PK_CENY = { DOST_NABIDEK: DOST_NABIDEK,
    postav: postav, jenPozemky: jenPozemky, jePozemek: jePozemek,
    /* Ven kvůli generátorům a hlídačům: kdo počítá skupinu pro model,
       musí ji počítat týmž pravidlem (pozemek podle druhu, bydlení
       podle kategorie). */
    skupinaNabidky: skupinaNabidky, meritelnaVymera: meritelnaVymera,
    doModelu: doModelu, KAT_PODLAHOVA: KAT_PODLAHOVA,
    zaMetrVeSkupine: zaMetrVeSkupine,
    rozbalModel: rozbalModel, druhGroup: druhGroup, median: median, OKRES_KRAJ: OKRES_KRAJ,
    MEZ_PRIZNAT_INZERENTA: MEZ_PRIZNAT_INZERENTA,
    kdeText: kdeText, skupinaText: skupinaText, blokOdhadu: blokOdhadu,
    slovoNabidky: slovoNabidky, druhNabidky: druhNabidky,
    zlomekPodilu: zlomekPodilu, vymeraVCene: vymeraVCene, zaMetr: zaMetr, zaMetrPopis: zaMetrPopis,
    zaMetrKratce: zaMetrKratce,
    /* Ven kvůli generátoru stránek: kdo vydává „obvyklou cenu", musí
       úředně stanovenou cenu vynechat týmž pravidlem jako model. */
    spravniCena: spravniCena,
    /* Ven kvůli scripts/test-ceny.mjs: strop paměti na skupinu druhu je
       pojistka proti datům s tisíci různých textů, a pojistka, kterou
       nikdo nezměří, se dá potichu zrušit. Zkouška si přes tohle ověří,
       že paměť za stropem opravdu přestane růst. */
    druhPametKolik: function () { return DRUH_PAMET.size; },
    /* Ven kvůli sestavení (scripts/generate-data-rezy.mjs) a kvůli
       prohlížeči ve chvíli, kdy se cenový model nepostavil — bez odhadu
       se skóre spočítat dá, jen bez bodů za slevu. */
    poptavka: poptavka,
    /* Ven kvůli scripts/test-strop-ceny.mjs: zkouška přeměřuje, jestli
       je mez pořád dost daleko od skutečných cen. */
    MEZ_NEUVERITELNA: MEZ_NEUVERITELNA,
    MEZ_NEUVERITELNA_BYDLENI: MEZ_NEUVERITELNA_BYDLENI,
    mezNeuveritelna: mezNeuveritelna };
}(typeof window !== 'undefined' ? window : globalThis));
