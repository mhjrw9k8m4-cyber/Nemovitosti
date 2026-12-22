/* Test: barva u verdiktu o ceně.
 *
 * Spuštění: PW_CHROMIUM=… node scripts/test-verdikt.mjs
 *
 * Verdikt „Výhodná / Průměrná / Vyšší cena" je hodnocení, ne ozdoba.
 * Dvě věci se u něj rozbily potichu a obojí bylo vidět jen na obrazovce:
 *
 * 1) Odznak měl svou barvu nastavenou jen u „mid" a „warn". „good"
 *    i „bad" zůstávaly na výchozím --znacka-svetla, což je v tomhle
 *    motivu ZELENÁ. „Vyšší cena" tedy nosila zelený odznak na červené
 *    kartě — a zelená všude jinde na webu znamená „v pořádku".
 *    Ta zelená navíc s tmavým textem odznaku dávala jen 2,66 : 1.
 *
 * 2) Pravidlo .md-verdict.good se do stylů vůbec nedostalo. Vysvětlující
 *    komentář nad ním byl rozdělený na dva a mezi nimi zůstala volná
 *    věta s koncovou značkou komentáře; prohlížeč to bere jako rozbité
 *    pravidlo a při zotavení spolkne i řádek za ním. „Výhodná cena"
 *    proto neměla ani zelený podklad karty. V souboru to přitom
 *    vypadalo naprosto normálně — přečtením CSS se to nepozná.
 *
 * Proto se tu neptáme souboru, ale PROHLÍŽEČE: zná to pravidlo, a jakou
 * barvu z něj doopravdy spočítá?
 *
 * MĚŘÍ SE ŽIVÝ VERDIKT NA STRÁNCE POZEMKU (.pz-verdict / .pv-badge).
 * Dřív se měřil ten v panelu nad mapou (.md-verdict) — jenže ten panel
 * se nikdy neotevřel, takže patnáct kontrol dokazovalo něco o kódu,
 * který se nevykreslil. Přesunutím na živé místo se hned ukázaly dvě
 * vady, které tam byly celou dobu: odznak „Cena k ověření" neměl žádné
 * pozadí (rgba(0, 0, 0, 0)) a odznak „Výhodná cena" měl tmavý text na
 * modré, tedy 3,11 : 1 proti normě 4,5.
 */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { PORT } from './port-zkousky.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Verdikt', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const TYPY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json' };
const server = createServer((q, r) => {
  let f = decodeURIComponent(String(q.url).split('?')[0]);
  if (f === '/') f = '/index.html';
  const c = path.join(KOREN, f);
  if (!c.startsWith(KOREN)) { r.writeHead(403); r.end(); return; }
  try {
    const b = readFileSync(c);
    r.writeHead(200, { 'Content-Type': TYPY[path.extname(c)] || 'application/octet-stream' });
    r.end(b);
  } catch (e) { r.writeHead(404); r.end(); }
});
await new Promise((res) => server.listen(PORT, '127.0.0.1', res));

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block' });
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
});
const p = await ctx.newPage();
// Stránka pozemku si nese pravidla verdiktu ve vlastní hlavičce.
await p.goto(`http://127.0.0.1:${PORT}/pozemek.html`, { waitUntil: 'load' });
await p.waitForTimeout(1500);

/* --- 1) Zná prohlížeč všechna pravidla verdiktu? -------------------- */
const znama = await p.evaluate(() => {
  const out = [];
  /* V Chromiu má i obyčejné pravidlo vlastnost cssRules (kvůli vnořenému
     CSS), takže „když má cssRules, je to skupina" by přeskočilo všechno.
     Selektor se proto bere vždy a zanořuje se jen do neprázdných. */
  const proch = (list) => { for (let i = 0; i < list.length; i++) { const r = list[i];
    if (r.selectorText) out.push(r.selectorText.replace(/\s+/g, ' ').trim());
    if (r.cssRules && r.cssRules.length) proch(r.cssRules); } };
  for (const sh of Array.from(document.styleSheets)) {
    let rs; try { rs = sh.cssRules; } catch (e) { continue; }   // cizí doména (fonty)
    if (rs) proch(rs);
  }
  return out;
});
pravda(`prohlížeč načetl styly (${znama.length} pravidel — jinak zkouška nic neměří)`,
  znama.length > 500, `pravidel ${znama.length}`);
for (const sel of ['.pz-verdict', '.pz-verdict.good', '.pz-verdict.mid', '.pz-verdict.bad', '.pz-verdict.warn',
  '.pz-verdict.info']) {
  pravda(`pravidlo ${sel} se opravdu načetlo`, znama.indexOf(sel) !== -1,
    'v CSS je napsané, ale prohlížeč ho nezná — nejspíš ho spolkl rozbitý komentář nad ním');
}

/* --- 2) Jakou barvu z nich prohlížeč spočítá? ----------------------- */
const barvy = await p.evaluate(() => {
  const out = {};
  for (const cls of ['good', 'mid', 'bad', 'warn', 'info']) {
    const d = document.createElement('div');
    d.className = 'pz-verdict ' + cls;
    d.innerHTML = '<div class="pv-top"><span class="pv-badge">X</span></div>';
    document.body.appendChild(d);
    const bs = getComputedStyle(d.querySelector('.pv-badge'));
    const ds = getComputedStyle(d);
    /* Deska je nově bílá u všech verdiktů (karta po vzoru velkých
       inzertních webů: bílý podklad, tenká linka, barevný proužek
       vlevo). Barvu verdiktu proto nese PROUŽEK, ne výplň — a měří se
       tedy obojí: proužek jako nositel významu, výplň jen pro doklad,
       že deska zůstala neutrální. */
    out[cls] = { odznak: bs.backgroundColor, text: bs.color, panel: ds.backgroundColor,
      pruh: ds.borderLeftColor, pruhSirka: parseFloat(ds.borderLeftWidth) || 0 };
    d.remove();
  }
  return out;
});
function rgb(s) { const m = String(s).match(/\d+(\.\d+)?/g) || []; return m.slice(0, 3).map(Number); }
function lin(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function svit(c) { const [r, g, b] = c; return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
function kontrast(a, b) { const x = svit(rgb(a)), y = svit(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

// Text odznaku je drobný a tučný (12 px) → norma žádá 4,5 : 1.
for (const [cls, v] of Object.entries(barvy)) {
  const k = kontrast(v.odznak, v.text);
  pravda(`odznak „${cls}" je čitelný (${k.toFixed(2)} : 1)`, k >= 4.5,
    `barva ${v.odznak}, text ${v.text} — norma žádá 4,5 : 1 u drobného písma`);
}

/* Každý verdikt má SVOU barvu. Kdyby dva sdílely jednu, je odznak
   k ničemu — a přesně to se stalo: „good" i „bad" byly zelené. */
const odznaky = Object.entries(barvy).map(([c, v]) => [c, v.odznak]);
const shodne = odznaky.filter(([c, b], i) => odznaky.findIndex((x) => x[1] === b) !== i);
pravda('žádné dva verdikty nemají shodný odznak', shodne.length === 0,
  'shodují se: ' + shodne.map(([c, b]) => c + ' ' + b).join(', ') +
  '\n      ' + odznaky.map(([c, b]) => c + '=' + b).join('  '));

/* A „Vyšší cena" nesmí být zelená — zelená na tomhle webu znamená,
   že je něco v pořádku. Poznáme to podle toho, že zelená složka
   výrazně přebíjí červenou. */
const b = rgb(barvy.bad.odznak);
pravda('odznak „Vyšší cena" není zelený', !(b[1] > b[0] + 20),
  `barva ${barvy.bad.odznak} — zelená složka ${b[1]} proti červené ${b[0]}`);
/* VERDIKT NENÍ KATEGORIE — a tahle kontrola je tu proto, že to tak
   dlouho nebylo. Odznak „Výhodná cena" nosil --c-sale, tedy MODROU,
   kterou má na mapě i v odznaku význam „na prodej". V paletce u zelené
   přitom stojí výslovně: „zelená = v pořádku, NE kategorie na prodej".
   Karta kolem odznaku byla celou dobu zelená, takže si odznak a jeho
   vlastní deska protiřečily — a čtenář viděl u ceny barvu, která o kus
   výš znamená něco jiného.
   Měří se obojí: karta i odznak. Kdyby se odznak vrátil ke kategorii,
   zelená složka přestane převažovat a kontrola spadne. */
const g = rgb(barvy.good.pruh);
pravda('proužek u „Výhodné ceny" je zelený', g[1] > g[0] + 20,
  `podklad ${barvy.good.panel}`);
const go = rgb(barvy.good.odznak);
pravda('a odznak „Výhodná cena" je zelený taky, ne modrý jako kategorie',
  go[1] > go[0] + 20 && go[1] > go[2] + 20,
  `odznak ${barvy.good.odznak} — R ${go[0]}, G ${go[1]}, B ${go[2]}`);

/* Odznak bez pozadí není odznak. Přesně tohle měla „Cena k ověření":
   tři varianty ze čtyř byly v CSS vypsané a na čtvrtou se zapomnělo,
   takže jí zbyl průhledný ovál s textem. */
for (const [cls, v] of Object.entries(barvy)) {
  pravda(`odznak „${cls}" má vůbec nějaké pozadí`,
    !/rgba\(0, 0, 0, 0\)|transparent/.test(v.odznak), `pozadí je ${v.odznak}`);
}

/* Podklad karty se u „good" musí lišit od výchozího — právě ten se
   ztrácel, když pravidlo spolkl rozbitý komentář. */
const zaklad = await p.evaluate(() => {
  const d = document.createElement('div');
  d.className = 'pz-verdict';
  document.body.appendChild(d);
  const s = getComputedStyle(d);
  const v = { panel: s.backgroundColor, pruh: s.borderLeftColor };
  d.remove();
  return v;
});
/* Deska musí zůstat u všech stejná a neutrální — kdyby se někomu
   vrátila barevná výplň, je ze stránky zase skládanka. */
for (const cls of ['good', 'mid', 'bad', 'warn', 'info']) {
  pravda(`deska „${cls}" zůstává neutrální jako výchozí`, barvy[cls].panel === zaklad.panel,
    `podklad ${barvy[cls].panel}, výchozí ${zaklad.panel}`);
  pravda(`a proužek „${cls}" je dost silný, aby šel vidět`, barvy[cls].pruhSirka >= 3,
    `šířka ${barvy[cls].pruhSirka} px`);
}
for (const cls of ['good', 'mid', 'bad', 'warn', 'info']) {
  pravda(`karta „${cls}" má vlastní proužek, ne výchozí`, barvy[cls].pruh !== zaklad.pruh,
    `proužek ${barvy[cls].pruh} je stejný jako výchozí ${zaklad.pruh} — pravidlo se neuplatnilo`);
}

/* --- 3) DRAŽBA A EXEKUCE: MÍSTO MLČENÍ VYSVĚTLENÍ --------------------
   Percentilový verdikt se u nich nepočítá schválně: přihrádka je
   dělená podle typu nabídky a vyvolávacích cen téhož druhu je v jednom
   okrese nejvýš pár (naměřeno 1. 11.: největší přihrádka 4 kusy, tedy
   0 z 26 dražeb a 0 z 22 exekucí dostalo pořadí). To je správně —
   srovnat vyvolávací cenu s nabídkovými by u skoro každé dražby vydalo
   „levnější než 95 %", což nic neříká. Špatně bylo, že stránka pak
   o ceně nenapsala VŮBEC NIC.
   Hlídá se obojí, protože obojí se umí potichu překlopit: že pořadí
   u dražeb nevzniká (kdyby se přihrádky zase slily) a že na jeho místě
   stojí vysvětlení (kdyby ho někdo „uklidil"). */
const dataNabidky = JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8')).opportunities;
const souboryPozemku = (await import('node:fs')).readdirSync(KOREN).filter((f) => /^pozemek-.*\.html$/.test(f));
function strankaPro(x) {
  for (const f of souboryPozemku) {
    const h = readFileSync(path.join(KOREN, f), 'utf8');
    if (h.includes('"c":' + x.price) && h.includes('"v":' + x.area)) return f;
  }
  return null;
}
let overeno = 0;
for (const typ of ['drazba', 'exekuce']) {
  const slovo = typ === 'drazba' ? 'Dražby' : 'Exekuce';
  const jedna = typ === 'drazba' ? 'dražba' : 'exekuce';
  /* Podíl má svou vlastní, přísnější výstrahu a ta má přednost —
     hledá se tedy nabídka, která podíl NENÍ. */
  const kandidati = dataNabidky.filter((x) => x.type === typ && x.price > 0 && x.area > 0 && !x.podil);
  let hotovo = false, videno = [];
  for (const x of kandidati.slice(0, 6)) {
    const f = strankaPro(x);
    if (!f) continue;
    videno.push(f);
    await p.goto(`http://127.0.0.1:${PORT}/${f}`, { waitUntil: 'load' });
    await p.waitForTimeout(1800);
    const v = await p.evaluate(() => {
      const e = document.querySelector('.pz-verdict');
      if (!e || e.offsetParent === null) return null;
      return { cls: e.className, txt: (e.innerText || '').replace(/\s+/g, ' ') };
    });
    if (!v || /Prodává se podíl/.test(v.txt)) continue;
    /* DVĚ SPRÁVNÉ ODPOVĚDI, NE JEDNA. Když je vyvolávacích cen téhož
       druhu v okrese příliš málo, stojí na místě pořadí vysvětlení
       („Dražby neřadíme mezi nabídky… jen N — na pořadí je to málo").
       Když už jich dost je, pořadí se spočítá — ale JEN MEZI TÝMIŽ:
       1. 11. byla největší přihrádka 4 kusy, 22. 12. jich má Litoměřice
       17 a stránka říká „Levnější než 94 % pozemků téhož druhu
       V DRAŽBĚ v okrese Litoměřice (17 nabídek)". To není vada, to je
       to, co se tím dělením přihrádek sledovalo. Zkouška proto uzná obojí
       a u obou žádá POČET; co nesmí nikdy, je srovnat vyvolávací cenu
       s NABÍDKOVÝMI — právě proto se u pořadí hlídá, že u něj stojí
       „v dražbě" (resp. „v exekuci"). */
    const mlceniPryc = /pz-verdict info/.test(v.cls)
      && v.txt.indexOf(slovo + ' neřadíme mezi nabídky') !== -1
      && /jen \d+ — na pořadí je to málo/.test(v.txt);
    /* ŽÁDNÉ `\b` KOLEM ČESKÉHO SLOVA: po „dražbě" žádná hranice slova
       nestojí, protože „ě" není pro `\b` písmeno (táž past, kterou hlídá
       scripts/test-mrtva-hranice.mjs — a chytila i mě). */
    const vlastniPrihradka = new RegExp('(levnějš|dražš)[\\p{L}]* než[^.]*'
      + (typ === 'drazba' ? 'v dražbě' : 'v exekuci') + '[^.]*\\(\\d+ nabídek\\)', 'iu').test(v.txt);
    pravda(`${jedna} dostane místo mlčení vysvětlení, nebo pořadí mezi týmiž (${f})`,
      mlceniPryc || vlastniPrihradka,
      `vyšlo: [${v.cls}] ${v.txt.slice(0, 160)}`);
    pravda('a řekne, kolik srovnatelných nabídek vůbec je',
      /jen \d+ — na pořadí je to málo/.test(v.txt) || /\(\d+ nabídek\)/.test(v.txt),
      `bez počtu je z toho jen tvrzení: ${v.txt.slice(0, 160)}`);
    pravda('a pořadí si nevymyslí mezi NABÍDKOVÝMI cenami',
      !/(levnějš|dražš)[\p{L}]* než/u.test(v.txt) || vlastniPrihradka,
      `vyvolávací cena se nesmí řadit mezi nabídkové: ${v.txt.slice(0, 160)}`);
    overeno++; hotovo = true; break;
  }
  if (!hotovo) pravda(`${jedna} dostane místo mlčení vysvětlení`, false,
    videno.length
      ? 'prošlo se ' + videno.length + ' stránek (' + videno.slice(0, 3).join(', ')
        + ') a ani na jedné nestál blok o ceně — buď se vysvětlení přestalo vykreslovat, '
        + 'nebo byly všechny spoluvlastnický podíl'
      : 'v datech nebyla ani jedna taková nabídka, nebo se k ní nenašla stránka');
}
pravda('ověřeny oba typy (dražba i exekuce)', overeno === 2, 'ověřeno jen ' + overeno);

await prohlizec.close();
server.close();
console.log('\nBarva u verdiktu o ceně');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) { console.log('::error::Verdikt: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
process.exit(0);
