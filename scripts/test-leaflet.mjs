/* Test: mapová knihovna se stahuje, až když je mapa na dohled.
   ==================================================================
   Spuštění: node scripts/test-leaflet.mjs
     (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=…/chrome)

   Naměřeno: vendor/leaflet/leaflet.js má 144 kB, přes drát (brotli)
   36,1 kB. Stránka pozemku si ho dřív brala značkou <script defer>, a to
   ve všech 1 994 případech — tedy i u každého, kdo k mapě dolů nikdy
   nesjede. Mapa je na té stránce pod cenou, popisem, vybavením
   a rádcem; nahoře je cena, ne dlaždice.

   Úvodní stránka je jiný případ: tam mapa JE ta stránka, takže si
   knihovnu bere dopředu a je to tak správně. Kontrola proto nehlídá
   „nikde", ale „nikde kromě index.html".

   Co se měří:
     1. staticky: kdo si knihovnu bere značkou <script> a kdo přes
        <meta name="pk-leaflet" data-src> — včetně razítka ?v=, bez
        kterého by se po výměně knihovny servírovala stará kopie;
     2. v prohlížeči: při načtení stránky pozemku se o knihovnu
        NEŽÁDÁ, a po sjetí k mapě se o ni požádá a mapa se postaví.

   Bod 2 má dvě tvrzení navíc, aby se nedal splnit prázdnem: že se
   vůbec něco stahovalo (jinak by „leaflet se nestahoval" platilo
   i o stránce, která se nenačetla) a že mapa nakonec opravdu vznikla
   (jinak by stačilo mapu vypnout a kontrola by byla zelená).
   ================================================================== */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { zivaStranka } from './vzorek-pozemku.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Leaflet', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
function hotovo() {
  console.log('\nMapová knihovna až na dohled');
  console.log(zpravy.join('\n'));
  console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
  if (chyb) { console.log('::error::Leaflet: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
  process.exit(0);
}

/* ---- 1) staticky ---------------------------------------------- */
const ZNACKA = /<script\s+src="vendor\/leaflet\/leaflet\.js[^"]*"/;
const META = /<meta name="pk-leaflet" data-src="(vendor\/leaflet\/leaflet\.js[^"]*)">/;
const stranky = fs.readdirSync(KOREN).filter((f) => f.endsWith('.html'));
const dopredu = [], pozemky = [], bezMeta = [], bezRazitka = [];
for (const f of stranky) {
  const s = fs.readFileSync(path.join(KOREN, f), 'utf8');
  if (ZNACKA.test(s)) dopredu.push(f);
  if (!/^pozemek-(?!od-obce\.html$).+-[0-9a-z]{4,8}\.html$/.test(f) && f !== 'pozemek.html') continue;
  pozemky.push(f);
  const m = META.exec(s);
  if (!m) { bezMeta.push(f); continue; }
  if (!/\?v=[A-Za-z0-9]+$/.test(m[1])) bezRazitka.push(`${f} (${m[1]})`);
}
pravda(`stránky pozemků se našly (${pozemky.length}) — jinak kontrola měří prázdno`,
  pozemky.length > 1000, `jen ${pozemky.length}`);
/* AŽ 22. 10. SE TO DOTÁHLO I NA ÚVODNÍ STRÁNKU. Tady dřív stálo
   „knihovnu si dopředu bere jen index.html (tam mapa JE ta stránka)" —
   a ta věta v závorce nebyla pravda na telefonu: v základním pohledu je
   mapa schovaná (display:none) a čekal na ni VÝPIS. Naměřeno
   (390 px, 1,6 Mb/s, procesor ×4): první nabídka v 8 006 ms, po řezu
   7 146 ms. Hlídá to scripts/test-vypis-bez-mapy.mjs. */
pravda('knihovnu si značkou <script> nebere dopředu ŽÁDNÁ stránka — ani úvodní',
  dopredu.length === 0,
  `${dopredu.length}: ` + dopredu.slice(0, 5).join(', '));
pravda('a úvodní stránka ji má v metaznačce i s razítkem',
  /<meta name="pk-leaflet" data-src="vendor\/leaflet\/leaflet\.js\?v=[A-Za-z0-9]+">/
    .test(fs.readFileSync(path.join(KOREN, 'index.html'), 'utf8')),
  'index.html si knihovnu nemá kde vzít, nebo adresa nenese ?v=');
pravda('každá stránka pozemku má <meta name="pk-leaflet" data-src>',
  bezMeta.length === 0, `${bezMeta.length} bez něj: ` + bezMeta.slice(0, 3).join(', '));
pravda('a ta adresa nese razítko ?v= (bez něj se po výměně servíruje stará kopie)',
  bezRazitka.length === 0, `${bezRazitka.length}: ` + bezRazitka.slice(0, 3).join(', '));
pravda('knihovna na disku opravdu je',
  fs.existsSync(path.join(KOREN, 'vendor', 'leaflet', 'leaflet.js')),
  'vendor/leaflet/leaflet.js chybí');

/* ---- 2) v prohlížeči ------------------------------------------ */
/* ŽIVÁ STRÁNKA, NE PRVNÍ V ABECEDĚ. Vyřazená a přestěhovaná nabídka
   mapu nekreslí (#pzm na nich není), takže sjetí k mapě skončilo
   třicetivteřinovým timeoutem a zkouška spadla místo toho, aby něco
   řekla. Výběr drží scripts/vzorek-pozemku.mjs. */
const detail = zivaStranka();
pravda('našla se stránka pozemku, na které se to dá změřit', !!detail, 'žádná pozemek-*.html');
if (!detail) hotovo();

const prohlizec = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined,
  args: ['--no-sandbox'],
});
try {
  /* Malé okno, ať je mapa opravdu pod okrajem. Na širokém monitoru by se
     dostala na dohled hned a měřilo by se něco jiného, než co se tvrdí. */
  /* DOTYK SE MUSÍ ŘÍCT: pravidla pro telefon stojí za
     `@media (pointer: coarse)` a `(hover: none)`, ne za šířkou okna,
     takže by se v úzkém okně bez emulace dotyku vykreslilo rozvržení
     monitoru. (Jak se to našlo: bod 3da v docs/co-chybi.md.) */
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 700 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  /* STYL SE ZPOMALÍ O PŮL VTEŘINY. Bez toho se závod, kvůli kterému
     tu kontrola „než se mapa postaví, je styl už načtený" stojí,
     vůbec nekoná: na localhostu dorazí 14 kB stylu dřív, než se stihne
     stáhnout a spustit 36 kB knihovny, takže by prošla i podoba, která
     na styl nečeká. Ověřeno sabotáží — bez zpoždění mlčela.
     Skutečný návštěvník na telefonu tenhle rozestup má běžně. */
  await ctx.route('**/vendor/leaflet/leaflet.css*', async (r) => {
    await new Promise((d) => setTimeout(d, 500));
    return r.continue();
  });
  const p = await ctx.newPage();
  /* Past na okamžik, kdy mapa vzniká — viz kontrola „než se mapa
     postaví, je styl už načtený" níž. Musí se nastavit PŘED načtením
     stránky, jinak by se minula. */
  await p.addInitScript(() => {
    window.__stylPriStavbe = null;
    let mapa;
    Object.defineProperty(window, 'PK_PZ_MAPA', {
      configurable: true,
      get() { return mapa; },
      set(v) {
        if (v && window.__stylPriStavbe === null) {
          window.__stylPriStavbe = [...document.styleSheets]
            .some((s) => s.href && /leaflet\.css/.test(s.href));
        }
        mapa = v;
      }
    });
  });
  const zadosti = [];
  p.on('request', (r) => zadosti.push(r.url()));
  const chybyJs = [];
  p.on('pageerror', (e) => chybyJs.push(String(e)));

  await p.goto(`${BASE}/${detail}`, { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  const jeLeaflet = () => zadosti.some((u) => /\/vendor\/leaflet\/leaflet\.js/.test(u));
  pravda(`při načtení se stahovalo ${zadosti.length} souborů (jinak by další tvrzení platilo o prázdnu)`,
    zadosti.length > 10, `jen ${zadosti.length}`);
  /* STYLOPIS MAPY SE UŽ DOPŘEDU NEBERE. Dřív tu stálo opačné tvrzení
     („bere se dopředu schválně") a platilo — jenže měření pokrytí
     stylů ukázalo, proč to byla chyba: vendor/leaflet/leaflet.css má
     14 806 B a na stránce pozemku se z něj při načtení použije 0 B.
     Mapa je dole pod cenou, popisem a vybavením a staví se, teprve až
     je na dohled. Ten soubor přesto blokoval první vykreslení na
     2 055 stránkách. Teď jde dolů až s knihovnou. */
  const jeStyl = () => zadosti.some((u) => /\/vendor\/leaflet\/leaflet\.css/.test(u));
  pravda('stylopis mapy se při načtení NESTAHUJE (blokoval vykreslení, a použilo se z něj 0 B)',
    !jeStyl(), 'leaflet.css se stáhl, i když mapa není na dohled');
  pravda('a o samotnou knihovnu se taky nežádalo',
    !jeLeaflet(), 'leaflet.js se stáhl, i když mapa není na dohled');
  const mapaPredtim = await p.evaluate(() => !!window.PK_PZ_MAPA);
  pravda('a mapa ještě nestojí', !mapaPredtim, 'mapa vznikla bez knihovny');

  await p.locator('#pzm').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => !!window.PK_PZ_MAPA, null, { timeout: 15000 }).catch(() => {});
  pravda('po sjetí k mapě se knihovna stáhne', jeLeaflet(),
    'leaflet.js se nestáhl ani po sjetí — mapa by zůstala nehybným snímkem');
  pravda('a stylopis s ní', jeStyl(), 'leaflet.css se nestáhl — mapa by byla bez stylu');
  /* POŘADÍ ROZHODUJE. Leaflet si po startu měří rozměry dlaždic; kdyby
     styl dorazil až po knihovně, byly by chvíli posunuté. Proto se na
     něj čeká a teprve pak se vkládá skript. */
  const poradi = (vzor) => zadosti.findIndex((u) => vzor.test(u));
  pravda('a žádost o styl jde dřív než o knihovnu',
    poradi(/leaflet\.css/) >= 0 && poradi(/leaflet\.css/) < poradi(/leaflet\.js/),
    `styl ${poradi(/leaflet\.css/)}, knihovna ${poradi(/leaflet\.js/)}`);
  /* POŘADÍ ŽÁDOSTÍ NESTAČÍ — a zjistilo se to sabotáží. Když se čekání
     na styl odebere (l.onload → rovnou knihovna()), žádosti odejdou
     pořád ve stejném pořadí a kontrola výš projde. Co se doopravdy
     zkazí, je jiná věc: skript se mezitím stáhne a Leaflet si změří
     rozměry kontejneru, který ještě nemá styl — dlaždice pak chvíli
     sedí posunuté. Měří se proto stav V OKAMŽIKU, kdy mapa vzniká:
     setter na window.PK_PZ_MAPA si zapíše, jestli už byl stylopis
     mapy mezi načtenými. */
  const stylBylPriStavbe = await p.evaluate(() => window.__stylPriStavbe);
  pravda('a než se mapa postaví, je styl už načtený (ne jen vyžádaný)',
    stylBylPriStavbe === true, `při stavbě mapy: ${stylBylPriStavbe}`);
  const mapaPotom = await p.evaluate(() => !!(window.PK_PZ_MAPA && window.PK_PZ_MAPA.getSize));
  pravda('a mapa se postaví', mapaPotom, 'window.PK_PZ_MAPA nevznikla');
  pravda('bez chyby v konzoli', chybyJs.length === 0, chybyJs.slice(0, 2).join(' | '));
  await ctx.close();
} finally {
  await prohlizec.close();
}
hotovo();
