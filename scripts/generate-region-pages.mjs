// Generátor regionálních SEO stránek z reálných dat (data/opportunities.json).
// Vytváří: okresní stránky, krajské stránky, národní přehled dražeb a rozcestník.
// Spouští se automaticky po aktualizaci dat (viz .github/workflows/update-data.yml),
// takže stránky nikdy nezestárnou. Ručně: `node scripts/generate-region-pages.mjs`.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { jsonVeStrance } from './json-do-stranky.mjs';
/* SAZBA SE TÝKÁ I HODNOT ATRIBUTŮ. Krok sazby (scripts/sazba.mjs) sahá
   jen na text MEZI značkami — a `data-kde="v okrese Tábor"` je atribut,
   který si prohlížeč teprve vypíše jako viditelný text. Předložka v něm
   tedy zůstávala s obyčejnou mezerou a na úzké obrazovce končila sama
   na konci řádku. Osazuje se proto rovnou při sestavení hodnoty. */
import { osaz } from './sazba.mjs';
import { bezKomentaruVHtml, sklon } from './text.mjs';
/* Odkaz na vlastní stránku pozemku. Které nabídce patří která stránka
   rozhoduje generátor těch stránek — proto se to mapování odsud jen
   PŮJČUJE. Spočítat si ho tu podruhé by znamenalo dvě pravdy o jednom
   názvu souboru a odkazy na 404, jakmile se rozejdou. */
import { mapaSouboru, klicNabidky } from './generate-parcel-pages.mjs';
import * as BLOKY from './bloky.mjs';
/* Archiv: jediné místo na webu, které ví, jak se trh chová v ČASE.
   Co se z něj smí a nesmí tvrdit, řeší scripts/archiv-statistiky.mjs —
   stránka si nic nepočítá sama, aby na dvou místech nevznikla dvě
   čísla. */
import { statistiky, nactiArchiv, MIN_ZMEN } from './archiv-statistiky.mjs';
import { kmMezi } from './srovnatelne.mjs';
/* Řez „co je nového" má vlastní modul — a má ho proto, že jeho hlavní
   podmínka (vynechat první den evidence) se na dnešních datech nedá
   vyzkoušet: okno ten den vyloučí samo. Ve funkci se dá podstrčit
   vzorek, ve kterém ten den uvnitř okna leží. Viz komentář tam. */
import * as NOV from './novinky-rez.mjs';
/* Jména krajů, druhové stránky a názvy souborů: jedno místo pro tenhle
   generátor i pro generátor stránek pozemků (scripts/regiony-meta.mjs). */
import * as META from './regiony-meta.mjs';
const { slug, krajFile, okresFile } = META;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* Termíny se píšou stejně jako v prohlížeči — tentýž js/terminy.js.
   Krajské a okresní stránky tiskly syrové „dražba 2026-10-21": zápis pro
   stroje uprostřed české věty. Česky je to 21. 10. 2026. Kdyby se tu
   převod napsal podruhé, dřív nebo později se ty dva rozejdou. */
new Function(fs.readFileSync(path.join(ROOT, 'js', 'terminy.js'), 'utf8'))();
const T = globalThis.PK_TERMINY;
/* Co inzerát uvádí (sítě, podíl) se čte stejným modulem jako v aplikaci —
   robot to do dat ukládá, ale na okresních a krajských stránkách to dosud
   nebylo VIDĚT, přestože právě sem chodí lidé z vyhledávačů. */
const require_ = createRequire(import.meta.url);
/* Adresu fotky skládá jeden modul pro celý web — js/fotka.js. */
const FOTKA = require_(path.join(ROOT, 'js', 'fotka.js'));
const VYB = require_(path.join(ROOT, 'js', 'vybaveni.js'));
/* Klíč archivu a pravidla pro změnu ceny — tytéž moduly, jaké čte mapa.
   Kdyby se tu pravidlo „co je zlevnění" napsalo podruhé, web by o téže
   nabídce na kartě a na stránce tvrdil dvě různé věci — a právě proto
   ta pravidla v js/zlevneni.js stojí na jednom místě. */
new Function(fs.readFileSync(path.join(ROOT, 'js', 'klic.js'), 'utf8'))();
const PKKlic = globalThis.PKKlic;
/* NÁHLEDY VE VÝPISU POČÍTÁ TÝŽ SOUBOR, KTERÝ KRESLÍ VELKÝ SNÍMEK.
   js/snimek.js vznikl právě proto, že se snímek skládal na dvou místech
   a výpočty se rozcházely; druhá kopie tady by byla třetí. Soubor je
   psaný pro prohlížeč (končí `})(window)`), takže se mu `window`
   nastaví na globální objekt a spustí se stejně jako js/klic.js o řádek
   výš. */
globalThis.window = globalThis;
new Function(fs.readFileSync(path.join(ROOT, 'js', 'snimek.js'), 'utf8'))();
const SNIMEK = globalThis.PK_SNIMEK;
if (!SNIMEK || typeof SNIMEK.nahled !== 'function') {
  console.error('::error::js/snimek.js nedalo nahled() — výpisy by zůstaly bez náhledů');
  process.exit(1);
}
const PKZ = require_(path.join(ROOT, 'js', 'zlevneni.js'));
/* Razítko proti staré kopii v prohlížeči. Dřív to bylo ručně psané číslo
   (v=20260902f) — a při úpravě stylu se zapomnělo přepsat, takže lidem
   chodila pořád stará verze a z nových úprav nebylo vidět nic. Nikde přitom
   nic nespadlo. Teď se počítá z OBSAHU souboru, takže se změní právě tehdy,
   když se změní soubor. Hlídá to scripts/orazitkuj-verze.mjs --kontrola. */
function razitko(rel) {
  try {
    return 'v=' + createHash('sha1').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 8);
  } catch (e) { return 'v=0'; }
}
const V = {
  /* Očištěná kopie, ne zdroj — tu si stahuje prohlížeč
     (viz scripts/minifikace.mjs). Razítko se musí počítat z TOHO
     souboru, který se opravdu načítá, jinak se po úpravě stylu
     nezmění a lidem zůstane v mezipaměti ta stará podoba. */
  css: razitko('css/styles.min.css'),
  config: razitko('js/config.js'),
  auth: razitko('js/auth.js'),
  hlavicka: razitko('js/hlavicka.js'),
  grafCen: razitko('js/graf-cen.js'),
  offline: razitko('js/offline.js'),
  mereni: razitko('js/mereni.js'),
  hledani: razitko('js/hledani.js'),
  cenyHledani: razitko('js/ceny-hledani.js'),
  leafletJs: razitko('vendor/leaflet/leaflet.js'),
  leafletCss: razitko('vendor/leaflet/leaflet.css'),
  menu: razitko('js/menu.js'),
};
/* Práh byl 10 a bez vlastní stránky kvůli tomu zůstávalo DVANÁCT okresů,
   které data mají — mimo jiné Most. Člověk z Mostu klikl na svůj okres
   a skončil na obecné mapě. Stránka s pěti nabídkami je pořád stránka;
   prázdná by byla horší, ale prázdný okres v datech není ani jeden. */
const MIN_OKRES = 3;    // okres musí mít aspoň tolik nabídek pro vlastní stránku
const MIN_KRAJ = 15;    // kraj musí mít aspoň tolik nabídek pro vlastní stránku

/* OKRES → KRAJ SE NEOPISUJE. Tahle tabulka o 78 položkách ležela
   v repozitáři třikrát: tady, v js/ceny.js a v js/main.js. Dnes všechny
   tři souhlasí (naměřeno), ale tenhle repozitář už má svou historii
   rozejitých kopií — cenový verdikt, termíny dražeb, adresa snímku —
   a každá z nich se poznala až tím, že web o téže věci tvrdil dvě různé
   věci. Sestavení stránek si ji proto bere z js/ceny.js, který se
   stejně načítá o pár řádků níž kvůli cenám.
   js/main.js svou kopii mít MUSÍ: hlidani.html a zpravy.html ho
   načítají bez js/ceny.js. Že se ty dvě nerozejdou, hlídá
   scripts/test-okres.mjs. */
const CISTENI = require_(path.join(ROOT, 'js', 'cisteni.js'));
/* Kategorie nemovitosti — co se vlastně prodává. Na okresní a krajské
   stránce leží nabídky pohromadě, takže od 5. 11. 2026 mezi pozemky
   stojí i byty a domy. Bez tohohle modulu by o nich řádek neřekl nic:
   `druh` u bytu neexistuje a podmínka níž se o něj opírala. */
const KATEGORIE = require_(path.join(ROOT, 'js', 'kategorie.js'));
const KRAJ_ORDER = META.KRAJ_ORDER;
const KRAJ_META = META.KRAJ_META;
const TYPE_LABEL = { sale:'Na prodej', drazba:'Dražba', exekuce:'Exekuce', obec:'Záměr obce', majitel:'Od majitele' };

/* Únik do HTML drží jedno místo pro celý web (scripts/text.mjs).
   `attr` je totéž pod jménem, které u atributů čte lépe. */
import { esc, attr } from './text.mjs';

/* ROZPAD PODLE DRUHU, KDYŽ JE CO ROZPADAT — a věta, když není.
   U dlaždic s čísly se to vyřešilo už dřív (v okrese Kolín je všech 28
   nabídek na prodej, takže vedle sebe stály „28 pozemků" a „28 na
   prodej"), jenže v podnadpisu nad nimi zůstalo „28× na prodej" —
   tedy totéž číslo potřetí v jedné větě. Naměřeno: týká se 43 z 91
   okresních a krajských stránek.
   Když je druh jediný, nepíše se tedy počet, ale co to za nabídky je.
   Vazby jsou pro každý druh zvlášť: „všechny na prodej" se řekne
   hezky, „všechny dražba" ne. */
const JEDINY_DRUH = {
  sale:    { jeden: 'na prodej',       vic: 'všechny na prodej' },
  drazba:  { jeden: 'jde o dražbu',    vic: 'všechno jsou dražby' },
  exekuce: { jeden: 'jde o exekuci',   vic: 'všechno jsou exekuce' },
  obec:    { jeden: 'jde o záměr obce', vic: 'všechno jsou záměry obcí' },
  majitel: { jeden: 'od majitele',     vic: 'všechny od majitele' },
};
function rozpadDruhu(byType) {
  const druhy = Object.keys(byType).sort((a, b) => byType[b] - byType[a]);
  if (druhy.length === 1) {
    const t = druhy[0], v = JEDINY_DRUH[t];
    if (v) return byType[t] === 1 ? v.jeden : v.vic;
  }
  return druhy.map((t) => `${byType[t]}× ${(TYPE_LABEL[t] || t).toLowerCase()}`).join(', ');
}

/* KOLIK NABÍDEK STOJÍ V OKRESNÍM VÝPISU ROZBALENÝCH.
 *
 * Okresní stránka vypisuje VŠECHNO — jiné typy stránek mají strop
 * (STROP_RADKU u druhů, STROP_ROZPOCET u rozpočtů) a za ním větu „zbytek
 * je na mapě", tahle ne. Naměřeno na telefonu 390 px: okres Hodonín má
 * 114 nabídek po 417 px, takže je stránka 52 744 px vysoká — dvaašedesát
 * obrazovek — a nadpisy „Prohlédněte si okres na mapě" a „Kde je
 * v okrese nabídek nejvíc" stojí až na 50 468 a 50 739 px. Tam se nikdo
 * nedoroluje. Změřeno tehdy na 77 okresech: 31 z nich mělo nad
 * pětadvacet nabídek a sedm nad padesát.
 *
 * ZKRÁTIT SEZNAM BY ALE ZNAMENALO ZAHODIT ODKAZY. U Hodonína 54 odkazů
 * na stránky pozemků, a ty jsou pro vyhledávač cesta dovnitř webu.
 * Zbytek se proto nezahazuje, jen složí do <details>: obsah zůstává
 * v HTML (vyhledávač ho vidí), čte ho i hlasový odečítač a nepotřebuje
 * to ani řádek skriptu — bez JavaScriptu funguje <details> taky.
 */
const ROZBALENO_V_OKRESE = 24;

/* Výpis, kterému se dlouhý ocas složí do <details>. Když je nabídek
   málo, vrátí se prostě všechny — žádný ovladač, který nic neskrývá. */
function vypisSeZkracenim(radky, mez) {
  if (radky.length <= mez + 4) return radky.join('\n');
  const vic = radky.length - mez;
  const slovo = vic === 1 ? 'nabídku' : (vic >= 2 && vic <= 4 ? 'nabídky' : 'nabídek');
  return radky.slice(0, mez).join('\n')
    + `\n            <details class="okr-vic">`
    + `<summary>Zobrazit zbylých ${fmt(vic)} ${slovo}</summary>`
    + `<div class="okr-vic-list">\n${radky.slice(mez).join('\n')}\n</div></details>`;
}

function fmt(n){ return (typeof n==='number'&&isFinite(n)) ? n.toLocaleString('cs-CZ') : ''; }
/* Čeština má u čísel tři tvary, ne dva: 1 okres, 2 okresy, 5 okresů.
   Štítky u čísel se psaly natvrdo v množném čísle, takže kraj Praha
   (má jediný okres) hlásil „1 okresů" a okres s jednou dražbou
   „1 dražby". Vypadá to jako strojový překlad — a je to jediné místo,
   kde si člověk všimne, že ta čísla nikdo nečetl. */
/* `sklon` je od 24. 10. v scripts/text.mjs — používá ho i sebeoprava. */
/* SLOVO SE ŘÍDÍ TÍM, CO TO ČÍSLO POČÍTÁ, a množina se proto PODÁVÁ.

   Stálo tu `pluralPozemek(n)` a říkalo „pozemků" vždycky. Naměřeno
   5. 11., jak přišly první nepozemkové nabídky: 22 ze 77 okresních
   stránek, 9 ze 14 krajských a všechny 4 rozpočtové hlásily „X
   pozemků" u čísla, v němž nepozemkové nabídky byly — a na těch
   stránkách tam BÝT MAJÍ, protože jsou podle místa a ceny, ne podle
   druhu. Úvodní stránka přitom už správně říkala „nemovitostí", takže
   si web o jedné věci tvrdil dvě různá slova.

   Druhová stránka nese po § 421 jen pozemky, takže u ní vyjde
   „pozemků" sama od sebe — žádná výjimka, žádné „tahle stránka je
   zvláštní". A `pluralPozemek` je zrušený schválně: kdyby zůstal,
   mohlo by jedno místo mlčky zůstat po staru. */
function pluralNabidky(n, nabidky){
  const s = KATEGORIE.slovaPoctu(nabidky);
  return sklon(n, s[0], s[1], s[2]);
}

/* NADPIS MNOŽINY — „Pozemky", nebo „Nemovitosti"?
   ====================================================================
   Týž zdroj jako u počtů o pár řádků výš, jen jiný tvar: do nadpisu
   patří první pád množného čísla s velkým písmenem.

   PROČ TO VZNIKLO. Okresní stránka měla v nadpisu napevno „Pozemky
   v okrese Benešov." a pod ním vypisovala 8 domů, 3 chaty a byt z 58
   nabídek. Majitel 9. 11.: „nápisy, které nedávají smysl v tomhle
   stádiu webu." Počty pod nadpisem přitom už dávno mluvily správně
   („58 nemovitostí"), takže si stránka sama se sebou odporovala
   o jeden řádek.

   TITULEK SE ŘÍDÍ PŘEVAHOU, NE VÝLUČNOSTÍ. Do 11. 11. tu stálo, že
   <title>, popis pro vyhledávače ani adresa se nemění: „pozemky" je
   klíčové slovo, podle kterého sem lidé chodí z Googlu, a stránka
   pozemky opravdu nese, jen nejen je.

   ZMĚŘENO 11. 11. na 3 983 nabídkách: na okresní stránce Prahy je
   z 780 nabídek pozemkem 31, tedy 4 % — zbytek jsou byty, domy
   a garáže. Tam titulek „Pozemky okres Praha" nelže „jen nejen":
   vede slovem, které platí pro jednu nabídku z pětadvaceti. Pozemky
   jsou v menšině na 10 okresech ze 77 (Praha, Brno-město,
   Plzeň-město, Ostrava-město, Olomouc, Kladno, Jihlava, Trutnov,
   Sokolov, Rychnov nad Kněžnou).

   PROČ MÁ TITULEK VLASTNÍ MEZ. Výlučnost, kterou měří slovaPoctu
   („samé pozemky, nebo nic"), je správná pro POČET: napsat „32
   pozemků" o seznamu s deseti byty je nepravda. Pro titulek je ale
   přísná zbytečně — titulek je nápis o tom, co na stránce vede.
   Podle výlučnosti by klíčové slovo ztratilo 94 ze 103 stránek,
   mezi nimi cenová pásma, kde je pozemků 93–99 %. Převaha tedy řeší
   obojí: 67 okresů i všechna pásma si „pozemky" udrží a deset
   stránek, kde pozemky nevedou, se přestane vydávat za pozemkové.
   Počty pod nadpisem se nemění, ty mají výlučnost dál. */
function nadpisMnoziny(nabidky){
  const s = KATEGORIE.slovaPoctu(nabidky);
  return s[1].charAt(0).toUpperCase() + s[1].slice(1);
}
/** Druhý pád množného čísla: „dražby POZEMKŮ" / „dražby NEMOVITOSTÍ". */
function druhyPadMnoziny(nabidky){
  return KATEGORIE.slovaPoctu(nabidky)[2];
}
/** Slovo do TITULKU podle převahy — zdůvodnění mezí je nad nadpisMnoziny(). */
function titulekMnoziny(nabidky){
  const pole = nabidky || [];
  const pozemku = pole.filter((o) => KATEGORIE.klic(o && o.kat) === 'pozemek').length;
  return pozemku * 2 >= pole.length ? 'Pozemky' : 'Nemovitosti';
}
/* DODATEK TITULKU JEN KDYŽ SE VEJDE. Google ořízne titulek kolem
   60 znaků — „Pozemky v okrese Rychnov nad Kněžnou — prodej, dražby,
   exekuce | Parcelka" mělo 73 a ve výsledcích z něj zbyl useknutý cár.
   Slovo „Nemovitosti" je o čtyři znaky delší než „Pozemky", takže
   u dlouhých jmen mez přeteče: Ostrava-město vyjde přesně na 60,
   Rychnov nad Kněžnou na 66. Dodatek se proto pustí jen tehdy, když se
   celý titulek vejde; jinak zbude jméno stránky a značka, což je pořád
   celá věta. Měřeno 11. 11.: dodatek si udrží 66 okresů ze 77. */
function titulekSDodatkem(zaklad, dodatek){
  const dlouhy = `${zaklad} — ${dodatek} | Parcelka`;
  return dlouhy.length <= 60 ? dlouhy : `${zaklad} | Parcelka`;
}
/* VĚTA „CENY OD" NESMÍ SLIBOVAT SPOLUVLASTNICKÝ PODÍL.
   ====================================================================
   V popisu pro vyhledávače stálo „Ceny od " + nejnižší cena ze všech
   nabídek s cenou. ZMĚŘENO 11. 11.: u 22 okresů ze 77 je ta nejnižší
   cena cenou spoluvlastnického podílu. V Táboru stál nejlevnější podíl
   20 000 Kč a nejlevnější celá nemovitost 132 031 Kč, takže úryvek
   v Googlu sliboval šestinu skutečné ceny; největší rozdíl má
   Praha-západ — podíl od 25 000 Kč proti celé nemovitosti za 299 000,
   tedy dvanáctinásobek. Člověk, který na to klepne, dostane zlomek
   parcely, ne parcelu.

   Číslo se neschovává, jen se pojmenuje: vede cena, kterou lze koupit
   celou, a podíl se dopoví za ní. Tím se zároveň úryvek nerozejde
   s dlaždicí „rozpětí cen" v pásu nad výpisem, která ukazuje rozpětí
   všech nabídek včetně podílů — obě čísla na stránce zůstanou a každé
   je napsané tím, čím je. Nejdelší popis vyjde na 157 znaků, tedy pod
   mez úryvku (~160). */
function vetyOCenach(list, uvod){
  const sCenou = (list || []).filter((o) => o && o.price > 0);
  if (!sCenou.length) return [''];
  const nejniz = Math.min(...sCenou.map((o) => o.price));
  const cele = sCenou.filter((o) => !o.podil).map((o) => o.price);
  if (!cele.length) return [` ${uvod} od ${fmt(nejniz)} Kč za spoluvlastnický podíl.`, ''];
  const nejnizCele = Math.min(...cele);
  if (nejnizCele === nejniz) return [` ${uvod} od ${fmt(nejniz)} Kč.`, ''];
  return [` ${uvod} od ${fmt(nejnizCele)} Kč, spoluvlastnické podíly od ${fmt(nejniz)} Kč.`,
    ` ${uvod} od ${fmt(nejnizCele)} Kč.`, ''];
}
function vetaOCenach(list, uvod){ return vetyOCenach(list, uvod)[0]; }

/* A CO SE NEVEJDE, SE NEUŘÍZNE UPROSTŘED SLOVA.
   ==================================================================
   Nad tímhle stálo „nejdelší popis vyjde na 157 znaků, tedy pod mez
   úryvku" — a přestalo to platit, jak se měnila data. Naměřeno
   19. 12. 2026: pozemky-kralovehradecky-kraj.html a
   pozemky-moravskoslezsky-kraj.html mají 167 znaků, protože se sejde
   dlouhé jméno kraje („v Moravskoslezském kraji") se dvěma čísly.
   Hlídač scripts/test-rozvrzeni.mjs to hlásí; ve výsledku vyhledávače
   by z věty zbyl cár.

   Místo hádání délky dopředu se věta o cenách zkracuje podle toho, co
   zbývá: nejdřív se zkusí celá, pak sama cena za celou nemovitost
   a teprve nakonec nic. Dropuje se tedy dovětek o podílech, ne vedoucí
   číslo — úryvek pak pořád slibuje cenu, kterou lze koupit celou, což
   byl celý smysl té věty. Varianta „jen podíly" se nezkracuje: tam by
   zkrácení lhalo. */
const MEZ_POPISU = 165;
function popisSCenami(zaklad, list, uvod, ocas){
  const konec = ocas || '';
  for (const veta of vetyOCenach(list, uvod)) {
    const cely = zaklad + veta + konec;
    if (cely.length <= MEZ_POPISU) return cely;
  }
  return zaklad + konec;
}
/** První pád množného čísla malým: „nejlevnější POZEMKY" / „NEMOVITOSTI". */
function mnozneCislo(nabidky){
  return KATEGORIE.slovaPoctu(nabidky)[1];
}

/* ČÍSLA DO HLAVIČKY MÍSTO VĚTY, KTERÁ JE OPISUJE.
   ==================================================================
   Naměřeno 26. 10. na okrese Tábor, telefon 390×844: tmavý pás měl
   459 px a z toho 230 px zabíral odstavec „Aktuálně evidujeme 23
   pozemků v okrese Tábor — 20× na prodej, 3× dražba. Vše z veřejných
   zdrojů na jedné mapě, s prokliky na ověření v katastru. Ceny od
   20 000 Kč do 13 199 000 Kč." Hned POD pásem pak stály tytéž počty
   ještě jednou jako dlaždice: 23 pozemků / 20 na prodej / 3 dražby.
   Jedna stránka, dvoje táž čísla, a to druhé navíc v mřížce, která
   při třech dlaždicích nechávala vedle poslední díru přes půl řádku.

   Majitel: „nech tam jen potřebné věci vypsané, ne že tam ke všemu
   bude 500 vět." Reality.idnes i Sreality mají nad výpisem jediný
   řádek s počtem a řazením — žádné povídání.

   Čísla tedy jdou rovnou do pásu, kde dřív byla věta, a dlaždice pod
   ním mizí. Co ta věta říkala navíc („z veřejných zdrojů", „prokliky
   do katastru"), stojí beze změny v kartě s nabídkami o kus níž.
   Rozpětí cen zůstává, jen z poloviny souvětí je z něj údaj.
   ================================================================== */
function hlavickaCisla(polozky) {
  const platne = polozky.filter((x) => x && x[0] !== undefined && x[0] !== null && x[0] !== '' && x[0] !== 0);
  if (!platne.length) return '';
  /* Rozpětí cen je dlouhá hodnota („20 000–13 199 000 Kč" měří přes
     300 px), takže v půlce řádku nezůstane — na telefonu vylezlo za
     pravý okraj. Dostane proto celý řádek; pozná se podle toho, že
     hodnota není jen číslo. */
  return '<div class="okr-cisla">'
    + platne.map(([h, p]) => {
      const siroky = /[^\d\u00a0\s]/.test(String(h));
      /* MEZERA MEZI <b> A <span> JE TAM SCHVÁLNĚ. Ve flexu se bílé
         místo nevykreslí, ale bez něj dává textContent „2pozemků" —
         odečítač přečte „dvapozemků" a kdo si text zkopíruje, dostane
         slepenec. Hlídá scripts/test-cislo-a-slovo.mjs; tahle hlavička
         ho 26. 10. shodila právě tímhle. */
      return `<div class="okr-cislo${siroky ? ' okr-cislo-siroky' : ''}"><b>${esc(String(h))}</b> <span>${esc(p)}</span></div>`;
    }).join('')
    + '</div>';
}
/* PŘÍDAVNÉ JMÉNO SE MUSÍ SKLOŇOVAT S NÍM. Podstatné jméno se tu
   skloňovalo správně, ale „Zbývajících" stálo natvrdo ve druhém pádě,
   takže na stránce vinic a sadů (zbývaly dva pozemky) svítilo
   „Zbývajících 2 pozemky". Velikost chyby je jedno slovo, ale je to
   přesně ten druh, který nikdo nehlásí a každý vidí. */
function zbyvajici(n){ return sklon(n, 'Zbývající', 'Zbývající', 'Zbývajících'); }
/* HLAVIČKA STRÁNKY JE DVOUSLOUPCOVÁ — A SKLÁDÁ SE AŽ TADY, PŘI ZÁPISU.
   ====================================================================
   Naměřeno na devíti vstupních stránkách v okně 1440 px: nadpis i úvodní
   odstavec stály v levém sloupci širokém 565 px uvnitř obsahu širokého
   1 136 — vpravo od každého úvodu tedy zbývalo 571 px prázdna. A nebylo
   to ani jednotné: šest stránek sráželo text doleva na x 152, dvě ho
   měly na střed na x 372. Tvrdá čísla („239 pozemků", „71 okresů"),
   tedy to jediné, co návštěvníka na vstupní stránce opravdu zajímá,
   přitom ležela AŽ POD hlavičkou, v dalším oddíle.

   Tahle funkce je přesune nahoru do pravého sloupce hlavičky. Dělá se to
   při zápisu, a ne v devíti šablonách, ze dvou důvodů: šablon je devět
   a pět z nich čísla má, takže by se změna psala pětkrát a šestá by se
   zapomněla; a hlavně tím platí i pro šablonu, která vznikne příště.

   Je to STĚHOVÁNÍ, ne kopie: kdyby čísla zůstala i dole, stála by na
   stránce dvakrát. Když stránka čísla nemá (třeba rozcestník dražeb),
   nepřesouvá se nic a hlavička zůstane jednosloupcová — a tak to má být,
   prázdný rámeček vpravo by byl horší než prázdné místo.

   Hlídá scripts/test-hlavicka-stranky.mjs. */
/* STĚHOVAČ ČÍSEL ZMIZEL — nemá co stěhovat.
   Stála tu funkce dvousloupcovaHlavicka(): při zápisu stránky našla
   blok .okr-stats pod hlavičkou, vystřihla ho a vložila do .okr-panel
   uvnitř hlavičky, aby čísla nestála až za zlomem. Od 26. 10. je
   generátor píše rovnou do hlavičky (hlavickaCisla výš), takže by
   stěhovač hledal blok, který tam nikdy není. Dvousloupcovou podobu
   na monitoru dělá CSS (.okr-band .okr-wrap v css/styles.css) — bez
   přepisování hotového HTML.
   Hlídá scripts/test-hlavicka-stranky.mjs. */

/* KOMENTÁŘE SE DO HOTOVÝCH STRÁNEK NEZAPISUJÍ — stejné pravidlo jako
   u stránek pozemků, jedna funkce pro obojí (scripts/text.mjs).
   Naměřeno na 104 regionálních stránkách: 835 kB gzipem → 675 kB, tedy
   1,53 kB při každém otevření. Zdůvodnění je u té funkce. */
function write(file, html){
  fs.writeFileSync(path.join(ROOT, file), bezKomentaruVHtml(html));
}

const data = JSON.parse(fs.readFileSync(path.join(ROOT,'data','opportunities.json'),'utf8'));
/* Kdy robot naposledy zdroje procházel. Časté dotazy slibují „u každé
   lokality vidíte, kdy proběhla poslední aktualizace" — a na krajských
   ani okresních stránkách to nikde nestálo, takže ten slib nebyl čím
   podepřít. Píše se česky, ne 2026-09-22. */
/* Jedno místo, kde se „2026-09-14" mění na „14. 9. 2026". Psalo se to
   tu jednou pro razítko čerstvosti; se sekcí o chování trhu by to bylo
   podruhé, a dvě kopie téhož převodu se dřív nebo později rozejdou. */
function datumCesky(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  return m ? `${+m[3]}. ${+m[2]}. ${m[1]}` : '';
}
const zkontrolovano = datumCesky(data.updated);
const razitkoCerstvosti = zkontrolovano
  ? `<p class="okr-cerstvost mono">Zdroje naposledy zkontrolovány ${zkontrolovano} · robot je prochází každých 6 hodin</p>`
  : '';
/* Duplicity se odstraňují TOUTÉŽ funkcí jako v prohlížeči (js/hlidani-logika.js).
   Kdyby si generátor počítal po svém, napsal by do HTML jiné číslo, než
   pak ukáže skript — a na jedné stránce by vedle sebe stála dvě. */
const PKH = require_(path.join(ROOT, 'js', 'hlidani-logika.js'));

/* DUPLICITY SE ODSTRAŇUJÍ HNED, JEDNOU PRO VŠECHNO.
   Mapa v aplikaci je odstraňuje taky (js/main.js volá PKHlidani.bezDuplicit),
   takže cokoli, co se spočítá ze syrových dat, slibuje víc, než je vidět.
   Přesně to se dělo: rozcestník tvrdil „přes 1 971 pozemků na jedné mapě",
   zatímco mapa jich ukazovala 1 958, a úvodní stránka uváděla ještě třetí
   číslo — počítala se totiž jediná ze všech správně.
   Tři různá čísla pro tutéž věc na třech stránkách téhož webu.
   Když se odstraní hned tady, nemůže se to rozejít: všechny stránky
   i všechny součty vycházejí z téže hromádky jako aplikace. */
const vseSyrove = Array.isArray(data.opportunities) ? data.opportunities : [];
const all = PKH.bezDuplicit(vseSyrove);
/* Vstup je týž (tentýž soubor, tatáž funkce na duplicity), takže mapování
   sedí na to, co generátor stránek pozemků opravdu vyrobí. */
const STRANKY = mapaSouboru(all);
/* SEZNAM NABÍDEK PRO VYHLEDÁVAČE — jedno místo pro okresy, kraje
   i druhy. Dřív si ho dvě z těch tří stránek stavěly samy a třetí
   (krajská) ho neměla vůbec, takže o nabídkách v kraji vyhledávač
   věděl jen tolik, kolik stálo v popisu stránky.

   KAŽDÁ POLOŽKA NESE ODKAZ. Bez `url` je ListItem jen jméno v poli —
   vyhledávač z něj nepozná, že za každou položkou je vlastní stránka
   s cenou a mapou. Adresa se bere z TÉŽE mapy jmen, podle které ty
   stránky vznikly (mapaSouboru), ne z výpočtu: na holém klíči se
   nabídky srážejí a odkaz by vedl na cizí pozemek — táž vada se už
   jednou opravovala v kanálech novinek a v rozesílači pošty.

   DVACET POLOŽEK STAČÍ. Je to ukázka, ne výpis celé stránky; celkový
   počet nese numberOfItems vedle. */
function seznamNabidek(list, celkem, kolik = 20) {
  const items = [];
  for (const o of list.slice(0, kolik)) {
    const str = STRANKY.get(klicNabidky(o));
    const polozka = { '@type': 'ListItem', position: items.length + 1,
      name: `${o.place} — ${TYPE_LABEL[o.type] || o.type}${o.area ? ', ' + o.area + ' m²' : ''}` };
    if (str && str.soubor) polozka.url = SITE + str.soubor;
    items.push(polozka);
  }
  return { '@type': 'ItemList', numberOfItems: celkem, itemListElement: items };
}
if(vseSyrove.length !== all.length){
  console.log(`Duplicit odstraněno: ${vseSyrove.length - all.length} (zůstalo ${all.length}) — stejně jako v aplikaci.`);
}
if(!all.length){ console.error('Žádná data — generování přeskočeno.'); process.exit(0); }

// Úklid: smaž jen VLASTNÍ vygenerované stránky (ne rádce jako pozemky-od-obce.html
// ani rozcestník pozemky-podle-okresu.html), ať po změně dat nezůstanou sirotci.
for(const f of fs.readdirSync(ROOT)){
  if(/^pozemky-okres-.+\.html$/.test(f) || /^pozemky-.+-kraj\.html$/.test(f)) fs.rmSync(path.join(ROOT,f));
}

/* DRAŽBA PO TERMÍNU UŽ NENÍ PŘÍLEŽITOST — dražit se nedá. Aplikace ji
   z výpisu, z mapy i z počtů vyřazuje (js/main.js: „Dražba po termínu už
   není příležitost"), ale tyhle stránky ne — a jsou to právě ony, na které
   lidé chodí z vyhledávačů. Naměřeno: tři dražby s termínem včerejška
   stály na okresních stránkách jako nabídka, zatímco mapa je už
   nepočítala. Dvě odpovědi na tutéž otázku na témž webu.
   Zdroj je drží jako „Uveřejněno", dokud je nezpracuje, a mezi dvěma běhy
   robota (6 h) termín projít může — tohle tedy není chyba dat, ale okno,
   které musí zavřít obě strany stejně.
   Stránka pozemku zůstává (odkaz z e-mailu nebo ze záložek nesmí spadnout
   na 404); vypíná se jen její řádek ve výpisu a započítání do součtů. */
/* Podmínka bydlí v js/terminy.js, ať ji nemá každá strana svou. Tady
   stála doslova a strojové řezy ji neměly vůbec — viz komentář tam. */
const proslyTermin = T.poTerminu;
const prosle = all.filter(proslyTermin);
const aktualni = all.filter((o) => !proslyTermin(o));
if(prosle.length) console.log(`Po termínu vynecháno: ${prosle.length} (zůstalo ${aktualni.length}) — stejně jako v aplikaci.`);

/* CENOVÝ MODEL SE NAČÍTÁ PRVNÍ, protože z něj bere cenu za metr i hledání
   mezí. Dřív stál až za spoctiMeze() a meze se počítaly ze surové ceny
   za metr, zatímco mapa počítá jinak — viz zaMetrPoctive() výš.
   A ještě o kus výš, než býval: bere se z něj i tabulka okres → kraj,
   kterou potřebuje hned první průchod daty pár řádků pod tímhle. */
new Function(fs.readFileSync(path.join(ROOT, 'js', 'ceny.js'), 'utf8'))();
const CENY = globalThis.PK_CENY;
const OKRES_KRAJ = (CENY && CENY.OKRES_KRAJ) || {};
if (!CENY || !CENY.zaMetr || !Object.keys(OKRES_KRAJ).length) {
  /* Raději spadnout než vydat 91 stránek se špatnými čísly. */
  console.error('js/ceny.js se nenačetl — cena za metr by se počítala jinak než v mapě.');
  process.exit(1);
}

const byOkres = {}, byKraj = {};
for(const o of aktualni){
  if(o.okres){ (byOkres[o.okres]=byOkres[o.okres]||[]).push(o); }
  const k = OKRES_KRAJ[o.okres]; if(k){ (byKraj[k]=byKraj[k]||[]).push(o); }
}
const eligibleOkres = Object.keys(byOkres).filter(ok=>byOkres[ok].length>=MIN_OKRES);
const eligibleKraj  = KRAJ_ORDER.filter(k=>byKraj[k] && byKraj[k].length>=MIN_KRAJ);
const hasOkresPage = new Set(eligibleOkres);
const hasKrajPage  = new Set(eligibleKraj);

/* ---------- Cenový přehled (unikátní funkce): medián Kč/m² podle druhu a regionu ----------
   Poctivě: počítá se jen z nabídek, kde je cena i výměra; Kč/m² dává smysl jen
   v rámci jednoho druhu (stavební × pole × les), proto rozdělené podle druhu.
   Číslo se ukáže jen tam, kde je dost vzorků (MIN_PRICE), a vždy se uvádí počet. */
const MIN_PRICE = 10;
function druhGroup(s){
  s=(s||'').toLowerCase();
  if(/stav/.test(s)) return 'Stavební';
  if(/les/.test(s)) return 'Lesní pozemek';
  if(/zahrad/.test(s)) return 'Zahrada';
  if(/orná|orna|louka|travní|travni|pastvin|zeměděl|zemedel|chmel|vinice|sad|ovocn|pole/.test(s)) return 'Zemědělská půda';
  return 'Ostatní';
}
function median(a){ if(!a.length) return 0; a=a.slice().sort((x,y)=>x-y); const n=a.length; return n%2 ? a[(n-1)/2] : (a[n/2-1]+a[n/2])/2; }
function pctl(a,p){ if(!a.length) return 0; a=a.slice().sort((x,y)=>x-y); return a[Math.max(0,Math.min(a.length-1,Math.floor(a.length*p)))]; }
// Vrátí mapu skupina -> {n, med, lo, hi} pro danou sadu nabídek (jen platné Kč/m²).
/* SPODNÍ MEZ UVĚŘITELNOSTI — hledá se v datech, nenastavuje se od stolu.
 *
 * Medián zemědělské půdy vycházel v některých okresech na 8 Kč/m². Tolik
 * pole v Česku nestojí; jsou to spoluvlastnické podíly (v inzerátu je výměra
 * celé parcely, cena jen za zlomek) a špatně načtené ceny. V malém okrese
 * jich stačí pár a medián je strhnou — Znojmo 8, Česká Lípa 8. Web tím
 * tvrdil něco, co není pravda.
 *
 * Nejde to ale utnout jedním číslem pro všechno. Změřeno na datech:
 * u zemědělské půdy je rozdělení DVOUVRCHOLOVÉ — těsný shluk na 5–10 Kč/m²,
 * pak skoro prázdno na 12–17 a teprve od 20 výš vlastní trh. U lesa žádná
 * nabídka pod 12 Kč/m² není. U zahrad a stavebních pozemků je rozdělení
 * plynulé a levné kusy jsou skutečné — plošný práh by tam smazal poctivé
 * nabídky a medián vyhnal nahoru. Jinými slovy: co je u pole nesmysl, je
 * u zahrady normální cena.
 *
 * Proto se hledá MEZERA v samotném rozdělení: shluk dole, za ním pásmo
 * skoro bez nabídek, a nad ním trh. Když žádná taková mezera není,
 * neuřízne se nic. Rozhoduje tvar dat, ne můj odhad.
 */
/* CENA ZA METR SE POČÍTÁ Z VÝMĚRY, KTERÁ KUPUJÍCÍMU PŘIPADNE.
 *
 * Tyhle stránky ji dělily cenou lomeno celou výměrou. U spoluvlastnického
 * podílu je cena jen za zlomek pozemku (a u části z nich je v inzerátu
 * navíc výměra CELÉ parcely — viz `vymera_podilu`),
 * takže vyšlo číslo, které neplatí pro nikoho. Mapa i stránka pozemku
 * přitom odjakživa počítají přes js/ceny.js s podílem — takže web o téže
 * nabídce tvrdil dvě různá čísla:
 *
 *     Benešov, podíl 1/6, 28 000 Kč, 5 023 m²
 *     stránka okresu:  6 Kč/m²        mapa a stránka pozemku: 33 Kč/m²
 *
 * Změřeno na ostrých datech: ze 1 980 řádků s cenou a výměrou se číslo
 * mění u 510 (26 %) a u nejmenších podílů o dva řády (1/71: ze 14 na
 * 1 008 Kč/m²) — takový podíl se na stránce tvářil jako nejlevnější
 * pozemek v republice. U deseti nabídek velikost podílu neznáme; tam se
 * číslo neukáže vůbec, stejně jako ho neukáže mapa. Vymyslet si ho nelze.
 *
 * Mediány okresů a krajů tím stoupnou (zemědělská půda 45 → 62 Kč/m²,
 * les 35 → 48). Není to zdražení, jen přestalo tlačit dolů číslo, které
 * do výpočtu nepatřilo.
 *
 * ZDE BÝVALA „SPODNÍ MEZ UVĚŘITELNOSTI" — heuristika, která v rozdělení
 * hledala mezeru a nejlevnější shluk odřízla. Odůvodnění znělo, že ten
 * shluk jsou spoluvlastnické podíly. NENÍ. Změřeno jmenovitě na
 * odříznutých nabídkách: ze 137 odříznutých má pole `podil` PRÁVĚ NULA.
 * A nemůže mít — podíly přepočítává zaMetrPoctive o pár řádků výš, takže
 * než se ořez spustí, jsou dávno srovnané (jejich medián je 150 Kč/m²,
 * tedy NAD trhem, ne pod ním).
 *
 * Co v tom shluku opravdu je: ze 135 nabídek zemědělské půdy pod mezí
 * 16,2 Kč/m² je 132 prodej státní půdy podle § 12. To není nabídková
 * cena, ale cena stanovená úředně — a vynechává se proto jmenovitě
 * (CENY.spravniCena v js/ceny.js), stejně jako se jmenovitě vynechává
 * vyvolávací cena dražby. Jmenovitá výjimka je ověřitelná; tvar
 * rozdělení je dohad, a tenhle dohad se mýlil na obě strany: tři
 * skutečné tržní nabídky uřízl, dvacet jedna nabídek SPÚ nad mezí
 * nechal, a u zahrad a ostatní plochy (42 nabídek SPÚ) nehlídal nic,
 * protože se tam záměrně nespouštěl. */
function zaMetrPoctive(o){
  const v = CENY.zaMetr(o);
  return (v == null || !isFinite(v)) ? null : v;
}
/* Do ceny se počítají JEN běžné nabídky k prodeji.
   Vyvolávací cena dražby ani odhad u exekuce není nabídková cena: první je
   z podstaty věci pod trhem, druhá bývá u zastavěných pozemků naopak vysoko.
   Když se počítaly dohromady, tvrdil web o téže věci dvě různá čísla —
   stránka cen hlásila u zahrady 140 Kč/m², kdežto odhad u pozemku počítal
   se 110 Kč/m² (ten dražby vynechával odjakživa, viz js/ceny.js). U ostatní
   plochy dělal ten rozpor 41 %. Obě strany teď počítají z téhož. */
function jeBeznaNabidka(o){ return o.type === 'sale' && !CENY.spravniCena(o); }
function priceStats(list){
  const buckets={};
  for(const o of list){
    if(!jeBeznaNabidka(o)) continue;
    if(!(o.price>0 && o.area>=100 && o.area<=500000)) continue;
    const g=druhGroup(o.druh); if(g==='Ostatní') continue;
    const perm2 = zaMetrPoctive(o);
    if(perm2==null) continue;
    // Pole/les nad 500 Kč/m² jsou fakticky stavební parcely (jen vedené jako „orná"),
    // do ceny zemědělské půdy/lesa nepatří — jinak by zkreslily medián okresu nahoru.
    if((g==='Zemědělská půda' || g==='Lesní pozemek') && perm2>500) continue;
    (buckets[g]=buckets[g]||[]).push(perm2);
  }
  const out={};
  for(const g of Object.keys(buckets)){
    const v=buckets[g];
    if(v.length>=MIN_PRICE) out[g]={ n:v.length, med:Math.round(median(v)), lo:Math.round(pctl(v,0.25)), hi:Math.round(pctl(v,0.75)) };
  }
  return out;
}
/* Ořez nejlevnějšího shluku už tu není — proč, stojí u zaMetrPoctive výš. */

/* ODHAD CENY PATŘÍ I SEM. Mapa i stránka pozemku u každé nabídky říkají,
   jak je drahá proti okolí — na okresních, krajských a druhových
   stránkách, kam lidé chodí z vyhledávačů, stál jen holý ceník. Kdo
   přišel odtud, neměl jak poznat, jestli je 1 200 Kč/m² v tom okrese
   hodně, nebo málo.
   Model je TENTÝŽ (js/ceny.js) a pravidla se opisují z js/main.js včetně
   jejich opatrnosti: u spoluvlastnického podílu se o slevě nemluví
   (cena je za zlomek, výměra celá), neuvěřitelná sleva není nabídka,
   ale varování, a u odhadu, kterému sám model nevěří, se netvrdí nic. */
const MODEL = CENY.postav ? CENY.postav(all) : null;

function odznakCeny(o) {
  /* ÚŘEDNĚ STANOVENÁ CENA NENÍ ANI VAROVÁNÍ, ANI SLEVA.
     U státní půdy podle § 12 stanoví cenu úřad, ne trh, a je proto
     zlomkem tržní — web to sám na cena-pozemku.html vysvětluje (u orné
     půdy medián 8 Kč/m² proti 74 na trhu, u zahrady 40 proti 791).
     Řádek z toho přitom dělal poplach: naměřeno na vygenerovaných
     stránkách 340 řádků SPÚ, z nich 248 s odznakem „cena k ověření"
     a 3 s „−N % proti okolí". Ověřovat tu není co — cena je taková ze
     zákona — a sleva to není, protože ten rozdíl nevznikl na trhu.
     Říká se to tedy rovnou, stejným neutrálním způsobem jako u podílu.
     Mapa (js/main.js, odznak `opp-urad`) i stránka pozemku (blokOdhadu
     v js/ceny.js) to po téhle opravě říkají týmiž slovy. */
  if (MODEL && MODEL.spravniCena && MODEL.spravniCena(o)) {
    return '<b class="okr-urad" title="Cenu stanovil úřad podle § 12 zákona o Státním pozemkovém úřadu,'
      + ' ne trh — za tuhle cenu prodává SPÚ oprávněné osobě. S cenami na trhu se neporovnává.">'
      + 'úřední cena (§ 12)</b>';
  }
  const od = MODEL && MODEL.odhad ? MODEL.odhad(o) : null;
  /* NEDŮVĚRYHODNOU CENU MUSÍ OHLÁSIT I TAHLE STRÁNKA.
     js/ceny.js má vlastní pojem „nedůvěryhodná nabídka": cena za metr pod
     padesátinou místní hladiny není skvělá koupě, ale skoro jistě podíl
     nebo chyba v inzerátu. Jeho důsledkem je, že odhad vrátí null — tedy
     model MLČÍ — a tahle funkce mlčela s ním, protože se ptala jenom
     odhadu. Mapa (js/main.js) i stránka pozemku (js/pozemek.js) se přitom
     neduveryhodna() ptají a odznak ukazují; tahle kopie pravidel se s nimi
     rozešla. A je to ta kopie, na kterou lidé chodí z vyhledávačů.

     Naměřeno: z 1 922 nabídek s cenou za metr jsou takové tři (0,16 %),
     a dvě z nich byly nejlevnější nabídky na celém webu — stavební
     pozemky za 3 a 7 Kč/m², oba s přivedenou vodou a elektřinou. V řazení
     podle ceny stály první, bez jediného varování. U toho v Českém Brodě
     píše sám inzerent „dva stavební pozemky ve velmi žádané lokalitě
     města", takže 11 000 Kč prodejní cena není.

     Výjimka u podílu je opsaná z js/main.js i s důvodem: u známého podílu
     to samé říká přesněji odznak „spoluvlastnický podíl" v řádku, a dva
     odznaky o téže věci jen zabírají místo. */
  if (MODEL && MODEL.neduveryhodna && MODEL.neduveryhodna(o) && !o.podil
      && !(od && od.podleVelikosti && (od.pochybna || od.nejisty))) {
    return '<b class="okr-overit">cena k ověření</b>';
  }
  if (!od || !od.podleVelikosti) return '';
  if (od.pochybna) return '<b class="okr-overit">cena k ověření</b>';
  if (od.nejisty && od.podOdhadem >= 25 && !od.podil) return '<b class="okr-overit">cena k ověření</b>';
  if (od.podOdhadem >= 25 && !od.podil) {
    /* U DRAŽBY TO NENÍ SLEVA, JE TO VYVOLÁVACÍ CENA.
       Hladina, proti které se tu měří, je z běžných nabídek na prodej
       (js/ceny.js plní okolí i okres a kraj až za `type !== 'sale'`), což
       je správná srovnávací skupina. Jenže číslo, které se s ní srovnává,
       u dražby není cena, za kterou se pozemek prodává — je to vyvolávací
       cena, od které se přihazuje. „−37 % proti okolí" se čte jako sleva
       a slibuje něco, co dražba teprve rozhodne.

       Naměřeno na vygenerovaných stránkách: 2 194 řádků, z toho 205
       dražeb a exekucí, a 14 z nich tenhle odznak nese — na stránce
       dražeb a na okresech Beroun a Litoměřice. Stránka pozemku je
       u téhož pozemku opatrná („Vyvolávací cena 1 875 000 Kč" a „o 37 %
       níž — takový rozdíl bývá…"); okresní stránka slovo „vyvolávací"
       nenapsala ani jednou, a přitom je to ta, na kterou se chodí
       z vyhledávačů.

       Zůstává to v řádku jako údaj — jen pojmenované. Zahodit by
       znamenalo vzít čtenáři jedinou informaci o tom, jak ta vyvolávací
       cena vypadá proti okolí. */
    const vyv = o.type === 'drazba' ? 'vyvolávací' : (o.type === 'exekuce' ? 'uváděná' : '');
    if (vyv) {
      return `<b class="okr-sleva" title="Srovnává se ${vyv} cena s obvyklou cenou běžných nabídek v okolí.`
        + ` U dražby to není sleva — je to cena, od které se přihazuje.">\u2212${od.podOdhadem} % proti okolí`
        + ` (${vyv} cena)</b>`;
    }
    return `<b class="okr-sleva">\u2212${od.podOdhadem} % proti okolí</b>`;
  }
  return '';
}
const priceNational = priceStats(all);
const priceByKraj = {}; for(const k of KRAJ_ORDER){ if(byKraj[k]) priceByKraj[k]=priceStats(byKraj[k]); }
const priceByOkres = {}; for(const ok of Object.keys(byOkres)){ priceByOkres[ok]=priceStats(byOkres[ok]); }
// Kompaktní věta o ceně pro region (nejsilnější skupina = nejvíc vzorků).
/* Od kolika nabídek se medián dá brát jako číslo o okrese, a ne jako
   průměr pár náhodných inzerátů. Není to statistická hranice, je to
   úsudek: pod pětadvaceti nabídkami posune výsledek jedna drahá parcela
   o desítky procent. Číslo se ukazuje i pod ní — okresů s menším vzorkem
   je většina a mlčet by znamenalo nemít cenu skoro nikde — ale řekne se
   u něj rovnou, na čem stojí. */
/* Mez je jedna, a je v js/ceny.js — viz komentář u DOST_NABIDEK tam.
   Opsané číslo by se rozešlo s grafem, který na téže stránce kreslí
   z téhož vzorku. */
const DOST_NABIDEK = CENY.DOST_NABIDEK;
function priceLine(stats){
  const groups=Object.keys(stats).sort((a,b)=>stats[b].n-stats[a].n);
  if(!groups.length) return '';
  const g=groups[0], s=stats[g];
  /* Rozpětí je u malého vzorku poctivější než medián samotný: ukazuje,
     jak daleko od sebe ty ceny jsou. Dřív se vypisoval jen prostředek
     a vypadal jako změřená cena okresu. */
  const rozpeti = (s.lo && s.hi && s.hi > s.lo)
    ? ` · obvykle <b>${fmt(s.lo)}–${fmt(s.hi)} Kč/m²</b>` : '';
  const pozn = s.n >= DOST_NABIDEK
    ? `(z ${s.n} nabídek)`
    : `(jen z ${s.n} ${sklon(s.n,'nabídky','nabídek','nabídek')} — na cenu okresu je to málo, berte to jako hrubé vodítko)`;
  return `Medián ceny (${g.toLowerCase()}): <b>${fmt(s.med)} Kč/m²</b>${rozpeti} <span class="okr-more">${pozn}</span>`;
}

const SITE = 'https://www.parcelaka.cz/';
function crumbNav(items){
  if(!items || !items.length) return '';
  const inner = items.map(it=> it.href
    ? `<a href="${attr(it.href)}">${esc(it.name)}</a>`
    : `<span aria-current="page">${esc(it.name)}</span>`
  ).join('<span class="crumb-sep" aria-hidden="true">›</span>');
  return `\n<nav class="crumbs" aria-label="Drobečková navigace">${inner}</nav>\n`;
}
function crumbLd(items){
  return {"@type":"BreadcrumbList","itemListElement":items.map((it,i)=>{
    const li={"@type":"ListItem","position":i+1,"name":it.name};
    if(it.abs) li.item = it.abs;
    return li;
  })};
}
/* Náhled pro sdílení. Všechny stránky měly tentýž obrázek, takže krajská
   stránka poslaná do zprávy vypadala jako kterákoli jiná — z náhledu
   nebylo poznat, že jde o Jihočeský kraj. Obrázky vyrábí
   scripts/build-og.mjs (jednou, do assets/og); tady se na ně jen
   odkazuje. Když soubor není, zůstane společný og.png — chybějící
   obrázek je horší než obecný. */
function ogObrazek(nazevSouboru){
  if(nazevSouboru && fs.existsSync(path.join(ROOT,'assets','og',nazevSouboru))){
    return 'https://www.parcelaka.cz/assets/og/' + nazevSouboru;
  }
  return 'https://www.parcelaka.cz/assets/og.png?v=5';
}
/* KANÁL, KTERÝ SE K TÉHLE STRÁNCE HODÍ.
   Kanálů je patnáct: celostátní a čtrnáct krajských (scripts/generate-rss.mjs).
   Všechny stránky ale v hlavičce nabízely jen ten celostátní, takže se
   čtenář na stránce kraje nedozvěděl, že existuje kanál právě pro jeho
   kraj — a odkazoval na ně jen data.html. Čtrnáct souborů, které se
   obnovují čtyřikrát denně a nikdo je nenajde.
   Stránka kraje teď nabízí svůj kanál; stránka okresu kanál svého kraje,
   protože okresní kanály nejsou (a dělat 77 dalších souborů by bylo
   spíš na obtíž). Jméno souboru se skládá stejně jako v generátoru
   kanálů — že se ty dva nerozejdou, hlídá scripts/test-rss.mjs. */
function kanalKraje(kraj){
  return kraj ? `novinky-${slug(kraj)}.xml` : 'novinky.xml';
}
/* Jméno kanálu se čtenáři ukáže ve čtečce, takže čtrnáct stejných
   „Parcelka — nové pozemky" by k ničemu nebylo. Skládá se stejnými slovy
   jako v generátoru kanálů. */
function kanalNazevKraje(kraj){
  if (!kraj) return 'Parcelka — nové pozemky';
  return `Parcelka — nové pozemky, ${kraj === 'Vysočina' ? 'Vysočina' : kraj + ' kraj'}`;
}
/* MAPA JE JEN NA JEDNÉ STRÁNCE. Leaflet (42 kB skript + 15 kB stylu) se
   proto nepřipojuje do hlavičky všech 2 092 generovaných stránek, ale jen
   tam, kde se kreslí — jinak by 2 091 stránek stahovalo styl pro mapu,
   kterou nemají. (Cenová mapa okresů tu bývala taky; nahradil ji
   vyhledávač lokality, takže na stránce cen už se Leaflet nenačítá
   vůbec.) */
/* ADRESA PRO VYHLEDÁVAČ BEZ „.html" (26. 12. 2026).
   vercel.json má `cleanUrls: true`, takže server na „/x.html" odpoví
   přesměrováním (308) na „/x". V sitemapě i v canonicalu přitom
   stálo „/x.html" — 3 398 z 3 399 adres —, takže každá adresa, kterou
   jsme vyhledávači sami nabídli, byla přesměrování, a canonical
   ukazoval na adresu, která se vzápětí přesměruje jinam. Našel to
   rozbor webu (bod A4).
   Odkazy UVNITŘ webu zůstávají s „.html": vedou na tytéž stránky přes
   jedno přesměrování a přepsat je by znamenalo sáhnout na 17 tisíc
   vygenerovaných stránek i na směrování v JS. Tohle řeší to, co čte
   vyhledávač. */
const proVyhledavac = (f) => String(f || '').replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');

function head(title, desc, canonicalPath, ld, crumbs, ogSoubor, kanal, kanalNazev, sMapou){
  // ld může být objekt nebo pole; přidáme BreadcrumbList, je-li předán.
  let ldArr = Array.isArray(ld) ? ld.slice() : (ld ? [ld] : []);
  if(crumbs && crumbs.length) ldArr.push(crumbLd(crumbs));
  /* jsonVeStrance, ne JSON.stringify: do výpisu nabídek jdou názvy obcí
     z cizích webů a obsah <script> končí prvním koncem skriptu, i kdyby
     stál uvnitř řetězce v JSONu. Viz scripts/json-do-stranky.mjs. */
  const jsonld = ldArr.length ? jsonVeStrance(ldArr.length===1 ? ldArr[0] : ldArr) : '';
  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${attr(desc)}">
  <meta name="theme-color" content="#F2F4F3">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="https://www.parcelaka.cz/${proVyhledavac(canonicalPath)}">
<link rel="alternate" type="application/rss+xml" title="${attr(kanalNazev || 'Parcelka — nové pozemky')}" href="${kanal || 'novinky.xml'}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${attr(title)}">
  <meta property="og:description" content="${attr(desc)}">
  <meta property="og:locale" content="cs_CZ">
  <meta property="og:site_name" content="Parcelka">
  <meta property="og:url" content="https://www.parcelaka.cz/${proVyhledavac(canonicalPath)}">
  <meta property="og:image" content="${attr(ogObrazek(ogSoubor))}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${attr(title)}">
  <meta name="twitter:description" content="${attr(desc)}">
  <meta name="twitter:image" content="https://www.parcelaka.cz/assets/og.png?v=5">
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <link rel="manifest" href="manifest.webmanifest">
  <!-- Písma leží u nás (fonts/), ne na Googlu. Přednačítají se, aby dojela
       souběžně se stylopisem — jinak si je prohlížeč objedná až ve chvíli,
       kdy ve stylu narazí na @font-face, tedy o jedno kolo později. -->
  <link rel="preload" as="font" type="font/woff2" href="fonts/inter-latin.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="fonts/inter-latin-ext.woff2" crossorigin>
  <link rel="stylesheet" href="css/styles.min.css?${V.css}">
${sMapou ? `  <meta name="pk-leaflet" data-src="vendor/leaflet/leaflet.js?${V.leafletJs}">
  <link rel="stylesheet" href="vendor/leaflet/leaflet.css?${V.leafletCss}">\n` : ''}${jsonld ? '  <script type="application/ld+json">\n  '+jsonld+'\n  </'+'script>\n' : ''}</head>
<body>

<a class="skip-link" href="#obsah">Přeskočit na obsah</a>


<header id="header">
  <div class="wrap">
    <a class="logo" href="index.html" aria-label="Parcelka — domů"><span class="logo-mark" aria-hidden="true"></span><span class="logo-jm">Parcelka</span></a>
    <nav id="nav" aria-label="Hlavní navigace">
      <!-- Pořadí: nejdřív KDO jsem, pak KAM jdu. Účet je samostatný první
           řádek a nese stav přihlášení (doplní ho js/hlavicka.js); hned pod
           ním je hlavní věc celého webu. Dřív byl účet schovaný až čtvrtý ve
           skupině „Moje", a když jsem nahoru posunul celou skupinu, spadlo
           hledání pozemků na páté místo. Obojí bylo špatně. -->
      <a href="muj-inzerat.html" id="nav-ucet"><span class="nav-ucet-t">Můj profil</span><span class="nav-stav" id="nav-stav">Nepřihlášeno</span></a>
      <!-- „Hledat pozemek", ne „Pozemky": podstatné jméno tu neřekne nic. -->
      <a href="index.html#mapa">Hledat pozemek</a>
      <a href="cena-pozemku.html">Ceny pozemků</a>
      <details class="nav-sk"><summary id="nav-sk-ucet">Moje</summary><div class="nav-sk-panel"><a href="zpravy.html" id="nav-zpravy">Zprávy</a><a href="hlidani.html" id="nav-hlidani">Hlídání</a></div></details>
      <a href="kontakt.html">Kontakt</a>
      <a href="pridat.html" class="btn-primary nav-add"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-plus"/></svg>Přidat nemovitost</a>
    </nav>
  </div>
</header>
${crumbNav(crumbs)}`;
}
/* `volby.graf` — načítat js/graf-cen.js. Graf cenové hladiny je jen na
   stránkách okresů a krajů (nese ho prvek `data-graf-cen`), ale skript
   se posílal na všech 105 generovaných stránek: čtrnáct z nich si
   stahovalo 8,6 kB kódu, který na nich nemá co kreslit, a mezi nimi
   zrovna ty nejnavštěvovanější vstupy z vyhledávače podle druhu
   a rozpočtu. Že se ty dvě věci nerozejdou, hlídá
   scripts/test-skripty-na-strance.mjs. */
function footer(volby){
  const graf = !!(volby && volby.graf);
  return `
<footer>
  <div class="wrap foot-bottom">
    <span class="mono">© 2026 Parcelka · data z veřejných zdrojů</span>
    <span class="foot-pravni">
      <a href="ochrana-udaju.html" data-info="soukromi">Zásady soukromí</a>
      <a href="podminky.html" data-info="podminky">Podmínky použití</a>
      <a href="kontakt.html">Kontakt</a>
    </span>
  </div>
</footer>

<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
<!-- MENU, NE FORMULÁŘ. Tady býval js/pridat.js, tedy 73,4 kB logiky
     k přidání pozemku — a to jen proto, že v něm byla obsluha mobilního
     menu. Na téhle stránce žádný takový formulář není. Modul js/menu.js
     má pod 2 kB a dělá to samé (a lépe: zavírá i Escapem a klepnutím
     mimo). Stránky okresů a krajů jsou nejčastější vstup z vyhledávače,
     takže těch 73 kB platil skoro každý návštěvník. -->
<script src="js/menu.js?${V.menu}" defer></script>
<!-- Stav přihlášení v nabídce (jméno v „Můj profil"). Musí být i tady:
     tyhle stránky se generují znovu při každém běhu datového robota,
     takže co není v šabloně, to příští běh smaže — a lidé z vyhledávání
     chodí nejčastěji právě na stránky okresů.

     JS/HLIDANI-LOGIKA.JS SE ODSUD ODEBRALO. Stálo tu kvůli odznaku
     upozornění v nabídce (nepřečtené zprávy, nové pozemky z hlídání) —
     jenže ta funkce je z webu odebraná a odznak nikdo nevyplňuje:
     naměřeno, že #nav-zpravy ani #nav-hlidani neplní žádný skript
     na webu. Zůstalo tedy 11 kB kódu, který se stahoval na 126
     stránkách a nic na nich nedělal — a mezi nimi všechny vstupy
     z vyhledávačů. Že se to nevrátí, hlídá
     scripts/test-skripty-na-strance.mjs. -->
<script src="js/config.js?${V.config}" defer></script>
<script src="js/auth.js?${V.auth}" defer></script>
${graf ? `<script src="js/graf-cen.js?${V.grafCen}" defer></script>
` : ''}<script src="js/offline.js?${V.offline}" defer></script>
<script src="js/mereni.js?${V.mereni}" defer></script>
<script src="js/hlavicka.js?${V.hlavicka}" defer></script>
</body>
</html>
`;
}
/* ŘÁDEK NABÍDKY MÁ PEVNÝ TVAR, AŤ JE TEXT JAKKOLI DLOUHÝ.
   Naměřeno na okrese Benešov: 30 řádků ve DVOU různých výškách (54 px
   devatenáctkrát, 83 px jedenáctkrát) a na mobilu 131 vs. 153 — podle
   toho, jestli se popis vešel za název obce, nebo se zalomil. Oko při
   čtení seznamu hledá rytmus; tenhle žádný neměl.
   A cena, kvůli které sem člověk jde, byla ZAPLETENÁ do věty: ve všech
   30 řádcích byla až druhá tučná hodnota, mezi výměrou a názvem okresu.
   Teď má řádek mřížku s pevnými poli — odznak, místo, cena vpravo,
   podrobnosti pod tím — takže všechny řádky vypadají stejně a ceny
   stojí v jednom sloupci pod sebou.
   `skryjOkres` je pro stránku okresu: „okres Benešov" se tam opakoval
   ve všech 30 řádcích stránky, která se jmenuje Benešov. */
/* `navic` je nepovinný údaj do podrobností — používá ho stránka
   „Co je nového" pro změnu ceny („z 199 000 Kč, −46 %"). Řádek se tím
   nerozbije: je to další kus mezi ostatní, ne nový sloupec. */
/* `jedenDruh` je totéž pro druhovou stránku, co `skryjOkres` pro
   okresní: na stránce „Lesní pozemky" stojí „Prodej lesního pozemku"
   v každém řádku, ačkoli to říká už titulek. Od 27. 10. je to navíc
   delší text (viz jméno nabídky níž) a na 1 200 px se v dvousloupcovém
   výpisu zalomil — naměřeno na pozemky-lesni.html: 5 řádků z 60.
   Zůstane proto jen sloveso („Prodej", „Dražba"), které se mezi řádky
   liší a nese informaci. */
function itemRow(o, skryjOkres, navic, skryjTyp, jedenDruh){
  /* ODZNAK PATŘÍ VÝJIMCE, NE PRAVIDLU. Změřeno: na 48 stránkách bylo
     1 616 odznaků a 1 433 z nich jen opakovalo, co platí o většině
     řádků — v okrese Hodonín 114× „NA PRODEJ" a mezi tím čtyři
     exekuce, které se v tom ztratily. Odznak se proto neukazuje
     u PŘEVAŽUJÍCÍHO typu a zbydou jen ty, které něco říkají: ze 1 616
     jich zůstane 183.
     SKRÝT SE MLČKY SMÍ JEN PRODEJ. Kdyby se na stránce, kde převažují
     dražby, mlčky vynechal odznak u dražeb, znamenal by prázdný
     sloupec „dražba" — a splést si dražbu s prodejem je ta nejdražší
     chyba, kterou tu člověk může udělat. Výjimka je stránka, kde mají
     VŠECHNY řádky týž typ: tam se typ řekne celou větou nad výpisem.
     Rozhoduje o tom typStrankyVypisu() níž. */
  const badge = (skryjTyp && o.type === skryjTyp) ? ''
    : `<span class="okr-badge t-${esc(o.type)}">${esc(TYPE_LABEL[o.type]||o.type)}</span>`;
  /* Státní půda se v řádku říkala DVAKRÁT: v podrobnostech stálo
     „prodej státní půdy (SPÚ, § 12)" a hned vedle odkaz „Nabídka SPÚ ↗".
     Změřeno na 523 řádcích z 2 820, tedy v každém pátém. Zůstává odkaz
     — ten navíc říká, KAM vede. */
  const jeSPU = !o.url && o.type === 'sale' && /SPÚ|státní půd/i.test(o.extra || '');
  /* DVĚ ŘÁDKY, NE JEDNA DLOUHÁ VĚTA.
     Všechno se sypalo do jednoho řádku podrobností a na telefonu z něj
     byly tři: „ostatní plocha · 2 201 m² · inzerát uvádí příjezd ·
     spoluvlastnický podíl 8/230". Karta tím začínala tím nejméně
     důležitým a jméno obce i cena se odsouvaly dolů.
     `bits` je proto jen to, CO to je (druh, výměra, okres) — stojí nad
     jménem obce stejně jako na kartě ve výpisu na úvodní stránce.
     Zbytek (termín dražby, co inzerát uvádí, podíl, odznak ceny) jde
     do `extra` pod cenu, kde má karta výpisu odznaky. */
  const bits = [];
  const extra = [];
  /* TÁŽ SLOVA JAKO NA STRÁNCE ZA ŘÁDKEM. Detail nabídky se od 27. 10.
     jmenuje „Prodej orné půdy 5 482 m²" (předloha: reality.idnes,
     Sreality). Kdyby tady zůstalo holé „Orná půda", četl by člověk
     o téže nabídce dvě různá jména. Skládá to jediná funkce
     v js/cisteni.js, odkud si ji bere i generátor stránek pozemků. */
  /* CO SE PRODÁVÁ. U pozemku to řekne DRUH, u bytu nebo domu jméno
     kategorie — `druh` je u nich prázdný nebo je to nanejvýš druh
     pozemku pod stavbou, takže dokud se podmínka opírala jen o něj,
     neřekl řádek u nepozemkové nabídky vůbec nic. Rozhoduje táž funkce
     jako na stránce nabídky (js/kategorie.js), aby se o jedné nabídce
     nečetla na dvou místech dvě různá jména.
     Zkratka na druhové stránce („Prodej" místo „Prodej orné půdy")
     platí jen pro pozemky: tam je druh v titulku stránky. */
  const coJe = KATEGORIE.nadpisKategorie(o);
  if (coJe) {
    const jmeno = CISTENI.hlavaNabidky(coJe, o.type);
    if (jmeno) bits.push('<b class="okr-druh">' + esc(jmeno) + '</b>');
  } else if(o.druh && o.druh!=='—'){
    const druhVelky = o.druh.charAt(0).toUpperCase() + o.druh.slice(1);
    const jmeno = jedenDruh
      ? CISTENI.akceNabidky(o.type)
      : CISTENI.hlavaNabidky(druhVelky, o.type);
    if (jmeno) bits.push('<b class="okr-druh">' + esc(jmeno) + '</b>');
  }
  /* 24. 12.: výměra už není tučná. Na kartě ve výpisu stojí čísla za
     druhem tlumeně na jeho účaří; tučné by byly druhá váha v jednom
     řádku a nadpis by přestal být poznat. */
  if(o.area) bits.push(fmt(o.area)+'\u00a0m²');
  if(!skryjOkres && o.okres) bits.push('okres '+esc(o.okres));
  /* „inzerát – Bezrealitky" stálo v 29 řádcích z 30 na stránce, kde má
     každý řádek i odkaz „Zdroj ↗" vedoucí na tentýž portál. Jméno
     portálu tedy patří do popisku odkazu, ne doprostřed věty — ušetří
     to jedenadvacet znaků na řádek a odkaz konečně říká, KAM vede.
     U dražeb zůstává `extra` v podrobnostech: nese datum konání, a to
     je termín, ne zdroj. */
  const portal = (o.extra && /^inzerát\s*[–—-]\s*(.+)$/.exec(o.extra.trim()) || [])[1] || '';
  if(o.extra && o.extra!=='—' && !portal && !jeSPU) extra.push(esc(T.zdrojText(o.extra)));
  /* ODPOČET DO DRAŽBY. V řádku stálo „Dražba 12. 10. 2026" a kolik to
     je do dneška, si musel čtenář spočítat sám. Přitom u dražby je
     termín to rozhodující — cena se dá zvážit potřeba, datum ne: kdo
     se dozví o dražbě den po ní, nedozvěděl se nic. Naměřeno na
     dnešních 111 aktuálních dražbách: 6 je do tří dnů, 18 do týdne,
     64 do čtrnácti dnů.
     V mapě i na stránce pozemku se odpočet ukazuje odjakživa
     (js/terminy.js, .opp-cd) — na statických výpisech, kam lidé chodí
     z vyhledávačů, chyběl. Třída je TÁŽ, takže existuje jedna sada
     barev a hlídá ji scripts/test-kontrast.mjs.
     Přesné datum zůstává vedle: statická stránka se generuje čtyřikrát
     denně, takže odpočet může být o pár hodin starý — datum platí
     vždycky a rozhoduje ono. */
  const dniDoTerminu = (o.type === 'drazba' || o.type === 'exekuce') ? T.daysUntil(o.extra) : null;
  if (dniDoTerminu != null && dniDoTerminu >= 0) {
    extra.push(`<span class="opp-cd${T.countdownClass(dniDoTerminu)}">${esc(T.countdownText(dniDoTerminu))}</span>`);
  }
  /* Formulace musí zůstat opatrná: v popisech stojí „na hranici" stejně
     často jako „zavedeno", takže se tvrdí jen to, co inzerát uvádí. */
  if(o.site && o.site.length) extra.push('inzerát uvádí <b>'+esc(o.site.map(k=>VYB.nazev(k).toLowerCase()).join(', '))+'</b>');
  /* Podíl mění, CO se kupuje — bez něj vypadá cena za metr jako trhák. */
  if(o.podil) extra.push('<b>spoluvlastnický podíl'+(o.zlomek?' '+esc(o.zlomek):'')+'</b>');
  const oc = odznakCeny(o);
  if (oc) extra.push(oc);
  if (navic) extra.push(navic);
  /* Odkaz ven se musel poznat až po klepnutí. Šipka „→" vypadá jako
     „další stránka", ne jako „odcházíš z webu" — a kdo poslouchá čtečku
     obrazovky, nepozná ani to. Proto šikmá šipka, doména v popisku
     a věta pro odečítač. */
  let src = '';
  /* Státní půda (SPÚ, § 12) nemá stránku pro jednotlivou parcelu — prodává se
     přes veřejnou nabídku, kam se podává žádost. V aplikaci na ni vede tlačítko
     „Nabídka SPÚ"; na krajských stránkách tu donedávna nebyl odkaz ŽÁDNÝ, takže
     u dvou set nabídek se nedalo dohledat, odkud jsou. Tentýž odkaz jako
     v aplikaci (js/main.js, SPU_OFFERS). */
  if (jeSPU) {
    src = `<a class="okr-src" href="https://spu.gov.cz/nabidky/prehled-cela-cr" target="_blank" rel="noopener nofollow"` +
      ` title="Otevře se v novém okně na spu.gov.cz">Nabídka SPÚ` +
      `<span class="ext-ikona" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-odkaz-ven"/></svg></span>` +
      `<span class="visually-hidden"> — spu.gov.cz, otevře se v novém okně</span></a>`;
  } else if (o.url && /^https?:\/\//.test(o.url)) {
    let domena = '';
    try { domena = new URL(o.url).hostname.replace(/^www\./, ''); } catch { /* ok */ }
    src = `<a class="okr-src" href="${attr(o.url)}" target="_blank" rel="noopener nofollow"` +
      ` title="Otevře se v novém okně na ${attr(domena)}">${esc(portal || 'Zdroj')}` +
      `<span class="ext-ikona" aria-hidden="true"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-odkaz-ven"/></svg></span>` +
      `<span class="visually-hidden"> — ${esc(domena)}, otevře se v novém okně</span></a>`;
  }
  /* NÁZEV OBCE VEDE NA VLASTNÍ STRÁNKU POZEMKU.
     Dřív byl jediný odkaz v řádku ten na zdroj — tedy pryč z webu. Na
     okresní a krajské stránky přitom lidé chodí z vyhledávačů a je to
     první, co z webu uvidí: jediné, co se dalo udělat, bylo odejít na
     bezrealitky.cz. Naměřeno: 2 164 řádků na 91 stránkách a ani jeden
     odkaz dovnitř; z 1 995 vygenerovaných stránek pozemků na žádnou
     neodkazovalo nic než sitemap.
     Odkazuje se na vygenerovaný soubor, ne na pozemek.html?p=… — právě
     ten soubor je u pozemku kanonický, takže odkaz míří tam, kam
     posíláme i vyhledávače. Když soubor není (nabídka bez souřadnic
     nebo bez obce stránku nedostane), zbude prostý text jako dřív;
     mrtvý odkaz je horší než žádný. */
  /* Cena za metr se dopočítá jen tam, kde dává smysl: bez výměry nebo
     bez ceny by to byla vymyšlená čísla. Zaokrouhluje se na celé koruny
     — desetiny u ceny za metr nikdo nečte. */
  const zmHodnota = (o.price && o.area) ? zaMetrPoctive(o) : null;
  const zaMetr = zmHodnota == null ? 0 : Math.round(zmHodnota);
  /* U podílu se k číslu dopíše, proč je takové — tutéž větu má mapa
     i stránka pozemku (js/ceny.js). */
  const zmPopis = CENY.zaMetrPopis ? CENY.zaMetrPopis(o) : '';
  /* CO TO ČÍSLO VLASTNĚ JE. U prodeje je to cena nabídková, u dražby
     vyvolávací (přihazuje se od ní) a u exekuce uváděná odhadní. Stránka
     pozemku to nad číslem píše celým slovem (js/ceny.js, `coJe`);
     okresní stránka tiskla jen číslo a slovo „vyvolávací" se na ní
     neobjevilo ani jednou — a je to ta stránka, na kterou lidé chodí
     z vyhledávačů. Vizuální řádek se nemění (`.okr-cena` má
     `white-space:nowrap`, delší text by se na mobilu neměl kam zlomit),
     tohle je popisek: vezme ho odečítač obrazovky i myš. */
  const coJeCena = o.type === 'drazba'
    ? 'Vyvolávací cena — od ní se v dražbě přihazuje, konečná cena bývá vyšší.'
    : (o.type === 'exekuce' ? 'Cena uváděná v nabídce exekutora, ne cena nabídková.' : '');
  const cena = o.price
    ? `<span class="okr-cena"${coJeCena ? ` title="${attr(coJeCena)}"` : ''}><b>${fmt(o.price)} Kč</b>` +
      (zaMetr ? `<span class="okr-zametr"${zmPopis ? ` title="${attr(zmPopis)}"` : ''}>${fmt(zaMetr)} Kč/m²</span>` : '') + `</span>`
    : `<span class="okr-cena okr-bezceny">cena neuvedena</span>`;
  const strankaPozemku = STRANKY.get(klicNabidky(o));
  const misto = strankaPozemku
    ? `<a class="okr-place" href="${attr(strankaPozemku.soubor)}"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>${esc(o.place)}` +
      `<span class="visually-hidden"> — detail pozemku</span></a>`
    : `<span class="okr-place"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-spendlik"/></svg>${esc(o.place)}</span>`;
  /* NÁHLED: JEDNA DLAŽDICE LETECKÉHO SNÍMKU, ODLOŽENĚ.
     Dokud to byl holý řádek textu, vypadal výpis jako rejstřík —
     a přitom je to ta stránka, na kterou lidé chodí z vyhledávačů
     a kde se rozhodují, na co kliknou. Velké realitní weby mají
     v seznamu obrázek, a u pozemku je jediný poctivý obrázek letecký
     snímek jeho okolí.
     `loading="lazy"` a pevné rozměry: stahuje se, až když se řádek
     blíží obrazovce, a místo si drží dopředu, takže se stránka pod
     prstem nepřeskládá. Špendlík sedí tam, kde pozemek v dlaždici
     doopravdy je (viz PK_SNIMEK.nahled).
     Není to odkaz: na celý řádek už jeden vede (`.okr-place::after`
     přes celou plochu), a druhý odkaz na totéž místo by klávesnici
     i odečítači přidal krok navíc. */
  const n = SNIMEK.nahled(o);
  /* ODZNAK LEŽÍ UVNITŘ SNÍMKU, ne vedle něj: je to týž odznak, jaký má
     karta na mapě. Snímek proto NENÍ `aria-hidden` — odečítač by s ním
     spolkl i slovo „Dražba", a to je údaj, ne ozdoba. Nečte se z něj
     nic jiného: obrázek má prázdný `alt` a špendlík je skrytý. */
  /* FOTKA INZERÁTU MÁ PŘEDNOST PŘED LETECKÝM SNÍMKEM. Snímek okolí je
     poctivý, ale u domu nebo bytu neřekne nic — a fotku teď u 81 %
     nabídek máme (§470). Špendlík se u fotky nekreslí: na fotce dvora
     by ukazoval do prázdna. */
  const fotoInz = FOTKA.url(o);
  const foto = fotoInz
    ? `<span class="okr-foto">`
      + `<img src="${attr(fotoInz)}" width="256" height="256" loading="lazy" decoding="async" alt="">`
      + `${badge}</span>`
    : (n
      ? `<span class="okr-foto">`
        + `<img src="${attr(n.url)}" width="256" height="256" loading="lazy" decoding="async" alt="">`
        + `<i class="okr-pin" aria-hidden="true" style="left:${(n.ox / 256 * 100).toFixed(1)}%;top:${(n.oy / 256 * 100).toFixed(1)}%"></i>`
        + `${badge}</span>`
      : `<span class="okr-foto okr-foto-bez">${badge}</span>`);
  /* ODDĚLOVAČ DRŽÍ S TÍM, CO PO NĚM NÁSLEDUJE. Na širokém displeji se
     řádek „Prodej ostatní plochy · 2 201 m²" lámal za tečkou a na
     prvním řádku zůstala viset samotná tečka. Mezera před tečkou je
     proto obyčejná (tam se lámat smí) a za tečkou pevná; pevná je
     i mezera před „m²".
     FAKTA MAJÍ VLASTNÍ OBAL. Nadpis (druh) se zalomit smí — je to
     nadpis a na kartě nabídky se láme taky. Čísla za ním se lámat
     nesmějí, protože z „2 201" a „m²" na dvou řádcích je nečitelná
     drť. Obal `.okr-fakta` je drží pohromadě a měří se na něm
     (scripts/test-seznam-nabidek.mjs). */
  return `      <div class="okr-item">
        ${foto}
        ${misto}
        ${cena}
        <span class="okr-meta">${bits.length > 1
          ? bits[0] + ' <span class="okr-fakta">\u00b7\u00a0' + bits.slice(1).join(' \u00b7\u00a0') + '</span>'
          : bits.join('')}</span>
        ${extra.length ? `<span class="okr-extra">${extra.join(' · ')}</span>` : ''}
        ${src}
      </div>`;
}

/* Jeden typ na celou stránku? Počítá se z ŘÁDKŮ, KTERÉ JSOU VIDĚT,
   ne z celého seznamu: odznak je popisek toho, co má člověk před očima.
   Když se typ skryje, musí se říct jednou nad výpisem — jinak by
   stránka o nabídkách zamlčela, jestli jsou na prodej, nebo v dražbě. */
function jedinyTyp(list) {
  const t = new Set((list || []).map((o) => o.type));
  return t.size === 1 ? [...t][0] : '';
}
const TYP_VETOU = { sale: 'na prodej', drazba: 've veřejné dražbě',
  exekuce: 'v exekuční dražbě', obec: 'záměry obcí', majitel: 'přímo od majitelů' };
function vetaOTypu(typ) {
  if (!typ) return '';
  return `Všechny nabídky v tomhle výpisu jsou <b>${esc(TYP_VETOU[typ] || (TYPE_LABEL[typ] || typ).toLowerCase())}</b>.`;
}
/* Co se ve výpisu smí vynechat z odznaků a co se za to musí říct.
   Vrací { skryt, veta } — `skryt` je typ, u kterého se odznak
   neukazuje (prázdné = ukazují se všechny), `veta` jde nad výpis.
   Počítá se ze ŘÁDKŮ, KTERÉ JSOU VIDĚT: odznak je popisek toho, co má
   člověk před očima, ne celého okresu. */
function typStrankyVypisu(list) {
  const pocty = {};
  for (const o of list || []) pocty[o.type] = (pocty[o.type] || 0) + 1;
  const typy = Object.keys(pocty);
  if (!typy.length) return { skryt: '', veta: '' };
  if (typy.length === 1) return { skryt: typy[0], veta: vetaOTypu(typy[0]) };
  const hlavni = typy.sort((a, b) => pocty[b] - pocty[a])[0];
  /* Mlčky se smí vynechat jen „na prodej" — viz itemRow. */
  if (hlavni !== 'sale') return { skryt: '', veta: '' };
  return { skryt: 'sale',
    /* „U ŘÁDKU" UŽ NENÍ PRAVDA. Výpis na okresních a krajských
       stránkách jsou od přestavby KARTY (snímek, plocha, obrys) — na
       telefonu pod sebou, na širokém okně na šířku. Věta zůstala ze
       staré podoby a stála na 59 stránkách. „U nabídky" platí v obou. */
    veta: 'Není-li u nabídky uvedeno jinak, je <b>na prodej</b>.' };
}

/* STŘEDY OKRESŮ — pro odkazy „Pozemky v okolí".
   Dřív se do nich vybíraly okresy TÉHOŽ KRAJE seřazené podle počtu
   nabídek. Kraj ale není okolí: naměřeno na 372 takových odkazech, že
   95 z nich (26 %) vedlo přes šedesát kilometrů, devadesátý percentil
   byl 73 km a nejdál mířil Kutná Hora → Rakovník, 111 km. Komu
   v jeho okrese nic nesedlo, dostal nabídku z druhého konce kraje.
   A naopak: okres za hranicí kraje se nenabídl, i když ležel blíž —
   Benešovu chyběl Pelhřimov, Kutné Hoře Havlíčkův Brod.

   Teď rozhoduje vzdálenost středů okresů. Výsledek: medián 38 km
   místo 42, devadesátý percentil 52 místo 73, nejdál 76 místo 111
   a přes šedesát kilometrů vede 20 odkazů místo 95.

   POČÍTÁ SE Z HRANIC, KTERÉ UŽ WEB MÁ (data/okresy-hranice.json, tytéž,
   ze kterých se dělá mapa). Střed je plošně vážené těžiště největšího
   prstence — ne průměr vrcholů, ten by táhlo tam, kde je hranice
   členitější. Vzdálenost se u odkazu PÍŠE, takže si ji čtenář může
   ověřit; tvrdit „v okolí" bez čísla by bylo jen slovo.

   Sousedství přes společnou hranici by bylo přesnější, ale nepoužívám
   ho: v těch datech vyšlo 189 dvojic a jedna z nich (Cheb –
   Plzeň-sever, 25 společných vrcholů) mi proti mapě nesedí. Dokud to
   nemám z druhého zdroje, radši počítám vzdálenost, která je pouhá
   aritmetika. */
function stredyOkresu() {
  let g;
  try { g = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'okresy-hranice.json'), 'utf8')); }
  catch (e) { return {}; }
  const tezisteRingu = (r) => {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
    }
    a *= 0.5;
    return a ? { lng: cx / (6 * a), lat: cy / (6 * a), plocha: Math.abs(a) } : null;
  };
  const ven = {};
  for (const [jmeno, geo] of Object.entries(g)) {
    if (!geo || !geo.coordinates) continue;
    const prsteny = geo.type === 'Polygon' ? [geo.coordinates[0]] : geo.coordinates.map((x) => x[0]);
    let nej = null;
    for (const r of prsteny) {
      const t = tezisteRingu(r);
      if (t && (!nej || t.plocha > nej.plocha)) nej = t;
    }
    if (nej) ven[jmeno] = { lat: nej.lat, lng: nej.lng };
  }
  return ven;
}
const STREDY = stredyOkresu();
/* Vzdušná čára se NEPÍŠE ZNOVU — půjčuje se z scripts/srovnatelne.mjs,
   kde ji počítá srovnávání pozemků. Dvě kopie haversinu by se nerozešly
   ve vzorci, ale v tom, co dělají s chybějící souřadnicí; a tahle
   funkce rozhoduje o tom, co web nazve „okolím". */
const kmMeziStredy = kmMezi;
/* Nejbližší okresy, které mají vlastní stránku. Bez středu (chybějící
   hranice) se vrátí prázdno — mrtvý odkaz je horší než žádný oddíl. */
function okresyVOkoli(okres, kolik = 6) {
  if (!STREDY[okres]) return [];
  return eligibleOkres
    .filter((x) => x !== okres && STREDY[x])
    .map((x) => ({ okres: x, km: kmMeziStredy(STREDY[okres], STREDY[x]) }))
    .sort((a, b) => a.km - b.km || a.okres.localeCompare(b.okres, 'cs'))
    .slice(0, kolik);
}

const okresPages = [];
const krajPages = [];

// ---------- OKRES ----------
for(const okres of eligibleOkres){
  const list = byOkres[okres].slice();
  const kraj = OKRES_KRAJ[okres] || '';
  const file = okresFile(okres);
  const count = list.length;
  const byType={}; for(const o of list) byType[o.type]=(byType[o.type]||0)+1;
  const typeParts = rozpadDruhu(byType);
  const priced = list.filter(o=>o.price>0).map(o=>o.price).sort((a,b)=>a-b);
  const minP=priced[0], maxP=priced[priced.length-1];
  list.sort((a,b)=>(a.price||1e15)-(b.price||1e15));
  const dispK = (KRAJ_META[kraj]||{}).disp || (kraj+' kraj');

  // Volbu slova i mez 60 znaků drží titulekMnoziny() a titulekSDodatkem().
  const slovoT = titulekMnoziny(list);
  const title = titulekSDodatkem(`${slovoT} okres ${okres}`, 'prodej a dražby');
  const desc = popisSCenami(
    `${count} ${pluralNabidky(count, list)} v okrese ${okres} na jedné mapě — prodeje, dražby i exekuce z veřejných zdrojů.`,
    list, 'Ceny');
  const jsonld = {"@context":"https://schema.org","@type":"CollectionPage","name":`${slovoT} v okrese ${okres}`,"inLanguage":"cs","description":`Nabídky ${druhyPadMnoziny(list)} v okrese ${okres} — prodeje, dražby a exekuce z veřejných zdrojů.`,"mainEntityOfPage":`https://www.parcelaka.cz/${file}`,"publisher":{"@type":"Organization","name":"Parcelka"},"mainEntity":seznamNabidek(list, count)};
  /* KOLIK Z TOHO JSOU SPOLUVLASTNICKÉ PODÍLY. Je to čtvrtina celé
     nabídky webu (531 z 2 019) a u podílu je v inzerátu výměra CELÉ
     parcely, ale cena jen za ten zlomek — cena za metr proto vychází
     nízko z podstaty věci, ne proto, že je nabídka výhodná. U jednotlivé
     nabídky to web říká, u okresu to nikde nestálo, přitom právě tady si
     člověk prohlíží ceny vedle sebe a ty podíly mu je sráží. */
  const podilu = list.filter((o)=>o.podil).length;
  /* KOLIK Z NICH MÁ VÝMĚRU CELÉ PARCELY. Věta pod tím dřív tvrdila, že
     u podílu je „v inzerátu výměra celé parcely" — a to u většiny z nich
     není pravda: robot umí z textu dokázat, že uložená výměra je už ta
     podílová (`vymera_podilu`), a v datech to platí u 400 z 507 podílů.
     Souhrn se tedy nedá napsat jednou větou za všechny; rozdělí se. */
  const podiluCele = list.filter((o)=>o.podil && !o.vymera_podilu).length;
  /* PODLE OBCE. Okres má i přes třicet nabídek v jednom dlouhém sloupci.
     Kdo hledá pozemek u konkrétní vsi, musí ho projít celý — a přitom
     se nabídky kupí: v okrese Litoměřice je patnáct z nich v jedné obci.
     Obce s aspoň dvěma nabídkami proto stojí nahoře jako rozcestník do
     mapy. Jedna nabídka vlastní řádek nedostane: byl by z toho druhý
     seznam všeho. V dotazu je i okres, protože stejných názvů obcí je
     v republice spousta a bez něj by mapa ukázala Bystřici ze čtyř
     okresů — číslo u odkazu by pak neplatilo. */
  const poObci = {};
  for (const o of list) if (o.place) poObci[o.place] = (poObci[o.place] || 0) + 1;
  const obceVic = Object.keys(poObci)
    .filter((m)=>poObci[m] >= 2 && m !== okres)
    .sort((a,b)=>poObci[b]-poObci[a] || a.localeCompare(b,'cs'));
  /* ČÍSLO U ODKAZU MUSÍ SEDĚT S TÍM, CO MAPA UKÁŽE — a proto odkaz nevede
     na hledání textu (?q=), ale na PŘESNÉ místo (?obec=&okres=). Hledání
     textem jde po začátcích slov, takže „Brno" ukáže i Brno-venkov a cizí
     obce, které tím slovem začínají: u sedmi obcí z 345 by odkaz slíbil
     jedno číslo a mapa ukázala jiné, u Brna 17 proti 39. Přesné místo
     srovnává celý název obce i okresu, takže se číslo rozejít nemůže;
     hlídá to scripts/test-okres-stranka.mjs. */
  const obecLinks = obceVic.slice(0,12).map((m)=>
    `<a href="index.html?obec=${encodeURIComponent(m)}&amp;okres=${encodeURIComponent(okres)}#mapa">${esc(m)} <span>${poObci[m]}</span></a>`).join('');
  const tS = typStrankyVypisu(list);
  const rows = vypisSeZkracenim(list.map((o)=>itemRow(o, true, null, tS.skryt)), ROZBALENO_V_OKRESE);
  /* ODKAZ NA MAPU VEDE NA OKRES, NE NA KRAJ. Do 7. 11. tu stálo
     `?kraj=<kraj>`: nápis sliboval „Otevřít okres Benešov na mapě"
     a mapa otevřela celý Středočeský kraj — naměřeno 405 nemovitostí
     proti 35, které tatáž stránka hlásí nahoře. Okres umí úvodní
     stránka zúžit přes `?okres=` (viz openFromUrl v js/main.js);
     hlídá to scripts/test-okres-na-mape.mjs. */
  const okresLink = `index.html?okres=${encodeURIComponent(okres)}#mapa`;
  const siblings = okresyVOkoli(okres, 6);
  const sibLinks = siblings.map(({ okres: x, km }) =>
    `<a href="${okresFile(x)}">${esc(x)} <span>${Math.round(km)} km · ${byOkres[x].length}</span></a>`).join('');
  const krajBack = hasKrajPage.has(kraj) ? `<a href="${krajFile(kraj)}">Celý ${esc(dispK)} →</a>` : `<a href="pozemky-podle-okresu.html">Všechny okresy →</a>`;
  const crumbs = [
    {name:'Pozemky', href:'index.html', abs:SITE},
    {name:'Pozemky podle okresů', href:'pozemky-podle-okresu.html', abs:SITE+'pozemky-podle-okresu.html'},
  ];
  if(hasKrajPage.has(kraj)) crumbs.push({name:dispK, href:krajFile(kraj), abs:SITE+krajFile(kraj)});
  crumbs.push({name:'Okres '+okres, abs:SITE+file});

  const html = head(title,desc,file,jsonld,crumbs,`okres-${slug(okres)}.png`,kanalKraje(kraj),kanalNazevKraje(kraj)) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Okres ${esc(okres)}${kraj?' · '+esc(dispK):''}</div>
      <h1>${nadpisMnoziny(list)} v okrese ${esc(okres)}.</h1>
      ${hlavickaCisla([
        [count, pluralNabidky(count, list)],
        ...(Object.keys(byType).length > 1 && byType.sale ? [[byType.sale, 'na prodej']] : []),
        ...(Object.keys(byType).length > 1 && byType.drazba ? [[byType.drazba, sklon(byType.drazba,'dražba','dražby','dražeb')]] : []),
        ...(Object.keys(byType).length > 1 && byType.exekuce ? [[byType.exekuce, sklon(byType.exekuce,'exekuce','exekuce','exekucí')]] : []),
        ...(Object.keys(byType).length > 1 && byType.obec ? [[byType.obec, sklon(byType.obec,'záměr obce','záměry obcí','záměrů obcí')]] : []),
        ...(minP ? [[fmt(minP) + '–' + fmt(maxP && maxP !== minP ? maxP : minP) + ' Kč', 'rozpětí cen']] : []),
      ])}
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

      <!-- Rozpad podle druhu se vypisuje, JEN když je co rozpadat. V okrese
           Kolín je všech 28 nabídek na prodej, takže vedle sebe stály dvě
           dlaždice s týmž číslem: „28 pozemků" a „28 na prodej". Druhá
           neříkala nic, co by v té první nebylo — a v podnadpisu nad tím
           stojí „28× na prodej" ještě jednou. -->

      <!-- CESTA VEN STOJÍ NAD VÝPISEM, i když výklad šel pod něj.
           Hlídá to scripts/test-cesta-ven.mjs a má pravdu: kdo sjede
           k nabídkám a zjistí, že v okrese nic pro něj není, musí mít
           kam jít — a na velkém okrese je „pod výpisem" o čtyřicet
           tisíc znaků dál. Velká pozvánka na mapu zůstává pod výpisem,
           tohle je její jednořádková předzvěst. -->
      <p class="okr-more"><a href="${okresLink}">Otevřít okres ${esc(okres)} na mapě →</a> · <a class="acx-vse" href="index.html#mapa">nebo celá ČR</a></p>

      <!-- NABÍDKY HNED, VÝKLAD AŽ ZA NIMI.
           Pořadí tu bylo obrácené a dalo se to změřit: na telefonu 390 px
           začínala první nabídka až na 1 870 px, tedy po dvou a půl
           obrazovkách statistik, ceníkového odstavce, grafu a pozvánky na
           mapu. Člověk z vyhledávače přitom hledá pozemky v okrese, ne
           výklad o okrese. Velké zahraniční weby (Rightmove, Zillow,
           Idealista) mají na stránce kraje či města vždycky nejdřív
           výpis a text pod ním — a vyhledávačům to nevadí, obsah na
           stránce zůstává celý, jen se čte v pořadí, v jakém ho chce
           člověk. -->
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Nabídky v okrese ${esc(okres)}</h2>
          <!-- NAD VÝPISEM JEN TO, CO MĚNÍ ČTENÍ ŘÁDKŮ. Stál tu odstavec
               na šest řádků (naměřeno 230 px na telefonu): řazení, výchozí
               typ A celá věta o tom, odkud data jsou a že je třeba je
               ověřit. Reality.idnes i Sreality mají nad výpisem jediný
               řádek; výhrada o zdrojích patří pod výpis, kde ji čte ten,
               koho nabídka zaujala. Rozděleno: tady zůstává řazení
               a výchozí typ, výhrada je v .okr-vyhrada za výpisem. -->
          <p class="rules-note">Seřazeno od nejnižší ceny.${tS.veta ? ' ' + tS.veta : ''}</p>
${razitkoCerstvosti}
          <div class="okr-list">
${rows}
          </div>
          <p class="okr-vyhrada">Data pocházejí z&nbsp;veřejných zdrojů (inzertní portály, evidence dražeb, státní pozemkový úřad) a&nbsp;mohou se v&nbsp;čase měnit — aktuální stav vždy ověřte u&nbsp;zdroje a&nbsp;v&nbsp;katastru nemovitostí.</p>
        </div>
      </div>

${priceLine(priceStats(list)) ? `      <p class="okr-more okr-mezi">${priceLine(priceStats(list))} — <a href="cena-pozemku.html">ceny pozemků v ČR</a></p>` : ''}
${/* Graf vývoje hladiny. Vykreslí se JEN tehdy, když pro okres existuje
      dost klidná řada (js/graf-cen.js) — jinak zůstane prázdné místo bez
      rámečku. Data si skript stáhne sám, až se k němu někdo doroluje. */''}
      <div data-graf-cen data-uroven="okres" data-nazev="${esc(okres)}" data-kde="${osaz('v okrese ' + esc(okres))}"></div>
${podilu ? `      <p class="okr-more okr-tesne">Z toho ${sklon(podilu,'je','jsou','je')} <b>${podilu}</b> ${sklon(podilu,'spoluvlastnický podíl','spoluvlastnické podíly','spoluvlastnických podílů')} — kupuje se zlomek pozemku a rozhoduje se o něm společně s dalšími vlastníky.${podiluCele ? ` U ${podiluCele === 1 ? 'jednoho z nich' : (podiluCele === podilu ? 'všech' : `<b>${podiluCele}</b> z nich`)} je v inzerátu výměra celé parcely, takže ${podiluCele === 1 ? 'jeho' : 'jejich'} cena za metr vychází nízko sama od sebe.` : ' Výměra u nich odpovídá tomu, co kupující dostane.'} <a href="list-vlastnictvi-katastr.html">Jak podíl poznat v katastru</a>.</p>` : ''}

      <div class="add-cross">
        <div class="acx-copy">
          <h2>Prohlédněte si okres ${esc(okres)} na mapě</h2>
          <p>Interaktivní mapa s filtrováním podle ceny, výměry i druhu pozemku — a odkazy do katastru na ověření.</p>
        </div>
        <div class="acx-akce">
          <a href="${okresLink}" class="btn-primary btn-glow">Otevřít na mapě<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
        <a href="index.html#mapa" class="acx-vse">nebo celá ČR</a>
        </div>
      </div>

${obecLinks ? `
      <div class="add-card">
        <div class="rules-sect">
          <h2>Kde je v okrese ${esc(okres)} nabídek nejvíc</h2>
          <p class="rules-note">Obce, kde evidujeme víc než jednu nabídku. Odkaz otevře mapu rovnou na té obci.</p>
          <div class="okr-index-grid">
            ${obecLinks}
          </div>
        </div>
      </div>` : ''}
${sibLinks ? `
      <div class="add-card">
        <div class="rules-sect">
          <!-- NADPIS ŘÍKÁ, CO POD NÍM JE. Stálo tu „Pozemky v okolí",
               jenže pod ním nejsou pozemky — jsou to sousední OKRESY
               (věta hned pod nadpisem to i přiznává). Majitel 9. 11.:
               „nápisy, které nedávají smysl v tomhle stádiu webu." -->
          <h2>Okresy v okolí</h2>
          <p class="rules-note">Nejbližší okresy, které tu mají vlastní stránku — vzdušnou čarou mezi středy okresů, za ní počet nabídek. Hranice kraje v tom nerozhoduje: když je za ní blíž, patří sem.</p>
          <div class="okr-index-grid">
            ${sibLinks}
          </div>
          <p class="okr-more">${krajBack}</p>
        </div>
      </div>` : ''}

      <!-- ODBĚR KANÁLEM. Čtrnáct krajských kanálů se obnovuje čtyřikrát
           denně a odkazovala na ně jediná stránka (data.html), takže je
           nikdo nenašel. Tady stojí u výpisu, kde to má smysl: kdo si
           okres prochází, ten se sem vrací. -->
      <p class="okr-more okr-mezi">Nechcete se sem vracet a koukat?
        <a href="${kanalKraje(kraj)}">Nové pozemky ${CENY.kdeText('kraj', kraj)} odebírejte kanálem</a>
        — bez účtu a bez e-mailu. Nebo se podívejte, <a href="nove-pozemky.html">co je na trhu nového</a>.</p>

      <p class="okr-more okr-mezi">Nevíte, kde hledat? <a href="na-co-mam-pozemek.html">Zadejte rozpočet</a> a uvidíte, ve kterých okresech se za něj dnes dá koupit.</p>
      <p class="okr-more okr-dal">Než koupíte, projděte si <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a> a <a href="list-vlastnictvi-katastr.html">jak číst list vlastnictví</a>.</p>

    </div>
  </section>

</main>
` + footer({ graf: true });   // graf cenové hladiny je jen tady
  write(file, html);
  okresPages.push({okres,kraj,file,count});
}

// ---------- KRAJ ----------
for(const kraj of eligibleKraj){
  const meta = KRAJ_META[kraj];
  const list = byKraj[kraj].slice();
  const file = krajFile(kraj);
  const count = list.length;
  const byType={}; for(const o of list) byType[o.type]=(byType[o.type]||0)+1;
  const typeParts = rozpadDruhu(byType);
  const priced=list.filter(o=>o.price>0).map(o=>o.price).sort((a,b)=>a-b);
  const minP=priced[0], maxP=priced[priced.length-1];
  const okresList = Object.keys(byOkres).filter(ok=>OKRES_KRAJ[ok]===kraj).sort((a,b)=>byOkres[b].length-byOkres[a].length);
  const okresGrid = okresList.map(ok=>{
    const c=byOkres[ok].length;
    return hasOkresPage.has(ok)
      ? `<a href="${okresFile(ok)}">${esc(ok)} <span>${c} ${pluralNabidky(c, byOkres[ok])}</span></a>`
      : `<a href="index.html?okres=${encodeURIComponent(ok)}#mapa">${esc(ok)} <span>${c} ${pluralNabidky(c, byOkres[ok])}</span></a>`;
  }).join('\n            ');
  list.sort((a,b)=>(a.price||1e15)-(b.price||1e15));
  /* NALEZENO: tady stálo `.map(itemRow)`. map předává jako druhý
     argument POŘADÍ, a druhý argument itemRow je `skryjOkres` — takže
     u prvního řádku (0 = nepravda) se okres ukázal a u všech dalších
     se schoval. Na krajské stránce, kde je okres to hlavní rozlišení,
     ho tedy mělo 1 z 12 řádků; na celostátní stránce dražeb 1 z 84.
     Nespadlo nic, jen tam ten údaj nebyl. */
  const vypsane = list.slice(0, 12);
  const tS = typStrankyVypisu(vypsane);
  const rows = vypsane.map((o) => itemRow(o, false, null, tS.skryt)).join('\n');

  const slovoT = titulekMnoziny(list);
  const title = titulekSDodatkem(`${slovoT} ${meta.disp}`, 'prodej a dražby');
  const desc = popisSCenami(
    `${slovoT} ${meta.loc} na jedné mapě — ${count} ${pluralNabidky(count, list)} z veřejných zdrojů: prodeje, dražby i exekuce.`,
    list, 'Ceny');
  const jsonld = {"@context":"https://schema.org","@type":"CollectionPage","name":`${slovoT} ${meta.disp}`,"inLanguage":"cs","description":`Nabídky ${druhyPadMnoziny(list)} ${meta.loc} — prodeje, dražby a exekuce z veřejných zdrojů.`,"mainEntityOfPage":`https://www.parcelaka.cz/${file}`,"publisher":{"@type":"Organization","name":"Parcelka"},"mainEntity":seznamNabidek(list, list.length)};
  const crumbs = [
    {name:'Pozemky', href:'index.html', abs:SITE},
    {name:'Pozemky podle okresů', href:'pozemky-podle-okresu.html', abs:SITE+'pozemky-podle-okresu.html'},
    {name:meta.disp, abs:SITE+file},
  ];

  /* PRAHA JE KRAJ I OKRES NARÁZ — a web z toho dělal dvě stránky.
     Nahlášeno z průchodu webem a změřeno: `pozemky-praha-kraj.html`
     a `pozemky-okres-praha.html` popisují TOTÉŽ území, obě píšou
     „Aktuálně evidujeme 23 pozemků v Praze" a obě se prohlašovaly za
     kanonické (každá sama sebou). Těch dvanáct nabídek, které vypisuje
     krajská stránka, je navíc podmnožinou těch 23 na okresní.

     Pro vyhledávač jsou to dvě stránky o jedné věci, které si berou
     váhu navzájem. Krajská stránka proto ukazuje jako kanonickou tu
     OKRESNÍ — ta nese všech 23 nabídek, kdežto krajská je rozcestník
     na jediný okres (sama na sebe). Člověku zůstane obojí: krajská
     stránka funguje dál, jen se o pozici v hledání nehádá se svým
     dvojčetem.

     Pravidlo je obecné, ne „když Praha": platí pro kterýkoli kraj,
     který má jediný okres téhož jména. Jiný takový dnes není, ale
     kdyby přišel, chová se stejně. */
  const jedinyOkresTehozJmena = okresList.length === 1 && okresList[0] === kraj && hasOkresPage.has(kraj);
  const kanon = jedinyOkresTehozJmena ? okresFile(kraj) : file;
  const html = head(title,desc,kanon,jsonld,crumbs,`kraj-${slug(kraj)}.png`,kanalKraje(kraj),kanalNazevKraje(kraj)) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>${esc(meta.disp)}</div>
      <h1>${nadpisMnoziny(list)} ${esc(meta.loc)}.</h1>
      ${hlavickaCisla([
        [count, pluralNabidky(count, list)],
        [okresList.length, sklon(okresList.length,'okres','okresy','okresů')],
        ...(byType.drazba ? [[byType.drazba, sklon(byType.drazba,'dražba','dražby','dražeb')]] : []),
        ...(byType.exekuce ? [[byType.exekuce, sklon(byType.exekuce,'exekuce','exekuce','exekucí')]] : []),
        ...(minP ? [[fmt(minP) + '–' + fmt(maxP && maxP !== minP ? maxP : minP) + ' Kč', 'rozpětí cen']] : []),
      ])}
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">


      <p class="okr-more"><a href="index.html?kraj=${encodeURIComponent(meta.mapName)}#mapa">Otevřít ${esc(meta.disp)} na mapě →</a> · <a class="acx-vse" href="index.html#mapa">nebo celá ČR</a></p>

      <!-- NABÍDKY HNED, VÝKLAD AŽ ZA NIMI — totéž jako na stránce okresu
           (důvod s čísly stojí tam). Na kraji jde výpis před rozcestník
           okresů: kdo přijde z vyhledávače na „pozemky ve Středočeském
           kraji", chce vidět pozemky, ne nejdřív volit okres. -->
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Nejlevnější ${mnozneCislo(vypsane)} ${esc(meta.loc)}</h2>
          <p class="rules-note">Ukázka nejnižších cen napříč krajem.${tS.veta ? ' ' + tS.veta : ''}</p>
${razitkoCerstvosti}
          <div class="okr-list">
${rows}
          </div>
        </div>
      </div>

      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Vyberte okres</h2>
          <div class="okr-index-grid">
            ${okresGrid}
          </div>
        </div>
      </div>

${priceLine(priceByKraj[kraj]||{}) ? `      <p class="okr-more okr-mezi">${priceLine(priceByKraj[kraj]||{})} — <a href="cena-pozemku.html">ceny pozemků v ČR</a></p>` : ''}
      <div data-graf-cen data-uroven="kraj" data-nazev="${esc(kraj)}" data-kde="${osaz(esc(meta.kde || ('v kraji ' + kraj)))}"></div>

      <div class="add-cross">
        <div class="acx-copy">
          <h2>Otevřít ${esc(meta.disp)} na mapě</h2>
          <p>Celý kraj na interaktivní mapě — filtrujte podle ceny, výměry i druhu pozemku a proklikněte se do katastru.</p>
        </div>
        <div class="acx-akce">
          <a href="index.html?kraj=${encodeURIComponent(meta.mapName)}#mapa" class="btn-primary btn-glow">Otevřít na mapě<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
        <a href="index.html#mapa" class="acx-vse">nebo celá ČR</a>
        </div>
      </div>

      <p class="okr-more okr-mezi">Nechcete se sem vracet a koukat?
        <a href="${kanalKraje(kraj)}">Nové pozemky ${CENY.kdeText('kraj', kraj)} odebírejte kanálem</a>
        — bez účtu a bez e-mailu. Nebo se podívejte, <a href="nove-pozemky.html">co je na trhu nového</a>.</p>

      <p class="okr-more okr-mezi">Nevíte, kde hledat? <a href="na-co-mam-pozemek.html">Zadejte rozpočet</a> a uvidíte, ve kterých okresech se za něj dnes dá koupit.</p>
      <p class="okr-more okr-dal">Než koupíte, projděte si <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a> nebo <a href="pozemky-podle-okresu.html">všechny kraje a okresy</a>.</p>

    </div>
  </section>

</main>
` + footer({ graf: true });   // graf cenové hladiny je jen tady
  write(file, html);
  krajPages.push({kraj,file,count,kanon});
}

// ---------- DRAŽBY (národní přehled) ----------
/* Celostátní přehled dražeb počítá z téže hromádky jako okresy — tedy
   bez těch, kterým termín už prošel. */
/* ŘADÍ SE PODLE TERMÍNU, NE PODLE CENY. U běžného prodeje je nejlevnější
   nabídka nahoře správně — čas neběží. U dražby je to naopak to první, co
   člověk potřebuje vědět: dražba za tři dny a dražba za dva měsíce jsou
   dvě úplně jiné situace a cena na tom nic nemění. Dražby bez termínu jdou
   na konec (bez data se nedá nic naplánovat); v rámci jednoho dne pak
   rozhoduje nižší vyvolávací cena. */
const drazby = aktualni.filter(o=>o.type==='drazba').sort((a,b)=>{
  const da = T.daysUntil(a.extra), db = T.daysUntil(b.extra);
  if (da == null && db == null) return (a.price||1e15)-(b.price||1e15);
  if (da == null) return 1;
  if (db == null) return -1;
  return da - db || (a.price||1e15)-(b.price||1e15);
});
{
  const count = drazby.length;
  const priced = drazby.filter(o=>o.price>0).map(o=>o.price).sort((a,b)=>a-b);
  const minP=priced[0];
  const file='drazby-pozemku-nabidky.html';
  /* Totéž co u krajů: `.map(itemRow)` schovával okres všude kromě
     prvního řádku — a na celostátním přehledu dražeb je okres jediné,
     co řádky od sebe místně odliší. */
  const tS = typStrankyVypisu(drazby);
  const rows = drazby.map((o) => itemRow(o, false, null, tS.skryt)).join('\n');
  const title = `Dražby pozemků — aktuální nabídky v ČR | Parcelka`;
  const desc = popisSCenami(
    `${count} ${sklon(count,'dražba','dražby','dražeb')} ${druhyPadMnoziny(drazby)} z celé ČR na jedné mapě, z veřejné evidence dražeb.`,
    drazby, 'Vyvolávací ceny');
  const jsonld = {"@context":"https://schema.org","@type":"CollectionPage","name":"Dražby pozemků v ČR","inLanguage":"cs","description":`Aktuální nabídky pozemků v dražbě z veřejné evidence dražeb.`,"mainEntityOfPage":`https://www.parcelaka.cz/${file}`,"publisher":{"@type":"Organization","name":"Parcelka"},"mainEntity":seznamNabidek(drazby, count)};
  const crumbs = [
    {name:'Pozemky', href:'index.html', abs:SITE},
    {name:'Koupě v dražbě', href:'drazby-pozemku.html', abs:SITE+'drazby-pozemku.html'},
    {name:'Aktuální dražby', abs:SITE+file},
  ];
  const html = head(title,desc,file,jsonld,crumbs,'drazby.png') + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Dražby ${druhyPadMnoziny(drazby)} · celá ČR</div>
      <!-- Slovo se řídí tím, co na stránce opravdu je: mezi dražbami
           jsou i domy a chaty, takže „dražby pozemků" by o výpisu pod
           sebou lhalo. Titulek a adresa stránky zůstávají — tam je to
           klíčové slovo, podle kterého sem lidé chodí z Googlu. -->
      <h1>Dražby ${druhyPadMnoziny(drazby)} — aktuální nabídky.</h1>
      <p class="sub">Evidujeme <b>${count} ${sklon(count,'dražbu','dražby','dražeb')}</b> ${druhyPadMnoziny(drazby)} z celé České republiky, z <b>veřejné evidence dražeb</b>. ${minP?('Vyvolávací ceny od <b>'+fmt(minP)+' Kč</b>. '):''}V dražbě jde často pořídit ${KATEGORIE.slovaPoctu(drazby)[0]} pod tržní cenou — ale je potřeba znát pravidla.</p>
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

      <div class="add-cross okr-zacatek">
        <div class="acx-copy">
          <h2>Nevíte, jak dražba funguje?</h2>
          <p>Dražební jistota, vyvolávací cena, příklep i lhůty — vysvětlujeme srozumitelně krok za krokem.</p>
        </div>
        <a href="drazby-pozemku.html" class="btn-primary btn-glow">Jak koupit v dražbě<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

      <div class="okr-blok">
        <div class="rules-sect">
          <h2>${nadpisMnoziny(drazby)} v dražbě</h2>
          <p class="rules-note">${tS.veta ? tS.veta + ' ' : ''}Seřazeno <b>podle termínu</b> — nejdřív to, co se draží nejblíž. Údaje pocházejí z veřejné evidence dražeb a mohou se v čase měnit — konání, podmínky a aktuální stav vždy ověřte přímo v dražební vyhlášce a v katastru nemovitostí.</p>
${razitkoCerstvosti}
          <div class="okr-list">
${rows}
          </div>
        </div>
      </div>

      <p class="okr-more okr-mezi">Návod krok za krokem: <a href="drazby-pozemku.html">Jak koupit pozemek v dražbě</a> · <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a>.</p>

    </div>
  </section>

</main>
` + footer();
  write(file, html);
}

// ---------- PODLE DRUHU POZEMKU (národní přehledy) ----------
/* Web měl 77 stránek podle okresů a ANI JEDNU podle druhu pozemku.
 * Přitom „les na prodej" nebo „orná půda" je to, s čím člověk přichází —
 * okres Semily si vybere teprve potom, co ví, co vlastně chce. Kdo hledal
 * les, musel do mapy a tam si najít filtr druhu.
 *
 * Druh se bere TÝMŽ rozřazením, jaké používá mapa i cenový model
 * (js/ceny.js, druhGroup), aby odkaz „otevřít na mapě" ukázal přesně to,
 * co je na stránce vypsané. Proto tu nejsou vlastní vzorky na druh.
 *
 * Vypisuje se nejvýš šedesát nejlevnějších a pod nimi odkaz na mapu se
 * zbytkem: 859 řádků orné půdy na jedné stránce je 400 kB HTML a nikdo
 * je nepřečte. */
/* `og` je náhled pro sdílení (assets/og, vyrábí scripts/build-og.mjs).
   Bez něj padaly všechny druhové stránky na společný obrázek webu,
   takže odkaz na „les na prodej" vypadal ve zprávě jako odkaz na
   úvodní stránku. */
const DRUH_STRANKY = META.DRUH_STRANKY;
/* Úklid: co se letos nevygeneruje (druh spadl pod mez), nesmí na webu
   zůstat viset ze včerejška — stejně jako u okresů výš. */
for (const d of DRUH_STRANKY) {
  const c = path.join(ROOT, d.soubor);
  if (fs.existsSync(c)) fs.rmSync(c);
}
const MIN_DRUH = 40;          // pod tím to není přehled, ale pár řádků
const STROP_RADKU = 60;       // kolik nabídek se vypíše; zbytek je na mapě
const druhStranky = [];
for (const d of DRUH_STRANKY) {
  /* DRUHOVÁ STRÁNKA JE STRÁNKA DRUHU POZEMKU — a nepozemková nabídka
     na ni nepatří vůbec, ne že by se o ní mělo mluvit jinak.

     Naměřeno 5. 11. na ostrých datech: 17 nepozemkových nabídek má
     `druh` „zastavěná plocha" (to je druh parcely POD stavbou, viz
     § 415), takže `druhGroup` je poslalo na „Stavební pozemky" — mezi
     stavební parcely se vypsala budova. A číslo v hlavičce té stránky
     je pak taky nepravdivé, protože počítá i je.

     Filtr řeší obojí jednou větou: co se vypíše, jsou pozemky, takže
     „X pozemků" v hlavičce je pravda. Sedí to i k tomu, co od § 419
     dělá stránka nabídky: nepozemková nabídka na druhovou stránku
     neodkazuje. */
  const list = aktualni
    .filter((o) => KATEGORIE.jePozemkova(KATEGORIE.klic(o.kat)))
    .filter((o) => CENY.druhGroup(o.druh) === d.skupina)
    .sort((a, b) => (a.price || 1e15) - (b.price || 1e15));
  if (list.length < MIN_DRUH) continue;
  const count = list.length;
  const priced = list.filter((o) => o.price > 0).map((o) => o.price).sort((a, b) => a - b);
  const minP = priced[0], maxP = priced[priced.length - 1];
  const podilu = list.filter((o) => o.podil).length;
  const podiluCele = list.filter((o) => o.podil && !o.vymera_podilu).length;
  const ceny = priceStats(list);
  const cenyRadka = priceLine(ceny);
  const vypsane = list.slice(0, STROP_RADKU);
  const tS = typStrankyVypisu(vypsane);
  const rows = vypsane.map((o) => itemRow(o, false, null, tS.skryt, true)).join('\n');
  const zbyva = Math.max(0, count - STROP_RADKU);
  const mapaOdkaz = `index.html?druh=${encodeURIComponent(d.oznaceni)}#mapa`;
  /* Kde je toho druhu nejvíc. Odkazuje se jen na okresy, které vlastní
     stránku opravdu mají (vzniká od tří nabídek) — jinak by to byl
     mrtvý odkaz. */
  const poOkresu = {};
  for (const o of list) if (o.okres) poOkresu[o.okres] = (poOkresu[o.okres] || 0) + 1;
  const okresyNej = Object.keys(poOkresu)
    .filter((ok) => hasOkresPage.has(ok))
    .sort((a, b) => poOkresu[b] - poOkresu[a] || a.localeCompare(b, 'cs'))
    .slice(0, 12);
  const okresLinks = okresyNej.map((ok) =>
    `<a href="${okresFile(ok)}">${esc(ok)} <span>${poOkresu[ok]}</span></a>`).join('');
  const title = `${d.h1} — nabídky z celé ČR | Parcelka`;
  const desc = popisSCenami(
    `${count} ${sklon(count, d.jm[0], d.jm[1], d.jm[2])} z celé ČR na jedné mapě — z veřejných zdrojů.`,
    list, 'Ceny');
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage", name: d.h1,
    inLanguage: "cs", description: desc, mainEntityOfPage: SITE + d.soubor,
    publisher: { "@type": "Organization", name: "Parcelka" },
    mainEntity: seznamNabidek(list, count) };
  const crumbs = [
    { name: 'Pozemky', href: 'index.html', abs: SITE },
    { name: 'Ceny pozemků', href: 'cena-pozemku.html', abs: SITE + 'cena-pozemku.html' },
    { name: d.h1, abs: SITE + d.soubor },
  ];
  const html = head(title, desc, d.soubor, jsonld, crumbs, d.og) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>${esc(d.oznaceni)} · celá ČR</div>
      <h1>${esc(d.h1)}.</h1>
      ${hlavickaCisla([
        [fmt(count), sklon(count, d.jm[0], d.jm[1], d.jm[2])],
        [Object.keys(poOkresu).length, sklon(Object.keys(poOkresu).length, 'okres', 'okresy', 'okresů')],
        ...(minP ? [[fmt(minP) + '–' + fmt(maxP && maxP !== minP ? maxP : minP) + ' Kč', 'rozpětí cen']] : []),
      ])}
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

${cenyRadka ? `      <p class="okr-more okr-tesne">${cenyRadka} — <a href="cena-pozemku.html">ceny pozemků v ČR</a></p>` : ''}
${podilu ? `      <p class="okr-more okr-tesne">Z toho ${sklon(podilu, 'je', 'jsou', 'je')} <b>${fmt(podilu)}</b> ${sklon(podilu, 'spoluvlastnický podíl', 'spoluvlastnické podíly', 'spoluvlastnických podílů')} — kupuje se zlomek pozemku.${podiluCele ? ` U ${podiluCele === 1 ? 'jednoho z nich' : (podiluCele === podilu ? 'všech' : `<b>${fmt(podiluCele)}</b> z nich`)} je v inzerátu výměra celé parcely, ale cena jen za ten zlomek.` : ''} <a href="list-vlastnictvi-katastr.html">Jak podíl poznat v katastru</a>.</p>` : ''}

      <div class="add-card">
        <div class="rules-sect">
          <h2>Co znamená ${esc(d.oznaceni.toLowerCase())} v katastru</h2>
          <p class="rules-note">${d.rada}</p>
        </div>
      </div>

      <div class="add-cross">
        <div class="acx-copy">
          <h3>${esc(d.h1)} na mapě</h3>
          <p>Mapa s filtrem na tenhle druh — k tomu cena, výměra, sítě a odkazy do katastru na ověření.</p>
        </div>
        <a href="${mapaOdkaz}" class="btn-primary btn-glow">Otevřít na mapě<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Nabídky — ${esc(d.nom)}</h2>
          <p class="rules-note">${tS.veta ? tS.veta + ' ' : ''}Seřazeno od nejnižší ceny${zbyva ? `, vypsáno prvních ${STROP_RADKU}` : ''}. Data pocházejí z veřejných zdrojů (inzertní portály, evidence dražeb, státní pozemkový úřad) a mohou se v čase měnit — aktuální stav vždy ověřte u zdroje a v katastru nemovitostí.</p>
${razitkoCerstvosti}
          <div class="okr-list">
${rows}
          </div>
${zbyva ? `          <p class="okr-more"><a href="${mapaOdkaz}">${zbyvajici(zbyva)} ${fmt(zbyva)} ${pluralNabidky(zbyva, list)} najdete na mapě →</a></p>` : ''}
        </div>
      </div>

${okresLinks ? `
      <div class="add-card">
        <div class="rules-sect">
          <h2>Kde je ${esc(d.mn)} nejvíc</h2>
          <p class="rules-note">Okresy s největším počtem nabídek tohoto druhu.</p>
          <div class="okr-index-grid">
            ${okresLinks}
          </div>
          <p class="okr-more"><a href="pozemky-podle-okresu.html">Všechny kraje a okresy →</a></p>
        </div>
      </div>` : ''}

      <p class="okr-more okr-mezi">Nevíte, kde hledat? <a href="na-co-mam-pozemek.html">Zadejte rozpočet</a> a uvidíte, ve kterých okresech se za něj dnes dá koupit.</p>
      <p class="okr-more okr-dal">Než koupíte, projděte si <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a> a <a href="list-vlastnictvi-katastr.html">jak číst list vlastnictví</a>.</p>

    </div>
  </section>

</main>
` + footer();
  write(d.soubor, html);
  druhStranky.push({ skupina: d.skupina, soubor: d.soubor, count, nazev: d.h1 });
}

// ---------- PODLE ROZPOČTU („pozemky do X Kč") ----------
/* Web umí odpovědět na „kde je les" (stránky podle druhu) a na „co je
 * v okrese Semily" (stránky okresů), ale ne na otázku, se kterou člověk
 * ve skutečnosti přichází: MÁM TOLIK A TOLIK, CO ZA TO DOSTANU. Nástroj
 * na to je (na-co-mam-pozemek.html), jenže ten žije ve skriptu — do
 * vyhledávače se z něj nedostane nic a „pozemky do 500 tisíc" se hledá
 * pořád.
 *
 * Tyhle stránky nejsou výpis okresu s jinou hlavičkou. Nesou číslo,
 * které nikde jinde na webu není a které je u rozpočtu to podstatné:
 * KOLIK Z TOHO JSOU STAVEBNÍ POZEMKY. Naměřeno na dnešních datech — do
 * milionu korun je v celé nabídce jeden jediný stavební pozemek ze 768.
 * Kdo si myslí, že si za půl milionu koupí parcelu na dům, má to vědět
 * z první obrazovky, ne po projití sta inzerátů.
 *
 * Řez je týž jako v rozpočtovém nástroji (scripts/generate-rozpocet.mjs):
 * jen prodeje, bez spoluvlastnických podílů a bez cen, kterým cenový
 * model nevěří. Dražba má vyvolávací cenu, ne cenu — do „co koupím za
 * 200 tisíc" nepatří; u podílu je cena jen za
 * zlomek, takže by řez zaplavila zdánlivě levná pole. */
const ROZPOCTY = META.ROZPOCTY;

const MIN_ROZPOCET = 40;      // pod tím to není přehled trhu, ale hrst inzerátů
const STROP_ROZPOCET = 40;    // kolik nabídek se vypíše; zbytek je na mapě
/* Úklid jako u druhů: co dnes nevznikne, nesmí na webu zůstat ze včerejška. */
for (const r of ROZPOCTY) {
  const c = path.join(ROOT, r.soubor);
  if (fs.existsSync(c)) fs.rmSync(c);
}
/* Týž řez jako rozpočtový nástroj — viz komentář výš. */
const rozpocetRez = aktualni.filter((o) =>
  o.type === 'sale' && !o.podil && o.price > 0 && o.area > 0 &&
  !(MODEL && MODEL.neduveryhodna && MODEL.neduveryhodna(o)) &&
  !(MODEL && MODEL.odhad && (MODEL.odhad(o) || {}).pochybna));
/* Nejdřív se spočítá, které stránky vůbec vzniknou — teprve pak se
   generují, aby se mohly navzájem prolinkovat (kdo kouká na 200 tisíc,
   nejčastěji potřebuje vědět, co přidá půl milionu). */
const rozpocetVznikne = ROZPOCTY.map((r) => {
  const list = rozpocetRez.filter((o) => o.price <= r.strop)
    .sort((a, b) => a.price - b.price);
  return Object.assign({}, r, { list });
}).filter((r) => r.list.length >= MIN_ROZPOCET);
const SOUBOR_DRUHU = {};
for (const d of druhStranky) SOUBOR_DRUHU[d.skupina] = d.soubor;
const rozpocetStranky = [];
for (const r of rozpocetVznikne) {
  const list = r.list;
  const count = list.length;
  const minP = list[0].price, maxP = list[count - 1].price;
  const vymery = list.map((o) => o.area).sort((a, b) => a - b);
  const medVymera = Math.round(median(vymery));
  const zaM = list.map((o) => o.price / o.area).sort((a, b) => a - b);
  const medZaM = Math.round(median(zaM));
  /* Kolik čeho — a hlavně kolik stavebních. */
  const poDruhu = {};
  for (const o of list) {
    const g = CENY.druhGroup(o.druh);
    poDruhu[g] = (poDruhu[g] || 0) + 1;
  }
  const stavebnich = poDruhu['Stavební / zastavěná'] || 0;
  const druhRadky = Object.keys(poDruhu)
    .sort((a, b) => poDruhu[b] - poDruhu[a] || a.localeCompare(b, 'cs'))
    .map((g) => {
      const soubor = SOUBOR_DRUHU[g];
      const cislo = `<span>${fmt(poDruhu[g])}</span>`;
      return soubor
        ? `<a href="${soubor}">${esc(g)} ${cislo}</a>`
        : `<a href="index.html?druh=${encodeURIComponent(g)}#mapa">${esc(g)} ${cislo}</a>`;
    }).join('');
  const poOkresu = {};
  for (const o of list) if (o.okres) poOkresu[o.okres] = (poOkresu[o.okres] || 0) + 1;
  const okresuCelkem = Object.keys(poOkresu).length;
  const okresyNej = Object.keys(poOkresu)
    .filter((ok) => hasOkresPage.has(ok))
    .sort((a, b) => poOkresu[b] - poOkresu[a] || a.localeCompare(b, 'cs'))
    .slice(0, 12);
  const okresLinks = okresyNej.map((ok) =>
    `<a href="${okresFile(ok)}">${esc(ok)} <span>${poOkresu[ok]}</span></a>`).join('');
  const vypsane = list.slice(0, STROP_ROZPOCET);
  const tS = typStrankyVypisu(vypsane);
  const rows = vypsane.map((o) => itemRow(o, false, null, tS.skryt)).join('\n');
  const zbyva = Math.max(0, count - STROP_ROZPOCET);
  /* Filtr ceny na mapě se jmenuje `maxc` (js/main.js, openFromUrl) — na
     mapě je pak v téhle ceně VŠECHNO, tedy i dražby a podíly, které jsou
     z výpisu výš vynechané. Je to u odkazu napsané. */
  const mapaOdkaz = `index.html?maxc=${r.strop}#mapa`;
  /* VĚTA O STAVEBNÍCH POZEMCÍCH je důvod, proč tahle stránka existuje. */
  const stavebniVeta = stavebnich === 0
    ? `Stavební pozemek v tomhle rozpočtu <b>v nabídce není ani jeden</b> z ${fmt(count)}.`
    : `Stavebních pozemků ${sklon(stavebnich, 'je', 'jsou', 'je')} v tomhle rozpočtu <b>${fmt(stavebnich)}</b> z ${fmt(count)}` +
      (stavebnich / count < 0.1 ? ` — tedy ${(stavebnich / count * 100).toFixed(1).replace('.', ',')} %.` : '.');
  const slovoT = titulekMnoziny(list);
  const title = `${slovoT} do ${r.popis} — nabídky z celé ČR | Parcelka`;
  const desc = popisSCenami(
    `${fmt(count)} ${pluralNabidky(count, list)} do ${r.popis} z celé ČR — z veřejných zdrojů.`,
    list, 'Ceny', ` Mediánová výměra ${fmt(medVymera)} m².`);
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage",
    name: `${slovoT} do ${r.popis}`, inLanguage: "cs", description: desc,
    mainEntityOfPage: SITE + r.soubor,
    publisher: { "@type": "Organization", name: "Parcelka" },
    mainEntity: seznamNabidek(list, count) };
  const crumbs = [
    { name: 'Pozemky', href: 'index.html', abs: SITE },
    { name: 'Podle rozpočtu', href: 'na-co-mam-pozemek.html', abs: SITE + 'na-co-mam-pozemek.html' },
    { name: `Do ${r.popis}`, abs: SITE + r.soubor },
  ];
  const jineRozpocty = rozpocetVznikne.filter((x) => x.soubor !== r.soubor)
    .map((x) => `<a href="${x.soubor}">Do ${esc(x.popis)} <span>${fmt(x.list.length)}</span></a>`).join('');
  const html = head(title, desc, r.soubor, jsonld, crumbs, r.og) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Rozpočet do ${esc(r.popis)} · celá ČR</div>
      <h1>${nadpisMnoziny(list)} do ${esc(r.popis)}.</h1>
      ${hlavickaCisla([
        [fmt(count), pluralNabidky(count, list)],
        [fmt(okresuCelkem), sklon(okresuCelkem, 'okres', 'okresy', 'okresů')],
        [fmt(medVymera) + ' m²', 'mediánová výměra'],
        [fmt(minP) + '–' + fmt(maxP > minP ? maxP : minP) + ' Kč', 'rozpětí cen'],
      ])}
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

      <p class="okr-more okr-tesne">Prostřední cena za metr v tomhle rozpočtu je <b>${fmt(medZaM)} Kč/m²</b> — <a href="cena-pozemku.html">ceny pozemků v ČR</a>.</p>

      <div class="add-card">
        <div class="rules-sect">
          <h2>Co se za ${esc(r.kratce)} dá koupit</h2>
          <p class="rules-note">${stavebniVeta} Pozemky v téhle ceně jsou téměř vždy <b>zemědělská půda nebo les</b>: postavit na nich dům znamená změnu <a href="uzemni-plan-pozemek.html">územního plánu</a> a <b>vynětí ze zemědělského půdního fondu</b>, za které se platí odvod — bývá to zdlouhavé a není na to nárok. <a href="stavebni-vs-zemedelsky-pozemek.html">Čím se stavební a zemědělský pozemek liší</a>.</p>
          <div class="okr-index-grid">
            ${druhRadky}
          </div>
        </div>
      </div>

      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Nabídky do ${esc(r.popis)}</h2>
          <p class="rules-note">Seřazeno od nejnižší ceny${zbyva ? `, vypsáno prvních ${STROP_ROZPOCET}` : ''}. V ceně jsou <b>jen prodeje</b> — dražba má vyvolávací cenu, ne cenu, a spoluvlastnický podíl má cenu za zlomek pozemku, o kterém se rozhoduje společně s dalšími vlastníky; ani jedno se s rozpočtem neporovnává. Vynechané jsou i ceny, které cenový model označí za nevěrohodné. Data pocházejí z veřejných zdrojů a mohou se v čase měnit — aktuální stav vždy ověřte u zdroje a v katastru nemovitostí.</p>
${razitkoCerstvosti}
          <div class="okr-list">
${rows}
          </div>
${zbyva ? `          <p class="okr-more"><a href="${mapaOdkaz}">${zbyvajici(zbyva)} ${fmt(zbyva)} ${pluralNabidky(zbyva, list)} najdete na mapě →</a></p>` : ''}
        </div>
      </div>

${okresLinks ? `
      <div class="add-card">
        <div class="rules-sect">
          <h2>Kde se za ${esc(r.kratce)} koupí nejčastěji</h2>
          <p class="rules-note">Okresy s nejvíc nabídkami v této ceně.</p>
          <div class="okr-index-grid">
            ${okresLinks}
          </div>
          <p class="okr-more"><a href="pozemky-podle-okresu.html">Všechny kraje a okresy →</a></p>
        </div>
      </div>` : ''}

${jineRozpocty ? `
      <div class="add-card">
        <div class="rules-sect">
          <h2>Jiný rozpočet</h2>
          <div class="okr-index-grid">
            ${jineRozpocty}
          </div>
          <p class="okr-more"><a href="na-co-mam-pozemek.html">Zadat vlastní částku →</a></p>
        </div>
      </div>` : ''}

      <div class="add-cross">
        <div class="acx-copy">
          <h3>Všechno do ${esc(r.popis)} na mapě</h3>
          <p>Mapa s filtrem na tuhle cenu — a <b>i s dražbami a podíly</b>, které výpis výš vynechává. K tomu výměra, druh, sítě a odkazy do katastru na ověření.</p>
        </div>
        <a href="${mapaOdkaz}" class="btn-primary btn-glow">Otevřít na mapě<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

      <p class="okr-more okr-mezi">Nově přidané a zlevněné pozemky jsou na stránce <a href="nove-pozemky.html">co je na trhu nového</a>.</p>
      <p class="okr-more okr-dal">Než koupíte, projděte si <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a>, <a href="pristupova-cesta-pozemek.html">jak je to s přístupovou cestou</a> a <a href="list-vlastnictvi-katastr.html">jak číst list vlastnictví</a>.</p>

    </div>
  </section>

</main>
` + footer();
  write(r.soubor, html);
  rozpocetStranky.push({ soubor: r.soubor, strop: r.strop, count });
}

/* Počet novinek za týden potřebuje i úvodní stránka (dlaždice
   „Co je nového"), proto stojí mimo blok níž. Jedno číslo, dvě
   místa — spočítat ho podruhé by znamenalo riskovat, že se
   rozejdou. */
let novychZaTyden = 0;
/* A k tomu ten seznam, protože podle něj se vybírá slovo (§ 420). */
let novychZaTydenNabidky = [];
// ---------- CO JE NOVÉHO (nově přidané a změny cen) ----------
/* Web uměl říct, CO na trhu je. Neuměl říct, co se na něm POHNULO —
 * a to je jediná věc, pro kterou se člověk na takový web vrací.
 * Odebírat se to dalo jen kanálem RSS po krajích; stránka, kam se dá
 * poslat odkaz, nebyla žádná.
 *
 * DVĚ VĚCI, KTERÉ SE TADY MUSÍ PŘIZNAT, JINAK JE TO LEŽ:
 *
 * 1. „NOVÉ" ZNAMENÁ NOVÉ V NAŠÍ EVIDENCI, ne nové na trhu. První den,
 *    kdy robot zdroje obešel, dostalo `first_seen` naráz 1 637 nabídek
 *    z 1 998 — ty na trhu byly dávno předtím a nevíme jak dlouho.
 *    Kdyby se počítaly jako nové, slíbila by stránka osmnáctkrát víc
 *    novinek, než kolik jich opravdu je. Ten první den se proto celý
 *    vynechává a je to na stránce napsané. (Tatáž past, na kterou už
 *    jednou doplatil medián doby na trhu — viz archiv-statistiky.mjs.)
 *
 * 2. ZDRAŽENÍ SE NESCHOVÁVÁ. Kdyby stránka ukazovala jen zlevnění,
 *    vypadal by trh jako jednosměrka dolů. Pravidlo je v js/zlevneni.js
 *    a platí i tady: změna pod 3 % není zpráva, změna nad 50 % se
 *    nenazývá příležitostí, ale posílá se ověřit.
 */
{
  const DNU_NOVE = NOV.DNU_NOVE;   // okno pro „nově přidané"
  const STROP_NOVYCH = 60;    // kolik řádků se vypíše
  const STROP_ZMEN = 40;
  const soubor = 'nove-pozemky.html';
  /* První den evidence se počítá z CELÝCH dat (i z nabídek po termínu),
     protože je to vlastnost evidence, ne dnešní nabídky. */
  const prvniDen = NOV.prvniDenEvidence(all);
  const dnesIso = String(data.updated || '').slice(0, 10);
  const nove = NOV.noveNabidky(aktualni, { prvniDen, dnesIso });
  /* SEZNAM A POČET Z JEDNÉ PROMĚNNÉ. Dřív se počet bral přes
     pocetNovych() a seznam sedmi dnů nebyl po ruce vůbec — od § 420 se
     ale podle seznamu vybírá SLOVO („pozemků" / „nemovitostí"), takže
     by se musel spočítat podruhé. Dvakrát totéž je přesně to, kvůli
     čemu novinky-rez.mjs u svých dvou funkcí píše „ať se obě čísla na
     stránce nemohou rozejít". */
  const nove7 = NOV.noveNabidky(aktualni, { prvniDen, dnesIso, dnu: 7 });
  const novych7 = nove7.length;
  novychZaTyden = novych7;
  novychZaTydenNabidky = nove7;
  /* ZMĚNY CEN. Historii nese data/zlevneni.json (pole [den, cena] podle
     klíče archivu) a vyhodnocuje ji js/zlevneni.js — včetně pojistky,
     že poslední cena v historii musí sedět na tu dnešní. */
  const historie = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'zlevneni.json'), 'utf8')).nabidky || {}; }
    catch (e) { return {}; }
  })();
  const zlevnene = [], zdrazene = [], kOvereni = [];
  for (const o of aktualni) {
    /* Klíč POZEMKU, ne nabídky: data/zlevneni.json je tak klíčované,
       aby se historie dala najít i bez adresy inzerátu (úvodní stránka
       ji nestahuje). Viz scripts/generate-zlevneni.mjs. */
    const h = historie[PKKlic.klicPozemku(o)];
    const s = h && h.length > 1 ? Object.assign({}, o, { h }) : o;
    const z = PKZ.zmena(s);
    if (!z) continue;
    (z.podezrela ? kOvereni : (z.dolu ? zlevnene : zdrazene)).push({ o, z });
  }
  const poDni = (a, b) => String(b.z.kdy).localeCompare(String(a.z.kdy)) || b.z.procent - a.z.procent;
  /* DRAŽBA MEZI ZLEVNĚNÝMI NENÍ SLEVA. Napsal jsem nad ten seznam
     „prodávající snížil cenu" a u jedné z devětapadesáti nabídek to
     byla nepravda: u dražby cenu nesnižuje prodávající, ale vypisuje
     se nižší VYVOLÁVACÍ cena v opakované dražbě. Číslo je pravdivé,
     věta o něm nebyla. */
  const drazebVZlevneni = zlevnene.filter((x) => x.o.type === 'drazba' || x.o.type === 'exekuce').length;
  zlevnene.sort(poDni); zdrazene.sort(poDni); kOvereni.sort(poDni);

  function radekZmeny(x) {
    const smer = x.z.dolu ? '−' : '+';
    const popis = `${x.z.dolu ? 'předtím' : 'původně'} <b>${fmt(x.z.drive)} Kč</b>`
      + ` (${smer}${x.z.procent} %${x.z.kdy ? ', ' + PKZ.lidsky(x.z.kdy) : ''})`;
    return itemRow(x.o, false, popis);
  }
  /* Nově přidané po dnech. Datum je nadpis skupiny, ne další údaj
     v každém řádku — jinak by v šedesáti řádcích stálo šedesátkrát
     totéž a den by se v nich ztratil. */
  const tNov = typStrankyVypisu(nove.slice(0, STROP_NOVYCH));
  let noveBody = '', poslDen = null, vypsano = 0;
  for (const o of nove) {
    if (vypsano >= STROP_NOVYCH) break;
    if (o.first_seen !== poslDen) {
      if (poslDen !== null) noveBody += '          </div>\n';
      noveBody += `          <h3 class="okr-kraj-h">${esc(PKZ.lidsky(o.first_seen))}</h3>\n          <div class="okr-list">\n`;
      poslDen = o.first_seen;
    }
    noveBody += itemRow(o, false, null, tNov.skryt) + '\n';
    vypsano++;
  }
  if (poslDen !== null) noveBody += '          </div>\n';
  const zbyvaNovych = Math.max(0, nove.length - vypsano);

  const title = 'Nové pozemky a změny cen — co je na trhu nového | Parcelka';
  const desc = `${fmt(novych7)} ${pluralNabidky(novych7, nove7)} přišlo za posledních 7 dní`
    + `, u ${fmt(zlevnene.length)} ${sklon(zlevnene.length, 'nabídky klesla', 'nabídek klesla', 'nabídek klesla')} cena.`
    + ' Přehled z veřejných zdrojů, aktualizovaný čtyřikrát denně.';
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage",
    name: 'Nové pozemky a změny cen', inLanguage: 'cs', description: desc,
    mainEntityOfPage: SITE + soubor,
    publisher: { "@type": "Organization", name: 'Parcelka' },
    mainEntity: seznamNabidek(nove, nove.length) };
  const crumbs = [
    { name: 'Pozemky', href: 'index.html', abs: SITE },
    { name: 'Co je nového', abs: SITE + soubor },
  ];
  const html = head(title, desc, soubor, jsonld, crumbs, 'nove-pozemky.png') + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Pohyb na trhu · celá ČR</div>
      <h1>Co je na trhu nového.</h1>
      ${hlavickaCisla([
        [fmt(novych7), 'nových za 7 dní'],
        [fmt(nove.length), 'nových za ' + DNU_NOVE + ' dní'],
        [fmt(zlevnene.length), sklon(zlevnene.length, 'zlevnilo', 'zlevnily', 'zlevnilo')],
      ])}
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

${razitkoCerstvosti}

      <!-- PŘIZNÁNÍ PATŘÍ NAD SEZNAM, NE POD NĚJ. Je to jediné místo,
           kde se dá poznat, že „nové" neznamená „nové na trhu". -->
      <div class="add-card">
        <div class="rules-sect">
          <h2>Co tady „nové" znamená</h2>
          <p class="rules-note">Nové <b>v naší evidenci</b> — tedy nabídky, které robot u zdroje poprvé viděl v posledních ${DNU_NOVE} dnech. Evidenci jsme začali <b>${esc(PKZ.lidsky(prvniDen))}</b> a toho dne naskočilo naráz ${fmt(NOV.pocetZPrvnihoDne(all, prvniDen))} nabídek, které na trhu byly už dřív — nevíme jak dlouho, takže se mezi novinky nepočítají. Co přišlo potom, je skutečně nové.</p>
        </div>
      </div>

${noveBody ? `
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Nově přidané</h2>
          <p class="rules-note">${tNov.veta ? tNov.veta + ' ' : ''}Od nejnovějšího dne${zbyvaNovych ? `, vypsáno prvních ${STROP_NOVYCH}` : ''}. Data pocházejí z veřejných zdrojů a mohou se v čase měnit — aktuální stav vždy ověřte u zdroje a v katastru nemovitostí.</p>
${noveBody}
${zbyvaNovych ? `          <p class="okr-more"><a href="index.html#mapa">${zbyvajici(zbyvaNovych)} ${fmt(zbyvaNovych)} ${pluralNabidky(zbyvaNovych, nove)} najdete na mapě →</a></p>` : ''}
        </div>
      </div>` : ''}

${zlevnene.length ? `
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Zlevněné</h2>
          <p class="rules-note">Nabídky, u kterých cena od našeho prvního záznamu <b>klesla</b>. Porovnává se s cenou z archivu, ne s cenou odhadnutou — a změna pod <b>${PKZ.MEZ_PROCENT} %</b> se nehlásí, protože to bývá jen zaokrouhlení u zdroje.${drazebVZlevneni ? ` U <b>${fmt(drazebVZlevneni)}</b> z nich jde o <b>dražbu</b>: tam nikdo nic nezlevnil, jen soud nebo dražebník vypsal nižší vyvolávací cenu v opakované dražbě.` : ''}</p>
          <div class="okr-list">
${zlevnene.slice(0, STROP_ZMEN).map(radekZmeny).join('\n')}
          </div>
${zlevnene.length > STROP_ZMEN ? `          <p class="okr-more"><a href="index.html?zlevnene=1#mapa">Všechny zlevněné na mapě →</a></p>` : ''}
        </div>
      </div>` : ''}

${zdrazene.length ? `
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Zdražené</h2>
          <p class="rules-note">Patří sem, i když to kupujícího netěší: kdybychom ukazovali jen zlevnění, vypadal by trh jako jednosměrka dolů.</p>
          <div class="okr-list">
${zdrazene.slice(0, STROP_ZMEN).map(radekZmeny).join('\n')}
          </div>
        </div>
      </div>` : ''}

${kOvereni.length ? `
      <div class="okr-blok">
        <div class="rules-sect">
          <h2>Cena se změnila skokem — ověřte ji</h2>
          <p class="rules-note">Změna o <b>${PKZ.MEZ_PODEZRELA} %</b> a víc u pozemku za pár dnů bývá chyba ve zdroji, ne výprodej. Číslo neschováváme, ale nenazýváme ho příležitostí — ověřte cenu přímo v inzerátu.</p>
          <div class="okr-list">
${kOvereni.slice(0, STROP_ZMEN).map(radekZmeny).join('\n')}
          </div>
        </div>
      </div>` : ''}

      <div class="add-cross">
        <div class="acx-copy">
          <h3>Chcete to dostávat sami?</h3>
          <p>Hlídání vás upozorní na nové pozemky v okolí, které si vyberete — nebo si odeberte kanál RSS svého kraje ze stránky kraje.</p>
        </div>
        <a href="hlidani.html" class="btn-primary btn-glow">Nastavit hlídání<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

      <p class="okr-more okr-mezi">Dál: <a href="pozemky-podle-okresu.html">pozemky podle regionu</a> · <a href="na-co-mam-pozemek.html">podle rozpočtu</a> · <a href="cena-pozemku.html">ceny pozemků v ČR</a>.</p>

    </div>
  </section>

</main>
` + footer();
  write(soubor, html);
  console.log(`  Co je nového: ${nove.length} nových za ${DNU_NOVE} dní (${novych7} za 7), `
    + `${zlevnene.length} zlevnilo, ${zdrazene.length} zdražilo, ${kOvereni.length} k ověření.`);
}

// ---------- CENOVÝ PŘEHLED (unikátní: kolik stojí m² podle druhu a kraje) ----------
{
  /* ===== REJSTŘÍK LOKALIT PRO VYHLEDÁVÁNÍ ============================
     Místo dvou dlouhých seznamů (14 krajů a 36 okresů pod sebou) si
     člověk lokalitu najde. Hledá se i podle OBCE — tak lidé přemýšlejí —
     ale cena se ukazuje za OKRES, a je to u ní napsané: změřeno, že
     z 1 046 obcí v nabídce by na vlastní medián jednoho druhu mělo dost
     dat jen devět. Číslo z pěti nabídek v jedné vesnici není cena
     v té vesnici, je to náhoda; okres je nejmenší celek, za který se
     dá něco tvrdit.

     Rejstřík se NEVKLÁDÁ do stránky, ale leží vedle v data/ceny-mist.json
     a stáhne se, teprve když někdo začne psát. Je to 30 kB obcí, které
     by jinak nesl každý, kdo stránku jen proletí. */
  const cenyMist = {
    ok: Object.keys(byOkres).sort((a, b) => a.localeCompare(b, 'cs')).map((okres) => ({
      n: okres,
      kraj: OKRES_KRAJ[okres] || '',
      h: okresFile(okres),
      c: byOkres[okres].length,
      p: priceByOkres[okres] || {},
    })),
    ob: (() => {
      const m = {};
      for (const o of all) {
        if (!o.place || !o.okres) continue;
        const k = o.place + '|' + o.okres;
        m[k] = (m[k] || 0) + 1;
      }
      return Object.keys(m).sort((a, b) => a.localeCompare(b, 'cs'))
        .map((k) => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1), m[k]]; })
        /* „25935" není obec, je to šum ze zdroje (PSČ v poli místa).
           V našeptávači by to vypadalo jako chyba webu. */
        .filter(([obec]) => !/^\d+$/.test(obec.trim()));
    })(),
  };
  write('data/ceny-mist.json', JSON.stringify(cenyMist));

  const file='cena-pozemku.html';

  /* ===== CO NA TÉHLE STRÁNCE JE A CO NE ===============================
     Byly tu čtyři věci: logaritmická osa cen podle druhu, vyhledávač
     lokality, seznam krajů, tabulka všech okresů a k tomu čipy
     „nejlevnější / nejdražší okres". Na telefonu z toho byl svitek na
     šest obrazovek a odpověď na otázku z nadpisu („kolik stojí
     pozemek?") se v něm ztratila.
     Zůstávají tři věci: co se na trhu děje (nahoře, protože je to
     jediné číslo, které nikde jinde není), kolik stojí půda u vás, a
     kraje. Okresní tabulka se nemaže ze světa — totéž, podrobněji
     a s nabídkami, je na stránce každého okresu, na kterou vede
     vyhledávač lokality o kus výš. */
  const key = 'Zemědělská půda';

  /* ===== CENY PO KRAJÍCH ==============================================
     Tři čísla v řádku, od nejlevnějšího kraje k nejdražšímu — ne podle
     abecedy. Kdo hledá, kde je půda levná, čte sloupec shora.

     PROSTŘEDNÍ ČÍSLO JE MEDIÁN, NE PRŮMĚR, a je to u něj napsané.
     Průměr by v kraji s pár přepálenými inzeráty vyšel vyšší než cena,
     za kterou se tam dá vůbec něco koupit: jeden pozemek za 4 000 Kč/m²
     mezi stovkou polí po 20 Kč/m² průměr utrhne, s mediánem nepohne.
     Slovo „obvyklá" je přesně to, co medián znamená.

     KRAJNÍ ČÍSLA JSOU ČTVRTINY (25. a 75. percentil), ne skutečné
     minimum a maximum. Skutečné minimum bývá překlep ve zdroji (pole za
     necelou korunu za m²) a skutečné maximum taky — ukázat je jako
     „nejnižší cena v kraji" by znamenalo tvrdit, že se za to tam dá
     koupit. Čtvrtiny říkají, kde leží prostřední polovina nabídek, a to
     tvrdit můžeme. Je to u tabulky napsané.

     JEDEN DRUH, A NAPSANÝ. Kdyby se do mediánu kraje smíchala
     zemědělská půda se stavebními parcelami, vyšel by kraj s hodně
     parcelami dráž — a porovnávaly by se jablka s hruškami. Zemědělská
     půda je ten druh, kterého je v datech nejvíc. */
  const krajeData = eligibleKraj
    .map((k) => ({ k, s: priceByKraj[k] && priceByKraj[k][key] }))
    .filter((x) => x.s)
    .sort((a, b) => a.s.med - b.s.med);
  const krajeRadky = krajeData.map((x) => {
    const disp = (KRAJ_META[x.k] || {}).disp || (x.k + ' kraj');
    const link = hasKrajPage.has(x.k) ? krajFile(x.k)
      : 'index.html?kraj=' + encodeURIComponent((KRAJ_META[x.k] || {}).mapName || x.k) + '#mapa';
    /* JEDNO VELKÉ ČÍSLO, rozpětí drobně pod ním. Byly tu tři stejně
       velká čísla vedle sebe, každé s vlastním popiskem — třináctkrát
       pod sebou z toho byla zeď textu a nebylo poznat, které z těch tří
       je ta cena. Obvyklá cena je odpověď; rozpětí je poznámka k ní. */
    return `        <a class="cenk-radek" href="${link}">
          <span class="cenk-kraj">${esc(disp)}</span>
          <b class="cenk-med">${fmt(x.s.med)}</b>
          <span class="cenk-pasmo">${fmt(x.s.lo)}\u2013${fmt(x.s.hi)}</span>
        </a>`;
  }).join('\n');
  /* KTERÝ KRAJ V ŽEBŘÍČKU NENÍ A PROČ.
     Nahlášeno z průchodu webem: v žebříčku „Ceny po krajích" stálo
     třináct krajů ze čtrnácti a Praha chyběla, aniž by stránka řekla
     slovo. Kdo je z Prahy, prohlédl celý seznam a nenašel sebe.

     Důvod je v pravidle o kus výš (`priceStats`): zemědělská půda nad
     500 Kč/m² se do ceny zemědělské půdy nepočítá, protože to fakticky
     je stavební parcela vedená jako „orná". V Praze je to většina —
     naměřeno: 10 nabídek zemědělské půdy, z toho jen 6 pod 500 Kč/m²,
     a na obvyklou cenu je potřeba aspoň 10. Pravidlo je správné a
     nemění se; co chybělo, je přiznání, že kvůli němu jeden kraj
     v žebříčku není.

     Seznam se nepíše ručně: dopočítá se z dat, takže se nemůže rozejít
     s tím, co se vypsalo nad ním. */
  /* Holá jména pro stroj, odkazy pro člověka — viz `data-chybi` níž. */
  const chybiJmena = KRAJ_ORDER
    .filter((k) => byKraj[k] && byKraj[k].length && !krajeData.some((x) => x.k === k))
    .map((k) => (KRAJ_META[k] || {}).disp || (k + ' kraj'));
  const chybiKraje = KRAJ_ORDER
    .filter((k) => byKraj[k] && byKraj[k].length && !krajeData.some((x) => x.k === k))
    /* Odkaz, ne jen jméno: kdo se v žebříčku nenašel, má jít jedním
       klepnutím tam, kde nabídky toho kraje opravdu jsou. */
    .map((k) => {
      const disp = (KRAJ_META[k] || {}).disp || (k + ' kraj');
      return hasKrajPage.has(k) ? `<a href="${krajFile(k)}">${esc(disp)}</a>` : esc(disp);
    });
  const krajeChybiVeta = !chybiKraje.length ? '' : `
          <p class="rules-note cenk-chybi" data-chybi="${esc(chybiJmena.join('|'))}">${chybiKraje.length === 1 ? 'Chybí tu' : 'Chybějí tu'} ${chybiKraje.join(', ')}: zemědělské půdy je v nabídce málo na to, aby z ní vyšla obvyklá cena. ${chybiKraje.length === 1 ? 'Vlastní stránku ten kraj má' : 'Vlastní stránku ty kraje mají'}.</p>`;
  const krajeSekce = !krajeRadky ? '' : `
      <div class="add-card">
        <div class="rules-sect">
          <h2 class="s-ik" id="cenk-nadpis"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-mapa"/></svg>Ceny po krajích</h2>
          <p class="rules-note cenk-uvod">Zemědělská půda, od nejlevnějšího kraje. Velké číslo je obvyklá cena za metr, pod ním rozpětí, ve kterém je polovina nabídek.</p>
          <div class="cenk-tab" aria-labelledby="cenk-nadpis">
${krajeRadky}
          </div>${krajeChybiVeta}
        </div>
      </div>`;

  /* ===== JAK SE TRH CHOVÁ V ČASE =================================
     Zbytek téhle stránky je fotka: kolik pozemek stojí DNES. To má
     každý portál. Co nemá nikdo, je druhá osa — jak dlouho nabídka
     vydrží a kdy prodejce sleví. Na to je potřeba historie, a ta na
     webu je: archiv si od 14. 9. 2026 zapisuje každou nabídku a každou
     změnu ceny (scripts/archiv.mjs).

     KDE JE PAST. „Zmizelým nabídkám vyšel medián 7 dnů" je spočítané
     správně a je to nepravda: většina nabídek na trhu pořád je a je
     tam déle. Proto se tady medián doby na trhu NEUKAZUJE a je u toho
     napsané proč. Místo něj stojí otázka, která z krátkého okna
     odpověď má: kolik nabídek je po N dnech pryč.

     Celý výpočet i to, co odmítá vydat, je v scripts/archiv-statistiky.mjs
     a hlídá ho scripts/test-archiv-statistiky.mjs. Stránka jen kreslí. */
  const AT = (() => { try { const a = nactiArchiv();
    return statistiky(a.uzavrene, a.stav, a.stav.den || new Date().toISOString().slice(0, 10)); }
    catch (e) { return null; } })();
  const atZl = AT && AT.zlevneni;
  /* Bez dvou kohort a bez dost změn ceny tu není co říct a sekce se
     celá vynechá. Prázdná karta s nadpisem je horší než žádná. */
  const maTrh = !!(AT && (AT.krivka.length >= 2 || (atZl && atZl.pocet >= MIN_ZMEN)));
  /* TŘI VELKÁ ČÍSLA VEDLE SEBE, ne tři husté řádky. Dřív měl každý
     řádek popis, dráhu, procento a „42 z 997" v jedné lince — čtyři
     věci vedle sebe, třikrát pod sebou. Podíl je přitom to jediné,
     co se čte; zbytek je poznámka pod ním.
     DRÁHA ZŮSTÁVÁ, zúžená na 6 px: stojí na stupnici 0–100 %, takže
     prázdná část je ta informace („za dva týdny nezmizí skoro nic").
     Na nejdelší řádek se nepřepočítává — to by lhalo opačně. */
  const trhPruhy = maTrh ? AT.krivka.map((k) => `          <li class="trh-radek">
            <b class="trh-cislo">${k.podil} %</b>
            <span class="trh-popis">do ${k.dni} dní</span>
            <span class="trh-pas" aria-hidden="true"><i style="width:${Math.max(1.5, k.podil).toFixed(1)}%"></i></span>
            <span class="trh-zkolika">${fmt(k.pryc)} z ${fmt(k.zKolika)} sledovaných</span>
          </li>`).join('\n') : '';
  const sekceTrhu = !maTrh ? '' : `
      <div class="add-card">
        <div class="rules-sect">
          <h2 class="s-ik" id="trh-nadpis"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-hodiny"/></svg>Jak rychle nabídky mizí</h2>
          <p class="rules-note">Sledujeme je den po dni od <b>${esc(datumCesky(AT.okno.od))}</b>, tedy ${fmt(AT.okno.dni)} dní. Každá lhůta se počítá jen z nabídek, které jsme stihli sledovat celou tu dobu — u delších lhůt je jich proto míň.</p>
${trhPruhy ? `          <ul class="trh-seznam" aria-labelledby="trh-nadpis">
${trhPruhy}
          </ul>` : ''}
${atZl && atZl.pocet >= MIN_ZMEN ? `          <p class="trh-veta">U <b>${fmt(atZl.nabidek)} ${atZl.nabidek === 1 ? 'nabídky' : 'nabídek'}</b> šla cena dolů${atZl.medianSleva !== null ? `, obvykle o <b>${atZl.medianSleva} %</b> po <b>${atZl.medianDni} dnech</b>` : ''}. Nahoru šla u <b>${fmt(atZl.zdrazeni)}</b>.</p>` : ''}
        </div>
      </div>`;

  /* ===== VŠECHNY VÝHRADY NA JEDNOM MÍSTĚ, SBALENÉ ======================
     Výhrady k číslům byly rozsypané po celé stránce: odstavec pod
     křivkou, odstavec pod tabulkou krajů, věta u vyhledávače a k tomu
     sbalená metodika uvnitř první karty. Dohromady víc textu než čísel,
     a čtenář, který jen chce vědět, kolik stojí pole, se jím musel
     prokousat.
     Nic z toho se nemaže — mazat výhrady a nechat čísla je přesně ta
     nepoctivost, které se celý web vyhýbá. Jen stojí na jednom místě,
     na konci a sbalené, kde si je přečte ten, koho zajímají.

     SLOVO „SLEDOVANÝCH" V TÉ VĚTĚ O CENZUROVÁNÍ NENÍ OZDOBA. Bez něj
     tam stálo „1 940 nabídek na trhu pořád je", kdežto stránka s daty
     ve stejnou chvíli psala „na stránkách najdete 1 939 pozemků" — a
     ta jednička rozdílu vypadá jako chyba v počítání. Obě čísla přitom
     platí, jen počítají jiné množiny: 1 939 je dnešní soubor po
     odstranění duplicit, 1 940 je ARCHIV, tedy množina, kterou web
     sleduje v čase. Naměřeno: archiv zná 2 nabídky, které v dnešním
     souboru už nejsou (zmizely ze zdroje a archiv je zavírá až dalším
     během), a nezná 1, která dnes přibyla. 1 939 + 2 − 1 = 1 940.
     Kdo tu větu bude někdy přepisovat: ta jednička není vada
     k opravení, je to vlastnost archivu, a slovo „sledovaných" je to,
     co z rozporu dělá informaci. */
  const metodika = `
          <details class="cen-metodika cen-samostatna">
            <summary><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-info"/></svg>Jak tahle čísla počítáme</summary>
            <p class="rules-note">Pracujeme s cenami <b>nabídkovými</b>, z veřejně inzerovaných pozemků. Za kolik se pozemek nakonec prodal, se z veřejných zdrojů zjistit nedá.</p>
            <p class="rules-note">„Obvyklá" cena je <b>medián</b>, ne průměr: jeden pozemek za 4 000 Kč/m² mezi stovkou polí po 20 Kč/m² průměr utrhne, s mediánem nepohne. Rozpětí pod ním jsou <b>čtvrtiny</b> (25. a 75. percentil), ne nejlevnější a nejdražší inzerát — ten bývá překlep ve zdroji a tvrdit o něm „nejnižší cena v kraji" by znamenalo tvrdit, že se za to dá koupit.</p>
            <p class="rules-note">Do mediánů <b>nezapočítáváme ceny, které nestanovil trh</b>: vyvolávací cenu dražby, odhad u exekuce ani <b>prodej státní půdy podle § 12</b> — tam prodává Státní pozemkový úřad oprávněné osobě za cenu stanovenou úředně. Je to desetina všech nabídek a cena je jinde: u orné půdy medián 8 Kč/m² proti 74 Kč/m² na trhu, u zahrady 40 proti 791. Smíchané by vyšlo číslo, které neplatí ani pro stát, ani pro trh. Ty nabídky na webu zůstávají, jen neurčují „obvyklou cenu".</p>
            <p class="rules-note"><b>Kraj se do tabulky dostane, až je z čeho počítat:</b> potřebujeme aspoň ${MIN_PRICE} nabídek zemědělské půdy, u kterých cena za metr nepřekročí 500&nbsp;Kč. Dražší pole už je fakticky stavební parcela — a třeba v Praze je takových většina, proto tam obvyklá cena pole nevyjde.</p>
            <p class="rules-note"><b>Spoluvlastnické podíly se započítávají</b>, ale přepočtené: cena se dělí výměrou, která kupujícímu připadne, ne celou parcelou. U podílu 1/6 je tedy cena za metr šestkrát vyšší než při naivním dělení. Když velikost podílu inzerát neuvádí, nabídka se do mediánu nedostane vůbec — vymyslet si ji nelze. Kraje se počítají jen ze zemědělské půdy, aby se nemíchala s dražšími stavebními parcelami; vyhledávač výš ukazuje medián za celý okres, protože menší celek by byla hrstka nabídek.</p>
${maTrh ? `            <p class="rules-note">Do podílu „po N dnech pryč" jdou <b>jen nabídky, které jsme mohli sledovat celých N dní</b> — proto je u každého čísla napsané, z kolika. „Pryč" znamená, že nabídka zmizela ze zdroje; nemusí to znamenat prodáno, mohla být i stažena.</p>
${AT.median === null ? `            <p class="rules-note"><b>Průměrnou dobu prodeje tu nenajdete</b>, protože by to byla nepravda. Okno je ${fmt(AT.okno.dni)} dní a ${fmt(AT.sledovano.zivych)} <b>sledovaných</b> nabídek na trhu pořád je — u většiny z nich ještě nevíme, jak dlouho tam nakonec budou. Medián jen z těch, co už zmizely, by vyšel krátký: zmizely přece ty rychlé. Statistika tomu říká <b>cenzurování zprava</b>. Až okno povyroste a většina sledovaných nabídek skončí, bude se dát spočítat i medián — do té doby ne.</p>`
              : `            <p class="rules-note"><b>Medián doby na trhu je ${fmt(AT.median)} dní</b>, a to už se říct dá: počítá se z ${fmt(AT.medianZKohorty.zKolika)} nabídek, které jsme mohli sledovat celých ${fmt(AT.medianZKohorty.dni)} dní, a ${fmt(AT.medianZKohorty.pryc)} z nich za tu dobu zmizelo — tedy víc než půlka. Nabídky, které pořád visí, se nevynechávají: počítají se jako „déle než ${fmt(AT.medianZKohorty.dni)} dní". <b>Průměrnou dobu prodeje tu ale ani teď nenajdete</b> — medián jen z těch, co už zmizely, by vyšel krátký (zmizely přece ty rychlé) a statistika tomu říká <b>cenzurování zprava</b>. A „pryč" pořád znamená zmizelo ze zdroje, ne prodáno.</p>`}` : ''}
          </details>`;

  /* ===== DRUH ROZHODUJE VÍC NEŽ COKOLI JINÉHO =====================
     Stránka se ptá „Kolik stojí pozemek?" a odpovídala jedním číslem:
     mediánem zemědělské půdy. Jenže to číslo platí pro jednu ze čtyř
     skupin. Naměřeno 2. 11. na vlastních datech webu (tedy po všech
     výhradách v metodice — bez § 12, dražeb a exekucí):

       Stavební          2 923 Kč/m²   (235 nabídek, polovina 1 398–5 882)
       Zahrada             783         ( 35,              75–2 288)
       Zemědělská půda      45         (1 086,            36–66)
       Lesní pozemek        30         ( 84,              21–50)

     To je 97× rozdíl mezi prvním a posledním řádkem. Proti tomu je
     pohyb v čase nicotný: celostátní řada orné půdy se za 50 dní
     pohnula o 0,4 % a z 130 sledovaných řad se 29 nehnulo ani o 5 %.
     Stránka tedy ukazovala to, co se skoro nemění, a mlčela o tom,
     co rozhoduje.

     PROČ SDÍLENÁ LINEÁRNÍ STUPNICE, KDYŽ MALÉ PRUHY SKORO NEJSOU VIDĚT.
     Protože právě to je ta informace: zemědělská půda je 1,5 % délky
     stavební. Kdyby měl každý řádek vlastní měřítko, vypadaly by
     všechny stejně dlouhé a rozdíl, kvůli kterému ta karta vzniká, by
     zmizel. Aby se přitom nic neztratilo oku, nese KAŽDÝ řádek své
     číslo i rozpětí slovem — pruh je ilustrace, ne jediný nosič.
     Spodní mez 1,5 % drží i nejlevnější řádek viditelný.

     Rozpětí čtvrtin u sebe není ozdoba: u zemědělské půdy je úzké
     (36–66), u zahrady širší než samo číslo (75–2 288). To čtenáři
     říká, kterému mediánu smí věřit a kterému ne. */
  const DRUHY_PORADI = ['Stavební', 'Zahrada', 'Zemědělská půda', 'Lesní pozemek'];
  const druhyData = DRUHY_PORADI
    .map((jm) => ({ jm, s: priceNational[jm] }))
    .filter((x) => x.s && x.s.med > 0);
  const druhyMax = druhyData.length ? Math.max(...druhyData.map((x) => x.s.med)) : 0;
  const druhyRadky = druhyData.map((x) => {
    /* SPODNÍ MEZ JE 0,6 %, NE 1,5 %. S 1,5 % vyšla zemědělská půda
       (45 Kč/m², tedy 1,5 %) i les (30 Kč/m², 1,0 %) na stejných
       5 px — dvě různé hodnoty se stejnou délkou, což je přesně ta
       lež, kterou má stupnice vyloučit. Naměřeno na 390 i 1 280 px.
       Na 0,6 % se skutečná data nezarovnávají vůbec (nejmenší řádek
       je 1,0 %); mez zůstává jen jako pojistka, aby budoucí velmi
       levný druh nezmizel úplně. */
    const sirka = Math.max(0.6, (x.s.med / druhyMax) * 100);
    return `            <li class="drh-radek">
              <span class="drh-jmeno">${esc(x.jm)}</span>
              <b class="drh-cislo">${fmt(x.s.med)} Kč/m²</b>
              <span class="drh-pas" aria-hidden="true"><i style="width:${sirka.toFixed(1)}%"></i></span>
              <span class="drh-pasmo">polovina nabídek mezi ${fmt(x.s.lo)} a ${fmt(x.s.hi)} Kč/m² · z ${fmt(x.s.n)} nabídek</span>
            </li>`;
  }).join('\n');
  /* Poměr se počítá, nepíše se od stolu — data se mění každou noc. */
  const druhyPomer = druhyData.length >= 2
    ? Math.round(druhyData[0].s.med / druhyData[druhyData.length - 1].s.med) : 0;
  const druhySekce = !druhyRadky ? '' : `
      <div class="add-card">
        <div class="rules-sect">
          <h2 class="s-ik" id="drh-nadpis"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-druh"/></svg>Cena podle druhu</h2>
          <p class="rules-note">${druhyPomer >= 2 ? `Stavební parcela stojí za metr <b>${fmt(druhyPomer)}×</b> víc než les. ` : ''}Jedna „cena pozemku" proto neexistuje.</p>
          <ul class="drh-seznam" aria-labelledby="drh-nadpis">
${druhyRadky}
          </ul>
        </div>
      </div>`;

  const natZ = priceNational[key];
  const title = 'Ceny pozemků v ČR — kolik stojí m² půdy | Parcelka';
  const desc = `Kolik stojí metr čtvereční pozemku v Česku? Orientační medián cen z aktuálních nabídek podle druhu a kraje.${natZ?' Zemědělská půda medián '+fmt(natZ.med)+' Kč/m².':''}`;
  const jsonld = {"@context":"https://schema.org","@type":"CollectionPage","name":"Ceny pozemků v ČR","inLanguage":"cs","description":"Orientační medián cen pozemků (Kč/m²) podle druhu a kraje z aktuálních nabídek.","mainEntityOfPage":`https://www.parcelaka.cz/${file}`,"publisher":{"@type":"Organization","name":"Parcelka"}};
  const crumbs=[{name:'Pozemky',href:'index.html',abs:SITE},{name:'Ceny pozemků',abs:SITE+file}];

  /* Mapová knihovna tu NENÍ. Barevná mapa okresů ze stránky zmizela,
     když ji vystřídal vyhledávač lokality — jen `sMapou: true` tu zůstalo
     stát, takže si 100 % návštěvníků téhle stránky stahovalo 14,5 kB
     mapového stylopisu (a ten blokuje vykreslení) a značku pro knihovnu,
     kterou tu nikdo nečte: skript, který `pk-leaflet` čte, je
     js/pozemek.js a ten se sem nenačítá. */
  const html = head(title,desc,file,jsonld,crumbs,'cena-pozemku.png') + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Ceny pozemků · celá ČR</div>
      <h1>Kolik stojí pozemek?</h1>
      <!-- Podnadpis ODPOVÍDÁ na otázku z nadpisu, místo aby sliboval, co
           je níž. Dřív tu stálo jedno číslo (medián zemědělské půdy),
           jenže to platí pro jednu ze čtyř skupin — a kdo hledá
           stavební parcelu, dostal odpověď o 65× vedle. Teď jsou tu
           dva krajní druhy, takže je hned vidět, že jedna „cena
           pozemku" neexistuje. Rozpad na všechny čtyři je v kartě
           „Nejdřív druh, potom místo" hned pod pásem. -->
      <p class="sub">${druhyData.length >= 2 ? `Stavební parcela <b>${fmt(druhyData[0].s.med)} Kč/m²</b>, les <b>${fmt(druhyData[druhyData.length - 1].s.med)} Kč/m²</b>. Napište níž svou obec a uvidíte ceny u vás.` : (natZ ? `Zemědělská půda stojí obvykle <b>${fmt(natZ.med)} Kč/m²</b>. Napište níž svou obec a uvidíte ceny u vás.` : 'Napište svou obec a uvidíte, kolik stojí půda u vás.')}</p>
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">
      <!-- NEJDŘÍV TO, PROČ SEM ČLOVĚK PŘIŠEL.
           Majitel 7. 11.: „nedává to lidem, co by chtěli, mělo by to
           tam být rovnou." Měl pravdu: stránka se jmenuje „Kolik stojí
           pozemek?" a odpověď PRO TOHO ČTENÁŘE — kolik stojí půda
           u něj — byla až třetí karta, pod dvěma kartami celostátních
           statistik. Ty statistiky jsou zajímavé, ale jsou to čísla
           o trhu; člověk sem jde se svou obcí.
           Pořadí je teď: moje obec → podle druhu → podle kraje →
           jak rychle nabídky mizí → graf v čase → metodika. Od
           nejosobnějšího k nejobecnějšímu. -->
      <div class="add-card">
        <div class="rules-sect">
          <h2 class="s-ik" id="ceny-hledat-nadpis"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-zamerit"/></svg>Kolik stojí půda u vás</h2>
          <!-- Žádný odstavec s návodem: co se má napsat, říká samo pole
               („Třeba Benešov nebo Zdice"), a že je výsledek za celý
               okres, stojí v metodice dole. Věta navíc tady znamenala
               tři řádky textu nad jedním polem. -->
          <div class="cenh">
            <div class="cenh-pole">
              <svg class="ik cenh-lupa" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-lupa"/></svg>
              <input type="text" id="cenh-vstup" role="combobox" autocomplete="off"
                aria-expanded="false" aria-autocomplete="list" aria-controls="cenh-navrhy"
                aria-labelledby="ceny-hledat-nadpis" placeholder="Třeba Benešov nebo Zdice">
              <!-- Nabídka patří DOVNITŘ pole, ne vedle něj: plave na
                   top:100 % a to se počítá z nejbližšího polohovaného rodiče.
                   Vedle pole by to byla celá .cenh včetně karty s výsledkem,
                   takže by návrhy skočily až pod ni. -->
              <ul class="cenh-navrhy" id="cenh-navrhy" role="listbox" hidden></ul>
            </div>
            <div class="cenh-vysledek" id="cenh-vysledek" role="status" aria-live="polite"></div>
          </div>
        </div>
      </div>

${druhySekce}

      <!-- GRAF CENOVÉ HLADINY ZA CELOU ČR. Byl na 91 stránkách okresů
           a krajů, ale na stránce, která je přímo o cenách, chyběl — a to
           je ta nejpodivnější díra: data pro celostátní řadu v
           data/historie-cen.json ležela od začátku (osm řad podle druhu,
           z toho čtyři dost klidné na kreslení), jen je nikdo nežádal.
           Je to TENTÝŽ prvek i skript jako na okresech, žádný druhý
           výpočet; řadu si vybere js/graf-cen.js sám podle toho, která je
           nejlépe doložená, a když by žádná klidná nebyla, nenakreslí nic
           — ani prázdný rámeček. Stojí hned pod podnadpisem, protože ten
           říká dnešní hladinu a graf k ní dodává, kam se hýbe. -->

${krajeSekce}

${sekceTrhu}

      <!-- GRAF AŽ TADY, A S VLASTNÍ OTÁZKOU NAD SEBOU.
           Stával hned pod podnadpisem jako první věc na stránce. Jenže
           naměřeno 2. 11.: celostátní řada orné půdy se za 50 dní
           pohnula o 0,4 % a z 130 sledovaných řad se 29 nehnulo ani
           o 5 %. Byla to tedy nejklidnější věc na stránce na nejlepším
           místě — a čtenář pod ní četl pět řádků o tom, proč se čísla
           v grafu a nad grafem nerovnají.
           Nemaže se: archiv roste od 14. 9. 2026 a za rok tu bude co
           číst. Jen stojí za tím, co se opravdu mění (druh, kraj),
           a má NADPIS S OTÁZKOU, na kterou odpovídá. Plochá čára pak
           není díra, ale odpověď „skoro nic se neděje". -->
      <div class="add-card">
        <div class="rules-sect">
          <h2 class="s-ik" id="cenc-nadpis"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-kalendar"/></svg>Mění se ceny v čase?</h2>
          <p class="rules-note">Zatím skoro ne. Sledujeme nabídky teprve od&nbsp;září&nbsp;2026, takže na závěry o trhu je brzy. Čára níž ukazuje, že se hladina drží.</p>
          <div data-graf-cen data-uroven="cr" data-kde="${osaz('v celé ČR')}"></div>
        </div>
      </div>

${metodika}

      <div class="add-cross">
        <div class="acx-copy">
          <h3>Najděte konkrétní pozemek</h3>
          <p>Ceny přímo v místě, které vás zajímá — s prokliky do katastru.</p>
        </div>
        <a href="index.html#mapa" class="btn-primary btn-glow">Otevřít mapu<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

${razitkoCerstvosti}

      <p class="okr-more okr-mezi">Souvisí: <a href="na-co-mam-pozemek.html">na co mám podle rozpočtu</a> · <a href="kolik-stoji-koupe-pozemku.html">náklady při koupi</a> · <a href="stavebni-vs-zemedelsky-pozemek.html">stavební vs. zemědělský pozemek</a> · <a href="pozemky-podle-okresu.html">pozemky podle regionu</a>.</p>

    </div>
  </section>

</main>
` + footer({ graf: true }) + `<script src="js/hledani.js?${V.hledani}" defer></scr` + `ipt>
<script src="js/ceny-hledani.js?${V.cenyHledani}" defer></scr` + `ipt>
`;
  write(file, html);
}

// ---------- ROZCESTNÍK ----------
/* KOLIK JICH JE NA MAPĚ, NE KOLIK JICH MÁ OKRESNÍ STRÁNKU.
   Stálo tu `okresPages.reduce(...)`, tedy součet přes okresy, kterým
   stránka vznikla — jenže ta vzniká až od tří nabídek (MIN_OKRES).
   Nabídky z okresů pod tou mezí se tak do čísla nepočítaly, ačkoli
   věta vedle nich říká „na jedné mapě" a na mapě jsou.
   NAŠLO SE TO DATEM: 28. 10. vypršel termín dražbě na Mostecku, okres
   spadl ze tří nabídek na dvě, jeho stránka zanikla — a rozcestník
   začal hlásit 1 898 místo 1 900. Ohlásil to test-data, který drží
   pásmo „nikdy víc, než kolik jich v datech je, a nikdy míň, než
   kolik jich po odečtení prošlých dražeb zbývá".
   Podhodnocovat vlastní nabídku je u webu na prodej ta horší ze dvou
   možných chyb. Počet krajů a okresů vedle zůstává podle STRÁNEK —
   ten o stránkách opravdu mluví. */
/* MNOŽINA A SOUČET Z JEDNOHO ZDROJE: součet je její délka, takže se
   nemohou rozejít, a slovo se vybírá z téže množiny (§ 420). */
const vsechnyVypsane = Object.keys(byOkres).reduce((a,ok)=>a.concat(byOkres[ok]),[]);
const totalListed = vsechnyVypsane.length;
let krajGrid = '';
for(const k of eligibleKraj){
  const m=KRAJ_META[k];
  krajGrid += `            <a href="${krajFile(k)}">${esc(m.disp)} <span>${byKraj[k].length} ${pluralNabidky(byKraj[k].length, byKraj[k])}</span></a>\n`;
}
okresPages.sort((a,b)=>KRAJ_ORDER.indexOf(a.kraj)-KRAJ_ORDER.indexOf(b.kraj) || b.count-a.count);
let okresBody='', lastKraj=null;
for(const p of okresPages){
  if(p.kraj!==lastKraj){
    if(lastKraj!==null) okresBody += `          </div>\n`;
    const kd = (KRAJ_META[p.kraj]||{}).disp || (p.kraj+' kraj');
    const kh = hasKrajPage.has(p.kraj) ? `<a href="${krajFile(p.kraj)}">${esc(kd)}</a>` : esc(kd);
    okresBody += `          <h3 class="okr-kraj-h">${kh}</h3>\n          <div class="okr-index-grid">\n`;
    lastKraj=p.kraj;
  }
  okresBody += `            <a href="${p.file}">${esc(p.okres)} <span>${p.count} ${pluralNabidky(p.count, byOkres[p.okres])}</span></a>\n`;
}
if(lastKraj!==null) okresBody += `          </div>\n`;

/* Rozcestník podle rozpočtu. Odkazuje se jen na stránky, které dnes
   opravdu vznikly (ROZPOCTY má mez MIN_ROZPOCET) — jinak by to byl
   mrtvý odkaz z nejnavštěvovanějšího rozcestníku webu. */
let rozpocetGrid = '';
for (const r of rozpocetStranky) {
  const popis = (ROZPOCTY.find((x) => x.strop === r.strop) || {}).popis || '';
  rozpocetGrid += `            <a href="${r.soubor}">Do ${esc(popis)} <span>${fmt(r.count)} ${pluralNabidky(r.count, r.list)}</span></a>\n`;
}

const idxTitle='Pozemky podle krajů a okresů — celá ČR | Parcelka';
const idxDesc=`Přehled pozemků v ${krajPages.length} krajích a ${okresPages.length} okresech Česka — prodeje, dražby a exekuce z veřejných zdrojů na jedné mapě. Vyberte region a prohlédněte si aktuální nabídky.`;
const idxJsonld={"@context":"https://schema.org","@type":"CollectionPage","name":"Pozemky podle krajů a okresů","inLanguage":"cs","description":idxDesc,"mainEntityOfPage":"https://www.parcelaka.cz/pozemky-podle-okresu.html","publisher":{"@type":"Organization","name":"Parcelka"}};
const idxCrumbs=[{name:'Pozemky', href:'index.html', abs:SITE},{name:'Pozemky podle krajů a okresů', abs:SITE+'pozemky-podle-okresu.html'}];
const idxHtml = head(idxTitle,idxDesc,'pozemky-podle-okresu.html',idxJsonld,idxCrumbs) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Pozemky podle regionu</div>
      <h1>Pozemky podle krajů a okresů.</h1>
      <p class="sub">Vyberte kraj nebo okres a prohlédněte si aktuální nabídky pozemků — prodeje, dražby i exekuce z veřejných zdrojů. Pokryto <b>${krajPages.length} krajů</b> a <b>${okresPages.length} okresů</b>, přes <b>${fmt(totalListed)} ${pluralNabidky(totalListed, vsechnyVypsane)}</b> na jedné mapě.</p>
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

      <p class="okr-more okr-zacatek">Vracíte se? Podívejte se, <a href="nove-pozemky.html">co je na trhu nového</a> — nově přidané pozemky a nabídky, u kterých klesla cena.</p>

      <div class="add-cross">
        <div class="acx-copy">
          <h2>Nechcete vybírat region?</h2>
          <p>Otevřete celou mapu Česka a filtrujte podle ceny, výměry i druhu pozemku.</p>
        </div>
        <a href="index.html#mapa" class="btn-primary btn-glow">Otevřít mapu<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

      <div class="add-card">
        <div class="rules-sect">
          <h2>Podle kraje</h2>
          <div class="okr-index-grid">
${krajGrid}          </div>
        </div>
      </div>

      <div class="add-card">
        <div class="rules-sect">
          <h2>Podle okresu</h2>
${okresBody}
        </div>
      </div>

      <div class="add-card">
        <div class="rules-sect">
          <h2>Celky, ne jednotlivé parcely</h2>
          <p class="rules-note">Pět hektarů v jednom kuse je něco jiného než pět hektarů po okrese. <a href="pozemky-pohromade.html">Víc pozemků pohromadě</a> — místa, kde je zrovna na prodej několik nabídek do ${BLOKY.MEZ_METRU} metrů od sebe.</p>
        </div>
      </div>

      <!-- NEŽ NĚCO PODEPÍŠETE. Tyhle články na webu byly, ale nevedl na
           ně odkaz odnikud: „Jak koupit pozemek od obce" měl nula
           příchozích odkazů a přitom stál v sitemap, takže ho web
           nabízel vyhledávačům a vlastním návštěvníkům ne. Rádce na
           stránce pozemku na část z nich odkazuje, jenže jen podmíněně
           podle druhu nabídky — a nabídek typu „od obce" je v datech
           dnes nula, takže ta větev nikdy nenastane. -->
      <div class="add-card">
        <div class="rules-sect">
          <h2>Než něco podepíšete</h2>
          <p class="rules-note">Co si u pozemku ověřit a kolik koupě doopravdy stojí.</p>
          <div class="okr-index-grid">
            <a href="kolik-stoji-koupe-pozemku.html">Kolik stojí koupě <span>daň, poplatky, vklad</span></a>
            <a href="list-vlastnictvi-katastr.html">List vlastnictví <span>co na něm hledat</span></a>
            <a href="kupni-smlouva-pozemek.html">Kupní smlouva <span>podklad a návrh na vklad</span></a>
            <a href="pozemek-od-obce.html">Pozemek od obce <span>záměr, lhůta, nabídka</span></a>
            <a href="pristupova-cesta-pozemek.html">Přístupová cesta <span>bez ní se nestaví</span></a>
            <a href="vecne-bremeno-pozemek.html">Věcné břemeno <span>co omezuje užívání</span></a>
            <a href="uzemni-plan-pozemek.html">Územní plán <span>co se tam smí</span></a>
            <a href="stavebni-vs-zemedelsky-pozemek.html">Stavební, nebo zemědělský <span>a co to znamená</span></a>
            <a href="hypoteka-na-pozemek.html">Hypotéka na pozemek <span>kdy ji banka dá</span></a>
            <a href="exekuce-pozemku.html">Exekuce a dražba <span>jak to probíhá</span></a>
          </div>
        </div>
      </div>

${rozpocetGrid ? `      <div class="add-card">
        <div class="rules-sect">
          <h2>Podle rozpočtu</h2>
          <p class="rules-note">Když víte, kolik máte, ale ne kde hledat. U každé částky je i to, kolik z nabídek v ní jsou opravdu stavební pozemky.</p>
          <div class="okr-index-grid">
${rozpocetGrid}          </div>
          <p class="okr-more"><a href="na-co-mam-pozemek.html">Zadat vlastní částku →</a></p>
        </div>
      </div>
` : ''}
    </div>
  </section>

</main>
` + footer();
write('pozemky-podle-okresu.html', idxHtml);

/* ---------- VÍC POZEMKŮ POHROMADĚ ---------------------------------
   Kdo kupuje půdu, nekupuje tvar parcely, ale výměru na jednom místě.
   Stránka pozemku to u sebe říká (ostrůvek pz-blok-data), ale projít
   kvůli tomu dva tisíce stránek nikdo nebude — tahle stránka ta místa
   vypisuje najednou, od největší celkové výměry.

   MEZ JSOU ČTYŘI NABÍDKY, ne tři jako na stránce pozemku. Tam je blok
   poznámka u konkrétní parcely a trojice stojí za zmínku; tady je to
   celý výpis a trojic je 32 ze 47 — stránka by z nich byla seznam
   drobností a to podstatné (Doksy 15,8 ha, Bakov 14,4 ha) by se v nich
   ztratilo. Naměřeno na dnešních datech: shluků o 3+ je 47, o 4+ je 15.

   SE SLOVY SE TU ŠETŘÍ: netvrdí se, že parcely spolu sousedí (na to by
   byly potřeba hranice z katastru) ani že se dají koupit najednou. */
const CELKY_NEJMENE = 4;
const celky = BLOKY.shluky(aktualni)
  .filter((g) => g.length >= CELKY_NEJMENE)
  .map((g) => {
    const vymera = g.reduce((x, o) => x + (o.area > 0 ? o.area : 0), 0);
    const cena = g.every((o) => o.price > 0) ? g.reduce((x, o) => x + o.price, 0) : null;
    const obce = [...new Set(g.map((o) => o.place))];
    const typy = [...new Set(g.map((o) => o.type))];
    return { g, vymera, cena, obce, typy, okres: g[0].okres,
      podilu: g.filter((o) => o.podil).length,
      /* Jen podíly, u kterých je sečtená výměra opravdu celá parcela —
         u ostatních je to už ta podílová (viz `vymera_podilu`). */
      podiluCele: g.filter((o) => o.podil && !o.vymera_podilu).length };
  })
  .sort((a, b) => b.vymera - a.vymera);

if (celky.length) {
  const haText = (m2) => (m2 >= 10000
    ? `${(m2 / 10000).toFixed(m2 >= 100000 ? 1 : 2).replace('.', ',')} ha`
    : `${fmt(Math.round(m2))} m²`);
  let karty = '';
  for (const c of celky) {
    const nadpis = c.obce.length === 1 ? c.obce[0] : `${c.obce[0]} a okolí`;
    const radky = c.g.slice().sort((a, b) => (b.area || 0) - (a.area || 0)).map((o) => {
      /* STRANKY mapuje na ZÁZNAM, ne na jméno souboru — `${str}` by do
         odkazu vepsalo „[object Object]". Chytil to test-staticka. */
      const str = STRANKY.get(klicNabidky(o));
      const popis = `${o.druh || 'pozemek'} · ${o.area ? fmt(o.area) + ' m²' : 'výměra neuvedena'}`
        + (o.price > 0 ? ` · ${fmt(o.price)} Kč` : '')
        + (o.podil ? ' · podíl' : '');
      return (str && str.soubor)
        ? `              <li><a href="${attr(str.soubor)}">${esc(o.place)}</a> — ${esc(popis)}</li>`
        : `              <li>${esc(o.place)} — ${esc(popis)}</li>`;
    }).join('\n');
    karty += `      <div class="add-card">
        <div class="rules-sect">
          <h2>${esc(nadpis)} — ${c.g.length} ${pluralNabidky(c.g.length, c.g)} do ${BLOKY.MEZ_METRU} m od sebe</h2>
          <p class="rules-note">Okres <a href="pozemky-okres-${slug(c.okres)}.html">${esc(c.okres)}</a> · dohromady <b>${esc(haText(c.vymera))}</b>${c.cena !== null ? ` za <b>${fmt(c.cena)} Kč</b>` : ' (u některé z nabídek chybí cena, takže se nesčítá)'}${c.podilu ? ` · ${fmt(c.podilu)} z nich ${c.podilu === 1 ? 'je spoluvlastnický podíl' : 'jsou spoluvlastnické podíly'}${c.podiluCele ? `, a u ${c.podiluCele === 1 ? 'jednoho z nich je výměra' : `${fmt(c.podiluCele)} z nich jsou výměry`} za celé parcely` : ''}` : ''}.</p>
          <ul class="rule-list">
${radky}
          </ul>
        </div>
      </div>
`;
  }
  /* Totéž u bloků: nejdřív množina, počet je její délka (§ 420). */
  const vsechnyVBlocich = celky.reduce((a, c) => a.concat(c.g), []);
  const celkemNabidek = vsechnyVBlocich.length;
  const celkemHa = celky.reduce((x, c) => x + c.vymera, 0) / 10000;
  const cTitle = 'Víc pozemků pohromadě — kde se prodává celý blok | Parcelka';
  const cDesc = `Místa, kde je na prodej několik pozemků do ${BLOKY.MEZ_METRU} metrů od sebe — ${celky.length} lokalit, `
    + `${celkemNabidek} nabídek, dohromady ${celkemHa.toFixed(0)} ha. Z veřejných zdrojů.`;
  const cJson = {"@context":"https://schema.org","@type":"CollectionPage","name":"Víc pozemků pohromadě","inLanguage":"cs",
    description: cDesc, mainEntityOfPage: SITE + 'pozemky-pohromade.html',
    publisher:{"@type":"Organization","name":"Parcelka"}};
  const cCrumbs = [{ name:'Pozemky', href:'index.html', abs:SITE },
    { name:'Víc pozemků pohromadě', abs: SITE + 'pozemky-pohromade.html' }];
  const cHtml = head(cTitle, cDesc, 'pozemky-pohromade.html', cJson, cCrumbs) + `
<main id="obsah">

  <section class="okr-hero">
    <div class="okr-band">
    <div class="wrap okr-wrap">
      <!-- CESTA ZPÁTKY NA VÝPIS. Do 1. 11. ji 103 krajských,
           okresních a druhových stránek nemělo ŽÁDNOU: ven vedla jen
           značka v liště a hamburger, tedy nic, co by bylo napsané
           slovem. Majitel 1. 11.: „Zpět na pozemky by mělo být všude a více
           viditelné, udělej z toho tlačítko."
           NÁPIS SE 9. 11. ZMĚNIL na „Zpět na nabídky". Web tehdy vedl
           3 428 nabídek a 1 311 z nich nebyl pozemek — byty, domy,
           garáže, chaty, areály —, takže slovo „pozemky" o cíli lhalo.
           Majitel: „nápisy typu zpět na pozemky nedávají smysl v tomhle
           stádiu webu." Tlačítko zůstalo, změnilo se jen slovo.
           Stojí nad obočím, ne pod nadpisem: první věc v pásu je
           „kde jsem", a hned za ní „kudy ven". -->
      <a href="index.html#mapa" class="zpet-btn okr-zpet"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>Zpět na nabídky</a>
      <div class="eyebrow"><span class="live-dot"></span>Celky, ne jednotlivé parcely</div>
      <h1>Víc pozemků pohromadě.</h1>
      <p class="sub">Pět hektarů v jednom kuse je něco jiného než pět hektarů roztroušených po okrese. Tady jsou místa, kde je zrovna na prodej <b>několik pozemků do ${BLOKY.MEZ_METRU} metrů od sebe</b> — ${fmt(celky.length)} ${sklon(celky.length, 'lokalita', 'lokality', 'lokalit')}, ${fmt(celkemNabidek)} ${pluralNabidky(celkemNabidek, vsechnyVBlocich)}, dohromady <b>${celkemHa.toFixed(0)} ha</b>.</p>
    </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap okr-wrap">

      <div class="add-card okr-zacatek">
        <div class="rules-sect">
          <h2>Co tenhle seznam je a co není</h2>
          <p class="rules-note">Měří se <b>vzdušná čára mezi nabídkami</b>, ne hranice parcel — ty bychom museli mít z katastru a nemáme je. <b>Netvrdíme tedy, že spolu pozemky sousedí</b>, ani že se dají koupit najednou: každý může prodávat někdo jiný a každý za svých podmínek.</p>
          <p class="rules-note">Nabídky se spojují do ${BLOKY.MEZ_METRU} m, a to <b>řetězově</b>: když A a B dělí 200 m a B a C taky, je to jedna lokalita, i když od A k C je 400 m. Tak se chová pás parcel podél cesty. Vypisují se lokality, kde jsou aspoň <b>${CELKY_NEJMENE} nabídky</b>.</p>
          <p class="rules-note">U <b>spoluvlastnického podílu</b> se kupuje zlomek pozemku; u části z nich je v inzerátu výměra celé parcely, a kde taková ve skupině je, stojí to u součtu. Celková cena se sčítá, jen když ji má <b>každá</b> nabídka ve skupině.</p>
        </div>
      </div>

${karty}
      <div class="add-cross">
        <div class="acx-copy">
          <h3>Chcete vidět, kde přesně leží?</h3>
          <p>Na mapě jsou všechny nabídky pohromadě — můžete si kolem nich rovnou obkreslit výběr.</p>
        </div>
        <a href="index.html#mapa" class="btn-primary btn-glow">Otevřít mapu<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vpravo"/></svg></a>
      </div>

    </div>
  </section>

</main>
` + footer();
  write('pozemky-pohromade.html', cHtml);
  console.log(`  Víc pozemků pohromadě: ${celky.length} lokalit, ${celkemNabidek} nabídek, ${celkemHa.toFixed(0)} ha.`);
}

// ---------- SITEMAP ----------
const staticUrls=[
  {loc:'',cf:'daily',pr:'1.0'},
  {loc:'pridat.html',cf:'weekly',pr:'0.8'},
  {loc:'pozemky-podle-okresu.html',cf:'weekly',pr:'0.9'},
  {loc:'drazby-pozemku-nabidky.html',cf:'weekly',pr:'0.7'},
  {loc:'drazby-pozemku.html',cf:'monthly',pr:'0.7'},
  {loc:'exekuce-pozemku.html',cf:'monthly',pr:'0.7'},
  {loc:'kolik-stoji-koupe-pozemku.html',cf:'monthly',pr:'0.7'},
  {loc:'kupni-smlouva-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'pozemek-od-obce.html',cf:'monthly',pr:'0.7'},
  {loc:'pristupova-cesta-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'stavebni-vs-zemedelsky-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'list-vlastnictvi-katastr.html',cf:'monthly',pr:'0.7'},
  {loc:'vecne-bremeno-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'hypoteka-na-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'na-co-mam-pozemek.html',cf:'weekly',pr:'0.8'},
  /* Mění se při každém běhu robota (čtyřikrát denně) — proto `daily`
     a vysoká priorita: je to nejčerstvější obsah na webu. */
  {loc:'nove-pozemky.html',cf:'daily',pr:'0.8'},
  {loc:'pozemky-pohromade.html',cf:'daily',pr:'0.7'},
  {loc:'uzemni-plan-pozemek.html',cf:'monthly',pr:'0.7'},
  {loc:'cena-pozemku.html',cf:'weekly',pr:'0.8'},
  {loc:'data.html',cf:'daily',pr:'0.5'},
  {loc:'radce.html',cf:'monthly',pr:'0.7'},
  /* Stránka pro realitní kanceláře — ta, kterou jim majitel posílá.
     Do mapy webu patří: je to vstupní stránka pro vyhledávače, ne
     přestupní stanice na pridat.html jako dřív. */
  {loc:'inzerce.html',cf:'monthly',pr:'0.6'},
  {loc:'pravidla-inzerce.html',cf:'monthly',pr:'0.4'},
  {loc:'podminky.html',cf:'yearly',pr:'0.3'},
  {loc:'ochrana-udaju.html',cf:'yearly',pr:'0.3'},
  {loc:'kontakt.html',cf:'yearly',pr:'0.3'},
];
/* <lastmod> DO MAPY WEBU.
   Mapa webu měla 2 051 adres, u všech `changefreq` a u žádné `lastmod`.
   Google `changefreq` ignoruje (píše to v dokumentaci) a řídí se
   `lastmod` — vyhledávač tedy neměl z čeho poznat, která z dvou tisíc
   stránek se dnes změnila.

   Datum musí být PRAVDA o té stránce, ne čas sestavení. Kdyby se u všech
   adres měnilo každý den, je to lež, kterou se vyhledávač naučí
   přehlížet — a mapa webu pak neříká nic, i když vypadá bohatěji.
   Proto dva různé zdroje:

   • VÝPISOVÉ stránky (kraje, okresy, druhy, rozpočty, dražby,
     rozcestníky) se opravdu mění s každou dávkou dat, protože vypisují
     nabídky. Jejich datum je den té dávky — `data.updated`.
   • RUČNÍ stránky (rádce, právní, kontakt) se mění, jen když je někdo
     přepíše. Jejich datum je den posledního commitu, který ten soubor
     změnil. V CI je klon zkrácený, takže se historie nemusí sahat
     dost hluboko — pak se datum vynechá, protože vynechané `lastmod`
     je přípustné, zatímco vymyšlené ne. */
const DAVKA = String(data.updated || '').slice(0, 10) || null;
/* DATUM RUČNÍ STRÁNKY. Nejdřív jsem ho bral z `git log -1 --format=%cs`
   — a `test-oprav` to vzápětí odhalila: ta zkouška zkopíruje repozitář
   do dočasné složky, pustí tam generátory a porovná výsledek. V kopii
   žádný `.git` není, takže se datum nevyplnilo a mapa webu se
   rozcházela. Správně: výstup generátoru nesmí záležet na tom, jestli
   stojí v klonu.
   Datum se proto drží v `data/zmeny-stranek.json` vedle OTISKU obsahu
   té stránky. Při sestavení se otisk přepočítá: když se liší, stránka
   se opravdu změnila a datum je dnešní; když ne, zůstává to staré.
   Soubor se commituje, takže v dočasné kopii vyjde totéž.
   Z otisku se vyřezávají verzovací přívěsky `?v=…`: ty se mění, kdykoli
   se změní jakýkoli styl nebo skript, a to není změna TÉHLE stránky —
   jinak by se po každé úpravě stylopisu rozsvítilo třicet dat naráz. */
const ZMENY = path.join(ROOT, 'data', 'zmeny-stranek.json');
let _zmeny = null, _zmenyPsat = false;
function otiskStranky(soubor){
  try{
    const t = fs.readFileSync(path.join(ROOT, soubor), 'utf8').replace(/\?v=[0-9a-z]+/g, '');
    return createHash('sha1').update(t).digest('hex').slice(0, 12);
  }catch(e){ return null; }
}
function lastmodRucni(soubor){
  if(_zmeny === null){
    try{ _zmeny = JSON.parse(fs.readFileSync(ZMENY, 'utf8')); }catch(e){ _zmeny = {}; }
  }
  const h = otiskStranky(soubor);
  if(!h) return null;
  const dnes = new Date().toISOString().slice(0,10);
  const stare = _zmeny[soubor];
  if(!stare || stare.h !== h){ _zmeny[soubor] = { h, d: dnes }; _zmenyPsat = true; return dnes; }
  return stare.d || dnes;
}
function dopisZmeny(){
  if(!_zmenyPsat || !_zmeny) return;
  const srovnane = {};
  for(const k of Object.keys(_zmeny).sort()) srovnane[k] = _zmeny[k];
  fs.writeFileSync(ZMENY, JSON.stringify(srovnane, null, 1) + '\n');
}
const lm = (d) => (d ? `    <lastmod>${d}</lastmod>\n` : '');
let sm='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
for(const u of staticUrls){
  /* Úvodní stránka a výpisy se mění s daty, i když je soubor v gitu
     starý: vypisují nabídky. Ostatní ruční stránky jdou podle gitu. */
  const podleDat = u.loc === '' || /^(index|nove-pozemky|pozemky-|drazby-pozemku|exekuce-pozemku|data|cena-pozemku|na-co-mam-pozemek)/.test(u.loc);
  sm+=`  <url>\n    <loc>https://www.parcelaka.cz/${proVyhledavac(u.loc)}</loc>\n`
    + lm(podleDat ? DAVKA : lastmodRucni(u.loc))
    + `    <changefreq>${u.cf}</changefreq>\n    <priority>${u.pr}</priority>\n  </url>\n`;
}
/* V sitemapě patří jen KANONICKÉ adresy. Krajská stránka Prahy ukazuje
   jako kanonickou tu okresní (viz poznámka u `kanon` výš), takže by
   vyhledávač z sitemapy dostal adresu, o které mu táž stránka vzápětí
   řekne „kanonická je jiná". Jedna věc řečená dvakrát a jinak. */
for(const p of krajPages){
  if(p.kanon && p.kanon !== p.file) continue;
  sm+=`  <url>\n    <loc>https://www.parcelaka.cz/${proVyhledavac(p.file)}</loc>\n`+lm(DAVKA)+`    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
}
for(const p of okresPages) sm+=`  <url>\n    <loc>https://www.parcelaka.cz/${proVyhledavac(p.file)}</loc>\n`+lm(DAVKA)+`    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>\n`;
/* Stránky podle druhu pozemku. Priorita jako u krajů: je to vstup
   z vyhledávače („les na prodej"), ne odbočka. */
for(const p of druhStranky) sm+=`  <url>\n    <loc>https://www.parcelaka.cz/${proVyhledavac(p.soubor)}</loc>\n`+lm(DAVKA)+`    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
/* Stránky podle rozpočtu („pozemky do 500 tisíc"). Taky vstup z vyhledávače,
   proto táž priorita jako kraje a druhy. */
for(const p of rozpocetStranky) sm+=`  <url>\n    <loc>https://www.parcelaka.cz/${proVyhledavac(p.soubor)}</loc>\n`+lm(DAVKA)+`    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
sm+='</urlset>\n';
dopisZmeny();
write('sitemap.xml', sm);

console.log(`Vygenerováno: ${okresPages.length} okresních + ${krajPages.length} krajských + ${druhStranky.length} podle druhu + ${rozpocetStranky.length} podle rozpočtu + dražby (${drazby.length}) + rozcestník. Sitemap: ${staticUrls.length+krajPages.length+okresPages.length+druhStranky.length+rozpocetStranky.length} URL.`);

/* =====================================================================
   ČÍSLA PŘÍMO V HTML ÚVODNÍ STRÁNKY
   V index.html stálo natvrdo „1900+" a v rozcestníku krajů samé pomlčky
   („Praha —"). Skript je při načtení přepsal, jenže:
     · než se skript stihne spustit, vidí člověk „1900+" a pomlčky,
     · vyhledávač, který stránku čte bez skriptu, vidí totéž — tedy
       u každého kraje prázdno,
     · a „1900+" navíc nesedělo s živým počtem, takže na jedné obrazovce
       byla dvě různá čísla o téže věci.
   Čísla se proto zapisují do HTML při každém běhu robota. Skript je pak
   jen potvrdí, místo aby je doplňoval.
   ===================================================================== */
{
  const idx = path.join(ROOT, 'index.html');
  let h = fs.readFileSync(idx, 'utf8');
  const pred = h;
  /* `aktualni` je už bez duplicit (odstraňují se při načtení, stejně jako
     v aplikaci) a bez dražeb po termínu — a to druhé je tu podstatné:
     tohle číslo stojí v úvodu jako „1 996 pozemků na jedné mapě", kdežto
     mapa pod ním si prošlé dražby odečítá. Dvě různá čísla o téže věci
     na téže obrazovce. */
  const bezDup = aktualni;
  const celkem = bezDup.length;
  const okresu = new Set(bezDup.map((o) => o.okres).filter(Boolean)).size;
  /* MÍSTO ČÍSEL MNOŽINY. Počet je délka, slovo se vybírá z téže
     množiny (§ 420) — jinak by se u kraje psalo „pozemků" i tam, kde
     v tom čísle nějaká nepozemková nabídka je. */
  const nabidkyKraj = {};
  for (const o of bezDup) {
    const k = OKRES_KRAJ[o.okres];
    if (k) (nabidkyKraj[k] = nabidkyKraj[k] || []).push(o);
  }

  /* Uvítací blok s počtem pozemků z index.html zmizel (na přání majitele
     webu: bylo to číslo, které hned pod ním rozepisovaly pilulky, a věta
     o webu nad nástrojem). Doplňování těch dvou čísel tedy taky padá —
     zbyly počty u krajů v rozcestníku, kde jsou pořád na místě. */
  h = h.replace(/(<span class="kj-c mono" data-kraj=")([^"]+)(">)[^<]*(<\/span>)/g,
    (_, a, kraj, b, c) => {
      const n = (nabidkyKraj[kraj] || []).length;
      return a + kraj + b + (n ? `${fmt(n)} ${pluralNabidky(n, nabidkyKraj[kraj] || [])}` : 'zatím žádné') + c;
    });
  /* Dlaždice „Co je nového" nese počet za posledních sedm dní — týž,
     jaký stojí na té stránce. Bere se z jedné proměnné, ne z druhého
     výpočtu. */
  h = h.replace(/(<span class="kj-c mono" data-novinky="7">)[^<]*(<\/span>)/,
    (_, a, b) => a + (novychZaTyden
      ? `${fmt(novychZaTyden)} ${pluralNabidky(novychZaTyden, novychZaTydenNabidky)} za 7 dní`
      : 'za posledních 7 dní') + b);
  if (h !== pred) { fs.writeFileSync(idx, h, 'utf8'); console.log('Čísla v index.html doplněna: ' + fmt(celkem) + ' pozemků, ' + okresu + ' okresů.'); }
}

/* =====================================================================
   SEZNAM OKRESŮ DO 404.html
   Kdo přijde na odkaz pozemku, který už není v nabídce (prodal se, inzerát
   skončil a stránka se smazala), dostane místo holého „nenašli jsme"
   odkaz na svůj okres. Z názvu souboru se ale okres pozná jen porovnáním
   se skutečným seznamem — obojí má pomlčky. Zapisuje se sem proto, aby
   se seznam nerozešel se stránkami okresů, které vznikají o pár řádků výš.
   ===================================================================== */
{
  const cesta = path.join(ROOT, '404.html');
  let h = fs.readFileSync(cesta, 'utf8');
  const pred = h;
  const mapa = {};
  /* Jen okresy, které stránku OPRAVDU mají. Seznam v OKRES_KRAJ je širší
     (je v něm i „Hlavní město Praha", kde se pozemky vedou pod okresem
     „Praha") a odkaz na neexistující stránku by z jedné 404 udělal dvě. */
  for (const okres of [...hasOkresPage].sort()) mapa[slug(okres)] = okres;
  const zapis = JSON.stringify(mapa);
  h = h.replace(/\/\*ZACATEK-OKRESY\*\/[\s\S]*?\/\*KONEC-OKRESY\*\//,
    '/*ZACATEK-OKRESY*/' + zapis + '/*KONEC-OKRESY*/');
  if (h === pred && h.indexOf('/*ZACATEK-OKRESY*/') === -1) {
    console.warn('POZOR: v 404.html chybí značky ZACATEK-OKRESY — seznam okresů se nedoplnil.');
  } else if (h !== pred) {
    fs.writeFileSync(cesta, h, 'utf8');
    console.log('Seznam okresů v 404.html doplněn: ' + Object.keys(mapa).length + ' okresů.');
  }

  /* SEZNAM OKRESŮ DO FORMULÁŘE — VŠECHNY, NE JEN TY S VLASTNÍ STRÁNKOU.
     Okres se v „Přidat pozemek" psal z hlavy do prázdného políčka —
     a překlep v okrese je drahý: podle něj se inzerát zařadí na
     krajskou i okresní stránku, najdou ho uložená hlídání a poměří se
     jeho cena s okolím. Nabídka se proto doplňuje sem.
     BRALA SE ALE ZE ŠPATNÉHO ZDROJE: z `hasOkresPage`, tedy z okresů,
     kterým se zrovna povedlo mít dost nabídek na vlastní stránku
     (MIN_OKRES). Jenže kdo přidává pozemek, ten tam nabídku teprve
     NESE — a čím prázdnější okres, tím spíš. Okres, který klesne pod
     mez, tak z nabídky zmizí právě těm, kdo by ho zaplnili.
     NAŠLO SE TO DATEM: 28. 10. vypršel termín dražbě na Mostecku,
     okres spadl ze tří nabídek na dvě a v nabídce zbylo 76 okresů ze
     77. Prodávající z Mostu si svůj okres neměl jak vybrat. Ohlásila
     to scripts/test-pridat.mjs.
     Zdrojem je proto tabulka okres → kraj z js/ceny.js: správní
     členění státu, které na tom, kolik je kde zrovna nabídek, nezávisí.
     Táž tabulka rozhoduje i o zařazení inzerátu, takže se nemůže
     rozejít s tím, co formulář nabízí. */
  {
    const cestaP = path.join(ROOT, 'pridat.html');
    if (fs.existsSync(cestaP)) {
      let hp = fs.readFileSync(cestaP, 'utf8');
      const predP = hp;
      /* JEDEN OKRES = JEDNA VOLBA. Tabulka zná okres i pod úředním
         jménem („Hlavní město Praha" vedle „Praha"), aby se dalo
         spárovat, co přijde ze zdroje. V nabídce by z toho byl týž
         okres dvakrát — a člověk by si vybral ten, pod kterým web
         nic nevede. Delší jméno odchází tam, kde je kratší jeho
         koncem: to je přesně vztah „úřední tvar × tvar, který web
         píše", a nic jiného v tabulce takhle vedle sebe nestojí. */
      const jmena = Object.keys(OKRES_KRAJ);
      const kanonicke = jmena.filter((j) => !jmena.some((k) =>
        k !== j && OKRES_KRAJ[k] === OKRES_KRAJ[j] && j.endsWith(' ' + k)));
      /* Okresů je 76 a k tomu Praha. Kdyby se tabulka rozešla se
         skutečností, ať to spadne tady, ne až v nabídce, kterou nikdo
         nepřepočítá. Hlídá i scripts/test-pridat.mjs. */
      if (kanonicke.length !== 77) {
        console.error('Nabídka okresů má ' + kanonicke.length + ' položek místo 77 — '
          + 'zkontrolujte OKRES_KRAJ v js/ceny.js.');
        process.exit(1);
      }
      const volby = kanonicke.sort((a2, b2) => a2.localeCompare(b2, 'cs'))
        .map((o) => `<option value="${esc(o)}"></option>`).join('');
      hp = hp.replace(/\/\*ZACATEK-OKRESY-VOLBY\*\/[\s\S]*?\/\*KONEC-OKRESY-VOLBY\*\//,
        '/*ZACATEK-OKRESY-VOLBY*/' + volby + '/*KONEC-OKRESY-VOLBY*/');
      if (hp === predP && hp.indexOf('/*ZACATEK-OKRESY-VOLBY*/') === -1) {
        console.warn('POZOR: v pridat.html chybí značky ZACATEK-OKRESY-VOLBY — nabídka okresů se nedoplnila.');
      } else if (hp !== predP) {
        fs.writeFileSync(cestaP, hp, 'utf8');
        console.log('Nabídka okresů v pridat.html doplněna: ' + [...hasOkresPage].length + ' okresů.');
      }
    }
  }
}
