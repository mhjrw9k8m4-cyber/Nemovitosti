// Test: web si pamatuje, kde jste skončili — bez účtu, jen v prohlížeči.
//
// Spuštění: node scripts/test-pamet.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// Tři věci, všechny postavené na localStorage:
//   · „Nové od minulé návštěvy" — co přibylo od posledně,
//   · skryté pozemky („tenhle mě nezajímá"),
//   · poslední nastavení filtrů jako výchozí,
//   · a hlídání okolí vlastního pozemku („moje místo").
//
// Nejzrádnější je ta první. Datum návštěvy se musí zapsat AŽ PO vykreslení;
// kdyby se zapsalo při startu, člověk by si všechno odškrtl za viděné dřív,
// než to stihl uvidět, a odznak „Nové" by se nikdy neukázal. Test proto
// nejdřív projde stránku s uloženým dřívějším datem a teprve pak kontroluje,
// že se datum posunulo.
//
// Data se podstrkují, aby šlo přesně říct, co je nové a co ne.
/* SERVISNÍ PRACOVNÍK VYPNUTÝ: sw.js volá `skipWaiting()`
   i `clients.claim()`, takže převezme i právě načtenou stránku
   a od té chvíle obsluhuje `config.js` i `data/*.json` sám —
   jeho dotazy přes `ctx.route` NEJDOU a podstrčené soubory
   přestanou platit. (Viz CLAUDE.md, oddíl o testech.) */
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire as pkRequire } from 'node:module';
/* JAKÝM SLOVEM WEB POČÍTÁ — ODVOZENO Z DAT, NE OPSANÉ. Dokud jsou
   v datech samé pozemky, stojí v hlášce „8 pozemků"; jak přijde první
   byt, musí tam být „8 nemovitostí". Vzorek tu byl napevno a 5. 11.
   by spadl na tom, že web má pravdu. Rozhodnutí se proto bere ze
   stejného modulu, jaký ho dělá na webu (js/kategorie.js), a zůstává
   ostré: až budou v datech zase jen pozemky, bude vyžadovat „pozem". */
const PKKAT = pkRequire(import.meta.url)(new URL('../js/kategorie.js', import.meta.url).pathname);
const NAB_VSE = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities || [];
const SLOVO = PKKAT.vsePozemkove(PKKAT.klicePodleDat(NAB_VSE)) ? 'pozem' : 'nemovitost';

import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { naSeznam } from './zkouska-pohled.mjs';
/* ČEKÁ SE NA STAV, NE NA HODINKY — viz scripts/zkouska-pripraveno.mjs. */
import { pripravenoVypis, pripravenoKdyz, vykresleniPo } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Paměť prohlížeče', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

// Tři „staré" a dva „nové" pozemky. Minulou návštěvu nastavíme na 2026-09-10.
const MINULE = '2026-09-10';
function pozemek(i, kdy) {
  return { place: 'Obec ' + i, okres: 'Kolín', type: 'sale', parcel: String(i),
    druh: 'orná půda', area: 3000 + i * 100, price: 150000 + i * 100000,
    extra: 'inzerát', lat: 50.02 + i * 0.01, lng: 15.2 + i * 0.01,
    url: 'https://example.invalid/' + i, first_seen: kdy };
}
const STARE = [1, 2, 3].map((i) => pozemek(i, '2026-09-01'));
const NOVE = [4, 5].map((i) => pozemek(i, '2026-09-18'));
/* Sada se za běhu MĚNÍ — oddíl 6 simuluje další dávku robota, která
   přijde, když už člověk dnes na webu byl. Proto let a funkce, ne hotový
   řetězec: route níž si ji vyžádá při každém načtení. */
let SADA = [...STARE, ...NOVE];
const podstrcena = () => JSON.stringify({ updated: '2026-09-20', source: 'test', opportunities: SADA });

const PRAZDNA_DLAZDICE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64');
const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
// Pořadí je důležité: Playwright bere POSLEDNÍ shodu, takže obecné pravidlo první.
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
  if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA_DLAZDICE });
  return LEAFLET ? r.abort() : r.continue();
});
await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
  body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
await ctx.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
  contentType: 'application/json', body: podstrcena() }));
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

// „Minulou návštěvu" nastavíme ručně a stránku načteme znovu. Přes
// addInitScript to nejde: ten se pouští při KAŽDÉM načtení, takže by se
// datum pořád vracelo zpátky a druhá návštěva by se nikdy nenasimulovala.
await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
/* POČKAT, AŽ SI STRÁNKA ZAPÍŠE SVOJE DATUM, A TEPRVE PAK HO PŘEPSAT.
   Dřív tu stálo čekání 1 500 ms, jenže web si datum návštěvy ukládá
   1 200 ms po spuštění skriptu — mezi tím zbývalo 300 ms. Když byl
   stroj vytížený (celá dávka prohlížečových zkoušek za sebou), zápis
   webu dorazil až PO tom našem a přepsal ho dneškem; druhá návštěva
   se pak nenasimulovala a tři kontroly spadly. Samotná zkouška přitom
   procházela, takže to vypadalo jako vada webu.
   Čeká se proto na skutečnost, ne na hodinky. */
await p.waitForFunction(() => {
  try { return !!localStorage.getItem('pk_navsteva_v1'); } catch (e) { return false; }
}, null, { timeout: 15000 });
await p.evaluate((d) => { try { localStorage.setItem('pk_navsteva_v1', JSON.stringify(d)); } catch (e) {} }, MINULE);
await p.reload({ waitUntil: 'domcontentloaded' });
/* Žádné 4 200 ms: naSeznam() pod tím si na vykreslený výpis počká sám
   (čeká na `#opp-list .opp-item`), takže to čekání bylo dvakrát totéž —
   jen hodinami. */
await pripravenoVypis(p);
/* Pohled se žádá jménem, ať je výchozí kterýkoli (za dva dny se obrátil
   dvakrát). Stačí to jednou: volba se pamatuje na dobu návštěvy
   (sessionStorage), takže přežije i ta načtení stránky níž. */
await naSeznam(p);

// --- 1) „Nové od minulé návštěvy" ------------------------------------
const stav = await p.evaluate(() => {
  const polozky = [...document.querySelectorAll('.opp-item')];
  return {
    celkem: polozky.length,
    sNovym: polozky.filter((e) => e.querySelector('.opp-nove')).map((e) => (e.querySelector('.opp-place') || {}).textContent),
    hlavicka: (document.querySelector('.mc-nove') || {}).textContent || '',
  };
});
pravda('seznam se vykreslil z podstrčených dat', stav.celkem === 5, `položek ${stav.celkem}`);
pravda('odznak „Nové" mají právě dva pozemky přibylé od minule',
  stav.sNovym.length === 2, `označené: ${JSON.stringify(stav.sNovym)}`);
pravda('označené jsou ty správné', stav.sNovym.join(',') === 'Obec 4,Obec 5' || stav.sNovym.join(',') === 'Obec 5,Obec 4',
  JSON.stringify(stav.sNovym));
pravda('v hlavičce seznamu je, kolik jich přibylo', /2\s+nov/.test(stav.hlavicka), `hlavička: „${stav.hlavicka}"`);

// --- 2) Datum návštěvy se posune, ale až po vykreslení ----------------
// Původně jsem tu četl úložiště hned po načtení a čekal staré datum. To bylo
// špatně položené: stránka potřebuje přes čtyři vteřiny na data, takže zápis
// (1,2 s po startu) je dávno hotový. Že se datum nepoužilo předčasně, dokazují
// odznaky výš — porovnává se s hodnotou načtenou při startu.
// Tohle je silnější kontrola: po obnovení stránky už nesmí být nové NIC.
await p.waitForTimeout(1800);
const potom = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('pk_navsteva_v1')); } catch (e) { return null; } });
pravda('datum návštěvy se posunulo na dnešek', !!potom && potom > MINULE,
  `v úložišti je ${potom}`);

// --- 3) Skrytí pozemku ------------------------------------------------
/* Skrývá se KONKRÉTNÍ pozemek, ne „ten poslední v seznamu".
   Pořadí výpisu je totiž schválně zamíchané pro každou relaci zvlášť
   (js/poradi.js, prihozeniSeance() losuje a ukládá do sessionStorage),
   takže „poslední" je pokaždé někdo jiný. Když na konci skončil ten
   nejlevnější — a to je při pěti pozemcích čirá náhoda — skryl se
   jediný pozemek, který projde cenovým filtrem, a kontrola o kus níž
   pak hlásila nulu. Test selhával přibližně každý druhý běh a vypadalo
   to jako chyba webu; přitom web dělal přesně to, co má.
   „Obec 5" je nejdražší (650 000), takže cenovému filtru „do 250 000"
   nepřekáží ani omylem. */
const skryto = await p.evaluate(() => {
  const vse = [...document.querySelectorAll('.opp-item')];
  const li = vse.find((x) => /Obec 5(\D|$)/.test(x.textContent));
  if (!li) return { chyba: 'karta „Obec 5" v seznamu není', v: vse.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)) };
  const b = li.querySelector('.opp-skryt');
  if (!b) return { chyba: 'karta nemá tlačítko .opp-skryt', v: li.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) };
  b.click();
  return { ok: true };
});
pravda('našel se pozemek, který se má skrýt', skryto && skryto.ok === true,
  JSON.stringify(skryto));
await p.waitForTimeout(500);
const poSkryti = await p.evaluate(() => ({
  celkem: document.querySelectorAll('.opp-item').length,
  tlacitko: (document.getElementById('mc-skryte') || {}).textContent || '',
  ulozeno: (() => { try { return JSON.parse(localStorage.getItem('pk_skryte_v1')) || []; } catch (e) { return []; } })(),
}));
pravda('skrytý pozemek zmizel ze seznamu', poSkryti.celkem === 4, `zůstalo ${poSkryti.celkem}`);
pravda('skrytí se uložilo do prohlížeče', poSkryti.ulozeno.length === 1, JSON.stringify(poSkryti.ulozeno));
pravda('v hlavičce přibylo tlačítko „Zobrazit skryté"', /Zobrazit skryté \(1\)/.test(poSkryti.tlacitko),
  `tlačítko: „${poSkryti.tlacitko}"`);

/* --- 3b) VRÁCENÍ MUSÍ BÝT TAM, KDE SE TO STALO -----------------------
   Stížnost od člověka, který web používá: „klikám na pozemky a skrývají
   se mi a nevím proč, a nejdou dát pryč." Vrátit skrytí šlo jedině
   tlačítkem „Zobrazit skryté (1)" v hlavičce výpisu — a to je při
   skrývání uprostřed seznamu mimo obrazovku (naměřeno na mobilu
   390×844: leželo na y=692, zatímco klepnutí bylo u y=835). Člověk se
   o něm tedy nedozvěděl a skrytí pro něj bylo nevratné.
   Hláška po skrytí proto nese tlačítko „Vrátit". */
const hlaska = await p.evaluate(() => {
  const t = document.getElementById('toast');
  if (!t) return { chyba: 'na stránce není #toast' };
  const akce = t.querySelector('.toast-akce');
  const r = akce ? akce.getBoundingClientRect() : null;
  return { videt: !t.hasAttribute('hidden') && getComputedStyle(t).opacity !== '0',
    text: t.textContent.replace(/\s+/g, ' ').trim(),
    akce: akce ? akce.textContent.trim() : null,
    vyska: r ? Math.round(r.height) : 0,
    /* Běžná hláška má pointer-events:none, aby nepřekážela. Tlačítko,
       na které nejde klepnout, je ale horší než žádné — a vypadalo by
       přitom správně. */
    udalosti: akce ? getComputedStyle(t).pointerEvents : null };
});
pravda('po skrytí se ukáže hláška, že se pozemek skryl',
  hlaska.videt === true && /skryt/i.test(hlaska.text || ''), JSON.stringify(hlaska));
pravda('a nabídne v ní „Vrátit"', hlaska.akce === 'Vrátit', `v hlášce je „${hlaska.akce}"`);
pravda('a na to tlačítko se dá klepnout prstem (44 px)', hlaska.vyska >= 44,
  `vysoké ${hlaska.vyska} px`);
pravda('a hláška kvůli němu propouští klepnutí', hlaska.udalosti === 'auto',
  `pointer-events: ${hlaska.udalosti}`);

await p.evaluate(() => document.querySelector('.toast-akce').click());
await p.waitForTimeout(400);
const poVraceni = await p.evaluate(() => ({
  celkem: document.querySelectorAll('.opp-item').length,
  ulozeno: (() => { try { return (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length; } catch (e) { return -1; } })(),
}));
pravda('„Vrátit" vrátí pozemek do výpisu', poVraceni.celkem === 5 && poVraceni.ulozeno === 0,
  `karet ${poVraceni.celkem}, skrytých ${poVraceni.ulozeno}`);

/* ZASTARALÁ HLÁŠKA NESMÍ SKRÝT PODRUHÉ. Hláška žije šest sekund a za tu
   dobu se stav může změnit jinde — třeba tlačítkem „Zobrazit skryté".
   Kdyby „Vrátit" jen PŘEPÍNALO (a tak to napsané bylo), udělalo by pak
   pravý opak toho, co na něm stojí: pozemek, který už ve výpisu je, by
   znovu skrylo. Projde se tedy celá ta cesta: skrýt, vrátit jinudy,
   a teprve pak klepnout na staré „Vrátit". */
/* Jedno místo pro „najdi kartu podle jména obce a klepni na tlačítko".
   Vrací, co se opravdu stalo, ať se dá o tom napsat věta. */
async function klepniNaKartu(obec, tlacitko) {
  const v = await p.evaluate(([o, t]) => {
    const vse = [...document.querySelectorAll('.opp-item')];
    const li = vse.find((x) => new RegExp(o + '(\\D|$)').test(x.textContent));
    if (!li) return { ok: false, duvod: 'karta není ve výpisu',
      jsou: vse.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 30)) };
    const b = li.querySelector(t);
    if (!b) return { ok: false, duvod: 'karta je, ale tlačítko ' + t + ' na ní není' };
    b.click();
    return { ok: true };
  }, [obec, tlacitko]);
  pravda(`na kartě „${obec}" jde klepnout na ${tlacitko}`, v.ok === true,
    `${v.duvod || ''}${v.jsou ? ' — ve výpisu je: ' + v.jsou.join(' / ') : ''}`);
  return v.ok;
}

/* Karta se hledá přes klepni(), ne přímo: když ve výpisu není, musí
   z toho být čitelná věta, ne výjimka. Chybějící karta tu totiž NENÍ
   podivnost zkoušky — je to příznak vady o krok dřív (přesně tak se
   projevilo rozbité „Vrátit") a vyhozená TypeError ten příznak
   schová: všech čtrnáct kontrol, které do té chvíle proběhly, se
   nevypíše a v CI zbyde jen „Cannot read properties of undefined". */
await klepniNaKartu('Obec 5', '.opp-skryt');
await p.waitForTimeout(400);
const znovuSkryto = await p.evaluate(() => ({
  ulozeno: (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length,
  akce: !!document.querySelector('.toast-akce'),
}));
pravda('druhé skrytí zabralo a hláška s „Vrátit" je zpátky',
  znovuSkryto.ulozeno === 1 && znovuSkryto.akce, JSON.stringify(znovuSkryto));
await p.evaluate(() => document.getElementById('mc-skryte').click());
await p.waitForTimeout(400);
await p.evaluate(() => {
  const li = document.querySelector('.opp-item.je-skryty');
  if (li) li.querySelector('.opp-skryt').click();
});
await p.waitForTimeout(400);
const jinudy = await p.evaluate(() => (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length);
pravda('pozemek se dá vrátit i tlačítkem v hlavičce (předpoklad pro kontrolu níž)',
  jinudy === 0, `skrytých ${jinudy}`);
const pozdni = await p.evaluate(() => {
  const a = document.querySelector('.toast-akce');
  if (!a) return { chyba: 'staré „Vrátit" už v hlášce není — nebylo co zkoušet' };
  a.click();
  return { ok: true };
});
await p.waitForTimeout(400);
const poPozdnim = await p.evaluate(() => (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length);
pravda('klepnutí na už zastaralé „Vrátit" pozemek NESKRYJE',
  pozdni.ok === true && poPozdnim === 0, `${JSON.stringify(pozdni)}, skrytých ${poPozdnim}`);

/* Zbytek zkoušky pokračuje ze stejného stavu jako dřív: jeden pozemek
   skrytý a „Zobrazit skryté" vypnuté. */
/* SKRÝVÁ SE ZNOVU „OBEC 5", NE „ta první v seznamu". Pořadí výpisu je
   losované (js/poradi.js) a oddíl 4 níž filtruje cenou do 250 000, kterou
   splňuje jedině „Obec 1". Kdyby se omylem skryla ta, zbyl by po filtru
   prázdný výpis a kontrola by hlásila vadu webu, který se chová správně.
   Přesně tahle past tu už jednou byla, viz poznámka u prvního skrytí. */
/* Karta se hledá přes klepni(), ne přímo: když ve výpisu není, musí
   z toho být čitelná věta, ne výjimka. Chybějící karta tu totiž NENÍ
   podivnost zkoušky — je to příznak vady o krok dřív (přesně tak se
   projevilo rozbité „Vrátit") a vyhozená TypeError ten příznak
   schová: všech čtrnáct kontrol, které do té chvíle proběhly, se
   nevypíše a v CI zbyde jen „Cannot read properties of undefined". */
await klepniNaKartu('Obec 5', '.opp-skryt');
await p.waitForTimeout(400);
await p.evaluate(() => document.getElementById('mc-skryte').click());
await p.waitForTimeout(400);
const zpet = await p.evaluate(() => ({
  celkem: document.querySelectorAll('.opp-item').length,
  ulozeno: (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length,
}));
pravda('po té zacházce je stav zpátky: jeden skrytý, výpis bez něj',
  zpet.celkem === 4 && zpet.ulozeno === 1, JSON.stringify(zpet));

await p.evaluate(() => document.getElementById('mc-skryte').click());
await p.waitForTimeout(500);
const poZobrazeni = await p.evaluate(() => ({
  celkem: document.querySelectorAll('.opp-item').length,
  ztlumene: document.querySelectorAll('.opp-item.je-skryty').length,
}));
pravda('„Zobrazit skryté" ho vrátí do seznamu', poZobrazeni.celkem === 5, `položek ${poZobrazeni.celkem}`);
pravda('vrácený skrytý pozemek je ztlumený', poZobrazeni.ztlumene === 1, `ztlumených ${poZobrazeni.ztlumene}`);

// --- 4) Filtr přežije obnovení stránky --------------------------------
await vykresleniPo(p, () => p.evaluate(() => {
  const el = document.getElementById('map-cena');
  // Pozor: je to <select> s pevnými volbami. Hodnota, která mezi nimi není,
  // se tiše zahodí — proto 250000, ne kulatých 200000.
  if (el) { el.value = '250000'; el.dispatchEvent(new Event('change', { bubbles: true })); }
}));
const predObnovou = await p.evaluate(() => document.querySelectorAll('.opp-item').length);
await p.reload({ waitUntil: 'domcontentloaded' });
/* Čeká se na VÝSLEDEK, ne na hodiny — pevné čekání je vždycky jen sázka
   na to, že se stroj nezadrhne.
   Poznámka pro pořádek: NEBYLA to příčina toho, proč tenhle test padal.
   Zpočátku to tak vypadalo (padal v sadě, sám procházel) a čekání se
   kvůli tomu předělalo. Skutečná příčina byla jinde a je popsaná
   u skrývání pozemku výš: losované pořadí výpisu. Čekání na podmínku
   je i tak lepší než na hodiny, tak zůstává. */
await p.waitForFunction(
  () => document.querySelectorAll('.opp-item').length > 0
    || document.querySelector('#opp-list .map-count'),
  { timeout: 20000 },
).catch(() => {});
await p.waitForTimeout(400);
const poObnove = await p.evaluate(() => ({
  polozek: document.querySelectorAll('.opp-item').length,
  cena: (document.getElementById('map-cena') || {}).value,
}));
pravda('nastavená cena se po obnovení sama vrátila', poObnove.cena === '250000',
  `v poli je „${poObnove.cena}"`);
/* Pod 250 000 je z fixtury jediný pozemek („Obec 1"), a ten skrytý
   není — takže po obnovení musí zůstat přesně tak, jak byl. */
pravda('a seznam je podle ní opravdu filtrovaný',
  poObnove.polozek === predObnovou && poObnove.polozek > 0 && poObnove.polozek < 5,
  `před obnovou ${predObnovou}, po obnově ${poObnove.polozek}`);
pravda('skrytý pozemek zůstal skrytý i po obnovení',
  (await p.evaluate(() => (JSON.parse(localStorage.getItem('pk_skryte_v1')) || []).length)) === 1);

const novychPoObnove = await p.evaluate(() => document.querySelectorAll('.opp-nove').length);
pravda('po druhé návštěvě už není nové nic', novychPoObnove === 0,
  `pořád označeno ${novychPoObnove} — datum návštěvy se nejspíš neuložilo`);

// --- 5) Hlídání okolí vlastního pozemku ------------------------------
// „Kdo má dům, zajímá ho sousední pozemek." Místo se uloží v prohlížeči
// a při návratu musí web říct, co u něj od minule přibylo.
// Obec 1 leží na 50.03/15.21, Obec 5 na 50.07/15.25 — mezi nimi je asi
// 5,3 km. S okruhem 2 km se tedy do okolí Obce 1 vejde jen ona sama,
// s okruhem 20 km všechno.
await p.evaluate(() => {
  try {
    localStorage.setItem('pk_misto_v1', JSON.stringify({ lat: 50.03, lng: 15.21, km: 20, nazev: 'Obec 1' }));
    localStorage.setItem('pk_navsteva_v1', JSON.stringify('2026-09-10'));
    localStorage.removeItem('pk_skryte_v1');
    localStorage.removeItem('pk_filtr_v1');
    /* A ADRESU TAKY — od zavedení sdílených odkazů (js/odkaz.js) leží
       výřez mapy i zapnuté filtry v hashi, ne v úložišti. „Vyčistit
       localStorage" proto samo o sobě čistý stav nedá: reload by si
       filtr z adresy přinesl zpátky. Změřeno: po klepnutí na „Dražba"
       je v adrese „#…&t=drazba" a přežije to i vymazání úložiště. */
    history.replaceState(null, '', location.pathname);
  } catch (e) {}
});
await p.reload({ waitUntil: 'domcontentloaded' });
/* CO OD MINULE PŘIBYLO SE UŽ NEHLÁSÍ ZE ZAPAMATOVANÉHO MÍSTA (2. 11.).
   Tady stávaly dvě kontroly hlášky „u vašeho místa přibyly 2 pozemky"
   s tlačítkem „Ukázat". Zrušila je §313, a to na majitelův příkaz:
   „web mi píše, ve vašem okolí se objevily 3 nové pozemky, ale nechápu,
   jak se to web dozvěděl, když tam nemám nastavené hlídání ani nic
   takového — ať to ukazuje jen lidem, co si to nastaví v nastavení."
   Měl pravdu: do zapamatovaného místa vedla jediná funkce a ta ho
   zapisovala z pěti míst, mezi nimi obyčejné klepnutí do mapy a poloha
   podle IP. Stačilo jednou klepnout a web se na další návštěvě tvářil,
   že si člověk něco nastavil. Hláška se teď bere jen z hlídání na účtu
   (hlidaniHlaska, hlídá scripts/test-hlaska-hlidani.mjs).
   ZAPAMATOVANÉ MÍSTO ZŮSTÁVÁ a zbytek téhle sekce ho měří dál — jen už
   z něj neplyne žádné oznámení. Tahle kontrola proto nemizí, ale
   obrací se: s místem v prohlížeči a BEZ hlídání na účtu se hláška
   „přibylo" nesmí objevit. Čeká se celou dobu, kterou měla k dispozici
   dřív, aby „nestihla se" neprošlo jako „neukázala se". */
await pripravenoVypis(p);
await p.waitForTimeout(3000);
const novinky = await p.evaluate(() => {
  const t = document.getElementById('toast');
  return {
    text: (t && !t.hasAttribute('hidden') && t.textContent) || '',
    tabule: !!document.getElementById('misto-pruh'),
  };
});
pravda('ze zapamatovaného místa se žádné „přibylo" nehlásí (§313)',
  !/přiby/.test(novinky.text), `hláška: „${novinky.text.trim()}"`);
pravda('a žádná tabule nad výpisem nezůstala', novinky.tabule === false,
  'proužek #misto-pruh je zpátky');

/* Okolí se zapíná tam, kde se vybírá místo — dřív to umělo i tlačítko
   „Ukázat" v té zrušené hlášce. Zapnutí na uložených 20 km je zároveň
   výchozí stav pro srovnání s 2 km níž. */
await p.evaluate(() => document.getElementById('map-near').click());
await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(600);
await p.check('input[name="vm-km"][value="20"]').catch(() => {});
await p.waitForTimeout(400);
await p.evaluate(() => document.getElementById('vm-ok').click());
await pripravenoKdyz(p, () => !!document.querySelector('#ms-chipy .msch[data-okoli]'), null, 10000);
const poUkazat = await p.evaluate(() => {
  const b = document.querySelector('#ms-chipy .msch[data-okoli]');
  return { odznak: b ? b.textContent.trim() : null,
    polozek: document.querySelectorAll('.opp-item').length };
});
pravda('po zapnutí okolí zbyl jediný odznak s místem', !!poUkazat.odznak, 'odznak okolí chybí');
pravda('a je na něm uložený okruh', /20[\s ]km/.test(poUkazat.odznak || ''),
  `odznak říká „${poUkazat.odznak}"`);

/* Zmenšením okruhu musí seznam zhubnout — Obec 4 i 5 jsou dál než 2 km.
   Okruh se nastavuje tam, kde se vybírá místo; rozbalovací seznam
   v tabuli byl druhý ovladač na touž práci. */
await p.evaluate(() => document.getElementById('map-near').click());
await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(600);
await p.check('input[name="vm-km"][value="2"]').catch(() => {});
await p.waitForTimeout(400);
await p.evaluate(() => document.getElementById('vm-ok').click());
await pripravenoKdyz(p, () => {
  const b = document.querySelector('#ms-chipy .msch[data-okoli]');
  return !!b && /2[\s\u00a0]km/.test(b.textContent || '');
}, null, 10000);
const uzsi = await p.evaluate(() => ({
  odznak: (document.querySelector('#ms-chipy .msch[data-okoli]') || {}).textContent || '',
  polozek: document.querySelectorAll('.opp-item').length,
  ulozeno: (() => { try { return JSON.parse(localStorage.getItem('pk_misto_v1')); } catch (e) { return null; } })(),
}));
pravda('po zúžení okruhu na 2 km zbyde míň nabídek', uzsi.polozek < poUkazat.polozek,
  `do 20 km ${poUkazat.polozek}, do 2 km ${uzsi.polozek}`);
pravda('a odznak to říká', /2[\s\u00a0]km/.test(uzsi.odznak), `odznak říká „${uzsi.odznak.trim()}"`);
pravda('nový okruh se uložil', uzsi.ulozeno && uzsi.ulozeno.km === 2, JSON.stringify(uzsi.ulozeno));

// Na kartách musí být vzdálenost od místa, i když se neřadí podle okolí.
const kmNaKartach = await p.evaluate(() => document.querySelectorAll('.opp-item .opp-km').length);
pravda('karty ukazují vzdálenost od uloženého místa', kmNaKartach > 0,
  'ani jedna karta nemá vzdálenost');

/* Zrušení: jediný křížek na odznaku. Dřív to byla dvě tlačítka v tabuli
   („Zobrazit celou ČR" a „Zrušit místo"); bez ní by po tom prvním zbyl
   stav, který není nikde vidět — místo uložené, okolí vypnuté, na
   obrazovce nic. Křížek proto dělá obojí. */
const krizVidet = await p.evaluate(() => {
  const x = document.querySelector('#ms-chipy .msch[data-okoli] .msch-x svg');
  return x ? Math.round(x.getBoundingClientRect().width) : 0;
});
pravda('na odznaku je VIDĚT křížek', krizVidet >= 12,
  `křížek má ${krizVidet} px — `
  + '`.ik` nastavuje tah, ne rozměr, a bez vlastního rozměru je 0 × 0');
await p.evaluate(() => {
  const b = document.querySelector('#ms-chipy .msch[data-okoli]');
  if (b) b.click();
});
await p.waitForTimeout(400);
const poZruseni = await p.evaluate(() => {
  const b = document.getElementById('map-near');
  return {
    jdeVybratZnovu: !!b && !b.hidden && b.getClientRects().length > 0,
    ulozeno: localStorage.getItem('pk_misto_v1'),
    km: document.querySelectorAll('.opp-item .opp-km').length,
  };
});
/* Po zrušení musí zůstat cesta, jak vybrat místo znovu. Kdyby nezůstala,
   šlo by hlídání zapnout jen přes GPS — a kdo polohu nepovolí, o funkci
   se nikdy nedozví. To je pořád totéž pravidlo jako dřív.
   Změnilo se JEN kde ta cesta je: nejdřív pozvánka s vlastním tlačítkem,
   pak dvě tlačítka vedle sebe, pak tlačítko a odkaz — a dneska jediné
   tlačítko „Pozemky v okolí" (#map-near), které rovnou otevře mapu. */
pravda('po zrušení jde místo vybrat znovu', poZruseni.jdeVybratZnovu === true,
  'tlačítko „Pozemky v okolí" v hlavním ovládání chybí — bez něj zbývá jen GPS');
pravda('místo se smazalo i z prohlížeče', poZruseni.ulozeno === null, `v úložišti zůstalo ${poZruseni.ulozeno}`);
pravda('vzdálenosti z karet zmizí taky', poZruseni.km === 0, `zůstalo ${poZruseni.km}`);

// --- 6) Místo jde určit na mapě (bez GPS) -----------------------------
// Tohle je jediná cesta pro člověka, který polohu nepovolí. Dřív to bylo
// jedno jediné klepnutí do hlavní mapy: kdo klepl vedle, měl hotovo a
// nedalo se couvnout. Teď se otevře vlastní mapa přes celou obrazovku.
await p.evaluate(() => document.getElementById('map-near').click());
await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(900);
const vyber = await p.evaluate(() => {
  const mapa = document.getElementById('vm-mapa');
  const r = mapa ? mapa.getBoundingClientRect() : null;
  return {
    otevreno: !!document.querySelector('.vm-ov'),
    mapa: !!r && r.height > 200,
    hledani: !!document.getElementById('vm-hledat') || !!document.getElementById('vm-kraj'),
    pocet: (document.getElementById('vm-pocet') || {}).textContent || '',
  };
});
pravda('tlačítko „Pozemky v okolí" otevře mapu výběru', vyber.otevreno && vyber.mapa,
  `otevřeno=${vyber.otevreno}, mapa=${vyber.mapa}`);
/* Výběr místa je JEN mapa — místo se ukazuje klepnutím. Psaní obce ani
   seznam krajů v něm nesmí být: psát obec byla ta slepá ulička, kvůli
   které se celý výběr předělával. */
pravda('a není v ní žádné psaní obce ani seznam krajů', vyber.hledani === false,
  'hledání je zpátky v panelu');
/* Hned po otevření musí být pod mapou něco, co dává smysl: buď počet
   pozemků v okruhu, nebo — když je mapa oddálená na celou republiku a
   okruh by byl puntík o pár pixelech — co udělat nejdřív. Prázdno ne.
   Tím „nejdřív" už není vybrat kraj ani najít obec (to z panelu zmizelo),
   ale klepnout do mapy. */
/* POKYN SE HLEDÁ PODLE SMYSLU, NE PODLE JEDNOHO SLOVESA. Stálo tu
   jen /klepnut/, takže když panel začal říkat „Ukažte místo na mapě.",
   zkouška hlásila prázdno tam, kde stál správný pokyn (22. 12.).
   Hlídá se to, o co jde: buď počet v okruhu, nebo výzva, ať člověk
   místo ukáže. */
const POKYN = /klepn|ukažte|vyberte|zvolte|označte/i;
pravda('rovnou říká, co je v okruhu, nebo co udělat nejdřív',
  new RegExp('\\d+ ' + SLOVO).test(vyber.pocet) || POKYN.test(vyber.pocet),
  vyber.pocet || '(prázdno)');

/* Výběr se potvrdí tam, kde mapa stojí; okruh se roztáhne tak, aby v něm
   vymyšlená data vůbec byla. (Hledání obce a přepínání krajů prověřuje
   scripts/test-okoli.mjs na skutečných datech — tady jsou obce vymyšlené
   a hledání by nemělo co najít.) */
/* Nejdřív se MÍSTO UKÁŽE — klepnutím do mapy, přesně jak to dělá člověk.
   Bez toho potvrdit nejde a je to tak správně: kdo jen otevře výběr a
   zmáčkne tlačítko, uložil by si okolí náhodného bodu uprostřed
   republiky a nevěděl proč. */
{
  const bbMapa = await p.locator('#vm-mapa').boundingBox();
  await p.mouse.click(Math.round(bbMapa.x + bbMapa.width / 2), Math.round(bbMapa.y + bbMapa.height / 2));
  await p.waitForTimeout(1300);
  const lzePotvrdit = await p.evaluate(() => !document.getElementById('vm-ok').disabled);
  pravda('po klepnutí do mapy už jde výběr potvrdit', lzePotvrdit,
    'tlačítko zůstalo zakázané, i když místo je ukázané');
}
// Okruh je řada přepínačů, ne rozbalovací seznam — všechny možnosti
// musí být vidět naráz, jinak se o velikosti okolí nikdo nedozví.
await p.check('input[name="vm-km"][value="50"]');
await p.waitForTimeout(1500);
const slib = await p.evaluate(() => (document.getElementById('vm-pocet') || {}).textContent || '');
pravda('výběr slibuje konkrétní počet pozemků', (parseInt(slib, 10) || 0) > 0, slib);
await p.evaluate(() => document.getElementById('vm-ok').click());
await p.waitForTimeout(2500);
const poVyberu = await p.evaluate(() => ({
  otevreno: !!document.querySelector('.vm-ov'),
  ulozeno: (() => { try { return JSON.parse(localStorage.getItem('pk_misto_v1')); } catch (e) { return null; } })(),
  odznak: (document.querySelector('#ms-chipy .msch[data-okoli]') || {}).textContent || '',
  km: document.querySelectorAll('.opp-item .opp-km').length,
  jdeZmenit: !!document.getElementById('map-near'),
}));
pravda('potvrzení výběru místo uloží', !!(poVyberu.ulozeno && isFinite(poVyberu.ulozeno.lat)),
  JSON.stringify(poVyberu.ulozeno));
pravda('výběr se přitom zavře', poVyberu.otevreno === false);
/* Po potvrzení výběru nezůstane tabule, ale jediný odznak s křížkem
   (29. 10.) — a ten musí nést, co se vlastně vybralo. */
pravda('po výběru zbyl odznak s místem a okruhem',
  /okolí/i.test(poVyberu.odznak) && /\d+[\s\u00a0]km/.test(poVyberu.odznak),
  `odznak říká „${poVyberu.odznak.trim()}"`);
pravda('a na kartách se zase objeví vzdálenost', poVyberu.km > 0, `karet se vzdáleností: ${poVyberu.km}`);
/* Výběr počítal jen z toho, co projde i zapnutými filtry — jinak sliboval
   „5 pozemků v okruhu" a seznam pod ním hlásil, že tam není nic. */
pravda('a slíbený počet se opravdu vypsal', poVyberu.km === (parseInt(slib, 10) || -1),
  `výběr sliboval „${slib.trim()}", v seznamu je ${poVyberu.km} karet`);
// Místo musí jít kdykoli změnit, jinak zbývá jen zrušit a začít od nuly
// — přesně to lidi na téhle funkci štvalo. Dřív na to bylo zvláštní
// tlačítko v tabuli; dnes otevře výběr znovu totéž „Pozemky v okolí".
pravda('a místo jde kdykoli změnit', poVyberu.jdeZmenit,
  'tlačítko „Pozemky v okolí" chybí, takže výběr nejde otevřít znovu');

/* --- 5) „NAPOSLEDY PROHLÉDNUTÉ" MUSÍ JÍT NAPLNIT ---------------------
 *
 * Pruh nad seznamem se neukázal NIKDY. Zapisovala do něj jediná funkce
 * (pushRecent) a tu volal jediný kdo: showDetail, panel nad mapou. A do
 * showDetail se dalo dostat jediným způsobem — klepnutím v tom pruhu.
 * Kruh bez vstupu. Klepnutí na tečku na mapě přitom dávno vede na vlastní
 * stránku pozemku, takže pruh zapisuje teprve ona (js/pozemek.js).
 *
 * Zkouší se to PŘES DVĚ STRÁNKY schválně: klíč si každá z nich počítá
 * sama (pkey v js/main.js, pkeyPlny v js/pozemek.js). Kdyby se ty dva
 * výpočty rozešly, pruh zůstane prázdný a nikde jinde to nekřikne.
 */
{
  const klic = (d) => [d.place, d.parcel, d.okres, d.lat.toFixed(3), d.lng.toFixed(3)].join('|');
  const dva = [STARE[0], STARE[1]];
  for (const d of dva) {
    await p.goto(`${BASE}/pozemek.html?p=${encodeURIComponent(klic(d))}&ll=${d.lat},${d.lng}`,
      { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(1200);
  }
  const zapsano = await p.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('pk_recent_v1') || '[]'); } catch (e) { return null; }
  });
  pravda('prohlédnuté pozemky se zapsaly do paměti prohlížeče',
    Array.isArray(zapsano) && zapsano.length === 2, JSON.stringify(zapsano));

  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4200);
  const pruh = await p.evaluate(() => {
    const el = document.getElementById('recent-strip');
    if (!el) return null;
    return { skryty: el.hidden, chipy: [...el.querySelectorAll('.rs-chip')].map((b) => b.textContent.trim()) };
  });
  pravda('pruh „Naposledy prohlédnuté" se na úvodní stránce objeví',
    !!pruh && pruh.skryty === false, JSON.stringify(pruh));
  pravda('a jsou v něm oba prohlédnuté pozemky (klíč obou stránek sedí)',
    !!pruh && pruh.chipy.length === 2 && pruh.chipy.every((t) => /Obec [12]/.test(t)),
    JSON.stringify(pruh && pruh.chipy));

  /* Klepnutí vede na vlastní stránku pozemku — jako tečka na mapě,
     „Nejvýhodnější" i „Podobné pozemky". Dřív jediné tohle místo
     otevíralo starý panel nad mapou, tedy chudší kopii té stránky. */
  if (pruh && pruh.chipy.length) {
    await p.evaluate(() => document.querySelector('#recent-strip .rs-chip').click());
    await p.waitForTimeout(1500);
    pravda('a klepnutí na něj vede na vlastní stránku pozemku',
      /pozemek\.html\?p=/.test(p.url()), p.url());
  }
}

// --- 6) Dávky téhož dne ------------------------------------------------
/* Datum návštěvy je DEN a first_seen je taky jen den — jenže robot přiváží
   nabídky čtyřikrát denně. Porovnání dnů proto zahazovalo všechno, co přišlo
   v den poslední návštěvy až po ní: pro takovou nabídku není „first_seen >
   minulaNavsteva" pravda dnes ani nikdy potom. Naměřeno v prohlížeči před
   opravou: ranní nabídka odznak „Nové" dostala, odpolední dávka téhož dne
   nedostala ani odpoledne, ani „zítra".
   Proto se tady pracuje se SKUTEČNÝM dneškem, ne s pevným datem z fixtury:
   web si návštěvu zapisuje na dnešní den a měřená situace je právě ta, kdy
   se den nabídky s dnem návštěvy ROVNÁ. */
const dn = new Date();
const DNES = dn.getFullYear() + '-' + String(dn.getMonth() + 1).padStart(2, '0') + '-' + String(dn.getDate()).padStart(2, '0');
async function novePodleWebu() {
  return p.evaluate(() => ({
    celkem: document.querySelectorAll('.opp-item').length,
    nove: [...document.querySelectorAll('.opp-item')].filter((e) => e.querySelector('.opp-nove'))
      .map((e) => (e.querySelector('.opp-place') || {}).textContent).sort(),
    hlavicka: (document.querySelector('.mc-nove') || {}).textContent || '',
  }));
}
/* Předchozí oddíl skončil klepnutím na kartu, tedy na stránce pozemku —
   p.reload() by obnovoval JI. Napoprvé to shodilo právě ten předpoklad
   níž a hlásilo „označené: []", jako by odznak nefungoval. Proto se sem
   vrací výslovně. */
await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
// Čistý stav: poslední návštěva dávno, žádné skryté, žádný filtr, žádné místo.
await p.evaluate((m) => {
  try {
    ['pk_skryte_v1', 'pk_filtr_v1', 'pk_misto_v1', 'pk_videno_den_v1'].forEach((k) => localStorage.removeItem(k));
    /* Viz výš: stav mapy a filtry jsou v adrese, ne v úložišti. Bez
       tohohle řádku sem dojel filtr z dřívějšího oddílu a ze šesti
       podstrčených pozemků zbyl v seznamu jediný — a hlásilo se to jako
       „odznak Nové nefunguje", což byla úplně jiná diagnóza. */
    history.replaceState(null, '', location.pathname);
    localStorage.setItem('pk_navsteva_v1', JSON.stringify(m));
  } catch (e) {}
}, MINULE);
SADA = [...STARE, ...NOVE, pozemek(7, DNES)];   // ranní dávka dneška
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4200);
const rano = await novePodleWebu();
/* Předpoklad, bez kterého by zkouška nic neměřila: ranní dávku musí web
   poznat i beze všeho nového. Kdyby ne (spadlý skript, nevykreslený
   seznam), nulové nálezy níž by nic nedokazovaly. */
pravda('seznam se vykreslil se všemi šesti pozemky (jinak zkouška nic neměří)',
  rano.celkem === STARE.length + NOVE.length + 1, `položek ${rano.celkem}`);
pravda('ranní dávka dneška se pozná jako nová (jinak zkouška nic neměří)',
  rano.nove.indexOf('Obec 7') !== -1, `označené: ${JSON.stringify(rano.nove)}`);

await p.waitForTimeout(1800);   // ať se zápis návštěvy (1,2 s) stihne
SADA = [...STARE, ...NOVE, pozemek(7, DNES), pozemek(8, DNES)];   // odpolední dávka
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4200);
const odpoledne = await novePodleWebu();
pravda('odpolední dávka téhož dne je nová taky',
  odpoledne.nove.indexOf('Obec 8') !== -1,
  `označené: ${JSON.stringify(odpoledne.nove)} — pozemek přibylý po dnešní návštěvě odznak nedostal`);
pravda('a ranní dávka se už za novou nevydává',
  odpoledne.nove.indexOf('Obec 7') === -1, `označené: ${JSON.stringify(odpoledne.nove)}`);
pravda('v hlavičce je jeden nový, ne dva', /(^|\D)1\s+nov/.test(odpoledne.hlavicka),
  `hlavička: „${odpoledne.hlavicka}"`);

await p.waitForTimeout(1800);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4200);
const potret = await novePodleWebu();
pravda('a po návštěvě, na které byly vidět obě, není nové nic',
  potret.nove.length === 0, `pořád označeno ${JSON.stringify(potret.nove)}`);

pravda('na stránce nespadl žádný skript', chyby.length === 0, chyby[0]);

/* --- 8) NÁVRAT Z POZEMKU VRACÍ TAM, KDE JSEM BYL -------------------
 *
 * Stížnost od člověka, který web používá: „když odejdu z pozemku, hodí
 * mě to až do hlavního menu; mělo by mě to hodit tam, kde jsem skočil."
 * Sedělo to: naměřeno odchod při posunu 1 004 px, návrat na 0 a mapa
 * ani nebyla na obrazovce.
 *
 * Byly v tom tři vady za sebou:
 *  1. karta ve výpisu si adresu skládala sama a míjela gotoInzerat(),
 *     takže se vůbec nezapamatovalo, kde člověk byl;
 *  2. obsluha pageshow skákala nahoru VŽDYCKY, tedy i při návratu;
 *  3. obnova pozice byla schovaná uvnitř obnovy mapy, a ta se po
 *     návratu skoro vždycky nedostane ke slovu — výřez obnoví adresa
 *     (#m=…), protože ho tam web průběžně zapisuje.
 * Tahle zkouška projde tutéž cestu jako člověk: odroluje k pozemku
 * v půlce výpisu, otevře ho klepnutím a vrátí se zpět.
 */
{
  const ctx2 = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctx2.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
  await p2.waitForSelector('.opp-item', { timeout: 25000 }).catch(() => {});
  await p2.waitForTimeout(2500);
  /* Nový kontext, tedy nová návštěva — a ta začíná mapou. Ve výpisu se
     tady odroluje k páté kartě, takže se musí přepnout; a protože si web
     volbu pamatuje na dobu návštěvy, přistane návrat z pozemku zpátky ve
     výpisu, ne na mapě. Právě to je to místo, které se tu měří. */
  await naSeznam(p2);
  const odchod = await p2.evaluate(() => {
    const k = document.querySelectorAll('.opp-item')[4];
    if (!k) return null;
    k.scrollIntoView({ block: 'center' });
    return new Promise((r) => setTimeout(() => r({ y: Math.round(window.scrollY),
      klic: k.getAttribute('data-pk') }), 500));
  });
  // PŘEDPOKLAD: bez odrolovaného výpisu by se návrat neměl kam vracet
  pravda('ve výpisu jde dojet k páté kartě (jinak není co měřit)',
    !!odchod && odchod.y > 300, JSON.stringify(odchod));
  if (odchod && odchod.y > 300) {
    await p2.evaluate(() => document.querySelectorAll('.opp-item')[4].click());
    await p2.waitForTimeout(2500);
    pravda('klepnutí na kartu otevře stránku pozemku', /pozemek/.test(p2.url()), p2.url());
    await p2.goBack({ waitUntil: 'load' }).catch(() => {});
    await p2.waitForTimeout(3500);
    const navrat = await p2.evaluate(() => ({ y: Math.round(window.scrollY),
      vyska: document.body.scrollHeight }));
    /* Tolerance 120 px: výpis se po návratu dokresluje a stránka může být
       o kus jinak vysoká. Jde o to, že člověk přistane u SVÉ karty, ne
       o pixel. Bez opravy tu vycházela nula. */
    pravda('a návrat zpět vrátí člověka tam, kde ve výpisu byl',
      Math.abs(navrat.y - odchod.y) <= 120,
      `odešel z ${odchod.y} px, vrátil se na ${navrat.y} px`);
  }
  await ctx2.close();
}

await prohlizec.close();
console.log('\nPaměť prohlížeče — nové od minule, skryté, filtr, hlídání okolí');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Paměť prohlížeče: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
