// Poloha podle adresy: posadí nabídku na ulici, kterou sama uvádí.
//
// Spuštění:  node scripts/poloha-adresy.mjs            (jen změří a vypíše)
//            node scripts/poloha-adresy.mjs --zapsat   (a opraví data)
//
// PROČ TO VZNIKLO. Majitel 23. 12. poslal snímek stránky bytu, kde
// špendlík stál na střeše průmyslové haly v Horních Počernicích,
// zatímco inzerát je z Vinohrad. Nebyla to náhoda ani jedna nabídka:
// robot bod na ulici dohledá (krok „1b" ve fetch-opportunities), ale
// pozdější průchod „zpřesnění podle názvu obce" mu ho přepsal středem
// obce s rozptylem — a štítek „bod na uvedené ulici" (pz:'u') zůstal.
// Změřeno na ostrých datech: z 1 040 nabídek s pz:'u' ležela na své
// ulici (do 250 m) jen 19, zbylých 1 021 bylo jinde, nejhorší o 27 km.
//
// CO TENHLE MODUL DĚLÁ. Ulice, které robot kdysi dohledal, leží
// v data/geocode-cache.json — žádný dotaz ven tedy není potřeba.
// Nabídce, která uvádí ulici a má ji v paměti, se bod vrátí na tu
// ulici. Aby dvě nabídky z téže ulice nesedly na jeden bod (klíč
// uložených nemovitostí nese souřadnice), dostane každá malý rozptyl
// kolem něj: 0,0012°, tedy do 70 m — řád délky úseku ulice.
//
// CO NEDĚLÁ. Nevymýšlí polohu, kterou nemá odkud vzít: nabídka bez
// ulice (nebo s ulicí, kterou geokodér nezná) zůstane na středu obce
// a nese to v datech (pz:'o'), ať to web může říct nahlas.
//
// POJISTKA. Bod z paměti se použije jen tehdy, když leží v témž
// okrese jako nabídka. Stejnojmenných ulic je v Česku dost a bod
// o okres vedle by polohu zhoršil, ne zpřesnil.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jitterVCesku } from './fetch-opportunities.mjs';
import { maHranice, okresPodleHranice, kmVenZOkresu } from './okres-podle-gps.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* Totéž počítání klíče, jaké má web — jeden zdroj pravdy. */
const { PKKlic } = createRequire(import.meta.url)(path.join(KOREN, 'js', 'klic.js'));

/** Vzdálenost dvou bodů v metrech (haversine). */
export function metru(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dla = rad(lat2 - lat1), dlo = rad(lng2 - lng1);
  const s = Math.sin(dla / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dlo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Začátek totožnosti nabídky: `obec|parcela|okres|lat|lng`. Archiv,
 * popisy i zlevnění si za něj lepí vlastní konec (`#otisk`, `#cena|výměra`),
 * takže se přejmenovává právě tahle část. Skládá se stejně jako
 * PKKlic.pkey v js/klic.js — a kdyby se ty dvě rozešly, pozná to
 * scripts/test-adresa-na-mape.mjs, který je porovnává.
 */
export function prefixKlice(o) {
  const c = (x) => (typeof x === 'number' ? x.toFixed(3) : '');
  return [o.place || '', o.parcel || '—', o.okres || '', c(o.lat), c(o.lng)].join('|');
}

/** Klíč do mezipaměti geokodéru — týž, jaký skládá geocodeUlice. */
export function klicUlice(ulice, place) {
  return (String(ulice || '') + '|' + String(place || '')).toLowerCase();
}

/** Rozptyl kolem bodu na ulici: do 70 m, pokaždé stejný pro tutéž nabídku. */
export const ROZPTYL_ULICE = 0.0012;

/** Jak daleko od ulice ještě bod „sedí na ní" (rozptyl + zaokrouhlení). */
export const MEZ_ULICE_M = 250;

/* KOLIK SMÍ BOD PŘEČNÍVAT Z OKRESU, KTERÝ NABÍDKA UVÁDÍ.
   Robot už jednu takovou mez má — OKRES_VEN_KM = 10 km — a je široká
   schválně: vesnice sedí na hranici a hrubé polygony okresů ji
   přesně nekopírují. Změřeno ale na skutečné hraniční obci
   (Koberovy, test-okres-poloha): přesah je 80 m, ne kilometry. Deset
   kilometrů tak propustilo 20 pražských bytů, které geokodér posadil
   na stejnojmennou ulici za hranicí Prahy — „Chodská, Praha" skončila
   9,2 km ve Středočeském kraji. Tady se proto měří těsněji: kilometr
   je pořád dvanáctkrát víc než naměřený přesah, a zkreslení celého
   města už nepustí. */
export const MEZ_OKRES_KM = 1;

/**
 * Vrátí, co by se mělo opravit. Data nemění — to dělá až volající.
 * `nabidky` je pole nabídek, `cache` obsah data/geocode-cache.json.
 */
export function rozborPoloh(nabidky, cache) {
  const opravy = [];
  let sedi = 0, bezUlice = 0, mimoOkres = 0, neznama = 0;
  for (const o of nabidky || []) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
    if (!o.ul || !o.place) { bezUlice++; continue; }
    const bod = cache[klicUlice(o.ul, o.place)];
    if (!Array.isArray(bod) || bod.length !== 2) { neznama++; continue; }
    /* Ulice o okres vedle je jiná ulice téhož jména. */
    if (maHranice() && o.okres && okresPodleHranice(bod[0], bod[1]) !== o.okres) {
      mimoOkres++;
      continue;
    }
    if (metru(o.lat, o.lng, bod[0], bod[1]) <= MEZ_ULICE_M) { sedi++; continue; }
    const j = jitterVCesku(bod[0], bod[1], (o.url || '') + '|ulice', ROZPTYL_ULICE);
    opravy.push({ o, lat: j.lat, lng: j.lng, bylo: [o.lat, o.lng],
      metru: Math.round(metru(o.lat, o.lng, bod[0], bod[1])) });
  }
  return { opravy, sedi, bezUlice, mimoOkres, neznama };
}

/**
 * Body, které leží mimo okres, který nabídka uvádí (víc než
 * MEZ_OKRES_KM za jeho hranicí). Data nemění.
 *
 * Takový bod není „mírně vedle" — je v jiném městě. Správnější ho
 * z místních dat udělat nejde (číslo popisné data nenesou a na dotaz
 * ven tenhle krok není), ale střed okresu aspoň neříká nepravdu:
 * okres známe z adresy inzerátu. Nabídka pak nese pz:'o', tedy
 * „střed obce" — a web to pod mapou napíše.
 */
export function rozborOkresu(nabidky, stredy) {
  const opravy = [];
  let sedi = 0, bezOkresu = 0;
  if (!maHranice()) return { opravy, sedi, bezOkresu, prazdno: true };
  for (const o of nabidky || []) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
    if (!o.okres) { bezOkresu++; continue; }
    const ven = kmVenZOkresu(o.lat, o.lng, o.okres);
    if (ven == null || ven <= MEZ_OKRES_KM) { sedi++; continue; }
    const stred = (stredy || {})[o.okres];
    if (!Array.isArray(stred)) continue;
    const j = jitterVCesku(stred[0], stred[1], (o.url || '') + '|okres', 0.012);
    opravy.push({ o, lat: j.lat, lng: j.lng, km: ven });
  }
  return { opravy, sedi, bezOkresu, prazdno: false };
}

/**
 * Opraví nabídky na místě a vrátí počty — a s nimi PŘEJMENOVÁNÍ KLÍČŮ.
 *
 * Totožnost nabídky nese souřadnice (`place|parcel|okres|lat|lng`, obojí
 * na tři desetinná místa), takže posun o víc než asi sto metrů z ní
 * dělá v očích archivu, popisů a zlevnění JINOU nabídku. Změřeno při
 * první opravě: archiv začal 1 035 živých nabídek vést jako zmizelé,
 * 461 popisů osiřelo a odznak „Zlevněno" zmizel u 271 nabídek.
 * To není vada klíče — souřadnice v něm rozlišují dvě nabídky z téže
 * obce a bez nich by se slily. Je to vada opravy, která se zastavila
 * v půli: když se nabídka přestěhuje, musí se s ní přestěhovat i to,
 * co je na ni navázané. Proto se vrací dvojice starý → nový klíč
 * a volající (CLI níž) je přepíše v archivu a v popisech.
 */
/**
 * DVĚ NABÍDKY Z JEDNÉ ULICE SE NESMÍ SLÍT DO JEDNOHO KLÍČE.
 *
 * Klíč zaokrouhluje na tři desetinná místa, tedy asi 110 m na sever
 * a 70 m na východ. Rozptyl kolem bodu ulice je menší, takže šest bytů
 * z jedné pražské ulice dostalo týž klíč — a generátor umí z jednoho
 * klíče udělat dvě stránky, ne šest: sedmý byt pak na své stránce
 * ukazoval výměru souseda (ohlásil test-mapa-pozemku).
 *
 * Posouvá se proto, dokud je klíč plný: o jeden krok (0,0015°,
 * tedy jedno políčko zaokrouhlení) střídavě na čtyři strany, v stále
 * širších kruzích. U šesti nabídek je to nejvýš asi 250 m — pořád táž
 * ulice, a každá má svou stránku i svou historii. Hustší hnízda (na
 * Vršovické jich sedělo patnáct na jednom bodě, protože inzerent dal
 * do kolonky obce název ulice) se rozlézají dál, do zhruba půl
 * kilometru; ty stejně nesou štítek „střed obce", ne „na ulici".
 */
export function rozestupKlicu(nabidky, prepocitej) {
  const KROK = 0.0015;
  /* DVĚ NA JEDNOM KLÍČI SMÍ: generátor z něj udělá dvě stránky
     (souborPro a souborProDalsi) a tři zkoušky to na ostrých datech
     měří. Rozestupuje se proto až třetí a další — tam generátoru
     stránky dojdou a byt by na své stránce nesl výměru souseda. */
  const KAPACITA = 2;
  const obsazene = new Map();
  const volny = (k) => (obsazene.get(k) || 0) < KAPACITA;
  const zabrat = (k) => obsazene.set(k, (obsazene.get(k) || 0) + 1);
  let posunuto = 0;
  for (const o of nabidky || []) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
    let klic = prefixKlice(o);
    if (volny(klic)) { zabrat(klic); continue; }
    const puvod = [o.lat, o.lng];
    /* Krok stranou smí skončit jen tam, kde nabídka opravdu může ležet:
       v některém okrese a blízko svému. Bez toho vytáhl jeden byt
       z Prahy do mezery mezi hrubými polygony a test-data ho ohlásil
       jako pozemek za hranicemi státu. */
    const smiSem = () => {
      if (maHranice() && !okresPodleHranice(o.lat, o.lng)) return false;
      const ven = kmVenZOkresu(o.lat, o.lng, o.okres);
      return ven == null || ven <= MEZ_OKRES_KM;
    };
    for (let kolo = 1; kolo <= 40 && (!volny(klic) || !smiSem()); kolo++) {
      const kruh = Math.ceil(kolo / 4), smer = kolo % 4;
      o.lat = +(puvod[0] + (smer === 0 ? kruh : smer === 2 ? -kruh : 0) * KROK).toFixed(5);
      o.lng = +(puvod[1] + (smer === 1 ? kruh : smer === 3 ? -kruh : 0) * KROK).toFixed(5);
      if (prepocitej) prepocitej(o);
      klic = prefixKlice(o);
    }
    if (!volny(klic) || !smiSem()) {
      o.lat = puvod[0]; o.lng = puvod[1];
      if (prepocitej) prepocitej(o);
      zabrat(prefixKlice(o));
    }
    else { zabrat(klic); posunuto++; }
  }
  return posunuto;
}

export function opravPolohy(nabidky, cache, stredy) {
  const puvodni = new Map();
  for (const o of nabidky || []) {
    if (typeof o.lat === 'number' && typeof o.lng === 'number') {
      puvodni.set(o, { prefix: prefixKlice(o), archiv: PKKlic.klicArchivu(o) });
    }
  }
  /* POSUN MUSÍ ZAHODIT SCHOVANÝ KLÍČ. PKKlic.pkey si spočítaný klíč
     schová k záznamu do `__pk` (je to nejdražší funkce úvodní stránky
     a záznam se za běhu webu nemění). Tady se ale mění — a dokud se
     ta schovaná hodnota nezahodí, vrátí klíč ze starých souřadnic
     a přejmenování archivu se míjí účinkem (1 035 nabídek by archiv
     dál vedl jako zmizelé). */
  const prepocitej = (o) => { try { delete o.__pk; } catch { /* nevadí */ } };
  const r = rozborPoloh(nabidky, cache);
  for (const x of r.opravy) { x.o.lat = x.lat; x.o.lng = x.lng; x.o.pz = 'u'; prepocitej(x.o); }
  /* Až POTOM okres: přesun na ulici může bod do okresu vrátit,
     takže by se jinak stěhoval na střed zbytečně. */
  const rozestup = rozestupKlicu(nabidky, prepocitej);
  const z = rozborOkresu(nabidky, stredy);
  for (const x of z.opravy) { x.o.lat = x.lat; x.o.lng = x.lng; x.o.pz = 'o'; prepocitej(x.o); }
  /* PŘEJMENOVÁVÁ SE CELÝ KLÍČ, NE JEN JEHO ZAČÁTEK. Na jednom bodě
     (středu obce) jich sedělo víc, a když se rozejdou na své ulice,
     vede jeden začátek na několik nových — naměřeno 159 takových.
     Přepis podle začátku by jim historii přehodil mezi sebou. Konec
     klíče (otisk v archivu, cena|výměra v popisech) přitom na
     souřadnicích nestojí, takže se dvojice starý → nový dá složit
     pro každou nabídku zvlášť. Co by bylo nejednoznačné i tak (dvě
     nabídky s týmž klíčem), se vynechá: domýšlet se nebudeme. */
  const prejmenovat = new Map();
  const sporne = new Set();
  for (const [o, stary] of puvodni) {
    const novyPrefix = prefixKlice(o);
    if (novyPrefix === stary.prefix) continue;
    const konecPopisu = '#' + (o.price || '') + '|' + (o.area || '');
    const dvojice = [
      [stary.archiv, PKKlic.klicArchivu(o)],
      [stary.prefix + konecPopisu, novyPrefix + konecPopisu],
    ];
    for (const [sk, nk] of dvojice) {
      if (prejmenovat.has(sk) && prejmenovat.get(sk) !== nk) { sporne.add(sk); continue; }
      prejmenovat.set(sk, nk);
    }
  }
  for (const k of sporne) prejmenovat.delete(k);
  return { prejmenovat, sporne: sporne.size, rozestup, opraveno: r.opravy.length, sedi: r.sedi, bezUlice: r.bezUlice,
    mimoOkres: r.mimoOkres, neznama: r.neznama,
    naStred: z.opravy.length,
    naStredPriklady: z.opravy.slice().sort((a, b) => b.km - a.km).slice(0, 3)
      .map((x) => `${x.o.place} (${x.o.okres}) o ${x.km.toFixed(1)} km`),
    nejhorsi: r.opravy.slice()
      .sort((a, b) => b.metru - a.metru).slice(0, 5)
      .map((x) => `${x.o.ul}, ${x.o.place}: ${(x.metru / 1000).toFixed(1)} km`) };
}

/**
 * Přepíše začátek klíče všude, kde na nabídku něco visí: ve stavu
 * archivu, v jeho měsíčních souborech a v popisech. Vrací počty.
 *
 * Nerozlišuje, co je za „#" — konec klíče si každý soubor skládá jinak
 * (otisk, cena|výměra) a oprava se ho netýká. Mění se jen to, co se
 * doopravdy změnilo: obec, parcela, okres a souřadnice.
 */
export function prejmenujKlice(prejmenovat, koren = KOREN) {
  const out = { stav: 0, archiv: 0, popisy: 0 };
  if (!prejmenovat || !prejmenovat.size) return out;
  const novy = (klic) => prejmenovat.get(String(klic)) || null;
  const cestaStav = path.join(koren, 'data', 'archiv', 'stav.json');
  try {
    const stav = JSON.parse(readFileSync(cestaStav, 'utf8'));
    const nove = {};
    for (const [k, v] of Object.entries(stav.nabidky || {})) {
      const n = novy(k);
      if (n) out.stav++;
      nove[n || k] = v;
    }
    stav.nabidky = nove;
    if (out.stav) writeFileSync(cestaStav, JSON.stringify(stav) + '\n');
  } catch { /* stav archivu nemusí existovat (první běh) */ }

  const adr = path.join(koren, 'data', 'archiv');
  let soubory = [];
  try { soubory = readdirSync(adr).filter((f) => f.endsWith('.jsonl')); } catch { soubory = []; }
  for (const f of soubory) {
    const cesta = path.join(adr, f);
    let zmen = 0;
    const radky = readFileSync(cesta, 'utf8').split('\n').map((radek) => {
      if (!radek.trim()) return radek;
      try {
        const z = JSON.parse(radek);
        const n = novy(z.k);
        if (!n) return radek;
        z.k = n; zmen++;
        return JSON.stringify(z);
      } catch { return radek; }
    });
    if (zmen) { writeFileSync(cesta, radky.join('\n')); out.archiv += zmen; }
  }

  const cestaPopisy = path.join(koren, 'data', 'popisy.json');
  try {
    const p = JSON.parse(readFileSync(cestaPopisy, 'utf8'));
    const nove = {};
    for (const [k, v] of Object.entries(p)) {
      const n = novy(k);
      if (n) out.popisy++;
      nove[n || k] = v;
    }
    if (out.popisy) writeFileSync(cestaPopisy, JSON.stringify(nove) + '\n');
  } catch { /* popisy nemusí existovat */ }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('poloha-adresy.mjs')) {
  const cestaData = path.join(KOREN, 'data', 'opportunities.json');
  const cestaCache = path.join(KOREN, 'data', 'geocode-cache.json');
  const data = JSON.parse(readFileSync(cestaData, 'utf8'));
  const cache = JSON.parse(readFileSync(cestaCache, 'utf8'));
  const pole = data.opportunities || data;
  let stredy = {};
  try {
    stredy = JSON.parse(readFileSync(path.join(KOREN, 'data', 'okresy.json'), 'utf8')).okresy || {};
  } catch { /* bez středů se druhá oprava jen přeskočí */ }
  const v = opravPolohy(pole, cache, stredy);
  console.log(`Na své ulici už bylo ${v.sedi}, posunuto ${v.opraveno}.`);
  console.log(`  bez ulice ${v.bezUlice}, ulici geokodér nezná ${v.neznama},`
    + ` bod z paměti mimo okres ${v.mimoOkres}.`);
  if (v.nejhorsi.length) console.log('  nejdál bylo: ' + v.nejhorsi.join(' | '));
  console.log(`Mimo svůj okres bylo ${v.naStred}, ty jdou na střed okresu`
    + (v.naStredPriklady.length ? ': ' + v.naStredPriklady.join(' | ') : '.'));
  console.log(`Rozestoupeno, aby dvě nabídky neměly jeden klíč: ${v.rozestup}.`);
  console.log(`Nabídek, kterým se tím změnila totožnost: ${v.prejmenovat.size}`
    + ' (jejich historie a popis se přestěhují s nimi).');
  if (process.argv.includes('--zapsat') && (v.opraveno || v.naStred || v.rozestup)) {
    writeFileSync(cestaData, JSON.stringify(data) + '\n');
    const p = prejmenujKlice(v.prejmenovat);
    console.log(`Zapsáno do data/opportunities.json; přepsáno klíčů:`
      + ` stav archivu ${p.stav}, archiv ${p.archiv}, popisy ${p.popisy}.`);
  } else if (!process.argv.includes('--zapsat')) {
    console.log('(Jen měření. Se --zapsat se to do dat uloží.)');
  }
}
