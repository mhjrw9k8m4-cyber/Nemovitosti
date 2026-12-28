// Mapa s vrstvami v detailu pozemku.
//
// Spuštění: node scripts/test-mapa-pozemku.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome)
//
// Co se tu hlídá a proč zvlášť:
//
// 1) POJISTKA. Vrstvy jsou cizí veřejné služby českých úřadů. Když jedna
//    neodpoví, NESMÍ se její přepínač ukázat — přepínač, po kterém se nic
//    nestane, je horší než chybějící: člověk neví, jestli je chyba v mapě,
//    v pozemku, nebo v něm. Tohle se z vývoje ani z produkce nepozná,
//    protože obojí je stav sítě, který si nikdo nevyrobí ručně. Tady se
//    vyrobí: odpovědi služeb se podstrčí a zkouší se všechny tři případy —
//    všechny jedou, jedna jede, žádná nejede.
//
// 2) CENA MAPY. Nahoře na stránce pozemku je cena a termín. Mapa se proto
//    staví až když je na dohled a kolečkem myši nesmí ukrást rolování
//    dlouhé stránky, dokud do ní člověk nekleple.
//
// 3) NÁHRADA. Když se mapová knihovna nenačte, nesmí zbýt prázdný rám.
//
// Do sítě se přitom nejde ani jednou: dlaždice i služby úřadů odpovídají
// z tohohle souboru.
/* SERVISNÍ PRACOVNÍK VYPNUTÝ: sw.js volá `skipWaiting()`
   i `clients.claim()`, takže převezme i právě načtenou stránku
   a od té chvíle obsluhuje `config.js` i `data/*.json` sám —
   jeho dotazy přes `ctx.route` NEJDOU a podstrčené soubory
   přestanou platit. (Viz CLAUDE.md, oddíl o testech.) */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
/* ČEKÁ SE NA STAV, NE NA HODINKY — viz scripts/zkouska-pripraveno.mjs.
   Vrstvy mapy dojíždějí překreslováním DOMu, takže se dá počkat na
   klid místo na 2,5 s po každém otevření detailu (a těch je šest). */
import { domUtichlo } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import pathx from 'node:path';
import { fileURLToPath as furlx } from 'node:url';
const KOREN = pathx.resolve(pathx.dirname(furlx(import.meta.url)), '..');

let chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs. */
hlasPad('Mapa v detailu pozemku', zpravy);
function pravda(popis, podm, detail) {
  if (podm) { zpravy.push('  ✓ ' + popis); return true; }
  chyb++; zpravy.push('  ✕ ' + popis + (detail ? ' — ' + detail : ''));
  return false;
}

/* ---------- 1. nastavení vrstev je čitelné i pro člověka ---------- */
const NAST = JSON.parse(readFileSync('data/mapove-vrstvy.json', 'utf8'));
{
  const v = NAST.vrstvy || [];
  pravda('vrstvy jsou v nastavení, ne v kódu', v.length >= 3, `je jich ${v.length}`);
  const ids = v.map((x) => x.id);
  pravda('každá vrstva má vlastní id', new Set(ids).size === ids.length, ids.join(', '));
  for (const x of v) {
    /* Bez názvu není co napsat na přepínač, bez popisu člověk nepozná, co
       se mu do mapy přidalo, a bez uvedení zdroje bereme cizí data jako
       svoje — to u úředních podkladů nejde. */
    if (!x.nazev || !x.popis || !x.uvedeni) { chyb++; zpravy.push(`  ✕ vrstva „${x.id}" nemá název, popis nebo uvedení zdroje`); }
    const s = x.sluzby || [];
    if (!s.length) { chyb++; zpravy.push(`  ✕ vrstva „${x.id}" nemá ani jednu adresu služby`); }
    for (const sl of s) {
      if (!/^https:\/\//.test(sl.url || '')) { chyb++; zpravy.push(`  ✕ vrstva „${x.id}": adresa není https (${sl.url})`); }
      if (sl.typ === 'wms' && !sl.vrstvy) { chyb++; zpravy.push(`  ✕ vrstva „${x.id}": u WMS chybí jméno vrstvy`); }
      if (sl.typ === 'dlazdice' && !/\{z\}/.test(sl.url || '')) { chyb++; zpravy.push(`  ✕ vrstva „${x.id}": dlaždicová adresa bez {z}/{x}/{y}`); }
    }
  }
  if (!chyb) zpravy.push(`  ✓ všech ${v.length} vrstev má název, popis, zdroj i adresu`);
}

/* ---------- 1b. Odkaz pod mapou nesmí plést okres s obcí ---------- */
/* Na produkci stálo „najít územní plán obce Brno-venkov". Brno-venkov je
   OKRES a žádná taková obec není — u části záznamů je totiž „místo" ve
   skutečnosti okres, protože zdroj nic bližšího neuvedl. Věta, která
   plete okres s obcí, podkopává důvěru ve všechno ostatní, co web
   o katastru tvrdí. */
{
  const kod = readFileSync(new URL('../js/pozemek.js', import.meta.url), 'utf8');
  const zac = kod.indexOf("'<div class=\"pz-cta\">'");
  /* Komentáře ven: vysvětlení téhle opravy samo cituje starý text
     („Zobrazit na mapě") a kontrola by padala na vlastní poznámku.
     Hlídá se, co se vykreslí, ne co je u toho napsané. */
  const usek = (zac >= 0 ? kod.slice(zac, kod.indexOf("'</div>'", zac) + 8) : '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  pravda('řada hlavních tlačítek v detailu se našla', /pz-btn/.test(usek),
    'blok .pz-cta v js/pozemek.js chybí — kontrola níž by neměla co hlídat');
  pravda('žádné z nich neříká jen „na mapě"', !/na mapě/i.test(usek),
    'pod vlastní mapou se z takového tlačítka nepozná, že vede pryč z webu — ostatní cíl pojmenovávají („Otevřít v katastru")');
  pravda('a odkaz ven je pojmenovaný cílem', /Mapy\.cz|katastr/i.test(usek),
    usek.slice(0, 120));
}

/* ---------- 2. v prohlížeči ---------- */
// Prázdná průhledná dlaždice: obrázek, který se opravdu dekóduje.
const PRAZDNA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** Odkaz na první pozemek, který má polohu i cenu. */
function adresaPozemku(d) {
  const klic = [d.place || '', d.parcel || '', d.okres || '', d.lat.toFixed(3), d.lng.toFixed(3)].join('|');
  /* VÝMĚRA DO ODKAZU, PŘESNĚ JAK JI TAM DÁVÁ WEB. Krátký klíč dvě
     nabídky pod jedním místem a jednou parcelou nerozlišuje (naměřeno
     28 takových skupin), a tak je stránka rozhoduje podle &v= a při
     shodě výměr podle ceny. Kdyby si tuhle adresu zkouška skládala bez
     ní, otevřela by si občas cizí nabídku a hlásila by vadu webu tam,
     kde je naivní jen ona sama. */
  const v = isFinite(d.area) ? `&v=${Math.round(d.area)}` : '';
  return { url: `pozemek.html?p=${encodeURIComponent(klic)}&ll=${d.lat},${d.lng}${v}`, d };
}
function najdi(filtr) {
  const d = (JSON.parse(readFileSync('data/opportunities.json', 'utf8')).opportunities || [])
    .find((x) => typeof x.lat === 'number' && typeof x.lng === 'number' && x.price > 0 && filtr(x));
  return d ? adresaPozemku(d) : null;
}
function pozemekUrl() { return najdi(() => true); }
/* DRAŽBA MUSÍ MÍT TERMÍN V BUDOUCNU. Brala se první dražba s datem —
   jenže ta nejstarší jednou proběhne a blok pak ukazuje jinou větev
   („Záznam tu zůstává kvůli historii"), ve které vyvolávací cena ani
   odkaz na vyhlášku nejsou. Zkouška tím spadla ze dne na den, aniž se
   v kódu cokoli změnilo: 12. 10. ještě procházela, 13. 10. už ne.
   Vybírá se proto termín, který teprve bude. */
const DNES = new Date().toISOString().slice(0, 10);
const DRAZBA = najdi((x) => {
  if (x.type !== 'drazba') return false;
  const m = /\d{4}-\d{2}-\d{2}/.exec(x.extra || '');
  return !!m && m[0] >= DNES;
});
const CIL = pozemekUrl();
if (!CIL) {
  console.log('Mapa v detailu pozemku\n  ✕ v datech není ani jeden pozemek s polohou a cenou');
  process.exit(1);
}

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

/**
 * Otevře detail pozemku s podstrčenou sítí.
 * @param nast.zivi   pole názvů hostitelů, které mají ODPOVÍDAT (ostatní mlčí)
 * @param nast.bezLeafletu  zahodí mapovou knihovnu
 * @param nast.pomalyLeaflet  knihovnu vydá se zpožděním (na souběh dvou vykreslení)
 * @param nast.pomalaData  data pozemků vydá se zpožděním (kvůli témuž souběhu)
 * @param nast.pomaleInzeraty  živé inzeráty od majitelů vydá se zpožděním
 * @param nast.rovnouKMape  jakmile se objeví rám mapy, odroluje k němu
 * @param nast.cil    adresa pozemku, který se má otevřít (výchozí CIL)
 * @param nast.viewport  rozměr okna (výchozí monitor; telefon se měří zvlášť)
 * @param nast.handoff   co má ležet v sessionStorage['pk_open'] (předání z mapy)
 */
async function detail(nast) {
  nast = nast || {};
  const zivi = nast.zivi || [];
  /* DOTYK SE MUSÍ ŘÍCT. Tenhle web má pravidla pro telefon schovaná
     za `@media (pointer: coarse)`, ne za šířkou okna — a bez
     emulace dotyku je prohlížeč nepustí dovnitř, i když je okno
     široké 390 px. Naměřeno: tlačítko „Na pozemek" bylo bez dotyku
     vysoké 36 px (jako na monitoru), s dotykem 44. Kontrola, která
     měří rozvržení telefonu, tedy MUSÍ `dotyk: true` zapnout —
     jinak měří něco, co na žádném telefonu neexistuje. */
  const ctx = await prohlizec.newContext(Object.assign({ bypassCSP: true },
    { serviceWorkers: 'block', viewport: nast.viewport || { width: 1280, height: 860 } },
    nast.dotyk ? { isMobile: true, hasTouch: true, locale: 'cs-CZ' } : {}));
  const dotazy = [];
  /* Všechno v JEDNÉ obsluze. Playwright zkouší obsluhy v obráceném pořadí,
     než se přidaly, takže dvě obsluhy s překrývajícím se vzorem (jedna na
     všechno, druhá jen na knihovnu) se navzájem přebíjejí podle pořadí
     registrace — a to je přesně ten druh tiché chyby, po které test
     projde, i když podstrčení vůbec nezabralo. Tady se nedá splést nic. */
  await ctx.route('**/*', (r) => {
    const adresa = r.request().url();
    const u = new URL(adresa);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
      if (/\/js\/(?:min\/)?config\.js/.test(u.pathname)) {
        return r.fulfill({ status: 200, contentType: 'text/javascript',
          body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` });
      }
      if (nast.bezLeafletu && /vendor\/leaflet\/leaflet\.js/.test(u.pathname)) return r.abort();
      /* Leaflet schválně pomalu. Stránka se vykresluje dvakrát (nejdřív
         z handoffu, pak z plných dat) a mapa se připravuje ve dvou
         krocích s čekáním mezi nimi — souběh se dá vyrobit jen tak, že
         se to čekání natáhne. Bez toho by zkouška „nespadlo to" prošla
         i s rozbitým kódem, protože by se obě přípravy nestihly potkat. */
      /* POŘADÍ JE CELÝ VTIP: data musí dorazit DŘÍV než knihovna.
         Jen tak se stihnou obě vykreslení a obě přípravy mapy si počkají
         na tutéž knihovnu — a teprve pak se obě vrhnou na tentýž rám.
         Kdyby knihovna přišla dřív, první příprava by mapu postavila do
         starého (ještě připojeného) rámu a ke srážce by nedošlo. */
      if (nast.pomalaData && /data\/(opportunities|mapa)\.json/.test(u.pathname)) {
        return new Promise((hotovo) => setTimeout(() => hotovo(r.continue()), 500));
      }
      /* Databáze schválně pomalá. Živé inzeráty od majitelů si stránka
         tahá zvlášť a stažená nabídka s nimi nemá co dělat — nesmí na ně
         tedy čekat. Vyrobit se to dá jen tak, že odpověď přijde pozdě. */
      if (nast.pomaleInzeraty && /\/rest\/v1\/rpc\/public_listings/.test(u.pathname)) {
        return new Promise((hotovo) => setTimeout(() => hotovo(r.continue()), 3000));
      }
      if (nast.pomalyLeaflet && /vendor\/leaflet\/leaflet\.js/.test(u.pathname)) {
        return new Promise((hotovo) => setTimeout(() => hotovo(r.continue()), 2500));
      }
      return r.continue();
    }
    dotazy.push(adresa);
    // Podklad mapy (letecká, OSM) je vždycky k mání — bez něj by nešlo
    // poznat, jestli mlčí vrstva, nebo celá mapa.
    if (/arcgisonline\.com|tile\.openstreetmap\.org/.test(u.hostname)) {
      return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    }
    if (zivi.some((h) => u.hostname === h)) {
      /* Služba může vydávat mapu a vysvětlivky NEvydat — je to jiný dotaz
         na tutéž adresu. Ten případ se musí dát vyrobit zvlášť. */
      if (nast.bezLegend && /GetLegendGraphic/i.test(adresa)) return r.abort();
      return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    }
    return r.abort();
  });
  /* Mapa se připravuje, teprve až je rám na dohled. Aby se první
     příprava vůbec rozběhla (a měla s čím se srazit), roluje se k němu
     hned, jak se objeví — tedy po prvním vykreslení z handoffu. */
  if (nast.rovnouKMape) {
    await ctx.addInitScript(() => {
      const t = setInterval(() => {
        const e = document.getElementById('pzm');
        if (e) { clearInterval(t); e.scrollIntoView({ block: 'center' }); }
      }, 50);
      setTimeout(() => clearInterval(t), 8000);
    });
  }
  if (nast.handoff !== undefined) {
    await ctx.addInitScript((h) => {
      try { sessionStorage.setItem('pk_open', JSON.stringify(h)); } catch (e) {}
    }, nast.handoff);
  }
  const p = await ctx.newPage();
  const padlo = [];
  p.on('pageerror', (e) => padlo.push(String((e && e.message) || e).slice(0, 160)));
  await p.goto(`${BASE}/${nast.cil || CIL.url}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await domUtichlo(p, 350);
  return { ctx, p, padlo, dotazy };
}

/** Počká, než se mapa postaví (nebo to vzdá). */
async function domapy(p) {
  await p.locator('#pzm').scrollIntoViewIfNeeded().catch(() => {});
  await p.waitForFunction(() => !!window.PK_PZ_MAPA, null, { timeout: 12000 }).catch(() => {});
  await domUtichlo(p, 300);
}
/** Přepínače vrstev, které se právě nabízejí. */
const prepinace = (p) => p.evaluate(() => [...document.querySelectorAll('.pzm-v')].map((b) => b.textContent.trim()));

const HOST = {
  katastr: 'services.cuzk.gov.cz',
  zaplavy: 'heis.vuv.cz',
  ochrana: 'gis.nature.cz',
};

// --- A) Mapa se staví až na dohled a nekrade rolování ------------------
{
  /* OKNO JE TU NIŽŠÍ NEŽ JINDE (600 místo 860), a je to to podstatné
     na celé téhle kontrole. Mapa se staví, až když je blíž než 300 px
     pod hranou okna — a na téhle nabídce (podíl bez výměry, tedy bez
     verdiktu o ceně) ležela v okně 860 px přesně 296 px pod hranou.
     Mapa se tedy stavěla správně, jen kontrola tvrdila opak a CI na ní
     padalo. Ve 600px okně leží 556 px pod hranou, takže se měří to, co
     se měřit má. Že tam opravdu leží, se ověřuje jako PŘEDPOKLAD —
     jinak by kontrola při jiných datech zase tiše změřila něco jiného. */
  const { ctx, p, padlo } = await detail({ zivi: [], viewport: { width: 1280, height: 600 } });
  /* Kdyby se mapa stavěla hned při načtení, stáhla by dlaždice ještě
     předtím, než o ni kdokoli stál — na stránce, kde jde o cenu. */
  const kdeJeMapa = await p.evaluate(() => {
    const m = document.getElementById('pzm');
    return m ? Math.round(m.getBoundingClientRect().top - window.innerHeight) : null;
  });
  // PŘEDPOKLAD: mapa musí ležet dál, než kam sahá záložka 300 px
  pravda('mapa leží víc než 300 px pod hranou okna (je co měřit)',
    kdeJeMapa !== null && kdeJeMapa > 300, `pod oknem ${kdeJeMapa} px`);
  const hnedPoNacteni = await p.evaluate(() => !!window.PK_PZ_MAPA);
  pravda('mapa se při načtení stránky nestaví', !hnedPoNacteni,
    'mapa vznikla, ještě než se k ní někdo dostal — dlaždice se stahují naprázdno');
  pravda('ale její místo na stránce je', await p.locator('#pzm').count() === 1);

  await domapy(p);
  const m = await p.evaluate(() => (window.PK_PZ_MAPA ? {
    stred: window.PK_PZ_MAPA.getCenter(),
    zoom: window.PK_PZ_MAPA.getZoom(),
    kolecko: window.PK_PZ_MAPA.scrollWheelZoom.enabled(),
    dlazdic: document.querySelectorAll('#pzm-mapa img.leaflet-tile').length,
    spendlik: document.querySelectorAll('#pzm-mapa .pzm-pin').length,
    meritko: !!document.querySelector('#pzm .leaflet-control-scale'),
  } : null));
  if (pravda('po dorolování mapa vznikne', !!m)) {
    pravda('a je nad tím pozemkem', Math.abs(m.stred.lat - CIL.d.lat) < 0.002 && Math.abs(m.stred.lng - CIL.d.lng) < 0.002,
      `střed ${m.stred.lat.toFixed(4)},${m.stred.lng.toFixed(4)} vs pozemek ${CIL.d.lat},${CIL.d.lng}`);
    pravda('přiblížení je na parcelu, ne na kraj', m.zoom >= 13, `zoom ${m.zoom}`);
    pravda('podklad se opravdu poskládal z dlaždic', m.dlazdic > 0, `dlaždic ${m.dlazdic}`);
    pravda('na pozemku stojí špendlík', m.spendlik === 1);
    pravda('u mapy je měřítko', m.meritko,
      'bez měřítka nepoznám, jestli je ta parcela jako zahrádka, nebo jako pole');
    /* Mapa uprostřed dlouhé stránky, která při rolování začne zoomovat,
       je past: člověk chce dolů a místo toho mu uletí mapa. */
    pravda('kolečko myši mapa nekrade', m.kolecko === false,
      'mapa zoomuje kolečkem hned — rolování stránky se v ní zasekne');
  }
  await p.locator('#pzm-mapa').click({ position: { x: 300, y: 120 } }).catch(() => {});
  await p.waitForTimeout(250);
  pravda('po klepnutí do mapy už kolečko zoomuje',
    await p.evaluate(() => !!(window.PK_PZ_MAPA && window.PK_PZ_MAPA.scrollWheelZoom.enabled())),
    'kdo do mapy klepl, s ní pracuje — tam kolečko patří');
  pravda('při stavbě mapy nic nespadlo', padlo.length === 0, padlo[0]);
  await ctx.close();
}

// --- B) Žádná služba neodpovídá → žádný přepínač, ale ani ticho -------
{
  const { ctx, p } = await detail({ zivi: [] });
  await domapy(p);
  await domUtichlo(p, 400);
  const v = await prepinace(p);
  pravda('když služby úřadů mlčí, nenabízí se ani jeden přepínač', v.length === 0, v.join(', '));
  const stav = await p.evaluate(() => ({
    nic: (document.querySelector('.pzm-nic') || {}).textContent || '',
    hleda: !!document.querySelector('.pzm-hleda'),
    odkaz: [...document.querySelectorAll('.pzm-pod a')].some((a) => /územní plán/i.test(a.textContent || '')),
  }));
  pravda('a je napsané, co se stalo', /neodpovídají/i.test(stav.nic), `stojí tam „${stav.nic.trim()}"`);
  pravda('přestane se tvářit, že ještě hledá', !stav.hleda,
    'kolečko „zkouším vrstvy" se točí i po tom, co se nic nenašlo');
  pravda('náhradní cesta k územnímu plánu zůstává', stav.odkaz,
    'vrstva nejede a odkaz na plán obce taky zmizel — pak není kudy');
  await ctx.close();
}

// --- C) Odpovídá jen jedna služba → jen její přepínač -----------------
/* NA TELEFONU, protože právě tam se ukázala druhá vada tohohle stavu:
   jediný přepínač seděl na 158 px z 324 px a vedle něj byla díra. */
{
  const { ctx, p } = await detail({ zivi: [HOST.zaplavy], dotyk: true,
    viewport: { width: 390, height: 844 } });
  await domapy(p);
  await domUtichlo(p, 400);
  const v = await prepinace(p);
  const def = (NAST.vrstvy || []).find((x) => x.id === 'zaplavy');
  pravda('nabídne se právě ta jedna vrstva, která odpověděla',
    v.length === 1 && v[0] === def.nazev, `nabízí se: ${v.join(', ') || '(nic)'}`);
  /* A DOJEDE PŘES CELÝ ŘÁDEK. Mřížka `repeat(auto-fit,minmax(150px,1fr))`
     měla prázdný sloupec srazit, jenže ve stejné mřížce bydlí i hláška
     o spadlých službách přes celý řádek — a sloupec, přes který se
     někdo táhne, `auto-fit` nesrazí. Naměřeno: 158 px z 324 px, tedy
     pod polovinou, a majitel na to poslal snímek. */
  const sirky = await p.evaluate(() => {
    const r = document.getElementById('pzm-vr');
    const b = document.querySelector('.pzm-v');
    if (!r || !b) return null;
    return { radek: Math.round(r.getBoundingClientRect().width),
      tlacitko: Math.round(b.getBoundingClientRect().width) };
  });
  pravda('a dojede přes celý řádek, ne do poloviny',
    !!sirky && sirky.tlacitko >= sirky.radek - 1,
    sirky ? `${sirky.tlacitko} px z ${sirky.radek} px` : 'řada vrstev se nenašla');
  await ctx.close();
}

// --- D) Vrstva se zapíná, vypíná, prosvítá a hlásí zdroj --------------
{
  const { ctx, p, dotazy } = await detail({ zivi: [HOST.katastr, HOST.zaplavy, HOST.ochrana] });
  await domapy(p);
  await domUtichlo(p, 400);
  const v = await prepinace(p);
  pravda('nabídnou se všechny vrstvy, jejichž služba odpověděla', v.length >= 3, v.join(', '));

  const def = (NAST.vrstvy || []).find((x) => x.id === 'katastr');
  /* HRANICE PARCEL JSOU ZAPNUTÉ ROVNOU. Vlastní obrys pozemku v datech
     nemáme, takže po dojezdu na mapu stál uprostřed jen špendlík —
     a na otázku „kde přesně ten pozemek začíná a končí" neodpověděl.
     Dokud byly hranice schované za přepínačem, většina lidí se k nim
     nedostala: nevědí, že je co zapnout. */
  const hned = await p.evaluate(() => {
    const b = document.querySelector('.pzm-v[data-id="katastr"]');
    return { on: !!(b && b.classList.contains('on')), rika: b && b.getAttribute('aria-pressed'),
      vrstev: document.querySelectorAll('#pzm-mapa .leaflet-layer').length };
  });
  pravda('hranice parcel se zapnou samy', hned.on && hned.rika === 'true',
    'po dojezdu na mapu stojí uprostřed jen špendlík a hranice si nikdo nezapne');
  pravda('a jsou opravdu v mapě, ne jen na přepínači', hned.vrstev >= 2,
    `vrstev v mapě ${hned.vrstev} (podklad + katastr)`);
  /* Ostatní vrstvy se samy nezapínají: územní plán přes letecký snímek
     si člověk vyžádá, nemá ho dostat rovnou přes celý pozemek. */
  const jineZapnute = await p.evaluate(() => [...document.querySelectorAll('.pzm-v.on')].map((b) => b.getAttribute('data-id')));
  pravda('a žádná další vrstva se sama nezapne',
    jineZapnute.length === 1 && jineZapnute[0] === 'katastr', jineZapnute.join(', '));

  /* ZNAČKA NA DLAŽDICI MUSÍ BÝT OPRAVDU VIDĚT, NE JEN ODKÁZANÁ.
     Dlaždice vrstvy nese <use href="#i-…">, jenže sadu tvarů skládá
     sestavení (scripts/sjednot-ikony.mjs) tak, že hledá ten odkaz
     DOSLOVA v textu modulu. Když se v js/pozemek.js skládal z kousků
     ('#i-' + jméno), nenašlo se nic, do stránky se vložily jen symboly
     použité jinde — a „Územní plán" měl místo značky prázdno, zatímco
     „Hranice parcel" značku měl (tvar se kreslí i v parametrech výš).
     Statická kontrola ikon tohle nechytí: ty odkazy ve zdroji stránky
     vůbec nejsou, píše je až skript v prohlížeči. Měří se proto
     v DOMu: ke každému odkazu musí v dokumentu existovat symbol
     a jeho obrázek musí mít nenulové rozměry. */
  const znacky = await p.evaluate(() => [...document.querySelectorAll('#pzm-vr .pzm-v')].map((b) => {
    const u = b.querySelector('use');
    const odkaz = u ? (u.getAttribute('href') || u.getAttribute('xlink:href') || '') : '';
    const r = u ? u.ownerSVGElement.getBoundingClientRect() : { width: 0, height: 0 };
    return { id: b.getAttribute('data-id'), odkaz,
      vSade: !!(odkaz && document.querySelector(odkaz)),
      sirka: Math.round(r.width), vyska: Math.round(r.height) };
  }));
  pravda('každá dlaždice vrstvy má na sobě značku', znacky.length >= 3 && znacky.every((z) => z.odkaz),
    JSON.stringify(znacky));
  pravda('a ta značka je ve vložené sadě tvarů, ne jen odkázaná',
    znacky.every((z) => z.vSade),
    'bez tvaru: ' + znacky.filter((z) => !z.vSade).map((z) => z.id + ' → ' + z.odkaz).join(', '));
  pravda('a opravdu se vykreslí (nenulové rozměry)',
    znacky.every((z) => z.sirka >= 12 && z.vyska >= 12),
    JSON.stringify(znacky.filter((z) => z.sirka < 12 || z.vyska < 12)));
  /* Dva tvary na jednu práci jsou totéž co žádný: pět vrstev vedle sebe
     se má rozlišit tvarem, a dvě stejné značky to znemožní. */
  pravda('a žádné dvě vrstvy nemají tutéž značku',
    new Set(znacky.map((z) => z.odkaz)).size === znacky.length,
    znacky.map((z) => z.id + ' → ' + z.odkaz).join(', '));

  /* Dál se zkouší ruční přepínání, takže se hranice nejdřív vypnou.
     Ne slepým klepnutím: kdyby se výchozí zapnutí někdy ztratilo,
     klepnutí by vrstvu naopak ZAPNULO a test by pak spadl výjimkou
     místo toho, aby řekl, co je špatně. Přišlo se na to sabotáží. */
  await p.evaluate(() => {
    const b = document.querySelector('.pzm-v[data-id="katastr"]');
    if (b && b.classList.contains('on')) b.click();
  });
  await p.waitForTimeout(700);
  /* Mapa se nad pozemkem otevírá dost blízko, takže by se přiblížení
     k vrstvě nemuselo vůbec uplatnit a kontrola by projila naprázdno.
     Přišlo se na to sabotáží: přiblížení se z kódu odebralo a test mlčel.
     Proto se sem mapa nejdřív oddálí — stav, ve kterém by katastrální
     mapa opravdu nic nenakreslila. */
  await p.evaluate((z) => window.PK_PZ_MAPA.setZoom(z), Math.max(8, def.odPriblizeni - 3));
  await p.waitForTimeout(700);
  const pred = await p.evaluate(() => window.PK_PZ_MAPA.getZoom());
  pravda('pro zkoušku se mapa oddálí pod hranici vrstvy', pred < def.odPriblizeni,
    `zoom ${pred}, vrstva potřebuje ${def.odPriblizeni} — kontrola níž by neměla co ověřovat`);
  /* CHYBĚJÍCÍ PŘEPÍNAČ MÁ SKONČIT POJMENOVANOU CHYBOU, NE PÁDEM. Bez
     stropu čeká playwright 30 s a pak zkoušku SHODÍ — v CI zbyde
     „locator.click: Timeout 30000ms exceeded" a z toho není poznat, co
     je špatně. Vyzkoušeno sabotáží: přepínačům vrstev jsem odebral
     třídu `pzm-v` a padlo to přesně takhle, bez jediné ✕. */
  const prepinacJe = await p.locator('.pzm-v[data-id="katastr"]')
    .click({ timeout: 5000 }).then(() => true).catch(() => false);
  pravda('přepínač katastrální vrstvy je na mapě a dá se zapnout', prepinacJe,
    'tlačítko .pzm-v[data-id="katastr"] se nenašlo — kontroly níž pak neměří vrstvu, ale jeho nepřítomnost');
  await domUtichlo(p, 400);
  const po = await p.evaluate(() => ({
    zapnuto: !!(document.querySelector('.pzm-v[data-id="katastr"]') || { classList: { contains: () => false } })
      .classList.contains('on'),
    rika: (document.querySelector('.pzm-v[data-id="katastr"]') || { getAttribute: () => null })
      .getAttribute('aria-pressed'),
    popis: (document.getElementById('pzm-popis') || {}).textContent || '',
    uvedeni: (document.querySelector('#pzm .leaflet-control-attribution') || {}).textContent || '',
    zoom: window.PK_PZ_MAPA.getZoom(),
    pruhlednost: (function () {
      const i = document.querySelector('#pzm-mapa .leaflet-layer:last-child');
      return i ? +getComputedStyle(i).opacity : -1;
    })(),
  }));
  pravda('klepnutí vrstvu zapne', po.zapnuto && po.rika === 'true');
  pravda('a je vidět, co se do mapy přidalo', po.popis.indexOf(def.popis.slice(0, 25)) !== -1,
    `pod mapou stojí „${po.popis.slice(0, 60)}"`);
  /* Cizí úřední podklad se nesmí tvářit jako náš. */
  pravda('u mapy se objeví, odkud vrstva je', po.uvedeni.indexOf('ČÚZK') !== -1,
    `uvedení zdrojů: „${po.uvedeni.slice(0, 80)}"`);
  /* Katastrální mapa se kreslí až od většího přiblížení. Zapnout ji
     z výšky a nechat člověka koukat na nic je horší než ji nenabídnout. */
  pravda('mapa se sama přiblíží, aby bylo vrstvu vidět', po.zoom >= def.odPriblizeni,
    `zoom ${pred} → ${po.zoom}, vrstva potřebuje ${def.odPriblizeni}`);
  /* Posuvník průhlednosti je pryč — krytí je pevné (KRYTI_VRSTVY v js/pozemek.js).
     Hlídá se proto to, co z posuvníku mělo smysl: že plán přes letecký
     snímek prosvítá, a to na té jedné správné hodnotě. Kdyby se krytí
     cestou ztratilo, vrstva zakryje právě to, co chci vidět. */
  pravda('vrstva přes podklad prosvítá pevným krytím 0,65',
    po.pruhlednost > 0.6 && po.pruhlednost < 0.7, `krytí ${po.pruhlednost}`);
  const zadano = dotazy.filter((u) => u.indexOf(HOST.katastr) !== -1 && /LAYERS=/i.test(u));
  pravda('a její dlaždice se opravdu stahují', zadano.length > 0,
    'vrstva se zapnula, ale ze služby se nic nežádá');
  pravda('a žádají se právě ty vrstvy z nastavení',
    zadano.some((u) => decodeURIComponent(u).indexOf(def.sluzby[0].vrstvy) !== -1),
    zadano[0] ? decodeURIComponent(zadano[0]).slice(0, 140) : '');

  /* --- ODDÁLENÍ PO ZAPNUTÍ -------------------------------------------
     Stížnost se snímkem: „a tady chybí rozdělení parcel." Přepínač
     Hranice parcel svítil, mapa byla na 500 m a v ní ani čára. Nebyla
     to chyba služby — katastr hranice v takovém měřítku prostě
     nevydává. Mapa se sama přiblíží ve chvíli ZAPNUTÍ, jenže kdo si pak
     oddálí, aby viděl okolí, spadne pod hranici znovu a nedozví se nic.
     Kontroluje se obojí: že se to řekne, a že se to dá jedním klepnutím
     spravit. */
  /* Baseline se bere, až se stahování z předchozího kroku uklidní —
     jinak by se dlaždice, které dorazí se zpožděním, připsaly oddálení
     a kontrola níž by hlásila chybu, která žádná není. */
  await p.waitForTimeout(1200);
  const predOddalenim = dotazy.filter((u) => u.indexOf(HOST.katastr) !== -1 && /LAYERS=/i.test(u)).length;
  await p.evaluate((z) => window.PK_PZ_MAPA.setZoom(z), Math.max(8, def.odPriblizeni - 3));
  await p.waitForTimeout(1200);
  const daleko = await p.evaluate(() => ({
    zoom: window.PK_PZ_MAPA.getZoom(),
    sviti: document.querySelector('.pzm-v[data-id="katastr"]').classList.contains('on'),
    popis: (document.getElementById('pzm-popis') || {}).textContent || '',
    skryto: !!(document.getElementById('pzm-popis') || {}).hidden,
    tlacitko: !!document.querySelector('.pzm-priblizit'),
  }));
  pravda('pro zkoušku se mapa zase oddálí pod hranici vrstvy', daleko.zoom < def.odPriblizeni,
    `zoom ${daleko.zoom}, vrstva potřebuje ${def.odPriblizeni}`);
  pravda('přepínač zůstane zapnutý', daleko.sviti);
  pravda('ale pod mapou stojí, že se vrstva v tomhle přiblížení nekreslí',
    !daleko.skryto && daleko.popis.indexOf(def.nazev) !== -1 && /nekreslí/.test(daleko.popis),
    `pod mapou stojí „${daleko.popis.slice(0, 120)}"`);
  pravda('a je tam tlačítko, které mapu přiblíží', daleko.tlacitko,
    'člověk se dozví, co je špatně, ale ne jak to spravit');
  /* A hlavně: pod svou hranicí si vrstva nemá o dlaždice vůbec říkat.
     Dřív je žádala dál a ČÚZK posílal prázdné obrázky. */
  await p.waitForTimeout(400);
  const poOddaleni = dotazy.filter((u) => u.indexOf(HOST.katastr) !== -1 && /LAYERS=/i.test(u)).length;
  pravda('a pod svou hranicí se na dlaždice ani neptá', poOddaleni === predOddalenim,
    `přibylo ${poOddaleni - predOddalenim} dotazů na službu, která v tom měřítku stejně nic nenakreslí`);
  await p.locator('.pzm-priblizit').click();
  await p.waitForTimeout(1200);
  const zpatky = await p.evaluate(() => ({
    zoom: window.PK_PZ_MAPA.getZoom(),
    popis: (document.getElementById('pzm-popis') || {}).textContent || '',
  }));
  pravda('klepnutí na Přiblížit mapu opravdu přiblíží', zpatky.zoom >= def.odPriblizeni,
    `zoom ${daleko.zoom} → ${zpatky.zoom}, potřeba ${def.odPriblizeni}`);
  pravda('a hláška zmizí, protože už je vrstvu vidět', !/nekreslí/.test(zpatky.popis),
    `pod mapou zůstalo „${zpatky.popis.slice(0, 120)}"`);

  /* Bez klíče je zapnutý územní plán jen barevná skvrna: žlutá je
     bydlení, šedá výroba, zelená zeleň. Obrázek s klíčem vydává sama
     služba, tak se o něj musí říct. */
  const leg = await p.evaluate(() => {
    const o = document.getElementById('pzm-leg');
    return { vidno: !!(o && !o.hidden), kusu: o ? o.querySelectorAll('.pzm-leg-k').length : 0,
      popisek: (o && o.querySelector('figcaption') || {}).textContent || '' };
  });
  pravda('k zapnuté vrstvě se žádají vysvětlivky',
    dotazy.some((u) => /GetLegendGraphic/i.test(u) && u.indexOf(HOST.katastr) !== -1),
    'o klíč k barvám se služba vůbec nežádá');
  pravda('a ukážou se pod mapou i s názvem vrstvy',
    leg.vidno && leg.kusu === 1 && leg.popisek === def.nazev, `vidno ${leg.vidno}, kusů ${leg.kusu}, „${leg.popisek}"`);

  // vypnutí
  // Totéž jako výš: strop a pojmenovaná chyba místo pádu na timeoutu.
  const lzeVypnout = await p.locator('.pzm-v[data-id="katastr"]')
    .click({ timeout: 5000 }).then(() => true).catch(() => false);
  await domUtichlo(p, 300);
  const vypnuto = await p.evaluate(() => ({
    on: !!(document.querySelector('.pzm-v[data-id="katastr"]') || { classList: { contains: () => false } })
      .classList.contains('on'),
    popis: !(document.getElementById('pzm-popis') || { hidden: true }).hidden,
  }));
  pravda('přepínač vrstvy je na mapě i podruhé', lzeVypnout,
    'tlačítko .pzm-v[data-id="katastr"] zmizelo');
  pravda('druhé klepnutí vrstvu vypne', !vypnuto.on);
  pravda('a zmizí s ní i popis', !vypnuto.popis);
  pravda('a vysvětlivky taky',
    await p.evaluate(() => document.getElementById('pzm-leg').hidden
      && document.querySelectorAll('.pzm-leg-k').length === 0),
    'klíč k barvám zůstal viset u vrstvy, která už v mapě není');
  await ctx.close();
}

// --- Da) Služba mapu dá, vysvětlivky ne → žádný prázdný rámeček -------
{
  const { ctx, p } = await detail({ zivi: [HOST.katastr], bezLegend: true });
  await domapy(p);
  await domUtichlo(p, 400);
  /* Hranice parcel se zapínají samy, takže se na nic neklepe — kdyby
     se sem klepnulo, vrstva by se naopak vypnula. */
  await p.waitForTimeout(1800);
  const stav = await p.evaluate(() => ({
    vrstva: document.querySelector('.pzm-v[data-id="katastr"]').classList.contains('on'),
    leg: !document.getElementById('pzm-leg').hidden,
    kusu: document.querySelectorAll('.pzm-leg-k').length,
  }));
  pravda('vrstva jede i bez vysvětlivek', stav.vrstva);
  pravda('a nezbyde po nich prázdný rámeček', !stav.leg && stav.kusu === 0,
    `rámeček vidno ${stav.leg}, kusů ${stav.kusu}`);
  await ctx.close();
}

// --- Ea) Když jede jen část vrstev, řekne se to ----------------------
/* Ze čtyř přepínačů se na produkci ukázal jeden a nikde nestálo proč.
   Nabídka pak vypadá náhodně: člověk neví, jestli územní plán neumíme,
   nebo jestli se právě něco pokazilo — a druhé se dá počkat, první ne. */
{
  const { ctx, p } = await detail({ zivi: [HOST.katastr] });
  await domapy(p);
  await domUtichlo(p, 400);
  const stav = await p.evaluate(() => ({
    nabidnute: [...document.querySelectorAll('.pzm-v')].map((b) => b.textContent.trim()),
    pozn: (document.querySelector('.pzm-nic') || {}).textContent || '',
  }));
  /* Co se má vyjmenovat, se odvodí z toho, co se NENABÍDLO — ne z ručního
     seznamu. Jedna adresa v nastavení totiž může obsloužit víc vrstev
     (ČÚZK vydává i katastr, i územní plán) a ruční seznam by pak čekal
     něco jiného, než se vůbec může stát. */
  const chybejici = (NAST.vrstvy || []).map((v) => v.nazev).filter((n) => !stav.nabidnute.includes(n));
  pravda('nějaká vrstva se nabídne a nějaká ne',
    stav.nabidnute.length > 0 && chybejici.length > 0,
    `nabídnuto ${stav.nabidnute.join(', ') || '(nic)'}; nedostupné ${chybejici.join(', ') || '(žádné)'}`);
  pravda('a je napsané, které vrstvy neodpověděly', /neodpovíd/i.test(stav.pozn),
    `u přepínačů nestojí nic — nabídka vypadá náhodně (${stav.pozn})`);
  pravda('a jsou vyjmenované jménem',
    chybejici.every((n) => stav.pozn.indexOf(n) !== -1),
    `stojí tam „${stav.pozn.trim()}", chybí zmínka o: ${chybejici.filter((n) => stav.pozn.indexOf(n) === -1).join(', ')}`);
  /* A ta věta musí být česky. „neodpovídá" + „jí" dalo „neodpovídájí". */
  pravda('a je to česky', !/neodpovídájí/.test(stav.pozn), stav.pozn.trim());
  await ctx.close();
}

// --- Eb) Mapa se přizpůsobí, když rám změní výšku --------------------
/* Leaflet si velikost pamatuje z okamžiku, kdy vznikl. Na telefonu se
   ale výška mění ještě dlouho potom: načtou se písma, doskáče lišta
   prohlížeče, zalomí se řádek s přepínači. Mapa pak kreslí dlaždice jen
   na část plochy a nahoře i dole zůstane pruh pozadí — přesně to bylo
   vidět na produkčním snímku z telefonu. */
{
  const { ctx, p } = await detail({ zivi: [] });
  await domapy(p);
  const pred = await p.evaluate(() => ({
    ram: Math.round(document.getElementById('pzm-mapa').getBoundingClientRect().height),
    mapa: window.PK_PZ_MAPA.getSize().y,
  }));
  pravda('mapa na začátku vyplňuje celý rám', Math.abs(pred.ram - pred.mapa) <= 2,
    `rám ${pred.ram} px, mapa ${pred.mapa} px`);
  // rám povyroste, jako by se pod mapou zalomil řádek s přepínači
  await p.evaluate(() => { document.getElementById('pzm-mapa').style.height = '460px'; });
  await p.waitForTimeout(900);
  const po = await p.evaluate(() => ({
    ram: Math.round(document.getElementById('pzm-mapa').getBoundingClientRect().height),
    mapa: window.PK_PZ_MAPA.getSize().y,
  }));
  pravda('a když rám povyroste, mapa se dotáhne', Math.abs(po.ram - po.mapa) <= 2,
    `rám ${po.ram} px, ale mapa pořád ${po.mapa} px — nahoře a dole zůstane pruh pozadí`);
  await ctx.close();
}

// --- Ec) Na celou obrazovku ------------------------------------------
/* Na telefonu je mapa vysoká 300 bodů. Vrstva územního plánu přes
   letecký snímek se v takovém okénku nedá přečíst — a přesně tak
   vypadal produkční snímek. Zvětšení je rozdíl mezi hračkou a nástrojem.
   Ovládání musí zůstat po ruce i ve zvětšení, jinak se v něm nedá
   přepnout vrstva, a hlavně musí jít zavřít klávesou Escape: mapa přes
   celou obrazovku bez cesty ven je past. */
{
  const { ctx, p } = await detail({ zivi: [HOST.katastr] });
  await domapy(p);
  await domUtichlo(p, 400);
  pravda('v mapě je tlačítko na zvětšení', await p.locator('#pzm-cela').count() === 1);
  const pred = await p.evaluate(() => window.PK_PZ_MAPA.getSize().y);
  const ikonaPred = await p.evaluate(() => {
    /* Tvar ikony je od zavedení sady v <use href="#i-…">, ne
       v atributu d. Přepínač proto mění JMÉNO ikony; kdo čte path,
       dostane prázdno — a dvě prázdna si jsou rovna, takže kontrola
       „vrátí se k zvětšit" procházela, zatímco „překlopí se" padala. */
    const t = document.querySelector('#pzm-cela use');
    return t ? (t.getAttribute('href') || '') : '';
  });
  await p.locator('#pzm-cela').click();
  await p.waitForTimeout(900);
  const po = await p.evaluate(() => ({
    mapa: window.PK_PZ_MAPA.getSize().y,
    okno: innerHeight,
    /* Pozor na „je v dokumentu" × „je vidět": display:none prvek
       nesmaže, jen ho schová — a kontrola na existenci by prošla
       i nad neviditelným ovládáním. Přišlo se na to sabotáží. */
    panel: (function () { var e = document.querySelector('.pzm-cela-zap .pzm-panel');
      return e ? Math.round(e.getBoundingClientRect().height) : 0; })(),
    prepinace: [...document.querySelectorAll('.pzm-cela-zap .pzm-v')]
      .filter(function (b) { return b.getBoundingClientRect().height > 0; }).length,
    ikona: (function () { var t = document.querySelector('#pzm-cela use');
      return t ? (t.getAttribute('href') || '') : ''; })(),
  }));
  /* Nestačí „vyšší než dřív": ve zvětšení musí mapa zabrat většinu
     okna. Jinak se pod ní nakupí panel, popis a vysvětlivky a zbude
     zase okénko — jen jinak zarámované. */
  pravda('po zvětšení mapa zabere většinu okna',
    po.mapa > pred * 1.5 && po.mapa > po.okno * 0.55,
    `${pred} px → ${po.mapa} px z okna ${po.okno} px`);
  pravda('a ovládání zůstane po ruce', po.panel > 20 && po.prepinace > 0,
    `panel je vysoký ${po.panel} px, viditelných přepínačů ${po.prepinace}`);
  /* IKONA JE U TOHO TLAČÍTKA CELÉ JEHO SDĚLENÍ — žádný text na něm
     není. Měnil se jen popisek pro odečítač a bublina na myši, takže
     ve zvětšení stálo „Zmenšit mapu zpět do stránky" a vedle toho
     šipky mířící ven. Pro každého, kdo odečítač nepoužívá, zvalo
     tlačítko ke zvětšení mapy, která už přes celou obrazovku byla. */
  pravda('a ikona se překlopí na „zmenšit"', !!po.ikona && po.ikona !== ikonaPred,
    `před ${ikonaPred.slice(0, 24)}…, po ${String(po.ikona).slice(0, 24)}…`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(700);
  const zavreno = await p.evaluate(() => ({
    cela: !!document.querySelector('.pzm-cela-zap'),
    mapa: window.PK_PZ_MAPA.getSize().y,
    telo: document.body.classList.contains('pzm-cela-telo'),
    ikona: (function () { var t = document.querySelector('#pzm-cela use');
      return t ? (t.getAttribute('href') || '') : ''; })(),
  }));
  pravda('Escape zvětšení zavře', !zavreno.cela && !zavreno.telo,
    'mapa přes celou obrazovku bez cesty ven je past');
  pravda('a mapa se vrátí do původní velikosti', Math.abs(zavreno.mapa - pred) <= 2,
    `${pred} px → ${zavreno.mapa} px`);
  pravda('a ikona se vrátí k „zvětšit"', zavreno.ikona === ikonaPred,
    `začínalo ${ikonaPred.slice(0, 24)}…, zpátky ${String(zavreno.ikona).slice(0, 24)}…`);
  await ctx.close();
}

// --- E) Bez mapové knihovny nezbyde prázdný rám -----------------------
{
  const { ctx, p } = await detail({ zivi: [], bezLeafletu: true });
  await p.locator('#pzm').scrollIntoViewIfNeeded().catch(() => {});
  await p.waitForTimeout(8000);   // kód na knihovnu chvíli čeká, pak to vzdá
  const stav = await p.evaluate(() => {
    const o = document.getElementById('pzm');
    return { nahrada: !!(o && o.classList.contains('pzm-nahrada')),
      obrazek: !!(o && o.querySelector('svg.opp-map')),
      vyska: o ? Math.round(o.getBoundingClientRect().height) : 0 };
  });
  pravda('bez mapové knihovny se ukáže nehybný snímek', stav.nahrada && stav.obrazek,
    `náhrada ${stav.nahrada}, snímek ${stav.obrazek}`);
  pravda('a není to prázdný rám', stav.vyska > 120, `vysoké ${stav.vyska} px`);
  await ctx.close();
}

/* --- DETAIL DRAŽBY -------------------------------------------------
 * Byl chudší než detail prodeje: jednořádkový odpočet „Termín za
 * 16 dní" a nic víc. Kdo zvažuje dražbu, potřebuje vědět, kdy to je,
 * za kolik se začíná, kolik se skládá dopředu a kde jsou závazné
 * podmínky. Datum a vyvolávací cenu máme u všech 104 dražeb
 * i exekucí; DRAŽEBNÍ JISTOTU nemáme u ani jedné — a právě proto se
 * o ní musí říct, kde je, místo aby se odhadla. Odhadnutá jistota by
 * byla horší než žádná: podle ní se posílají peníze.
 */
/* Pojistka: bez dražby s budoucím termínem by celý oddíl mlčky
   vynechal a zkouška by o detailu dražby netvrdila nic. */
pravda('v datech je aspoň jedna dražba s termínem v budoucnu', !!DRAZBA,
  'žádná — oddíl o detailu dražby by se přeskočil a nic by neověřil');
if (DRAZBA) {
  const { ctx, p } = await detail({ zivi: [HOST.katastr], cil: DRAZBA.url });
  const v = await p.evaluate(() => {
    const b = document.querySelector('.pz-drazba');
    return b ? { je: true, text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
      odkaz: !!b.querySelector('.pzd-odkaz') } : { je: false };
  });
  pravda('detail dražby má vlastní blok, ne jen řádek s termínem', v.je === true,
    'blok .pz-drazba se nevykreslil');
  if (v.je) {
    const m = /(\d{4})-(\d{2})-(\d{2})/.exec(DRAZBA.d.extra || '');
    const MES = ['ledna', 'února', 'března', 'dubna', 'května', 'června',
      'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
    const kdy = m ? `${+m[3]}. ${MES[+m[2] - 1]} ${m[1]}` : '';
    pravda('a stojí v něm datum dražby, ne jen „za N dní"',
      kdy && v.text.indexOf(kdy) >= 0, `čekáno „${kdy}", blok říká: „${v.text.slice(0, 120)}"`);
    pravda('a vyvolávací cena', /Vyvolávací cena/.test(v.text), v.text.slice(0, 120));
    /* Tohle je ta poctivá část: jistotu v datech nemáme, tak se řekne,
       kde ji hledat. Kdyby se tu jednou objevilo číslo, znamenalo by to,
       že si ho někdo vymyslel. */
    pravda('a u jistoty se pošle pro vyhlášku, místo aby se hádala',
      /Dražební jistotu/.test(v.text) && /vyhláška/i.test(v.text)
        && !/jistota\s*[:\s]\s*\d/i.test(v.text),
      v.text.slice(0, 200));
    pravda('a vede odsud odkaz na podmínky u dražebníka', v.odkaz === true,
      'blok o dražbě neodkazuje nikam');
  }
  await ctx.close();
}

/* --- KOLIK TOHO STRÁNKA UKÁŽE NAJEDNOU ----------------------------
 *
 * Kdo si pozemek rozklikne, chce nejdřív cenu, výměru, místo a kam se pro
 * něj jít podívat. Rádce „Co byste měli vědět" je užitečný, ale je to zeď
 * obecného textu: změřeno na telefonu měl detail 3 218 px a samotný rádce
 * z toho 1 050, tedy třetinu stránky. Proto je zabalený a otevře se na
 * klepnutí. Tmavá verze téhož bloku (karta na mapě) v <details> byla
 * odjakživa; tahle světlá jediná ne.
 */
{
  const { ctx, p } = await detail({});
  await p.waitForTimeout(1200);
  const v = await p.evaluate(() => {
    const obal = document.querySelector('.pz-gtk-obal');
    const sum = obal && obal.querySelector('summary');
    const rady = obal ? obal.querySelectorAll('.g-row').length : 0;
    const r = sum ? sum.getBoundingClientRect() : null;
    return {
      jeObal: !!obal,
      jeDetails: !!obal && obal.tagName.toLowerCase() === 'details',
      zavreno: obal ? !obal.hasAttribute('open') : null,
      radu: rady,
      nadpisVSouhrnu: !!(sum && sum.querySelector('h2')),
      souhrnText: sum ? (sum.textContent || '').trim().replace(/\s+/g, ' ') : '',
      vyskaSouhrnu: r ? Math.round(r.height) : 0,
      vyskaZavreno: document.body.scrollHeight,
    };
  });
  pravda('rádce na stránce pozemku je zabalený do rozbalovacího bloku', v.jeObal && v.jeDetails,
    v.jeObal ? 'je to ' + v.jeDetails : 'blok .pz-gtk-obal na stránce není');
  pravda('a je zavřený, dokud na něj člověk neklepne', v.zavreno === true,
    'otevírá se rovnou, takže se stránkou zase prodlouží');
  pravda('rádce má co ukázat (jinak zkouška nic neměří)', v.radu >= 3,
    'rad je jen ' + v.radu + ' — pak je jedno, jestli je blok zabalený');
  pravda('v souhrnu zůstal nadpis (ať se nerozpadne osnova stránky)', v.nadpisVSouhrnu);
  pravda('a souhrn říká, kolik se toho pod ním skrývá', /\d+\s*(věc|věci|věcí)/.test(v.souhrnText),
    'v souhrnu stojí „' + v.souhrnText + '"');
  pravda('souhrn se dá pohodlně trefit prstem (aspoň 44 px)', v.vyskaSouhrnu >= 44,
    'je vysoký ' + v.vyskaSouhrnu + ' px');

  // A že to opravdu zkracuje: otevřít a porovnat.
  const po = await p.evaluate(() => {
    const o = document.querySelector('.pz-gtk-obal');
    if (o) o.open = true;
    return new Promise((r) => setTimeout(() => r({
      vyskaOtevreno: document.body.scrollHeight,
      radyVidet: [...document.querySelectorAll('.pz-gtk .g-row')].filter((e) => e.getBoundingClientRect().height > 0).length,
    }), 300));
  });
  const uspora = po.vyskaOtevreno - v.vyskaZavreno;
  pravda(`zavřený rádce ušetří pořádný kus stránky (${uspora} px)`, uspora >= 400,
    'rozdíl je jen ' + uspora + ' px — pak to zabalení nestojí za klepnutí navíc');
  pravda('po otevření jsou rady vidět', po.radyVidet >= 3, 'vidět jich je ' + po.radyVidet);
  await ctx.close();
}

/* --- KDO NA POZEMEK KLEPNE NA MAPĚ, MÁ VIDĚT TOTÉŽ -----------------
 *
 * Mapa předá pozemek přes sessionStorage('pk_open'), aby stránka nebyla
 * chvíli prázdná. Ten handoff nesl jen dvanáct polí — a chyběly zrovna
 * ty, které se na stránce vypisují: site (sítě z inzerátu, 1 208
 * nabídek) a podil se zlomkem (kupuje se jen zlomek pozemku, 528
 * nabídek). Druhé vykreslení se navíc přeskakovalo, takže co v handoffu
 * nebylo, na stránce nikdy nebylo: kdo na pozemek klepl na mapě, viděl
 * HORŠÍ stránku než ten, kdo si tentýž odkaz otevřel přímo — a stačilo
 * zmáčknout F5, aby se chybějící sekce objevily.
 * Zkouší se to tou horší cestou: podstrčí se ochuzený handoff (jak ho
 * mapa psala dřív) a stránka stejně musí být celá.
 */
{
  const cil = najdi((x) => Array.isArray(x.site) && x.site.length >= 2 && x.podil);
  pravda('v datech je pozemek se sítěmi i podílem (jinak zkouška nic neměří)', !!cil,
    'žádná nabídka nemá obojí — zkouška by neporovnala nic');
  if (cil) {
    const ochuzeny = {
      place: cil.d.place, okres: cil.d.okres, parcel: cil.d.parcel, druh: cil.d.druh,
      price: cil.d.price, area: cil.d.area, type: cil.d.type, lat: cil.d.lat, lng: cil.d.lng,
      extra: cil.d.extra, url: cil.d.url,
    };
    const { ctx, p, padlo } = await detail({ cil: cil.url, handoff: ochuzeny,
      pomalaData: true, pomalyLeaflet: true, rovnouKMape: true });
    await p.waitForTimeout(2600);
    const v = await p.evaluate(() => ({
      chips: [...document.querySelectorAll('.pz-feat')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
      radky: [...document.querySelectorAll('.pz-spec')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
      /* Od 17. 10. může podíl stát v DLAŽDICI místo v řádku tabulky
         (viz „čtvrtá dlaždice" v js/pozemek.js). Měří se proto obojí:
         jde o to, že se o podílu člověk dozví, ne kterým prvkem. */
      dlazdice: [...document.querySelectorAll('.pz-klic')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    }));
    pravda('po klepnutí z mapy jsou na stránce sítě z inzerátu', v.chips.length > 0,
      'sekce „Sítě a vybavení" je prázdná — stránka zůstala na tom, co přišlo z mapy');
    pravda('a stojí na ní i spoluvlastnický podíl (řádkem, nebo dlaždicí)',
      v.radky.concat(v.dlazdice).some((r) => /podíl/i.test(r)),
      `řádky: ${v.radky.join(' | ').slice(0, 120)} // dlaždice: ${v.dlazdice.join(' | ').slice(0, 120)}`);
    /* DVĚ VYKRESLENÍ = DVĚ PŘÍPRAVY MAPY. Příprava čeká, až se rám
       dostane do zorného pole, a pak dotahuje Leaflet; když druhé
       vykreslení začne dřív, než knihovna dorazí, počkají si na ni obě
       a obě pak zavolají L.map() na tomtéž rámu. Leaflet na to odpoví
       „Map container is already initialized" a stránka skončí chybou —
       přesně to jsem si tímhle překreslováním sám způsobil. */
    /* K rámu se odrolovalo samo (rovnouKMape) — tady se jen dočká
       pomalé knihovny. */
    await p.waitForTimeout(2600);
    const mapa = await p.evaluate(() => ({
      kontejneru: document.querySelectorAll('#pzm .leaflet-container').length,
      dlazdic: document.querySelectorAll('#pzm img.leaflet-tile').length,
    }));
    pravda('dvojí vykreslení nezaloží mapu dvakrát', mapa.kontejneru === 1,
      `rámů s mapou: ${mapa.kontejneru}`);
    pravda('a stránka přitom nespadne', padlo.length === 0, padlo.join(' | '));
    await ctx.close();
  }
}

/* --- PROHLÍDNUTÍ POZEMKU SE MUSÍ NĚKDE PROJEVIT ---------------------
 *
 * Dvě věci visely na jednom místě, kam se nedalo dojít. Mapa měla kdysi
 * vlastní panel s detailem (showDetail v js/main.js); ten si zapisoval
 * „Naposledy prohlédnuté" a u inzerátů od majitelů počítal zhlédnutí.
 * Jenže klepnutí na pozemek dnes vede na jeho vlastní stránku a jediné,
 * co showDetail ještě volá, je pruh „Naposledy prohlédnuté" — do kterého
 * se dostane jen to, co showDetail zapsal. Kruh bez vstupu: pruh se
 * nikdy neukázal a zhlédnutí zůstala na nule, zatímco profil slibuje
 * „Zhlédnutí celkem". Ani jedna z těch věcí neměla zkoušku.
 */
{
  const cil = najdi(() => true);
  const { ctx, p } = await detail({ cil: cil.url });
  await p.waitForTimeout(1500);
  const zapsano = await p.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('pk_recent_v1') || '[]'); } catch (e) { return null; }
  });
  const klic = [cil.d.place || '', cil.d.parcel || '', cil.d.okres || '',
    cil.d.lat.toFixed(3), cil.d.lng.toFixed(3)].join('|');
  pravda('prohlédnutý pozemek se zapíše mezi „Naposledy prohlédnuté"',
    Array.isArray(zapsano) && zapsano[0] === klic,
    `v paměti je ${JSON.stringify(zapsano)}, čekal se klíč „${klic}"`);
  await ctx.close();
}

/* --- ZHLÉDNUTÍ U INZERÁTU OD MAJITELE -------------------------------
 * Profil slibuje „Zhlédnutí celkem". Počítalo se to v panelu, kam se
 * nedalo dojít (viz výš), takže tam stála nula. Počítá se jednou za
 * návštěvu — obnovení stránky číslo nenafoukne — a jen u inzerátů od
 * majitelů; u stažené nabídky není co počítat ani komu to ukázat.
 */
{
  const LID = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const majitel = {
    place: 'Zkušební zhlédnutí', okres: 'Kolín', parcel: '2/2', druh: 'stavební pozemek',
    price: 750000, area: 1000, type: 'majitel', lat: 50.111, lng: 15.111,
    extra: 'od majitele', _lid: LID,
  };
  const klic = [majitel.place, majitel.parcel, majitel.okres].join('|');
  const adresa = `pozemek.html?p=${encodeURIComponent(klic)}&ll=${majitel.lat},${majitel.lng}`;
  const { ctx, p } = await detail({ cil: adresa, handoff: majitel });
  await p.waitForTimeout(1500);
  const prvni = await (await fetch(`${BASE}/zkouska/zhlednuti`)).json().catch(() => ({}));
  pravda('otevření inzerátu od majitele započítá zhlédnutí', prvni[LID] === 1,
    `server napočítal ${JSON.stringify(prvni)}`);
  // Obnovení stránky ve stejné návštěvě už počítat nesmí.
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1800);
  const druhy = await (await fetch(`${BASE}/zkouska/zhlednuti`)).json().catch(() => ({}));
  pravda('a obnovení stránky číslo nenafoukne', druhy[LID] === 1,
    `po obnovení ${JSON.stringify(druhy)}`);
  await ctx.close();
}

/* --- POPIS OD MAJITELE MUSÍ BÝT VIDĚT -------------------------------
 *
 * Formulář u toho pole píše „nepovinné — ale hodně pomůže zájemcům",
 * kontrola po něm chce aspoň větu a server ho uloží. A v celém webu
 * nebylo ani jedno místo, které by ho vypsalo: majitel psal text, který
 * nikdo nikdy neuvidí. K tomu se cestou střihl na 600 znaků, ačkoli
 * formulář i server jich povolují 2 000.
 */
{
  const dlouhy = 'První odstavec o pozemku. ' + 'Rovinatý terén na okraji obce. '.repeat(24)
    + '\n\nDruhý odstavec: územní plán a okolí.';
  /* Inzerát od majitele ve statických datech NENÍ — stránka ho zná jen
     z handoffu. Zkouška to tak i staví: vymyšlené místo a souřadnice
     o desetinu stupně vedle (≈ 11 km), aby si stránka nespletla pozemek
     s nějakým stahovaným v okolí. */
  const sousedni = najdi(() => true);
  const majitel = {
    place: 'Zkušební pozemek od majitele', okres: sousedni.d.okres, parcel: '1/1',
    druh: 'stavební pozemek', price: 900000, area: 1200, type: 'majitel',
    lat: Number((sousedni.d.lat + 0.1).toFixed(5)), lng: Number((sousedni.d.lng + 0.1).toFixed(5)),
    extra: 'od majitele', description: dlouhy,
  };
  const klicMajitele = [majitel.place, majitel.parcel, majitel.okres].join('|');
  const { ctx, p } = await detail({
    cil: `pozemek.html?p=${encodeURIComponent(klicMajitele)}&ll=${majitel.lat},${majitel.lng}`,
    handoff: majitel,
  });
  await p.waitForTimeout(1600);
  const v = await p.evaluate(() => {
    const box = document.querySelector('.pz-popis');
    return {
      je: !!box,
      odstavcu: box ? box.querySelectorAll('p').length : 0,
      delka: box ? box.textContent.trim().length : 0,
      nadpisy: [...document.querySelectorAll('.pz-sect-h')].map((h) => h.textContent.trim()),
    };
  });
  pravda('popis od majitele je na stránce vidět', v.je,
    `nadpisy na stránce: ${v.nadpisy.join(' | ')}`);
  pravda(`a celý, ne střižený na 600 znaků (${v.delka} znaků)`, v.delka > 700,
    'text je kratší než odeslaný — někde se po cestě střihl');
  pravda(`a odstavce zůstaly odstavci (${v.odstavcu})`, v.odstavcu >= 2,
    'celý text splynul do jednoho bloku, i když ho člověk psal po odstavcích');
  await ctx.close();
}

/* --- SÍTĚ Z TEXTU INZERÁTU SE MUSÍ DOSTAT I NA STRÁNKU POZEMKU ------
 *
 * Sítě se k pozemku dostanou dvěma cestami: u stažených nabídek je
 * z textu inzerátu vytáhne js/vybaveni.js a uloží KLÍČE do d.site,
 * u nabídek od majitele je zaškrtne člověk a uloží se POPISKY do
 * d.features. Stránka pozemku znala jen d.features — takže u 1 208
 * nabídek z 1 971 (61 %) o elektřině, vodě, plynu ani příjezdu
 * nenapsala ani slovo, ačkoli karta na mapě je ukazovala. Karta je
 * přehled, stránka je místo, kde se člověk rozhoduje; chybět to má
 * spíš na kartě než tam.
 */
{
  const seSitemi = najdi((x) => Array.isArray(x.site) && x.site.length >= 2);
  pravda('v datech je pozemek, u kterého robot našel sítě (jinak zkouška nic neměří)', !!seSitemi,
    'žádná nabídka nemá d.site — pak se nedá poznat, jestli se zobrazují');
  if (seSitemi) {
    const { ctx, p } = await detail({ cil: seSitemi.url });
    await p.waitForTimeout(1200);
    /* MEZERY SE SJEDNOTÍ UŽ PŘI ČTENÍ. Nadpis „Sítě a vybavení" i věta
       o zdroji projdou českou sazbou, takže v nich stojí nezlomitelná
       mezera — a `includes('Sítě a vybavení')` ji nenajde. Zkouška se
       ptá na SLOVA; `\s` v JavaScriptu nezlomitelnou mezeru zahrnuje,
       takže stačí jedno nahrazení na místě, kde se text čte. U `chips`
       to tu bylo odjakživa, a právě proto ta kontrola nepadla. */
    const v = await p.evaluate(() => {
      const t = (e) => ((e || {}).textContent || '').replace(/\s+/g, ' ').trim();
      return {
        nadpisy: [...document.querySelectorAll('.pz-sect-h')].map(t),
        chips: [...document.querySelectorAll('.pz-feat')].map(t),
        zdroj: t(document.querySelector('.pz-feat-zdroj')),
      };
    });
    const ocekavane = seSitemi.d.site.map((k) => ({ elektrina: 'Elektřina', voda: 'Voda',
      kanalizace: 'Kanalizace', plyn: 'Plyn', cesta: 'Příjezd' }[k] || k));
    pravda('stránka pozemku má sekci „Sítě a vybavení"', v.nadpisy.includes('Sítě a vybavení'),
      `nadpisy na stránce: ${v.nadpisy.join(' | ') || '(žádné)'}`);
    pravda(`a jsou v ní všechny sítě z inzerátu (${ocekavane.join(', ')})`,
      ocekavane.every((n) => v.chips.some((c) => c === n)),
      `na stránce je: ${v.chips.join(', ') || '(nic)'}`);
    /* A POCTIVĚ. Robot čte inzerát, nekontroluje pozemek — kdyby to
       stránka vydávala za zjištěný stav, byla by to lež v místě, kde se
       člověk rozhoduje, jestli se pro pozemek rozjede. */
    pravda('a je u nich napsané, odkud jsou', /z textu inzerátu/i.test(v.zdroj),
      `stojí tam „${v.zdroj}"`);
    await ctx.close();
  }
}

/* --- RÁDCE MUSÍ BÝT V INZERÁTU, NE AŽ ZA TLAČÍTKY -------------------
 *
 * Zabalit ho nestačilo. Na telefonu skončil úplně dole, až za „Otevřít
 * v katastru", „Uložit" a „Sdílet" — tedy za místem, kde člověk stránku
 * opouští. A vypadal jako popisek sekce: šedý nadpis verzálkami o 11,5 px.
 * Kdo se tam doroloval, nepoznal, že se na to dá klepnout, a šel pryč.
 * Měří se proto obojí: KDE to na telefonu je a jestli to vypadá jako
 * ovládací prvek. Pořadí v HTML by nestačilo — rozhoduje, kde to skončí
 * na obrazovce.
 */
{
  const { ctx, p } = await detail({ viewport: { width: 390, height: 844 } });
  await p.waitForTimeout(1200);
  const v = await p.evaluate(() => {
    const y = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return Math.round(r.top + window.scrollY); };
    const sum = document.querySelector('.pz-gtk-sum');
    const h2 = sum && sum.querySelector('.pz-sect-h');
    const st = h2 ? getComputedStyle(h2) : null;
    const r = sum ? sum.getBoundingClientRect() : null;
    return {
      yRadce: y(sum),
      yAkce: y(document.querySelector('.pz-actions')),
      yCta: y(document.querySelector('.pz-cta')),
      vyska: r ? Math.round(r.height) : 0,
      text: sum ? (sum.textContent || '').replace(/\s+/g, ' ').trim() : '',
      velikostNadpisu: st ? parseFloat(st.fontSize) : 0,
      verzalky: st ? st.textTransform : '',
      celaStranka: document.body.scrollHeight,
    };
  });
  pravda('rádce stojí nad tlačítky „Uložit / Sdílet", ne až za nimi',
    v.yRadce !== null && v.yAkce !== null && v.yRadce < v.yAkce,
    `rádce je na ${v.yRadce} px, tlačítka na ${v.yAkce} px`);
  pravda('a nad hlavním tlačítkem, tedy uvnitř toho, co si člověk o pozemku čte',
    v.yCta !== null && v.yRadce !== null && v.yRadce < v.yCta,
    `rádce je na ${v.yRadce} px, hlavní tlačítko na ${v.yCta} px`);
  pravda(`na telefonu je v první polovině stránky (${v.yRadce} z ${v.celaStranka} px)`,
    v.yRadce !== null && v.yRadce < v.celaStranka / 2,
    'pořád je až dole — tam na něj nikdo neklepne');
  pravda('souhrn se vejde na jeden řádek i na úzký telefon',
    v.vyska > 0 && v.vyska <= 64, `je vysoký ${v.vyska} px, tedy se zalamuje`);
  pravda('a je na něm napsané, že se dá rozbalit', /Rozbalit/.test(v.text),
    `v souhrnu stojí „${v.text}"`);
  pravda('nadpis v souhrnu není šedý popisek verzálkami',
    v.velikostNadpisu >= 14 && v.verzalky === 'none',
    `${v.velikostNadpisu} px, text-transform: ${v.verzalky} — takhle to vypadá jako nadpis sekce, ne jako tlačítko`);
  const po = await p.evaluate(() => {
    const o = document.querySelector('.pz-gtk-obal');
    if (o) o.open = true;
    return new Promise((r) => setTimeout(() => r(
      ((document.querySelector('.pz-gtk-sum') || {}).textContent || '').replace(/\s+/g, ' ').trim()
    ), 250));
  });
  pravda('a po otevření nabízí „Skrýt"', /Skrýt/.test(po), `v souhrnu stojí „${po}"`);
  await ctx.close();
}

/* --- ULOŽENÉ POZEMKY: OBĚ POLOVINY WEBU MUSÍ MÍT TENTÝŽ KLÍČ ------
 *
 * Mapa (js/main.js) i stránka pozemku (js/pozemek.js) zapisují uložené
 * pozemky do TÉHOŽ úložiště pk_fav_v1. Stránka k tomu dlouho brala
 * krátký klíč (obec, parcela, okres) místo toho se souřadnicemi, takže:
 *   • pozemek uložený na mapě se na jeho stránce netvářil jako uložený
 *     a šel do seznamu podruhé, pod druhým klíčem;
 *   • a ten krátký klíč navíc nerozliší ani samotné pozemky — v datech
 *     má 1 957 pozemků jen 1 265 různých krátkých klíčů a ve 310
 *     případech padne víc pozemků na jeden. „Úštěk|—|Litoměřice" jsou
 *     čtyři různé pozemky za 13 500, 140 000, 385 000 a 269 000 Kč,
 *     takže uložením jednoho se označily všechny čtyři.
 */
{
  const zdrojStranky = readFileSync('js/pozemek.js', 'utf8');
  const zdrojMapy = readFileSync('js/main.js', 'utf8');
  /* TŘETÍ KOLO TÉHOŽ PROBLÉMU. Nejdřív se tu hlídalo, že stránka
     nebere krátký klíč (bez souřadnic), potom že bere pkeyPlny. Ani ten
     ale nestačil: 26 klíčů sedí na 59 nabídek a v Jirnech je pod jedním
     pět parcel za 6,6 až 11,2 milionu. Obě poloviny teď musí sahat po
     PKKlic.klicPozemku (pkey + výměra) — a hlavně po TÉMŽE, protože
     zapisují do jednoho úložiště. Jak se to projeví uživateli, zkouší
     scripts/test-klic-ulozenych.mjs; tady se hlídá jen ta shoda. */
  /* ČTE SE TĚLO FUNKCE, NE CELÝ SOUBOR. Dřív tu stál regex na doslovný
     zápis `arr.push(window.PKKlic.klicPozemku(d))` — a spadl v den, kdy
     si toggleFav nový klíč uložila do proměnné. Musela: posílá ho i na
     účet (js/ulozene-ucet.js). Doslovný zápis ale není to, o co jde;
     jde o to, ODKUD se klíč bere a že se ukládá týž. */
  const telo = (zdroj, jmeno) => {
    const i = zdroj.indexOf('function ' + jmeno + '(');
    if (i < 0) return '';
    const od = zdroj.indexOf('{', i);
    let hl = 0;
    for (let j = od; j < zdroj.length; j++) {
      if (zdroj[j] === '{') hl++;
      else if (zdroj[j] === '}') { hl--; if (hl === 0) return zdroj.slice(od, j + 1); }
    }
    return '';
  };
  /* Nový klíč smí vzniknout JEDINĚ z PKKlic.klicPozemku a uložit se musí
     přesně ten (ne přepočítaný podruhé, ne hrubý pkey). */
  const ukladaSpravne = (t) => /PKKlic\.klicPozemku\(d\)/.test(t)
    && /(?:var|let|const)\s+klic\s*=\s*[^;]*PKKlic\.klicPozemku\(d\)/.test(t)
    && /push\(klic\)/.test(t)
    && !/push\(\s*pkey/.test(t);
  const tStranka = telo(zdrojStranky, 'toggleFav');
  const tMapa = telo(zdrojMapy, 'toggleFav');
  pravda('stránka pozemku ukládá pod klicPozemku, ne pod hrubý klíč',
    /PKKlic\.jeMezi\(favs\(\), d\)/.test(telo(zdrojStranky, 'isFav'))
    && ukladaSpravne(tStranka),
    'isFav/toggleFav v js/pozemek.js nepoužívají PKKlic.klicPozemku — uložené se rozejdou s mapou');
  pravda('a mapa taky',
    /PKKlic\.jeMezi\(favs, d\)/.test(telo(zdrojMapy, 'isFav'))
    && ukladaSpravne(tMapa),
    'isFav/toggleFav v js/main.js nepoužívají PKKlic.klicPozemku');
  /* A OBĚ POLOVINY MUSÍ POSLAT TÝŽ KLÍČ NA ÚČET. Kdyby jedna poslala
     přepočítaný a druhá uložený, rozešly by se dva seznamy téhož —
     tentokrát mezi prohlížečem a účtem. */
  pravda('a obě hlásí změnu na účet tím samým klíčem',
    /PKUlozeneUcet\.zmena\(klic,/.test(tStranka) && /PKUlozeneUcet\.zmena\(klic,/.test(tMapa),
    'toggleFav neposílá na účet klíč, pod kterým uložil (js/ulozene-ucet.js)');
  pravda('a obě poloviny sahají do téhož úložiště (proto na tom záleží)',
    /pk_fav_v1/.test(zdrojStranky) && /pk_fav_v1/.test(zdrojMapy),
    'kdyby si každá polovina vedla vlastní seznam, tohle by nebyl problém — a tahle zkouška by neměla smysl');

  /* Že klíč se souřadnicemi opravdu rozlišuje lépe, se neodhaduje —
     spočítá se na skutečných datech. Kdyby kolize u krátkého klíče
     zmizely, tahle zkouška přestane měřit to, o co jde, a je potřeba
     ji přepsat, ne smazat. */
  const kratke = {}, dlouhe = {};
  const vsechny = JSON.parse(readFileSync('data/opportunities.json', 'utf8')).opportunities || [];
  vsechny.forEach((d) => {
    const k3 = [d.place || '', d.parcel || '', d.okres || ''].join('|');
    const la = (typeof d.lat === 'number') ? d.lat.toFixed(3) : '';
    const ln = (typeof d.lng === 'number') ? d.lng.toFixed(3) : '';
    const k5 = [d.place || '', d.parcel || '', d.okres || '', la, ln].join('|');
    kratke[k3] = (kratke[k3] || 0) + 1;
    dlouhe[k5] = (dlouhe[k5] || 0) + 1;
  });
  const koliziK = Object.values(kratke).filter((n) => n > 1).length;
  const koliziD = Object.values(dlouhe).filter((n) => n > 1).length;
  pravda(`vzorek dat na to srovnání je (${vsechny.length} pozemků)`, vsechny.length > 500,
    `pozemků ${vsechny.length}`);
  /* POMĚR „PĚTKRÁT MÍŇ" TU STÁL DO 9. 11. A ZESTÁRL.
     Nebyl to špatný odhad, ale měřil něco, co se mění s každým novým
     zdrojem: souřadnice se zaokrouhlují na tři desetinná místa (asi
     110 m) a zdroje, které polohu znají jen podle obce — dražby
     z registrů, nabídky státu —, tím padnou na týž bod bez ohledu na
     délku klíče. Naměřeno 9. 11.: krátký 429 kolizí, dlouhý 189,
     tedy 2,3× líp místo pěti.
     Měří se proto to, o co doopravdy jde: delší klíč musí rozlišovat
     LÉPE, a zbylé kolize smí být jen mezi nabídkami BEZ parcelního
     čísla. Kdyby se na jeden klíč sešly dvě nabídky, z nichž aspoň
     jedna parcelní číslo má, znamená to, že se dvě KONKRÉTNÍ parcely
     slily v jednu — a uložený pozemek by vedl na cizí nabídku.
     Naměřeno: 189 kolizních skupin, 705 nabídek, a ani v jedné
     skupině není nabídka s parcelním číslem. */
  const beParcely = (o) => { const p = String(o.parcel || '').trim(); return !p || p === '—'; };
  const sklouzle = {};
  vsechny.forEach((d) => {
    const la = (typeof d.lat === 'number') ? d.lat.toFixed(3) : '';
    const ln = (typeof d.lng === 'number') ? d.lng.toFixed(3) : '';
    const k5 = [d.place || '', d.parcel || '', d.okres || '', la, ln].join('|');
    (sklouzle[k5] = sklouzle[k5] || []).push(d);
  });
  const skupiny = Object.entries(sklouzle).filter(([, v]) => v.length > 1);
  const sCislem = skupiny.filter(([, v]) => v.some((o) => !beParcely(o)));
  pravda(`krátký klíč pozemky nerozlišuje (${koliziK} kolizí), klíč se souřadnicemi líp (${koliziD})`,
    koliziK > 50 && koliziD < koliziK,
    `krátký ${koliziK}, dlouhý ${koliziD} — pokud se to srovnalo, přepiš tuhle zkoušku`);
  pravda(`a žádná z ${skupiny.length} zbylých kolizí neslučuje nabídky s parcelním číslem`,
    sCislem.length === 0,
    'slučuje: ' + sCislem.slice(0, 3).map(([k, v]) => k + ' → ' + v.map((o) => o.parcel).join(', ')).join(' | '));

  /* A TOTÉŽ CHOVÁNÍM, ne čtením zdroje: stránka se otevře jen s klíčem
     v adrese a BEZ souřadnic (&ll=). Pak je porovnání klíče jediná cesta,
     jak pozemek najít — náhradní „nejbližší bod do 500 m" se bez
     souřadnic spustit nedá. Dokud se klíč porovnával krátkým pkey,
     ukázalo se tu „Pozemek nenalezen". */
  const jednoznacny = Object.entries(dlouhe).find(([, n]) => n === 1);
  if (jednoznacny) {
    const klic = jednoznacny[0];
    const cekanaObec = klic.split('|')[0];
    const ctxK = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
    // Cizí služby (mapové vrstvy, fonty) sem netahat — jde jen o to, jaký
    // pozemek stránka podle klíče najde.
    await ctxK.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
      if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
      return r.abort();
    });
    const q = await ctxK.newPage();
    await q.goto(`${BASE}/pozemek.html?p=` + encodeURIComponent(klic), { waitUntil: 'domcontentloaded' });
    await q.waitForTimeout(2800);
    /* HLAVIČKA STRÁNKY JE OD 27. 12. 2026 DVOUŘÁDKOVÁ, jako na kartě
       v nabídce: v H1 stojí, CO se prodává („Prodej vodní plochy
       660 m²"), a hned pod ním v .pz-okres, KDE to je. Název místa
       se proto hledá v celé hlavičce, ne jen v H1. */
    const nadpis = await q.evaluate(() => [
      (document.querySelector('h1') || {}).textContent || '',
      (document.querySelector('.pz-okres') || {}).textContent || '',
    ].join(' · ').trim());
    pravda('pozemek se najde podle klíče z adresy i bez souřadnic',
      nadpis.indexOf(cekanaObec) >= 0,
      `čekáno „${cekanaObec}", na stránce „${nadpis.slice(0, 60)}"`);
    await ctxK.close();
  } else {
    pravda('je z čeho vybrat jednoznačný klíč (jinak zkouška výš nic neměří)', false,
      'všechny klíče se souřadnicemi kolidují — to by bylo samo o sobě divné');
  }

  /* A NAKONEC to, co zkouška výš nezachytí: ta se dívá jen na obec
     v nadpisu, takže projde i tehdy, když stránka vybere ze stejné obce
     jiný pozemek. Přesně to dělal krátký klíč. Vybere se proto skupina
     pozemků se shodným krátkým klíčem (obec, parcela, okres) a z ní
     schválně ten, který v datech NENÍ první; odkaz nese úplný klíč.
     Kdyby se rozhodovalo krátkým klíčem, ukázala by se cena prvního
     pozemku skupiny — obec by sedla, pozemek ne. Vyzkoušeno: při
     porovnávání krátkým klíčem tahle zkouška padne, ta nad ní projde. */
  {
    const skupiny = {};
    vsechny.forEach((d, i) => {
      const k3 = [d.place || '', d.parcel || '', d.okres || ''].join('|');
      (skupiny[k3] = skupiny[k3] || []).push({ d, i });
    });
    // Skupina, kde se členové poznají podle ceny, a bereme jiného než prvního.
    let vybrany = null, prvni = null;
    Object.values(skupiny).forEach((g) => {
      if (vybrany || g.length < 2) return;
      const ceny = g.map((x) => x.d.price);
      if (ceny.some((c) => !c) || new Set(ceny).size !== g.length) return;
      prvni = g[0].d;
      vybrany = g[g.length - 1].d;
    });
    if (vybrany) {
      const klic = [vybrany.place || '', vybrany.parcel || '', vybrany.okres || '',
        vybrany.lat.toFixed(3), vybrany.lng.toFixed(3)].join('|');
      const ctxP = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
      await ctxP.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
        if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
        return r.abort();
      });
      const q = await ctxP.newPage();
      /* ADRESA SE SKLÁDÁ TAK, JAK JI SKLÁDÁ WEB — včetně `&v=` (výměra)
         a `&ll=` (souřadnice). Do 4. 11. si ji tahle zkouška složila
         jen z `?p=` a pak produkt obvinila, že ukazuje cizí cenu.
         Produkt má přitom pravdu: pod jedním krátkým KLÍČEM leží dvě
         různé nabídky (naměřeno: Libavské Údolí, parcela 127/21,
         totožné souřadnice, 316 m²/6 320 Kč a 151 m²/3 020 Kč)
         a rozlišit je jde jen tím, co je v odkazu navíc. Stránka to
         umí a odkazy to nesou — zkouška to neuměla.
         Je to týž omyl jako dnes u test-nove-pozemky a test-mapa-webu:
         hlídač, který neumí to, co umí web, hlásí jako chybu právě tu
         práci, kvůli které vznikl (§378). */
      const adresa = `${BASE}/pozemek.html?p=` + encodeURIComponent(klic)
        + '&ll=' + vybrany.lat + ',' + vybrany.lng
        + (isFinite(vybrany.area) ? '&v=' + Math.round(vybrany.area) : '');
      await q.goto(adresa, { waitUntil: 'domcontentloaded' });
      await q.waitForTimeout(2800);
      const cena = await q.evaluate(() => {
        const el = document.querySelector('.pz-price .pv');
        return el ? (el.textContent || '').replace(/\D+/g, '') : '';
      });
      pravda(`u společného krátkého klíče „${vybrany.place}" rozhodne odkaz, ne pořadí v datech`,
        cena === String(vybrany.price),
        `čekána cena ${vybrany.price} Kč, na stránce ${cena || '(nic)'} Kč`
        + ` — první pozemek téže skupiny má ${prvni.price} Kč`);
      /* A ŽE TU VÝMĚRU ODKAZY WEBU OPRAVDU NESOU. Bez toho by kontrola
         výš měřila jen stránku a tiše by prošla i tehdy, kdyby ji
         odkazy přestaly posílat — tedy právě ve stavu, kdy člověk na
         webu dostane cizí cenu. Čte se kód, protože ty tři odkazy se
         skládají ve třech různých místech. */
      for (const [soubor, kde] of [['js/main.js', 'mapa a výpis'],
        ['js/nove-pozemky.js', 'nově přidané'], ['js/porovnani.js', 'porovnání']]) {
        const kod = readFileSync(pathx.join(KOREN, soubor), 'utf8');
        pravda(`odkaz na pozemek nese výměru (${kde})`,
          /'&v=' \+ Math\.round\(d\.area\)/.test(kod),
          `${soubor}: bez &v= vede odkaz na první pozemek téhož klíče`);
      }
      await ctxP.close();
    } else {
      pravda('je skupina pozemků se stejným krátkým klíčem a různými cenami (jinak zkouška nic neměří)', false,
        'žádná se nenašla — krátký klíč už možná pozemky rozlišuje a tahle zkouška je na přepsání');
    }
  }
}

/* --- INZERÁT OD MAJITELE Z ROZESLANÉHO ODKAZU -----------------------
 *
 * Inzerát od majitele NENÍ ve statických datech (data/opportunities.json)
 * — leží v databázi. Stránka pozemku ji nečetla, takže inzerát se otevřel
 * jedině klepnutím na mapě, kde se pozemek předá přes sessionStorage. Po
 * obnovení stránky, ze záložky nebo z odkazu, který majitel poslal
 * zájemci, spadla stránka do náhradní cesty „nejbližší pozemek do 500 m"
 * a ukázala CIZÍ nabídku — jinou cenu, jinou výměru, jiné místo — nebo
 * „Pozemek nenalezen". Na sdílení toho odkazu je přitom celý inzerát
 * postavený: tlačítko „Sdílet" je hned pod cenou.
 *
 * Inzerát se proto schválně posadí 200 m od skutečné stažené nabídky —
 * do vzdálenosti, kde ta náhradní cesta zabírá.
 */
{
  const soused = najdi(() => true).d;
  const LID = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  const MAJITEL = {
    id: LID, place: 'Majitelova Lhota', okres: soused.okres, druh: 'stavební pozemek',
    parcel: '77/7', area: 1234, price: 999000,
    lat: soused.lat + 0.002, lng: soused.lng,
    description: 'Rovinatý pozemek hned u lesa.', contact: '777111222',
    photos: [], features: ['Elektřina', 'Voda'], access: 'Zpevněná cesta',
  };
  await fetch(`${BASE}/zkouska/inzerat`, { method: 'POST', body: JSON.stringify(MAJITEL) });

  // Bez handoffu — přesně jako když odkaz přijde e-mailem.
  const { ctx, p } = await detail({ cil: `pozemek.html?l=${LID}` });
  await p.waitForTimeout(1200);
  const videt = await p.evaluate(() => ({
    /* Místo stojí od 27. 12. 2026 v .pz-okres pod nadpisem (viz výš). */
    nadpis: (document.querySelector('.pz-okres') || {}).textContent || '',
    telo: document.body.innerText,
    kanonicka: (document.querySelector('link[rel="canonical"]') || {}).href || '',
  }));
  pravda('inzerát od majitele se otevře i z holého odkazu (bez předání z mapy)',
    videt.nadpis.indexOf(MAJITEL.place) >= 0, `v hlavičce stojí: „${videt.nadpis.trim()}"`);
  pravda('a není to nejbližší stažený pozemek 200 m vedle',
    videt.nadpis.indexOf(soused.place) < 0, `nadpis: „${videt.nadpis.trim()}", soused: „${soused.place}"`);
  pravda('je na ní cena z inzerátu', /999\s* ?\s*000|999 000/.test(videt.telo.replace(/ /g, ' ')),
    videt.telo.slice(0, 200));
  /* Kanonická adresa mířila na pozemek-<okres>-<obec>-<otisk>.html, tedy
     na stránku, kterou generátor u inzerátu od majitele NEVYROBÍ. Týž
     odkaz rozdávalo tlačítko „Sdílet". */
  pravda('kanonická adresa vede na existující stránku, ne na vygenerovaný soubor',
    /\?l=/.test(videt.kanonicka) && !/pozemek-[a-z0-9-]+\.html/.test(videt.kanonicka),
    videt.kanonicka);

  /* KONTAKT NA MAJITELE. Na stránce nebyl žádný — ani zpráva, ani telefon.
     Bydlel v panelu nad mapou, kam se nedá dostat. Formulář kontakt
     vyžaduje, server ho ukládá, public_listings vrací. Věta o zálohách
     pod tlačítky přitom varuje právě před okamžikem, kdy člověk majiteli
     volá: bez kontaktu stála na stránce bez souvislosti. */
  const kontakt = await p.evaluate(() => ({
    zprava: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') || '')
      .find((h) => h.indexOf('zpravy.html?l=') === 0) || '',
    telefon: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') || '')
      .find((h) => h.indexOf('tel:') === 0 || h.indexOf('mailto:') === 0) || '',
    cislo: document.body.innerText.indexOf('777 111 222') >= 0
      || document.body.innerText.indexOf('777111222') >= 0,
    varovani: document.body.innerText.indexOf('zálohu ani rezervační poplatek') >= 0,
  }));
  pravda('na inzerátu od majitele je odkaz „Napsat majiteli"',
    kontakt.zprava.indexOf(LID) > 0, `nalezeno: „${kontakt.zprava}"`);
  pravda('a jeho telefon jde vytočit', kontakt.telefon === 'tel:777111222',
    `nalezeno: „${kontakt.telefon}"`);
  pravda('a je i vypsaný, aby se dal opsat', kontakt.cislo,
    'číslo na stránce vidět není — z odkazu „tel:" se na počítači nedá nic opsat');
  pravda('varování o zálohách u toho kontaktu stojí', kontakt.varovani,
    'věta o zálohách na stránce chybí');
  await ctx.close();

  // A totéž přes starší podobu odkazu (klíč z místa a parcely).
  const klic = [MAJITEL.place, MAJITEL.parcel, MAJITEL.okres,
    MAJITEL.lat.toFixed(3), MAJITEL.lng.toFixed(3)].join('|');
  const b = await detail({ cil: `pozemek.html?p=${encodeURIComponent(klic)}&ll=${MAJITEL.lat},${MAJITEL.lng}` });
  await b.p.waitForTimeout(1200);
  const nadpis2 = await b.p.evaluate(() => (document.querySelector('.pz-okres') || {}).textContent || '');
  pravda('a stejně tak přes starší odkaz „?p=" s klíčem místa',
    nadpis2.indexOf(MAJITEL.place) >= 0, `v hlavičce stojí: „${nadpis2.trim()}"`);
  await b.ctx.close();
}

/* --- STAŽENÁ NABÍDKA NEČEKÁ NA DATABÁZI ------------------------------
 * Živé inzeráty od majitelů leží v databázi a stránka pozemku si je tahá
 * zvlášť. Stažených nabídek je ale přes devatenáct set a s živými inzeráty
 * nemají co dělat — kdyby na ně čekaly, držela by se stránka na statické
 * kostře kvůli něčemu, co se jí netýká. Proto se čeká jen tehdy, když
 * pozemek ve statických datech PŘESNĚ nesedí; a to je právě případ
 * inzerátu od majitele.
 */
{
  const cil = najdi(() => true);
  const { ctx, p } = await detail({ cil: cil.url, pomaleInzeraty: true });
  // detail() sám čeká 1,5 s — tedy míň, než trvá odpověď databáze.
  const nadpis = await p.evaluate(() => (document.querySelector('.pz-okres') || {}).textContent || '');
  pravda('stažená nabídka se vykreslí, i když databáze mlčí',
    nadpis.indexOf((cil.d.place || '').trim()) >= 0,
    `v hlavičce stojí: „${nadpis.trim()}", čekáno místo „${cil.d.place}"`);
  await ctx.close();
}

/* --- N) DVOJČATA: stránka musí i PO NAČTENÍ DAT nést svoje ------------
 *
 * Pozemky, které sdílejí klíč (obec, parcela, okres, souřadnice na tři
 * desetinná místa), mají každý vlastní stránku. Statická kostra v ní je
 * správná vždycky — vypisuje ji generátor z týchž dat. Jenže skript ji
 * po načtení PŘEPÍŠE: hledá si v datech sám sebe a bez rozlišení podle
 * výměry a ceny by vzal prostě první nález, tedy soused. Na stránce by
 * pak stála cizí cena i cizí výměra a poznalo by se to jen tady —
 * v prohlížeči, po přepsání. Statická kontrola (test-stranky-pozemku)
 * čte kostru, tedy právě to, co je v pořádku i s rozbitým skriptem.
 *
 * Měří se na dvojicích s největším rozdílem, ne na všech: jde o třídu
 * chyby, ne o výčet. Ověřeno sabotáží (vyřadit rozlišení podle výměry
 * v js/pozemek.js): 12 ze 47 stránek začne ukazovat cizí údaje.
 */
{
  const gen = await import('./generate-parcel-pages.mjs');
  const PKHd = (await import('node:module')).createRequire(import.meta.url)('../js/hlidani-logika.js');
  const vse = JSON.parse(readFileSync('data/opportunities.json', 'utf8')).opportunities || [];
  const ukazane = PKHd.bezDuplicit(vse.filter((x) => isFinite(x.lat) && isFinite(x.lng) && x.place && x.okres));
  const kl = (x) => [x.place || '', x.parcel || '', x.okres || '', x.lat.toFixed(3), x.lng.toFixed(3)].join('|');
  const podle = new Map();
  for (const x of ukazane) { const k = kl(x); if (!podle.has(k)) podle.set(k, []); podle.get(k).push(x); }
  /* Berou se jen dvojice, kde se liší OBOJÍ — cena i výměra. U dvou
     stejně velkých parcel od jednoho prodejce (Stínava, 7 994 m² za 260
     a 270 tisíc) je shodná výměra na obou stránkách správně a hlásit ji
     jako cizí údaj by byla chyba zkoušky. */
  const dvojice = [...podle.values()]
    .map((cleny) => [...new Map(cleny.map((x) => [(x.price || 0) + '|' + (x.area || 0), x])).values()]
      .sort((a, b) => (a.area || 0) - (b.area || 0) || (a.price || 0) - (b.price || 0)
        || String(a.url || '').localeCompare(String(b.url || ''))))
    .filter((v) => v.length > 1
      && new Set(v.map((x) => x.area)).size === v.length
      && new Set(v.map((x) => x.price)).size === v.length)
    .sort((a, b) => Math.abs(b[0].area - b[1].area) - Math.abs(a[0].area - a[1].area))
    .slice(0, 3);
  /* Bez tohohle by kontroly níž prošly i s rozbitým skriptem: kdyby
     v datech taková dvojice nebyla, neměly by co měřit. */
  pravda(`v datech je dvojice pozemků na jednom klíči s jinou cenou i výměrou (${dvojice.length})`,
    dvojice.length > 0, 'nenašla se — kontrola níž by nic nehlídala');
  const mez = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const nesvoje = [];
  let precteno = 0;
  for (const cleny of dvojice) {
    for (let i = 0; i < cleny.length; i++) {
      const d = cleny[i];
      const soubor = i === 0 ? gen.souborPro(d) : gen.souborProDalsi(d);
      const { ctx, p } = await detail({ cil: soubor });
      /* Čeká se, až skript kostru OPRAVDU přepíše. Bez toho se přečte
         statický text, který je správný i s rozbitým skriptem. */
      const prepsano = await p.waitForFunction(() => {
        const e = document.getElementById('pz-detail');
        return !!e && !e.querySelector('.pz-staticky');
      }, null, { timeout: 12000 }).then(() => true).catch(() => false);
      if (!prepsano) { nesvoje.push(`${soubor}: kostru nic nepřepsalo`); await ctx.close(); continue; }
      precteno++;
      const t = (await p.innerText('body')).replace(/ /g, ' ').replace(/\s+/g, ' ');
      /* ČÍSLO SE HLEDÁ I S JEDNOTKOU. Dřív se hledal pouhý řetězec
         „48", a ten na stránce stojí i jinde — třeba v mediánu
         „48 085 Kč/m²". Byt o 48 m² vedle pozemku o 28 407 m² tak zkoušku
         shodil, ačkoli každá stránka nesla své. Hledá se proto celé číslo
         s jednotkou, a jen takové, před nímž nestojí další číslice. */
      const kus = (x) => mez(x).replace(/[\s ]/g, '\\s');
      const mamVymeru = (x) => new RegExp('(?<!\\d)(?<!\\d\\s)' + kus(x) + '\\s*m²').test(t);
      const mamCenu = (x) => new RegExp('(?<!\\d)(?<!\\d\\s)' + kus(x) + '\\s*Kč').test(t);
      if (!mamVymeru(d.area)) nesvoje.push(`${soubor}: neuvádí svou výměru ${mez(d.area)} m²`);
      if (!mamCenu(d.price)) nesvoje.push(`${soubor}: neuvádí svou cenu ${mez(d.price)} Kč`);
      for (const x of cleny) {
        if (x === d) continue;
        if (mamVymeru(x.area)) nesvoje.push(`${soubor}: uvádí sousedovu výměru ${mez(x.area)} m²`);
        if (mamCenu(x.price)) nesvoje.push(`${soubor}: uvádí sousedovu cenu ${mez(x.price)} Kč`);
      }
      await ctx.close();
    }
  }
  pravda(`kostru na stránkách dvojčat skript přepsal (${precteno})`,
    precteno === dvojice.reduce((s2, v) => s2 + v.length, 0),
    'některou stránku nic nepřepsalo — zkouška by četla statický text');
  pravda('a po přepsání každá nese svou cenu i výměru, ne sousedovu',
    nesvoje.length === 0, `${nesvoje.length}: ` + nesvoje.slice(0, 4).join('; '));
}

/* --- PANORAMA Z ULICE --------------------------------------------------
 * Letecký snímek ukáže tvar a okolí shora, ale ne to, co o pozemku
 * rozhodne při prohlídce: jestli k němu vede zpevněná cesta a co stojí
 * hned vedle. Odkaz na nejbližší panorama ušetří cestu přes půl
 * republiky — ale musí vést na SPRÁVNÉ MÍSTO, jinak je horší než žádný:
 * člověk by si prohlédl cizí ulici a myslel si, že viděl svůj pozemek.
 */
{
  const vz = najdi(() => true);
  if (!vz) throw new Error('nenašel se pozemek s polohou a cenou');
  const { url, d } = vz;
  const ctxP = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const pz = await ctxP.newPage();
  await pz.goto(`${BASE}/${url}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pz.waitForTimeout(2200);
  const v = await pz.evaluate(() => {
    const a = [...document.querySelectorAll('a.pz-btn')]
      .find((x) => /panorama/i.test(x.textContent || ''));
    if (!a) return null;
    return { href: a.getAttribute('href'), popis: a.getAttribute('title') || '',
      cil: a.getAttribute('target'), rel: a.getAttribute('rel') || '' };
  }).catch(() => null);
  pravda('na stránce pozemku je odkaz na nejbližší panorama', !!v,
    'tlačítko s panoramatem nenalezeno');
  if (v) {
    pravda('vede na Mapy.cz a žádá panorama', /mapy\.cz/.test(v.href) && /[?&]pano=1\b/.test(v.href), v.href);
    /* Souřadnice musí sedět na TENHLE pozemek — jinak si člověk
       prohlédne cizí ulici v domnění, že vidí svoji parcelu. */
    const x = Number((/[?&]x=([-\d.]+)/.exec(v.href) || [])[1]);
    const y = Number((/[?&]y=([-\d.]+)/.exec(v.href) || [])[1]);
    pravda('a na souřadnice toho pozemku, ne jiného',
      Math.abs(x - d.lng) < 1e-6 && Math.abs(y - d.lat) < 1e-6,
      `odkaz x=${x}, y=${y}; pozemek lng=${d.lng}, lat=${d.lat}`);
    /* Mimo obce panorama často není. Tlačítko proto nesmí slibovat
       pohled na parcelu — a popisek to musí říct. */
    pravda('popisek přiznává, že panorama nemusí být nasnímané',
      /nemus|nasnímán/i.test(v.popis), `title: „${v.popis}"`);
    pravda('otevírá se v novém okně a bezpečně', v.cil === '_blank' && /noopener/.test(v.rel),
      `target=${v.cil} rel=${v.rel}`);
  }
  await ctxP.close();
}

/* ===== ZPÁTKY NA POZEMEK ============================================
   Mapa v detailu jde posouvat a přibližovat, ale nic nevedlo zpátky:
   kdo si odjel podívat se, kudy se k pozemku jede, musel načíst stránku
   znovu, aby ho zase našel. Velká mapa na úvodu na to má „Celá ČR",
   výběr okolí „Ukázat okruh" — tady nebylo nic.
   Hlídá se chování, ne vzhled: skryté, dokud je pozemek v záběru;
   vidět, jakmile se pohled odlepí; a stisk vrátí PŘESNĚ původní střed
   i přiblížení (jinak by se z „zpátky" stalo „někam zpátky"). */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/${CIL.url}`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  await p.locator('#pzm').scrollIntoViewIfNeeded().catch(() => {});
  await p.waitForFunction(() => !!window.PK_PZ_MAPA, null, { timeout: 12000 }).catch(() => {});
  await p.waitForTimeout(800);

  const stav = () => p.evaluate(([CIL_LAT, CIL_LNG]) => {
    const m = window.PK_PZ_MAPA, b = document.getElementById('pzm-zpet');
    if (!m) return null;
    const c = m.getCenter(), r = b ? b.getBoundingClientRect() : null;
    const mapaEl = document.querySelector('.pzm-mapa') || document.querySelector('.pzm');
    const rm = mapaEl ? mapaEl.getBoundingClientRect() : null;
    return { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), zoom: m.getZoom(),
      je: !!b, skryte: b ? b.hidden : null,
      sirka: r ? Math.round(r.width) : 0, vyska: r ? Math.round(r.height) : 0,
      /* Poloha v OKNĚ, ne na stránce: jde o to, jestli ho člověk vidí
         ve chvíli, kdy kouká na mapu. */
      top: r ? Math.round(r.top) : null, dno: r ? Math.round(r.bottom) : null,
      mapaDno: rm ? Math.round(rm.bottom) : null, okno: window.innerHeight,
      /* ČÍM SE DÁ PÁD V CI ROZSOUDIT. Tři kontroly níž padaly jen na
         běžci a lokálně nikdy: tlačítko zůstalo skryté a stisk vrátil
         JINÉ přiblížení (15) než jaké bylo při měření (16). Z toho, co
         zkouška tiskla, se nepoznalo, co z toho je pravda:
         — mapa bez velikosti (rám se ještě nerozbalil) má nulový záběr,
           a ten „obsahuje" střed pořád, takže tlačítko nemá proč vyjet;
         — druhé vykreslení stránky umí vyrobit DRUHÉ tlačítko téhož id,
           to v DOM je pak bez posluchače, zatímco se přepíná to staré;
         — a zoom se mezi založením mapy a měřením může ještě hýbat
           (přiblížení se dopočítává z výměry v js/snimek.js, který se
           dotahuje zvlášť).
         Měří se proto rovnou všechno tři. */
      mapyVDom: document.querySelectorAll('.leaflet-container').length,
      ramSir: mapaEl ? Math.round(mapaEl.getBoundingClientRect().width) : null,
      ramVys: mapaEl ? Math.round(mapaEl.getBoundingClientRect().height) : null,
      plVDom: b ? document.body.contains(b) : null,
      zoomJede: !!m._animatingZoom, snimek: !!(window.PK_SNIMEK && window.PK_SNIMEK.priblizeni),
      /* Spodní mez mapy — tohle rozsoudilo pád v CI: `setZoom(13)`
         neudělal nic, protože zapnutá vrstva katastru mezi zvedla na 16. */
      minZoom: m.getMinZoom(), mezVrstev: m._layersMinZoom == null ? null : m._layersMinZoom,
      hyby: (window.__PK_HYBY || []).slice(-14),
      /* A TEĎ TO, CO SE PO PRVNÍM MĚŘENÍ UKÁZALO JAKO CHYBĚJÍCÍ.
         CI 4. 11. vyloučila nulový rám, dvě mapy, běžící animaci
         i nenačtený modul — tlačítko přesto zůstalo skryté. Zbývá
         jediné vysvětlení, které se nedalo ověřit: že mapa je na jiném
         přiblížení, než si zkouška myslí, a dvě setiny stupně se do
         jejího záběru pořád vejdou. Tiskne se proto záběr a rovnou
         i verdikt, který si web o něm dělá — tou samou cestou
         (`pad(-0.12).contains`), aby se nedalo odhadovat. */
      zab: (function () {
        try {
          var zb = m.getBounds();
          var p = zb.pad(-0.12);
          return { s: +zb.getSouth().toFixed(4), n: +zb.getNorth().toFixed(4),
            w: +zb.getWest().toFixed(4), e: +zb.getEast().toFixed(4),
            vidimDomov: p.contains(window.PK_PZ_MAPA_DOMOV
              || [CIL_LAT, CIL_LNG]) };
        } catch (e) { return { chyba: String(e && e.message || e) }; }
      })() };
  }, [CIL.d.lat, CIL.d.lng]);

  /* NEJDŘÍV AŤ SE STRÁNKA USADÍ.
     ------------------------------------------------------------------
     Naměřeno v CI 4. 11. (běh 41894862977, směna 2): kontrola „stisk
     vrátí přesně původní pohled" spadla na rozdílu 0,0025° (asi 280 m)
     — a diagnostika řekla proč: při měření DOMA se „zoom se hýbe:
     true". Stránka si totiž mapu sama posune, protože katastrální
     vrstva má minimální přiblížení (§382), a zkouška si jako „domov"
     uložila snímek z běžící animace. Pak porovnávala vrácený pohled
     s něčím, co web nikdy jako domov neměl.
     Čeká se proto na klid: dvě stejná čtení středu a přiblížení po
     sobě. Pevné čekání by zase jen hádalo (§398). */
  await p.waitForFunction(() => {
    const m = window.PK_PZ_MAPA;
    if (!m) return false;
    const c = m.getCenter();
    const k = c.lat.toFixed(5) + ',' + c.lng.toFixed(5) + ',' + m.getZoom();
    if (window.__PK_KLID === k) return true;
    window.__PK_KLID = k;
    return false;
  }, { timeout: 8000, polling: 400 }).catch(() => { /* ať to dopoví kontroly pod tím */ });
  /* KDO MAPOU HÝBE. Naměřeno v CI 4. 11. (běh 41913666900): po stisku
     „Na pozemek" se mapa usadila 940 m od pozemku a sám web o tom
     řekl „domov nevidím" — a tlačítko zůstalo viset. To už není
     domněnka zkoušky (§398, §403, §405), to je chování, které se musí
     vysvětlit. Dohady ale nestačí, takže se zapisuje KAŽDÉ volání,
     kterým se mapa hýbe, i s místem, odkud přišlo. */
  await p.evaluate(() => {
    const m = window.PK_PZ_MAPA;
    if (!m) return;
    window.__PK_HYBY = [];
    for (const jm of ['setView', 'panTo', 'panBy', 'flyTo', 'fitBounds', 'setZoom']) {
      const orig = m[jm];
      if (typeof orig !== 'function') continue;
      m[jm] = function () {
        /* STŘED PŘED A PO, NE JEN JMÉNO VOLÁNÍ.
           Naměřeno v CI 5. 11. (běh 41961270219): po jediném `setView`
           na souřadnice pozemku se mapa usadila o 0,0192° JIŽ od nich,
           tedy přesně o tolik, o kolik se předtím odjelo — jako by se
           týž posun provedl dvakrát. Z výpisu „kdo hýbal" se to
           rozhodnout nedá: jsou v něm jen jména a argumenty, takže
           nejde poznat, jestli se mapa pohnula dvakrát, nebo jednou
           a zkouška měřila za letu. Proto se u každého volání zapisuje,
           ODKUD a KAM se mapa dostala, a s časem. */
        let pred = '';
        try { const c = this.getCenter(); pred = c.lat.toFixed(5) + ',' + c.lng.toFixed(5) + '@' + this.getZoom(); } catch (e) { /* nic */ }
        const t = Math.round((window.performance && performance.now ? performance.now() : Date.now()));
        let vysledek;
        try { vysledek = orig.apply(this, arguments); } finally {
          try {
            const kde = String((new Error()).stack || '').split('\n').slice(2, 4)
              .join(' | ').replace(/https?:\/\/[^/]+/g, '');
            let po = '';
            try { const c2 = this.getCenter(); po = c2.lat.toFixed(5) + ',' + c2.lng.toFixed(5) + '@' + this.getZoom(); } catch (e) { /* nic */ }
            window.__PK_HYBY.push('t=' + t + ' ' + jm + ' '
              + JSON.stringify(Array.prototype.slice.call(arguments, 0, 2)).slice(0, 70)
              + ' ' + pred + ' → ' + po
              + ' ← ' + kde.slice(0, 120));
          } catch (e) { /* diagnostika nesmí shodit web */ }
        }
        return vysledek;
      };
    }
    /* A KONEC KAŽDÉHO POHYBU TAKY. Bez něj se ve výpisu nepozná, kde
       pohyb opravdu skončil — a právě to je ta otázka. */
    m.on('moveend zoomend', function (e) {
      try {
        const c = m.getCenter();
        window.__PK_HYBY.push('t=' + Math.round((window.performance && performance.now ? performance.now() : Date.now()))
          + ' ' + (e && e.type) + ' → ' + c.lat.toFixed(5) + ',' + c.lng.toFixed(5) + '@' + m.getZoom());
      } catch (err) { /* nic */ }
    });
  });
  const doma = await stav();
  const doma2 = await stav();
  pravda('mapa pozemku se otevřela a dá se změřit', !!doma, 'PK_PZ_MAPA chybí');
  /* A ŽE SE OPRAVDU USADILA — dvě čtení za sebou musí dát totéž.
     Měří se přesně to, na co se čekalo: střed a přiblížení. Vnitřní
     vlajka `_animatingZoom` se na to nehodí — naměřeno v CI 4. 11.
     (běh 41901248877), že zůstává zapnutá i když se mapa už nehýbe. */
  pravda('a než se měří domov, mapa se usadila',
    !!doma2 && doma.lat === doma2.lat && doma.lng === doma2.lng && doma.zoom === doma2.zoom,
    `pohled se pořád mění: ${doma && doma.lat},${doma && doma.lng} z=${doma && doma.zoom}`
    + ` → ${doma2 && doma2.lat},${doma2 && doma2.lng} z=${doma2 && doma2.zoom}`);
  if (doma) {
    pravda('tlačítko „Na pozemek" pod mapou je', doma.je, 'chybí #pzm-zpet');
    pravda('a dokud jsem na pozemku, nezabírá výhled', doma.skryte === true,
      'je vidět i bez toho, že by se pohled hnul');

    /* ČEKÁ SE NA VLASTNÍ SIGNÁL MAPY, NE NA STOPKY.
       Naměřeno v CI 4. 11.: běh 41874618175 spadl na „po odjetí od
       pozemku se ukáže — zůstalo skryté", běh 41881661456 nad TÝMŽ
       kódem produktu prošel. Diagnostika ukázala jednu mapu v DOM,
       rám 348×300 px, tlačítko v DOM a zoom, který se nehýbe — tedy
       stránku, která se ještě nepohnula. Leaflet si posun animuje a
       `hlidejZpet` se v js/pozemek.js pouští z jeho vlastních událostí;
       pevných 800 ms na pomalém stroji nestačilo a zkouška měřila
       stav PŘED přesunem. Pevné čekání je tady vada zkoušky, ne vada
       webu: posun se proto udělá bez animace a čeká se na `moveend`
       a pak na stav, který má web ukázat. */
    const hnulo = await p.evaluate((o) => new Promise((hotovo) => {
      const m = window.PK_PZ_MAPA; const c = m.getCenter();
      m.once('moveend', () => hotovo('moveend'));
      setTimeout(() => hotovo('vypršelo'), 4000);
      m.setView([c.lat + o, c.lng + o], m.getZoom(), { animate: false });
    }), 0.02);
    await p.waitForFunction(() => {
      const b = document.getElementById('pzm-zpet');
      return !!b && b.hidden === false;
    }, { timeout: 4000 }).catch(() => { /* ať to dopoví kontrola pod tím */ });
    const pryc = await stav();
    pravda('po odjetí od pozemku se ukáže', pryc.skryte === false,
      `zůstalo skryté — cesta zpátky zase není; přesun: ${hnulo}; ` + `${pryc.mapyVDom} mapa v DOM, rám ${pryc.ramSir}×${pryc.ramVys} px, tlačítko v DOM: ${pryc.plVDom}, zoom se hýbe: ${pryc.zoomJede}, modul snímku: ${pryc.snimek}, z=${pryc.zoom}, střed ${pryc.lat},${pryc.lng}, záběr ${pryc.zab && pryc.zab.s}–${pryc.zab && pryc.zab.n} × ${pryc.zab && pryc.zab.w}–${pryc.zab && pryc.zab.e}, web vidí domov: ${pryc.zab && pryc.zab.vidimDomov}`);
    pravda('a dá se trefit prstem (44 px)', pryc.vyska >= 44,
      `${pryc.sirka}×${pryc.vyska} px; ` + `${pryc.mapyVDom} mapa v DOM, rám ${pryc.ramSir}×${pryc.ramVys} px, tlačítko v DOM: ${pryc.plVDom}, zoom se hýbe: ${pryc.zoomJede}, modul snímku: ${pryc.snimek}, z=${pryc.zoom}, střed ${pryc.lat},${pryc.lng}, záběr ${pryc.zab && pryc.zab.s}–${pryc.zab && pryc.zab.n} × ${pryc.zab && pryc.zab.w}–${pryc.zab && pryc.zab.e}, web vidí domov: ${pryc.zab && pryc.zab.vidimDomov}`);
    /* A HLAVNĚ: JE VIDĚT, KDYŽ SE ČLOVĚK DÍVÁ NA MAPU.
       „V pruhu pod mapou je pořád na dohled" byla nedoložená věta.
       Tlačítko stálo v pruhu až ZA podkladem, vrstvami a tehdejším
       posuvníkem průhlednosti (ten je dnes pryč, krytí je pevné)
       — naměřeno na telefonu 390×844 po popojetí mapou:
       mapa končila na 555 px a tlačítko začínalo na 828 px, tedy
       v posledních šestnácti bodech obrazovky, a svou výškou 44 px
       přetékalo 28 px pod okraj. Kdo mapou popojel, neviděl ho.
       Měří se proto vzdálenost od spodního okraje mapy a to, že se
       celé vejde do okna. */
    pravda('a je celé v okně, ne pod jeho okrajem',
      pryc.dno !== null && pryc.dno <= pryc.okno,
      `tlačítko ${pryc.top}–${pryc.dno} px, okno má ${pryc.okno} px`);
    pravda('a drží se hned pod mapou, ne až za celým ovládáním',
      pryc.mapaDno !== null && pryc.top - pryc.mapaDno < 80,
      `mapa končí na ${pryc.mapaDno} px, tlačítko začíná na ${pryc.top} px`);

    /* KONEC POHYBU HLÁSÍ SAMA MAPA — a čeká se na to, ne na hodinky.
       ----------------------------------------------------------------
       Naměřeno v CI 5. 11. (běh 41945234328) a rozhodla to instrumentace
       z §407, která zapisuje, KDO mapou hýbal:

         setView [[49.13217,14.32699],16]        ← zkouška (odjezd)
         setView [{lat:49.11218,lng:14.30697},16] ← pozemek.js:630, tlačítko
         panBy  [{x:-933,y:1423},{animate:true}]  ← Leaflet, _tryAnimatedPan

       Tlačítko tedy zavolalo `setView` se SPRÁVNÝMI souřadnicemi pozemku
       a Leaflet to předal ANIMOVANÉMU posunu o −933/+1423 px. Snímek
       vzatý v průběhu té animace ukázal střed 49.11002,14.30484, tedy
       o pár set metrů jinde — a web o něm sám řekl „domov nevidím".
       Produkt je v pořádku, měřilo se moc brzo.

       Dvojí čtení středu s odstupem 400 ms (kousek níž) na to nestačí:
       easing má na začátku i na konci pomalé úseky, kde se dvě čtení po
       sobě shodnou, ačkoli se mapa dál hýbe. `moveend` ohlašuje konec
       sama mapa, takže se čeká NEJPRVE na něj a teprve pak se nechá
       dojít do klidu — kdyby na jeden pohyb navázal další. */
    /* POČÍTÁ SE, KOLIK POHYBŮ SKONČILO — ne jestli nějaký skončil.
       Vlajka „dojelo" měla dírу: `moveend` mohl přijít ještě z pohybu,
       který si udělala sama zkouška při odjezdu, a čekání pak prošlo
       okamžitě. Na pohyb po stisku se tak nečekalo vůbec a zkouška
       měřila za letu — což vypadá úplně stejně jako vada webu.
       Počítadlo tu dírу zavírá: zajímá nás pohyb, který skončil AŽ PO
       stisku, tedy vyšší počet, než byl předtím. */
    await p.evaluate(() => {
      window.__PK_DOKONCENO = 0;
      const m = window.PK_PZ_MAPA;
      if (!m) return;
      m.on('moveend zoomend', () => { window.__PK_DOKONCENO++; });
    });
    const predStiskem = await p.evaluate(() => window.__PK_DOKONCENO || 0);
    await p.evaluate(() => { document.getElementById('pzm-zpet').click(); });
    await p.waitForFunction((n) => (window.__PK_DOKONCENO || 0) > n,
      predStiskem, { timeout: 8000 }).catch(() => { /* dopoví kontroly pod tím */ });
    /* Totéž z druhé strany: čeká se, až web tlačítko sám schová. */
    await p.waitForFunction(() => {
      const b = document.getElementById('pzm-zpet');
      return !!b && b.hidden === true;
    }, { timeout: 5000 }).catch(() => { /* ať to dopoví kontroly pod tím */ });
    /* A ZASE AŽ DO KLIDU. Tlačítko se schová, jakmile se pozemek
       dostane do záběru — tedy JEŠTĚ ZA LETU. Naměřeno v CI 4. 11.
       (běh 41907920584): snímek vzatý hned po schování ukázal střed
       o 250 m jinde a sám web o něm řekl „domov nevidím". */
    /* TŘI SHODNÁ ČTENÍ, NE DVĚ. Dvě po sobě shodná čtení se dají
       potkat i uprostřed pohybu: `panBy` má na začátku i na konci
       pomalé úseky, kde se střed mezi dvěma vzorky o 400 ms nezmění
       na pět desetinných míst. Tři vzorky za sebou je 1,2 s klidu. */
    await p.evaluate(() => { window.__PK_KLID = ''; window.__PK_KLIDU = 0; });
    await p.waitForFunction(() => {
      const m = window.PK_PZ_MAPA;
      if (!m) return false;
      const c = m.getCenter();
      const k = c.lat.toFixed(5) + ',' + c.lng.toFixed(5) + ',' + m.getZoom();
      if (window.__PK_KLID === k) { window.__PK_KLIDU++; } else { window.__PK_KLIDU = 1; }
      window.__PK_KLID = k;
      return window.__PK_KLIDU >= 3;
    }, { timeout: 10000, polling: 400 }).catch(() => { /* dopoví kontrola pod tím */ });
    const zpet = await stav();
    /* „PŘESNĚ" SE MĚŘÍ NA OBRAZOVÉ BODY, NE NA DESETINNÁ MÍSTA.
       Naměřeno v CI 4. 11.: po stisku vrátila mapa 49.11218,14.30697
       (tedy přesně souřadnice pozemku), kdežto při měření doma hlásila
       49.11217,14.30699 — Leaflet si totiž střed srovnává na mřížku
       obrazových bodů, takže holé porovnání čísel měří JEHO
       zaokrouhlení, ne slib webu. Rozdíl byl 1,1 m na šířku a 1,5 m na
       délku, tedy v obou osách necelý jeden bod při přiblížení 16.
       Hlídá se proto to, co člověk vidí: tentýž pohled s přesností na
       jeden a půl obrazového bodu — a přiblížení na kus. */
    const bodLat = (lat, z) => (156543.03392 * Math.cos(lat * Math.PI / 180)
      / Math.pow(2, z)) / 111320;
    const mez = 1.5 * bodLat(doma.lat, doma.zoom);
    const mezLng = mez / Math.max(0.1, Math.cos(doma.lat * Math.PI / 180));
    /* A POHLED SE VRACÍ NA POZEMEK, NE NA PRVNÍ SNÍMEK.
       Naměřeno v CI 4. 11. (běh 41901248877): po stisku se mapa
       vracela 137 m od toho, co zkouška nafotila při otevření —
       a nebyla to vada webu. `js/pozemek.js` míří na souřadnice
       pozemku (`L.latLng(d.lat, d.lng)`), kdežto úvodní pohled si
       stránka srovná podle obrysu parcely, který přijde ze sítě; v
       sandboxu bez sítě nepřijde, takže doma vyšel týž bod a zkouška
       se o rozdíl neopřela. Porovnává se proto s tím, co web slibuje:
       souřadnicemi pozemku. */
    /* A SOUDÍ SE PODLE TOHO, CO WEB SLIBUJE: „Na pozemek" má vrátit
       pozemek do záběru a přiblížení, které si stránka pamatuje.
       Nikoli „tentýž střed na obrazový bod" — to byla domněnka
       zkoušky (§405), a web nic takového neříká: po stisku se mapa
       může ještě srovnat podle obrysu parcely, který přijde ze sítě.
       Měří se proto TÝMŽ pravidlem, jakým se web sám rozhoduje, jestli
       jsme doma (pad(-0.12).contains) — a čísla zůstávají v hlášce. */
    pravda('a stisk vrátí pohled na pozemek',
      !!(zpet.zab && zpet.zab.vidimDomov === true) && zpet.zoom === doma.zoom,
      `kdo mapou hýbal: ${JSON.stringify(zpet.hyby || [])}; `
      + `${zpet.lat},${zpet.lng} z=${zpet.zoom} proti pozemku ${CIL.d.lat},${CIL.d.lng}`
      + ` (z=${doma.zoom}, úvodní pohled byl ${doma.lat},${doma.lng}); `
      + `při měření doma: ` + `${doma.mapyVDom} mapa v DOM, rám ${doma.ramSir}×${doma.ramVys} px, tlačítko v DOM: ${doma.plVDom}, zoom se hýbe: ${doma.zoomJede}, modul snímku: ${doma.snimek}, z=${doma.zoom}, střed ${doma.lat},${doma.lng}, záběr ${doma.zab && doma.zab.s}–${doma.zab && doma.zab.n} × ${doma.zab && doma.zab.w}–${doma.zab && doma.zab.e}, web vidí domov: ${doma.zab && doma.zab.vidimDomov}` + `; po stisku: ` + `${zpet.mapyVDom} mapa v DOM, rám ${zpet.ramSir}×${zpet.ramVys} px, tlačítko v DOM: ${zpet.plVDom}, zoom se hýbe: ${zpet.zoomJede}, modul snímku: ${zpet.snimek}, z=${zpet.zoom}, střed ${zpet.lat},${zpet.lng}, záběr ${zpet.zab && zpet.zab.s}–${zpet.zab && zpet.zab.n} × ${zpet.zab && zpet.zab.w}–${zpet.zab && zpet.zab.e}, web vidí domov: ${zpet.zab && zpet.zab.vidimDomov}`);
    pravda('a pak se zase schová', zpet.skryte === true,
      `zůstalo viset na mapě; web vidí domov: ${zpet.zab && zpet.zab.vidimDomov};`
      + ` kdo mapou hýbal: ${JSON.stringify(zpet.hyby || [])}`);
    /* A HLAVNĚ: PO DOJEZDU SE MAPA UŽ NEHNE.
       ----------------------------------------------------------------
       Tahle kontrola je důkaz k opravě z 5. 11., a měří JEJÍ PŘÍČINU,
       ne jen následek. Naměřeno v CI (běh 41970801758): mapa po stisku
       na pozemek dorazila (moveend 49.11217,14.30700) a o 179 ms
       později odjela na 49.10304,14.29785 — bez jediného volání, kterým
       se mapou hýbe. Leaflet totiž animovaný posun o 1 423 px odmítne
       dokončit (rám mapy je 348×300 px) a usadí mapu skokem, ale
       `panBy`, které si sám rozjel, pak dojede a odtáhne ji o svůj
       posun.

       Kontrola o kus výš by to chytila jen náhodou: záleželo by na tom,
       jestli se měří před, nebo po té animaci. Měří se proto pravidlo:
       o animaci se u dlouhé cesty nežádá. Ve výpisu hýbání nesmí být
       animovaný posun větší než rám mapy — ten je ta past. */
    {
      const rozmer = await p.evaluate(() => {
        const m = window.PK_PZ_MAPA; if (!m) return null;
        const r = m.getSize(); return { x: r.x, y: r.y };
      });
      pravda('rám mapy se dá změřit (jinak tahle kontrola nic netvrdí)',
        !!(rozmer && rozmer.x > 0 && rozmer.y > 0), JSON.stringify(rozmer));
      const dlouhe = (zpet.hyby || []).filter((z) => {
        if (String(z).indexOf('animate":true') < 0) return false;
        const m = /"x":(-?\d+(?:\.\d+)?),"y":(-?\d+(?:\.\d+)?)/.exec(String(z));
        if (!m || !rozmer) return false;
        return Math.abs(+m[1]) > rozmer.x || Math.abs(+m[2]) > rozmer.y;
      });
      pravda('a o animaci se u cesty delší než rám mapy nežádá',
        dlouhe.length === 0,
        `rám ${rozmer && rozmer.x}×${rozmer && rozmer.y} px, a přesto: `
        + JSON.stringify(dlouhe));
    }

    /* Oddálení se počítá taky: značka je pořád „v záběru", jenže na
       pohledu přes celý okres už to o pozemku nic neříká. */
    /* ODDÁLIT SE DÁ JEN KLIDNÉ MAPĚ.
       -----------------------------------------------------------------
       Tahle kontrola padala jen na běžci a v sandboxu nikdy. Nová
       instrumentace (oddíl 423) to rozsoudila: `setZoom(13)` se vůbec
       neprovedl — zápis zní `setZoom [13] …@16 → …@16` a `zoomend`
       o 65 ms později hlásí pořád šestnáctku. Leaflet totiž `setZoom`
       během běžící zoomové animace MLČKY ZAHODÍ (`_animatingZoom`), a
       na pomalém běžci animace po stisku „Na pozemek" ještě běžela.
       Mapa tedy zůstala na 16, značka byla pořád v záběru a tlačítko
       správně nevyjelo — jen kontrola to vydávala za vadu webu.
       Čeká se proto na klid a pak na to, že se přiblížení OPRAVDU
       změnilo; že se změnilo, je samostatný pojmenovaný předpoklad. */
    await p.waitForFunction(() => {
      const m = window.PK_PZ_MAPA;
      return !!m && !m._animatingZoom;
    }, { timeout: 5000 }).catch(() => { /* dopoví předpoklad níž */ });
    const predOddalenim = await p.evaluate(() => window.PK_PZ_MAPA.getZoom());
    await p.evaluate((z) => { window.PK_PZ_MAPA.setZoom(z - 3); }, predOddalenim);
    await p.waitForFunction((z) => {
      const m = window.PK_PZ_MAPA;
      return !!m && m.getZoom() <= z - 3 && !m._animatingZoom;
    }, predOddalenim, { timeout: 5000 }).catch(() => { /* dopoví předpoklad níž */ });
    await domUtichlo(p, 300);
    /* HLÁŠKA MUSÍ ŘÍCT, CO SE NAMĚŘILO, NE CO SE NEPOVEDLO.
       Tahle kontrola padá jen na běžci a v sandboxu nikdy — a tiskla
       o tom jedinou větu („zůstalo skryté"), ze které se nedalo poznat
       nic: jestli je mapa na jiném přiblížení, jestli má nulový rám,
       jestli v DOM leží dvě tlačítka téhož id, nebo jestli zoomová
       animace ještě jede. Sonda stav() to všechno měří už teď, jen se
       to zahazovalo. Tiskne se proto celý její výpis. */
    const poOddaleni = await stav();
    /* NEJDŘÍV SE OVĚŘÍ, ŽE SE MAPA OPRAVDU ODDÁLILA. Bez toho tahle
       kontrola vydávala za vadu webu něco jiného: v CI `setZoom(-3)`
       neudělal nic (zapnutá vrstva katastru zvedla mapě spodní mez na
       16, viz oddíl 426), značka tedy zůstala v záběru a tlačítko
       správně nevyjelo. Kontrola přitom hlásila „zůstalo skryté", jako
       by se web chytil. Předpoklad se proto měří zvlášť a pojmenuje se. */
    pravda('oddálení o tři stupně se opravdu povedlo (jinak níž není co měřit)',
      !!poOddaleni && poOddaleni.zoom <= predOddalenim - 3,
      `přiblížení ${predOddalenim} → ${poOddaleni && poOddaleni.zoom}`
      + `, spodní mez mapy ${poOddaleni && poOddaleni.minZoom}`);
    pravda('ukáže se i po pořádném oddálení, ne jen po posunu',
      poOddaleni && poOddaleni.skryte === false,
      'po oddálení o tři stupně zůstalo skryté — naměřeno: ' + JSON.stringify(poOddaleni));
  }
  await ctx.close();
}

/* ===== A DOMOV JE TAM, KAM MAPU POSUNE WEB SÁM ======================
   Tři kontroly nad tímhle blokem padaly v CI a v sandboxu nikdy —
   a nebyla to vrtkavost běžce, ale vada webu, kterou se tady v sandboxu
   nedá vyvolat: katastrální hranice se na stránce pozemku zapínají SAMY
   (js/pozemek.js) a kreslí se až od přiblížení 16, takže si je mapa
   sama přiblíží. Jenže „domov", kam se tlačítko „Na pozemek" vrací, se
   zapamatoval při zakládání mapy, tedy PŘED tím přiblížením.

   Naměřeno v CI 4. 11. na prvním pozemku v datech (Dívčice, 23,8 ha,
   stránka otevírá na 15): při měření byla mapa na 16 a stisk vrátil 15.
   Člověk by se tím dostal o stupeň jinam, než kde začal — a katastr,
   který si předtím mapa sama rozsvítila, by mu z pohledu zmizel.

   V sandboxu služba ČÚZK neodpoví (žádný výstup do sítě), vrstva nikdy
   neožije a web mapou nehne — proto se tu modul vrstev PODSTRKUJE a
   jeho jediná živá vrstva se jmenuje „katastr" a chce o stupeň blíž,
   než na čem stránka otevřela. Tím se ta situace vyrobí bez internetu
   a hlídá se na KAŽDÉM běhu, ne jen na tom, kde zrovna cizí server
   odpovídá. */
{
  const ctxK = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctxK.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    return r.abort();
  });
  await ctxK.route('**/mapove-vrstvy.js*', (r) => r.fulfill({
    status: 200, contentType: 'text/javascript',
    body: `(function (g) {
      g.PK_VRSTVY = {
        zapomen: function () {},
        pripravene: function (stred, naVrstvu) {
          /* O STUPEŇ BLÍŽ, NEŽ NA ČEM STRÁNKA OTEVŘELA — ať na tom
             nezáleží, jaký pozemek je v datech první. */
          var z = g.PK_PZ_MAPA ? g.PK_PZ_MAPA.getZoom() : 15;
          g.__pkOd = z + 1;
          var def = { id: 'katastr', nazev: 'Katastr', popis: '', odPriblizeni: g.__pkOd };
          var zapis = { def: def, sluzba: { url: 'http://127.0.0.1:1/x', vrstvy: 'a' } };
          if (typeof naVrstvu === 'function') naVrstvu(zapis);
          var ziva = [zapis];
          ziva.mrtve = [];
          return Promise.resolve(ziva);
        },
        leafletVrstva: function () {
          return { addTo: function () { return this; }, setOpacity: function () {}, remove: function () {} };
        },
        legendaAdresa: function () { return ''; }
      };
    })(window);`,
  }));
  await ctxK.addInitScript(() => {
    /* Přiblížení, se kterým se mapa ZALOŽILA — jediné místo, odkud se
       dá poznat, že se s ní pak hýbalo. */
    let m;
    Object.defineProperty(window, 'PK_PZ_MAPA', {
      configurable: true,
      get() { return m; },
      set(x) { m = x; if (window.__pkRodnyZoom == null) window.__pkRodnyZoom = x.getZoom(); }
    });
    const t = setInterval(() => {
      const e = document.getElementById('pzm');
      if (e) { clearInterval(t); e.scrollIntoView({ block: 'center' }); }
    }, 50);
    setTimeout(() => clearInterval(t), 8000);
  });
  const pk = await ctxK.newPage();
  await pk.goto(`${BASE}/${CIL.url}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pk.waitForFunction(() => !!window.PK_PZ_MAPA && window.__pkOd != null, null, { timeout: 15000 })
    .catch(() => {});
  await pk.waitForTimeout(1500);

  const stavK = () => pk.evaluate(() => {
    const m = window.PK_PZ_MAPA, b = document.getElementById('pzm-zpet');
    if (!m) return null;
    const c = m.getCenter();
    return { zoom: m.getZoom(), rodny: window.__pkRodnyZoom, chtena: window.__pkOd,
      lat: +c.lat.toFixed(4), lng: +c.lng.toFixed(4), skryte: b ? b.hidden : null };
  });

  const k0 = await stavK();
  pravda('podstrčená vrstva „katastr" se zapnula sama a mapu přiblížila',
    !!k0 && k0.chtena === k0.rodny + 1 && k0.zoom === k0.chtena,
    k0 ? `mapa se založila na ${k0.rodny}, vrstva chtěla ${k0.chtena}, mapa je na ${k0.zoom}`
       : 'mapa se nepostavila — kontrola níž by neměla co měřit');
  pravda('a dokud je pozemek v záběru, tlačítko „Na pozemek" nevyjede',
    !!k0 && k0.skryte === true, 'vyjelo, i když se pohled nehnul');

  if (k0 && k0.zoom === k0.chtena) {
    await pk.evaluate(() => { const m = window.PK_PZ_MAPA; const c = m.getCenter();
      m.setView([c.lat + 0.02, c.lng + 0.02], m.getZoom()); });
    await pk.waitForTimeout(700);
    pravda('po odjetí vyjede i tady', (await stavK()).skryte === false,
      'zůstalo skryté — s podstrčenou vrstvou se cesta zpátky nenabídne');
    await pk.evaluate(() => { document.getElementById('pzm-zpet').click(); });
    await pk.waitForTimeout(1000);
    const k2 = await stavK();
    /* TOHLE JE TA VADA: vrací se na pohled, který člověk VIDĚL, ne na
       ten, který mapa měla na zlomek sekundy při zakládání. */
    pravda('a stisk vrátí přiblížení, se kterým stránka opravdu stála',
      k2.zoom === k0.zoom,
      `vrátilo ${k2.zoom}, stránka stála na ${k0.zoom} (mapa se zakládala na ${k0.rodny})`);
    pravda('a zpátky na ten pozemek',
      Math.abs(k2.lat - CIL.d.lat) < 0.002 && Math.abs(k2.lng - CIL.d.lng) < 0.002,
      `${k2.lat},${k2.lng} proti ${CIL.d.lat},${CIL.d.lng}`);
  }

  await ctxK.close();
}

/* Oddíl „dvě plovoucí tlačítka si nesmí sedět na hlavě" tu byl kvůli
   liště s cenou u spodního okraje — ta je pryč (majitel webu ji
   opakovaně odmítl, viz js/pozemek.js). Kolečko „Nahoru" teď u spodního
   okraje stojí samo, takže není s čím kolidovat; že nesedí na obsahu,
   hlídá scripts/test-nahoru.mjs. */

/* ---- „ZKUSIT ZNOVU" U NEFUNKČNÍ VRSTVY ---------------------------
 *
 * Mrtvá vrstva se pamatuje v sessionStorage na půl hodiny, takže hláška
 * dřív končila slovy „zkusíme to znovu, až sem přijdete příště" — a kdo
 * zrovna potřeboval územní plán, neměl jak si ho vyžádat. Výpadky těch
 * služeb bývají krátké.
 *
 * Modul vrstev se tu PODSTRKUJE: napoprvé jsou všechny mrtvé, po
 * zapomenutí paměti jedna naskočí. Jinak by zkouška záležela na tom,
 * jestli zrovna odpovídá cizí server.
 */
{
  const ctxV = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctxV.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    return r.abort();
  });
  await ctxV.route('**/mapove-vrstvy.js*', (r) => r.fulfill({
    status: 200, contentType: 'text/javascript',
    body: `(function (g) {
      var kolikrat = 0;
      g.__pkPokusy = function () { return kolikrat; };
      g.PK_VRSTVY = {
        zapomen: function () { g.__pkZapomenuto = (g.__pkZapomenuto || 0) + 1; },
        pripravene: function (stred, naVrstvu) {
          kolikrat++;
          if (kolikrat === 1) {
            var prazdno = [];
            prazdno.mrtve = ['Územní plán', 'Záplavy'];
            return Promise.resolve(prazdno);
          }
          var def = { id: 'uzemni', nazev: 'Územní plán' };
          var zapis = { def: def, sluzba: { url: 'http://127.0.0.1:1/x', vrstvy: 'a' } };
          if (typeof naVrstvu === 'function') naVrstvu(zapis);
          var ziva = [zapis];
          ziva.mrtve = [];
          return Promise.resolve(ziva);
        },
        leafletVrstva: function () { return { addTo: function () { return this; }, setOpacity: function () {}, remove: function () {} }; },
        legendaAdresa: function () { return ''; }
      };
    })(window);`,
  }));
  /* Mapa se staví až ve chvíli, kdy je vidět — bez doscrollování by se
     `pripravene` nezavolalo vůbec a kontroly níž by měřily prázdno.
     Tentýž postup používá `rovnouKMape` výš. */
  await ctxV.addInitScript(() => {
    const t = setInterval(() => {
      const e = document.getElementById('pzm');
      if (e) { clearInterval(t); e.scrollIntoView({ block: 'center' }); }
    }, 50);
    setTimeout(() => clearInterval(t), 8000);
  });
  const pv = await ctxV.newPage();
  await pv.goto(`${BASE}/${CIL.url}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pv.waitForTimeout(3000);

  const pred = await pv.evaluate(() => {
    const vr = document.getElementById('pzm-vr');
    const b = vr ? vr.querySelector('.pzm-znovu') : null;
    return {
      text: vr ? (vr.textContent || '').replace(/\s+/g, ' ').trim() : '',
      maTlacitko: !!b,
      prepinacu: vr ? vr.querySelectorAll('.pzm-v').length : -1,
      pokusy: window.__pkPokusy ? window.__pkPokusy() : -1,
    };
  });
  pravda(`modul vrstev se podstrčil a jednou se zeptal (${pred.pokusy})`, pred.pokusy === 1,
    `pokusů ${pred.pokusy} — bez toho kontroly níž nic neznamenají`);
  pravda('u nefunkčních vrstev je tlačítko „Zkusit znovu"', pred.maTlacitko, pred.text);
  pravda('a hláška už neslibuje, že se to zkusí „až příště"',
    !/p[řr][íi]št[ěe]/i.test(pred.text), pred.text);

  if (pred.maTlacitko) {
    await pv.click('#pzm-vr .pzm-znovu');
    await pv.waitForTimeout(1200);
    const po = await pv.evaluate(() => {
      const vr = document.getElementById('pzm-vr');
      return {
        zapomenuto: window.__pkZapomenuto || 0,
        pokusy: window.__pkPokusy ? window.__pkPokusy() : -1,
        prepinacu: vr ? vr.querySelectorAll('.pzm-v').length : -1,
        maTlacitko: !!(vr && vr.querySelector('.pzm-znovu')),
        text: vr ? (vr.textContent || '').replace(/\s+/g, ' ').trim() : '',
      };
    });
    pravda('kliknutí zapomene paměť mrtvých vrstev', po.zapomenuto === 1, `zapomenuto ${po.zapomenuto}×`);
    pravda('a zeptá se znovu', po.pokusy === 2, `pokusů ${po.pokusy}`);
    pravda('vrstva, která už odpovídá, se objeví jako přepínač',
      po.prepinacu === 1, `přepínačů ${po.prepinacu}`);
    pravda('a hláška i s tlačítkem zmizí, když je všechno živé',
      !po.maTlacitko && !/neodpov/i.test(po.text), po.text);
  }
  await ctxV.close();
}

// --- OVLADAČE MAPY SI NESMĚJÍ LÉZT NA SEBE ------------------------
// Majitel poslal snímek: tlačítko „Na pozemek" leželo na přibližování.
// Naměřeno na 390px displeji (mapa 356×300): tlačítko y 64–108,
// ovladač „+/−" y 100–192, oba při pravém kraji — osm pixelů přes sebe
// a tři ovladače namáčknuté v jednom rohu. Na monitoru to vidět nebylo:
// mapa je tam o 90 px vyšší a přibližování sedí níž.
//
// Měří se průnik každé dvojice ovladačů, a to na OBOU šířkách —
// kdyby se měřil jen monitor, projde i to, co je na telefonu rozbité.
{
  for (const [sirka, vyska, kde, dotyk] of [[390, 844, 'telefon', true], [1280, 860, 'monitor', false]]) {
    const { ctx, p } = await detail({ viewport: { width: sirka, height: vyska }, dotyk });
    await domapy(p);
    await p.waitForTimeout(1200);
    const v = await p.evaluate(() => {
      const mapa = document.querySelector('.pzm-mapa');
      if (!mapa) return null;
      /* Tlačítko „Na pozemek" se ukazuje, až když se poloha odlepí od
         značky. Pro měření se odkryje ručně — jde o jeho MÍSTO, ne
         o to, kdy naskáká. */
      const zpet = document.querySelector('.pzm-zpet-btn');
      if (zpet) zpet.hidden = false;
      const zpetR = zpet ? zpet.getBoundingClientRect() : null;
      const R = mapa.getBoundingClientRect();
      const kus = (sel, jmeno) => {
        const el = document.querySelector(sel);
        if (!el || !el.getClientRects().length) return null;
        const r = el.getBoundingClientRect();
        return { jmeno, x: r.x - R.x, y: r.y - R.y, w: r.width, h: r.height };
      };
      return { mapa: { w: R.width, h: R.height },
        /* „Na pozemek" se měří zvlášť: od 15. 10. nestojí NA mapě, ale
           v pruhu pod ní (viz js/pozemek.js) — a právě to se tu hlídá. */
        zpetJe: !!zpet,
        zpetNadMapou: !!(zpetR && zpetR.top < R.bottom - 1 && zpetR.bottom > R.top + 1),
        prvky: [
        kus('.pzm-cela-btn', 'zv\u011bt\u0161en\u00ed'),
        kus('#pzm .leaflet-control-zoom', 'p\u0159ibli\u017eov\u00e1n\u00ed'),
        kus('#pzm .leaflet-control-scale', 'm\u011b\u0159\u00edtko'),
        kus('#pzm .leaflet-control-attribution', 'uveden\u00ed zdroj\u016f'),
      ].filter(Boolean) };
    });
    if (!pravda(`${kde}: ovlada\u010de mapy se na\u0161ly`, !!v && v.prvky.length >= 3,
      v ? `nalezeno ${v.prvky.length}` : 'mapa nevznikla')) continue;
    /* TLAČÍTKO „NA POZEMEK" NESMÍ STÁT NA MAPĚ.
       Dvakrát tam stálo a dvakrát překáželo: vpravo nahoře leželo na
       přibližování (8 px), vlevo dole zakrývalo snímek — na mapě
       430×300 je to 130×44 bodů, tedy 6 % plochy. Mapa je na telefonu
       vysoká 300 bodů a žádné „volné místo" na ní není. Je proto
       v pruhu pod mapou a tahle kontrola hlídá, ať se tam nevrátí. */
    pravda(`${kde}: tla\u010d\u00edtko „Na pozemek" je, a nestoj\u00ed na map\u011b`,
      v.zpetJe && !v.zpetNadMapou,
      v.zpetJe ? 'le\u017e\u00ed p\u0159es mapu \u2014 pat\u0159\u00ed do pruhu pod n\u00ed' : 'chyb\u00ed \u00fapln\u011b');
    const prunik = [];
    for (let i = 0; i < v.prvky.length; i++) {
      for (let j = i + 1; j < v.prvky.length; j++) {
        const a = v.prvky[i], b = v.prvky[j];
        const px = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const py = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (px > 1 && py > 1) prunik.push(`${a.jmeno} \u00d7 ${b.jmeno} (${Math.round(px)}\u00d7${Math.round(py)} px)`);
      }
    }
    pravda(`${kde} ${Math.round(v.mapa.w)}\u00d7${Math.round(v.mapa.h)}: \u017e\u00e1dn\u00e9 dva ovlada\u010de mapy nele\u017e\u00ed na sob\u011b`,
      prunik.length === 0, prunik.join(', '));
    /* A \u017e\u00e1dn\u00fd nesm\u00ed viset mimo mapu \u2014 to by u\u017e nebyl jen p\u0159ekryv,
       ale ovlada\u010d, na kter\u00fd se neklepne. */
    const venku = v.prvky.filter((a) => a.x < -1 || a.y < -1
      || a.x + a.w > v.mapa.w + 1 || a.y + a.h > v.mapa.h + 1);
    pravda(`${kde}: ka\u017ed\u00fd ovlada\u010d le\u017e\u00ed uvnit\u0159 mapy`, venku.length === 0,
      venku.map((a) => a.jmeno).join(', '));
    await ctx.close();
  }
}

await prohlizec.close();
console.log('\nMapa v detailu pozemku');
console.log(zpravy.join('\n'));
console.log(`\n${zpravy.length - chyb} v pořádku, ${chyb} chyb`);
process.exit(chyb ? 1 : 0);
