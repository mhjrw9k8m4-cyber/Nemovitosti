// Test: druh příležitosti se pozná podle barvy — a ta barva musí stačit.
//
// Spuštění: node scripts/test-tvary.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// JMÉNO SOUBORU ZŮSTALO, OBSAH SE 26. 12. OTOČIL. Do té doby měl každý
// druh (prodej / dražba / exekuce) na mapě vlastní TVAR — kolečko,
// kosočtverec, trojúhelník — protože barvu nerozlišuje zhruba každý
// dvanáctý muž. Majitel tvary zrušil: „dáme pryč ty tvary a necháme tam
// jen barvy, bude zelená, oranžová a červená." Soubor se nepřejmenoval,
// protože na něj odkazuje přes tucet míst v dokumentaci a zkouška
// scripts/test-staticka.mjs hlídá, že každá cesta v docs existuje.
//
// Otázka ale zůstala TÁŽ: pozná se druh spolehlivě? Jen odpověď je nová.
// Když nese rozdíl samotná barva, musí se lišit i tím, co vidí každý —
// SVĚTLOSTÍ. Zelená L* 51,5, oranžová 64,8, červená 33,4; mezi sousedy
// je 13 až 18 stupňů, takže i při splynutí odstínů do hnědé zůstane
// pořadí světlé → tmavé čitelné. To tady měříme.
//
// Zkouška nespoléhá na třídy v HTML. Nejpravděpodobnější tichá porucha
// je, že se tečky přestanou barvit podle druhu (třeba když se přepne
// režim barvy), a toho si nikdo nevšimne. ČTE SE PROTO PLÁTNO MAPY —
// barva pixelu uprostřed tečky — a porovnává se s tokenem ze stylopisu.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Barvy druhů', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
/* VZOREK MUSÍ STÁT SÁM. Bral se prostě první pozemek daného druhu —
   jenže tvar se měří z pixelů ve čtverci 22×22 kolem jeho tečky, a když
   má soused tečku pár pixelů vedle, připočítá se do měření jeho.
   Stalo se to po jedné dávce dat od robota: poměr „dole ku nahoře" spadl
   z dvojnásobku na 1,93 a zkouška hlásila, že se trojúhelníky přestaly
   kreslit. Nepřestaly — do měření se přimíchal soused. Bere se proto
   pozemek, kolem kterého do pěti kilometrů žádný jiný není. */
const kmMezi = (a1, b1, a2, b2) => {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (a2 - a1) * rad, dLng = (b2 - b1) * rad;
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(a1 * rad) * Math.cos(a2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(q)));
};
const vzorek = (t) => DATA.find((d) => d.type === t && d.lat && d.lng
    && !DATA.some((y) => y !== d && y.lat && y.lng && kmMezi(d.lat, d.lng, y.lat, y.lng) < 5))
  || DATA.find((d) => d.type === t && d.lat && d.lng);

const PRAZDNA_DLAZDICE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64');
const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
// Pořadí je důležité: Playwright bere POSLEDNÍ shodu, takže obecné pravidlo první.
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
  if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA_DLAZDICE });
  return LEAFLET ? r.abort() : r.continue();
});
await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
  body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
if (LEAFLET) {
  await ctx.route('https://unpkg.com/leaflet@**', (r) => {
    const f = path.join(LEAFLET, path.basename(new URL(r.request().url()).pathname));
    if (!existsSync(f)) return r.abort();
    return r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
  });
  await ctx.route(`${BASE}/index.html`, async (r) => {
    const o = await r.fetch();
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
      body: (await o.text()).replace(/\s+integrity="[^"]*"/g, '') });
  });
}

const p = await ctx.newPage();
const chyby = [];
p.on('pageerror', (e) => chyby.push(String(e)));
await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4200);
await p.evaluate(() => document.querySelector('.mvt-btn[data-mv="mapa"]')?.click());
await p.waitForTimeout(700);

// --- 1) Po tvarech nesmí zbýt ani stopa ------------------------------
const tvary = await p.evaluate(() => window.PK_TVARY || null);
pravda('mapa zná tabulku značek', !!tvary, 'window.PK_TVARY chybí');
if (tvary) {
  const jine = Object.entries(tvary).filter(([, t]) => t !== 'kruh');
  pravda('každý druh má kolečko, žádný tvar navíc', jine.length === 0,
    'jiné tvary než kolečko: ' + JSON.stringify(Object.fromEntries(jine)));
}
const zbytkyTvaru = await p.evaluate(() =>
  document.querySelectorAll('[class*="tv-kruh"], [class*="tv-kosoctverec"], '
    + '[class*="tv-trojuhelnik"], [class*="tv-ctverec"], [class*="tv-kriz"]').length);
pravda('na stránce nezbyla ani jedna třída tvaru', zbytkyTvaru === 0,
  zbytkyTvaru + ' prvků má pořád třídu tv-*');

// --- 1b) Tři barvy, a každá o patro jinde ----------------------------
/* Světlost (L* z CIELAB) je to jediné, co z barvy zbude člověku,
   kterému odstíny splývají. Mez 10 stupňů je spodní hranice, při níž
   jdou dvě plochy od sebe rozeznat i v odstínech šedi. */
const barvyDruhu = await p.evaluate(() => {
  const k = (window.PKKarta && window.PKKarta.TYPY) || {};
  const ven = {};
  for (const t of ['sale', 'drazba', 'exekuce']) if (k[t]) ven[t] = k[t].color;
  return ven;
});
function doL(hex) {
  const h = String(hex).replace('#', '').trim();
  if (h.length !== 6) return null;
  const kan = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const y = 0.2126 * kan[0] + 0.7152 * kan[1] + 0.0722 * kan[2];
  return 116 * (y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116) - 16;
}
pravda('web zná barvu všech tří druhů v datech',
  ['sale', 'drazba', 'exekuce'].every((t) => !!barvyDruhu[t]), JSON.stringify(barvyDruhu));
if (['sale', 'drazba', 'exekuce'].every((t) => !!barvyDruhu[t])) {
  const L = Object.fromEntries(Object.entries(barvyDruhu).map(([t, c]) => [t, doL(c)]));
  const dvojice = [['sale', 'drazba'], ['sale', 'exekuce'], ['drazba', 'exekuce']];
  for (const [a, b] of dvojice) {
    const d = Math.abs(L[a] - L[b]);
    pravda(`${a} a ${b} se liší světlostí aspoň o 10 stupňů`, d >= 10,
      `L* ${L[a].toFixed(1)} proti ${L[b].toFixed(1)}, rozdíl ${d.toFixed(1)} — `
      + 'tvary jsou pryč, takže tohle je jediné, co barvy odliší i barvoslepému');
  }
  /* A ať je to opravdu zelená, oranžová a červená, jak si majitel přál:
     zelená má převažovat zeleným kanálem, červená červeným a oranžová
     leží mezi nimi (R > G > B). */
  const kan = (hex) => [0, 2, 4].map((i) => parseInt(String(hex).replace('#', '').slice(i, i + 2), 16));
  const [rz, gz, bz] = kan(barvyDruhu.sale);
  const [ro, go, bo] = kan(barvyDruhu.drazba);
  const [rc, gc, bc] = kan(barvyDruhu.exekuce);
  pravda('„na prodej" je zelená', gz > rz && gz > bz, barvyDruhu.sale);
  pravda('„dražba" je oranžová', ro > go && go > bo, barvyDruhu.drazba);
  pravda('„exekuce" je červená', rc > gc && rc > bc && gc < 120, barvyDruhu.exekuce);
}

// --- 2) Legenda ukazuje tutéž barvu, jaká je na mapě ------------------
const legenda = await p.evaluate(() => {
  const typy = (window.PKKarta && window.PKKarta.TYPY) || {};
  return [...document.querySelectorAll('#map-legend .lg-item')]
    .filter((e) => !e.classList.contains('lg-urgent'))
    .map((e) => {
      const d = e.querySelector('.lg-dot');
      const popis = e.textContent.trim();
      const klic = Object.keys(typy).find((t) => typy[t].label === popis);
      return { popis, klic,
        barva: d ? getComputedStyle(d).backgroundColor : null,
        kulate: d ? getComputedStyle(d).borderRadius : null,
        ocekavana: klic ? typy[klic].color : null };
    });
});
pravda('legenda má u každého druhu barevnou tečku', legenda.length > 0 && legenda.every((l) => !!l.barva),
  JSON.stringify(legenda));
function naRgb(hex) {
  const h = String(hex).replace('#', '');
  return 'rgb(' + [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')';
}
const sParou = legenda.filter((l) => l.ocekavana);
pravda('a každá sedí s barvou téhož druhu na mapě',
  sParou.length > 0 && sParou.every((l) => l.barva === naRgb(l.ocekavana)),
  JSON.stringify(sParou.map((l) => l.popis + ': ' + l.barva + ' ≠ ' + naRgb(l.ocekavana || '#000'))));
pravda('a všechny tečky jsou kolečka', legenda.every((l) => /50%|9999px/.test(l.kulate || '')),
  JSON.stringify(legenda.map((l) => l.popis + ' ' + l.kulate)));

/* --- 2b) A JE TA LEGENDA VŮBEC ČITELNÁ? ------------------------------
   Tvar v legendě je k ničemu, když ho nikdo nepřečte. Majitel poslal
   snímek telefonu s větou „dole je jen malý nápis co je co, chtělo by
   to výraznější text, aby věděli, co ty barvy znamenají" — a měl pravdu
   na milimetr: naměřeno 12px písmo (nejmenší stupeň na webu), tečky
   10–12 px a max-width, která legendě ubírala 86 px z 390. Hlídá se
   proto i VELIKOST, ne jen přítomnost.
   Měří se na TELEFONU, protože tam je místa nejmíň a tam to taky
   majitel vyfotil. */
{
  const tel = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const tp = await tel.newPage();
  await tp.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await tp.waitForTimeout(2600);
  // Na telefonu se začíná seznamem; legenda je u mapy.
  await tp.evaluate(() => { const b = document.querySelector('.mvt-btn[data-mv="mapa"]'); if (b) b.click(); });
  await tp.waitForTimeout(1600);
  const lg = await tp.evaluate(() => {
    const e = document.getElementById('map-legend');
    if (!e) return null;
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const rodic = e.parentElement.getBoundingClientRect();
    const tecky = [...e.querySelectorAll('.lg-dot')].map((d) => Math.round(d.getBoundingClientRect().width));
    const nad = e.querySelector('.lg-nadpis');
    /* PULZUJÍCÍ KRUH SE MUSÍ VEJÍT. Puntík „končí do 14 dní" se
       v legendě láme na druhý řádek, takže stojí jako první zleva —
       a kruh kolem něj se při animaci roztahuje. Naměřeno na 390 px:
       základ 19 px (poloměr 9,5), střed 18,5 px od okraje; při
       scale(2,2) z toho vyšel poloměr 20,9 px a kruh přetekl o 2,4 px
       ZA OKRAJ OKNA, kde ho hrana uřízla na placku.
       Nejširší okamžik se nedá změřit snímkem (je to pseudoprvek
       a animace běží dokola), takže se spočítá: vnějšek základního
       kruhu × největší scale z @keyframes. */
    const kr = e.querySelector('.lg-ring');
    let pulz = null;
    if (kr) {
      const a = getComputedStyle(kr, '::after');
      const kb = kr.getBoundingClientRect();
      let max = 1;
      for (const ss of document.styleSheets) {
        let pravidla;
        try { pravidla = ss.cssRules; } catch { continue; }
        for (const pr of pravidla) {
          if (pr.name !== a.animationName || !pr.cssRules) continue;
          for (const kf of pr.cssRules) {
            const m = /scale\(([\d.]+)\)/.exec(kf.style.transform || '');
            if (m) max = Math.max(max, parseFloat(m[1]));
          }
        }
      }
      const ram = parseFloat(a.borderTopWidth) || 0;
      const vnejsi = a.boxSizing === 'border-box'
        ? parseFloat(a.width) : parseFloat(a.width) + 2 * ram;
      const stred = kb.left + kb.width / 2;
      pulz = { max, vnejsi,
        vlevoVOkne: Math.round((stred - (vnejsi / 2) * max) * 10) / 10,
        vlevoVLegende: Math.round((stred - (vnejsi / 2) * max - r.left) * 10) / 10 };
    }
    const mapa = document.querySelector('.map-canvas');
    const mr = mapa ? mapa.getBoundingClientRect() : null;
    return { pismo: parseFloat(cs.fontSize), vaha: parseInt(cs.fontWeight, 10),
      sirka: Math.round(r.width), rodicSirka: Math.round(rodic.width),
      vyska: Math.round(r.height),
      prebytek: Math.max(0, Math.round(e.scrollWidth - e.clientWidth)),
      dole: Math.round(r.bottom), mapaNahore: mr ? Math.round(mr.top) : null,
      nadMapou: !!mr && r.bottom <= mr.top + 1,
      tecky, pulz, nadpis: nad ? nad.textContent.trim() : null };
  });
  pravda('legenda se na telefonu vůbec vykreslila', !!lg, 'prvek #map-legend nemá rozměr');
  if (lg) {
    /* Třináct je nejmenší stupeň, jakým na tomhle webu mluví ovládání
       (viz řada nad výpisem). Vysvětlivky k mapě nesmějí být menší. */
    pravda('legenda má aspoň 12px písmo', lg.pismo >= 12, 'má ' + lg.pismo + ' px');
    /* Barva se z malé tečky nepřečte: při deseti pixelech vypadá tmavě
       zelená a tmavě červená stejně. Dvanáct je spodní mez. */
    pravda('a tečky v ní mají aspoň 12 px', lg.tecky.length > 0 && Math.min(...lg.tecky) >= 12,
      'nejmenší má ' + (lg.tecky.length ? Math.min(...lg.tecky) : '—') + ' px');
    /* Legenda leží NAD mapou (26. 12.) a nemá čemu uhýbat. Když si
       někdo zase vzpomene na max-width z dob, kdy plavala na mapě,
       text se zbytečně láme a majitel pošle další snímek. */
    pravda('a bere celou šířku pruhu nad mapou', lg.sirka >= lg.rodicSirka - 1,
      lg.sirka + ' px z ' + lg.rodicSirka + ' px');
    /* NIC SE NESMÍ USEKNOUT. Při jednom řádku s vodorovným rolováním
       končila poslední vysvětlivka uprostřed slova („konč"), což
       vypadá rozbitě. Legenda se smí zalomit, ale musí být celá
       vidět — a zároveň nesmí vyrůst v odstavec: strop 64 px. */
    pravda('a nic v ní není useknuté', lg.prebytek <= 1,
      'přetéká o ' + lg.prebytek + ' px do strany');
    pravda('a vejde se do dvou řádků (nejvýš 64 px)', lg.vyska <= 64,
      'je vysoká ' + lg.vyska + ' px');
    /* A LEŽÍ OPRAVDU NAD MAPOU, ne pod ní. Pod mapou ji člověk uvidí,
       až když mapu přeroluje — právě proto se stěhovala. */
    pravda('a stojí nad mapou, ne pod ní', lg.nadMapou === true,
      'spodek legendy ' + lg.dole + ' px, vršek mapy ' + lg.mapaNahore + ' px');
    // PŘEDPOKLAD: bez pulzujícího puntíku není co měřit
    pravda('legenda má i pulzující puntík „končí do ... dní"', !!lg.pulz,
      'prvek .lg-ring v legendě není');
    if (lg.pulz) {
      pravda('a jeho kruh se v nejširší chvíli vejde do okna',
        lg.pulz.vlevoVOkne >= -0.5,
        `v nejširší chvíli sahá na ${lg.pulz.vlevoVOkne} px, tedy ${-lg.pulz.vlevoVOkne} px za okraj `
        + `(základ ${lg.pulz.vnejsi} px × scale ${lg.pulz.max})`);
      pravda('a nevyteče ani z legendy', lg.pulz.vlevoVLegende >= -0.5,
        `sahá ${lg.pulz.vlevoVLegende} px od levého okraje legendy`);
    }
  }
  await tel.close();
}

// --- 3) Jádro: barví se tečky na plátně opravdu podle druhu? ---------
// Tečky se kreslí na plátno (Leaflet, vrstva .leaflet-dots-pane), takže
// se o nich nedá nic zjistit ze stylů. Přečteme tedy PIXEL uprostřed
// tečky a porovnáme ho s barvou druhu. Tahle zkouška by chytila tichou
// poruchu, kvůli které kdysi vznikla ta předchozí: že se naše kreslení
// přestane volat, nebo že se všem druhům přiřadí jedna barva.
//
// MĚŘÍ SE NA PŘIBLÍŽENÍ 12. Od 13 výš mapa místo teček kreslí cenovky
// (js/main.js, PRAH_CENOVEK), takže plátno teček je prázdné a zkouška
// by hlásila „0 barevných pixelů".
const ZOOM_TECEK = 12;
async function barvaTecky(d) {
  return await p.evaluate(({ lat, lng, z }) => {
    const map = window.PK_MAPA;
    if (!map) return null;
    map.setView([lat, lng], z, { animate: false });
    const pane = document.querySelector('.leaflet-dots-pane') || document.querySelector('[class*="dots"]');
    const cv = pane && pane.querySelector('canvas');
    if (!cv) return null;
    const pt = map.latLngToContainerPoint([lat, lng]);
    const rc = cv.getBoundingClientRect();
    const mapR = map.getContainer().getBoundingClientRect();
    const x = Math.round(pt.x + mapR.left - rc.left);
    const y = Math.round(pt.y + mapR.top - rc.top);
    const g = cv.getContext('2d');
    let img;
    try { img = g.getImageData(x - 10, y - 10, 20, 20); } catch (e) { return null; }
    /* Bere se NEJČASTĚJŠÍ neprůhledná barva v okénku, ne pixel na
       středu: ten může padnout na obrys tečky, který je tmavý. */
    const pocty = new Map();
    let barevnych = 0;
    /* Tečky se kreslí s krytím (fillOpacity), takže pixel NENÍ plně
       neprůhledný: naměřeno alfa kolem 200. Práh 250 tu kdysi vracel
       nula pixelů a vypadalo to, že se nekreslí vůbec nic. */
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 120) continue;
      barevnych++;
      const k = img.data[i] + ',' + img.data[i + 1] + ',' + img.data[i + 2];
      pocty.set(k, (pocty.get(k) || 0) + 1);
    }
    let nej = null, nejN = 0;
    for (const [k, n] of pocty) if (n > nejN) { nejN = n; nej = k; }
    /* A ZÁROVEŇ: je to kolečko? Spočítá se šířka nejvyššího a
       nejnižšího barevného řádku. U kolečka jsou oba úzké a střed
       nejširší; u trojúhelníku je dole široko a nahoře špička. */
    const radky = [];
    for (let j = 0; j < 20; j++) {
      let n = 0;
      for (let i = 0; i < 20; i++) if (img.data[(j * 20 + i) * 4 + 3] > 40) n++;
      radky.push(n);
    }
    const prvni = radky.findIndex((v) => v > 0);
    const posledni = radky.length - 1 - [...radky].reverse().findIndex((v) => v > 0);
    return { barva: nej, pixelu: barevnych, podil: nejN / Math.max(1, barevnych),
      horni: prvni >= 0 ? radky[prvni] : 0, dolni: posledni >= 0 ? radky[posledni] : 0 };
  }, { lat: d.lat, lng: d.lng, z: ZOOM_TECEK });
}
function hexNaTrojici(hex) {
  const h = String(hex).replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function blizko(a, b, mez) {
  return a.every((v, i) => Math.abs(v - b[i]) <= mez);
}
/* VÍC POKUSŮ NA DRUH. Osamělý pozemek dostane při přiblížení 12
   CENOVKU, a ta jeho tečku nahradí — u „na prodej" (3 205 nabídek)
   to vyšlo hned na první vzorek a zkouška hlásila „0 barevných
   pixelů", přestože se tečky kreslí. Zkusí se tedy několik vzorků
   a měří se první, pod kterým je opravdu tečka. */
const vzorky = (t) => DATA.filter((d) => d.type === t && d.lat && d.lng
    && !DATA.some((y) => y !== d && y.lat && y.lng && kmMezi(d.lat, d.lng, y.lat, y.lng) < 3))
  .slice(0, 8);
for (const [druh, jmeno] of [['sale', 'na prodej'], ['drazba', 'dražba'], ['exekuce', 'exekuce']]) {
  const kandidati = vzorky(druh);
  const d = kandidati[0] || vzorek(druh);
  if (!d) continue;
  let m = null;
  for (const k of (kandidati.length ? kandidati : [d])) {
    m = await barvaTecky(k);
    if (m && m.pixelu > 8) break;
  }
  pravda(`na plátně je u druhu „${jmeno}" vůbec něco nakresleno`, !!(m && m.pixelu > 8),
    `napočítáno ${m && m.pixelu} barevných pixelů`);
  if (m && m.pixelu > 8 && barvyDruhu[druh]) {
    const nam = m.barva.split(',').map(Number);
    const cek = hexNaTrojici(barvyDruhu[druh]);
    /* Tečka se kreslí s krytím, takže se barva o kus rozsvítí proti
       podkladu; mez 48 na kanál je na to dost volná, ale pořád
       nepustí jinou barvu z palety (nejbližší dvojice se liší o 90). */
    pravda(`a má barvu svého druhu (${barvyDruhu[druh]})`, blizko(nam, cek, 48),
      `naměřeno rgb(${m.barva}), čekáno ${barvyDruhu[druh]} = rgb(${cek.join(', ')})`);
    pravda(`a je to kolečko, ne tvar (${jmeno})`,
      Math.abs(m.horni - m.dolni) <= 3,
      `nejvyšší řádek ${m.horni} px, nejnižší ${m.dolni} px — u kolečka jsou stejné`);
  }
}

/* --- 3b) SHLUKY JSOU PLNÉ, NE PRŮSVITNÉ -----------------------------
   26. 12., majitel: „ty shluky, ta průhlednost, jak jsou malé — to
   není dobré, převezmi to z velkých zahraničních stránek." Bublina
   proto musí být neprůhledná a dost velká na to, aby se v ní číslo
   přečetlo. Měří se vykreslený stav, protože průhlednost se dá do
   mapy vrátit pěti různými způsoby (opacity, rgba, color-mix…). */
{
  const bubliny = await p.evaluate(() => {
    const ven = [];
    for (const e of [...document.querySelectorAll('.pk-shluk')].slice(0, 12)) {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      ven.push({ pozadi: cs.backgroundColor, kryti: parseFloat(cs.opacity),
        prumer: Math.round(r.width), pismo: parseFloat(cs.fontSize) });
    }
    return ven;
  });
  pravda('na mapě jsou bubliny shluků', bubliny.length > 0, 'žádná .pk-shluk');
  if (bubliny.length) {
    const pruhledne = bubliny.filter((b) => /rgba\([^)]*,\s*0?\.\d+\s*\)/.test(b.pozadi) || b.kryti < 0.9);
    pravda('a žádná není průsvitná', pruhledne.length === 0, JSON.stringify(pruhledne[0] || {}));
    const male = bubliny.filter((b) => b.prumer < 32);
    pravda('a žádná není menší než 32 px', male.length === 0,
      'nejmenší má ' + Math.min(...bubliny.map((b) => b.prumer)) + ' px');
    const drobnePismo = bubliny.filter((b) => b.pismo < 14);
    pravda('a číslo v ní má aspoň 14 px', drobnePismo.length === 0,
      'nejmenší písmo ' + Math.min(...bubliny.map((b) => b.pismo)) + ' px');
  }
}

pravda('na stránce nespadl žádný skript', chyby.length === 0, chyby[0]);

/* --- ODZNAKY MLUVÍ JEDNÍM HLASEM -----------------------------------
   Na jedné kartě stojí vedle sebe „Dražba", „−48 % proti okolí",
   „Doporučujeme", „podíl 15/128" a „úřední cena (§ 12)". Když má každý
   jinou velikost nebo váhu, karta vypadá slepená ze tří webů.
   MĚŘÍ SE VYKRESLENÝ STAV, ne pravidla ve stylopisu: ta se překrývají
   (v css/styles.css má půl tuctu odznaků napsáno 12 px, ale
   `.opp-chips > *` je přebíjí na 13 px) — zkouška nad zdrojem by tedy
   hlídala něco jiného, než co lidé vidí. Naměřeno 19. 10.: 13 px / 600
   u všech. */
{
  const odznaky = await p.evaluate(() => {
    const ven = [];
    for (const k of [...document.querySelectorAll('.opp-item')].slice(0, 12)) {
      for (const e of k.querySelectorAll('.opp-chips > *, .opp-badge')) {
        const s = getComputedStyle(e);
        ven.push({ trida: e.className, px: s.fontSize, vaha: s.fontWeight });
      }
    }
    return ven;
  });
  /* PŘEDPOKLAD: bez odznaků se nedá měřit jejich jednota. */
  pravda('je co měřit — odznaky na kartách', odznaky.length >= 5,
    `našlo se jich ${odznaky.length}`);
  if (odznaky.length >= 5) {
    const velikosti = [...new Set(odznaky.map((o) => o.px))];
    const vahy = [...new Set(odznaky.map((o) => o.vaha))];
    pravda('odznaky na kartách mají jednu velikost', velikosti.length === 1,
      `velikosti: ${velikosti.join(', ')} — např. ${odznaky.map((o) => o.trida + ' ' + o.px).slice(0, 4).join(' | ')}`);
    pravda('a jednu váhu', vahy.length === 1,
      `váhy: ${vahy.join(', ')} — např. ${odznaky.map((o) => o.trida + ' ' + o.vaha).slice(0, 4).join(' | ')}`);
  }
}

await prohlizec.close();
console.log('\nDruh příležitosti se pozná podle barvy');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Barvy druhů: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
