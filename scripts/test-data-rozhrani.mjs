// Test: popis dat sedí s daty.
//
// Spuštění: node scripts/test-data-rozhrani.mjs   (nepotřebuje prohlížeč)
//
// data/opportunities.json je veřejný soubor — leží na běžné adrese
// a může si ho vzít kdokoli. Doteď u něj ale nebylo napsané NIC: co
// která položka znamená, jak často se mění, co v datech není. Kdo by
// na nich chtěl něco postavit, musel by to hádat ze jmen polí.
//
// Dokumentace, která se rozejde s daty, je HORŠÍ než žádná: podle
// žádné si člověk ověří skutečnost, podle špatné postaví chybu.
// Proto se porovnává v OBOU směrech — pole v datech bez popisu i popis
// bez pole v datech shodí zkoušku.
//
// A hlídá se to, co se dá postavit špatně i při správném popisu: že
// u ceny stojí „nabídková, ne prodejní", a že u podílu je napsané,
// proč cena za metr vychází nízko. To jsou dvě věci, kvůli kterým by
// cizí výpočet nad těmihle daty vyšel nesmyslně.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
function hotovo() {
  console.log('\nPopis dat proti datům');
  console.log(zpravy.join('\n'));
  console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
  if (chyb) { console.log('::error::Popis dat: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
  process.exit(0);
}

const cestaPopis = path.join(KOREN, 'data', 'pole.json');
pravda('popis polí existuje', existsSync(cestaPopis), 'data/pole.json chybí');
if (!existsSync(cestaPopis)) hotovo();
const P = JSON.parse(readFileSync(cestaPopis, 'utf8'));
const D = JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8'));
const nabidky = D.opportunities || [];

/* ---- 1) obousměrně: popis proti datům ---- */
{
  const vDatech = new Map();
  for (const o of nabidky) {
    for (const k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      vDatech.set(k, (vDatech.get(k) || 0) + 1);
    }
  }
  // PŘEDPOKLAD: bez dat by obě kontroly prošly naprázdno
  pravda('je co porovnávat — data mají nabídky a pole',
    nabidky.length > 100 && vDatech.size >= 10,
    `nabídek ${nabidky.length}, polí ${vDatech.size}`);

  const bezPopisu = [...vDatech.keys()].filter((k) => !P.pole[k]);
  pravda('každé pole v datech má popis', bezPopisu.length === 0,
    bezPopisu.join(', ') + ' — kdo si data vezme, musel by hádat');
  /* POLE, KTERÉ SE OBJEVÍ JEN PŘI VÝPADKU ZDROJE, v datech většinu dní
     není — a popsané být musí, protože až se objeví, poteče ven ke
     každému, kdo si soubor vezme (`drzeno_od`, viz §332). Pravidlo
     „popis nesmí mluvit o poli, které v datech není" by takový popis
     zakázalo, takže se takové pole označí v data/pole.json příznakem
     `jenPriVypadku`. Co není tak označené, platí dál beze změny: popis
     navíc je nepřesnost jako dřív. */
  /* A POLE, KTERÉ SE OBJEVÍ TEPRVE AŽ BUDE CO POPSAT. `kat` (co se
     prodává) je od 5. 11. 2026 zapojené v celém webu, ale v datech
     bude až tehdy, až noční robot přinese první byt nebo dům —
     u pozemku se schválně nevyplňuje (chybějící `kat` ZNAMENÁ pozemek).
     Popsané být musí už dnes: jakmile se objeví, poteče ven ke každému,
     kdo si soubor vezme. Označuje se `jenKdyzNeniPozemek`. */
  /* A POLE, KTERÉ ZÁVISÍ NA TOM, CO POŠLE ZDROJ. `ul` (ulice) je
     v datech jen u nabídek, kde ji zdroj uvedl a liší se od obce;
     robot ji ukládá od 8. 11. 2026 a v souboru se objeví po nejbližším
     běhu. Že ji robot opravdu ukládá, hlídá scripts/test-misto-prahy.mjs
     na zdrojovém kódu — tady by to hlídat nešlo, protože tahle zkouška
     čte jen data. Označuje se `jenKdyzZdrojZnaUlici`. */
  /* A POLE, KTERÉ SE OBJEVÍ, JEN KDYŽ ZDROJ PŘES NOC ZMĚNÍ TVAR DAT.
     `prezn` označuje nabídky, co se kvůli tomu nespárovaly se včerejškem
     — většinu dní v datech není ani jednou (18. 12. zrovna nebylo a tahle
     kontrola na tom spadla), a popsané být musí, protože v den výpadku
     poteče ven ke každému, kdo si soubor vezme. Označuje se
     `jenKdyzZdrojZmenilTvar`.
     A `fs` (ostatní fotky) je jen u nabídek, jejichž inzerát má víc než
     jednu fotku; příznak `jenKdyzMaInzeratVicFotek`.
     A `fz` (ze kterého zdroje jsou fotky) je jen u nabídek, jejichž
     fotky nejsou z Bezrealitek; příznak `jenKdyzFotkaNeniZBezrealitek`.
     A `pz` (jak přesná je poloha) je u nabídek, kterým souřadnice
     dopočítal robot z adresy — u zdrojů, které souřadnice posílají
     samy, pole není a chybějící `pz` ZNAMENÁ „zaměřeno zdrojem“.
     V souboru se objeví po nejbližším běhu robota; příznak
     `jenKdyzPolohuDopocetlRobot`. */
  const navic = Object.keys(P.pole)
    .filter((k) => !vDatech.has(k) && !P.pole[k].jenPriVypadku
      && !P.pole[k].jenKdyzNeniPozemek && !P.pole[k].jenKdyzZdrojZnaUlici
      && !P.pole[k].jenKdyzZdrojZmenilTvar && !P.pole[k].jenKdyzMaInzeratVicFotek
      && !P.pole[k].jenKdyzFotkaNeniZBezrealitek && !P.pole[k].jenKdyzPolohuDopocetlRobot);
  pravda('a popis nemluví o poli, které v datech není', navic.length === 0,
    navic.join(', '));
  /* VÝJIMKA SE MUSÍ DÁT DOLOŽIT, JINAK JE TO JEN TICHO.
     Oba příznaky výš („jen při výpadku", „jen když to není pozemek")
     pouštějí popis pole, které v datech NENÍ — a tím se dá popsat
     cokoli, co nikdo nezapisuje. Proto se u každého takového pole
     vyžaduje, aby ho robot opravdu uměl zapsat: jeho jméno musí být
     v scripts/fetch-opportunities.mjs. Mrtvé pole tím projít nemůže. */
  const robot = readFileSync(new URL('./fetch-opportunities.mjs', import.meta.url), 'utf8');
  const vyjimky = Object.keys(P.pole)
    .filter((k) => P.pole[k].jenPriVypadku || P.pole[k].jenKdyzNeniPozemek);
  const nedolozene = vyjimky.filter((k) => !new RegExp('\\b' + k + '\\b').test(robot));
  pravda(`pole popsané, ale v datech chybějící, umí robot zapsat (${vyjimky.length})`,
    nedolozene.length === 0,
    nedolozene.join(', ') + ' — popis mluví o poli, které nikdo neplní');
  const vypadkova = Object.keys(P.pole).filter((k) => P.pole[k].jenPriVypadku);
  pravda(`pole „jen při výpadku" jsou označená a nejsou povinná (${vypadkova.length})`,
    vypadkova.every((k) => P.pole[k].vzdy !== true),
    vypadkova.filter((k) => P.pole[k].vzdy === true).join(', ')
      + ' — pole, které většinu dní chybí, nemůže být popsané jako „vždy"');

  const vHlave = Object.keys(D).filter((k) => k !== 'opportunities');
  const hlavaBez = vHlave.filter((k) => !P.hlava[k]);
  pravda('totéž platí pro hlavičku souboru', hlavaBez.length === 0, hlavaBez.join(', '));

  /* „vždy" musí být pravda. Pole označené za povinné, které u části
     záznamů chybí, je nejhorší druh dokumentace: cizí kód na něj
     spolehne a spadne až na ostrých datech. */
  const lzeOVzdy = Object.entries(P.pole)
    .filter(([k, d]) => d.vzdy && (vDatech.get(k) || 0) !== nabidky.length)
    .map(([k]) => `${k}: popsáno jako „vždy“, ale je u ${vDatech.get(k) || 0} z ${nabidky.length}`);
  pravda('a co je popsané jako „vždy", je opravdu u každé nabídky',
    lzeOVzdy.length === 0, lzeOVzdy.join('\n      '));

  /* A obráceně: „někdy" u pole, které je u všech, je taky nepřesnost —
     jen méně nebezpečná. */
  const lzeONekdy = Object.entries(P.pole)
    .filter(([k, d]) => !d.vzdy && (vDatech.get(k) || 0) === nabidky.length)
    .map(([k]) => k);
  pravda('a co je popsané jako „někdy", opravdu někdy chybí',
    lzeONekdy.length === 0, lzeONekdy.join(', '));
}

/* ---- 2) typy a vyjmenované hodnoty ---- */
{
  const typSedi = (h, popis) => {
    const t = h === null ? 'null' : Array.isArray(h) ? 'pole' : typeof h;
    return popis.split('|').includes(t);
  };
  const spatne = [];
  for (const [k, d] of Object.entries(P.pole)) {
    for (const o of nabidky) {
      if (!(k in o)) continue;
      if (!typSedi(o[k], d.typ)) {
        spatne.push(`${k}: popsáno ${d.typ}, nalezeno ${o[k] === null ? 'null' : typeof o[k]}`);
        break;
      }
    }
  }
  pravda('typ každého pole sedí s tím, co v datech opravdu je',
    spatne.length === 0, spatne.slice(0, 4).join('\n      '));

  const typy = P.pole.type.hodnoty || [];
  const cizi = [...new Set(nabidky.map((o) => o.type))].filter((t) => !typy.includes(t));
  pravda('a vyjmenované druhy nabídky pokrývají všechno, co v datech je',
    cizi.length === 0, 'nepopsané: ' + cizi.join(', '));
}

/* ---- 3) stránka říká to podstatné, co se dá udělat špatně ---- */
{
  const cesta = path.join(KOREN, 'data.html');
  pravda('stránka s popisem dat je vygenerovaná', existsSync(cesta));
  if (existsSync(cesta)) {
    const h = readFileSync(cesta, 'utf8');
    pravda('a říká, že ceny jsou NABÍDKOVÉ, ne prodejní',
      /nabídkov/i.test(h) && /ne za kolik se prodal|ne prodejní/i.test(h));
    pravda('a varuje u spoluvlastnického podílu, proč cena za metr klame',
      /podíl/i.test(h) && /zlomek/i.test(h) && /celou parcelu/i.test(h));
    pravda('a že chybějící síť neznamená „není"',
      /není totéž co|neznamená/i.test(h) && /site/.test(h));
    pravda('a že výměra může chybět', /null/.test(h) && /výměr/i.test(h));
    pravda('a odkazuje na podmínky použití', /podminky\.html/.test(h));
    /* Tabulka musí mít tolik řádků, kolik je polí — jinak se stránka
       vygenerovala jen zpola a nikdo by si toho nevšiml. */
    const radku = (h.match(/<tr><td><code>/g) || []).length;
    pravda('a vypisuje všechna pole, ne jen některá',
      radku === Object.keys(P.pole).length + Object.keys(P.hlava).length,
      `řádků ${radku}, polí ${Object.keys(P.pole).length + Object.keys(P.hlava).length}`);
  }
}

/* ---- 4) velikost: kdo si to bere, má vědět, co stahuje ----
   TADY STÁVALA PEVNÁ MEZ 2 MB s poznámkou „nad dva megabajty už je čas
   na dělení po krajích". Dvě věci se od tehdy změřily a mez tím
   ztratila smysl, který měla.

   PRVNÍ: dělení už je HOTOVÉ a kvůli téhle mezi se neudělalo.
   Řezy po okresech (data/okres/*.json, průměr 17 kB) existují a od
   10. 11. po nich chodí i poslední stránka, která si brala celek —
   porovnani.html přes rejstřík data/klice-okresu.json. Změřeno
   čtením js/: úvod bere data/mapa.json, stránka pozemku svůj
   předpočítaný řez, celek si vezme jen (a) kdo si stahuje data jako
   data, (b) pridat.html po klepnutí na „Mám inzerát jinde“, z
   mezipaměti, a (c) kterákoli stránka, když jí její řez nedojde.
   Mez na celku tedy nehlídá telefon návštěvníka — to hlídá
   test-porovnani.mjs, který měří, o které soubory si stránka požádala.

   DRUHÉ: to číslo by zčervenalo z úspěchu, ne z vady. Robot našel
   víc nabídek (po opravě stropu geokodéru u Bezrealitek vyjde ~8 700
   místo 3 499) a soubor tím vyroste na ~3,26 MB. Víc nabídek je
   PŘESNĚ to, o co na tomhle webu jde; mez, která se o to opře, by jen
   učila číst hlídače jako šum.

   CO SE TEDY MĚŘÍ MÍSTO TOHO. Bajty na JEDNU nabídku. To nezestárne
   s obsahem a pozná vadu, které se tu opravdu bát: někdo přidá do
   každého záznamu tučné pole (dnes je největší „url“ s 84 B) a soubor
   skokem ztěžkne všem, kdo ho berou. Naměřeno 392 B na nabídku;
   mez 460 B byla +17 % rezerva na delší adresy z nového zdroje.

   18. 12. 2026 SE MEZ ZVEDLA NA 620 B, A JE TO PŘESNĚ TA VADA, NA
   KTEROU TAHLE KONTROLA MÍŘÍ — jen chtěná. Do záznamů přibylo pole
   `fs`, jména ostatních fotek inzerátu (majitel: „co nejvíc fotek,
   aby to člověk mohl i projíždět“). Naměřeno: 392 → 591 B na nabídku,
   soubor 1,31 → 1,88 MB. Rozvahu, proč se to platí, nese popis pole
   `fs` v data/pole.json; krátce: galerii má 2 111 z 3 343 nabídek,
   průměrně 7,1 fotky à ~30 B, a NESE TO JEN TENHLE SOUBOR, tedy
   hromadné stažení a sestavení stránek. To, co si stahuje návštěvník
   úvodní stránky (data/mapa.json), jména ostatních fotek nenese —
   jen jejich počet — a zůstalo na 134 kB po brotli.

   Mez 620 B je tedy nových 591 B plus pět procent, ne kulaté číslo
   s rezervou do zásoby: další tučné pole má spadnout stejně, jako
   spadlo tohle.

   22. 12. 2026 SPADLA ZNOVU, NA 625 B — a zase právem. Změřeno po
   položkách: 9,2 B na nabídku dělá nové pole `pz` (3 087 z 3 349
   záznamů) a zbytek přibylé galerie — `fs` měly v prosinci 2 111
   nabídek, dnes 2 599. Pole `pz` říká, jestli bod na mapě sedí na ulici,
   nebo jen na střed obce; bez něj mělítko mapy slibovalo přesnost,
   kterou web nemá (majitel: „bod časti nesedí na místo, kde je
   nemovitost"). Zkrátit se nedá: chybějící `pz` už znamená třetí stav
   (zaměřený bod), takže se do něj druhý význam nacpat nesmí.
   Mez je proto 656 B = naměřených 625 plus pět procent, zase bez
   rezervy do zásoby.
   A k tomu volný absolutní strop 8 MB: ten neříká „optimalizuj“, ten
   říká „při čtyřnásobku dnešního počtu se na to někdo má přijít
   podívat“. */
{
  const b = statSync(path.join(KOREN, 'data', 'opportunities.json')).size;
  const pocet = ((JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8'))
    || {}).opportunities || []).length;
  pravda('je co měřit: v souboru jsou nabídky', pocet > 100, `nabídek ${pocet}`);
  if (pocet > 100) {
    const naNabidku = b / pocet;
    pravda('na jednu nabídku nepřipadá víc než 656 B', naNabidku <= 656,
      `${naNabidku.toFixed(0)} B na nabídku (${pocet} nabídek, ${(b / 1024 / 1024).toFixed(2)} MB)`
      + ' — přibylo do každého záznamu tučné pole?');
  }
  pravda('a celý soubor zůstává do 8 MB (hromadné stažení)', b <= 8 * 1024 * 1024,
    `${(b / 1024 / 1024).toFixed(2)} MB — při čtyřnásobku dnešního počtu je čas se na to podívat`);
}

/* ---- 4b) VYJMENOVANÉ HODNOTY SE BEROU OD ROBOTA -------------
   Pole „type" má v popisu výčet možných hodnot a ten se dá napsat
   z hlavy — což jsem udělal a připsal k nim „majitel". Jenže robot
   takovou nabídku do souboru nikdy nedá: inzeráty od lidí leží
   v databázi a na mapu se berou odtamtud. Kdo by na datech stavěl, psal
   by obsluhu případu, který nikdy nepřijde — a hlavně by si myslel, že
   v souboru inzeráty od lidí najde.
   Výčet se proto porovnává s množinou TYPES ve scripts/fetch-opportunities.mjs,
   tedy s tím, co robot opravdu pustí dovnitř. Čte se ze zdroje: kdyby se
   ta množina přejmenovala, kontrola to řekne, místo aby mlčela. */
{
  const robot = readFileSync(new URL('../scripts/fetch-opportunities.mjs', import.meta.url), 'utf8');
  const m = /const TYPES = new Set\(\[([^\]]*)\]\)/.exec(robot);
  pravda('v robotovi se našla množina povolených typů', !!m,
    'const TYPES = new Set([…]) ve fetch-opportunities.mjs není — přejmenovalo se to?');
  if (m) {
    const uRobota = m[1].split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean).sort();
    const vPopisu = ((P.pole.type || {}).hodnoty || []).slice().sort();
    pravda(`výčet hodnot type sedí s tím, co robot pustí dovnitř (${uRobota.length})`,
      JSON.stringify(uRobota) === JSON.stringify(vPopisu),
      `robot: ${JSON.stringify(uRobota)}, popis: ${JSON.stringify(vPopisu)}`);
  }
}

/* ---- 5) PODMÍNKY NESMĚJÍ ZAKAZOVAT TO, K ČEMU STRÁNKA ZVE ----
   data.html říká „není potřeba klíč, registrace ani domluva — stačí si ho
   stáhnout" a hned pod tím odkazuje na podmínky použití. V podmínkách
   přitom stálo, že se nesmí „hromadné stahování dat". Kdo si přečetl
   obojí, dostal ano i ne — a platí ten dokument, ne ta pozvánka.
   Zákaz má smysl proti obcházení stránek robotem, ne proti souboru, který
   je k tomu připravený; proto se vyžaduje, aby každý zákaz mluvící
   o stahování ve stejném bodě ukázal na data.html. */
{
  const podm = readFileSync(new URL('../podminky.html', import.meta.url), 'utf8');
  const zakazy = [...podm.matchAll(/<ul class="rule-list no">([\s\S]*?)<\/ul>/g)]
    .flatMap((m) => [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1]));
  pravda(`v podmínkách se našel seznam zákazů (${zakazy.length} bodů)`, zakazy.length >= 2,
    `bodů ${zakazy.length} — změnila se podoba stránky?`);
  const oStahovani = zakazy.filter((t) => /stahov/i.test(t));
  pravda('a některý z nich mluví o stahování (jinak se nic nekontroluje)',
    oStahovani.length > 0, 'žádný zákaz o stahování — zmizel, nebo se přeformuloval?');
  const bezVyjimky = oStahovani.filter((t) => !/data\.html/.test(t));
  pravda('zákaz stahování ukazuje na soubor, který si vzít smíte',
    bezVyjimky.length === 0,
    'zákaz bez odkazu na data.html: ' + bezVyjimky.map((t) => t.replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 120)).join(' | '));
  const stranka2 = readFileSync(new URL('../data.html', import.meta.url), 'utf8');
  pravda('a stránka s daty na podmínky dál odkazuje',
    /href="podminky\.html"/.test(stranka2), 'data.html na podmínky neodkazuje');
}

/* ---- KAŽDÝ VEŘEJNĚ STAHOVANÝ SOUBOR DAT MUSÍ BÝT POPSANÝ ----
   Stránka data.html začíná větou „všechny nabídky jsou v jednom
   souboru". U stažených nabídek to platí, ale web si tahá i další
   soubory z data/ — a dva z nich nesou údaje, které
   v opportunities.json vůbec nejsou:
     • data/zlevneni.json — jak se u nabídky měnila cena
     • data/user-listings.json — inzeráty od majitelů
   Druhý je dnes PRÁZDNÝ, takže se ten slib rozbije přesně ve chvíli,
   kdy někdo vloží první inzerát a nikdo se nebude dívat. Proto se to
   hlídá teď.
   Co popis nepotřebuje, je vyjmenované s důvodem — nový soubor spadne
   do „nezařazeno" a vyžádá si rozhodnutí, ne mlčení. */
{
  const VNITRNI = {
    'data/model.json': 'vstup cenového modelu — odvozený z opportunities.json',
    'data/kraje.json': 'obrysy krajů pro mapu, žádné údaje o pozemcích',
    'data/okresy-hrube.json': 'zjednodušené obrysy okresů pro mapu',
    'data/ceny-mist.json': 'medián ceny podle místa — dopočítaný z opportunities.json',
    'data/historie-cen.json': 'cenové hladiny v čase, dopočítané z historie gitu',
    'data/mapove-vrstvy.json': 'nastavení mapových vrstev, ne data o pozemcích',
    /* Tenký řez pro stránku „Na co mám?" — čtyři čísla na nabídku
       (okres, druh, cena, výměra), nic, co by v opportunities.json
       nebylo. Popisovat ho na data.html by znamenalo vydávat výtah
       za další zdroj; kdo chce data, má celý soubor. */
    'data/rozpocet.json': 'výtah z opportunities.json pro výpočet podle rozpočtu',
    /* Rejstřík „klíč pozemku → okres". Taky jen výtah z
       opportunities.json: nenese o nabídce nic, co by v celku nebylo,
       a existuje jen proto, aby se dal JEDEN pozemek najít bez
       stahování celých dat (stránka porovnání). Popisovat ho na
       data.html by znamenalo vydávat vnitřní rejstřík za další zdroj;
       kdo chce data, vezme si celek nebo řez okresu. */
    'data/klice-okresu.json': 'rejstřík klíč pozemku → okres, aby se nemusel stahovat celek',
  };
  /* PROHLEDÁVAJÍ SE VŠECHNY SKRIPTY, ne vyjmenovaná hrstka. Nejdřív
     tu stál seznam deseti souborů a tři výjimky v tabulce výš se podle
     něj jevily jako mrtvé — data/okresy.json a spol. si totiž říká jiný
     skript. Ruční seznam zdrojů by navíc znamenal, že nový skript s novým
     souborem dat tuhle kontrolu obejde. */
  const zdroje = readdirSync(new URL('../js/', import.meta.url))
    .filter((f) => f.endsWith('.js'))
    .map((f) => 'js/' + f);
  pravda('prohledalo se ' + zdroje.length + ' skriptů webu', zdroje.length >= 20,
    'skriptů jen ' + zdroje.length + ' — změnilo se rozložení složek?');
  const tahane = new Set();
  for (const f of zdroje) {
    const t = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    for (const m of t.matchAll(/['"`](data\/[a-z0-9-]+\.json)['"`]/g)) tahane.add(m[1]);
  }
  pravda('a našlo se ' + tahane.size + ' stahovaných souborů dat', tahane.size >= 5,
    'našlo se jen: ' + [...tahane].join(', '));
  const dataHtml = readFileSync(new URL('../data.html', import.meta.url), 'utf8');
  const nepopsane = [...tahane].filter((f) => !dataHtml.includes(f) && !VNITRNI[f]);
  /* POZOR NA TVAR TÉHLE KONTROLY. Napsal jsem ji nejdřív jako
     pravda(popis, JSON.stringify(nepopsane), '[]') — a pravda() bere
     druhý parametr jako pravdivostní hodnotu, takže neprázdný řetězec
     '["data/user-listings.json"]' prošel jako „v pořádku". Kontrola
     tedy mlčela přesně o tom souboru, kvůli kterému vznikla. */
  pravda('každý stahovaný soubor dat je na data.html popsaný, nebo vyjmenovaný jako vnitřní',
    nepopsane.length === 0, 'nepopsané: ' + nepopsane.join(', '));
  /* A OPAČNÝM SMĚREM: co je vyjmenované jako vnitřní, se opravdu musí
     stahovat — jinak seznam výjimek zestárne a zakryje i soubor, který
     už nikdo nečte. */
  const mrtve = Object.keys(VNITRNI).filter((f) => !tahane.has(f));
  pravda('a žádná výjimka neplatí pro soubor, který se už nestahuje',
    mrtve.length === 0, 'mrtvé výjimky: ' + mrtve.join(', '));

  /* A ten slib o inzerátech od majitelů. Nesmí záležet na tom, že je
     jich dnes nula. */
  pravda('data.html říká, že inzeráty od majitelů v souboru nejsou',
    /inzer[áa]ty\s+od\s+majitel/i.test(dataHtml.replace(/<[^>]+>/g, ' ')),
    'stránka o tom mlčí — rozbije se to prvním vloženým inzerátem');
  /* NESTAČÍ, ŽE JMÉNO SOUBORU NA STRÁNCE JE. Napsal jsem to nejdřív
     jako prostý includes('data/zlevneni.json') a sabotáž „sekce
     o historii ceny ze stránky zmizí" neprošla — jméno totiž zůstalo
     v řádku s adresou. Hlídá se proto to, co z toho souboru dělá
     použitelná data: tvar, mez a odkdy to vůbec je. */
  const popisZlevneni = [
    ['jméno souboru', /data\/zlevneni\.json/],
    ['tvar (nabidky: { klíč: [[den, cena]] })', /nabidky\s*:/],
    ['mez 3 %, pod kterou se mlčí', /3[\s\u00a0]*%/],
    ['odkdy se to zapisuje', /14\.[\s\u00a0]*9\.[\s\u00a0]*2026/],
    ['a že jsou to ceny nabídkové', /nabídkov/i],
  ].filter(([, re]) => !re.test(dataHtml));
  pravda('a popisuje historii ceny tak, aby se dala použít',
    popisZlevneni.length === 0, 'na data.html chybí: ' + popisZlevneni.map(([k]) => k).join(', '));
}

/* ---- CHOVÁNÍ ROBOTA, NE SOUBOR NA DISKU ----
   Směr výš („každé pole v datech má popis") chytil pracovní příznak
   `_neniPozemek` v živých datech — ale jen proto, že tam ten den
   skutečně byl. Sabotáž výmazu v robotovi neshodila nikoho: hlídač
   čte vyčištěný soubor, takže než se data znovu nasbírají, mlčí.
   Mezi vadou a jejím odhalením by stál celý běh robota.

   Tady se proto měří chování: nabídce se podtržítkové příznaky dají
   a kontroluje se, co z ní vyjde. Obecně, ne jmenovitě — příznak,
   který někdo zavede zítra, by jinak odešel do veřejných dat stejně
   nepozorovaně. */
{
  const R = await import('./fetch-opportunities.mjs');
  pravda('robot umí smést pracovní příznaky (bezPracovnich)',
    typeof R.bezPracovnich === 'function',
    'funkce chybí — výmaz se dělá jmenovitě a nedá se změřit');
  if (typeof R.bezPracovnich === 'function') {
    const vzorek = { kat: 'byt', price: 100, area: 2, _neniPozemek: true, _gps: 1, _popis: 'x' };
    const po = R.bezPracovnich(vzorek);
    const zbyle = Object.keys(po).filter((k) => k.startsWith('_'));
    pravda('a smete i příznak, který ve výmazu není vyjmenovaný',
      zbyle.length === 0, 'v datech by zůstalo: ' + zbyle.join(', '));
    pravda('a nic jiného nabídce nevezme',
      po.kat === 'byt' && po.price === 100 && po.area === 2,
      'smetla i užitečná pole: ' + JSON.stringify(po));
  }
  /* A HLÁŠKA O POČTECH NESMÍ LHÁT. Vedle výmazu příznaku je tu druhá
     věc, která se dá splést stejně tiše: počítání kategorií do logu
     zdroje. Stálo tam `o.kat || 'pozemek'`, takže nabídka, u které
     zdroj VÝSLOVNĚ řekl „tohle pozemek není" a kategorii neurčil, se
     spočítala mezi pozemky. Naměřeno 5. 11.: log napsal
     `{"pozemek":149}` a 30 z nich pozemek nebylo.

     Hláška, která lže, je horší než žádná: podle žádné se člověk
     podívá do dat, podle lživé uvěří — mě ta věta poslala na dvacet
     minut špatným směrem. Proto je i z toho počítání funkce. */
  if (typeof R.pocetPodleKategorie === 'function') {
    const p = R.pocetPodleKategorie([
      { kat: 'pozemek' }, {}, { _neniPozemek: true },
      { _neniPozemek: true, kat: 'byt' },
    ]);
    pravda('nabídka bez kategorie se počítá jako pozemek',
      p.pozemek === 2, JSON.stringify(p));
    pravda('ale ta, u které zdroj řekl „pozemek to není", nikdy',
      p[R.KAT_NEURCENO] === 1 && !/149/.test(String(p.pozemek)),
      'spočítala se jinde: ' + JSON.stringify(p));
    pravda('a určená kategorie se počítá pod svým jménem',
      p.byt === 1, JSON.stringify(p));
  } else {
    pravda('robot umí spočítat kategorie do hlášky (pocetPodleKategorie)',
      false, 'funkce chybí — počítání je v těle a nedá se změřit');
  }
  /* A ŽE SE OPRAVDU POUŽIJE. Funkce, kterou nikdo nezavolá, je jen
     slib.

     NAPSAL JSEM TO NEJDŘÍV JAKO /bezPracovnich\(o\)/ A SABOTÁŽ NEPROŠLA:
     ten vzorek splňuje i `export function bezPracovnich(o) {` — tedy
     vlastní definice funkce. Hlídač měřil sám sebe a vymazání volání
     z robota nechytil. Hledá se proto volání jako PŘÍKAZ: jméno na
     začátku výrazu a za závorkou středník, což definice nikdy
     nesplňuje. */
  const zdroj = readFileSync(new URL('./fetch-opportunities.mjs', import.meta.url), 'utf8');
  const volani = zdroj.match(/(^|[^\w.])bezPracovnich\(\s*o\s*\)\s*;/gm) || [];
  pravda('a robot ji nad nabídkou opravdu zavolá',
    volani.length >= 1,
    'funkce existuje, ale robot ji jako příkaz nikde nezavolá');
}

hotovo();
