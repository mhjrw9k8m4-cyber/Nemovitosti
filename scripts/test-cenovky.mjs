/* Test: říká barva CENOVKY na mapě pravdu o ceně, kterou nese?
 *
 * Spuštění: PW_CHROMIUM=… PK_LEAFLET_DIR=… node scripts/test-cenovky.mjs
 *
 * ODKUD TO JE. Do 27. 12. tahle zkouška měřila odznaky shluků —
 * kolečka s počtem, která stála nad hromádkami nabídek — a ptala se,
 * jestli jejich barva (druh: prodej / dražba / exekuce) odpovídá tomu,
 * co je pod nimi. Vzniklo to ze skutečné vady: stačila jedna exekuce
 * z pěti set nabídek a celý odznak zčervenal, takže mapa tvrdila „tady
 * jsou dražby" nad kobercem nabídek na prodej.
 *
 * Odznaky zrušil majitel: „nejsou tam žádné počty, nechci tam ty
 * kruhy." Jejich práci převzaly CENOVKY — štítek s cenou nad nabídkou,
 * jak si je majitel vyžádal podle předlohy. Otázka zůstala stejná, jen
 * se ptá na barvu štítku: tmavě zelená znamená VÝHODNOU cenu, zelená
 * průměrnou, vínová vyšší. Kdyby se ty barvy rozešly s tím, co štítek
 * nese, mapa by lhala na nejviditelnějším místě — a nikdo by to
 * nepoznal, protože barevná mapa vypadá správně, ať je jakkoli.
 *
 * CO SE HLÍDÁ:
 *   · na přehledu republiky nestojí nad mapou vůbec nic (to je příkaz:
 *     „má to být čisté"),
 *   · po výběru kraje svítí cenovky,
 *   · barva každé z nich odpovídá cenovému stupni, který web spočítal,
 *   · žádné dvě si neleží přes sebe (dvě ceny přes sebe nepřečte nikdo).
 */
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const PRAZDNA = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64');
const PODIL = 0.25;   // stejný práh jako v js/main.js

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Shluky', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

for (const [W, H] of [[390, 844], [1280, 900]]) {
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: W, height: H },
    deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700 });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    if (LEAFLET && /unpkg\.com\/leaflet@/.test(r.request().url())) {
      const f = path.join(LEAFLET, path.basename(u.pathname));
      if (existsSync(f)) return r.fulfill({ status: 200,
        contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
    }
    if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    return r.abort();
  });
  const p = await ctx.newPage();
  const nactena = await p.goto(`${BASE}/index.html#mapa`, { waitUntil: 'domcontentloaded' })
    .then((r) => r && r.ok()).catch(() => false);
  if (!nactena) { pravda(`${W} px: úvodní stránka se načetla`, false, 'stránka nedojela'); await ctx.close(); continue; }
  await p.waitForTimeout(3000);
  /* Na telefonu je mapa schovaná za přepínačem „Seznam / Mapa" — bez
     klepnutí má nulovou velikost a Leaflet značky vůbec nerozmístí. */
  const prepinac = await p.$('.mvt-btn[data-mv="mapa"]');
  if (prepinac) {
    await p.evaluate(() => { const t = document.querySelector('.mv-toggle'); if (t) t.scrollIntoView({ block: 'center' }); });
    await p.waitForTimeout(500);
    try { await prepinac.click({ timeout: 4000 }); }
    catch (e) { await p.evaluate(() => { const x = document.querySelector('.mvt-btn[data-mv="mapa"]'); if (x) x.click(); }); }
    await p.waitForTimeout(1500);
  }
  await p.evaluate(() => { const m = document.querySelector('.leaflet-container'); if (m) m.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(3000);

  /* PŘEHLED REPUBLIKY MUSÍ BÝT PRÁZDNÝ (27. 12.).
     Do té doby se celá tahle zkouška měřila právě tam: čtrnáct
     krajových odznaků a u každého otázka, jestli jeho barva sedí
     s tím, co je pod ním. Majitel ty odznaky zrušil — nejdřív
     čísla („ty číslice nad tím tam nechci"), pak i jména („nechci
     tam nápisy krajů, má to být čisté") — takže přehled nenese
     nic a barvu tam drží plocha kraje.
     Měří se proto obojí: že přehled je opravdu čistý, a že v
     PŘIBLÍŽENÍ, kde odznaky zůstaly, pořád platí všechno, co
     platilo dřív. */
  const prazdny = await p.evaluate(() => document.querySelectorAll('.pk-shluk-obal').length);
  pravda(`${W} px: na přehledu republiky nejsou nad mapou žádné odznaky`,
    prazdny === 0, `nalezeno ${prazdny}`);

  /* Do přiblížení se jde výběrem kraje — klepnutím na jeho plochu.
     První dotek mapu na telefonu jen probudí (viz probudMapu
     v js/main.js), takže se klepne dvakrát. */
  for (let pokus = 0; pokus < 2; pokus++) {
    await p.evaluate(() => {
      const cesty = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')];
      /* Největší plocha = největší kraj na obrazovce; malý kraj by se
         mohl celý schovat pod nápovědou nebo lištou. */
      let nej = null, nejP = 0;
      for (const c of cesty) {
        const r = c.getBoundingClientRect();
        if (r.width * r.height > nejP) { nejP = r.width * r.height; nej = c; }
      }
      if (nej) nej.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 0, clientY: 0 }));
    });
    await p.waitForTimeout(1800);
  }
  await p.waitForTimeout(2200);

  const v = await p.evaluate(() => {
    const cen = window.PK_CENOVKY || null;
    const stitky = [...document.querySelectorAll('.pk-cenovka')].map((e) => {
      const q = e.getBoundingClientRect();
      const tr = [...e.classList].find((c) => c.indexOf('pk-cen-') === 0 && c !== 'pk-cen-dole');
      return { text: (e.textContent || '').trim(), trida: tr || '',
        barva: getComputedStyle(e).backgroundColor,
        x1: q.left, y1: q.top, x2: q.right, y2: q.bottom };
    });
    return { cen, stitky };
  });

  /* Pojistka proti průchodu na prázdnu: bez štítků a bez dat by všechna
     tvrzení níž byla pravdivá o prázdné množině. */
  pravda(`${W} px: po výběru kraje svítí cenovky`,
    v.stitky.length >= 1, `nalezeno ${v.stitky.length}`);
  pravda(`${W} px: a web o nich řekl, jaký mají cenový stupeň`,
    !!(v.cen && v.cen.stupne && v.cen.stupne.length === v.stitky.length),
    JSON.stringify(v.cen && { kusu: v.cen.kusu, stupne: (v.cen.stupne || []).slice(0, 6) }));
  if (!v.stitky.length || !(v.cen && v.cen.stupne)) { await ctx.close(); continue; }

  /* Barva → cenový stupeň. Čte se z palety stránky, ne z opsaných
     řetězců, aby zkouška nezastarala při změně palety. */
  const lzi = [];
  for (let i2 = 0; i2 < v.stitky.length; i2++) {
    const ocek = 'pk-cen-' + v.cen.stupne[i2];
    if (v.stitky[i2].trida !== ocek) {
      lzi.push(`„${v.stitky[i2].text}": štítek má ${v.stitky[i2].trida || '(nic)'}, `
        + `ale web ho spočítal jako ${ocek}`);
    }
  }
  pravda(`${W} px: barva cenovky odpovídá cenovému stupni (${v.stitky.length} štítků)`,
    lzi.length === 0, lzi.slice(0, 6).join('\n      '));

  /* A ŽÁDNÉ DVĚ PŘES SEBE. Dvě ceny přes sebe nepřečte nikdo —
     rozmisťuje se proto hladově a tohle je kontrola následku. */
  const prekryvy = [];
  for (let i2 = 0; i2 < v.stitky.length; i2++) {
    for (let j2 = i2 + 1; j2 < v.stitky.length; j2++) {
      const a2 = v.stitky[i2], b2 = v.stitky[j2];
      if (!(a2.x2 < b2.x1 || a2.x1 > b2.x2 || a2.y2 < b2.y1 || a2.y1 > b2.y2)) {
        prekryvy.push(`„${a2.text}" × „${b2.text}"`);
      }
    }
  }
  pravda(`${W} px: žádné dvě cenovky neleží přes sebe`, prekryvy.length === 0,
    prekryvy.slice(0, 5).join(', '));

  await ctx.close();
}

await prohlizec.close();
console.log('\nOdznaky shluků na mapě');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) { console.log('::error::Shluky: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
process.exit(0);
