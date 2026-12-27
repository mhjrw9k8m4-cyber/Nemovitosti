// Test ovládání mapy v opravdovém prohlížeči.
//
// Spuštění: node scripts/test-mapa.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist, když není ven z počítače přístup
//    na unpkg.com)
//
// Proč zrovna tohle: mapa je jediná část webu, kterou nejde vyzkoušet
// čtením kódu. Klik do plátna (canvas) se nevyhodnocuje přes DOM, ale ručně
// dopočítanou vzdáleností k nejbližší tečce — a jestli ta matematika sedí,
// pozná jen skutečné klepnutí do skutečné mapy.
//
// Hlavní věc, kterou test hlídá: KLEPNUTÍ, KTERÉ SE NETREFÍ. Prstem se do
// tečky široké pár pixelů netrefíte a dřív se v tu chvíli nestalo vůbec nic
// — člověk klepne, nic, a neví, jestli je web rozbitý nebo se minul.
// Teď se mapa v takovém případě přiblíží k nejbližšímu pozemku. Test to
// ověřuje na všech třech případech: trefa → detail, těsně vedle → přiblížení,
// daleko od všeho → mapa se nehne (přiblížit se do prázdna by bylo horší).
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { hlasPad } from './zkouska-pad.mjs';
import { createRequire } from 'node:module';
/* JAKÝM SLOVEM WEB POČÍTÁ — ODVOZENO Z DAT, NE OPSANÉ.
   Dokud jsou v datech samé pozemky, stojí v hlavičce „8 pozemků";
   jak přijde první byt, musí tam být „8 nemovitostí", protože těch
   osm už pozemky všechny nejsou. Vzorek /\d+ pozem/ tu byl napevno
   a 5. 11. spadl na tom, že web má pravdu: robot přinesl první
   nepozemkové nabídky. Rozhodnutí se proto bere ze stejného modulu,
   jaký ho dělá na webu (js/kategorie.js) — a zůstává ostré: až budou
   v datech zase jen pozemky, bude vzorek vyžadovat „pozem". */
const PKKAT = createRequire(import.meta.url)(new URL('../js/kategorie.js', import.meta.url).pathname);
const NAB_VSE = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities || [];
const SLOVO = PKKAT.vsePozemkove(PKKAT.klicePodleDat(NAB_VSE)) ? 'pozem' : 'nemovitost';


const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('mapa', zpravy);
function je(popis, vyslo, cekano) {
  const a = JSON.stringify(vyslo), b = JSON.stringify(cekano);
  if (a === b) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}\n      čekáno ${b}, vyšlo ${a}`); }
}
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

// 1×1 průhledný PNG místo dlaždic: test nemá záviset na cizím serveru
// (a v sandboxu se ven stejně nedostane). Mapa funguje i bez podkladu.
const PRAZDNA_DLAZDICE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64');

const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

/* TAHLE ZKOUŠKA BĚŽÍ BEZ EMULACE DOTYKU, A JE TO ZMĚŘENÉ ROZHODNUTÍ.
   Zapnout dotyk jsem 15. 10. zkoušel, protože pravidla pro telefon tu
   stojí za `@media (pointer: coarse)`, ne za šířkou okna (bod 3da
   v docs/co-chybi.md). U šestnácti dalších zkoušek to byla správná
   oprava; tady se tím rozbilo klepání do plátna — šest kontrol naráz
   („po prvním klepnutí je vybraný kraj", „mapa se ke kraji
   přiblížila"…). Vyzkoušeny tři způsoby podstrčení, všechny tři
   v dotykovém kontextu selhaly: `mouse.click`, `touchscreen.tap`
   i `locator.click`. Přitom KLEPNUTÍ NA ZNAČKU, které si zkouška
   vyrábí DOM voláním `.click()`, projde i s dotykem (oddíl výš) —
   a značka kraje má obsluhu `mk.on('click')` v js/main.js, kterou
   prohlížeč z opravdového prstu spustí.
   Nedokázal jsem oddělit, jestli je to omezení podstrčeného vstupu,
   nebo vada webu, a TVRDIT jedno nebo druhé bez měření nebudu. Zůstává
   tedy stav, ve kterém je zkouška zelená a měří, co měřit umí; otevřená
   otázka je zapsaná v docs/co-chybi.md (bod 3db), ať nezapadne. Dotyková
   pravidla na úvodní mapě měří scripts/test-dotyk.mjs
   a scripts/test-rozvrzeni.mjs, obě s dotykem zapnutým. */
/* S DOTYKEM, protože mapa je na telefonu to hlavní. Dlouho tu běžel
   profil bez dotyku a u něj stála otevřená otázka, jestli se kraj na
   dotyku vůbec dá vybrat (docs/co-chybi.md 3db). Odpověď se našla
   měřením 20. 10. a je prostá: PRVNÍ KLEPNUTÍ NA DOTYKU MAPU JEN
   PROBUDÍ — `probudMapu()` v js/main.js vrátí true a obsluha skončí,
   protože zamčená mapa by jinak na telefonu brala rolování stránky.
   Na myši se to nedělá (kolečko mapa nebere, takže zamykat netřeba).
   Zkouška proto mapu nejdřív probudí a teprve potom klepe; bez toho
   padlo osm kontrol v kaskádě a vypadalo to jako vada výběru kraje.
   Ověřeno: po probuzení vybere kraj `mouse.click`, `touchscreen.tap`
   i `dispatchEvent` — na značce kraje i na obrysu. */
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 900 },
  hasTouch: true, isMobile: true });
/* KLEPNUTÍ, KTERÉ POČÍTÁ SE ZAMČENOU MAPOU. Na dotyku je mapa po
   načtení i po každém odrolování zamčená — bere rolování stránky — a
   první klepnutí ji jen probudí (js/main.js, probudMapu). Člověk to
   na telefonu dělá přesně takhle: klepne, nic se nestane, klepne
   znovu. Zkouška proto před klepnutím zjistí, jestli je mapa zamčená,
   a když ano, klepne dvakrát. Bez toho padlo osm kontrol v kaskádě
   a vypadalo to jako vada výběru kraje (viz docs/co-chybi.md 3db). */
const mapaZamcena = () => p.evaluate(() =>
  !(window.PK_MAPA && window.PK_MAPA.dragging && window.PK_MAPA.dragging.enabled()));
const klepni = async (x, y) => {
  const X = Math.round(x), Y = Math.round(y);
  /* 700 ms, ne 400: probuzení a druhé klepnutí na stejný bod umí
     prohlížeč spojit do dvojkliku a Leaflet pak mapu PŘIBLÍŽÍ místo
     toho, aby otevřel nabídku. S odznaky to nevadilo (klepalo se na
     ně, ne do mapy), bez nich ano. */
  if (await mapaZamcena()) { await p.mouse.click(X, Y); await p.waitForTimeout(700); }
  return p.mouse.click(X, Y);
};
// Test nesmí sahat ven z počítače: cizí obrázky (dlaždice mapy) nahradíme
// prázdnými, ostatní cizí požadavky zahodíme. Pozor na pořadí — Playwright
// bere poslední zaregistrovanou shodu, takže tohle musí být PRVNÍ.
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
  if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA_DLAZDICE });
  return LEAFLET ? r.abort() : r.continue();   // bez místní kopie musí Leaflet ven (CI)
});
await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
  body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
if (LEAFLET) {
  await ctx.route('https://unpkg.com/leaflet@**', (r) => {
    const f = path.join(LEAFLET, path.basename(new URL(r.request().url()).pathname));
    if (!existsSync(f)) return r.abort();
    return r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
  });
  // Podpis (integrity) místní kopii nesedí — prohlížeč by soubor zahodil.
  await ctx.route(`${BASE}/index.html`, async (r) => {
    const o = await r.fetch();
    const t = (await o.text()).replace(/\s+integrity="[^"]*"/g, '');
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: t });
  });
}

const p = await ctx.newPage();
const chybyStranky = [];
p.on('pageerror', (e) => chybyStranky.push(String(e && e.message || e)));
await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });

// Mapa je připravená, až má vykreslené tečky.
await p.waitForFunction(() => {
  if (!window.PK_MAPA) return false;
  let n = 0; window.PK_MAPA.eachLayer((l) => { if (l._d) n++; });
  return n > 5;
}, null, { timeout: 20000 });
// Stránka ještě doskakuje (obrázky, animace odkrývání), takže jedno odrolování
// nestačí — po dorovnání výšky by mapa zase utekla. Zkoušíme to, dokud mapa
// opravdu nesedí pod hlavičkou.
// Na mobilu se úvodní stránka otevře na SEZNAMU a mapa je za přepínačem.
// Test tedy nejdřív přepne na mapu, jinak by měřil skrytý prvek.
async function naMapu() {
  const t = await p.$('.mv-toggle .mvt-btn[data-mv="mapa"]');
  if (!t) return false;
  if (!(await t.isVisible())) return false;      // na širokém okně je vidět obojí
  await t.click();
  await p.waitForTimeout(700);
  return true;
}
pravda('přepínač otevře mapu', await naMapu());

let videtPx = 0;
async function priprav() {
  for (let i = 0; i < 6; i++) {
    await p.evaluate(() => {
      const h = document.querySelector('.map-holder');
      window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 120);
    });
    // Stránka roluje plynule (scroll-behavior: smooth), takže se musí měřit
    // AŽ po dojetí — jinak se pořád čte poloha před odrolováním.
    await p.waitForTimeout(500);
    videtPx = await p.evaluate(() => {
      const r = document.querySelector('.map-holder').getBoundingClientRect();
      const hl = document.querySelector('header').getBoundingClientRect().bottom;
      return Math.min(r.bottom, window.innerHeight) - Math.max(r.top, hl);
    });
    if (videtPx >= 320) return videtPx;
  }
  return null;
}
pravda('mapa je pod hlavičkou opravdu vidět', !!(await priprav()), 'vidět jen ' + Math.round(videtPx) + ' px');

/* PROBUZENÍ MAPY — a rovnou se změří, že se to děje. Na dotyku je mapa
   po načtení ZAMČENÁ: bere jen rolování stránky, dokud do ní člověk
   jednou neklepne. Je to schválně (js/main.js, probudMapu) a je to
   vidět i na tom, že první klepnutí ještě kraj nevybere. */
{
  const predtim = await p.evaluate(() => ({
    zamceno: !!document.querySelector('.map-holder.kraj-lock, .map-holder.zamceno')
      || !(window.PK_MAPA && window.PK_MAPA.dragging && window.PK_MAPA.dragging.enabled()),
  }));
  pravda('na dotyku je mapa po načtení zamčená (bere rolování stránky)',
    predtim.zamceno === true, 'mapa je rovnou odemčená — probuzení se nedá změřit');
  /* Probouzí se na PRÁZDNÉM místě mapy, ne doprostřed: uprostřed leží
     značka kraje a probuzení by rovnou vybralo kraj (naměřeno: „Kraj
     Vysočina"), takže by se přehled republiky rozpadl ještě dřív, než
     se začne měřit. Hledá se bod, pod kterým není ani značka, ani
     obrys, ani tečka — typicky roh okna mapy za hranicí republiky. */
  const prazdno = await p.evaluate(() => {
    const r = document.querySelector('.map-holder').getBoundingClientRect();
    const hl = document.querySelector('header').getBoundingClientRect().bottom;
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
      const x = Math.round(r.left + r.width * i / 13), y = Math.round(r.top + r.height * j / 13);
      if (y < Math.max(r.top, hl) + 12 || y > r.bottom - 12) continue;
      const el = document.elementFromPoint(x, y);
      if (!el) continue;
      if (el.closest && (el.closest('.pk-shluk-obal') || el.closest('.leaflet-control'))) continue;
      if (el.tagName === 'path' || el.classList.contains('leaflet-interactive')) continue;
      return { x, y, pod: el.tagName + '.' + (el.getAttribute('class') || '').slice(0, 30) };
    }
    return null;
  });
  pravda('je kam klepnout naprázdno (jinak by probuzení rovnou vybralo kraj)',
    !!prazdno, 'celé okno mapy je pokryté značkami a obrysy');
  if (!prazdno) { console.log(zpravy.join('\n')); await prohlizec.close(); process.exit(1); }
  await klepni(prazdno.x, prazdno.y);
  await p.waitForTimeout(900);
  const po = await p.evaluate(() => ({
    odemceno: !!(window.PK_MAPA && window.PK_MAPA.dragging && window.PK_MAPA.dragging.enabled()),
  }));
  pravda('a první klepnutí ji probudí (teprve druhé vybírá)', po.odemceno === true,
    'mapa zůstala zamčená — následující kontroly by měřily probuzení, ne výběr');
  await priprav();
}

// Pomůcky uvnitř stránky: souřadnice teček v okně, kraj pod daným bodem,
// a tolerance klepnutí spočítaná ze stejných čísel jako v main.js.
await p.evaluate(() => {
  window.__t = {
    stav() {
      const m = window.PK_MAPA, r = m.getContainer().getBoundingClientRect();
      const hl = document.querySelector('header').getBoundingClientRect().bottom;
      const tecky = [];
      m.eachLayer((l) => {
        if (!l._d) return;
        const c = m.latLngToContainerPoint(l.getLatLng());
        tecky.push({ x: c.x + r.left, y: c.y + r.top, r: l.options.radius, kraj: l._d._gkraj });
      });
      const hlava = document.getElementById('kraj-head');
      return { zoom: m.getZoom(), tecky, ramec: { l: r.left, t: r.top, p: r.right, d: r.bottom }, hlavicka: hl,
        kraj: (hlava && !hlava.hidden) ? (hlava.textContent || '').trim() : '' };
    },
    krajPod(x, y) {
      const el = document.elementFromPoint(x, y);
      let jm = null;
      window.PK_MAPA.eachLayer((l) => { if (l._path && l._path === el && l.feature) jm = l.feature.properties.kraj; });
      return jm;
    }
  };
});

const stav = () => p.evaluate(() => window.__t.stav());
const krajPod = (x, y) => p.evaluate(([x, y]) => window.__t.krajPod(x, y), [x, y]);

/* ---------- 1. zamčená mapa: první klepnutí vybere kraj ---------- */
let s = await stav();
pravda('mapa se načetla i s tečkami', s.tecky.length > 5, `teček: ${s.tecky.length}`);
je('na přehledu není vybraný žádný kraj', s.kraj, '');

/* ---------- 1z. přehled republiky: jedna značka na kraj ----------
 *
 * Při pohledu na celou ČR se dřív neshlukovalo vůbec nic — kód se na
 * zamčených tečkách rovnou vrátil. Na telefonu z toho bylo 1 996 teček
 * přes sebe (1 145 z nich mělo souseda blíž než 8 px) a jediné, na co se
 * dalo zamířit, byl obrys kraje kdesi pod nimi. Snímek od člověka:
 * „zhlukování a ovladatelnost mapy".
 * Hlídají se tři věci, a na následku, ne na zápisu v kódu:
 *   · každá nabídka je v nějaké značce (součet sedí s počtem teček),
 *   · kolečka si neleží přes sebe,
 *   · klepnutí doprostřed kolečka trefí SVOU značku — chytací plochy
 *     (48 px) se překrývat smějí, ale kdyby nahoře ležela cizí, vybral
 *     by se jiný kraj, než na který člověk mířil.
 */
/* PŘEPSÁNO 27. 12.: PŘEHLED NEMÁ ZNAČKY, MÁ PLOCHY.
   Blok výš popisuje, jak se z tečkované kaše staly krajové značky —
   nejdřív kolečka s počtem, pak pilulky se jménem. Dnes nad mapou
   republiky nestojí nic: majitel zrušil čísla („ty číslice nad tím
   tam nechci, je to hnus") i jména („nechci tam nápisy krajů, má to
   být čisté"), protože čtrnáct pilulek se na displeji 390 px fyzicky
   nemá kam vejít — republika tam zabírá asi 78 000 px² a pilulky
   potřebují přes 37 000.
   Cíl zůstal týž: na přehledu musí být na co mířit a nesmí být
   pochyb, kam se míří. Nese to PLOCHA kraje, takže se měří ona:
   čtrnáct klikacích ploch, žádný odznak nad nimi, a sytost plochy
   odpovídá tomu, kolik je v kraji nabídek (bez toho by mapa byla
   jednolitá skvrna a nedalo by se poznat, kde se něco děje). */
{
  const z = await p.evaluate(() => {
    const plochy = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive:not(.pk-kraj-terc)')];
    const kryti = plochy.map((c) => parseFloat(c.getAttribute('fill-opacity') || '0'));
    const velke = plochy.filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width >= 10 && r.height >= 10;
    });
    const tecek = (() => { let n = 0; window.PK_MAPA.eachLayer((l) => { if (l._d) n++; }); return n; })();
    return { ploch: plochy.length, velkych: velke.length, tecek: tecek,
      odznaku: document.querySelectorAll('.pk-shluk-obal').length,
      kryciMin: Math.min.apply(null, kryti), kryciMax: Math.max.apply(null, kryti),
      ruznych: new Set(kryti.map((x) => Math.round(x * 100))).size };
  });
  pravda(`na přehledu je klikací plocha každého kraje (${z.ploch})`,
    z.ploch >= 14, `ploch ${z.ploch}`);
  pravda('a všechny jsou na obrazovce vidět',
    z.velkych >= 14, `dost velkých ${z.velkych} z ${z.ploch}`);
  pravda('nad mapou republiky nestojí žádný odznak',
    z.odznaku === 0, `${z.odznaku} odznaků`);
  /* BÍLÁ, NE ZELENÁ (27. 12.). Ráno tu sytost plochy nesla počet
     nabídek; majitel to zrušil („nechci to zelené, ať je to
     normálně bílé"). Měří se tedy opak: že jsou plochy bílé
     a všechny stejné — kdyby se choropleth vrátil, tahle kontrola
     spadne. */
  pravda(`plochy krajů jsou bílé a všechny stejné (${z.ruznych} odstín)`,
    z.ruznych === 1 && z.kryciMin >= 0.8, `krytí ${z.kryciMin}–${z.kryciMax}, různých ${z.ruznych}`);
  pravda(`a tečky nabídek na mapě jsou (${z.tecek})`, z.tecek > 0, `teček ${z.tecek}`);

  /* A klepnutí na značku musí kraj VYBRAT, ne jen přiblížit.
     Přes podmínku: když značky nejsou (a to je vada, kterou hlásí
     kontroly výš), tohle by spadlo na výjimku a zkouška by neřekla nic
     — ani to, co už změřila. */
  /* SKUTEČNÉ KLEPNUTÍ DOPROSTŘED ZNAČKY, NE `e.click()` (25. 12. 2026).
     `element.click()` pošle událost bez souřadnic — clientX i clientY
     jsou nula. Leaflet si z nich spočítá bod v mapě (levý horní roh
     okna, tedy někde nad Saskem) a obsluha klepnutí do mapy, která
     běží hned po obsluze značky, s ním naloží jako s klepnutím vedle:
     výběr kraje zase zruší a vrátí pohled na republiku. Závisí to na
     tom, kde zrovna mapa v okně leží — a to se mění s každou úpravou
     rozvržení, takže zkouška hlásila vadu pokaždé, když se mapa
     posunula, a mlčela o tom, že prstem všechno funguje (ověřeno).
     Klepnutí myší doprostřed značky je navíc přesně to, co dělá
     člověk — kontrola nad ním měří pravdu, ne artefakt. */
  const klepnuto = await (async () => {
    const r = await p.evaluate(() => {
      /* A značka, na kterou se klepe, musí být VIDĚT. Lepivá hlavička
         leží přes horní pruh mapy; klepnutí na střed značky, která se
         pod ní schovala, by trefilo hlavičku. Bere se tedy první
         značka, jejíž střed je pod hlavičkou a uvnitř okna mapy. */
      const hl = document.querySelector('header').getBoundingClientRect().bottom;
      const okno = document.querySelector('.map-holder').getBoundingClientRect();
      /* 27. 12.: klepe se na PLOCHU kraje, ne na odznak — ten nad
         přehledem republiky už nestojí. Bere se největší plocha,
         jejíž střed leží pod hlavičkou a uvnitř okna mapy; u kraje
         složitého tvaru nemusí střed obdélníku padnout dovnitř, tak
         se zkouší i body kolem něj. */
      const cesty = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive:not(.pk-kraj-terc)')]
        .map((c) => ({ c: c, r: c.getBoundingClientRect() }))
        .sort((u, v2) => v2.r.width * v2.r.height - u.r.width * u.r.height);
      for (const { c, r: b } of cesty) {
        for (const [dx, dy] of [[0, 0], [0, -0.18], [0, 0.18], [-0.18, 0], [0.18, 0]]) {
          const x = Math.round(b.left + b.width * (0.5 + dx));
          const y = Math.round(b.top + b.height * (0.5 + dy));
          if (!(y > hl + 8 && y < Math.min(okno.bottom, innerHeight) - 8
            && x > okno.left + 4 && x < okno.right - 4)) continue;
          const pod = document.elementFromPoint(x, y);
          if (pod === c) return { x: x, y: y };
        }
      }
      return null;
    });
    if (!r) return false;
    await p.mouse.click(r.x, r.y);
    return true;
  })();
  pravda('je na co klepnout (jinak zkouška nic neměří)', klepnuto, 'žádná plocha kraje');
  await p.waitForTimeout(1400);
  const po = await p.evaluate(() => {
    const h = document.getElementById('kraj-head');
    return { kraj: (h && !h.hidden) ? (h.textContent || '').trim() : '',
      znacekKraju: document.querySelectorAll('.pk-shluk-kraj').length,
      shluku: document.querySelectorAll('.pk-shluk-obal').length,
      cenovek: document.querySelectorAll('.pk-cenovka').length,
      zamek: document.getElementById('leaflet-map').classList.contains('kraj-lock') };
  });
  pravda('klepnutí na plochu kraje ho vybere', po.kraj.length > 0 && po.kraj.indexOf('kraj') > 0,
    `hlavička: „${po.kraj}"`);
  pravda('a tečky se tím odemknou (dají se rozklikávat)', po.zamek === false, 'mapa zůstala zamčená');
  /* Po výběru kraje nenastupují odznaky s počty — ty majitel zrušil
     („nejsou tam žádné počty, nechci tam ty kruhy") — ale CENOVKY.
     Měří se obojí: že odznaky nejsou a že ceny jsou. */
  pravda('po výběru kraje nejsou na mapě žádné odznaky s počty',
    po.shluku === 0, `odznaků ${po.shluku}`);
  pravda('a místo nich svítí cenovky', po.cenovek > 0, `cenovek ${po.cenovek}`);

  // „Celá ČR" musí přehled vrátit — tedy plochy krajů a nic nad nimi.
  await p.evaluate(() => { const b = document.getElementById('map-reset'); if (b) b.click(); });
  await p.waitForTimeout(1800);
  const zpet = await p.evaluate(() => ({
    ploch: document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive:not(.pk-kraj-terc)').length,
    odznaku: document.querySelectorAll('.pk-shluk-obal').length }));
  pravda('„Celá ČR" vrátí čistý přehled s plochami krajů',
    zpet.ploch >= 14 && zpet.odznaku === 0,
    `ploch ${zpet.ploch}, odznaků ${zpet.odznaku}`);
  await priprav();
  s = await stav();
}

// Zkoušíme to v NEJŘIDŠÍM kraji (mimo Prahu, ta je na celostátním pohledu
// jen tečka). V hustém kraji leží tečky tak blízko sebe, že je klepnutí vždy
// v toleranci a na zálohu by nedošlo — test by pak nic neověřil.
async function vyberKraj(poradi) { return p.evaluate((poradi) => {
  const m = window.PK_MAPA, r = m.getContainer().getBoundingClientRect();
  const hl = document.querySelector('header').getBoundingClientRect().bottom;
  const poc = {};
  m.eachLayer((l) => { if (l._d && l._d._gkraj) poc[l._d._gkraj] = (poc[l._d._gkraj] || 0) + 1; });
  /* ŘADA OD NEJŘIDŠÍHO, NE JEDEN KRAJ. Nejřičší kraj je sice ten pravý
     na měření (viz výš), ale nemusí na něm být co měřit: malý kraj má na
     celostátním přiblížení sotva pár desítek pixelů a bod „těsně vedle
     tečky, ale pořád uvnitř kraje" v něm neexistuje. Volá se proto
     s pořadím a oddíl 2 si vezme další, když na tom předchozím neměří nic. */
  const radu = [];
  m.eachLayer((l) => {
    if (!l._path || !l.feature) return;
    const k = l.feature.properties.kraj, n = poc[k] || 0;
    if (n > 3 && k !== 'Praha') radu.push({ k, n, l });
  });
  radu.sort((x, y) => x.n - y.n);
  const nej = radu[poradi || 0] || null;
  if (!nej) return { chyba: 'žádný kraj s dostatkem teček', poc, poradi: poradi || 0 };
  const bb = nej.l._path.getBoundingClientRect();
  for (let i = 1; i < 9; i++) for (let j = 1; j < 9; j++) {
    const x = Math.round(bb.left + bb.width * i / 9), y = Math.round(bb.top + bb.height * j / 9);
    if (y < Math.max(r.top, hl) + 24 || y > r.bottom - 24 || x < r.left + 14 || x > r.right - 14) continue;
    if (document.elementFromPoint(x, y) === nej.l._path) return { x, y, kraj: nej.k, n: nej.n };
  }
  /* Volná plocha kraje nemusí existovat: na přehledu leží na každém kraji
     značka s počtem a na malém kraji zakryje skoro celé jeho okno —
     Karlovarský má na telefonu rámeček 55×40 px a kolečko 33 px.
     Není to vada webu, značka vybírá TÝŽ kraj (hlídá oddíl 1z). Jiný kraj
     si tu ale vzít nemůžeme: následující kontroly potřebují ten NEJŘIDŠÍ,
     jinak leží každý bod v toleranci trefy a neměří nic. Klepne se tedy
     na značku toho kraje. */
  const zn = [...document.querySelectorAll('.pk-shluk-kraj')]
    .find((e) => (e.getAttribute('title') || '').indexOf(nej.k) === 0);
  if (zn) {
    const zb = zn.getBoundingClientRect();
    const sx = Math.round(zb.left + zb.width / 2), sy = Math.round(zb.top + zb.height / 2);
    /* A OPRAVDU TAM NA NI JDE KLEPNOUT? Bod ve středu značky ještě
       neznamená, že je značka na vrchu: lepivá hlavička i pruh nástrojů
       nad výpisem na telefonu přesahují do mapy, a klepnutí pak trefí
       je. Bez téhle kontroly se to pozná až jako kaskáda šesti
       nesouvisejících chyb („hlavička kraje je prázdná", „mapa se
       nepřiblížila"…) a hledá se v mapě chyba, která je v měření. */
    const vrch = document.elementFromPoint(sx, sy);
    if (vrch && (vrch === zn || zn.contains(vrch) || (vrch.closest && vrch.closest('.pk-shluk-kraj') === zn))) {
      return { x: sx, y: sy, kraj: nej.k, n: nej.n, pres: 'značku kraje' };
    }
    return { chyba: 'na značku kraje ' + nej.k + ' nejde klepnout — bod ['
      + sx + ',' + sy + '] zakrývá ' + (vrch ? vrch.tagName + '.' + (vrch.getAttribute('class') || '') : 'nic') };
  }
  const q = document.elementFromPoint(Math.round(bb.left + bb.width / 2), Math.round(bb.top + bb.height / 2));
  return { chyba: 'na kraji ' + nej.k + ' nešlo trefit jeho plochu ani značku',
    bb: { l: bb.left, t: bb.top, w: bb.width, h: bb.height },
    hl, ramec: { l: r.left, t: r.top, p: r.right, d: r.bottom }, vrch: q ? q.tagName + '.' + (q.getAttribute('class') || '') : 'nic' };
}, poradi); }
const vyber = await vyberKraj(0);
pravda('našel se kraj, ve kterém se dá zkoušet klepání'
  + (vyber && vyber.pres ? ' (přes ' + vyber.pres + ')' : ''),
  !!(vyber && vyber.x != null), JSON.stringify(vyber));
if (!vyber || vyber.x == null) { console.log(zpravy.join('\n')); await prohlizec.close(); process.exit(1); }

const zoom0 = s.zoom;
/* PO PROBUZENÍ SE MÍŘÍ ZNOVU (27. 12.).
   Na dotyku první klepnutí mapu jen probudí — a probuzení s mapou
   pohne (srovná rozměry, případně znovu usadí republiku). Dokud se
   klepalo na odznak kraje, nevadilo to: měl 48 px a pár pixelů
   posunu nepřekáželo. Teď se klepe do PLOCHY kraje a u malého kraje
   je terč klidně jen pár pixelů od okraje — naměřeno: bod [18, 473]
   na západním cípu Karlovarského kraje byl po probuzení už mimo
   obrys. Souřadnice se proto po probuzení spočítají znovu. */
if (await mapaZamcena()) {
  await p.mouse.click(Math.round(vyber.x), Math.round(vyber.y));
  await p.waitForTimeout(700);
  const znovu = await vyberKraj(0);
  if (znovu && znovu.x != null) { vyber.x = znovu.x; vyber.y = znovu.y; }
}
await p.mouse.click(Math.round(vyber.x), Math.round(vyber.y));
await p.waitForTimeout(1000);

await priprav();   // výběr kraje stránkou pohne, mapa musí zůstat celá vidět
s = await stav();
je('první klepnutí neotevřelo inzerát, jen vybralo kraj', new URL(p.url()).pathname, '/index.html');
pravda('po prvním klepnutí je vybraný kraj', s.kraj.indexOf(vyber.kraj) === 0, `hlavička: „${s.kraj}"`);
pravda('mapa se ke kraji přiblížila', s.zoom > zoom0, `${zoom0} → ${s.zoom}`);

/* ---------- 1a. cenovky patří DO vybraného kraje ----------
   Tečky mimo vybraný kraj se ztlumí schválně: nejdou rozkliknout, takže
   by jen přetahovaly pozornost (viz dotStyle v js/main.js). Když přibylo
   shlukování, počítalo se ze všech viditelných nabídek — a vybraný kraj
   pak zůstal z drobných teček, kdežto kolem něj svítilo přes čtyřicet
   výrazných koleček s počty. Reflektor přesně naopak, než má být.
   27. 12. odznaky s počty skončily („nejsou tam žádné počty, nechci
   tam ty kruhy") a jejich práci převzaly CENOVKY. Otázka je stejná:
   svítí to, co patří do vybraného kraje? */
{
  /* Bere se poloha NABÍDKY, ne štítku: štítek stojí nad svým bodem,
     takže jeho střed u hranice kraje vyjde za ní. Web ty body hlásí
     v PK_CENOVKY.body právě kvůli tomuhle. */
  const odznaky = await p.evaluate(() =>
    ((window.PK_CENOVKY && window.PK_CENOVKY.body) || []).slice());
  /* Pojistka: bez jediného odznaku by kontrola prošla, ať se shlukuje
     jak chce. Ve vybraném kraji jich pár být musí — jinak se měří nic. */
  pravda('ve vybraném kraji svítí cenovky (jinak zkouška nic neměří)',
    odznaky.length > 0, 'žádná .pk-cenovka — cenovky se nerozmístily');
  if (odznaky.length) {
    /* Hranice krajů čte test z týchž dat jako web; „uvnitř" se posuzuje
       stejným způsobem (bod v polygonu), ne podle názvu okresu. */
    /* data/kraje.json není FeatureCollection, ale prostá mapa
       „jméno kraje → geometrie". */
    const geo = JSON.parse(readFileSync(new URL('../data/kraje.json', import.meta.url), 'utf8'));
    const vRingu = (lng, lat, ring) => {
      let uvnitr = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) uvnitr = !uvnitr;
      }
      return uvnitr;
    };
    const vGeom = (lng, lat, g) => {
      const polys = g.type === 'MultiPolygon' ? g.coordinates : (g.type === 'Polygon' ? [g.coordinates] : []);
      return polys.some((rings) => vRingu(lng, lat, rings[0]) && !rings.slice(1).some((h2) => vRingu(lng, lat, h2)));
    };
    /* Hlavička píše „Kraj Vysočina" i „Jihočeský kraj"; v datech je klíč
       holý („Vysočina", „Jihočeský"). Porovnává se proto na obsažení. */
    const holy = String(vyber.kraj || '').replace(/\bkraj\b/gi, '').replace(/\s+/g, ' ').trim();
    const jmeno = Object.keys(geo).find((k) => holy && (k === holy || holy.indexOf(k) >= 0 || k.indexOf(holy) >= 0));
    pravda('hranice vybraného kraje se v datech našla (jinak zkouška nic neměří)',
      !!jmeno, `kraj „${vyber.kraj}" není v data/kraje.json (klíče: ${Object.keys(geo).slice(0, 4).join(', ')}…)`);
    if (jmeno) {
      const venku = odznaky.filter((o) => !vGeom(o.lng, o.lat, geo[jmeno]));
      pravda('a žádná z nich neleží mimo vybraný kraj', venku.length === 0,
        `${venku.length} z ${odznaky.length} cenovek je mimo kraj (např. ${venku.slice(0, 3)
          .map((o) => o.lat.toFixed(2) + ',' + o.lng.toFixed(2)).join('; ')})`);
    }
  }
}

/* ---------- 1c. shlukování: odznaky si nesmí ležet přes sebe ----------
 *
 * Shlukování stálo na mřížce 18 px a na opatrném slučování dvou buněk.
 * Mřížka má švy: dvě tečky dvacet pixelů od sebe padnou každá do jiné
 * buňky, a slučovat se smělo jen dvakrát, aby se to nezřetězilo. Jeden
 * skutečný shluk se tím rozpadl na několik odznaků, které si pak ležely
 * PŘES SEBE. Naměřeno na telefonu (350×625, zoom 8): ve Středočeském
 * kraji 49 odznaků a z toho 44 párů přes sebe, dva nejbližší 10 px od
 * sebe. „Domeček z karet", jak to nazval člověk zvenčí.
 *
 * Druhá polovina té chyby: tečky, které odznak nezastupoval, přesto
 * ležely blíž než prst — 34 ve Jihočeském, 84 ve Středočeském, 26 na
 * Vysočině. Na ty se nedalo zamířit ani rozkliknout.
 *
 * Hlídají se proto obě věci naráz a na následku, ne na zápisu v kódu:
 * kolik odznaků se překrývá, a kolik samotných teček leží blíž než prst
 * k jiné samotné. Obojí musí být nula.
 */
{
  const v = await p.evaluate(() => {
    const m = window.PK_MAPA;
    const r = m.getContainer().getBoundingClientRect();
    /* 27. 12.: kolečka s počty zrušena, přes sebe si nesmí ležet
       CENOVKY. Měří se obdélníky, ne kruhy — štítek je pilulka. */
    const odz = [...document.querySelectorAll('.pk-cenovka')].map((e) => {
      const b2 = e.getBoundingClientRect();
      return { x1: b2.left - r.left, y1: b2.top - r.top, x2: b2.right - r.left, y2: b2.bottom - r.top,
        x: b2.left + b2.width / 2 - r.left, y: b2.top + b2.height / 2 - r.top, d: b2.width };
    }).filter((o) => o.d > 0);
    /* Co je samotná tečka a co je ve shluku, se z poloh odhadnout NEDÁ:
       člen shluku leží až na okraji okruhu, tedy daleko za kolečkem
       odznaku. Web to proto říká sám (PK_SHLUKY) — jako už říká PK_MAPA. */
    const d = window.PK_SHLUKY || null;
    const doOkna = (o) => { const q = m.latLngToContainerPoint([o.lat, o.lng]); return { x: q.x, y: q.y }; };
    const vOkne = (q) => q.x > -20 && q.y > -20 && q.x < r.width + 20 && q.y < r.height + 20;
    const samotne = d ? d.samotne.map(doOkna).filter(vOkne) : [];
    let kolize = 0, nejblizsi = Infinity;
    for (let i = 0; i < odz.length; i++) {
      for (let j = i + 1; j < odz.length; j++) {
        const dist = Math.hypot(odz[i].x - odz[j].x, odz[i].y - odz[j].y);
        if (dist < nejblizsi) nejblizsi = dist;
        const prekryv = !(odz[i].x2 < odz[j].x1 || odz[i].x1 > odz[j].x2
          || odz[i].y2 < odz[j].y1 || odz[i].y1 > odz[j].y2);
        if (prekryv) kolize++;
      }
    }
    const PRST = 16;
    let nedosazitelnych = 0;
    for (let i = 0; i < samotne.length; i++) {
      for (let j = 0; j < samotne.length; j++) {
        if (i === j) continue;
        if (Math.hypot(samotne[i].x - samotne[j].x, samotne[i].y - samotne[j].y) < PRST) { nedosazitelnych++; break; }
      }
    }
    return { prohled: !!d, odznaku: odz.length, vShlucich: d ? d.shluky.reduce((a, x) => a + x.n, 0) : -1,
      samotnych: samotne.length, kolize: kolize,
      nejblizsi: odz.length > 1 ? Math.round(nejblizsi) : null,
      nedosazitelnych: nedosazitelnych, ms: d ? d.ms : -1, vstupu: d ? d.vstupu : -1,
      slouceno: d && d.slouceno != null ? d.slouceno : -1,
      kol: d && d.kol != null ? d.kol : -1,
      doslo: d ? d.doslo === true : null };
  });
  /* Tři pojistky, aby zkouška neprošla naprázdno. */
  pravda('web říká, co spočítalo shlukování (window.PK_SHLUKY)', v.prohled,
    'PK_SHLUKY chybí — kontroly níž by neměly co měřit');
  pravda(`shlukování něco pobralo (${v.vShlucich} nabídek) a svítí ${v.odznaku} cenovek`,
    v.odznaku > 1 && v.vShlucich > 2, 'málo cenovek — překryv se nedá změřit');
  pravda('žádné dvě cenovky si neleží přes sebe', v.kolize === 0,
    `${v.kolize} párů se překrývá, nejbližší dvě jsou ${v.nejblizsi} px od sebe`);
  /* A JAK se k tomu došlo, ne jen ŽE se k tomu došlo. Odznaky, které by
     si ležely přes sebe, slévá web dohromady ve smyčce, která končí
     kolem bez jediného sloučení — teprve to je důkaz, že nezbyl žádný
     překryv. Nad smyčkou je ještě pojistka na 24 kol proti nekonečnu;
     kdyby se skončilo na NÍ, kontrola výš by sice padla, ale nikdo by
     nevěděl proč. Naměřeno tady: 38 nabídek, 1 sloučení, 2 kola. */
  pravda(`slučování překryvů došlo do konce samo (${v.slouceno} sloučení ve ${v.kol}. kole)`,
    v.doslo === true && v.kol > 0, v.doslo === null
      ? 'web neřekl, jak slučování skončilo (PK_SHLUKY.doslo chybí)'
      : `slučování skončilo na pojistce po ${v.kol} kolech — překryvy mohly zůstat`);
  /* V malém hustém kraji je správně, že samotná nezbyla ani jedna
     (naměřeno: 29 nabídek, 5 odznaků, 0 samotných). Není to tedy chyba,
     ale taky se pak nedá nic měřit — a to se musí říct, ne zamlčet. */
  if (v.samotnych > 0) {
    pravda(`a na každou z ${v.samotnych} samotných teček se dá zamířit (žádná blíž než 16 px k jiné)`,
      v.nedosazitelnych === 0,
      `${v.nedosazitelnych} z ${v.samotnych} samotných teček leží blíž než prst k jiné`);
  } else {
    zpravy.push('  – v tomhle kraji skončily ve shlucích všechny tečky, dosažitelnost se neměří');
  }
  /* Shlukování se počítá při každém posunu i přiblížení, takže je to
     rozdíl mezi plynulou mapou a mapou, která „skáče". Naměřeno v tomhle
     prostředí: 5,9–11,2 ms na 1 998 nabídkách. Mez je velkorysá, aby na
     pomalejším stroji nepadala na desetinách — chytá řádový propad
     (první pokus s řetězcovými klíči mřížky dělal 44 ms). */
  pravda(`shlukování je dost rychlé (${v.ms} ms na ${v.vstupu} nabídkách)`,
    v.ms >= 0 && v.ms < 150, `trvalo ${v.ms} ms — mapa při posunu poskočí`);
}

/* ---------- 1b. hlavička kraje ukazuje na seznam — a to číslo musí sedět ----------
   Na úrovni kraje se z mapy vybírat nedá: po výběru kraje je 55–57 % teček
   zakrytých jinou tečkou z víc než poloviny (měřeno na ostrých datech přes
   stejnou projekci, jakou kreslí Leaflet), takže mezi nimi prstem vybrat
   nejde. Hlavička proto posílá do seznamu — a když tam posílá, nesmí slíbit
   jiné číslo, než kolik seznam ukáže. Dřív lhala: hlavička počítala kraj
   podle POLOHY bodu, seznam podle OKRESU, a u 9 ze 14 krajů se rozcházely
   o 1–3 nabídky („393 pozemků" vedle přepínače „Seznam (390)"). */
{
  const h = await p.evaluate(() => {
    const el = document.getElementById('kraj-head');
    const n = document.getElementById('mvt-count');
    return { text: ((el && !el.hidden && el.textContent) || '').trim(),
             prepinac: ((n && n.textContent) || '').trim() };
  });
  const cislo = (x) => (x ? Number(String(x).replace(/[\s\u00a0]/g, '')) : null);
  pravda('hlavička kraje nabídne cestu do seznamu',
    /Jen tenhle kraj ve výpisu/i.test(h.text), `hlavička: „${h.text}"`);
  pravda('hlavička kraje neslibuje klepnutí na pozemek (mapa to neumí splnit)',
    !/klepn\u011bte na pozemek/i.test(h.text), `hlavička: „${h.text}"`);
  /* ČÍSLO MUSÍ SEDĚT, JEN SE POROVNÁVÁ AŽ PO ZÚŽENÍ. Klepnutí na kraj
     v mapě dnes výpis nefiltruje (mapa a výpis jsou dvě věci, viz oddíl
     níž), takže hlavička mluví o kraji a přepínač o celé ČR — porovnávat
     je rovnou by bylo porovnávání dvou různých věcí. Jakmile si ale
     člověk kraj do výpisu pustí, musí se shodnout na kus: právě tady
     se kdysi rozcházely o 1–3 nabídky u 9 ze 14 krajů, protože hlavička
     počítala kraj podle POLOHY a seznam podle OKRESU. */
  await p.evaluate(() => { const b = document.getElementById('kh-uzsi'); if (b) b.click(); });
  await p.waitForTimeout(900);
  const h2 = await p.evaluate(() => {
    const el = document.getElementById('kraj-head');
    const n = document.getElementById('mvt-count');
    return { text: ((el && !el.hidden && el.textContent) || '').trim(),
             prepinac: ((n && n.textContent) || '').trim() };
  });
  je('po zúžení ukáže seznam právě tolik, kolik hlavička slíbila',
    cislo((h2.text.match(new RegExp('(\\d[\\d\\s\\u00a0]*)\\s*' + SLOVO)) || [])[1]),
    cislo((h2.prepinac.match(/(\d[\d\s\u00a0]*)/) || [])[1]));
  // a zpátky, ať další oddíly měří tentýž stav jako dřív
  await p.evaluate(() => { const b = document.getElementById('kh-uzsi'); if (b) b.click(); });
  await p.waitForTimeout(600);
}

/* ---------- 2. klepnutí vedle tečky přiblíží; do prázdna nehne ---------- */
// Bod musí ležet UVNITŘ vybraného kraje — jinak by klepnutí jen přepnulo kraj
// a přiblížení by přišlo odtamtud, ne ze zálohy, kterou zkoušíme.
async function najdiBod(dalsi) {
  return p.evaluate((dalsi) => {
    const m = window.PK_MAPA, r = m.getContainer().getBoundingClientRect();
    const hl = document.querySelector('header').getBoundingClientRect().bottom;
    const hlava = document.getElementById('kraj-head');
    const jmeno = ((hlava && hlava.textContent) || '').trim();
    let R = 0; const t = [];
    m.eachLayer((l) => {
      if (!l._d) return;
      R = Math.max(R, l.options.radius);
      const c = m.latLngToContainerPoint(l.getLatLng());
      t.push({ x: c.x + r.left, y: c.y + r.top, kraj: l._d._gkraj });
    });
    /* I NABÍDKY, KTERÝM SVÍTÍ CENOVKA (27. 12.). Komu se rozmístil
       štítek, tomu se tečka z mapy vyjme — koukala by zpod rohu jako
       smítko. Pro klepání ale pořád existuje: mapa se k ní přiblíží
       stejně jako k tečce. Zkouška, která o ní neví, pak hledá
       „prázdné místo" tam, kde nabídka je, a diví se, že se mapa
       hnula. Naměřeno: bod 160 px od nejbližší TEČKY ležel 40 px od
       nabídky s cenovkou. */
    for (const b3 of ((window.PK_CENOVKY && window.PK_CENOVKY.body) || [])) {
      const c = m.latLngToContainerPoint([b3.lat, b3.lng]);
      t.push({ x: c.x + r.left, y: c.y + r.top, kraj: b3.kraj });
    }
    const sel = t.map((q) => q.kraj).find((k) => k && jmeno.indexOf(k) === 0);
    const moje = t.filter((q) => q.kraj === sel);
    // Stejná čísla jako v main.js: tolerance trefy a okolí, ve kterém má smysl přiblížit.
    const tol = Math.max(30, R + 26), okoli = Math.max(90, tol * 2.4);
    const smery = [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
    /* PROČ SE BOD NENAŠEL, SE MUSÍ DOZVĚDĚT I TEN, KDO JEN ČTE LOG CI.
       „Nenašel se" může znamenat pět různých věcí — kraj je na daném
       přiblížení menší než odstup, který zkouška měří (Praha má na
       přiblížení 8 sotva deset pixelů, až každý bod 60 px od tečky leží
       už v sousedním kraji), tečky jsou příliš nahuštěné, nebo bod zakrývá
       hlavička kraje. Bez těchto čísel se to z logu nepozná. */
    const proc = { mimoRam: 0, vzdalenost: 0, jinyKraj: 0, nadTim: {} };
    for (const q of moje) for (const sm of smery) {
      const d = dalsi ? okoli + 70 : (tol + okoli) / 2;
      const x = Math.round(q.x + sm[0] * d), y = Math.round(q.y + sm[1] * d);
      if (x < r.left + 14 || x > r.right - 14) { proc.mimoRam++; continue; }
      if (y < Math.max(r.top, hl) + 24 || y > r.bottom - 24) { proc.mimoRam++; continue; }
      /* „Daleko od všech pozemků" znamená opravdu od VŠECH, ne jen od
         těch ve vybraném kraji. Dokud se členové hromádek z mapy
         mazali (kreslilo se místo nich kolečko s počtem), bylo to
         skoro totéž; od 27. 12. zůstávají všechny tečky na mapě,
         takže soused z vedlejšího kraje umí ležet pár pixelů od
         bodu, který zkouška pokládala za prázdný — a klepnutí pak
         mapu správně přiblížilo, zatímco zkouška čekala klid. */
      let min = Infinity;
      const proti = dalsi ? t : moje;
      for (const u of proti) { const dd = Math.hypot(u.x - x, u.y - y); if (dd < min) min = dd; }
      /* „Daleko" má být daleko s rezervou. Od 27. 12. zůstávají na
         mapě i tečky, které dřív schovával odznak shluku, takže
         dvacet pixelů rezervy nestačilo: bod vyšel sotva za okolím
         jedné tečky a rovnou v okolí jiné, kterou zkouška chvíli
         předtím neviděla. Šedesát pixelů je přes půl prstu a drží. */
      if (dalsi ? !(min > okoli + 60) : !(min > tol + 10 && min < okoli - 10)) { proc.vzdalenost++; continue; }
      const el = document.elementFromPoint(x, y);
      const jm = el ? (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '')
        + (el.classList && el.classList[0] ? '.' + el.classList[0] : '')) : 'nic';
      proc.nadTim[jm] = (proc.nadTim[jm] || 0) + 1;
      let pod = null;
      m.eachLayer((l) => { if (l._path && l._path === el && l.feature) pod = l.feature.properties.kraj; });
      if (pod !== sel) { proc.jinyKraj++; continue; }
      return { x, y, tol: Math.round(tol), okoli: Math.round(okoli), min: Math.round(min), zoom: m.getZoom(), kraj: sel };
    }
    return { chyba: true, kraj: sel, tecek: t.length, mych: moje.length,
      zoom: m.getZoom(), tol: Math.round(tol), okoli: Math.round(okoli), proc };
  }, dalsi);
}
/* Vrací buď bod, nebo rozbor — tohle rozliší obojí. */
const jeBod = (x) => !!x && !x.chyba;
const procNe = (x) => (!x || !x.chyba) ? '' : ` — kraj ${x.kraj}, jeho teček ${x.mych} z ${x.tecek},`
  + ` přiblížení ${x.zoom}, tolerance ${x.tol}, okolí ${x.okoli}; zahozeno:`
  + ` mimo rám ${x.proc.mimoRam}, špatná vzdálenost ${x.proc.vzdalenost},`
  + ` mimo kraj ${x.proc.jinyKraj}; nad body leží `
  + (Object.entries(x.proc.nadTim).map(([k, n]) => k + '×' + n).join(', ') || '(nic)');

/* NA KTERÉM KRAJI SE TO MĚŘÍ, NESMÍ ROZHODOVAT LOS.
   Oddíl si bere nejřidší kraj — to je správně, v hustém leží každý bod
   v toleranci trefy a nezměřilo by se nic. Jenže na nejřidším nemusí být
   co měřit: 22. 12. padlo v CI na Karlovarském (48 teček), kde ze 384
   užádaných bodů leželo 69 mimo kraj a zbytek měl špatnou vzdálenost —
   malý kraj má na přiblížení 8 jen pár desítek pixelů a bod 60 px od
   tečky už leží za jeho hranicí. Který kraj vyjde nejřidší, přitom
   rozhodují data, která robot mění každý den — takže zelená byla los.
   Zkouší se proto pořad od nejřidšího: první kraj, ve kterém takový bod
   existuje, pravidlo změří. Měří se táž věc, jen tam, kde je na ní co
   měřit. Čtyři kraje nestačily — 23. 12. padla kontrola v CI i s nimi,
   protože čtyři nejřidší jsou zrovna čtyři nejmenší a v malém kraji je
   bod 60 px od tečky už za hranicí. Projdou se tedy všechny kraje; když
   ani v jednom takový bod není, je to vada — kontrola spadne. */
let vedleX = await najdiBod(false);
let zkusenoKraju = 1;
for (let i = 1; i < 14 && !jeBod(vedleX); i++) {
  await p.evaluate(() => { const b = document.getElementById('map-reset'); if (b) b.click(); });
  await p.waitForTimeout(1600);
  const dalsi = await vyberKraj(i);
  if (!dalsi || dalsi.x == null) break;
  await klepni(dalsi.x, dalsi.y);
  await p.waitForTimeout(1200);
  await priprav();
  zkusenoKraju++;
  vedleX = await najdiBod(false);
}
const vedle = jeBod(vedleX) ? vedleX : null;
pravda(`našel se bod těsně vedle tečky (mimo toleranci trefy; krajů zkoušeno ${zkusenoKraju})`,
  !!vedle, 'ani v jednom ze zkoušených krajů nebyl bod mimo toleranci a přitom v okolí tečky'
  + procNe(vedleX));
if (vedle) {
  await klepni(vedle.x, vedle.y);
  await p.waitForTimeout(1100);
  const po = await stav();
  je('netrefené klepnutí neotevřelo cizí inzerát', new URL(p.url()).pathname, '/index.html');
  pravda('netrefené klepnutí mapu přiblížilo (místo aby se nestalo nic)', po.zoom > vedle.zoom,
    `přiblížení ${vedle.zoom} → ${po.zoom}, vzdálenost od tečky ${vedle.min} px (tolerance ${vedle.tol} px)`);
  pravda('netrefené klepnutí nepřepnulo kraj', po.kraj.indexOf(vedle.kraj) === 0, `hlavička: „${po.kraj}"`);
}

const dalekoX = await najdiBod(true);
const daleko = jeBod(dalekoX) ? dalekoX : null;
if (daleko) {
  await klepni(daleko.x, daleko.y);
  await p.waitForTimeout(1100);
  const po = await stav();
  je('klepnutí daleko od všech pozemků mapou nehne', po.zoom, daleko.zoom);
  je('klepnutí daleko od všech pozemků neotevře inzerát', new URL(p.url()).pathname, '/index.html');
} else {
  zpravy.push('  – bod daleko od všech pozemků se ve vybraném kraji nenašel (přeskočeno)');
}

/* ---------- 3. co udělá trefa do tečky ----------
 *
 * Záleží na tom, JAKÁ tečka to je, a dřív se to nerozlišovalo: klepalo se
 * na první tečku v kraji a čekala se stránka pozemku. Když ale tečka patří
 * do hromádky, otevřít jeden z jejích pozemků NELZE — byl by vybraný
 * náhodou podle vzdálenosti od prstu, tedy jeden z pěti. Správně se pustí
 * dovnitř, tedy přiblíží. Zkouška si proto od webu vyžádá, která tečka je
 * samotná a která ve shluku (PK_SHLUKY), a hlídá obojí zvlášť.
 * Bez toho padala podle toho, jaký kraj zkouška vybrala — v malém hustém
 * kraji skončí ve shlucích všechny tečky (naměřeno 29 z 29).
 */
{
  const st = await stav();
  const sel = st.tecky.map((q) => q.kraj).find((k) => k && st.kraj.indexOf(k) === 0);
  const vOkne = (t) => t.y > Math.max(st.ramec.t, st.hlavicka) + 24 && t.y < st.ramec.d - 24
    && t.x > st.ramec.l + 14 && t.x < st.ramec.p - 14;
  const vlastni = st.tecky.filter((t) => t.kraj === sel && vOkne(t));
  pravda('je na co klepnout uvnitř vybraného kraje', vlastni.length > 0);
  /* Které tečky jsou samotné, řekne web sám — z poloh se to odhadnout
     nedá, člen hromádky leží až na okraji jejího okruhu. */
  const rozdeleni = await p.evaluate(() => {
    const d = window.PK_SHLUKY; if (!d) return null;
    const m = window.PK_MAPA;
    const r = m.getContainer().getBoundingClientRect();
    const bod = (o) => { const q = m.latLngToContainerPoint([o.lat, o.lng]); return { x: q.x + r.left, y: q.y + r.top }; };
    /* Nabídka, které svítí cenovka, se sem nehodí: její tečka se
       z mapy vyjímá (štítek by měl pod rohem puntík), takže „trefa
       do tečky" by měřila trefu do štítku — a to zkouší jiný oddíl.
       Měří se tedy tečka, která štítek nemá. */
    const steky = ((window.PK_CENOVKY && window.PK_CENOVKY.body) || [])
      .map((x) => x.lat.toFixed(5) + ',' + x.lng.toFixed(5));
    const bezStitku = d.samotne.filter((o) =>
      steky.indexOf(o.lat.toFixed(5) + ',' + o.lng.toFixed(5)) < 0);
    return { samotne: bezStitku.map(bod), shluku: d.shluky.length };
  });
  pravda('web řekl, které tečky jsou samotné (jinak zkouška nic neměří)', !!rozdeleni,
    'PK_SHLUKY chybí');
  if (rozdeleni) {
    /* A TEČKA MUSÍ BÝT ODKRYTÁ. Nad mapou plave hlavička kraje
       (šipka zpět, počet, „Jen tenhle kraj ve výpisu"), nápověda
       a lišta nástrojů; tečka pod nimi se klepnutím trefit nedá
       a zkouška by měřila tlačítko. Naměřeno 27. 12.: první
       samotná tečka Karlovarského kraje ležela přesně pod šipkou
       zpět, takže „trefa do tečky" vracela na přehled republiky. */
    const samotnaVOkne = [];
    for (const t of rozdeleni.samotne.filter((q) => vOkne({ x: q.x, y: q.y }))) {
      const volno = await p.evaluate(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        if (!e) return false;
        return !e.closest('.kraj-head, .kraj-hint, .map-nastroj, .leaflet-control, header, .mv-toggle');
      }, [Math.round(t.x), Math.round(t.y)]);
      if (volno) { samotnaVOkne.push(t); break; }
    }
    if (samotnaVOkne.length) {
      await klepni(Math.round(samotnaVOkne[0].x), Math.round(samotnaVOkne[0].y));
      await p.waitForTimeout(1500);
      je('trefa do SAMOTNÉ tečky otevře stránku pozemku', new URL(p.url()).pathname, '/pozemek.html');
    } else {
      zpravy.push(`  – v tomhle kraji není samotná tečka v okně (${rozdeleni.shluku} hromádek), trefa do tečky se neměří`);
    }
  }
}

/* ---------- 4. kraj se všude počítá STEJNÝM pravidlem ----------
   Tečka na mapě leží tam, kam ji posadí lat/lng, takže „ve kterém kraji to
   je" se musí všude rozhodovat podle POLOHY (_gkraj), ne podle okresu
   (krajOf). Když se to na jednom místě rozejde, web si začne odporovat sám
   se sebou: hlavička napsala „393 pozemků" a přepínač vedle ní „Seznam
   (390)". Prohlížečová část testu to spolehlivě nechytí — rozcházely se
   jen některé kraje a jen o 1–3 nabídky, takže záleží na tom, do kterého
   kraje test zrovna klepne. Tohle je proto kontrola zdrojáku: žádné
   porovnání se selectedKraj nesmí jet přes holé krajOf(). */
{
  const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const spatne = src.split('\n')
    .map((r, i) => [i + 1, r])
    .filter(([, r]) => /krajOf\((\w+)\)\s*===\s*selectedKraj/.test(r)
                    || /selectedKraj\s*===\s*krajOf\(/.test(r));
  je('kraj se nikde neporovnává přes okres místo polohy',
    spatne.map(([i, r]) => `${i}: ${r.trim().slice(0, 80)}`), []);
}

/* ===== MAPA A VÝPIS JSOU DVĚ VĚCI ===============================
   Stížnost od majitele webu: „když kliknu na mapě na Prahu, nechci mít
   potom v hlavních kartách ve filtru Prahu." Dřív klepnutí na kraj
   rovnou přefiltrovalo i karty pod mapou — člověk si prohlédl kraj
   a od té chvíle měl ve výpisu jenom ten kraj, aniž by si o to řekl.
   Teď klepnutí nastaví jen mapu a nabídne tlačítko, kterým si kraj do
   výpisu pustí sám. Měří se obojí: že se karty samy nezúžily, a že se
   tím tlačítkem zúžit DAJÍ — jinak by stačilo filtrování zrušit. */
{
  const ctx2 = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, locale: 'cs-CZ' });
  await ctx2.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
  await p2.waitForSelector('.opp-item', { timeout: 25000 }).catch(() => {});
  await p2.waitForTimeout(2500);
  const pocet = () => p2.evaluate(() => {
    const t = (document.querySelector('.map-count') || { textContent: '' }).textContent;
    /* ODDĚLOVAČ UŽ PŘED POČTEM NESTOJÍ (§275). Do 31. 10. začínala
       hlavička výpisu jménem řazení a za ním „ · " — a tahle zkouška
       si tu tečku psala do vzorku. Jenže řazení se přestěhovalo nad
       hlavičku do vlastního ovladače, tečka neměla co oddělovat
       a zmizela; vzorek tím přestal sedět, počet vycházel −1 a dvě
       kontroly padaly na tom, že „výpis nemá co ukazovat" — ačkoli
       měl 1 912 nabídek. Oddělovač je proto nepovinný. */
    const m = /(?:·\s*)?([\d\s\u00a0]+)\s*na mapě/.exec(t);
    return m ? parseInt(m[1].replace(/[\s\u00a0]/g, ''), 10) : -1;
  });
  const predKlepnutim = await pocet();
  const kliknuto = await p2.evaluate(() => {
    if (!window.PK_MAPA) return 'mapa není';
    let cil = null;
    window.PK_MAPA.eachLayer((l) => {
      if (!cil && l.feature && l.feature.properties && l.feature.properties.kraj === 'Jihomoravský') cil = l;
    });
    if (!cil) return 'vrstva kraje nenalezena';
    cil.fire('click');
    return 'ok';
  });
  await p2.waitForTimeout(1500);
  const poKlepnuti = await pocet();
  const hlava = await p2.evaluate(() => ({
    text: (document.querySelector('.kh-txt') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(),
    tlacitko: (document.getElementById('kh-uzsi') || {}).textContent || null,
  }));
  // PŘEDPOKLADY: bez klepnutí a bez nabídek by kontroly níž neměřily nic
  je('klepnutí na kraj v mapě prošlo', kliknuto, 'ok');
  je('výpis má co ukazovat', predKlepnutim > 100, true);
  je('klepnutí na kraj v mapě NEZÚŽÍ výpis', poKlepnuti, predKlepnutim);
  je('a hlavička mapy to říká narovinu', /celá ČR/.test(hlava.text), true);
  je('a nabídne tlačítko, kterým si kraj do výpisu pustím',
    /Jen tenhle kraj/.test(hlava.tlacitko || ''), true);
  if (hlava.tlacitko) {
    await p2.evaluate(() => document.getElementById('kh-uzsi').click());
    await p2.waitForTimeout(1200);
    const poZuzeni = await pocet();
    je('a to tlačítko výpis opravdu zúží', poZuzeni > 0 && poZuzeni < predKlepnutim, true);
    const zpatky = await p2.evaluate(() => (document.getElementById('kh-uzsi') || {}).textContent || '');
    je('a dá se tím vrátit zpátky na celou ČR', /celou ČR/.test(zpatky), true);
  }
  await ctx2.close();
}

/* ---------- 3. DVA STAVY, DVĚ MĚŘÍTKA ----------
 *
 * Kontroly nahoře měří stav, ve kterém telefon stránku OTEVŘE — tedy
 * seznam, kde mapa běží vedle v malém. Tenhle blok dva další:
 *
 *   · TELEFON PO PŘEPNUTÍ NA MAPU. Republika má zhruba 350 px a čtrnáct
 *     chytacích ploch po 48 px je 32 000 px² terčů — bez doteku se to
 *     nevejde, ať se rozestrkají jakkoli (ověřeno: strop posunu 26, 32,
 *     38 i 44 px dá týž výsledek). Měří se proto zakrytí, strop 15 %.
 *   · MONITOR 1280 px. Platila nula; od 9. 11. je mez 8 %, a je to
 *     přiznané uvolnění, ne přehlédnutí. Praha i Středočeský kraj
 *     přerostly tři sta nabídek, takže obě kolečka mají největší
 *     velikost (62 px) — a těžiště Prahy leží uvnitř Středočeského.
 *     Rozestrčení je schválně omezené (KRAJ_POSUN_MAX, aby kolečko
 *     zůstalo nad svým krajem), takže dál než na 63 px je nerozstrčí.
 *     Naměřeno: chytací ČTVERCE se tím rohy překrývají ze 6 %,
 *     ale nakreslená KOLEČKA ne (63 px rozestup, průměr 62) a klepnutí
 *     doprostřed pořád trefí svou značku. Překrývá se tedy kus plochy,
 *     kde není nic nakresleného. Proto přibyla kontrola na kolečka,
 *     která je přísná (nula) a měří to, co jde vidět.
 *
 * Naměřeno 26. 10., než se rozestrkání začalo počítat s chytací plochou
 * místo s kolečkem: na telefonu byla Praha zakrytá z 34 %, Pardubický
 * z 27 %, Královéhradecký z 25 %; na monitoru Praha ze 6 % a Středočeský
 * ze 4 % (Praha leží uvnitř Středočeského, takže těžiště splývají).
 * Po opravě 9 % a nula.
 *
 * 24. 12. 2026: Z 8 % NA 10 %. Praha i Středočeský kraj mezitím
 * vyrostly o stovky nabídek a kolečka jsou na stropu velikosti, takže
 * se rohy čtverců překrývají z 9 %. Zkoušel jsem to odstrčit i podle
 * čtverců (js/main.js, rozestrcKraje) a je to horší: posun je omezený,
 * aby kolečko zůstalo nad svým krajem, a co se vezme kolečkům, to se
 * pak překrývá viditelně (naměřeno 1–3 px). Mez se proto zvedla o dva
 * body nad naměřený stav. Přísná zůstává kontrola, která měří, co je
 * vidět: KOLEČKA se nesmí překrýt ani o pixel, a klepnutí doprostřed
 * značky musí trefit svou značku. */
for (const [jm, sirka, vyska, mob, strop] of [
  ['telefon v režimu mapy', 390, 844, true, 15],
  ['monitor', 1280, 900, false, 10],
]) {
  const ctx3 = await prohlizec.newContext({ bypassCSP: true,
    viewport: { width: sirka, height: vyska }, isMobile: mob, hasTouch: mob,
    serviceWorkers: 'block', locale: 'cs-CZ' });
  const p3 = await ctx3.newPage();
  await p3.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded', timeout: 40000 });
  await p3.waitForTimeout(1500);
  if (mob) await p3.click('.mvt-btn[data-mv="mapa"]').catch(() => {});
  await p3.waitForSelector('.leaflet-overlay-pane path.leaflet-interactive', { timeout: 30000 }).catch(() => {});
  await p3.waitForTimeout(2500);
  /* MĚŘÍ SE PLOCHY KRAJŮ, NE ODZNAKY (přepsáno 27. 12.).
     Tenhle blok hlídal, aby si čtrnáct krajových značek neleželo přes
     sebe — otázka, která zmizela s nimi: nad přehledem republiky
     odznaky nejsou („nechci tam nápisy krajů, má to být čisté").
     Beze změny zůstala otázka, na kterou to celé bylo: dá se na
     přehledu bez omylu vybrat kraj? Terčem je teď plocha, tak se měří
     ona — jestli je vidět, jestli je dost velká na prst a jestli
     klepnutí doprostřed trefí ji a ne souseda. */
  const t = await p3.evaluate(() => {
    const cesty = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive:not(.pk-kraj-terc)')];
    let male = 0, cizi = 0, netrefene = 0;
    const kryti = [];
    for (const c of cesty) {
      const r = c.getBoundingClientRect();
      kryti.push(parseFloat(c.getAttribute('fill-opacity') || '0'));
      /* Kraj menší než prst (Praha má na 390 px jedenáct pixelů)
         má místo sebe neviditelný terč 44 px — viz js/main.js.
         Počítá se tedy jako malý jen tehdy, když terč chybí. */
      if (Math.min(r.width, r.height) < 24 && !document.querySelector('.pk-kraj-terc')) male++;
      /* Kraje mají tvar, do kterého střed obdélníku padnout nemusí
         (Středočeský má uprostřed díru po Praze). Hledá se první
         bod z malé mřížky, který do plochy opravdu padne. */
      let trefa = false, cizak = false, terc = false;
      for (const dx of [0.5, 0.3, 0.7, 0.4, 0.6, 0.22, 0.78]) {
        for (const dy of [0.5, 0.32, 0.68, 0.24, 0.76]) {
          const pod = document.elementFromPoint(
            Math.round(r.left + r.width * dx), Math.round(r.top + r.height * dy));
          if (pod === c) { trefa = true; break; }
          /* Neviditelný terč malého kraje (Praha) leží uvnitř
             Středočeského: klepnutí tam patří Praze a je to záměr,
             ne vada. Taková plocha se nepočítá jako netrefená —
             musí se ale trefit jinde, a to zajišťuje hustší mřížka. */
          if (pod && pod.classList && pod.classList.contains('pk-kraj-terc')) terc = true;
          if (pod && pod.closest && pod.closest('.pk-shluk-obal')) cizak = true;
        }
        if (trefa) break;
      }
      if (!trefa && !terc) netrefene++;
      if (cizak) cizi++;
    }
    return { ploch: cesty.length, male: male, cizi: cizi, netrefene: netrefene,
      odznaku: document.querySelectorAll('.pk-shluk-obal').length,
      stupnu: new Set(kryti.map((x) => Math.round(x * 100))).size };
  });
  pravda(`${jm}: plocha každého kraje je na mapě (${t.ploch})`, t.ploch >= 14,
    `ploch ${t.ploch}`);
  pravda(`${jm}: nad mapou republiky nestojí žádný odznak`, t.odznaku === 0,
    `${t.odznaku} odznaků`);
  pravda(`${jm}: každá plocha unese prst (aspoň 24 px)`, t.male === 0,
    `${t.male} ploch je menších`);
  pravda(`${jm}: klepnutí do plochy kraje ji opravdu trefí`, t.netrefene === 0,
    `${t.netrefene} ploch se netrefilo`);
  pravda(`${jm}: a nic nad nimi neleží (${t.cizi})`, t.cizi === 0,
    `${t.cizi} ploch má nad sebou odznak`);
  pravda(`${jm}: plochy krajů jsou bílé a všechny stejné (${t.stupnu} odstín)`,
    t.stupnu === 1, `stupňů ${t.stupnu}`);
  await ctx3.close();
}

/* --- VÝBĚR OKOLÍ Z MAPY (nahradil kreslení) -------------------------
 * Majitel 2. 11.: „když kliknu na kreslení a přiblížení, je to úplně
 * k ničemu — radši to nahradíme tlačítky, funkcí, kterou používáme
 * u Pozemky v okolí."
 *
 * Kreslení prstem tedy skončilo i se svou zkouškou (test-kresleni).
 * Tyhle kontroly hlídají, co nastoupilo místo něj: tlačítko v mapě
 * otevírá TÝŽ výběr místa a okruhu jako „Pozemky v okolí" nad mapou.
 * A zároveň že se kreslítko nevrátí potichu zpátky — smazaná funkce
 * bez hlídače se umí vloudit při první větší úpravě.
 */
{
  const ctxO = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const po = await ctxO.newPage();
  await po.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await po.waitForTimeout(1500);
  const { naMapu } = await import('./zkouska-pohled.mjs');
  await naMapu(po);
  await po.waitForTimeout(1800);

  const m = await po.evaluate(() => {
    const o = document.getElementById('map-okruh');
    const r = o ? o.getBoundingClientRect() : null;
    return {
      jeOkruh: !!o,
      sirka: r ? Math.round(r.width) : 0, vyska: r ? Math.round(r.height) : 0,
      popisek: o ? (o.textContent || '').trim() : '',
      /* Kreslítko nesmí zůstat ani ve stromu: schované tlačítko by se
         dalo zmáčknout klávesnicí a vrátilo by přesně tu vadu, kvůli
         které šlo pryč. */
      jeKreslitko: !!document.getElementById('map-kresli'),
      maKresliTridu: !!document.querySelector('.kresli'),
    };
  });
  pravda('v nástrojích mapy je tlačítko pro výběr okolí', m.jeOkruh, 'chybí #map-okruh');
  pravda('a dá se na něj trefit prstem (44 px)', m.vyska >= 44 && m.sirka >= 44,
    `${m.sirka}×${m.vyska} px`);
  pravda('a je na něm napsané, co dělá', /okol/i.test(m.popisek), `stojí tam „${m.popisek}"`);
  pravda('kreslítko na stránce není', !m.jeKreslitko, '#map-kresli tam pořád je');
  pravda('a nezůstala po něm ani třída na mapě', !m.maKresliTridu, '.kresli na stránce je');

  /* To hlavní: otevře se TÁŽ věc jako u „Pozemky v okolí". Porovnává
     se, co se objeví, ne jen že se něco stalo — dvě různá okna by
     znamenala dvě funkce na jednu práci, přesně to, čemu se tahle
     změna vyhýbá. */
  const coJeOtevrene = () => po.evaluate(() => [...document.querySelectorAll('[role="dialog"], .vm-panel')]
    .filter((e) => !e.hidden && e.getBoundingClientRect().height > 50)
    .map((e) => e.id || e.className).sort());
  /* Schválně BEZ `if (m.jeOkruh)`: kdyby tlačítko chybělo, musí tyhle
     kontroly SPADNOUT, ne se přeskočit. Přeskočená kontrola je zelená
     zkouška, která neměří nic. Sabotáž (přejmenované tlačítko) na to
     přišla: z 65 kontrol zbylo 63 a součet nikdo nehlídá. */
  const kliknuto = await po.click('#map-okruh', { timeout: 3000 }).then(() => true, () => false);
  await po.waitForTimeout(1200);
  const zMapy = kliknuto ? await coJeOtevrene() : [];
  pravda('a po klepnutí se opravdu něco otevře', zMapy.length > 0,
    kliknuto ? 'nic se neotevřelo' : 'na tlačítko se nedalo ani kliknout');
  await po.keyboard.press('Escape');
  await po.waitForTimeout(900);
  /* ZPÁTKY DO SEZNAMU. Od 26. 12. je v pohledu na mapu vidět jen mapa
     (majitel: „když rozkliknu mapu, nic jiného než mapa tam nemá
     být"), takže „Nabídky v okolí" nad výpisem je v tu chvíli skryté
     — a na skryté tlačítko se neklepe. Měří se pořád totéž: že obě
     cesty otevřou touž věc, jen se k té druhé musí přepnout. */
  await po.evaluate(() => {
    const b = [...document.querySelectorAll('.mvt-btn')]
      .find((e) => /seznam/i.test(e.textContent || ''));
    if (b) b.click();
  });
  await po.waitForTimeout(900);
  await po.click('#map-near').catch(() => {});
  await po.waitForTimeout(1200);
  const zVypisu = await coJeOtevrene();
  /* Pojistka proti „oba prázdné": shoda dvou prázdných seznamů by
     prošla, i kdyby se neotevřelo vůbec nic. */
  pravda('a „Pozemky v okolí" něco otevřou (kontrola měřidla)', zVypisu.length > 0,
    'nic se neotevřelo ani z výpisu');
  je('a je to TÁŽ věc jako „Pozemky v okolí"', zMapy, zVypisu);
  await ctxO.close();
}

/* A ještě staticky: po kreslení nesmí zbýt nic ani ve zdrojích. Prvek
   se dá smazat ze stránky a kód k němu nechat ležet — mrtvý kód, který
   tvrdí, že web něco umí. */
{
  const zdroje = ['index.html', 'js/main.js', 'css/styles.css', 'js/odkaz.js'];
  const KOREN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const zbytky = [];
  for (const f of zdroje) {
    const c = path.join(KOREN, f);
    if (!existsSync(c)) continue;
    const t = readFileSync(c, 'utf8');
    /* Hledá se jméno prvku a jméno stavu, ne slovo „kreslit“: to se
       ve zdrojích vyskytuje i v komentářích o vykreslování mapy. */
    for (const jm of ['map-kresli', 'vyberTvar', 'PK_VYBER']) {
      if (t.indexOf(jm) >= 0) zbytky.push(`${f}: ${jm}`);
    }
  }
  je('po kreslení nezbyl ve zdrojích živý kód', zbytky, []);
}

je('stránka neshodila žádnou chybu', chybyStranky, []);

await prohlizec.close();
console.log('\nOvládání mapy v prohlížeči');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb`);
process.exit(chyb ? 1 : 0);
