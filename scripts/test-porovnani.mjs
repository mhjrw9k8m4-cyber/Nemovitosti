/* Test: porovnání uložených pozemků ukazuje to, co je uložené — a nic navíc.
 *
 * Spuštění: PW_CHROMIUM=… node scripts/test-porovnani.mjs
 *
 * PROČ VZNIKLO. Uložit pozemek šlo odjakživa a filtr „Uložené" je uměl
 * ukázat jako seznam karet pod sebou. Jenže ve chvíli rozhodování mezi
 * třemi pozemky potřebuje člověk vidět čísla v jednom sloupci: kde je
 * levnější metr, kde větší výměra, co je dřív v dražbě.
 *
 * KLÍČ JE TA KŘEHKÁ ČÁST. Uložené pozemky jsou v prohlížeči jen jako
 * klíče; stránka je musí spárovat s daty TÝMŽ výpočtem, jakým je uložila
 * mapa. Dokud byl ten výpočet opsaný na třech místech, stačilo jedno
 * změnit a uložené pozemky by se „ztratily". Proto je v js/klic.js
 * jednou a tahle zkouška sahá na výsledek, ne na kód.
 *
 * Zkouška si klíče NESKLÁDÁ voláním téže funkce, kterou zkouší — bere
 * záznamy z dat, uloží je pod klíčem složeným zvlášť a pak kontroluje,
 * že se na stránce objevily právě ty obce.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { vzorekStaci, procNeni } from './vzorek-urednich-cen.mjs';
/* ČEKÁ SE NA STAV, NE NA HODINKY: po goto se tu spalo pevně, než se
   rozběhne JS stránky. Viz scripts/zkouska-pripraveno.mjs. */
import { domUtichlo } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRAZDNA = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64');

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Porovnání', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* Klíč složený tady, ne zavoláním js/klic.js — jinak by zkouška
   porovnávala funkci sama se sebou. Tvar musí odpovídat tomu, co
   stránka počítá; kdyby se rozešly, nenajde se nic a zkouška spadne
   na „tabulka má tři řádky", což je přesně ten případ, který má chytit. */
const klic = (d) => [d.place || '', d.parcel || '', d.okres || '',
  typeof d.lat === 'number' ? d.lat.toFixed(3) : '',
  typeof d.lng === 'number' ? d.lng.toFixed(3) : ''].join('|');

/* POŘADÍ SKRIPTŮ. Vytáhnout výpočet na jedno místo nestačí — musí tam
   být DŘÍV, než ho někdo zavolá. Napoprvé jsem js/klic.js přidal s `defer`,
   jenže js/pozemek.js se načítá bez něj: odložený skript běží až po
   zpracování stránky, takže pozemek.js sáhl na window.PKKlic dřív, než
   existoval, a všech 1 995 stránek pozemků spadlo na
   „Cannot read properties of undefined (reading 'pkey')".
   Obyčejný skript (bez defer) běží před odloženými i před klasickými,
   takže tahle kontrola hlídá obojí: že klíč na stránce je a že není
   odložený, zatímco jeho uživatel ne. */
{
  const stranky = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
  /* Cesta se hledá v obou podobách: stránky odkazují na očištěné kopie
     v js/min/. Dřív tu stálo jen js/ — a protože se pak nenašel ani jeden
     uživatel klíče, celá kontrola pořadí tiše měřila prázdno. Právě na to
     je tvrzení „našly se stránky, které klíč používají" o řádek níž. */
  const znacka = /<script\s+src="js\/(?:min\/)?([a-z0-9_-]+)\.js[^"]*"([^>]*)>/g;
  const spatne = [];
  let uzivatelu = 0;
  for (const f of stranky) {
    const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const skripty = [...h.matchAll(znacka)].map((m) => ({ jm: m[1], odlozeny: /\bdefer\b|\basync\b/.test(m[2]) }));
    const uziva = skripty.filter((x) => x.jm === 'main' || x.jm === 'pozemek' || x.jm === 'porovnani');
    if (!uziva.length) continue;
    uzivatelu++;
    const iKlic = skripty.findIndex((x) => x.jm === 'klic');
    if (iKlic === -1) { spatne.push(`${f}: používá klíč, ale js/klic.js vůbec nenačítá`); continue; }
    if (skripty[iKlic].odlozeny) { spatne.push(`${f}: js/klic.js je odložený (defer), takže běží až po svých uživatelích`); continue; }
    const prvniUzivatel = skripty.findIndex((x) => x.jm === 'main' || x.jm === 'pozemek' || x.jm === 'porovnani');
    if (iKlic > prvniUzivatel) spatne.push(`${f}: js/klic.js stojí až za js/${skripty[prvniUzivatel].jm}.js`);
  }
  pravda('našly se stránky, které klíč používají (jinak by další tvrzení platilo o prázdnu)',
    uzivatelu > 100, `${uzivatelu} stránek`);
  pravda(`na všech ${uzivatelu} stránkách se js/klic.js načítá dřív než ten, kdo ho volá`,
    spatne.length === 0, spatne.slice(0, 5).join('\n      ') + (spatne.length > 5 ? `\n      …a dalších ${spatne.length - 5}` : ''));
}

const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8')).opportunities || [];
pravda('data se načetla', D.length > 100, `${D.length} nabídek`);
/* Vybírají se nabídky s cenou i výměrou, aby mělo smysl porovnávat
   cenu za metr; jinak by sloupec byl samá pomlčka. */
/* Cena za metr se počítá přes js/ceny.js, protože u spoluvlastnického
   podílu je v inzerátu výměra celé parcely a cena jen za ten zlomek.
   Tahle kontrola si ji nesmí dělit sama — porovnávala by vytištěná čísla
   s jinak spočítanými. */
new Function(fs.readFileSync(path.join(ROOT, 'js', 'ceny.js'), 'utf8'))();
const CENY = globalThis.PK_CENY;
pravda('cenový model se načetl', !!(CENY && CENY.zaMetr));
const zaMetrM = (d) => {
  const v = CENY && CENY.zaMetr ? CENY.zaMetr(d) : null;
  return (v == null || !isFinite(v)) ? null : v;
};
/* VZOREK JE SCHVÁLNĚ PAST. Tabulka nejnižší cenu za metr ZELENĚ
   doporučuje, takže se do srovnání vybere podíl, u kterého surové
   dělení celou výměrou dává nejnižší číslo ze všech tří, ale po
   přepočtu na podíl je naopak nejdražší. Kdo by počítal surově,
   doporučí zeleně ten nejdražší pozemek — a zkouška to pozná.
   Když se taková trojice v datech nenajde (podíly se zlomkem zmizí),
   vezmou se první tři nabídky jako dřív a řekne se to. */
function najdiPast() {
  const sZlomkem = D.filter((d) => d.price > 0 && d.area > 0 && d.podil && zaMetrM(d) != null
    && zaMetrM(d) > (d.price / d.area) * 3);
  const bezneVse = D.filter((d) => d.price > 0 && d.area > 0 && !d.podil && zaMetrM(d) != null);
  for (const pod of sZlomkem) {
    const surovyPod = pod.price / pod.area, prepocitanyPod = zaMetrM(pod);
    const kandidati = bezneVse.filter((d) => (d.price / d.area) > surovyPod
      && zaMetrM(d) < prepocitanyPod);
    if (kandidati.length >= 2) return [pod, kandidati[0], kandidati[1]];
  }
  return null;
}
const past = najdiPast();
const vzorky = past || D.filter((d) => d.price && d.area).slice(0, 3);
pravda('našly se tři nabídky s cenou i výměrou', vzorky.length === 3, `nalezeno ${vzorky.length}`);
pravda('a je mezi nimi podíl, u kterého by surový výpočet doporučil nejdražší pozemek',
  !!past, 'v datech se taková trojice nenašla — kontrola zeleného zvýraznění je slabší');

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
  if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
  return r.abort();
});
const p = await ctx.newPage();
/* CO SI STRÁNKA STÁHNE, SE MĚŘÍ, NE ODHADUJE.
   Stránka má od 10. 11. brát rejstřík a okresní řezy, ne celá data —
   ale v záloze jí celek pořád zůstává, takže by při chybě tiše sáhla
   po něm a tabulka by vyšla stejně. Zelená zkouška by pak o té opravě
   neříkala nic. Sbírají se proto adresy datových souborů, o které si
   stránka opravdu požádala. */
const stazeno = [];
p.on('request', (r) => {
  const u = r.url();
  const m = /\/(data\/[^?]+)/.exec(u);
  if (m) stazeno.push(m[1]);
});
const odznovu = () => { stazeno.length = 0; };
const chyby = [];
p.on('pageerror', (e) => chyby.push(String(e).slice(0, 140)));

/* 1) bez uložených pozemků stránka neukazuje prázdnou tabulku */
await p.goto(`${BASE}/porovnani.html`, { waitUntil: 'domcontentloaded' });
await p.evaluate(() => localStorage.removeItem('pk_fav_v1'));
odznovu();
await p.reload({ waitUntil: 'domcontentloaded' });
await domUtichlo(p, 350);   // bylo waitForTimeout(1500)
const stazenoPrazdne = stazeno.slice();
const prazdna = await p.evaluate(() => ({
  prazdnaTabulka: !!document.querySelector('.por-tab tbody tr:not(.por-ukazka *)')
    && !document.querySelector('.por-ukazka'),
  vysvetleni: !!document.querySelector('.por-prazdno'),
  text: (document.querySelector('.por-prazdno') || {}).textContent.trim().slice(0, 80),
}));
pravda('bez uložených se neukáže prázdná tabulka, ale vysvětlení',
  !prazdna.prazdnaTabulka && prazdna.vysvetleni && /uložen/i.test(prazdna.text),
  JSON.stringify(prazdna));

/* --- 1b) A POD VYSVĚTLENÍM UKÁZKA ------------------------------------
 * Stránka dřív novému návštěvníkovi neukázala vůbec nic — jen větu
 * „zatím nemáte uložený žádný pozemek" a tlačítko na mapu. Kdo sem
 * přišel z nabídky, odešel, aniž by zjistil, co tahle stránka umí.
 * Ukázka musí být na skutečných datech, srovnatelná (jeden okres,
 * jeden druh) a nesmí se dát splést s vlastními uloženými pozemky.
 */
{
  // Pojistka: bez trojice stejného druhu v jednom okrese se ukázka
  // složit nedá a všechno pod tím by platilo o prázdnu.
  const skupiny = {};
  D.forEach((d) => {
    if (!d.okres || !d.druh || !d.price || !d.area) return;
    const m = CENY.zaMetr(d);
    if (m == null || !isFinite(m)) return;
    const k = d.okres + '|' + d.druh;
    (skupiny[k] = skupiny[k] || []).push(d);
  });
  const trojice = Object.keys(skupiny).filter((k) => skupiny[k].length >= 3);
  pravda('v datech je skupina, ze které jde ukázka složit', trojice.length > 0,
    'žádný okres nemá tři nabídky téhož druhu s cenou i výměrou');

  const u = await p.evaluate(() => {
    const o = document.querySelector('.por-ukazka');
    if (!o) return null;
    const rad = [...o.querySelectorAll('.por-tab tbody tr')];
    return {
      text: o.textContent.replace(/\s+/g, ' ').trim(),
      radku: rad.length,
      okresy: [...new Set(rad.map((r) => (r.querySelector('th span') || {}).textContent))],
      druhy: [...new Set(rad.map((r) => (r.cells[4] || {}).textContent))],
      zaM2: rad.map((r) => +(((r.cells[3] || {}).textContent || '').replace(/[^\d]/g, '')) || 0),
      zelenych: rad.reduce((a, r) => a + [...r.cells].filter((c) => c.classList.contains('por-nej')).length, 0),
      odkazy: rad.filter((r) => (r.querySelector('th a') || {}).getAttribute
        && /pozemek\.html\?p=/.test(r.querySelector('th a').getAttribute('href'))).length,
    };
  });
  pravda('bez uložených se ukáže živá ukázka porovnání', !!u && u.radku === 3,
    u ? `řádků ${u.radku}` : 'blok s ukázkou na stránce není');
  if (u) {
    pravda('a stojí u ní, že to NEJSOU uložené pozemky uživatele',
      /nejsou/i.test(u.text) && /uložen/i.test(u.text), u.text.slice(0, 140));
    pravda('ukázka srovnává srovnatelné (jeden okres, jeden druh)',
      u.okresy.length === 1 && u.druhy.length === 1,
      `okresy ${u.okresy.join(', ')} | druhy ${u.druhy.join(', ')}`);
    pravda('a ceny za m² se v ní liší (jinak by zelená značka neukázala nic)',
      u.zaM2.length === 3 && u.zaM2[0] > 0 && new Set(u.zaM2).size === 3,
      u.zaM2.join(' / '));
    pravda('zelená značka je v ukázce vidět', u.zelenych >= 1, `zelených buněk ${u.zelenych}`);
    pravda('a každý řádek ukázky vede na stránku toho pozemku', u.odkazy === 3,
      `odkazů ${u.odkazy}`);
  }
}

/* 2) se třemi uloženými se objeví právě ty tři */
await p.evaluate((k) => localStorage.setItem('pk_fav_v1', JSON.stringify(k)), vzorky.map(klic));
odznovu();
await p.reload({ waitUntil: 'domcontentloaded' });
await domUtichlo(p, 350);   // bylo waitForTimeout(2500)
const stazenoUlozene = stazeno.slice();
const t = await p.evaluate(() => {
  const tab = document.querySelector('.por-tab');
  if (!tab) return null;
  return {
    radku: tab.querySelectorAll('tbody tr').length,
    obce: [...tab.querySelectorAll('tbody th a')].map((a) => a.textContent.trim()),
    nej: [...tab.querySelectorAll('.por-nej')].map((e) => e.textContent.replace(/\s/g, ' ').trim()),
    odkazy: [...tab.querySelectorAll('tbody th a')].map((a) => a.getAttribute('href')),
  };
});
pravda('tabulka se vykreslila', !!t, 'tabulka nenalezena');
if (t) {
  pravda('má tolik řádků, kolik je uložených pozemků', t.radku === 3, `řádků ${t.radku}`);
  pravda('a jsou to ty uložené obce (klíč sedí s tím, jak je ukládá mapa)',
    vzorky.every((d) => t.obce.indexOf(d.place) !== -1), `v tabulce ${JSON.stringify(t.obce)}`);
  pravda('každý řádek vede na stránku toho pozemku',
    t.odkazy.length === 3 && t.odkazy.every((h) => /^pozemek\.html\?p=/.test(h)), JSON.stringify(t.odkazy));

  /* Zvýrazněná hodnota musí být opravdu ta nejlepší — spočítáno zvlášť. */
  const m2 = vzorky.map(zaMetrM);
  const nejM2 = Math.min.apply(null, m2);
  /* A kdyby se počítalo surově, vyšlo by něco jiného — jinak ta past
     nic nechytá. */
  const nejSurovy = Math.min.apply(null, vzorky.map((d) => d.price / d.area));
  pravda('surový a přepočtený výpočet by zeleně označily jiný řádek',
    !past || Math.round(nejSurovy) !== Math.round(nejM2),
    `surově ${Math.round(nejSurovy)}, přepočteno ${Math.round(nejM2)}`);
  const nejPl = Math.max.apply(null, vzorky.map((d) => d.area));
  const cis = (x) => Number(String(x).replace(/[^\d]/g, ''));
  /* PŘI SHODĚ SE ZELENĚ OZNAČÍ VŠECHNY STEJNĚ DOBRÉ, A JE TO SPRÁVNĚ.
     Naměřeno 4. 11.: po zapojení ÚZSVM a opravě výběru (§371) mají dvě
     nabídky Lesů ČR shodně 20 Kč/m², takže zelené buňky byly tři, ne
     dvě. Zkouška čekala přesně dvě a spadla — jenže tvrdit „nejnižší
     je jen tahle" by u shody byla lež. Pravidlo se tedy říká přesněji:
     zelená je aspoň na dvou buňkách, KAŽDÁ zelená nese buď to nejnižší
     Kč/m², nebo tu největší výměru, a obě ta čísla jsou mezi nimi. */
  const zelene = t.nej.map(cis);
  pravda('zeleně je opravdu nejnižší cena za m² a největší výměra'
    + (zelene.length > 2 ? ` (shoda: zelených ${zelene.length})` : ''),
    zelene.length >= 2
      && zelene.includes(Math.round(nejM2))
      && zelene.includes(nejPl)
      && zelene.every((x) => x === Math.round(nejM2) || x === nejPl),
    `v tabulce ${JSON.stringify(t.nej)}, spočítáno ${Math.round(nejM2)} Kč a ${nejPl} m²`);
}

/* Se svými pozemky už ukázka nemá co dělat — jinak by se dvě tabulky
   pod sebou pletly a nebylo by jasné, která je čí. */
pravda('s uloženými pozemky ukázka zmizí',
  !(await p.evaluate(() => !!document.querySelector('.por-ukazka'))),
  'blok s ukázkou zůstal i vedle vlastních uložených pozemků');

/* 3) klíč, který v datech není, nesmí stránku shodit */

/* 2b) A TEĎ ČÍM SE TA TABULKA NAPLNILA.
   NAMĚŘENO 10. 11.: stránka si brala celá data (1,37 MB, a s
   `no-store`, takže při každém otevření znovu) kvůli hrstce uložených
   pozemků. Po opravě bere rejstřík data/klice-okresu.json a z něj jen
   okresní řezy. Celek zůstává v záloze — proto se to musí měřit, ne
   přečíst v kódu. */
{
  const velikost = (rel) => {
    try { return fs.statSync(path.join(ROOT, rel)).size; } catch (e) { return 0; }
  };
  const celek = velikost('data/opportunities.json');
  const datove = (seznam) => seznam.filter((x) => /^data\//.test(x));
  const sUlozenymi = datove(stazenoUlozene);
  const bezUlozenych = datove(stazenoPrazdne);
  pravda('je co měřit: stránka si o datové soubory vůbec požádala',
    sUlozenymi.length > 0 && bezUlozenych.length > 0,
    `s uloženými ${sUlozenymi.length}, bez uložených ${bezUlozenych.length} požadavků`);
  pravda('s uloženými pozemky si vezme rejstřík klíčů',
    sUlozenymi.indexOf('data/klice-okresu.json') !== -1, sUlozenymi.join(', '));
  pravda('a z něj jen okresní řezy, ne celá data',
    sUlozenymi.some((x) => /^data\/okres\//.test(x))
    && sUlozenymi.indexOf('data/opportunities.json') === -1,
    `stáhlo se: ${sUlozenymi.join(', ')}`);
  pravda('ani bez uložených pozemků se celek nestahuje (ukázka je jeden řez)',
    bezUlozenych.indexOf('data/opportunities.json') === -1,
    `stáhlo se: ${bezUlozenych.join(', ')}`);
  /* A kolik to ušetřilo. Mez je volná schválně: smyslem je, aby se
     nedalo nepozorovaně vrátit ke stahování celku, ne doladit bajty. */
  const vazi = (seznam) => seznam.reduce((a, x) => a + velikost(x), 0);
  pravda(`a je to měřitelně méně než celek (${(celek / 1024).toFixed(0)} kB)`,
    celek > 0 && vazi(sUlozenymi) < celek / 2 && vazi(bezUlozenych) < celek / 2,
    `s uloženými ${(vazi(sUlozenymi) / 1024).toFixed(0)} kB,`
    + ` bez uložených ${(vazi(bezUlozenych) / 1024).toFixed(0)} kB`);
}

await p.evaluate(() => localStorage.setItem('pk_fav_v1', JSON.stringify(['tenhle|klic|neexistuje||'])));
await p.reload({ waitUntil: 'domcontentloaded' });
await domUtichlo(p, 350);   // bylo waitForTimeout(2000)
const zmizely = await p.evaluate(() => (document.getElementById('porovnani') || {}).textContent.trim().slice(0, 80));
pravda('uložený pozemek, který už v nabídce není, stránku neshodí',
  /uložen/i.test(zmizely) && chyby.length === 0, `${zmizely} | ${chyby.join(' ')}`);
pravda('a při ničem z toho stránka nespadla', chyby.length === 0, chyby.join(' | '));

/* --- 4) NA TELEFONU UŽ TO NENÍ TABULKA, ALE KARTY -------------------
 * Sedm sloupců mělo v 390px okně 769 px: „Cena za m²", kvůli které se
 * porovnává a kterou tabulka zeleně značí, začínala 87 px ZA okrajem.
 * Lepil se proto první sloupec a vpravo byla maska „jede se dál".
 * Od 26. 12. se na úzkém okně nejede nikam: každý řádek je karta
 * s dvojicemi „název údaje — hodnota" pod sebou, jako nabídky na webu.
 * Zkouška tedy měří opak toho, co měřila dřív — že se NEPOSOUVÁ a že
 * jsou všechny údaje vidět naráz. Posouvání a maska se měří dál, ale
 * na šířce tabletu (760 px), kde tabulka zůstává tabulkou.
 */
{
  const mob = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true });
  const pm = await mob.newPage();
  await pm.goto(`${BASE}/porovnani.html`, { waitUntil: 'domcontentloaded' });
  await pm.evaluate(() => localStorage.removeItem('pk_fav_v1'));
  await pm.reload({ waitUntil: 'domcontentloaded' });
  await domUtichlo(pm, 350);   // bylo waitForTimeout(2500)
  const v = await pm.evaluate(() => {
    const o = document.querySelector('.por-tab-obal');
    if (!o) return null;
    const prvni = o.querySelector('tbody th');
    const zaOkrajem = (el, r) => {
      const q = el.getBoundingClientRect();
      return q.left >= r.left - 1 && q.right <= r.right + 1;
    };
    const pred = zaOkrajem(prvni, o.getBoundingClientRect());
    o.scrollLeft = o.scrollWidth;              // posuň až na konec
    const po = zaOkrajem(prvni, o.getBoundingClientRect());
    return { presahuje: o.scrollWidth - o.clientWidth, pred, po,
      lepi: getComputedStyle(prvni).position,
      nazev: (prvni.textContent || '').trim().slice(0, 30) };
  });
  pravda('na telefonu se tabulka porovnání vůbec vykreslila', !!v, 'obal tabulky nenalezen');
  if (v) {
    /* Pojistka: kdyby se tabulka na telefon vešla, nebylo by co lepit
       a kontrola pod tím by prošla naprázdno. */
    pravda('a nic se v ní neposouvá do strany', v.presahuje <= 1,
      `přesah ${v.presahuje} px`);
    pravda('název pozemku je vidět hned', v.pred, `„${v.nazev}" mimo okno`);
  }
  /* VŠECHNY ÚDAJE NARÁZ. Karta má smysl jen tehdy, když v ní opravdu
     stojí i to, co dřív leželo za okrajem — především cena za metr. */
  const karta = await pm.evaluate(() => {
    const r = document.querySelector('.por-tab tbody tr');
    if (!r) return null;
    const o = r.getBoundingClientRect();
    const vidi = [];
    r.querySelectorAll('td').forEach((td) => {
      const q = td.getBoundingClientRect();
      if (!q.width || getComputedStyle(td).display === 'none') return;
      if (q.left >= o.left - 1 && q.right <= o.right + 1) vidi.push(td.getAttribute('data-s'));
    });
    return { vidi, popisek: getComputedStyle(r.querySelector('td'), '::before').content };
  });
  pravda('v kartě stojí cena, výměra i cena za m² naráz',
    !!karta && ['Cena', 'Výměra', 'Cena za m²'].every((x) => karta.vidi.indexOf(x) >= 0),
    karta ? karta.vidi.join(', ') : 'karta nenalezena');
  pravda('a u každého čísla stojí, co znamená',
    !!karta && /\w/.test(karta.popisek || '') && karta.popisek !== 'none',
    karta ? `::before = ${karta.popisek}` : '—');
  await mob.close();
}

/* 4a) A NA TABLETU ZŮSTÁVÁ TABULKA, KTERÁ SE POSOUVÁ.
   Od 701 px výš je srovnání vedle sebe silnější než karty, jen se
   pořád nevejde celé (sedm sloupců má 769 px) — proto se tam měří
   lepicí první sloupec a maska u pravé hrany, tedy to, co se do
   700 px měřilo na telefonu. Měří se těsně nad hranicí, na 710 px. */
{
  const mob = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 710, height: 900 },
    isMobile: true, hasTouch: true });
  const pm = await mob.newPage();
  await pm.goto(`${BASE}/porovnani.html`, { waitUntil: 'domcontentloaded' });
  await pm.evaluate(() => localStorage.removeItem('pk_fav_v1'));
  await pm.reload({ waitUntil: 'domcontentloaded' });
  await domUtichlo(pm, 350);
  const v = await pm.evaluate(() => {
    const o = document.querySelector('.por-tab-obal');
    if (!o) return null;
    const prvni = o.querySelector('tbody th');
    const zaOkrajem = (el, r) => {
      const q = el.getBoundingClientRect();
      return q.left >= r.left - 1 && q.right <= r.right + 1;
    };
    const pred = zaOkrajem(prvni, o.getBoundingClientRect());
    o.scrollLeft = o.scrollWidth;
    const po = zaOkrajem(prvni, o.getBoundingClientRect());
    return { presahuje: o.scrollWidth - o.clientWidth, pred, po,
      lepi: getComputedStyle(prvni).position,
      nazev: (prvni.textContent || '').trim().slice(0, 30) };
  });
  pravda('na tabletu se tabulka nevejde do šířky', !!v && v.presahuje > 20,
    v ? `přesah ${v.presahuje} px` : 'obal tabulky nenalezen');
  if (v) {
    pravda('a název pozemku zůstává vidět i po posunutí na druhý konec', v.po,
      `po posunu je „${v.nazev}" mimo okno (position: ${v.lepi})`);
  }

  /* STÍN ZA PRAVOU HRANOU — „TABULKA POKRAČUJE".
     Vlevo to prozradí přilepený první sloupec (kontroly výš), vpravo
     dlouho nebylo nic: hlavička „CENA ZA M²" se uřízla uprostřed slova
     a vypadalo to jako chyba vykreslení. Maska .je-dal to říká — a
     musí UMĚT ZMIZET: po dojetí na konec už není co slibovat.
     Čeká se na třídu, ne na čas: `scrollLeft` vyvolá událost scroll
     až po kroku, takže čtení hned za zápisem měří stav před ním. */
  await pm.evaluate(() => { document.querySelector('.por-tab-obal').scrollLeft = 0; });
  const naZacatku = await pm.waitForFunction(
    () => document.querySelector('.por-tab-obal').classList.contains('je-dal'),
    null, { timeout: 15000 }).then(() => true).catch(() => false);
  pravda('na začátku tabulky maska říká, že se jede dál', naZacatku,
    'třída .je-dal na .por-tab-obal není — vpravo nic nenapovídá, že tabulka pokračuje');
  const maskaZacatek = await pm.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.por-tab-obal'));
    return c.maskImage !== 'none' ? c.maskImage : c.webkitMaskImage;
  });
  pravda('a je to opravdu maska, ne jen třída',
    /gradient/.test(maskaZacatek || ''), `mask-image: ${maskaZacatek}`);
  await pm.evaluate(() => {
    const o = document.querySelector('.por-tab-obal');
    o.scrollLeft = o.scrollWidth;
  });
  const naKonci = await pm.waitForFunction(
    () => !document.querySelector('.por-tab-obal').classList.contains('je-dal'),
    null, { timeout: 15000 }).then(() => true).catch(() => false);
  pravda('a po dojetí na konec zmizí (jinak by lhala)', naKonci,
    'maska zůstala i na konci tabulky');
  await mob.close();
}

/* 4b) A TÁŽ MASKA NA data.html.
   Tabulka „Data Parcelky" se na telefonu posouvá do strany stejně jako
   tahle — naměřeno 20. 10.: 460 px obsahu do 348 px okna — a o tom, že
   pokračuje, nedávala znát nic. Opravilo se to tím, že se stín zapíná
   DŘÍV, než se js/porovnani.js ukončí na chybějícím #porovnani; tahle
   kontrola hlídá, že ten průchod nikdo nepřesune zpátky pod strážce.
   Měří se jen ten obal, který opravdu přetéká: první tabulka na
   stránce se do okna vejde a maska by u ní lhala. */
{
  const mob2 = await prohlizec.newContext({ bypassCSP: true,  viewport: { width: 390, height: 780 },
    isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const pd = await mob2.newPage();
  await pd.goto(`${BASE}/data.html`, { waitUntil: 'load' });
  await pd.waitForSelector('.dt-tab-obal', { timeout: 30000 }).catch(() => {});
  const stav = await pd.evaluate(() => {
    const obaly = [...document.querySelectorAll('.dt-tab-obal')];
    const pretekajici = obaly.filter((o) => o.scrollWidth - o.clientWidth > 8);
    return {
      obalu: obaly.length,
      pretekajicich: pretekajici.length,
      bezMasky: pretekajici.filter((o) => !o.classList.contains('je-dal'))
        .map((o) => o.scrollWidth + '/' + o.clientWidth),
      maska: pretekajici.length
        ? ((getComputedStyle(pretekajici[0]).maskImage !== 'none'
            ? getComputedStyle(pretekajici[0]).maskImage
            : getComputedStyle(pretekajici[0]).webkitMaskImage) || '')
        : '',
    };
  });
  pravda(`je co měřit — na data.html přetéká ${stav.pretekajicich} z ${stav.obalu} tabulek`,
    stav.pretekajicich > 0,
    'žádná tabulka nepřetéká — kontrola by prošla na prázdnu');
  pravda('a každá přetékající říká maskou, že pokračuje',
    stav.bezMasky.length === 0, 'bez masky: ' + stav.bezMasky.join(', '));
  pravda('a je to opravdu maska, ne jen třída',
    /gradient/.test(stav.maska), `mask-image: ${stav.maska}`);
  await mob2.close();
}

/* 5) ÚŘEDNÍ CENA (§ 12) MUSÍ BÝT V TABULCE POZNAT.
   U prodeje státní půdy stanoví cenu úřad, ne trh. Web to označuje na
   kartě, v bloku i rádcem na stránce pozemku a v krajských výpisech —
   tahle tabulka byla jediné místo, kde taková nabídka vyšla jako
   obyčejné „Na prodej". A zeleně se v ní doporučuje nejnižší cena za
   metr: změřeno, že ze 282 skupin okres|druh by ji v 51 dostala právě
   cena od úřadu.
   Zelená zůstává (ta cena za metr opravdu nejnižší je), přidal se
   údaj, ČÍ ta cena je. Vzorek je schválně smíšený — jedna § 12 a jedna
   běžná — aby se poznalo i to, že se odznak nerozlezl na všechny
   řádky. */
{
  const uredni = D.filter((d) => CENY.spravniCena && CENY.spravniCena(d)
    && d.price > 0 && d.area > 0 && zaMetrM(d) != null);
  const bezne = D.filter((d) => !(CENY.spravniCena && CENY.spravniCena(d))
    && !d.podil && d.price > 0 && d.area > 0 && zaMetrM(d) != null);
  /* § 12 V DATECH BÝT NEMUSÍ, A NENÍ TO VADA. Když Státní pozemkový
     úřad zrovna nemá vyhlášenou prodejní kampaň, nabídek s úředně
     stanovenou cenou je nula — doloženo v scripts/vzorek-urednich-cen.mjs,
     který se na to ptá hlídky zdrojů, ne věštby. */
  pravda(`v datech je úřední i běžná cena (${uredni.length} a ${bezne.length})`,
    vzorekStaci(uredni.length, 10) && bezne.length >= 10,
    `§ 12: ${uredni.length}, běžných: ${bezne.length}${procNeni(uredni.length, 10)}`);
  if (uredni.length && bezne.length) {
    const dvojice = [uredni[0], bezne[0]];
    await p.evaluate((k) => localStorage.setItem('pk_fav_v1', JSON.stringify(k)), dvojice.map(klic));
    await p.reload({ waitUntil: 'domcontentloaded' });
    await domUtichlo(p, 350);   // bylo waitForTimeout(2500)
    const v = await p.evaluate(() => {
      const rad = [...document.querySelectorAll('.por-tab tbody tr')];
      return rad.map((r) => ({
        obec: (r.querySelector('th a') || {}).textContent || '',
        urad: !!r.querySelector('.por-urad'),
        titulek: (r.querySelector('.por-urad') || {}).title || '',
      }));
    });
    pravda('oba uložené pozemky jsou v tabulce', v.length === 2, `řádků ${v.length}`);
    const rUrad = v.find((r) => r.obec.trim() === (dvojice[0].place || '').trim());
    const rBezny = v.find((r) => r.obec.trim() === (dvojice[1].place || '').trim());
    pravda('u úřední ceny stojí v tabulce odznak § 12',
      !!(rUrad && rUrad.urad), JSON.stringify(v));
    pravda('a jeho popisek říká, že cenu stanovil úřad, ne trh',
      !!(rUrad && /úřad|§ 12/.test(rUrad.titulek) && /oprávněné osobě/.test(rUrad.titulek)),
      (rUrad || {}).titulek || '');
    pravda('u běžné nabídky ten odznak není',
      !!(rBezny && !rBezny.urad), JSON.stringify(v));
  }
}

/* --- ŽÁDNÁ VĚTA NESMÍ KONČIT V PŮLCE ---------------------------
 *
 * Nalezeno na snímku: pod nadpisem „Takhle to vypadá" končilo
 * vysvětlení slovem „co…". Třída `.por-pozn` totiž sloužila DVĚMA
 * různým věcem — čtyřem vysvětlujícím odstavcům na stránce a MOJÍ
 * poznámce v buňce tabulky — a pravidlo psané pro tu buňku
 * (`-webkit-line-clamp:2`) uřízlo i ty odstavce.
 *
 * Měří se oboí: odstavec musí být vidět celý, a poznámka v tabulce
 * se dál zkracovat SMÍ. Bez té druhé poloviny by kontrola prošla i po
 * zrušení zkracování úplně — tedy po záměně jedné vady za druhou.
 */
{
  const pv = await prohlizec.newPage({ viewport: { width: 1440, height: 900 } });
  await pv.goto(`${BASE}/porovnani.html`, { waitUntil: 'domcontentloaded' });
  await pv.evaluate(() => localStorage.removeItem('pk_fav_v1'));
  await pv.reload({ waitUntil: 'domcontentloaded' });
  await domUtichlo(pv, 350);   // bylo waitForTimeout(1800)
  const v = await pv.evaluate(() => {
    /* Ořez pozná jedině porovnání skutečné a vykreslené výšky; samotný
       `overflow:hidden` ještě nic neznamená, dokud se text vejde. */
    const urizle = [...document.querySelectorAll('main p, main li')]
      .filter((e) => e.getClientRects().length && e.scrollHeight > e.clientHeight + 1)
      .map((e) => ({ t: (e.textContent || '').trim().slice(0, 48),
        je: e.clientHeight, chce: e.scrollHeight, tridy: e.className }));
    /* Poznámka v tabulce se ukazuje jen u uloženého pozemku s poznámkou,
       takže se tu nekreslí — pravidlo pro ni se změří na zkušebním prvku. */
    const zk = document.createElement('span');
    zk.className = 'por-moje-pozn';
    document.body.appendChild(zk);
    const clamp = getComputedStyle(zk).webkitLineClamp;
    zk.remove();
    const odstavcu = document.querySelectorAll('main p').length;
    return { urizle, clamp, odstavcu };
  });
  await pv.close();
  pravda(`žádný odstavec na porovnání nekončí v půlce (${v.odstavcu} měřeno)`,
    v.odstavcu >= 3 && v.urizle.length === 0, JSON.stringify(v.urizle));
  pravda('a moje poznámka v tabulce se dál zkracuje na dva řádky',
    v.clamp === '2', `-webkit-line-clamp je „${v.clamp}"`);
}

await prohlizec.close();
console.log('\nPorovnání uložených pozemků');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) { console.log('::error::Porovnání: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
process.exit(0);
