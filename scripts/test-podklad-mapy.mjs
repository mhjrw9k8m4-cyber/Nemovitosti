// Test: přepínač podkladu hlavní mapy (základní / letecký).
//
// Spuštění: node scripts/test-podklad-mapy.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome)
//
// Na detailu pozemku šlo přepnout na letecký snímek odjakživa (a je tam
// dokonce výchozí), na hlavní mapě ne. Kdo chtěl vidět, jestli k pozemku
// vede cesta nebo je kolem les, musel nejdřív otevřít konkrétní nabídku —
// jenže právě na přehledu se rozhoduje, kterou vůbec otevřít.
//
// Tři věci, u kterých se dá udělat tichá chyba:
//  1. FILTR. Pravidlo .pk-basemap stahuje barevnost ZÁKLADNÍ mapy do
//     palety webu. Na fotografii by z lesa a pole udělalo stejnou šeď —
//     tedy by zrušilo to jediné, kvůli čemu si člověk letecký zapíná.
//  2. VÝCHOZÍ STAV. Na pohledu přes celou republiku je letecký snímek
//     hnědozelená kaše, ve které tečky nabídek zaniknou. Začínat se
//     proto musí základní mapou.
//  3. JEDEN ZDROJ ADRES. Definice podkladů se nesmí opisovat; jsou
//     v js/snimek.js kvůli detailu a hlavní mapa je BERE ODTAMTUD.
//     Dvě kopie adres dlaždic se rozejdou jako všechno zdvojené.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { naMapu } from './zkouska-pohled.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Podklad mapy', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
function hotovo() {
  console.log('\nPodklad hlavní mapy');
  console.log(zpravy.join('\n'));
  console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
  if (chyb) { console.log('::error::Podklad mapy: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
  process.exit(0);
}

/* ---- 1) adresy dlaždic se neopisují (bez prohlížeče) ---- */
{
  const main = readFileSync(path.join(KOREN, 'js', 'main.js'), 'utf8');
  const bez = main.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  pravda('hlavní mapa bere podklady z js/snimek.js, neopisuje je',
    /PK_SNIMEK\s*&&\s*window\.PK_SNIMEK\.podklady|PK_SNIMEK\.podklady/.test(bez),
    'v js/main.js není odkaz na window.PK_SNIMEK.podklady');
  /* Jedna adresa OSM v main.js zůstat smí — je to záložní definice pro
     případ, že by se snimek.js nenačetl. Víc než jedna znamená kopii. */
  const arcgis = (bez.match(/arcgisonline|World_Imagery/g) || []).length;
  pravda('a adresa leteckých dlaždic v main.js vůbec není', arcgis === 0,
    `nalezeno ${arcgis}× — to je kopie, která se rozejde`);
}

const prohlizec = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });

async function otevri(sirka, dotyk) {
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: sirka, height: 900 },
    hasTouch: !!dotyk, isMobile: !!dotyk });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await p.waitForTimeout(2300);
  /* Na telefonu je vidět jen jeden pohled a tady se měří MAPA — bez
     přepnutí by se měřil prvek o nulové velikosti a vypadalo by to,
     že přepínač chybí. (Napoprvé se to tak i stalo.)
     Dřív tu stálo `.mvt-btn:not(.active)`, tedy „ten druhý". Ve chvíli,
     kdy se 17. 10. výchozí pohled obrátil na mapu, to začalo přepínat na
     SEZNAM a dvě kontroly spadly na šířce 0 px. Pohled se proto žádá
     jménem. */
  if (dotyk) { await naMapu(p, 1600); }
  return { ctx, p };
}
/* PŘEPÍNAČ PODKLADU JE OD 15. 10. V PANELU „VRSTVY", NE NAD MAPOU.
   Nad mapou zbyla tři tlačítka s ikonou; podklad, barvy teček i vrstvy
   úřadů jsou za tlačítkem „Vrstvy" (naměřeno: rozhraní nad mapou
   18,3 % → 5,7 % její plochy). Zkouška proto panel nejdřív otevře —
   a musí ho otevřít i po každém načtení stránky znovu. */
const otevriPanel = async (p) => {
  const otevreno = await p.evaluate(() => {
    const b = document.getElementById('map-vrstvy'), s = document.getElementById('map-sheet');
    if (!b || !s) return 'chybí';
    if (!s.hidden) return true;
    b.click();
    return !s.hidden;
  });
  await p.waitForTimeout(300);
  return otevreno;
};
/* NA PŘEHLEDU REPUBLIKY ŽÁDNÉ DLAŽDICE NEJSOU (od 27. 12. 2026).
   Při tom přiblížení si OpenStreetMap sama vypisuje jména krajů
   a k tomu Lipsko, Vídeň a Bratislavu — majitel chtěl čistý tvar
   země, takže se podklad na přehledu odpojí a vrací se až po výběru
   kraje, kde o to jde: kde nabídka leží. Zkouška proto nejdřív
   klepne doprostřed mapy (tam je vždycky nějaký kraj) a teprve pak
   se ptá na podkladovou vrstvu. Bez toho měřila prázdno a hlásila,
   že se „základní podklad vůbec nenašel". */
const vyberKraj = async (p) => {
  const r = await p.evaluate(() => {
    const m = document.getElementById('mapa');
    if (!m) return null;
    const b = m.getBoundingClientRect();
    return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
  });
  if (!r) return false;
  /* Na dotyku je mapa po načtení ZAMČENÁ (bere rolování stránky) a první
     klepnutí ji jen probudí — člověk to na telefonu dělá stejně: klepne,
     nic se nestane, klepne znovu. Bez toho vybere kraj až druhé volání
     a zkouška měří prázdno (js/main.js, probudMapu). */
  const zamcena = await p.evaluate(() =>
    !(window.PK_MAPA && window.PK_MAPA.dragging && window.PK_MAPA.dragging.enabled()));
  if (zamcena) { await p.mouse.click(r.x, r.y); await p.waitForTimeout(700); }
  await p.mouse.click(r.x, r.y);
  await p.waitForTimeout(1400);
  return p.evaluate(() => !!document.querySelector('.leaflet-tile-pane img'));
};
const stav = (p) => p.evaluate(() => {
  const b = [...document.querySelectorAll('#map-podklad button')];
  const o = document.querySelector('#map-podklad');
  const vrstva = document.querySelector('.leaflet-tile-pane .leaflet-layer');
  const dl = document.querySelector('.leaflet-tile-pane img');
  return {
    je: !!o, volby: b.map((x) => x.getAttribute('data-podklad')),
    zapnuta: (b.find((x) => x.classList.contains('on')) || {}).getAttribute
      ? b.find((x) => x.classList.contains('on')).getAttribute('data-podklad') : null,
    trida: vrstva ? vrstva.className : null,
    filtr: vrstva ? getComputedStyle(vrstva).filter : null,
    dlazdice: dl ? dl.src : null,
    vyska: b[0] ? Math.round(b[0].getBoundingClientRect().height) : 0,
    sirka: o ? Math.round(o.getBoundingClientRect().width) : 0,
    pretejka: o ? o.getBoundingClientRect().right > document.documentElement.clientWidth + 1 : null,
  };
});

/* ---- 2) přepínání a filtr ---- */
{
  const { ctx, p } = await otevri(1280, false);
  const s0 = await stav(p);
  // PŘEDPOKLAD: bez přepínače nemá smysl měřit nic dalšího
  pravda('na hlavní mapě je přepínač podkladu', s0.je && s0.volby.length >= 2,
    JSON.stringify(s0.volby));
  if (!s0.je) { await prohlizec.close(); hotovo(); }

  pravda('začíná se ZÁKLADNÍ mapou (na celé ČR je letecký snímek kaše)',
    s0.zapnuta === 'zakladni', `zapnuto: ${s0.zapnuta}`);
  /* Teď do kraje, kde dlaždice jsou — viz poznámka u vyberKraj. */
  const dlazdiceJsou = await vyberKraj(p);
  pravda('po výběru kraje se podkladová mapa vrátí', dlazdiceJsou === true,
    'po klepnutí do kraje se nenačetla ani jedna dlaždice');
  await otevriPanel(p);
  const sK = await stav(p);
  pravda('a základní mapa je stažená do palety webu (filtr)',
    /grayscale|saturate/.test(sK.filtr || ''), `filtr: ${sK.filtr}`);
  pravda('a bere se z OpenStreetMap', /openstreetmap/i.test(sK.dlazdice || ''), sK.dlazdice);

  await otevriPanel(p);
  await p.click('#map-podklad button[data-podklad="letecka"]');
  await p.waitForTimeout(1800);
  const s1 = await stav(p);
  pravda('klepnutím se přepne na letecký snímek', s1.zapnuta === 'letecka',
    `zapnuto: ${s1.zapnuta}`);
  pravda('a dlaždice jsou opravdu z leteckého zdroje',
    /arcgisonline|World_Imagery/i.test(s1.dlazdice || ''), s1.dlazdice);
  /* Tohle je ta tichá chyba: filtr nechaný na fotografii. */
  pravda('a NEFILTRUJE se — z fotografie by filtr udělal šeď',
    (s1.filtr || 'none') === 'none', `filtr na snímku: ${s1.filtr}`);

  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(2300);
  const s2 = await stav(p);
  pravda('volba vydrží i po načtení stránky znovu', s2.zapnuta === 'letecka',
    `po obnovení: ${s2.zapnuta}`);

  await otevriPanel(p);
  await p.click('#map-podklad button[data-podklad="zakladni"]');
  await p.waitForTimeout(1500);
  const s3 = await stav(p);
  pravda('a dá se vrátit zpátky i s filtrem',
    s3.zapnuta === 'zakladni' && /grayscale|saturate/.test(s3.filtr || ''),
    `${s3.zapnuta}, filtr ${s3.filtr}`);
  await ctx.close();
}

/* ---- 3) na telefonu se dá trefit prstem ---- */
{
  const { ctx, p } = await otevri(390, true);
  /* Přepínač je od 15. 10. v panelu „Vrstvy" — na telefonu se tedy měří
     s otevřeným panelem. Nad mapou by jinak musel stát pruh, který
     z ní ukusuje (naměřeno: rozhraní nad mapou 18,3 % → 5,7 %). */
  pravda('panel „co je na mapě vidět" se na telefonu otevře',
    await otevriPanel(p) === true, 'tlačítko „Vrstvy" panel neotevřelo');
  const s = await stav(p);
  pravda('na telefonu je přepínač vidět', s.je && s.sirka > 60,
    `šířka ${s.sirka} px`);
  pravda('a dá se trefit prstem (44 px)', s.vyska >= 44, `${s.vyska} px`);
  pravda('a nepřetéká z obrazovky', s.pretejka === false);
  await ctx.close();
}

/* ===== OSTRÉ DLAŽDICE JEN NA LETECKÉ =================================
   Na telefonu s trojnásobnou hustotou pixelů se dlaždice 256 px jen
   roztáhne. detectRetina si řekne o dlaždice o stupeň hlouběji a vykreslí
   je na poloviční stranu — změřeno na šachovnici v hustotě mapového
   detailu: hranová energie 14,8 → 29,5, tedy dvojnásobek. Stojí to ale
   čtyřnásobek stažených dlaždic (6 → 24 na obrazovku), a to z cizího
   serveru.
   Proto se zapíná JEN na leteckém snímku: ten si zapíná ten, kdo chce
   vidět, co na pozemku roste. Základní mapa jede z veřejných dlaždic
   OpenStreetMap, které na takový provoz nejsou, a je navíc odbarvená na
   92 % — jemný detail v ní nikdo nehledá.
   Je to rozhodnutí o cizím serveru, ne vkusovka, takže se hlídá: aby se
   nezaplo plošně nedopatřením ani nevyplo, až na to někdo sáhne. */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2600);

  const zjisti = () => p.evaluate(() => {
    let vrstva = null;
    window.PK_MAPA.eachLayer((l) => { if (l.getTileUrl) vrstva = l; });
    if (!vrstva) return null;
    return { retina: !!vrstva.options.detectRetina, url: String(vrstva._url || ''),
      /* Leaflet si při detectRetina sám zvedne zoomOffset o 1. */
      posun: vrstva.options.zoomOffset || 0 };
  });

  /* Na telefonu je výchozí pohled SEZNAM, takže se nejdřív musí
     přepnout na mapu — jinak má #mapa nulovou velikost a nedá se do ní
     klepnout. A pak teprve do kraje: na přehledu republiky žádná
     dlaždicová vrstva k mapě připojená není (viz vyberKraj výš). */
  await naMapu(p, 1600);
  await vyberKraj(p);
  const zakl = await zjisti();
  pravda('základní podklad se vůbec našel', !!zakl, 'žádná dlaždicová vrstva');
  pravda('základní mapa ostré dlaždice NEžádá (jede z veřejných dlaždic OSM)',
    zakl && zakl.retina === false, zakl ? `detectRetina=${zakl.retina} na ${zakl.url.slice(0, 48)}` : '—');

  await p.evaluate(() => {
    const b = document.querySelector('#map-podklad [data-podklad="letecka"]');
    if (b) b.click();
  });
  await p.waitForTimeout(1200);
  const foto = await zjisti();
  pravda('letecký snímek naopak ostré dlaždice žádá',
    foto && foto.retina === true, foto ? `detectRetina=${foto.retina} na ${foto.url.slice(0, 48)}` : '—');
  pravda('a Leaflet si o ně opravdu sáhne o stupeň hlouběji',
    foto && foto.posun >= 1, foto ? `zoomOffset ${foto.posun}` : '—');
  await ctx.close();
}

await prohlizec.close();
hotovo();
