#!/usr/bin/env node
/* ROZDĚLENÍ STYLOPISU: MAPOVÝ WEB SE NEMÁ STAHOVAT NA 2 182 STRÁNKÁCH
   ==================================================================
   NAMĚŘENO. css/styles.min.css má 210 kB (38 kB po zabalení) a je
   JEDINÝ pro celý web. Na stránce, která nemá mapu, se z toho opravdu
   použije 9–11 % (měřeno přes CSS coverage v prohlížeči). A protože
   stylopis blokuje vykreslení, čeká na něj každý návštěvník každé
   stránky, než uvidí první písmeno.

   U obsahových stránek je to dokonce TO HLAVNÍ, co se stahuje:
     kontakt.html         46 kB zabaleno celkem → 38 kB z toho stylopis (83 %)
     pozemky-okres-*.html 50 kB                 → 38 kB (76 %)
     muj-inzerat.html     48 kB                 → 38 kB (79 %)

   CO SE DĚLÁ. Zdroj zůstává jeden ručně psaný soubor (css/styles.css).
   Vedle očištěné plné kopie se staví druhá, zkrácená: css/zaklad.min.css,
   z níž jsou vyjmuta pravidla, která MOHOU zabrat jen na index.html
   (mapa, hero, filtry nabídek, vrstvy úřadů). Index si bere plnou,
   ostatní stránky zkrácenou.

   PROČ TO NEZMĚNÍ VZHLED. Vyjmutí pravidla nemůže přeskládat zbytek —
   pořadí ostatních pravidel, a tedy celá kaskáda, zůstává bajt na bajt
   stejné. Stačí tedy ukázat, že vyjmuté pravidlo na dané stránce zabrat
   NEMŮŽE. To se rozhoduje takto:

     • selektor se rozseká po čárkách; pravidlo zabere, zabere-li
       ASPOŇ JEDNA část, a část zabere jen tehdy, jsou-li na stránce
       přítomny VŠECHNY její třídy, id a jména atributů;
     • obsah :not(…) se škrtá — ten nic nevyžaduje;
     • část bez tříd, id a atributů (`body`, `a:hover`, `0%`)
       se nechává VŽDY. Typy a pseudotřídy se neřeší.

   CO SE POČÍTÁ JAKO „PŘÍTOMNO NA STRÁNCE". Nejen to, co je v HTML:
   třídy přidává i JavaScript (`hl-zhasnuta`, `active`) a Leaflet si
   své `.leaflet-*` tvoří sám. Proto se k tokenům stránky přičtou
   všechna slova ze VŠECH skriptů, které si stránka tahá — `js/min/*`
   i `vendor/leaflet/leaflet.js` — a z jejích vložených <script>/<style>.
   Je to schválně hrubé: slovo ve skriptu pravidlo ZACHOVÁ, i kdyby
   šlo o náhodnou shodu. Chybovat se tu smí jen jedním směrem.

   DRUHÁ POJISTKA. Vyjmou se jen pravidla, která na indexu zabrat
   mohou. Pravidlo, které nezabere NIKDE (zbytek po smazaných
   sekcích), zůstává v základu. Mazání mrtvých pravidel je jiná
   práce s jiným rizikem — tady se nic nemaže, jen přesouvá.

   TŘETÍ POJISTKA, a ta jediná opravdová: scripts/test-rozdeleni-stylu.mjs
   otevře stránku v prohlížeči dvakrát — s plným a se zkráceným
   stylopisem — a porovná VYPOČTENÉ styly každého prvku. Rozdíl = chyba.

   Spuštění:
     node scripts/rozdel-styly.mjs             postaví a přepíše odkazy
     node scripts/rozdel-styly.mjs --kontrola  nic nemění, jen ohlásí rozdíl
   ================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { Worker, isMainThread, workerData, receiveMessageOnPort, MessageChannel } from 'node:worker_threads';
import { ocisti } from './minifikace.mjs';
import { bezKomentaru } from './bez-komentaru.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ZDROJ = path.join(KOREN, 'css', 'styles.css');

/* Stránky, které si berou PLNOU kopii. Jediná, kde stojí mapa. */
export const PLNY_STYLOPIS = new Set(['index.html']);

/* ==================================================================
   BALÍKY: JEDEN STYLOPIS NA RODINU STRÁNEK, NE JEDEN NA CELÝ ZBYTEK
   ------------------------------------------------------------------
   Září to z měření pokrytí: `zaklad.min.css` měl 118 kB (22,8 kB
   zabaleno) a stránka pozemku z něj využila 20 %, přehled okresu 18 %.
   Týž rozdělovač, jen puštěný zvlášť pro každou rodinu, dává:

     stránky pozemků (2 118)   45 kB / 10,5 kB gz   − 12,3 kB
     přehledy (108)             56 kB / 12,5 kB gz   − 10,3 kB
     zbytek (27)                109 kB / 21,2 kB gz  −  1,6 kB

   Bezpečnost je táž jako u původního dělení a stojí na témže
   důkazu: vyjmout se smí jen pravidlo, které na žádné stránce
   z balíku ZABRAT NEMŮŽE. Pořadí ostatních pravidel se nemění, takže
   se kaskáda nemá oč přeskládat — a scripts/test-rozdeleni-stylu.mjs
   to pro každý balík ověří v prohlížeči: otevře stránku s plným
   a se zkráceným stylopisem a porovná vypočtené styly každého prvku.

   POŘADÍ ROZHODUJE: stránka patří do PRVNÍHO balíku, jehož `patri`
   jí sedne. Poslední bere všechno ostatní, takže nová stránka nikdy
   neskončí bez stylopisu — nejhůř dostane ten nejširší.
   ================================================================== */
export const BALIKY = [
  /* I ÚVODNÍ STRÁNKA DOSTÁVÁ SVŮJ BALÍK, ne „celý stylopis".
     Dlouho si brala plnou očištěnou kopii, protože je jediná s mapou —
     jenže „má mapu" neznamená „má všechno ostatní": pravidla pro
     formulář přidání, porovnávací tabulku, smlouvu nebo stránky rádce
     na ní zabrat nemůžou. Naměřeno: 752 pravidel navíc, tedy 215 kB
     místo 144 (39,3 proti 27,3 kB zabaleno).
     css/styles.min.css zůstává jako ÚPLNÁ očištěná kopie — neservíruje
     se nikomu, ale je to ta jediná poctivá míra, proti které
     test-rozdeleni-stylu porovnává vypočtené styly. */
  { soubor: 'css/uvod.min.css', patri: (f) => PLNY_STYLOPIS.has(f) },
  /* `pozemek.html` je ŠABLONA I STRÁNKA naráz — mapa na ni odkazuje
     s `?p=…`. Tečka v třídě vzoru je tedy nutnost, ne přepych. */
  { soubor: 'css/pozemek.min.css', patri: (f) => /^pozemek[-.]/.test(f) },
  { soubor: 'css/region.min.css',
    patri: (f) => /^pozemky-/.test(f) || /^(?:drazby|exekuce|nove)-/.test(f) },
  { soubor: 'css/zaklad.min.css', patri: () => true },
];
export function balikPro(soubor) {
  return BALIKY.find((b) => b.patri(soubor)) || BALIKY[BALIKY.length - 1];
}

/* ==================================================================
   1. ROZPARSOVÁNÍ
   ------------------------------------------------------------------
   Vlastní, protože potřebuju přesné bajtové rozsahy ve ZDROJI, ne
   objektový model. Komentáře a texty v uvozovkách se přeskakují —
   v `content:"{"` i v `url(a*b)` může stát cokoli.
   ================================================================== */
export function rozparsuj(css) {
  const pravidla = [];
  const n = css.length;
  let i = 0, zacatek = 0;
  const zanoreni = [];
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") {
      const q = c; i++;
      while (i < n && css[i] !== q) { if (css[i] === '\\') i++; i++; }
      i++; continue;
    }
    if (c === '{') {
      const hlava = css.slice(zacatek, i).trim();
      if (hlava.replace(/\/\*[\s\S]*?\*\//g, '').trim().startsWith('@')) {
        zanoreni.push(hlava); zacatek = i + 1; i++; continue;
      }
      let j = i + 1, hloubka = 1;
      while (j < n && hloubka > 0) {
        const d = css[j];
        if (d === '/' && css[j + 1] === '*') { const e = css.indexOf('*/', j + 2); j = e < 0 ? n : e + 2; continue; }
        if (d === '"' || d === "'") { const q = d; j++; while (j < n && css[j] !== q) { if (css[j] === '\\') j++; j++; } j++; continue; }
        if (d === '{') hloubka++;
        else if (d === '}') hloubka--;
        j++;
      }
      pravidla.push({ selektor: hlava, vZanoreni: zanoreni.slice(), od: zacatek, do: j });
      i = j; zacatek = j; continue;
    }
    if (c === '}') { zanoreni.pop(); i++; zacatek = i; continue; }
    i++;
  }
  return pravidla;
}

/* ==================================================================
   2. SELEKTOR → TOKENY
   ================================================================== */
function rozdelCarkami(sel) {
  const casti = []; let hloubka = 0, od = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '(' || c === '[') hloubka++;
    else if (c === ')' || c === ']') hloubka--;
    else if (c === ',' && hloubka === 0) { casti.push(sel.slice(od, i)); od = i + 1; }
  }
  casti.push(sel.slice(od));
  return casti.map((s) => s.trim()).filter(Boolean);
}

/** :not(…) nic nevyžaduje — jeho obsah se musí zahodit, jinak bychom
    pravidlo omylem označili za nedosažitelné. */
function bezNegace(cast) {
  let s = cast;
  for (;;) {
    const i = s.toLowerCase().indexOf(':not(');
    if (i < 0) return s;
    let j = i + 5, hloubka = 1;
    while (j < s.length && hloubka > 0) { if (s[j] === '(') hloubka++; else if (s[j] === ')') hloubka--; j++; }
    s = s.slice(0, i) + s.slice(j);
  }
}

export function castiSelektoru(sel) {
  const cisty = sel.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
  return rozdelCarkami(cisty).map((cast) => {
    const s = bezNegace(cast);
    const tokeny = new Set();
    for (const m of s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) tokeny.add('.' + m[1]);
    for (const m of s.matchAll(/#(-?[_a-zA-Z][\w-]*)/g)) tokeny.add('#' + m[1]);
    for (const m of s.matchAll(/\[\s*([\w-]+)/g)) tokeny.add('[' + m[1]);
    return { cast, tokeny };
  });
}

/* ==================================================================
   3. TOKENY STRÁNKY
   ================================================================== */
const cacheSkriptu = new Map();
function slovaSkriptu(url) {
  if (cacheSkriptu.has(url)) return cacheSkriptu.get(url);
  const s = new Set();
  try {
    const src = fs.readFileSync(path.join(KOREN, url), 'utf8');
    for (const m of src.matchAll(/[\w-]+/g)) s.add(m[0]);
  } catch (e) { /* stránka může odkazovat na soubor, který tu není — to hlídá test-staticka */ }
  cacheSkriptu.set(url, s);
  return s;
}

export function tokenyStranky(html) {
  const tridy = new Set(), idy = new Set(), atributy = new Set(), slova = new Set();
  for (const m of html.matchAll(/class="([^"]*)"/g)) for (const w of m[1].split(/\s+/)) if (w) tridy.add(w);
  for (const m of html.matchAll(/id="([^"]*)"/g)) if (m[1]) idy.add(m[1]);
  for (const m of html.matchAll(/\s([a-zA-Z][a-zA-Z0-9-]*)=/g)) atributy.add(m[1].toLowerCase());
  for (const m of html.matchAll(/(?:src|data-src)="([^"?]+\.js)[^"]*"/g)) {
    const u = m[1];
    if (/^(?:https?:)?\/\//.test(u) || u.startsWith('/')) continue;
    for (const w of slovaSkriptu(u)) slova.add(w);
  }
  /* KOMENTÁŘE SE NEPOČÍTAJÍ. Tokeny se tu sbírají jako SLOVA, protože
     jméno třídy se do skriptu dostane i přes `classList.add('x')` nebo
     slepením řetězců — na to se regulárním výrazem spolehlivě nepřijde.
     Jenže slovo je slovo i ve VYSVĚTLENÍ: stačilo, aby komentář ve
     vloženém stylu stránky pozemku citoval cizí pravidlo
     (`.rail .section-head::before{display:none}`), a zkrácený stylopis
     pro 2 202 stránek si kvůli tomu nechal sedm pravidel pro sloupcové
     rozvržení, které nosí jedině index.html. Komentář není kód. */
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) for (const w of bezKomentaru(m[1]).matchAll(/[\w-]+/g)) slova.add(w[0]);
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) for (const w of bezKomentaru(m[1], { radkove: false }).matchAll(/[\w-]+/g)) slova.add(w[0]);
  return { tridy, idy, atributy, slova };
}

export function sloucTokeny(seznam) {
  const out = { tridy: new Set(), idy: new Set(), atributy: new Set(), slova: new Set() };
  for (const t of seznam) for (const k of Object.keys(out)) for (const x of t[k]) out[k].add(x);
  return out;
}

export function muzeZabrat(casti, tokeny) {
  for (const { tokeny: potreba } of casti) {
    let ok = true;
    for (const t of potreba) {
      const jm = t.slice(1);
      if (t[0] === '.') { if (!tokeny.tridy.has(jm) && !tokeny.slova.has(jm)) { ok = false; break; } }
      else if (t[0] === '#') { if (!tokeny.idy.has(jm) && !tokeny.slova.has(jm)) { ok = false; break; } }
      else if (t[0] === '[') { if (!tokeny.atributy.has(jm.toLowerCase()) && !tokeny.slova.has(jm)) { ok = false; break; } }
    }
    if (ok) return true;
  }
  return false;
}

/* ==================================================================
   4. ROZDĚLENÍ
   ================================================================== */
/** Vrátí { css, vyjmuto, bajtu } — zdroj bez pravidel, která na
    `ostatni` zabrat nemohou a na `index` mohou. */
export function rozdel(zdroj, index, ostatni) {
  const pravidla = rozparsuj(zdroj);
  const vyjmout = [];
  for (const p of pravidla) {
    const casti = castiSelektoru(p.selektor);
    if (muzeZabrat(casti, ostatni)) continue;
    if (!muzeZabrat(casti, index)) continue;   /* mrtvé pravidlo – nechat */
    vyjmout.push(p);

  }
  vyjmout.sort((a, b) => a.od - b.od);
  let out = '', konec = 0;
  for (const p of vyjmout) { out += zdroj.slice(konec, p.od); konec = p.do; }
  out += zdroj.slice(konec);
  let mini = ocisti(out);
  /* Po vyjmutí zbydou prázdné @media{} — ty už nic neříkají. */
  for (;;) {
    const kratsi = mini.replace(/@[a-zA-Z-]+[^{}]*\{\}/g, '');
    if (kratsi === mini) break;
    mini = kratsi;
  }
  return { css: mini, vyjmuto: vyjmout.length, bajtu: vyjmout.reduce((s, p) => s + (p.do - p.od), 0) };
}

/* ==================================================================
   5. BĚH
   ================================================================== */
function nactiStranky() {
  return fs.readdirSync(KOREN).filter((f) => f.endsWith('.html'));
}

/* ČTENÍ STRÁNEK BĚŽÍ NA VŠECH JÁDRECH (25. 12.).
   Naměřeno měřičem v oprav.mjs: z celkových 116 s sestavení si tenhle
   krok bral 42,8 s, a skoro celé to bylo čtení a tokenizace 16 982
   stránek — jedna za druhou, na jednom jádře, zaťímco ostatní tři
   stály. Práce je přitom dělitelná beze zbytku: každá stránka se čte
   sama pro sebe a výsledky se jen slévají do čtyř sítek na balík.
   Slévání je asociativní, takže na pořadí nezáleží a výsledek je bajt
   na bajt týž jako při čtení v řadě — hlídá to scripts/test-rozdel-styly.mjs.

   POSTARÁ SE O SEBE, KDYŽ VLÁKNA NEJSOU. Při jednom jádře, při málo
   stránkách (režie vlákna by se nevrátila) a když vlákno spadne, čte se
   v řadě jako dřív. Je to zrychlení, ne nová závislost. */
const JADER = Math.max(1, Math.min(8, (os.availableParallelism ? os.availableParallelism() : os.cpus().length) || 1));
const MEZ_VLAKEN = 500;

export function tokenyVRade(seznam) {
  const out = new Map();
  for (const f of seznam) {
    const kam = balikPro(f).soubor;
    if (!out.has(kam)) out.set(kam, sloucTokeny([]));
    const cil = out.get(kam);
    const t = tokenyStranky(fs.readFileSync(path.join(KOREN, f), 'utf8'));
    for (const k of Object.keys(cil)) for (const x of t[k]) cil[k].add(x);
  }
  return out;
}

/* Sítka přes hranici vlákna neprojdou, pole ano. */
function naPole(m) {
  const out = {};
  for (const [kam, t] of m) {
    out[kam] = {};
    for (const k of Object.keys(t)) out[kam][k] = [...t[k]];
  }
  return out;
}

export function hotoveTokeny(stranky) {
  /* ROZDEL_BEZ_VLAKEN=1 vypne vlákna — tak zkouška dokáže, že obě cesty
     dají bajt na bajt týž výsledek (scripts/test-rozdel-styly.mjs). */
  if (!isMainThread || JADER < 2 || stranky.length < MEZ_VLAKEN
    || process.env.ROZDEL_BEZ_VLAKEN === '1') return tokenyVRade(stranky);
  const dil = Math.ceil(stranky.length / JADER);
  const kusy = [];
  for (let i = 0; i < stranky.length; i += dil) kusy.push(stranky.slice(i, i + dil));
  let vysledky;
  try {
    vysledky = cekejNaVlakna(kusy);
  } catch (e) {
    /* Vlákna jsou zrychlení, ne podmínka: když selhou, dopočítá se to v řadě. */
    console.log(`    (vlákna selhala, čtu v řadě: ${String(e && e.message || e).split('\n')[0]})`);
    return tokenyVRade(stranky);
  }
  const out = new Map();
  for (const v of vysledky) {
    for (const kam of Object.keys(v)) {
      if (!out.has(kam)) out.set(kam, sloucTokeny([]));
      const cil = out.get(kam);
      for (const k of Object.keys(cil)) for (const x of v[kam][k]) cil[k].add(x);
    }
  }
  return out;
}

/* ČEKÁ SE NA MÍSTĚ, A PROTO TO JDE PŘES MessageChannel.
   Zbytek skriptu je synchronní a `postav()` si volají i zkoušky,
   takže se nesmí stát async. Hlídat dělníky obvyklými událostmi
   ('message', 'exit') tu nejde: Atomics.wait uspí HLAVNÍ vlákno i s jeho
   smyčkou událostí, takže by zprávy nikdo nevyzvedl a sestavení by
   stálo navždy (vyzkoušeno — krok neskončil ani za deset minut).
   Používá se proto dvojice, která smyčku událostí nepotřebuje:
   dělník pošle výsledek do portů MessageChannelu a přičte si
   do sdíleného čítadla, hlavní vlákno čeká na čítadle a zprávy
   vyzvedne receiveMessageOnPort, který čte rovnou z fronty portu. */
function cekejNaVlakna(kusy) {
  const stav = new Int32Array(new SharedArrayBuffer(8));   // [0] hotovo, [1] spadlo
  const porty = [];
  const delnici = [];
  const zde = fileURLToPath(import.meta.url);
  for (let i = 0; i < kusy.length; i++) {
    const kanal = new MessageChannel();
    porty.push(kanal.port1);
    const w = new Worker(zde, {
      workerData: { soubory: kusy[i], poradi: i, port: kanal.port2, stav },
      transferList: [kanal.port2],
    });
    w.unref();
    delnici.push(w);
  }
  const cekamDo = Date.now() + 10 * 60 * 1000;
  for (;;) {
    const hotovo = Atomics.load(stav, 0), spadlo = Atomics.load(stav, 1);
    if (hotovo + spadlo >= kusy.length) break;
    if (Date.now() > cekamDo) throw new Error('vlákna nedočtená do deseti minut');
    Atomics.wait(stav, 0, hotovo, 100);
  }
  const vysledky = new Array(kusy.length);
  for (const port of porty) {
    for (;;) {
      const z = receiveMessageOnPort(port);
      if (!z) break;
      vysledky[z.message.poradi] = z.message.tokeny;
    }
    port.close();
  }
  for (const w of delnici) w.terminate();
  for (let i = 0; i < kusy.length; i++) if (!vysledky[i]) throw new Error('výsledek vlákna ' + i + ' chybí');
  return vysledky;
}

/* Běh uvnitř vlákna: přečti svůj díl, pošli tokeny a přičti se.
   Přičtení je POSLEDNÍ krok — hlavní vlákno se jím budí, takže zpráva
   už musí být ve frontě portu. Když díl spadne, přičte se do druhého
   čítadla, aby hlavní vlákno nečekalo na něco, co nepřijde. */
if (!isMainThread && workerData && workerData.soubory) {
  try {
    workerData.port.postMessage({ poradi: workerData.poradi, tokeny: naPole(tokenyVRade(workerData.soubory)) });
    Atomics.add(workerData.stav, 0, 1);
  } catch (e) {
    Atomics.add(workerData.stav, 1, 1);
    console.error(e && e.stack || String(e));
  }
  Atomics.notify(workerData.stav, 0);
}

export function postav() {
  const zdroj = fs.readFileSync(ZDROJ, 'utf8');
  const stranky = nactiStranky();
  /* Tokeny každé stránky se čtou PRÁVĚ JEDNOU a pak už se jen slučují:
     stránek je přes dva tisíce a každá si k tomu otířá i slova ze
     svých skriptů. */
  /* TOKENY SE SLÉVAJÍ HNED, NE AŽ NA KONCI — a je to otázka paměti, ne
     vkusu. Do 22. 12. se držela čtyři řetězcová sítěka za KAŽDOU
     stránku zvlášť (`tokenyPro`), a při 15 632 stránkách to přestečalo
     přes haldu: v CI skončila kontrola odvozených souborů pádem
     „Reached heap limit — JavaScript heap out of memory" (uvnitř
     Set.grow, 4 GB), zaťímco u mě na stroji s větší haldou prošla. Zkouška
     pak hlásila jen „Command failed", protože pád píše do chybového
     výstupu, ne na standardní — to se opravuje v test-rozdel-styly.mjs.
     Sloučení je asociativní, takže průběžné slévání dává týž výsledek
     jako sloučení na konci — jen místo 15 632 sítěk drží čtyři. */
  const dleBaliku = new Map(BALIKY.map((b) => [b.soubor, []]));
  const tokenyBaliku = new Map(BALIKY.map((b) => [b.soubor, sloucTokeny([])]));
  const pridej = (cil, t) => {
    for (const k of Object.keys(cil)) for (const x of t[k]) cil[k].add(x);
  };
  for (const f of stranky) dleBaliku.get(balikPro(f).soubor).push(f);
  for (const [kam, t] of hotoveTokeny(stranky)) pridej(tokenyBaliku.get(kam), t);
  if (!dleBaliku.get('css/uvod.min.css').length) throw new Error('rozdel-styly: index.html nenalezen');
  const baliky = [];
  for (const b of BALIKY) {
    const moje = dleBaliku.get(b.soubor);
    if (!moje.length) continue;                 // balík bez stránek se nestaví
    /* „Ostatní" jsou všechny stránky mimo tenhle balík. Pravidlo, které
       nezabere NIKDE (zbytek po smazaných oddílech), tak zůstává —
       mazání mrtvých pravidel je jiná práce s jiným rizikem. */
    const jine = BALIKY.filter((x) => x.soubor !== b.soubor && dleBaliku.get(x.soubor).length)
      .map((x) => tokenyBaliku.get(x.soubor));
    const r = rozdel(zdroj, sloucTokeny(jine), tokenyBaliku.get(b.soubor));
    baliky.push({ ...b, stranky: moje, css: r.css, vyjmuto: r.vyjmuto, bajtu: r.bajtu });
  }
  return { zdroj, baliky, stranky };
}

/* Při importu (test si bere funkce výš) se NESMÍ nic stavět ani přepisovat. */
if (import.meta.url === `file://${process.argv[1]}`) spust();

function spust() {
const kontrola = process.argv.includes('--kontrola');
const { zdroj, baliky, stranky } = postav();
const chyby = [];

for (const b of baliky) {
  const cesta = path.join(KOREN, b.soubor);
  const stare = fs.existsSync(cesta) ? fs.readFileSync(cesta, 'utf8') : null;
  if (stare === b.css) continue;
  if (kontrola) chyby.push(`${b.soubor} neodpovídá css/styles.css`);
  else fs.writeFileSync(cesta, b.css);
}

/* Odkazy ve stránkách: každá na svůj balík. Vzor bere všechna jména
   balíků naráz, takže přesun stránky z jedné rodiny do druhé se
   přepisuje sám. */
/* `styles` je ve vzoru schválně, i když už do něj žádná stránka
   nepatří: stránky na něj odkazovaly dřív a odkaz se musí dát
   přepsat na nový balík. */
const JMENA = ['styles'].concat(BALIKY.map((b) => b.soubor.replace('css/', '').replace('.min.css', ''))).join('|');
const VZOR_BALIK = new RegExp('((?:href|src)=")css\\/(?:' + JMENA + ')\\.min\\.css((?:\\?v=[A-Za-z0-9]+)?")', 'g');
let prepsano = 0;
for (const f of stranky) {
  const cesta = path.join(KOREN, f);
  const s = fs.readFileSync(cesta, 'utf8');
  const chce = balikPro(f).soubor;
  const novy = s.replace(VZOR_BALIK, '$1' + chce + '$2');
  if (novy === s) continue;
  if (kontrola) chyby.push(`${f} odkazuje na jiný stylopis než ${chce}`);
  else { fs.writeFileSync(cesta, novy); prepsano++; }
}

if (kontrola) {
  if (chyby.length) {
    console.log(chyby.slice(0, 5).join('\n'));
    console.log('spusťte node scripts/oprav.mjs');
    process.exit(1);
  }
  console.log('zkrácený stylopis je aktuální');
  process.exit(0);
}

const plna = Buffer.byteLength(ocisti(zdroj));
for (const b of baliky) {
  console.log(`${b.soubor} ${(Buffer.byteLength(b.css) / 1024).toFixed(1)} kB`
    + ` (vyjmuto ${b.vyjmuto} pravidel) — ${b.stranky.length} stránek`);
}
const vysledek = baliky.find((b) => b.soubor === 'css/zaklad.min.css') || baliky[baliky.length - 1];
const zkracena = Buffer.byteLength(vysledek.css);
console.log(`css/zaklad.min.css ${(zkracena / 1024).toFixed(1)} kB proti ${(plna / 1024).toFixed(1)} kB`
  + ` (−${(100 - 100 * zkracena / plna).toFixed(1)} %), přepsáno odkazů: ${prepsano}`);
}
