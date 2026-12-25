/* Test: uložení jednoho pozemku nesmí označit jeho sousedy.
   ==================================================================
   Spuštění: PW_CHROMIUM=… node scripts/test-klic-ulozenych.mjs

   PROČ. Uložené pozemky, poznámky, skryté a „už otevřené" se klíčovaly
   hrubým pkey — místo, parcela, okres a souřadnice na tři desetinná
   místa. Ta hrubost je u uložení ZÁMĚRNÁ (klíč musí přežít zpřesnění
   geokódování, jinak člověk přijde o uložený pozemek), jenže v datech
   sedí 26 klíčů na 59 různých nabídek. V Jirnech je pod jedním klíčem
   PĚT stavebních parcel za 6,6 až 11,2 milionu — a prokázáno
   v prohlížeči: jeden uložený klíč označil všech pět.

   V js/pozemek.js je o tomhle problému komentář ze dvou dřívějších
   kol („310 kolizí → 21"). Tohle je třetí kolo a tohle je ta zkouška,
   která měla být napsaná už tehdy: nestačí spočítat kolize v datech,
   musí se ukázat, že se uložení JEDNÉ nabídky projeví u JEDNÉ.

   CO SE HLÍDÁ:
     A) klíč rozlišuje to, co pkey slepuje, a cena v něm není
     B) starý tvar se pořád čte (nikdo nepřijde o uložené)
     C) v prohlížeči: uložím jeden ze pěti a ve „Uložených" je jeden
     D) a uložení pod STARÝM klíčem pořád najde svůj pozemek
   ================================================================== */
import { chromium } from 'playwright-core';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { BASE } from './port-zkousky.mjs';

/* STRÁNKA, NA KTERÉ SE DETAIL NEVYKRESLÍ.
   Pruh nahoře (třída `pz-konec`) nosí dva různé stavy: ukončenou
   nabídku a rozcestí na novou adresu (`pz-konec pz-presun`, vzniká při
   opravě jména obce — to je součást jména souboru). Na ani jedné
   js/pozemek.js detail nekreslí, takže se na nich nedá měřit.
   HLEDÁ SE TŘÍDA, NE PŘESNÝ ŘETĚZEC `class="pz-konec"`. Na tom spadla
   v CI scripts/test-parametry.mjs: uzavírací uvozovka za `pz-konec`
   u dvou tříd nesedí, zkouška si proto vybrala rozcestí a čekala na
   dlaždice, které nikdy nepřijdou. Tady se to spravilo zároveň,
   protože stránku k měření vybírá stejným způsobem. */
/* CO SE MĚŘÍ, JE SMYSL, NE SLOVOSLED (25. 12. 2026).
   Stálo tu /plná paměť/i, tedy přesně ta dvě slova za sebou. Hláška
   zní od 25. 12. „Nepovedlo se uložit — paměť prohlížeče je plná.
   Uvolněte ji v Moje data." a říká člověku víc než ta předchozí: co
   se nepovedlo, proč, a kam jít. Zkouška přesto spadla — hlídala si
   pořadí slov místo toho, co má hlídat: že je důvodem plná paměť. */
const PLNA = /plná paměť|paměť[^.!?]{0,40}(je )?plná/i;

const NEVYKRESLI = /class="[^"]*\bpz-konec\b/;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const K = req(path.join(ROOT, 'js', 'klic.js')).PKKlic;
const PKC = req(path.join(ROOT, 'js', 'cisteni.js'));
const PKH = req(path.join(ROOT, 'js', 'hlidani-logika.js'));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Klíč uložených pozemků', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* ---- A) + B) klíč sám ---- */
{
  const a = { place: 'Jirny', parcel: '—', okres: 'Praha-východ', lat: 50.1073, lng: 14.7051, area: 616, price: 7700000 };
  const b = Object.assign({}, a, { area: 715, price: 8937500 });
  pravda('pkey ty dva pozemky opravdu slepuje', K.pkey(a) === K.pkey(b));
  pravda('klicPozemku je rozliší', K.klicPozemku(a) !== K.klicPozemku(b));
  /* Cena v klíči být NESMÍ: po zlevnění by se uložený pozemek „odložil". */
  pravda('cena klíč nemění', K.klicPozemku(a) === K.klicPozemku(Object.assign({}, a, { price: 1 })));
  pravda('starý tvar se pořád čte', K.jeMezi([K.pkey(a)], a) === true);
  pravda('nový taky', K.jeMezi([K.klicPozemku(a)], a) === true);
  pravda('a cizí klíč ne', K.jeMezi([K.klicPozemku(b)], a) === false);
  pravda('klicVe vrátí nový tvar, když tam je oba',
    K.klicVe([K.pkey(a), K.klicPozemku(a)], a) === K.klicPozemku(a));
}

/* ---- kolik toho v datech je (a že má ta zkouška co chytat) ---- */
const data = JSON.parse(readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8'));
const vse = PKH.bezDuplicit(PKC.pozemky((data.opportunities || data).slice()));
function kolize(fn) {
  const m = new Map();
  for (const d of vse) { const k = fn(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); }
  return [...m].filter(([, v]) => v.length > 1);
}
const kolPkey = kolize((d) => K.pkey(d));
const kolNovy = kolize((d) => K.klicPozemku(d));
pravda(`na pkey kolidovalo ${kolPkey.length} klíčů (${kolPkey.reduce((s, [, v]) => s + v.length, 0)} nabídek)`,
  kolPkey.length > 0, 'kdyby nekolidovaly, nemá tahle zkouška co chytat');
pravda(`na klicPozemku jich zbylo ${kolNovy.length} (${kolNovy.reduce((s, [, v]) => s + v.length, 0)} nabídek)`,
  kolNovy.length < kolPkey.length / 3,
  `z ${kolPkey.length} na ${kolNovy.length} — to je málo muziky`);
/* Ty zbylé se liší JEN cenou. Kdyby se lišily i jinak, byl by to
   nedodělek, ne mez.
   POZOR NA TVAR: tady dřív stálo `pravda(…, jinak.length, 0)`, tedy
   počet jako výsledek a nulu jako důvod. Kontrola tím tvrdila OPAK
   své vlastní věty — procházela právě tehdy, když se zbylé lišily
   i jinak než cenou, a spadla ve chvíli, kdy se to spravilo. */
{
  const jinak = kolNovy.filter(([, v]) => new Set(v.map((d) => (d.druh || '') + '|' + Math.round(d.area || 0))).size > 1);
  pravda('a ty zbylé se liší jen cenou (jinak by to byl nedodělek)',
    jinak.length === 0,
    jinak.slice(0, 3).map(([k, v]) => `${k} → ` + v.map((d) => `${d.druh} ${Math.round(d.area || 0)} m²`).join(' + ')).join(' | '));
}

/* největší kolizní skupina — na ní se to bude zkoušet v prohlížeči */
const skupina = kolPkey.sort((a, b) => b[1].length - a[1].length)[0];
pravda(`největší skupina má ${skupina[1].length} nabídek pod jedním pkey`, skupina[1].length >= 3,
  'na menší skupině není rozdíl vidět');

const kde = process.env.PW_CHROMIUM || '';
await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

/** Otevře mapu s předem nasazenými uloženými klíči a vrátí, co je ve „Uložených". */
async function sUlozenymi(klice) {
  /* serviceWorkers: 'block' — jinak stránku obsluhuje uložená kopie. */
  const ctx = await prohlizec.newContext({ bypassCSP: true,  viewport: { width: 1280, height: 900 },
    locale: 'cs-CZ', serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
  });
  const page = await ctx.newPage();
  await page.addInitScript((kl) => { localStorage.setItem('pk_fav_v1', JSON.stringify(kl)); }, klice);
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => {
    const e = document.getElementById('map-count');
    return e && /\d/.test(e.textContent);
  }, { timeout: 20000 });
  await page.evaluate(() => { const e = document.getElementById('map-fav'); if (e) e.click(); });
  await page.waitForTimeout(1200);
  const out = await page.evaluate(() => {
    const k = [...document.querySelectorAll('#opp-list > li')].filter((li) => li.querySelector('.opp-body'));
    /* Cena se čte z .opp-price, ne z textu celé karty. Hledání prvního
       „… Kč" v innerText přestalo platit ve chvíli, kdy karta dostala
       pořadí podle velkých inzertních webů: nad cenou stojí řádek
       s výměrou a cenou za metr, takže se napřed trefilo „25 Kč/m²". */
    return { pocet: k.length,
      ceny: k.map((x) => ((x.querySelector('.opp-price') || {}).textContent || '').trim()) };
  });
  await ctx.close();
  return out;
}

/* ---- C) jeden uložený = jeden ve výpisu ---- */
{
  const jeden = skupina[1][0];
  const r = await sUlozenymi([K.klicPozemku(jeden)]);
  pravda(`uložení jednoho z ${skupina[1].length} dá ve „Uložených" jeden (${r.pocet})`,
    r.pocet === 1, 'ceny: ' + r.ceny.join(' · '));
  pravda('a je to ten správný', r.ceny.length === 1
    && r.ceny[0].replace(/\D/g, '') === String(Math.round(jeden.price)),
    `čekáno ${jeden.price}, ukázalo ${r.ceny[0]}`);

  /* A pro kontrast to, co se dělo předtím: pod hrubým pkey jich bylo
     všech pět. Kdyby tahle kontrola přestala platit, znamená to, že se
     starý tvar přestal čist — a to by lidem smazalo uložené pozemky. */
  const stary = await sUlozenymi([K.pkey(jeden)]);
  pravda(`uložení pod STARÝM klíčem najde svůj pozemek (${stary.pocet})`,
    stary.pocet >= 1, 'nenašlo nic — starý tvar se přestal čist');
  pravda(`a je na něm vidět, proč se klíč měnil (starý označí ${stary.pocet}, nový 1)`,
    stary.pocet > 1, `starý označil jen ${stary.pocet} — kolize možná zmizela z dat`);
}

/* ---- D) dva různé uložené pozemky zůstanou dva ---- */
{
  const dva = [K.klicPozemku(skupina[1][0]), K.klicPozemku(skupina[1][1])];
  const r = await sUlozenymi(dva);
  pravda('dva uložené dají dva', r.pocet === 2, 'ceny: ' + r.ceny.join(' · '));
  const cekane = [skupina[1][0].price, skupina[1][1].price].map((x) => String(Math.round(x))).sort();
  pravda('a jsou to ty dva, co se uložily',
    JSON.stringify(r.ceny.map((c) => c.replace(/\D/g, '')).sort()) === JSON.stringify(cekane),
    'ukázalo ' + r.ceny.join(' · '));
}

/* ---- E) a co se uloží KLEPNUTÍM, musí mít nový tvar ----
   Body výš nasazují klíče do schránky samy, takže by prošly i tehdy,
   kdyby tlačítko na kartě dál zapisovalo starý tvar. Tohle klepne na
   záložku u první karty ve výpisu a podívá se, co ve schránce přibylo. */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true,  viewport: { width: 1280, height: 900 },
    locale: 'cs-CZ', serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
  });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => {
    const e = document.getElementById('map-count');
    return e && /\d/.test(e.textContent);
  }, { timeout: 20000 });
  await page.waitForSelector('#opp-list .opp-fav', { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(async () => {
    const b = document.querySelector('#opp-list .opp-fav');
    if (!b) return { chyba: 'záložka na kartě není' };
    const stav = () => ({ slovo: (b.querySelector('.os-t') || {}).textContent,
      popis: b.getAttribute('aria-label') });
    const pred = stav();
    b.click();
    await new Promise((res) => setTimeout(res, 500));
    const po = stav();
    let kl = [];
    try { kl = JSON.parse(localStorage.getItem('pk_fav_v1')) || []; } catch (e) {}
    b.click();
    await new Promise((res) => setTimeout(res, 300));
    return { klice: kl, pred, po, zpet: stav() };
  });
  pravda('záložka na kartě existuje', !r.chyba, r.chyba);
  pravda(`klepnutí uloží jeden klíč (${(r.klice || []).length})`, (r.klice || []).length === 1,
    JSON.stringify(r.klice));
  /* Nový tvar má na konci „#v<výměra>“ a u známého druhu ještě jeho
     otisk („#v76d375koa“). Starý nemá ani jedno — a právě tím se pozná,
     že tlačítko zapisuje nově, ne jen že čtení snáší oboje. Otisk druhu
     přibyl 22. 12.: bez něj se v Praze ve Vršovické slil byt 40 m²
     s komerčním objektem 40 m² (js/klic.js). */
  pravda('a je v NOVÉM tvaru (pkey, výměra a u známého druhu i jeho otisk)',
    (r.klice || []).length === 1 && /#v\d+(d[0-9a-z]+)?$/.test(r.klice[0]),
    'uložilo se: ' + JSON.stringify(r.klice));

  /* A TLAČÍTKO TO MUSÍ DÁT NAJEVO — slovem, ne jen barvou.
     Při vykreslení karty se podle stavu píše „Uložit" nebo „Uloženo",
     jenže obsluha klepnutí měnila jen třídu a popisek pro odečítač.
     Karta se překresluje pouze při zapnutém filtru „jen uložené", takže
     u uloženého pozemku dál stálo „Uložit" a tlačítko si odporovalo samo
     se sebou: text „Uložit", popisek „Odebrat z uložených". Komentář
     u vykreslení přitom říká, proč to slovo na tlačítku je — „ikona sama
     o sobě neřekne, jestli ukládá, sdílí nebo hlásí".
     Hlídá se obojí a hlídá se i cesta zpátky: druhé klepnutí musí vrátit
     původní stav, jinak by se dalo projít jen jedním směrem. */
  pravda('tlačítko po uložení změní slovo na „Uloženo"',
    r.po && r.po.slovo === 'Uloženo', `po klepnutí stojí „${r.po && r.po.slovo}"`);
  /* POPISEK UŽ ZAČÍNÁ TÍM, CO JE NA TLAČÍTKU VIDĚT. Do 11. 11. se tu
     hledalo jen slovo „Odebrat" a popisek znělo „Odebrat z uložených",
     zatímco na tlačítku svítilo „Uloženo". To je vada podle WCAG 2.5.3
     (Label in Name): kdo ovládá web hlasem, řekne „klepni Uloženo"
     a nestane se nic, protože jméno tím slovem nezačíná. Popisek je
     proto teď „Uloženo — odebrat z uložených" a kontrola je OSTŘEJŠÍ,
     ne slabší: vyžaduje obojí — viditelné slovo na začátku a sdělení,
     co se klepnutím stane. */
  pravda('a popisek pro odečítač s ním souhlasí',
    r.po && /^Uloženo —/.test(r.po.popis || '') && /odebrat/i.test(r.po.popis || ''),
    `popisek „${r.po && r.po.popis}"`);
  pravda('a druhé klepnutí vrátí „Uložit"',
    r.zpet && r.zpet.slovo === 'Uložit' && /Uložit pozemek/.test(r.zpet.popis || ''),
    `zpátky stojí „${r.zpet && r.zpet.slovo}" / „${r.zpet && r.zpet.popis}"`);
  pravda('a před klepnutím to byl opravdu neuložený pozemek',
    r.pred && r.pred.slovo === 'Uložit', `na začátku stálo „${r.pred && r.pred.slovo}"`);
  await ctx.close();
}

/* --- PLNÁ PAMĚŤ SE MUSÍ PŘIZNAT ------------------------------------
   Zápis do schránky uměl tiše selhat: `catch (e) {}` spolkl chybu,
   tlačítko se přepnulo na „Uloženo" a po načtení stránky znovu tam ten
   pozemek nebyl. Člověk by o uložené pozemky přišel a nepoznal to.
   Měří se tedy obojí: že se tlačítko vrátí do „Uložit" A že se o tom
   člověk doví. (Totéž u poznámek hlídá scripts/test-poznamky.mjs.) */
{
  /* serviceWorkers: 'block' — v tomhle souboru se podstrkuje přes
     ctx.route a od druhé navigace by soubory obsluhoval servisní
     pracovník (CLAUDE.md, past č. 2). Hlídá to test-zkousky-meri, který
     mi tenhle kontext bez něj rovnou vrátil. */
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block',
    viewport: { width: 1100, height: 900 }, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#opp-list .opp-fav', { timeout: 20000 }).catch(() => {});
  const v = await page.evaluate(async () => {
    const b = document.querySelector('#opp-list .opp-fav');
    if (!b) return { chyba: 'záložka na kartě není' };
    const slovo = () => ((b.querySelector('.os-t') || {}).textContent || '').trim();
    const pred = slovo();
    /* Schránka se „zaplní" jen na tenhle jeden zápis. */
    const puv = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k, h) => {
      if (k === 'pk_fav_v1') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
      return puv(k, h);
    };
    b.click();
    await new Promise((r) => setTimeout(r, 300));
    localStorage.setItem = puv;
    const t = document.getElementById('toast');
    let ulozeno = [];
    try { ulozeno = JSON.parse(localStorage.getItem('pk_fav_v1') || '[]'); } catch (e) {}
    return { pred, po: slovo(), hlaska: (t && t.textContent) || '', vSchrance: ulozeno.length };
  });
  pravda('je co měřit — na kartě je záložka a pozemek není uložený',
    !v.chyba && v.pred === 'Uložit', v.chyba || `na začátku stálo „${v.pred}"`);
  if (!v.chyba) {
    pravda('při plné paměti se tlačítko NEPŘEPNE do „Uloženo"', v.po === 'Uložit',
      `po klepnutí stojí „${v.po}" — a přitom se nic neuložilo`);
    pravda('a nic se opravdu neuložilo', v.vSchrance === 0, `ve schránce ${v.vSchrance} klíčů`);
    pravda('a člověk se doví proč', PLNA.test(v.hlaska), `hláška: „${v.hlaska}"`);
  }
  await ctx.close();
}

/* --- A TOTÉŽ NA STRÁNCE POZEMKU ------------------------------------
   Mapa se přiznávat naučila, stránka pozemku ne: `catch (e) {}`
   spolkl chybu, tlačítko se přepnulo na „Uloženo" a hláška řekla
   „Uloženo mezi oblíbené", jenže ve schránce nebylo nic. Je to tatáž
   příhoda na druhém místě — a druhé místo se musí měřit zvlášť, jinak
   se opraví jen to první. */
{
  const vse = readdirSync(ROOT).filter((f) => /^pozemek-.+\.html$/.test(f)).sort();
  /* Doběhlá nabídka ukáže hlášku „už není aktuální" a tlačítko „Uložit"
     vůbec nevykreslí — na té se měřit nedá. */
  const stranka = vse.find((f) => !NEVYKRESLI.test(readFileSync(path.join(ROOT, f), 'utf8')));
  pravda('je co měřit — živá stránka pozemku', !!stranka,
    `ze ${vse.length} stránek pozemků žádná není živá`);
  if (stranka) {
    const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block',
      viewport: { width: 1100, height: 900 }, locale: 'cs-CZ' });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${stranka}`, { waitUntil: 'load' });
    await page.waitForSelector('#pz-fav', { timeout: 20000 }).catch(() => {});
    const v = await page.evaluate(async () => {
      const b = document.getElementById('pz-fav');
      if (!b) return { chyba: 'tlačítko „Uložit" na stránce není' };
      const slovo = () => ((b.querySelector('span') || {}).textContent || '').trim();
      const pred = slovo();
      const puv = localStorage.setItem.bind(localStorage);
      localStorage.setItem = (k, h) => {
        if (k === 'pk_fav_v1') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
        return puv(k, h);
      };
      b.click();
      await new Promise((r) => setTimeout(r, 300));
      localStorage.setItem = puv;
      const t = document.getElementById('toast');
      let ulozeno = [];
      try { ulozeno = JSON.parse(localStorage.getItem('pk_fav_v1') || '[]'); } catch (e) {}
      return { pred, po: slovo(), hlaska: (t && t.textContent) || '', vSchrance: ulozeno.length };
    });
    pravda('je co měřit — na stránce pozemku stojí „Uložit"',
      !v.chyba && v.pred === 'Uložit', v.chyba || `na začátku stálo „${v.pred}"`);
    if (!v.chyba) {
      pravda('při plné paměti se tlačítko na pozemku NEPŘEPNE do „Uloženo"',
        v.po === 'Uložit', `po klepnutí stojí „${v.po}" — a přitom se nic neuložilo`);
      pravda('a nic se opravdu neuložilo (pozemek)', v.vSchrance === 0,
        `ve schránce ${v.vSchrance} klíčů`);
      pravda('a hláška nelže o uložení', PLNA.test(v.hlaska) && !/^Uloženo/.test(v.hlaska),
        `hláška: „${v.hlaska}"`);
    }
    await ctx.close();
  }
}

/* --- HLÍDANÉ MÍSTO: SLIB, KTERÝ NEPŘEŽIJE ZAVŘENÍ KARTY ------------
   Pruh nad seznamem hlásí „Hlídané místo: Křinec · okolí do 10 km" —
   tedy slib, že se k tomu web po návratu vrátí. Zápis uměl selhat
   mlčky (zapisUloz vrací true/false, ale ulozMisto si výsledek
   nechával pro sebe) a místo žilo jen do zavření karty.
   MĚŘÍ SE OBOJÍ: že to okolí tentokrát FUNGUJE (vzít je zpátky by
   bylo horší) a že se o té pomíjivosti člověk doví. */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block',
    viewport: { width: 1100, height: 900 }, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  /* Místo se nasazuje předem: vybírání na mapě má svoje zkoušky
     (scripts/test-okoli.mjs), tady jde o zápis, ne o výběr. */
  await page.addInitScript(() => {
    localStorage.setItem('pk_misto_v1', JSON.stringify({
      lat: 50.087, lng: 14.421, km: 10, nazev: 'Praha' }));
  });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  /* ZAPÍNÁ SE TAM, KDE SE MÍSTO VYBÍRÁ. Do 29. 10. na to byl přepínač
     „Ukázat jen okolí" v tabuli nad výpisem; majitel ji nechal zrušit
     („velká tabule, ta tam nemá být"). Výběr se u uloženého místa
     otevírá rovnou na něm, takže „Vybrat" jde potvrdit hned. */
  /* Až po vykreslení výpisu: tlačítko je ve značkování od začátku, ale
     posluchač mu přivěsí teprve start aplikace. Klepnutí dřív by se
     tiše ztratilo a zkouška by hlásila „výběr se neotevřel". */
  await page.waitForSelector('.opp-item', { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => {
    const b = document.getElementById('map-near');
    if (b) b.click();
  });
  await page.waitForSelector('.vm-ov #vm-ok', { timeout: 20000 }).catch(() => {});
  /* ČEKÁ SE NA STAV, NE NA ČAS. Do 3. 11. tu po kliknutí stálo pevné
     `setTimeout(900)` — lokálně to stačilo, ale na pomalejším běhu
     v CI odznak ještě nebyl a spadly obě kontroly pod tím (CI 908,
     směna 3: „odznak okolí se neobjevil"). Zápis do paměti se proto
     podstrčí a klikne uvnitř prohlížeče, čeká se na odznak NEBO na
     hlášku zvenčí, a teprve pak se čte — a podstrčení se vrací zpět,
     ať další kontroly měří normální paměť. */
  /* AŽ KDYŽ JE MAPA V OKNĚ POSTAVENÁ. Okno se staví na dva rámce
     (requestAnimationFrame × 2) a teprve pak v něm vznikne mapa se
     značkou. Kliknout na „Zobrazit pozemky" dřív znamená potvrdit
     výběr, který ještě nemá vybrané místo — a v CI (jiná, novější
     verze prohlížeče) se přesně to dělo: okno zůstalo otevřené, žádný
     odznak, žádná hláška. Čeká se proto na značku v tom okně. */
  await page.waitForSelector('.vm-ov .leaflet-marker-icon', { timeout: 20000 }).catch(() => {});
  const puvod = await page.evaluate(() => {
    const ok = document.querySelector('.vm-ov #vm-ok');
    if (!ok) return { chyba: 'výběr místa se neotevřel (#vm-ok není)' };
    if (ok.disabled) return { chyba: '„Vybrat" je u uloženého místa vypnuté' };
    const puv = localStorage.setItem.bind(localStorage);
    window.__pkPuvSet = puv;
    localStorage.setItem = (k, h) => {
      if (k === 'pk_misto_v1') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
      return puv(k, h);
    };
    ok.click();
    return {};
  });
  /* HLÁŠKA JE PRCHAVÁ — SBÍRÁ SE, JAK SE OBJEVÍ. Napoprvé jsem po
     čekání jen přečetl stav, a to selhalo i lokálně: toast se po
     chvíli uklidí, takže v ruce zůstal odznak a prázdná hláška. Každý
     z těch dvou údajů se proto zapíše v okamžiku, kdy se objeví, a
     čeká se, než jsou oba. */
  if (!puvod.chyba) {
    await page.waitForFunction(() => {
      window.__pkSnap = window.__pkSnap || { odznak: '', hlaska: '' };
      const o = document.querySelector('#ms-chipy .msch[data-okoli]');
      const t = document.getElementById('toast');
      const h = (t && (t.textContent || '').trim()) || '';
      if (o && !window.__pkSnap.odznak) window.__pkSnap.odznak = o.textContent.trim();
      if (h && !window.__pkSnap.hlaska) window.__pkSnap.hlaska = h;
      return !!(window.__pkSnap.odznak && window.__pkSnap.hlaska);
    }, { timeout: 15000 }).catch(() => {});
  }
  const v = await page.evaluate((chyba) => {
    /* PŘÍZNAK SE ČTE DŘÍV, NEŽ SE PODSTRČENÍ VRÁTÍ. Napoprvé jsem ho
       čet až potom — a protože jsem si ho sám smazal, hlásil v CI
       „zapisPrebit: false" vždycky. Kontrola, která si odpověď nejdřív
       zahodí, neměří nic. */
    const prebito = typeof window.__pkPuvSet === 'function';
    if (window.__pkPuvSet) { localStorage.setItem = window.__pkPuvSet; delete window.__pkPuvSet; }
    if (chyba) return { chyba };
    const snap = window.__pkSnap || { odznak: '', hlaska: '' };
    delete window.__pkSnap;
    const t = document.getElementById('toast');
    const odznak = document.querySelector('#ms-chipy .msch[data-okoli]');
    /* CO VLASTNĚ NA STRÁNCE JE. Bez tohohle hlásí zkouška jen „odznak
       se neobjevil" a člověk nemá z čeho poznat PROČ — a když to padá
       jen v CI (jiná verze prohlížeče), nedá se to ani doma zkusit.
       Tenhle popis se vypisuje do hlášky u pádu. */
    const kde = {
      chipu: document.querySelectorAll('#ms-chipy .msch').length,
      okno: !!document.querySelector('.vm-ov'),
      mapaVOkne: !!document.querySelector('.vm-ov .leaflet-marker-icon'),
      misto: (() => { try { return (localStorage.getItem('pk_misto_v1') || '').slice(0, 60); }
        catch (e) { return 'ČTENÍ SELHALO: ' + e.name; } })(),
      zapisPrebit: prebito,
    };
    /* Co se posbíralo při objevení, má přednost; co je na stránce teď,
       slouží jako záloha. */
    return { hlaska: snap.hlaska || (t && t.textContent) || '',
      odznak: snap.odznak || (odznak ? odznak.textContent.trim() : ''), kde };
  }, puvod.chyba || '');
  pravda('je co měřit — výběr místa šel potvrdit', !v.chyba, v.chyba || '');
  if (!v.chyba) {
    pravda('okolí se při plné paměti stejně zapne (tuhle návštěvu platí)',
      !!v.odznak, 'odznak okolí se neobjevil, takže se okolí vůbec nezapnulo — na stránce: '
      + JSON.stringify(v.kde) + ', hláška: „' + v.hlaska + '"');
    pravda('ale je řečeno, že se to po zavření karty zapomene',
      /zapomene/i.test(v.hlaska), `hláška: „${v.hlaska}"`);
  }
  await ctx.close();
}

await prohlizec.close();

console.log('\nKlíč uložených pozemků: ' + (ok + chyb) + ' kontrol');
console.log(zpravy.join('\n'));
if (chyb) { console.error(`\n::error::Klíč uložených pozemků: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
console.log('\nVšechny prošly.\n');
process.exit(0);
