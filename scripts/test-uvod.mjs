// Test živého proužku v úvodu (tři fakta z dat) a věrohodnosti cen.
//
// Spuštění: node scripts/test-uvod.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// Proč tohle hlídat:
//
// 1) Úvodní obrazovka tvrdila jen „1 953 pozemků · 77 okresů". Je to pravda,
//    ale nic to neříká o tom, jestli se tu něco děje. Proužek ukazuje tři
//    fakta ze skutečných dat. Kdyby se rozbil výpočet, zůstaly by prázdné
//    kolonky nebo pomlčky — a toho si při zběžném pohledu nikdo nevšimne.
//
// 2) Důležitější je DRUHÁ kontrola. Jako „nejvýhodnější dnes" web původně
//    nabízel stavební pozemek 3 315 m² za 11 000 Kč, tedy 3 Kč/m² proti
//    mediánu 2 888 Kč/m². To není příležitost, to je skoro jistě
//    spoluvlastnický podíl nebo chyba v inzerátu. Kdo na takové číslo jednou
//    klikne a zjistí, co za ním je, podruhé už žádnému našemu číslu nevěří.
//    Test proto porovná, co stránka vypíše, s vlastním výpočtem z dat.
//
// 3) Dražba s prošlým termínem na titulce je totéž znovu — proto se ověřuje,
//    že vypsaný termín není v minulosti.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { otevriSkupinu } from './rozbal-hledani.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';
/* ČEKÁ SE NA STAV, NE NA HODINKY: po goto se tu spalo pevně, než se
   rozběhne JS stránky. Viz scripts/zkouska-pripraveno.mjs. */
import { domUtichlo, vykresleniPo } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Úvodní obrazovka', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

// --- co bychom čekali, spočítáno nezávisle na stránce -----------------
const zdroj = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8'));
const DATA = zdroj.opportunities;

function druhGroup(s) {
  s = (s || '').toLowerCase();
  if (s.indexOf('les') !== -1) return 'Lesní pozemek';
  if (s.indexOf('stavební') !== -1 || s.indexOf('zastav') !== -1) return 'Stavební / zastavěná';
  if (s.indexOf('orná') !== -1) return 'Orná půda';
  if (s.indexOf('zahrad') !== -1) return 'Zahrada';
  if (s.indexOf('travní') !== -1 || s.indexOf('louk') !== -1 || s.indexOf('pastvin') !== -1) return 'Louka / travní porost';
  if (s.indexOf('vinice') !== -1 || s.indexOf('sad') !== -1) return 'Vinice / sad';
  if (s.indexOf('ostatní') !== -1) return 'Ostatní plocha';
  return 'Jiný pozemek';
}
const medianSkupiny = (() => {
  const idx = {};
  for (const d of DATA) {
    if (typeof d.area === 'number' && d.area > 0 && d.price) {
      const k = d.type + '|' + druhGroup(d.druh);
      (idx[k] = idx[k] || []).push(d.price / d.area);
    }
  }
  const m = {};
  for (const k of Object.keys(idx)) {
    idx[k].sort((a, b) => a - b);
    m[k] = idx[k][Math.floor(idx[k].length / 2)];
  }
  return m;
})();
/** Cena pod padesátinou mediánu své skupiny = podíl nebo překlep. */
function neduveryhodna(d) {
  if (!(typeof d.area === 'number' && d.area > 0 && d.price)) return false;
  const med = medianSkupiny[d.type + '|' + druhGroup(d.druh)];
  return med ? (d.price / d.area) < med / 50 : false;
}
const podezrela = DATA.filter(neduveryhodna);
const podezrelaMista = new Set(podezrela.map((d) => d.place));

// --- prohlížeč --------------------------------------------------------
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
if (LEAFLET) {
  await ctx.route('https://unpkg.com/leaflet@**', (r) => {
    const f = path.join(LEAFLET, path.basename(new URL(r.request().url()).pathname));
    if (!existsSync(f)) return r.abort();
    return r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
  });
  await ctx.route(`${BASE}/index.html`, async (r) => {
    const o = await r.fetch();
    const t = (await o.text()).replace(/\s+integrity="[^"]*"/g, '');
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: t });
  });
}

const p = await ctx.newPage();
const chyby = [];
p.on('pageerror', (e) => chyby.push(String(e)));
await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await domUtichlo(p, 350);   // bylo waitForTimeout(4500)

/* ---- PRUH S ŽIVÝMI ÚDAJI V ÚVODU UŽ NENÍ --------------------------
   Byly tu tři skupiny kontrol: že se pruh vykreslil a každý ze tří údajů
   má popisek i hodnotu; že vypadají jako odkazy (šipka „›", čitelný
   popisek); a že se jako „nejvýhodnější" nenabídne pozemek s nevěrohodnou
   cenou. Pruh je zrušený, takže všechny ztratily předmět a odcházejí
   s ním — nechat je tu by znamenalo mít kontroly, které buď padají na
   chybějícím elementu, nebo procházejí naprázdno.
   Co z nich platilo obecně, hlídá dál něco jiného: že se nevěrohodně
   levná nabídka nesmí nikde vydávat za koupi roku, měří
   scripts/test-doporuceni.mjs na kartách výpisu (tam ten odznak slevy
   zůstal). Proměnné `podezrela` a `podezrelaMista` proto zůstávají —
   používá je souhrn na konci téhle zkoušky. */

pravda('na úvodní stránce nespadl žádný skript', chyby.length === 0, chyby[0]);

/* Kontrola klepnutí na „Přibylo dnes" odešla s tím pruhem. Byla
   schovaná za `if (je)`, takže bez kartičky procházela naprázdno. */

/* ---- Když nic nesedí, nadpis nesmí nic slibovat --------------------
   „Doporučené příležitosti · 0 na mapě" a pod tím prázdno je protimluv:
   tváří se, že web něco doporučil, a přitom neukazuje nic. A hlavně —
   z prázdného seznamu musí vést cesta ven na jedno klepnutí, jinak je
   to slepá ulička a člověk odejde. */
{
  await vykresleniPo(p, () => p.evaluate(() => {
    const e = document.getElementById('map-search');
    e.value = 'qwertzuiop nic takoveho'; e.dispatchEvent(new Event('input', { bubbles: true }));
  }));
  const stav = await p.evaluate(() => {
    const h = document.querySelector('#map-count, .map-count');
    const telo = (document.querySelector('.opp-list') || document.body).textContent || '';
    return { nadpis: h ? h.textContent.trim() : '',
      karet: document.querySelectorAll('.opp-item').length,
      vychod: [...document.querySelectorAll('.opp-list button, .opp-list a')]
        .map((b) => b.textContent.trim()).filter(Boolean).slice(0, 4),
      rikaProc: /Nejvíc omezuje|nesedí/i.test(telo) };
  });
  pravda('na nesmyslné hledání se neukáže nic', stav.karet === 0, `karet ${stav.karet}`);
  pravda('a nadpis nic neslibuje', !/Doporučené|Vybrané/.test(stav.nadpis),
    `nad prázdným seznamem stojí „${stav.nadpis}"`);
  pravda('a neuvádí se ani „0 na mapě"', !/\b0\b/.test(stav.nadpis), stav.nadpis);
  pravda('řekne se, co výsledek nejvíc omezuje', stav.rikaProc,
    'prázdný seznam bez vysvětlení je slepá ulička');
  pravda('a je odtud cesta ven na jedno klepnutí', stav.vychod.some((t) => /Zrušit/i.test(t)),
    `v prázdném seznamu jsou jen: ${stav.vychod.join(' | ') || '(nic)'}`);
  // uklidit po sobě, ať další kontroly vidí normální stav
  await vykresleniPo(p, () => p.evaluate(() => {
    const e = document.getElementById('map-search');
    e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true }));
  }));
}

/* --- PANEL FILTRŮ: CO JE FILTR A CO NENÍ ---------------------------
 * Z recenze panelu: druh je nejdůležitější filtr, a byl schovaný
 * v rozbalovátku s jednou volbou; kraj je moc hrubé síto a zabíral
 * místo, které patří našeptávači na obec a okres; řazení a „Uložené"
 * mezi filtry vůbec nepatří, protože nic neubírají.
 */
{
  await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); });
  await p.waitForTimeout(400);

  const v = await p.evaluate(() => {
    const vidno = (e) => { if (!e) return false; const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const stitky = [...document.querySelectorAll('#mc-druhy .mcv-btn')];
    return {
      druhStitku: stitky.length,
      druhSPoctem: stitky.filter((b) => b.querySelector('.mcv-n') && /\d/.test(b.querySelector('.mcv-n').textContent)).length,
      druhRozbalovatko: !!document.getElementById('map-druh'),
      krajRozbalovatko: !!document.getElementById('map-kraj'),
      razeniMeziFiltry: !!document.querySelector('#ms-filters #map-sort'),
      razeniPocet: document.querySelectorAll('#map-sort').length,
      /* Ovladač nad výpisem: že je, a co na něm stojí. Čte se text,
         který je opravdu vykreslený — ne značkování. Vykresluje ho
         js/dropdown.js vedle <select id="map-sort">; samotný select
         je po vylepšení 1x1 px, takže se na jeho viditelnost ptát
         nejde. */
      razeniNadVypisem: vidno(document.querySelector('.ms-vysledky > .cdd > .cdd-btn')),
      razeniJmeno: (function () {
        var e = document.querySelector('.ms-vysledky > .cdd > .cdd-btn .cdd-lbl');
        return e ? e.textContent.trim() : '';
      })(),
      razeniVybrano: (function () {
        var se = document.getElementById('map-sort');
        var o = se && se.options[se.selectedIndex];
        return o ? o.textContent.trim() : '';
      })(),
      ulozeneMeziFiltry: !!document.querySelector('#ms-filters #map-fav'),
      ulozeneVidet: vidno(document.getElementById('map-fav')),
      prepinaceJakoStitky: [...document.querySelectorAll('.mc-toggles button')]
        .every((b) => b.classList.contains('mc-prep') && !b.classList.contains('map-select')),
    };
  });

  pravda('druh pozemku je řada štítků, ne rozbalovací seznam',
    v.druhStitku >= 4 && v.druhRozbalovatko === false, `štítků ${v.druhStitku}, select ${v.druhRozbalovatko}`);
  pravda('a u každého štítku stojí počet', v.druhSPoctem === v.druhStitku,
    `s počtem ${v.druhSPoctem} z ${v.druhStitku}`);
  pravda('kraj už panel nezabírá — od toho je nahoře našeptávač',
    v.krajRozbalovatko === false);
  /* ŘAZENÍ JE NAD VÝPISEM, A JE TAM JEN JEDNOU.
     Tahle kontrola už hlídala obě strany sporu: nejdřív „řazení
     nepatří mezi filtry, protože nic neubírá", pak (od 29. 10., na
     majitelovu žádost „mělo by to být spojené se zbytkem, tedy v té
     tabulce") opak. Obojí byla půlka pravdy, protože po tom stěhování
     zůstala nad výpisem ATRAPA, která panel jen otevírala — volba tedy
     byla na stránce dvakrát. Majitel 31. 10. s fotkou: „proč tam toto
     zůstává, když rozkliknu filtr, ať je to pryč, a navíc se to seká
     a rozklikává dvě tabulky."
     Co platí dnes: JEDEN ovladač, a stojí nad výpisem, kde je vidět
     bez rozklikávání panelu. V panelu filtrů řazení není — tam patří
     jen to, co ubírá nabídky, a odznak u „Druh, cena, výměra a další"
     tak dál počítá jen filtry. */
  pravda('řazení v panelu filtrů není — a na stránce je jen jedno',
    v.razeniMeziFiltry === false && v.razeniPocet === 1, JSON.stringify(v));
  pravda('a nad výpisem je vidět, jak je seřazeno — jedním ovladačem',
    v.razeniNadVypisem && /\S/.test(v.razeniJmeno),
    `ovladač řazení: ${v.razeniNadVypisem ? 'je' : 'NENÍ'}, jméno volby: „${v.razeniJmeno}"`);
  /* Jméno na ovladači se nesmí rozejít s tím, co je v rozbalovači
     vybrané: dvě místa, jedna pravda. Sabotáž (napsat do ovladače pevný
     text) tohle chytí, pouhá existence prvku ne. */
  pravda('a to jméno je přesně ta zvolená položka, ne opsaný text',
    v.razeniJmeno === v.razeniVybrano,
    `ovladač „${v.razeniJmeno}" × rozbalovač „${v.razeniVybrano}"`);
  pravda('„Uložené" taky — není to vlastnost pozemku, ale můj výběr',
    v.ulozeneVidet === true && v.ulozeneMeziFiltry === false, JSON.stringify(v));
  pravda('přepínače v panelu vypadají jako štítky, ne jako rozbalovátka',
    v.prepinaceJakoStitky === true, 'zbyla třída map-select — přepínač se tváří jako seznam');

  /* VÍC DRUHŮ NARÁZ. Kdo hledá stavební NEBO zahradu, musel dřív hledat
     dvakrát. Zaškrtnutí druhého druhu musí výběr ROZŠÍŘIT. */
  const pocet = () => p.evaluate(() => (document.getElementById('map-count') || {}).textContent || '');
  const cislo = (t) => { const m = /(\d[\d\s ]*)/.exec(t.replace(/ /g, ' ')); return m ? +m[1].replace(/\s/g, '') : -1; };
  /* Dlaždice druhů jsou od 10. 11. v panelu skupiny „Druh pozemku";
     zavřený panel nemá žádný obdélník, takže by klepnutí minulo.
     Otevírá se JEN ta skupina: pět otevřených panelů si lehne přes
     sebe a klepnutí by trefilo ten vrchní — viz rozbal-hledani.mjs. */
  await otevriSkupinu(p, '#mc-druhy .mcv-btn');
  await p.click('#mc-druhy .mcv-btn:nth-child(1)');
  await p.waitForTimeout(500);
  const jeden = cislo(await pocet());
  await p.click('#mc-druhy .mcv-btn:nth-child(2)');
  await p.waitForTimeout(500);
  const dva = cislo(await pocet());
  pravda('zaškrtnutí druhého druhu výběr rozšíří, nezúží', dva > jeden,
    `jeden druh ${jeden}, dva druhy ${dva}`);
  const obaOn = await p.evaluate(() =>
    [...document.querySelectorAll('#mc-druhy .mcv-btn')].filter((b) => b.classList.contains('on')).length);
  pravda('a oba štítky zůstanou zapnuté', obaOn === 2, `zapnutých ${obaOn}`);
  /* Počty u štítků se musí řídit ostatními filtry — jinak by číslo
     lhalo, jakmile se zapne cokoli dalšího. */
  const pocPred = await p.evaluate(() =>
    [...document.querySelectorAll('#mc-druhy .mcv-btn .mcv-n')].map((n) => n.textContent.trim()).join('|'));
  /* „Blížící se termín" bydlí ve skupině „Další filtry" — jiný panel
     než dlaždice druhů, takže se přepne na něj. Otevřený je vždy jeden,
     stejně jako to vidí člověk. */
  await otevriSkupinu(p, '#map-urgent');
  await p.click('#map-urgent');
  await p.waitForTimeout(600);
  const pocPo = await p.evaluate(() =>
    [...document.querySelectorAll('#mc-druhy .mcv-btn .mcv-n')].map((n) => n.textContent.trim()).join('|'));
  pravda('počty u štítků se mění podle ostatních filtrů', pocPred !== pocPo,
    `před „${pocPred}", po „${pocPo}" — číslo, které se nemění, je jen ozdoba`);
  await p.click('#map-urgent');
  await p.waitForTimeout(300);

  /* MÍSTO NA TELEFONU. Změřeno na 390 px: k ovládacím prvkům se
     dostalo 284 px a zbylých 106 px (27 %) spolykaly dva soustředné
     rámečky a tři odsazení nad sebou. */
  const sirka = await p.evaluate(() => {
    const mc = document.querySelector('.map-controls');
    const c = getComputedStyle(mc);
    return Math.round(mc.getBoundingClientRect().width - (parseFloat(c.paddingLeft) || 0) - (parseFloat(c.paddingRight) || 0));
  });
  pravda('na úzké obrazovce zbude na ovládání dost místa', sirka >= 300,
    `k prvkům se dostalo ${sirka} px z 390 — rámečky a odsazení berou ${390 - sirka} px`);

  /* CENA ZA METR PATŘÍ K CENĚ, ne až za sítě.
     Dřív to byli tři sourozenci v panelu a kontrola hlídala, že cena za
     metr stojí hned ZA cenou. Dnes jsou cena, výměra i cena za metr
     jedna skupina (.mc-hodnoty) se třemi stejnými řádky — tedy blíž,
     než pravidlo kdy žádalo. Ptá se proto na totéž podle dnešní stavby:
     všechny tři musí být v jedné skupině a ta musí stát před sítěmi.
     Políčka od–do v té skupině nehledej: js/main.js je stěhuje do
     celoobrazovkového výběru a v panelu po nich zůstanou souhrnné
     řádky — změřeno, uvnitř skupiny jsou popisky „Cena" a „Výměra"
     a rozbalovátko #map-perm2.
     OD 10. 11. NEJSOU FILTRY V JEDNOM PANELU, ale v pěti skupinách
     v řádku otvíračů (#mc-rada). Pravidlo zůstává doslova totéž —
     všechny tři hodnoty v JEDNÉ skupině a sítě až v pozdější —, jen se
     pořadí čte na otvíračích místo na dětech jednoho panelu. Dřívější
     dotaz (`.map-controls`) by dnes našel panel „Další filtry",
     kde hodnoty nejsou, a hlásil „ve skupině: (nic)". */
  const skupina = await p.evaluate(() => {
    const g = document.querySelector('.mc-hodnoty');
    const vyb = document.querySelector('[class*="mc-vybaveni"]');
    const rada = document.getElementById('mc-rada');
    /* OD 17. 12. JE OTVÍRAČ JEDEN. Majitel vrátil filtrování do podoby
       z fotky: místo pěti pilulek (details.mf) je jeden řádek
       „Druh, cena, výměra a další" a oddíly jsou v něm pod sebou.
       Pořadí se proto měří mezi ODDÍLY v panelu, ne mezi pilulkami —
       hlídá se pořád totéž: skupina hodnot stojí před sítěmi.
       Starší tvar se zkouší první, ať zkouška platí i tam, kde pilulky
       ještě jsou. */
    const VYBER = 'details.mf';
    const ODDIL = '#ms-filters .map-controls > *';
    const stare = rada ? [...rada.querySelectorAll(VYBER)] : [];
    const otvirace = stare.length ? stare : [...document.querySelectorAll(ODDIL)];
    const kde = (e) => (e && e.closest) ? (stare.length ? e.closest(VYBER) : e.closest(ODDIL)) : null;
    const skup = kde(g);
    const skupVyb = kde(vyb);
    return {
      je: !!g,
      /* POPISEK JE .mc-cap, NE .mcs-k. Třída .mcs-k na úvodní stránce
         není (ověřeno v DOM i ve stylopisu) — dotaz vracel prázdné pole,
         kontrola níž hlásila „ve skupině: (nic)" a padala, přestože
         cena, cena za m² i výměra v jedné skupině poctivě stály.
         Hlídač, který měří podle neexistující třídy, neměří nic. */
      popisky: g ? [...g.querySelectorAll('.mc-cap')].map((e) => e.textContent.trim()) : [],
      maPerM2: !!(g && g.querySelector('#map-perm2')),
      /* Skupina hodnot je zabalená v bloku s návěštím (.mc-hodnoty-blok),
         takže .mc-hodnoty NENÍ přímé dítě panelu — indexOf by vrátil -1.
         Hledá se tedy to dítě, které skupinu obsahuje. */
      iSkupina: skup ? otvirace.indexOf(skup) : -1,
      iVybaveni: skupVyb ? otvirace.indexOf(skupVyb) : -1,
      poradi: otvirace.map((d) => d.id || '(bez id)'),
    };
  });
  const maCenu = skupina.popisky.some((t) => /cena/i.test(t));
  const maVymeru = skupina.popisky.some((t) => /výměra/i.test(t));
  pravda('cena, výměra i cena za metr jsou v jedné skupině',
    skupina.je && maCenu && maVymeru && skupina.maPerM2,
    `ve skupině: ${skupina.popisky.join(', ') || '(nic)'}${skupina.maPerM2 ? ' + cena za m²' : ' — cena za m² chybí'}`);
  pravda('a sítě jsou až za ní',
    skupina.iSkupina >= 0 && skupina.iVybaveni > skupina.iSkupina,
    `pořadí: ${skupina.poradi.join(' → ')}`);

  /* TLAČÍTKO S POČTEM SE PŘILEPÍ DOLE. Panel je delší než obrazovka;
     bez toho se člověk o počtu dozvěděl, až když dorolal na konec.
     DVĚ PŘILEPENÍ, OBĚ V POŘÁDKU: zavřené filtry nechávají lištu
     v toku stránky, kde se drží `sticky`. Jakmile je ale některá
     skupina otevřená, leží její panel (absolutní, z-index 45) přesně
     na liště — naměřeno 11. 11. na 390 px, že na středu „Zrušit
     filtry" bylo tělo panelu —, a lišta se proto přepne na `fixed` ke
     spodní hraně obrazovky. Měří se tedy to, co se tvrdí: lišta je
     přilepená, ne že je přilepená jedním konkrétním způsobem. */
  const lepive = await p.evaluate(() => getComputedStyle(document.querySelector('.mcf-akce')).position);
  pravda('tlačítko s počtem je přilepené, neodjede nahoru',
    lepive === 'sticky' || lepive === 'fixed', `position: ${lepive}`);

  /* DLOUHÉ VYSVĚTLENÍ U SÍTÍ JE POD „i". Je důležité (mlčení inzerátu
     neznamená, že síť chybí), ale zabíralo víc místa než štítky. */
  /* Kolečko „i" je v panelu skupiny druhů; zavřený panel má nulovou
     šířku a kontrola by se tiše přeskočila (`info.vidno`). */
  await otevriSkupinu(p, '#mcv-info');
  const info = await p.evaluate(() => {
    const b2 = document.getElementById('mcv-info'), t = document.getElementById('mcv-pozn');
    return { je: !!b2, skryto: t ? !!t.hidden : null,
      vidno: b2 ? b2.getBoundingClientRect().width > 0 : false };
  });
  if (info.je && info.vidno) {
    pravda('vysvětlení u sítí je zabalené pod „i"', info.skryto === true, 'odstavec visí rozbalený');
    await p.click('#mcv-info');
    await p.waitForTimeout(250);
    const po = await p.evaluate(() => ({ skryto: document.getElementById('mcv-pozn').hidden,
      stav: document.getElementById('mcv-info').getAttribute('aria-expanded') }));
    pravda('a klepnutí ho odkryje', po.skryto === false && po.stav === 'true', JSON.stringify(po));
    await p.click('#mcv-info');
    await p.waitForTimeout(150);
  }
}

/* --- ODKAZ Z KRAJSKÉ STRÁNKY --------------------------------------
 * 91 stránek vede na index.html?kraj=… Rozbalovátko Kraj je z panelu
 * pryč, takže tenhle odkaz je jediný způsob, jak se kraj zapne — a
 * musí být vidět, že je zapnutý. Vysvětlení k tomu bylo v hlavičce
 * UVNITŘ MAPY, jenže na telefonu je výchozí pohled seznam a hlavička
 * měla nulovou velikost. Odznak stojí nad oběma pohledy.
 */
{
  await p.goto(`${BASE}/index.html?kraj=${encodeURIComponent('Jihomoravský')}#mapa`,
    { waitUntil: 'domcontentloaded' });
  await domUtichlo(p, 350);   // bylo waitForTimeout(2200)
  const v = await p.evaluate(() => {
    const c = document.querySelector('.ms-chipy');
    const cislo = (t) => { const m = /(\d[\d\s\u00a0]*)/.exec(String(t).replace(/\u00a0/g, ' ')); return m ? +m[1].replace(/\s/g, '') : -1; };
    return { vidno: !!(c && !c.hidden), text: (c ? c.textContent : '').replace(/\s+/g, ' ').trim(),
      pocet: cislo((document.getElementById('map-count') || {}).textContent) };
  });
  pravda('odkaz z krajské stránky kraj opravdu zafiltruje', v.pocet > 0 && v.pocet < 1500,
    `v seznamu ${v.pocet} pozemků`);
  pravda('a je vidět, který kraj to je — i v seznamu, ne jen na mapě',
    v.vidno && /Jihomoravsk/.test(v.text), `odznaky: „${v.text.slice(0, 80)}"`);
  const x = await p.$('.ms-chipy [data-omez]');
  if (x) {
    await x.click();
    await p.waitForTimeout(900);
    const po = await p.evaluate(() => {
      const m = /(\d[\d\s\u00a0]*)/.exec(String((document.getElementById('map-count') || {}).textContent).replace(/\u00a0/g, ' '));
      return m ? +m[1].replace(/\s/g, '') : -1;
    });
    pravda('a dá se zrušit jedním klepnutím', po > v.pocet, `${v.pocet} → ${po}`);
  } else {
    pravda('a dá se zrušit jedním klepnutím', false, 'odznak kraje se vůbec nevykreslil');
  }
}

/* --- SEZNAM SE DÁ DOČÍST -------------------------------------------
 * Výpis ukazoval osm nabídek z dvou tisíc a pod nimi jen odkaz na mapu.
 * Na telefonu je výchozí pohled seznam, takže kdo si chtěl nabídky
 * pročítat, dostal osm — a web působil prázdně, i když má 2 019 nabídek.
 * Zkouší se celá cesta: že tlačítko je, že po klepnutí karet přibude,
 * že se tím NEZMĚNIL filtr (počet nalezených zůstává) a že to má strop.
 */
{
  /* Mapa si uložené filtry pamatuje mezi návštěvami (pk_filtr_v1), takže
     by sem došly z předchozích částí téhle zkoušky a výpis by byl zúžený.
     Tahle část potřebuje stav, jaký vidí člověk poprvé. */
  await p.goto(`${BASE}/index.html#mapa`, { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => { try { localStorage.removeItem('pk_filtr_v1'); } catch (e) {} });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await domUtichlo(p, 350);   // bylo waitForTimeout(2600)
  const stav = () => p.evaluate(() => {
    const m = /(\d[\d\s\u00a0]*)/.exec(String((document.getElementById('map-count') || {}).textContent)
      .replace(/\u00a0/g, ' '));
    const kde = document.querySelector('.opp-strany .ops-kde');
    const str = kde ? /Strana\s+(\d+)\s+z\s+([\d\s\u00a0]+)/.exec(kde.textContent.replace(/\u00a0/g, ' ')) : null;
    const btn = (krok) => document.querySelector('.opp-strany .ops-btn[data-krok="' + krok + '"]');
    const seznam = document.getElementById('opp-list');
    return { karet: document.querySelectorAll('#opp-list .opp-item').length,
      patka: !!document.querySelector('.opp-strany'),
      strana: str ? +str[1] : -1,
      stran: str ? +str[2].replace(/\s/g, '') : -1,
      zpetVypnute: !!(btn('-1') && btn('-1').disabled),
      vpredVypnute: !!(btn('1') && btn('1').disabled),
      /* Kde je začátek výpisu vůči oknu. Po přechodu na další stranu
         má být nahoře — o to u stránkování šlo především. */
      vrchSeznamu: seznam ? Math.round(seznam.getBoundingClientRect().top) : null,
      vrchPrvniKarty: (function () { const k = document.querySelector('#opp-list .opp-item');
        return k ? Math.round(k.getBoundingClientRect().top) : null; }()),
      vyskaOkna: window.innerHeight,
      /* Kde stojí kurzor klávesnice. Po přelistování musí být v NOVÉ
         straně výpisu, ne na <body>: kdo jede klávesnicí nebo čtečkou,
         jinak nemá jak poznat, že se obsah vyměnil. */
      zamereniVKarte: !!(document.activeElement
        && document.activeElement.closest
        && document.activeElement.closest('#opp-list .opp-item')),
      pocet: m ? +m[1].replace(/\s/g, '') : -1 };
  });
  const pred = await stav();
  /* ČÍSLA SE PÍŠOU JEDNÍM ZPŮSOBEM. Na jedné obrazovce stálo „1 996
     pozemků" v úvodu, „1996 na mapě" v hlavičce výpisu a „Seznam (1996)"
     v přepínači — tři zápisy téhož čísla. Čte se to z obrazovky, ne ze
     zdroje: skládají to tři různá místa a shodnout se musí výsledek.
     Porovnává se ZÁPIS, ne hodnota: úvod ukazuje všechny nabídky, kdežto
     hlavička a přepínač jen to, co prošlo filtry. */
  {
    const c = await p.evaluate(() => {
      const t = (id) => ((document.getElementById(id) || {}).textContent || '');
      const cislo = (s) => { const m = /(\d[\d\s\u00a0]*\d|\d)/.exec(s); return m ? m[1] : ''; };
      return { hlavicka: cislo(t('map-count')), prepinac: cislo(t('mvt-count')) };
    });
    const bezMezer = (x) => x.replace(/[\s\u00a0]/g, '');
    const maOddelovac = (x) => bezMezer(x).length < 4 || /[\s\u00a0]/.test(x);
    /* Třetí číslo (uvítací blok „1 955 pozemků na jedné mapě") už na
       stránce není — majitel webu ten blok zrušil. Zbyla dvě a mezi nimi
       ta shoda, o kterou tu šlo především. */
    pravda('obě čísla jsou tisícová (jinak by se zápis neměl na čem poznat)',
      bezMezer(c.hlavicka).length >= 4 && bezMezer(c.prepinac).length >= 4,
      `hlavička „${c.hlavicka}", přepínač „${c.prepinac}"`);
    pravda('a obě čísla na obrazovce mají tisícový oddělovač',
      [c.hlavicka, c.prepinac].every(maOddelovac),
      `hlavička „${c.hlavicka}", přepínač „${c.prepinac}"`);
    pravda('hlavička výpisu a přepínač Seznam/Mapa ukazují totéž',
      bezMezer(c.hlavicka) === bezMezer(c.prepinac),
      `hlavička „${c.hlavicka}", přepínač „${c.prepinac}"`);
  }
  /* STRÁNKY, NE DOČÍTÁNÍ DONEKONEČNA.
     Výpis dřív začínal osmi kartami a tlačítkem „další", které kousek po
     kousku přisypávalo až ke stropu 96. Kdo došel na konec a klepl, zůstal
     stát v půlce dlouhé stránky a musel se znovu prorolovat dolů. Teď jsou
     to strany po 24: klepnutí vymění obsah a vrátí člověka na začátek
     výpisu. Tenhle oddíl to hlídá — počet na stranu, číslo strany, zhasnutá
     tlačítka na koncích a hlavně ten skok nahoru. */
  const NA_STRANKU = 24;
  pravda('je co stránkovat (jinak zkouška níž nic neměří)',
    pred.pocet > NA_STRANKU, `nalezeno ${pred.pocet}`);
  pravda(`výpis začíná ${NA_STRANKU} kartami`, pred.karet === NA_STRANKU, `karet ${pred.karet}`);
  pravda('a pod ním je patka se stranami', pred.patka,
    'patka .opp-strany na stránce není');
  pravda('patka říká, na které straně člověk je', pred.strana === 1,
    `strana ${pred.strana} z ${pred.stran}`);
  pravda('a kolik stran celkem — spočítaných z počtu nalezených',
    pred.stran === Math.ceil(pred.pocet / NA_STRANKU),
    `patka říká ${pred.stran}, z ${pred.pocet} nabídek po ${NA_STRANKU} vychází `
    + Math.ceil(pred.pocet / NA_STRANKU));
  pravda('na první straně se zpátky nedá', pred.zpetVypnute,
    'tlačítko zpět je aktivní už na první straně');
  pravda('a dopředu ano', !pred.vpredVypnute, 'tlačítko vpřed je vypnuté');

  {
    /* Napřed sjet dolů, aby bylo co poznat: kdyby se měřilo od vrchu
       stránky, „skočilo to nahoru" by vyšlo i tehdy, když se nestalo nic.
       Meze se NEHÁDAJÍ — berou se z klidové polohy výpisu, kterou si test
       přečetl před odrolováním. Natvrdo napsaná čísla tu jednou už byla
       a byla vedle: výpis v klidu začíná kolem 630 px a po sjetí dolů
       vyjde na −47 px, ne na −200, jak jsem čekal. */
    const klid = pred.vrchSeznamu;
    /* Dvě stejná čtení za sebou = rolování se zastavilo. Strop 4 s je
       pojistka proti zamrznutí, ne čekání: v pořádku to skončí dřív. */
    const pockejNaUsazeni = async () => {
      let drive = null;
      for (let i = 0; i < 40; i++) {
        await p.waitForTimeout(100);
        const ted = await p.evaluate(() => {
          const k = document.querySelector('#opp-list .opp-item');
          return k ? Math.round(k.getBoundingClientRect().top) : null;
        });
        if (i > 2 && ted !== null && ted === drive) return;
        drive = ted;
      }
    };
    pravda('klidová poloha výpisu je změřená', typeof klid === 'number' && klid > 0,
      `vrch výpisu v klidu je ${klid} px`);
    /* Sjet na dvacátou kartu, ne „na konec stránky". Konec stránky je
       nespolehlivý: výška se mění podle toho, jak vysoko se usadí mapa,
       a výpis pak zůstal jednou na −47 px a podruhé na +120 px. Dvacátá
       karta je hluboko uvnitř strany vždycky. */
    await p.evaluate(() => {
      const k = document.querySelectorAll('#opp-list .opp-item')[19];
      if (k) k.scrollIntoView({ block: 'center' });
    });
    await p.waitForTimeout(300);
    const dole = await stav();
    pravda('před klepnutím je začátek výpisu mimo obraz (jinak skok nahoru nic neukáže)',
      dole.vrchPrvniKarty !== null && dole.vrchPrvniKarty < -100,
      `první karta je na ${dole.vrchPrvniKarty} px, v klidu byl vrch výpisu ${klid} px`);

    /* ČEKÁ SE NA USAZENÍ, NE NA PEVNÝCH 700 ms. Skok na začátek výpisu
       je plynulý (`behavior:'smooth'`) a trvá podle vzdálenosti —
       naměřeno 7. 11. na 1280 px: z −6 407 px na +280 px za asi 450 ms.
       Pevná mez je tu past na pomalejším stroji v CI: neměřila by, kam
       výpis skočil, ale jak byl zrovna rychlý. */
    await p.click('.opp-strany .ops-btn[data-krok="1"]');
    await pockejNaUsazeni();
    const po = await stav();
    pravda('po klepnutí je člověk na druhé straně', po.strana === 2,
      `strana ${po.strana}`);
    pravda(`a vidí zase ${NA_STRANKU} karet, ne víc`, po.karet === NA_STRANKU,
      `karet ${po.karet}`);
    pravda('počet nalezených se nezměnil (stránkování není filtr)',
      po.pocet === pred.pocet, `${pred.pocet} → ${po.pocet}`);
    pravda('a stran je pořád stejně', po.stran === pred.stran,
      `${pred.stran} → ${po.stran}`);
    pravda('teď se dá i zpátky', !po.zpetVypnute, 'tlačítko zpět zůstalo vypnuté');
    /* Kam to má skočit: na ZAČÁTEK VÝPISU, ne na vrch stránky. Tak to
       stojí i v js/main.js, a je to rozdíl — nad výpisem je úvod a mapa,
       a kdo si vybral druhou stranu, nechce je vidět znovu.
       Měří se TVRZENÍ, ne pixel: první karta nové strany je vidět na
       obrazovce. Pevná mez tu dvakrát selhala, protože poloha kolísá
       podle toho, jak vysoko se zrovna usadí mapa nad výpisem — naměřeno
       189 i 629 px mezi dvěma běhy téhož testu. Obojí je přitom správně:
       v obou případech je začátek výpisu na obrazovce. */
    pravda('a výpis skočil na svůj začátek, ne doprostřed',
      po.vrchPrvniKarty !== null && po.vrchPrvniKarty >= -20
      && po.vrchPrvniKarty < po.vyskaOkna
      && po.vrchPrvniKarty > dole.vrchPrvniKarty,
      `první karta po klepnutí na ${po.vrchPrvniKarty} px, před klepnutím `
      + `na ${dole.vrchPrvniKarty} px, okno je vysoké ${po.vyskaOkna} px`);
    /* A KURZOR JDE S NÍM. Tahle kontrola tu vznikla proto, že se
       `focus()` na kartě stal mrtvým kódem: od chvíle, kdy se z nadpisu
       karty stal skutečný odkaz, nemá <li> žádný `tabindex`, takže
       zaměření po přelistování spadlo na <body> — naměřeno 7. 11.
       Zaměřuje se proto odkaz v první kartě. */
    pravda('a kurzor klávesnice je v první kartě nové strany',
      po.zamereniVKarte, 'zaměření po přelistování není uvnitř karty');

    await p.click('.opp-strany .ops-btn[data-krok="-1"]');
    await pockejNaUsazeni();
    const zpet = await stav();
    pravda('zpět vrátí na první stranu', zpet.strana === 1, `strana ${zpet.strana}`);
    pravda('a tam se zpátky zase nedá', zpet.zpetVypnute,
      'tlačítko zpět zůstalo aktivní');
  }

  /* A ZMĚNA FILTRU VRACÍ NA PRVNÍ STRANU — jinak by člověk po zapnutí
     jiného filtru skončil na páté straně z pěti, nebo na straně, která
     už neexistuje. Čte se to ze zdroje: políčko hledání je v tomhle
     pohledu schované pod ovládacím panelem a klepat se do něj dá jen
     přes rozbalení, které se stranami nemá nic společného. */
  {
    const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
    const telo = /function renderList\(\)\s*\{[\s\S]*?\n  \}/.exec(main);
    pravda('změna filtru vrací výpis na první stranu',
      !!telo && /posledniOtiskFiltru[\s\S]{0,120}stranka = 0;/.test(telo[0]),
      'v renderList() se při změně otisku filtru nenuluje strana');
  }
}

/* --- ODKAZ Z OKRESNÍ STRÁNKY NA OBEC -------------------------------
 * Stránka okresu u každé obce slibuje číslo („Lovečkovice 11"). Odkaz
 * vede na index.html?obec=&okres= a mapa z něj musí ukázat PŘESNĚ tolik.
 * Přes hledání textem (?q=) to nešlo: mapa jde po začátcích slov, takže
 * „Brno" ukázalo i Brno-venkov a obce, které tím slovem začínají —
 * odkaz sliboval 17 a mapa dala 39. Tady se neporovnává s vlastním
 * výpočtem, ale s TÍM ČÍSLEM, co na stránce opravdu stojí.
 */
{
  const fs2 = await import('node:fs');
  const souboryOkresu = fs2.readdirSync(new URL('..', import.meta.url).pathname)
    .filter((f) => /^pozemky-okres-[a-z0-9-]+\.html$/.test(f));
  let nej = null;
  for (const f of souboryOkresu) {
    const html = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    const re = /<a href="index\.html\?obec=([^&"]+)&amp;okres=([^"#]+)#mapa">([^<]*)<span>(\d+)<\/span><\/a>/g;
    let m;
    while ((m = re.exec(html))) {
      const n = Number(m[4]);
      if (!nej || n > nej.n) nej = { obec: decodeURIComponent(m[1]), okres: decodeURIComponent(m[2]),
        jmeno: m[3].trim(), n: n };
    }
  }
  if (!nej) {
    pravda('na stránkách okresů je aspoň jeden odkaz na obec', false,
      'žádný odkaz ?obec= se nenašel — buď se nevygeneroval, nebo se změnil tvar');
  } else {
    await p.goto(`${BASE}/index.html?obec=${encodeURIComponent(nej.obec)}`
      + `&okres=${encodeURIComponent(nej.okres)}#mapa`, { waitUntil: 'domcontentloaded' });
    await domUtichlo(p, 350);   // bylo waitForTimeout(2400)
    const v = await p.evaluate(() => {
      const c = document.querySelector('.ms-chipy');
      const m = /(\d[\d\s\u00a0]*)/.exec(String((document.getElementById('map-count') || {}).textContent)
        .replace(/\u00a0/g, ' '));
      return { pocet: m ? +m[1].replace(/\s/g, '') : -1,
        text: (c ? c.textContent : '').replace(/\s+/g, ' ').trim() };
    });
    pravda(`odkaz na obec ${nej.jmeno} ukáže přesně tolik, kolik stránka okresu slíbila`,
      v.pocet === nej.n, `slíbeno ${nej.n}, v seznamu ${v.pocet}`);
    /* OBĚ STRANY STEJNĚ, JINAK SE POROVNÁVAJÍ DVA RŮZNÉ ZÁPISY TÉHOŽ
       JMÉNA. Sazba dává za jednopísmenné slovo PEVNOU mezeru, takže na
       stránce okresu stojí „Klobouky u\u00a0Brna". Text odznaku se nahoře
       scvrkává přes `\s+`, a to `\u00a0` zahrnuje — porovnávalo se tedy
       jméno s pevnou mezerou proti textu s obyčejnou a `indexOf` vracel
       −1. Naměřeno 22. 10.: ze 319 odkazů na obec jich 18 (5,6 %) nese
       pevnou mezeru a zrovna dva z nich byly nejpočetnější, takže si
       zkouška vybrala právě je. Do té doby to byla jen nášlapná mina
       čekající na data. */
    const bezPevnych = (t) => String(t).replace(/\s+/g, ' ').trim();
    pravda('a je vidět, která obec je vybraná',
      bezPevnych(v.text).indexOf(bezPevnych(nej.jmeno)) >= 0, `odznaky: „${v.text.slice(0, 90)}"`);
  }
}

/* --- TIPY MUSÍ ŘÍCT, KDE SE SROVNÁVALY ------------------------------
 * „Levnější než 98 % podobných" je tvrzení a dává smysl jen s místem.
 * Percentil se počítá nejdřív v okrese, a když tam není dost nabídek,
 * v kraji — naměřeno na ostrých datech: ze 1 213 verdiktů jich 566
 * (47 %) vzniklo v KRAJI. Karta přitom pod odznakem psala „okres
 * Jablonec nad Nisou", takže to vypadalo jako srovnání v okrese.
 * Totéž se už jednou spravilo u odznaku na mapě; tipy u toho zůstaly.
 *
 * Kontrola si očekávaný text POSTAVÍ SAMA z toho, co vrátil model
 * (window.PK_TIPY: úroveň a místo), a porovná ho s tím, co je v kartě.
 * Kdyby se do odznaku psal okres nabídky, u těch 47 % se rozejdou.
 */
{
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await domUtichlo(p, 350);   // bylo waitForTimeout(3600)
  const v = await p.evaluate(() => {
    const tipy = window.PK_TIPY || null;
    const karty = [...document.querySelectorAll('.deal-card')].map((c) => ({
      /* Věta o srovnání se 2. 11. přesunula pod cenu a přejmenovala
         (.deal-badge → .deal-verdikt), když se tip sjednotil s kartou
         ve výpisu; podřádek s druhem a okresem dělá teď .opp-meta,
         protože je to tatáž součástka jako na kartě. */
      odznak: (c.querySelector('.deal-verdikt') || {}).textContent.trim(),
      podradek: (c.querySelector('.opp-meta') || {}).textContent.trim(),
    }));
    const kdeText = (window.PK_CENY && window.PK_CENY.kdeText) || null;
    const ocekavane = (tipy && kdeText) ? tipy.map((t) => kdeText(t.uroven, t.kde)) : null;
    return { tipy, karty, ocekavane };
  });
  /* Dvě pojistky, aby kontrola neměřila prázdno. */
  pravda('tipy na dobrou koupi se vykreslily', v.karty.length >= 3,
    `karet ${v.karty.length}`);
  pravda('a model o nich řekl, kde se srovnávaly', !!(v.ocekavane && v.ocekavane.length === v.karty.length),
    `window.PK_TIPY: ${JSON.stringify(v.tipy)}`);
  if (v.karty.length >= 3 && v.ocekavane && v.ocekavane.length === v.karty.length) {
    const spatne = [];
    v.karty.forEach((k, i) => {
      if (k.odznak.indexOf(v.ocekavane[i]) === -1) {
        spatne.push(`„${k.odznak}" místo „… ${v.ocekavane[i]}" (${v.tipy[i].uroven} ${v.tipy[i].kde})`);
      }
    });
    pravda('každý tip říká, KDE se srovnával — a sedí to s modelem', spatne.length === 0,
      spatne.join('; '));
    /* A ať to není jen slovo navíc: když se počítalo z kraje, nesmí
       v odznaku stát okres. Přesně tahle záměna tam byla. */
    const lzou = v.karty.filter((k, i) => v.tipy[i].uroven === 'kraj' && /\bv okrese\b/.test(k.odznak));
    pravda('a u krajského srovnání se netváří jako okresní', lzou.length === 0,
      lzou.map((k) => `„${k.odznak}"`).join('; '));
    const kolikKraj = v.tipy.filter((t) => t.uroven === 'kraj').length;
    zpravy.push(`      (z ${v.tipy.length} dnešních tipů se ${kolikKraj} počítalo z kraje)`);
  }
}

/* --- A TOTÉŽ NA KARTÁCH VE VÝPISU ----------------------------------
 * Odznak „−51 % proti okolí" (a „levnější než 80 %") stojí na témže
 * srovnání jako tipy, jen se na mobil musí vejít na řádek — proto na
 * něm zůstalo „okolí". KDE to okolí je, musí jít zjistit: je to
 * v popisku (title) a v data-kde. Naměřeno: ze čtyř karet s odznakem
 * měly tři srovnání z KRAJE, a karta přitom psala „okres Znojmo".
 */
{
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await domUtichlo(p, 350);   // bylo waitForTimeout(3600)
  const v = await p.evaluate(() => {
    const karty = [...document.querySelectorAll('.opp-item')].map((li) => {
      const ch = li.querySelector('.opp-deal');
      return ch ? { kde: ch.getAttribute('data-kde') || '', title: ch.getAttribute('title') || '',
        text: ch.textContent.trim() } : null;
    });
    /* Větu si zkouška složí SAMA z toho, co vrátil model. Kdyby brala
       hotovou větu ze stránky, porovnávala by ji se sebou. */
    const kdeText = (window.PK_CENY && window.PK_CENY.kdeText) || null;
    const model = (window.PK_KARTY || []).map((m) => (m && m.srovnani && kdeText)
      ? kdeText(m.srovnani.uroven, m.srovnani.kde) : '');
    return { karty, model: window.PK_KARTY ? model : null };
  });
  const sOdznakem = v.karty.filter(Boolean);
  /* Dvě pojistky: výpis se vykreslil a aspoň jedna karta odznak má —
     jinak by kontrola pod tím prošla naprázdno. */
  pravda('výpis se vykreslil a model o kartách mluví',
    !!(v.model && v.model.length === v.karty.length && v.karty.length > 0),
    `karet ${v.karty.length}, model ${v.model && v.model.length}`);
  pravda('a aspoň jedna karta má odznak o ceně', sOdznakem.length > 0,
    'žádný .opp-deal — nebylo by co měřit');
  if (v.model && v.model.length === v.karty.length && sOdznakem.length) {
    const spatne = [];
    v.karty.forEach((k, i) => {
      if (!k) return;
      const ocekavane = v.model[i] || '';
      if (!ocekavane) { spatne.push(`„${k.text}" — model neřekl místo`); return; }
      if (k.kde !== ocekavane) spatne.push(`data-kde „${k.kde}" ≠ model „${ocekavane}"`);
      else if (k.title.indexOf(ocekavane) === -1) spatne.push(`popisek „${k.title}" neříká „${ocekavane}"`);
    });
    pravda('každý odznak o ceně říká, kde se srovnávalo — a sedí to s modelem',
      spatne.length === 0, spatne.join('; '));
    const kraj = v.model.filter((m) => /kraji|Vysočině/.test(m)).length;
    zpravy.push(`      (z ${sOdznakem.length} odznaků se ${kraj} počítalo z kraje, ne z okresu)`);
  }
}

/* --- ZMĚNA CENY SE DOSTANE AŽ NA KARTU ------------------------------
 * Logiku hlídá scripts/test-zlevneni.mjs; tady jde o to poslední, co se
 * dá rozbít samostatně — že je modul na stránce vůbec načtený a že se
 * odznak opravdu vykreslí. Data se podstrčí, protože `cena_drive` do
 * ostrých dat doplní až robot při druhém běhu.
 */
{
  const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8'));
  DATA.opportunities.forEach((o, i) => {
    if (i % 3 === 0) { o.cena_drive = Math.round(o.price * 1.4); o.cena_zmena = '2026-09-20'; }
    else if (i % 3 === 1) { o.cena_drive = Math.round(o.price * 0.8); o.cena_zmena = '2026-09-25'; }
    else { o.cena_drive = Math.round(o.price * 1.01); }   // pod mezí → musí mlčet
  });
  const ctxZ = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctxZ.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: JSON.stringify(DATA) }));
  const pz = await ctxZ.newPage();
  /* NEJDŘÍV SE MUSÍ DOLOŽIT, ŽE STRÁNKA BĚŽÍ NA PODSTRČENÝCH DATECH.
   *
   * Když se data/opportunities.json nestihne načíst, js/main.js sáhne po
   * záložní hrstce nabídek, kterou má v sobě — a ta žádnou historii ceny
   * nemá. Test pak hlásil „na kartách chybí Zlevněno", což je pravda,
   * ale o funkci to neříká nic: měřil záložní data. Přesně tak to v sadě
   * pod zátěží jednou spadlo (8 karet = záložní data), zatímco samotný
   * test prošel.
   *
   * Proto se čeká na ODPOVĚĎ s daty a pak na to, až karet bude VÍC, než
   * kolik má záloha. Teprve potom má smysl se ptát na odznak — a když
   * se to nepovede, řekne se rovnou tohle, ne něco jiného. */
  /* OBĚ JMÉNA: úvodní stránka stahuje od 20. 10. řez bez adres
     (data/mapa.json) a celek si nechává jen jako záložní cestu. Dokud
     se čekalo jen na celek, odpověď „nepřišla" — a kontrola hlásila
     záložní data, přestože na mapě stálo 1 940 nabídek z podstrčených. */
  const odpoved = pz.waitForResponse(
    (r) => /data\/(opportunities|mapa)\.json/.test(r.url()), { timeout: 30000 }).catch(() => null);
  await pz.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
  const dataDojela = !!(await odpoved);
  /* Počet karet ve výpisu je stránkovaný (je jich míň než záloha), takže
     se nedá použít. Hlavička ale píše, kolik nabídek je na mapě CELKEM —
     a to záloha od podstrčených dat odliší spolehlivě. */
  const ZALOHA = 14;   // kolik nabídek má záložní seznam v js/main.js
  const naMape = await pz.waitForFunction((mez) => {
    const e = document.querySelector('#map-count');
    if (!e) return 0;
    const m = /(\d[\d\s\u00a0]*)\s*na mapě/.exec(e.textContent || '');
    const n = m ? Number(m[1].replace(/[\s\u00a0]/g, '')) : 0;
    return n > mez ? n : false;
  }, ZALOHA, { timeout: 25000 }).then((h) => h.jsonValue()).catch(() => 0);
  pravda('úvodní stránka běží na podstrčených datech, ne na záložních',
    dataDojela && naMape > ZALOHA,
    `odpověď s daty ${dataDojela ? 'přišla' : 'NEPŘIŠLA'}, na mapě ${naMape} nabídek (záloha jich má ${ZALOHA})`);
  const v = await pz.evaluate(() => ({
    modul: typeof window.PKZlevneni,
    karet: document.querySelectorAll('.opp-item').length,
    dolu: [...document.querySelectorAll('.opp-zlevneno')].map((e) => ({ t: e.textContent.trim(), p: e.title })),
    nahoru: [...document.querySelectorAll('.opp-zdrazeno')].map((e) => e.textContent.trim()),
    drobne: [...document.querySelectorAll('.opp-item')].filter((li) => {
      const t = li.textContent || '';
      return /o 1 %/.test(t);
    }).length,
  })).catch(() => null);
  pravda('modul pro změnu ceny je na úvodní stránce načtený',
    !!v && v.modul === 'object', v ? `typeof PKZlevneni = ${v.modul}` : 'stránka nedojela');
  if (v) {
    pravda('a na kartách se objeví „Zlevněno o X %"', v.dolu.length > 0, `karet ${v.karet}`);
    pravda('i „Zdraženo o X %" — pohyb nahoru se nezamlčuje', v.nahoru.length > 0,
      JSON.stringify(v.nahoru));
    pravda('v popisku odznaku stojí původní cena i datum',
      /* Datum drží od 22. 10. pohromadě nezlomitelnou mezerou (den by
         jinak zůstal na konci řádku bez roku), takže se před porovnáním
         srovnají mezery — vzor s obyčejnou by ho nenašel. Viz oddíl 107. */
      v.dolu.every((x) => /Kč/.test(x.p) && /\d+\.\s\d+\.\s\d{4}/.test(String(x.p).replace(/\s+/g, ' '))),
      JSON.stringify(v.dolu.slice(0, 2)));
    /* Pojistka proti bezzubosti: podstrčená drobná změna (1 %) se na
       kartě objevit NESMÍ, jinak by odznak svítil u všeho. */
    pravda('a změna o jediné procento se neukazuje', v.drobne === 0, `karet s „o 1 %": ${v.drobne}`);
  }
  await ctxZ.close();
}

/* --- JEDNA SVISLICE NA PRVNÍ OBRAZOVCE -------------------------------
   Naměřeno 27. 10. na 1 440 px: nadpis úvodu začínal na 32 px
   (--okraj-stranky), pole hledání pod ním a karty výpisu na 16 — schod
   uprostřed toho, co člověk na webu uvidí první. Stylopis u lišty
   přitom o dva odstavce výš tvrdil, že si bere okraj stránky; jen to
   v kódu nebylo.

   Měří se LEVÝ OKRAJ TEXTU nadpisu, ne jeho krabice: ta jde přes celou
   šířku a o odsazení by neřekla nic. */
{
  const ctxS = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 }, locale: 'cs-CZ' });
  const ps = await ctxS.newPage();
  for (const W of [1100, 1440, 1920]) {
    await ps.setViewportSize({ width: W, height: 900 });
    await ps.goto(`${BASE}/index.html`, { waitUntil: 'load' });
    await ps.waitForTimeout(2200);
    const v = await ps.evaluate(() => {
      const textLeft = (s) => { const e = document.querySelector(s); if (!e) return null;
        const r = document.createRange(); r.selectNodeContents(e);
        const b = r.getBoundingClientRect(); return b.width ? Math.round(b.left) : null; };
      const left = (s) => { const e = document.querySelector(s); if (!e) return null;
        return Math.round(e.getBoundingClientRect().left); };
      return { nadpis: textLeft('h1.uvod-nadpis'), hledani: left('.mcp-hledani'),
        vysledky: left('.ms-vysledky'), karta: left('.opp-item'),
        okraj: parseInt(getComputedStyle(document.documentElement)
          .getPropertyValue('--okraj-stranky'), 10) };
    });
    const hodnoty = [v.nadpis, v.hledani, v.vysledky, v.karta];
    // PŘEDPOKLAD: bez vykreslených prvků by kontrola níž prošla naprázdno
    pravda(`${W}px: nadpis, hledání i karty se vykreslily`,
      hodnoty.every((x) => typeof x === 'number'), JSON.stringify(v));
    if (hodnoty.every((x) => typeof x === 'number')) {
      pravda(`${W}px: a stojí na jedné svislici, na okraji stránky`,
        new Set(hodnoty).size === 1 && hodnoty[0] === v.okraj, JSON.stringify(v));
    }
  }
  await ctxS.close();
}

/* ---- POČET NAD VÝPISEM MUSÍ BÝT VIDĚT ----------------------------
   Majitel 2. 11. poslal zakroužkované: „v zeleném označení by měl být
   víc vidět počet pozemků." Naměřeno na telefonu 390 px: „1 911 na
   mapě" mělo 13 px a šedou, kdežto Řazení 16 px černě, Uložené 16 px
   tučně a „Procházet po jednom" 16 px bíle na zelené. Odpověď na
   otázku „kolik jich tu je" byla ta nejdrobnější věc na obrazovce.
   Měří se POROVNÁNÍM s ovladači vedle, ne proti pevnému číslu: pevná
   mez zestárne hned, jak se změní stupnice písma, kdežto „číslo nesmí
   být menší než tlačítka kolem" platí dál. */
{
  const ctxP = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const pp = await ctxP.newPage();
  await pp.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  const { naSeznam } = await import('./zkouska-pohled.mjs');
  await naSeznam(pp);
  await pp.waitForFunction(() => {
    const e = document.querySelector('#map-count .mc-cislo');
    return !!(e && (e.textContent || '').trim());
  }, null, { timeout: 15000 }).catch(() => {});
  const m = await pp.evaluate(() => {
    const zmer = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const st = getComputedStyle(e);
      return { px: parseFloat(st.fontSize), tuk: parseInt(st.fontWeight, 10) || 400,
        barva: st.color, text: (e.innerText || '').trim() };
    };
    return { cislo: zmer('#map-count .mc-cislo'), razeni: zmer('#map-sort'),
      ulozene: zmer('#map-fav'), rychly: zmer('#mc-rychly'),
      cely: (document.querySelector('#map-count') || {}).innerText || '',
      /* textContent, NE innerText: právě na něm stojí vzory těch
         patnácti zkoušek, a ten o vizuální zalomení nezavadí. */
      celyText: (document.querySelector('#map-count') || {}).textContent || '' };
  });
  pravda('počet nad výpisem má vlastní značku a něco v ní je (kontrola měřidla)',
    !!(m.cislo && /\d/.test(m.cislo.text)), JSON.stringify(m.cislo));
  const sousede = [m.razeni, m.ulozene, m.rychly].filter(Boolean);
  pravda('a je na čem ho poměřit — ovladače vedle (kontrola měřidla)',
    sousede.length === 3, `naměřeno ${sousede.length} ovladačů`);
  if (m.cislo && sousede.length === 3) {
    const nejvetsi = Math.max(...sousede.map((x) => x.px));
    pravda('počet pozemků není menší než ovladače kolem něj',
      m.cislo.px >= nejvetsi,
      `počet ${m.cislo.px} px, největší ovladač ${nejvetsi} px`);
    pravda('a není ani světlejší — je v barvě textu, ne tlumený',
      m.cislo.barva === (m.ulozene.barva || ''),
      `počet ${m.cislo.barva}, „Uložené" ${m.ulozene.barva}`);
    pravda('a je tučný', m.cislo.tuk >= 700, `tloušťka ${m.cislo.tuk}`);
  }
  /* A TOHLE JE TA DRUHÁ POLOVINA. Patnáct zkoušek čte počet z tohohle
     prvku a hledá v něm „N na mapě". Kdyby se číslo odstěhovalo do
     vlastní značky tak, že se mezi ně dostane něco, co jejich vzor
     nepřečte, přestaly by ho najít všechny naráz — a vypadalo by to
     jako patnáct různých vad.
     MĚŘÍ SE TO, CO ČTOU ONY, NE PRVNÍ ŘÁDEK (opraveno 12. 11.).
     Do té doby se tu bral `innerText.split('\n')[0]`, tedy „číslo
     a přípisek musí být na jednom VIZUÁLNÍM řádku". To byla přísnější
     podmínka, než jakou kdo z nich potřebuje: jejich vzory mají tvar
     `([\d\s\u00a0]+)\s*na mapě` nad `textContent`, a ten vizuální
     zalomení vůbec neobsahuje; ta jediná, co čte `innerText`, si z něj
     napřed vyhodí všechny bílé znaky. Kontrola tak padla ve chvíli,
     kdy počet dostal nad výpisem dvě šestiny řádku vedle řazení
     a číslo se postavilo nad přípisek — tedy na změně, která žádnou
     z těch patnácti zkoušek nerozbila.
     Teď se čte jedním vzorem obojí: textContent (co čtou ony) i
     innerText se zalomeními (aby se nedalo projít tím, že se mezi
     číslo a přípisek dostane prázdný prvek). */
  const vzorPoctu = /\d[\d\s\u00a0]*\s*na mapě/;
  pravda('a v textu prvku pořád stojí „N na mapě" tak, jak ho čtou ostatní zkoušky',
    vzorPoctu.test(m.celyText) && vzorPoctu.test(m.cely),
    `textContent: „${(m.celyText || '').replace(/\s+/g, ' ').trim().slice(0, 40)}", `
    + `innerText: „${(m.cely || '').replace(/\n/g, '⏎').slice(0, 40)}"`);
  await ctxP.close();
}

await prohlizec.close();

console.log('\nÚvodní obrazovka — živá čísla a věrohodnost cen');
console.log(`  · v datech je ${podezrela.length} záznamů s nevěrohodnou cenou (hlídáme, ať se nedostanou nahoru)`);
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Úvodní obrazovka: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
