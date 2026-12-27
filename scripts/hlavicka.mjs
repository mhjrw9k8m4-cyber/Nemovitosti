/* Jedna lišta pro celý web — skládá se tady, ne na 2 248 místech.
   ==================================================================
   PROČ TENHLE SOUBOR VZNIKL. Lišta byla v každé stránce vepsaná zvlášť
   a změřeno: měla TŘI různé podoby (2 141 stránek jednu, 106 druhou,
   index.html třetí). Jakákoli změna navigace tedy znamenala upravit
   tři šablony a doufat, že se na čtvrtou nezapomnělo. Teď je kánon tady
   a `sjednotHlavicku()` ho při sestavení vepíše do každé stránky.

   JAK JE SKLÁDANÁ. Vlevo to, co se na webu hledá (pozemky, dražby,
   ceny, rádce), vpravo účet a jediné tlačítko s výplní. Tak to mají
   velké inzertní weby a má to důvod: levá půlka odpovídá na „co tu
   najdu", pravá na „co tu můžu udělat". Dřív stál „Můj profil" jako
   PRVNÍ položka mezi obsahem — účet se tím pletl do cesty každému,
   kdo přišel hledat pozemek.

   KOLIK TOHO V NÍ JE: sedm odkazů a účet, ne dvacet pět. Majitel:
   „to menu chce zredukovat, je tam toho moc, nech tam jen to
   důležité." Co z ní odešlo, se neztratilo — bylo to změřené, ne
   odhadnuté. Počty odkazů MIMO lištu a patičku:

     orná půda 920 · louky 421 · stavební 257 · lesní 100 · zahrady 79
     · vinice a sady 61 — druhy pozemků vedou z každé stránky pozemku
       toho druhu, takže je lišta nosit nemusí,
     na co mám? 106 · podle okresu 105 · nové na trhu 97 · ceny 68,
     rádci: náklady koupě 112 · list vlastnictví 92 · přístupová
       cesta 12 · stavební vs. zemědělský 9 · územní plán 8 ·
       hypotéka 4 · věcné břemeno 4 · kupní smlouva 1.

   PODRUHÉ A POŘÁDNĚ — A JE TO ZMĚŘENÉ. Při prvním úklidu zůstali
   v nabídce tři rádci a „Stavební"; obojí tu bylo odůvodněné, ale
   nabídka pořád nevycházela. NAMĚŘENO 26. 10. v šuplíku na 390×844:
   obsah 1 206 px v 844px okně, tedy 362 px za okrajem — a prvních
   230 px zabíralo tlačítko s prodejní větou pod ním, dalších 228 px
   účet. Kdo nabídku otevřel, viděl nejdřív inzerci a svůj profil;
   pozemky začínaly až na 436 px. Majitel: „menu nemá mít tisíc
   kolonek ani tisíce textů, má to být čistě přehledné."
   Ubralo se tedy ještě:
     · PRODEJNÍ VĚTA pod tlačítkem (56 px) — tlačítko ji říká samo,
     · „STAVEBNÍ" (52 px) — vede na ni 257 odkazů odjinud a od 26. 10.
       je i v pilulkách pod nadpisem úvodní stránky,
     · TŘI RÁDCI NA JEDEN ODKAZ (104 px) na nový rozcestník
       radce.html, kde jsou všichni i s větou, o čem jsou. Důvod pro
       tři padl: tři položky v nabídce slibovaly, že rádci jsou tři,
       zatímco jich je devět.
   Účet se přesunul POD obsah (css/styles.css, `order` v šuplíku) —
   je to tentýž důvod, pro který nestojí první ani v liště na monitoru.
   A nadpisy skupin se na telefonu neukazují: v šuplíku jsou panely
   stejně rozbalené, takže nadpis jen přidával řádek navíc.
   Výsledek naměřený v prohlížeči: 844 px obsahu v 844px okně —
   nabídka se vejde celá a neroluje se. Hlídá scripts/test-menu.mjs.

   SKUPINY JSOU <details>, NE VLASTNÍ SKRIPT. Rozbalení umí prohlížeč
   sám, včetně klávesnice a čtečky, a funguje i bez JavaScriptu.
   A hlavně: na telefonu se z TÉHOŽ kódu stane oddíl šuplíku — panel se
   nechá viditelný a ze `summary` je nadpis skupiny (viz css/styles.css).
   Šuplík totiž žádné odkazy nekopíruje, přebírá rovnou #nav
   (js/menu.js), takže jedna značka slouží oběma podobám.

   PROČ MÁ KAŽDÁ SKUPINA VLASTNÍ TŘÍDU (nav-sk-pozemky, -sance, -radce).
   V šuplíku se oddíly řadí jinak než v liště a každý má svou ikonu
   u nadpisu. Dalo by se to psát přes :nth-of-type, ale pak by přidání
   jedné skupiny beze slova přeházelo pořadí i ikony celé nabídky.
   ================================================================== */

/* Odkaz na mapu je „#mapa" jen na úvodní stránce; odjinud musí vést
   na index.html, jinak by skočil do prázdna. Dosazuje se při sazbě. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NAV_MAPA = '{{MAPA}}';

/* ŽIVÁ ČÍSLA DO NABÍDKY — ZE SKUTEČNÝCH DAT, NE OD OKA.
   ==================================================================
   Majitel 30. 10. o šuplíku: „předělej to kompletně, dodej tomu život,
   je to suché." Suché bylo hlavně to, že nabídka nic neříkala: šest
   holých slov pod sebou a půl obrazovky prázdné. Čísla u položek jsou
   ta nejlevnější odpověď — člověk hned vidí, že dražeb je 33 a ne tři.
   Berou se z data/mapa.json, tedy z TÉHOŽ řezu, který kreslí mapa:
   bez duplicit a bez dražeb po termínu. Počítají se při sestavení,
   takže stránka nestahuje kvůli nabídce ani bajt navíc; čerstvá jsou
   podle posledního běhu robota (data/mapa.json „updated").
   Když soubor chybí (čerstvý klon bez dat), čísla se vynechají —
   nabídka musí fungovat i bez nich. */
function poctyZDat() {
  try {
    const koren = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const d = JSON.parse(readFileSync(path.join(koren, 'data', 'mapa.json'), 'utf8'));
    const o = Array.isArray(d.opportunities) ? d.opportunities : [];
    if (!o.length) return null;
    /* POČÍTÁ SE JEN TO, CO SE VYPISUJE. Byly tu i počty nových, dražeb
       a exekucí — pro tři odkazy, které 30. 10. z nabídky zase odešly
       („nemáš tam přidávat další věci"). Počítat je dál by znamenalo
       třikrát projít dva tisíce záznamů pro číslo, které nikdo neuvidí. */
    const n = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    /* TYPOVÁ ŘADA POTŘEBUJE SVÉ POČTY. Vrátily se sem počty, které
       30. 10. odešly — ale pro něco jiného než tehdy. Tehdy to byly tři
       ODKAZY NAVÍC v seznamu („nemáš tam přidávat další věci"); dnes je
       to řada typů nemovitostí, tedy vstup do produktu, ne rozcestník
       článků. Majitel 10. 11.: „na hlavní funkce a hlavní menu úplně
       zanedbáváš, přeřež to a předělej to."
       Kategorie se čte z pole `kat` stejně jako v js/kategorie.js;
       pozemek ho nemá (je to výchozí), takže se pozná tím, že chybí. */
    const kat = (x) => String((x && x.kat) || 'pozemek');
    const kolik = (f) => o.reduce((a, x) => a + (f(x) ? 1 : 0), 0);
    /* ŠEST POČTŮ PODLE TYPU TU BYLO DO 12. 11. (tPozemky, tDomy,
       tByty, tDrazby, tExekuce, tNove). Živily řadu štítků v liště,
       kterou majitel nechal odstranit — bez ní je nikdo nečte, takže
       se ani nepočítají. `kolik` zůstává, protože ho používá `vse`. */
    return {
      vse: n(o.length),
      /* Totéž číslo bez sazby — pro skloňování slova za ním. */
      vseCislo: o.length,
      /* Kdy robot naposledy obešel zdroje — „30. 10." česky, bez roku:
         v patičce šuplíku jde o čerstvost, ne o datum do kalendáře. */
      kdy: (() => { const [, m, den] = d.updated.split('-'); return `${Number(den)}.\u00a0${Number(m)}.`; })(),
    };
  } catch (e) { return null; }
}
const POCTY = poctyZDat();
/* Odznak s počtem se vykreslí jen tam, kde číslo opravdu je. */
const pocet = (k) => (POCTY && POCTY[k] ? `<span class="nav-pocet">${POCTY[k]}</span>` : '');
const ikona = (jm) => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${jm}"/></svg>`;

/* ŠEST POLOŽEK, NE ŠESTNÁCT. Nabídka měla dvě rozbalovátka na
   procházení (Pozemky, Příležitosti), pět odkazů pod nimi a k tomu
   Ceny, Rádce a Kontakt — dohromady třináct odkazů a tři nadpisy
   skupin. Majitel: „zbav se těch věcí v menu a prokliků, nemá to být
   příručka, ale web na prodej."
   Zůstává to, čím se prodává: mapa (vlastní produkt), ceny a tlačítko
   přidat pozemek; účet je zvlášť, protože to není procházení.
   Co odešlo, nezmizelo z webu — jen z lišty:
     · Podle okresu — rozcestník je na mapě i v patičce;
     · Rádce a Kontakt — v patičce, kde se hledá výklad a spojení.
   POZOR, TOHLE SE 29. 10. VEČER ZMĚNILO. Stávalo tu, že Dražby,
   Exekuce a Nové na trhu mají odznaky na úvodní stránce
   (.uvod-vstupy). Ty majitel nechal zrušit („tuhle řadu dej úplně
   pryč"), takže z úvodu ani z lišty na dražby a exekuce dnes žádný
   odkaz nevede — do webu se na ně dostane přes Rádce a pár článků
   (naměřeno: 8 stránek odkazuje na dražby, 6 na exekuce). Jako FILTR
   obojí zůstává: „Druh nabídky" v panelu nad výpisem.
   Stránky samy zůstávají (chodí na ně vyhledávač), jen si na ně
   lišta nenárokuje místo. */
/* DO NABÍDKY SE NEPŘIDÁVAJÍ POLOŽKY. 30. 10. tu na jeden den stály
   tři odkazy navíc („Nové za týden", „Dražby", „Exekuce") s počty
   a nad nimi nadpis oddílu — přibyly jako odpověď na „dodej tomu
   život, je to suché". Byla to špatná odpověď a majitel ji vrátil
   jedinou větou: „nemáš tam přidávat další věci, jen to menu
   vykrášlit." Prázdné místo v šuplíku se vyplňuje VZHLEDEM — větší
   řádky, vzduch, značka nahoře, stav účtu — ne delším seznamem.
   Ty tři stránky nezmizely a vyhledávač na ně chodí dál; z nabídky
   si jen neberou místo (týž důvod jako u řady .uvod-vstupy výš).
   Počet u „Hledat na mapě" zůstává: to není nová položka, to je údaj
   na položce, která tam stejně byla. */
/* POŘADÍ VE ZNAČCE JE TO SPRÁVNÉ PRO MONITOR, ne pro šuplík: první je
   hledání, poslední tlačítko „Přidat nemovitost" — tak to patří do lišty
   a tak to čte i scripts/test-data.mjs („nahoře je hledání pozemků").
   V šuplíku na telefonu tlačítko vyskočí nahoru přes `order` v CSS;
   jedna značka, dvě podoby. */
/* ŘADA TYPŮ NEMOVITOSTÍ V LIŠTĚ UŽ NENÍ (12. 11.).
   ------------------------------------------------------------------
   Od 10. 11. tu stálo šest štítků s počty — Pozemky, Domy, Byty,
   Dražby, Exekuce, Nové na trhu — jako druhý řádek lišty a jako
   mřížka v šuplíku na telefonu. Majitel je na snímku z telefonu
   zakroužkoval: „proč tam cpeš tohle, dej to pryč, k čemu je to
   dobré."
   PROČ TO PADLO, ne jen že padlo. Vznikly jako odpověď na „z lišty
   nevede na 103 generovaných stránek ani jeden odkaz" — jenže to
   nebyl problém lišty, byl to problém rozcestníku, a ten je v patičce.
   Co se prodává, říká mapa („Hledat na mapě" o řádek výš) a vybírá
   panel filtrů, kde druh nabídky i druh pozemku stojí vedle ceny
   a výměry, tedy tam, kde se o nich rozhoduje. Štítky navíc dvakrát
   prohrály souboj s místem (mřížka 2×3 → řádky), protože na 308 px se
   „Nové na trhu 2 281" prostě nevejde.
   A VRACÍ TO PLATNOST DVOU STARŠÍCH POKYNŮ, proti kterým se tehdy
   šlo: 29. 10. „zbav se těch věcí v menu a prokliků, nemá to být
   příručka, ale web na prodej" a 30. 10. „nemáš tam přidávat další
   věci, jen to menu vykrášlit".
   Nic po nich nezbylo: ani styly (css/styles.css), ani počty
   v POCTY výš. */

export const NAV_HTML = `<nav id="nav" aria-label="Hlavní navigace">
      <div class="nav-hlava"><span class="logo-mark" aria-hidden="true"></span><span class="nav-znacka">Parcelka</span></div>
      <a href="${NAV_MAPA}">${ikona('seznam')}Nabídky${pocet('vse')}</a>
      <a href="cena-pozemku.html">${ikona('cena')}Ceny pozemků</a>
      <span class="nav-del" aria-hidden="true"></span>
      <details class="nav-sk nav-ucet-sk"><summary id="nav-sk-ucet"><span class="nav-ucet-t">Můj profil</span><span class="nav-stav" id="nav-stav">Nepřihlášeno</span></summary><div class="nav-sk-panel">
        <a href="muj-inzerat.html" id="nav-ucet">${ikona('seznam')}Moje inzeráty</a>
        <a href="zpravy.html" id="nav-zpravy">${ikona('obalka')}Zprávy</a>
        <a href="hlidani.html" id="nav-hlidani">${ikona('zvonek')}Hlídání</a>
      </div></details>
      <a href="pridat.html" class="btn-primary nav-add">${ikona('plus')}Přidat nemovitost</a>
      <p class="nav-pata nav-mobil">${POCTY ? 'Data z veřejných zdrojů, naposledy ' + POCTY.kdy : 'Data z veřejných zdrojů'}</p>
    </nav>
    <a class="hdr-ucet" href="muj-inzerat.html">${ikona('uzivatel')}<span class="hu-out">Přihlásit</span><span class="hu-in">Profil</span></a>`;

/* PROFIL PATŘÍ DO LIŠTY, NE JEN DO ŠUPLÍKU.
   Majitel 29. 10.: „nahoru doprava přidej profil, ikonku profilu, aby
   člověk viděl, že je přihlášený." Dosud byl účet jen uvnitř výsuvné
   nabídky (`details.nav-ucet-sk`), tedy za třemi čárkami — kdo je
   přihlášený, neměl na obrazovce nic, co by mu to řeklo.
   30. 10. k tomu dodal: „mělo by být jasné, zda je člověk přihlášený,
   nebo tam necháš místo." Samotná ikona s tečkou to neřekne — tečka je
   9 px a člověk neví, co znamená. Ovladač proto NESE SLOVO: odhlášený
   čte „Přihlásit" (bílá dlaždice s obrysem), přihlášený „Můj profil"
   (zelená plocha). Oba nápisy stojí ve značce a přepíná je styl.
   Stav se kreslí STYLEM, ne skriptem: `html.pk-prihlasen` a
   `html.pk-odhlasen` nasazuje vložený skript v hlavičce ještě před
   vykreslením (viz js/hlavicka.js), takže nápis nebliká a nepotřebuje
   vlastní kód. Jméno ovladače pro odečítač je ten nápis, proto tu není
   aria-label: ten by oba stavy přebil jedním slovem. Pod 360 px se
   nápis schová oku (clip-path), ne odečítači — jinak by z ovladače
   zbyl odkaz bez jména.

   VZOR BERE I TLAČÍTKO. Kdyby končil u `</nav>`, přidalo by se při
   každém dalším sestavení znovu — tohle se v repozitáři už jednou
   stalo s CTA v hlavičce (viz komentář níž). */
const VZOR = /<nav id="nav"[\s\S]*?<\/nav>(?:\s*<a class="hdr-ucet"[\s\S]*?<\/a>)?/;

/* CTA „Přidat nemovitost" V LIŠTĚ SE VYNDÁVÁ, nevkládá.
   Mezi značkou a navigací stál na 2 311 stránkách odkaz
   `<a class="btn-primary header-cta">` se dvěma variantami popisku —
   a `css/styles.css` ho schovával dvěma pravidly `display:none`, jedním
   pro široký displej a druhým uvnitř @media pro telefon. Nekreslil se
   tedy nikde: akce je na širokém displeji v navigaci (.nav-add) a na
   telefonu první věcí v šuplíku (změřené rozhodnutí, viz
   scripts/test-rozvrzeni.mjs). Vyndává se to tudy, protože lišta je
   kánon pro celý web — včetně stránek ukončených nabídek, které se
   obsahově nepřepisují a kterých by se změna šablony nedotkla.
   Idempotentní: druhý průchod už nemá co odebrat. */
const CTA_PRYC = /[ \t]*<a href="pridat\.html" class="btn-primary header-cta">[\s\S]*?<\/a>\n?/;

/** Vepíše kánon do jedné stránky. Vrací ji beze změny, když lištu nemá. */
/* BARVA LIŠTY PROHLÍŽEČE SE BERE ZE STYLOPISU, NE Z PAMĚTI (25. 12.).
   Mobilní prohlížeč si obarví svou vlastní lištu podle
   <meta name="theme-color">, a když se ta barva rozejde s tím, co je
   hned pod ní, je nad hlavičkou webu cizí proužek. Přesně to se stalo:
   hlavička přestala být bílá deska přes celou šířku a stála se plochou
   stránky s kartou uvnitř (--bg), ale ve všech 16 982 stránkách dál
   stálo napsané #FFFFFF. Chytila to až zkouška scripts/test-barva-listy.mjs
   na CI.
   Barva se proto nepíše ručně: čte se --bg z css/styles.css, tedy z téhož
   místa, odkud ji bere hlavička. Příští změna pozadí se tak propíše
   do lišty prohlížeče sama. */
const BARVA_LISTY = (() => {
  const koren = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const css = readFileSync(path.join(koren, 'css', 'styles.css'), 'utf8');
  const m = css.match(/--bg:\s*(#[0-9A-Fa-f]{3,8})/);
  if (!m) throw new Error('hlavicka: v css/styles.css nenalezena proměnná --bg');
  return m[1].toUpperCase();
})();
const VZOR_BARVY = /(<meta name="theme-color" content=")([^"]*)(">)/g;

export function sjednotHlavicku(html, soubor) {
  html = html.replace(VZOR_BARVY, '$1' + BARVA_LISTY + '$3');
  /* DESKA V LIŠTĚ MÁ VLASTNÍ JMÉNO (25. 12.).
     Vnitřek hlavičky je od přestavby bílá deska ležící v krémovém
     pruhu stránky — ale ve stránkách se jmenoval prostě `wrap`, což je
     obyčejný obal obsahu, kterých jsou na webu tisíce. Pravidla se na
     něj proto psala přes `header .wrap` a zkouška desek (test-deska)
     ho měřila jako kartu, která má mít uvnitř 16 px — jenže tohle není
     karta s obsahem, nýbrž lůžko pro tři ovladače, jako přepínač
     podkladu mapy nebo pruh se záložkami. Dostane tedy jméno.
     Je to idempotentní: po přejmenování už `class="wrap"` hned za
     hlavičkou nestojí, takže druhý průchod nenajde nic. */
  html = html.replace(/(<header id="header"[^>]*>\s*<div class="wrap)(")/, '$1 hdr-deska$2');
  if (!VZOR.test(html)) return html;
  /* Na úvodní stránce vede mapa na kotvu, odjinud na index.html —
     relativní „#mapa" by jinde skočil na místo, které tam není. */
  const naMape = /(^|\/)index\.html$/.test(String(soubor || ''));
  const bezCta = html.replace(CTA_PRYC, '');
  /* MAPA UŽ NENÍ HLAVNÍ, TAK NA NI NABÍDKA NEMÍŘÍ (27. 12.).
     Majitel: „proč mám v menu hledat na mapě, když mapa není dávno
     hlavní." Měl pravdu: řádek odkazoval na #mapa, tedy rovnou do
     mapového pohledu, zatímco web je dávno postavený na VÝPISU
     a mapa je jen jeden z jeho pohledů. Kdo si otevřel nabídku, aby
     se dostal „domů", skončil v mapě.
     Položka nepřibyla ani neubyla, jen míří tam, kam web patří —
     na výpis — a jmenuje se podle toho. Mapa je o klepnutí dál,
     přepínačem nad výpisem. */
  const sListou = bezCta.replace(VZOR, NAV_HTML.replace(NAV_MAPA, naMape ? 'index.html' : 'index.html'));
  /* JMÉNO ZNAČKY V LIŠTĚ DO VLASTNÍHO <span>.
     V odkazu .logo leželo slovo „Parcelka" jako holý textový uzel ve
     2 460 stránkách, takže mu nešlo nastavit velikost ani nic jiného
     nezávisle na odkazu. Obalí se tedy při sestavení, stejně jako se
     vkládá lišta sama. Je to idempotentní: po přepsání už „Parcelka"
     před </a> nestojí, takže druhý průchod nic nenajde. Text zůstává
     textem — sází se Interem jako celý web.
     (Tady se taky dopisoval počet nabídek do věty v pásu se značkou
     na úvodu. Pás 1. 11. zrušil majitel, takže se nemá kam psát.) */
  return sListou.replace(
    /(<a class="logo"[^>]*>(?:<span class="logo-mark"[^>]*><\/span>)?)Parcelka(<\/a>)/g,
    '$1<span class="logo-jm">Parcelka</span>$2');
}
