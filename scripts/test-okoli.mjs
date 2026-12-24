// Test: hlídání místa a „Pozemky v okolí" — dvě věci, které tiše nefungovaly.
//
// Spuštění: node scripts/test-okoli.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// 1) HLÍDANÉ MÍSTO SE NEKRESLILO NA MAPU. Funkce, která má místo „vykreslit",
//    přepisovala jen text v proužku nad mapou. Člověk tedy klepl do mapy
//    (web ho o to sám požádal), proužek se změnil — a na mapě se nestalo nic.
//    Kdo se přitom díval na mapu, viděl, že se nic nestalo, a měl pravdu.
//
// 2) OKOLÍ NEOMEZILO SEZNAM. Tohle byl ten hlavní důvod, proč obojí „moc
//    nefungovalo". „Pozemky v okolí" seznam jen SEŘADILY podle vzdálenosti —
//    zůstalo v něm všech 1953 pozemků z celé republiky. „Hlídat lokalitu"
//    zase jen spočítalo, co u vás od minule přibylo, a na seznam nesáhlo
//    vůbec. Web tedy napsal „hlídáme Loučeň a okolí do 10 km" a pod tím
//    vypsal pozemky z celé republiky. Čísla u kategorií k tomu hlásila
//    „Vše 1940", zatímco v seznamu bylo deset položek.
//
// 3) „POZEMKY V OKOLÍ" MLČELY DESET SEKUND. Hláška „Zjišťuji vaši polohu…"
//    zmizela po 2,6 s, žádost o polohu měla limit 10 s a teprve po něm se
//    ukázalo okno „Kde hledat?". Mezi tím se nedělo vůbec nic. Na telefonu
//    s vypnutou polohou se to chová přesně jako rozbité tlačítko.
//
// Obojí je typ chyby, který nikde nespadne a žádný jiný test nechytí:
// web funguje, jen mlčí.
import { chromium } from 'playwright-core';
import { rozbalHledani, otevriSkupinu } from './rozbal-hledani.mjs';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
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

import { naSeznam } from './zkouska-pohled.mjs';
/* ČEKÁ SE NA STAV, NE NA HODINKY — viz scripts/zkouska-pripraveno.mjs.
   Pomocné funkce níž (jdiNaMisto, klepniDoMapy) se volají v cyklech,
   takže se každé pevné čekání platí mnohokrát. */
import { domUtichlo, pripravenoVypis } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { nastavRazeni } from './zkouska-razeni.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs. */
hlasPad('Hlídané místo a pozemky v okolí', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
  /* Vrací výsledek, aby se na něm dalo větvit. Bez toho je `!pravda(…)`
     vždycky pravda a celý navazující oddíl se tiše přeskočí — a přitom
     se vypíše ✓ té jedné kontroly, která proběhla. Přesně tak se to
     tady jednou stalo. */
  return !!vyslo;
}

const PRAZDNA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

/** Telefon. Volitelně s povolenou polohou. */
async function telefon(poloha) {
  const ctx = await prohlizec.newContext(Object.assign({ bypassCSP: true,  serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, locale: 'cs-CZ',
  }, poloha ? { permissions: ['geolocation'], geolocation: poloha } : { permissions: [] }));
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    return r.abort();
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
  await pripravenoVypis(p);
  /* POHLED SE ŽÁDÁ JMÉNEM, AŤ JE VÝCHOZÍ KTERÝKOLI. Úvodní stránka má na
     telefonu dva pohledy nad sebou a vidět je jen jeden; výchozí se za dva
     dny obrátil dvakrát (17. 10. na mapu, 18. 10. zpátky na seznam). Co tahle
     zkouška měří, žije ve VÝPISU — tohle přepnutí je proto pojistka, ne
     reakce na jednu konkrétní podobu webu. */
  await naSeznam(p);
  return { ctx, p, chyby };
}

/** Otevře celoobrazovkový výběr místa a počká, až je mapa opravdu na světě. */
async function otevriVybirac(p, spoustec) {
  /* Spouštěč bydlí v některé skupině filtrů — otevře se jen ta.
     Všech pět otevřených panelů leží přes sebe a klepnutí by trefilo
     ten vrchní; viz rozbal-hledani.mjs. */
  await otevriSkupinu(p, spoustec);
  // Chybějící tlačítko má skončit poctivým ✕ u kontroly, ne pádem testu.
  await p.locator(spoustec).scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
  await p.locator(spoustec).click({ timeout: 4000 }).catch(() => {});
  await p.waitForSelector('.vm-ov', { timeout: 8000 }).catch(() => {});
  // V CI se Leaflet stahuje ze sítě — čeká se na mapu, ne na hodinky.
  await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
  await domUtichlo(p, 300);
}
/** Zapne okolí u JIŽ ULOŽENÉHO místa — a volitelně přepne okruh.
 *  Do 29. 10. k tomu byla tabule nad výpisem s přepínačem „Ukázat jen
 *  okolí" a rozbalovacím okruhem; majitel ji nechal zrušit („velká
 *  tabule, ta tam nemá být"). Obojí dnes dělá výběr místa: otevře se
 *  na uloženém místě, takže „Vybrat" jde potvrdit rovnou. */
async function zapniOkoli(p, km) {
  await otevriVybirac(p, '#map-near');
  if (km) await p.check(`input[name="vm-km"][value="${km}"]`).catch(() => {});
  await domUtichlo(p, 300);
  const slo = await p.locator('#vm-ok').click({ timeout: 6000 }).then(() => true).catch(() => false);
  await domUtichlo(p, 900);
  return slo;
}

/** Posune mapu výběru na dané místo a MÍSTO UKÁŽE — bez hledání, jak to
    musí umět i člověk. Samotné posunutí mapy zvenčí je jen nastavení
    pohledu; dokud se do mapy neklepne (nebo se netáhne), výběr se
    nepotvrzuje — jinak by šlo uložit okolí náhodného bodu. */
async function jdiNaMisto(p, lat, lng, z = 10) {
  // Pozor na `return` mapy: Leaflet vrací sám sebe a Playwright takový
  // objekt neumí poslat zpátky („object reference chain is too long").
  await p.evaluate(([la, ln, zz]) => { if (window.PK_VM_MAPA) window.PK_VM_MAPA.setView([la, ln], zz); },
    [lat, lng, z]);
  await domUtichlo(p, 250);
  const b = await p.locator('#vm-mapa').boundingBox();
  await p.mouse.click(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
  await domUtichlo(p, 300);
}
/** Potvrdí výběr místa. VYPNUTÉ „Vybrat" má skončit pojmenovanou chybou,
 *  ne pádem: playwright na nezapnutelné tlačítko čeká 30 s a pak zkoušku
 *  SHODÍ — v CI pak zbyde „element is not enabled" a z toho není poznat,
 *  co je špatně. (Vyzkoušeno sabotáží: klepnutí do mapy jsem v aplikaci
 *  odpojil, takže se místo nevybralo, „Vybrat" zůstalo vypnuté a zkouška
 *  padla přesně takhle — bez jediné ✕.) */
async function potvrdVyber(p, kde) {
  const slo = await p.locator('#vm-ok').click({ timeout: 6000 })
    .then(() => true).catch(() => false);
  pravda(`${kde}: „Vybrat" jde potvrdit (bez toho se místo nevybere)`, slo,
    'tlačítko #vm-ok zůstalo vypnuté nebo chybí');
  return slo;
}

/** Klepnutí do mapy výběru — tím se místo ukazuje. */
async function klepniDoMapy(p, fx = 0.5, fy = 0.5) {
  const b = await p.locator('#vm-mapa').boundingBox();
  await p.mouse.click(Math.round(b.x + b.width * fx), Math.round(b.y + b.height * fy));
  await domUtichlo(p, 300);
}
/** Co výběr místa právě ukazuje. */
const stavVybiraku = (p) => p.evaluate(() => {
  const ov = document.querySelector('.vm-ov');
  const mapa = document.getElementById('vm-mapa');
  const kriz = document.querySelector('.vm-znacka span');
  const r = mapa ? mapa.getBoundingClientRect() : null;
  const kr = kriz ? kriz.getBoundingClientRect() : null;
  return {
    otevreno: !!ov,
    vyska: r ? Math.round(r.height) : 0,
    sirka: r ? Math.round(r.width) : 0,
    dlazdice: document.querySelectorAll('#vm-mapa img.leaflet-tile').length,
    kriz: kr ? { w: Math.round(kr.width), h: Math.round(kr.height) } : null,
    kruh: !!document.querySelector('#vm-mapa path[stroke-dasharray]'),
    panel: (() => { const e = document.querySelector('.vm-panel'); if (!e) return ''; const r = e.getBoundingClientRect();
      return `${Math.round(r.width)}×${Math.round(r.height)}`; })(),
    okno: `${innerWidth}×${innerHeight}`,
    panelCela: (() => { const e = document.querySelector('.vm-panel'); if (!e) return false; const r = e.getBoundingClientRect();
      return r.width >= innerWidth - 1 && r.height >= innerHeight - 1; })(),
    /* MEZERY SE SJEDNOTÍ UŽ TADY. Věta v panelu projde českou sazbou,
       takže v ní stojí „u\u00a0obce" — a vzor s obyčejnou mezerou ji
       nenajde. `\s` v JavaScriptu nezlomitelnou mezeru zahrnuje, takže
       jedno nahrazení na místě čtení udělá všechny vzory níž odolné. */
    pocet: ((document.getElementById('vm-pocet') || {}).textContent || '').replace(/\s+/g, ' '),
    /* Výběr místa je jen mapa. Žádné psaní obce ani seznam krajů — člověk
       ukáže prstem, kde to má být. Kdyby se hledání vrátilo, je to zpátky
       formulář, a přesně tomu se tu chceme vyhnout. */
    hledani: !!document.getElementById('vm-hledat') || !!document.getElementById('vm-kraj'),
    // Okruh je řada přepínačů, ne rozbalovací seznam: všechny možnosti
    // musí být vidět naráz, jinak se o velikosti okolí nikdo nedozví.
    km: (document.querySelector('input[name="vm-km"]:checked') || {}).value,
    kmMoznosti: document.querySelectorAll('input[name="vm-km"]').length,
    meritko: (document.querySelector('.vm-meritko span') || {}).textContent || '',
    potvrditJde: (() => { const b = document.getElementById('vm-ok'); return !!b && !b.disabled; })(),
    ulozeno: !!localStorage.getItem('pk_misto_v1'),
  };
});

// --- 1) Výběr místa je CELÁ MAPA, ne jedno klepnutí ------------------
{
  const { ctx, p, chyby } = await telefon(null);
  await otevriVybirac(p, '#map-near');
  const v = await stavVybiraku(p);
  pravda('„Pozemky v okolí" otevře rovnou mapu', v.otevreno,
    'nic se neotevřelo — tlačítko vypadá jako rozbité');
  /* Dřív se tlačítko nejdřív ptalo na polohu a při zákazu skončilo okénkem
     „napište obec". Na telefonu se zakázanou polohou to znamenalo, že
     hlavní akce webu nikdy neudělala to, co slibuje. */
  pravda('a neptá se předtím na polohu ani na obec',
    !(await p.evaluate(() => !!document.querySelector('.loc-ov'))),
    'místo mapy se otevřelo okénko „Kde hledat?"');
  pravda('ve výběru není žádné hledání — jen mapa', v.hledani === false,
    'v panelu je pole na psaní obce nebo seznam krajů');
  pravda('a je v něm opravdová mapa', v.vyska > 200 && v.sirka > 200 && v.dlazdice > 0,
    `mapa ${v.sirka}×${v.vyska} px, ${v.dlazdice} dlaždic`);
  // Výběr zabírá celou obrazovku — pod oknem uprostřed stránky prosvítal
  // web a oko uhýbalo k němu místo k mapě.
  pravda('výběr zabírá celou obrazovku', v.panelCela,
    `panel ${v.panel} v okně ${v.okno}`);
  /* Značka byla jednu dobu zmáčknutá na 6 px — nešlo poznat, kam se
     vlastně míří. Pravidlo zůstává („je vidět a není zmáčknutá"), jen
     se změnil tvar: dřív to byl puntík (proto se čekal čtverec), teď je
     to kapka, tedy týž špendlík jako na mapě pozemku. Kapka je z podstaty
     vyšší než širší, takže se hlídá poměr, ne shoda stran. */
  pravda('značka místa je vidět a není zmáčknutá',
    v.kriz && v.kriz.w >= 20 && v.kriz.h >= 28 && v.kriz.h > v.kriz.w && v.kriz.h / v.kriz.w < 1.8,
    v.kriz ? `${v.kriz.w}×${v.kriz.h} px` : 'značka tam není');
  /* Pravidlo se nezměnilo: NEJDE POTVRDIT, CO NENÍ VIDĚT.
     Změnilo se, jak se drží. Dřív se při pohledu na celou republiku
     kreslil okruh 10 km jako puntík o 26 px a pod ním stál počet pozemků
     u náhodného bodu uprostřed ČR — vypadalo to jako porucha a potvrdit
     to šlo. Teď se v tom měřítku okruh nekreslí, místo počtu stojí další
     krok a POTVRDIT NEJDE; jakmile se vybere kraj nebo najde obec, objeví
     se okruh, měřítko i počet a potvrzení se odemkne.
     Kontroluje se tedy obojí: že se naslepo potvrdit nedá, a že po volbě
     místa je vidět všechno, co bylo vidět dřív. */
  pravda('naslepo potvrdit nejde', v.potvrditJde === false,
    'při pohledu na celou ČR není okruh vidět, a přesto jde potvrdit');
  /* Hledá se POKYN, ne jedno sloveso: panel říká „Ukažte místo na
     mapě." a /klepnut/ na něm 22. 12. ohlásilo prázdno tam, kde stál
     správný pokyn. Táž oprava jako v scripts/test-pamet.mjs. */
  pravda('a místo počtu stojí, co udělat nejdřív',
    /klepn|ukažte|vyberte|zvolte|označte/i.test(v.pocet), v.pocet || '(prázdno)');

  /* Klepnutí do mapy je jediný způsob, jak se sem člověk dostane — musí
     tedy z pohledu na celou republiku opravdu přiblížit až tam, kde je
     okruh vidět a dá se potvrdit. */
  const zoom0 = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
  await klepniDoMapy(p, 0.5, 0.45);
  const vk = await stavVybiraku(p);
  const zoom1 = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
  pravda('klepnutí do mapy přiblíží', zoom1 > zoom0, `${zoom0} → ${zoom1}`);
  pravda('po klepnutí je vidět hlídaný okruh', vk.kruh,
    'bez kruhu není poznat, jak velké okolí se vybírá');
  pravda('a počet nabídek ještě před potvrzením',
    new RegExp('\\d+ ' + SLOVO).test(vk.pocet), vk.pocet + ' (čekalo se „' + SLOVO + '")');
  pravda('a potvrdit už jde', vk.potvrditJde === true, 'okruh je vidět, ale potvrdit nejde');
  /* Kruh sám o sobě řekne „takhle velké to je" jen tomu, kdo si deset
     kilometrů na mapě dokáže představit. Proto se od středu ke kraji
     táhne měřítko s číslem — a okruh se vybírá z viditelné řady, ne
     ze zabaleného seznamu, ve kterém není vidět, co všechno jde zvolit. */
  pravda('velikost okruhu je napsaná přímo na mapě', /^\d+[\s\u00a0]km$/.test(vk.meritko.trim()), `měřítko: „${vk.meritko}"`);
  pravda('okruh se vybírá z viditelné řady možností', v.kmMoznosti >= 5, `možností: ${v.kmMoznosti}`);
  /* TAŽENÍ ZNAČKY. Klepnutím se místo vybere, ale doladit se tím nedá:
     kdo se trefí o dvě stě metrů vedle, klepe znovu a doufá. Značka se
     proto dá chytit a posunout — a to je oprava výběru, ne nový výběr,
     takže se musí přepočítat počet pozemků i název obce. */
  {
    const kam = await p.evaluate(() => {
      const m = window.PK_VM_MAPA;
      const c = m.getContainer().getBoundingClientRect();
      let zn = null;
      m.eachLayer((l) => { if (l.getLatLng && l.options && l.options.draggable) zn = l; });
      if (!zn) return null;
      const t = m.latLngToContainerPoint(zn.getLatLng());
      return { tahnutelna: true, x: c.left + t.x, y: c.top + t.y,
        lat: zn.getLatLng().lat, lng: zn.getLatLng().lng };
    });
    pravda('značka na mapě jde chytit', !!(kam && kam.tahnutelna),
      'značka není označená jako tahatelná, dá se jen klepat');
    if (kam) {
      const predText = await p.evaluate(() => (document.getElementById('vm-pocet') || {}).textContent || '');
      /* Značka je ukotvená špičkou dole, takže se chytá kousek NAD
         ukotvením — tam, kde je vidět puntík. */
      await p.mouse.move(kam.x, kam.y - 16);
      await p.mouse.down();
      await p.mouse.move(kam.x + 70, kam.y - 66, { steps: 10 });
      await p.mouse.up();
      await p.waitForTimeout(700);
      const po = await p.evaluate(() => {
        const m = window.PK_VM_MAPA;
        let zn = null, kr = null;
        m.eachLayer((l) => {
          if (l.getLatLng && l.options && l.options.draggable) zn = l;
          if (l.getRadius && l.getLatLng) kr = l;
        });
        return { lat: zn.getLatLng().lat, lng: zn.getLatLng().lng,
          kruhLat: kr ? kr.getLatLng().lat : null, kruhLng: kr ? kr.getLatLng().lng : null,
          text: (document.getElementById('vm-pocet') || {}).textContent || '',
          potvrditJde: !document.getElementById('vm-ok').disabled };
      });
      pravda('tažením se značka opravdu přesune',
        Math.abs(po.lat - kam.lat) > 1e-4 || Math.abs(po.lng - kam.lng) > 1e-4,
        `z ${kam.lat.toFixed(4)},${kam.lng.toFixed(4)} na ${po.lat.toFixed(4)},${po.lng.toFixed(4)}`);
      /* Kruh musí jít se značkou. Kdyby zůstal, ukazoval by okolí
         jiného místa, než na které značka ukazuje. */
      pravda('a kruh jde s ní',
        po.kruhLat !== null && Math.abs(po.kruhLat - po.lat) < 1e-6 && Math.abs(po.kruhLng - po.lng) < 1e-6,
        `značka ${po.lat.toFixed(4)},${po.lng.toFixed(4)}, kruh ${po.kruhLat},${po.kruhLng}`);
      pravda('a pod mapou se přepočítá, co v okolí je',
        new RegExp('\\d+\\s*' + SLOVO + '|nic není').test(po.text) && po.text !== predText,
        `před: „${predText.slice(0, 50)}", po: „${po.text.slice(0, 50)}"`);
      pravda('a potvrdit jde i bez klepnutí, stačí přetáhnout', po.potvrditJde === true,
        'značka se posunula, ale výběr se nedá potvrdit');
    }
  }

  /* JAK VELKÁ JE PLOCHA, KTEROU SE ZNAČKA DÁ CHYTIT.
     Zkouška výš chytá značku 16 px nad kotvou, tedy přesně doprostřed
     puntíku — o VELIKOSTI té plochy tedy neříká nic. A právě ta byla
     malá: změřeno 46 px na šířku, tedy ±23 px od špendlíku. Na ťuknutí
     hranici 44 px splní, jenže tady se TAHÁ po mapě, která se zároveň
     posouvá: kdo se netrefí, posune místo značky celou mapu. Přišla na
     to stížnost se snímkem — „strašně malá zóna, kdy se toho dotýkám".
     Neměří se CSS (pseudoprvek ::before a jeho přesahy by se daly
     spočítat, ale nic to neříká o tom, co na těch bodech doopravdy
     leží), ale hit-test mřížky bodů kolem špendlíku. A pak se z kraje
     té plochy opravdu táhne — protože rozhoduje chování, ne čísla. */
  {
    const z = await p.evaluate(() => {
      const m = window.PK_VM_MAPA;
      let zn = null;
      m.eachLayer((l) => { if (l.getLatLng && l.options && l.options.draggable) zn = l; });
      if (!zn) return null;
      const c = m.getContainer().getBoundingClientRect();
      const t = m.latLngToContainerPoint(zn.getLatLng());
      const x = Math.round(c.left + t.x), y = Math.round(c.top + t.y);
      const el = zn.getElement();
      const patri = (px, py) => { const e = document.elementFromPoint(px, py); return !!(e && (e === el || el.contains(e))); };
      let vlevo = 0, vpravo = 0, nahoru = 0;
      for (let d = 1; d <= 70; d++) { if (patri(x - d, y - 16)) vlevo = d; else break; }
      for (let d = 1; d <= 70; d++) { if (patri(x + d, y - 16)) vpravo = d; else break; }
      for (let d = 1; d <= 80; d++) { if (patri(x, y - d)) nahoru = d; else break; }
      return { x, y, vlevo, vpravo, sirka: vlevo + vpravo + 1, vyska: nahoru + 1,
        lat: zn.getLatLng().lat, lng: zn.getLatLng().lng };
    });
    if (pravda('plocha značky se dá změřit', !!z, 'značka na mapě není')) {
      pravda(`značka se dá chytit aspoň v 60 px na šířku (${z.sirka} px)`, z.sirka >= 60,
        `plocha je široká jen ${z.sirka} px — při tažení po mapě se to netrefí`);
      pravda(`a aspoň ve 44 px na výšku (${z.vyska} px)`, z.vyska >= 44,
        `plocha je vysoká jen ${z.vyska} px`);
      /* A doopravdy: chytit značku u KRAJE té plochy, ne v jejím středu. */
      await p.mouse.move(z.x + z.vpravo - 3, z.y - 16);
      await p.mouse.down();
      await p.mouse.move(z.x + z.vpravo + 57, z.y - 76, { steps: 10 });
      await p.mouse.up();
      await p.waitForTimeout(700);
      const kam = await p.evaluate(() => {
        const m = window.PK_VM_MAPA;
        let zn = null;
        m.eachLayer((l) => { if (l.getLatLng && l.options && l.options.draggable) zn = l; });
        return { lat: zn.getLatLng().lat, lng: zn.getLatLng().lng };
      });
      pravda('a z kraje té plochy se opravdu chytí, ne že se posune mapa',
        Math.abs(kam.lat - z.lat) > 1e-4 || Math.abs(kam.lng - z.lng) > 1e-4,
        `značka zůstala na ${kam.lat.toFixed(4)},${kam.lng.toFixed(4)} — tažení chytlo mapu, ne ji`);
    }
  }

  /* ODDÁLENÍ. Stížnost se snímkem: „to přibližování pořád nefunguje,
     kruh se zvětšuje a zmenšuje přiblížením." Zvětšovat a zmenšovat se
     musí — deset kilometrů je deset kilometrů. Špatné bylo, co se kolem
     toho dělo: z okruhu se stala tečka, popisek „10 km" se schoval za
     značku místa a zbylo z něj „km", a vrátit se nešlo, protože mapa
     pod rukama skákat nesmí (na to si člověk stěžoval předtím).
     Kontroluje se tedy: v tom stavu se nabídne tlačítko, útržek
     popisku se nekreslí, a jedno klepnutí to vrátí zpátky. */
  {
    /* Oddálit se smí jen tam, kam mapa dovolí. Stálo tu natvrdo „nejníž
       čtyři", jenže nejmenší přiblížení si určuje mapa sama — a jakmile
       se klepnutím přestalo skákat na nejtěsnější možný rám, vyšlo
       „o pět stupňů níž" pod tu hranici. Leaflet ji uřízne, takže hodnota
       přečtená hned po setZoom() a ta o půl vteřiny později se rozešly a
       kontrola níž hlásila, že se mapa přiblížila sama. Nepřiblížila —
       zkouška chtěla něco, co mapa neumí. Čte se proto až ustálený stav. */
    const dolu = await p.evaluate(() => { const m = window.PK_VM_MAPA;
      m.setZoom(Math.max(m.getMinZoom(), m.getZoom() - 5)); return null; });
    await p.waitForTimeout(700);
    const dolu2 = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
    const stav = await p.evaluate(() => {
      const b2 = document.querySelector('#vm-zpet');
      const st = document.querySelector('.vm-meritko span');
      const vidno = (e) => { if (!e) return null; const r = e.getBoundingClientRect();
        return !e.hidden && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      /* Kruh je SVG cesta s čárkovaným okrajem. Nekouká se, jestli
         v dokumentu je (je tam pořád), ale jestli je VIDĚT. */
      const kr = document.querySelector('#vm-mapa path[stroke-dasharray]');
      const kruhVidet = kr ? parseFloat(getComputedStyle(kr).strokeOpacity || '1') > 0.05 : null;
      const znacka = document.querySelector('.vm-znacka span');
      const zr = znacka ? znacka.getBoundingClientRect() : null;
      return { tlacitko: vidno(b2), popisek: vidno(st), kruhVidet,
        znackaVyska: zr ? Math.round(zr.height) : 0,
        text: (b2 && b2.textContent || '').trim(), zoom: window.PK_VM_MAPA.getZoom() };
    });
    pravda('po oddálení, kde je z okruhu tečka, se nabídne cesta zpátky',
      stav.tlacitko === true, `zoom ${dolu2}, tlačítko ${stav.tlacitko}`);
    pravda('a říká, co udělá', /okruh/i.test(stav.text), `na tlačítku stojí „${stav.text}"`);
    pravda('útržek popisku „km" se v tom stavu nekreslí', stav.popisek === false,
      'zbyl viset popisek, ze kterého je vidět jen jednotka');
    /* A SÁM KRUH TAKY NE. Při pohledu na celou republiku má
       desetikilometrový okruh 13 px, tedy míň než špendlík (38 px) —
       špendlík pak stojí uprostřed malého čárkovaného kroužku a celé to
       vypadá jako rozbitá ikona, ne jako místo s okolím. Stížnost se
       snímkem to pojmenovala takhle: „pořád je ten špendlík nějaký divný
       a působí to zvláštně". */
    pravda('a nekreslí se ani sám kroužek, ve kterém by špendlík stál',
      stav.kruhVidet === false,
      `kruh je vidět i ve chvíli, kdy je menší než značka (${stav.znackaVyska} px)`);
    /* A hlavně: mapa se sama nepřesunula. To byla ta starší stížnost. */
    pravda('mapa se přitom sama nepřiblížila', stav.zoom === dolu2,
      `zoom ${dolu2} → ${stav.zoom}; pohled si řídí člověk, ne mapa`);

    /* Klepnout jde jen na to, co je vidět. Kdyby se tlačítko neukázalo,
       Playwright by tu po třiceti vteřinách spadl výjimkou — a spadlý
       test řekne mnohem míň než test, který nahlásí, co je špatně.
       (Tahle past už tenhle soubor jednou shodila.) */
    if (!stav.tlacitko) {
      pravda('klepnutí na ně okruh ukáže', false, 'tlačítko se vůbec neukázalo, nebylo na co klepnout');
      pravda('tlačítko pak zmizí, protože už není k čemu', false, 'nebylo na co klepnout');
      pravda('a popisek s kilometry je zase celý', false, 'nebylo na co klepnout');
      pravda('a kruh je zase vidět', false, 'nebylo na co klepnout');
    } else {
    await p.locator('#vm-zpet').click();
    await p.waitForTimeout(700);
    const zpet = await p.evaluate(() => {
      const b2 = document.querySelector('#vm-zpet');
      const st = document.querySelector('.vm-meritko span');
      const vidno = (e) => { if (!e) return null; const r = e.getBoundingClientRect();
        return !e.hidden && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const kr = document.querySelector('#vm-mapa path[stroke-dasharray]');
      return { tlacitko: vidno(b2), popisek: vidno(st), zoom: window.PK_VM_MAPA.getZoom(),
        kruhVidet: kr ? parseFloat(getComputedStyle(kr).strokeOpacity || '1') > 0.05 : null,
        meritko: ((st || {}).textContent || '').trim() };
    });
    pravda('klepnutí na ně okruh ukáže', zpet.zoom > dolu, `${dolu} → ${zpet.zoom}`);
    pravda('tlačítko pak zmizí, protože už není k čemu', zpet.tlacitko === false);
    pravda('a popisek s kilometry je zase celý', /^\d+[\s\u00a0]km$/.test(zpet.meritko),
      `měřítko: „${zpet.meritko}"`);
    /* Schování kruhu je dočasné, ne vypnutí funkce: jakmile je okruh
       zase větší než značka, musí se kreslit. Bez téhle druhé půlky by
       kontrolu splnilo i to, kdyby se kruh nekreslil nikdy. */
    pravda('a kruh je zase vidět', zpet.kruhVidet === true,
      'okruh se po klepnutí na tlačítko pořád nekreslí');
    }
  }

  /* Když je okruh vidět, další klepnutí už nemá skákat měřítkem — jen
     posune střed, aby se dal výběr doladit. */
  const zoomPred = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
  await klepniDoMapy(p, 0.62, 0.42);
  const zoomPo = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
  pravda('další klepnutí už jen posune střed, neskáče měřítkem', zoomPo === zoomPred,
    `${zoomPred} → ${zoomPo}`);

  // Tečky pozemků: kreslí se do plátna, takže se počítají barevné body.
  const tecek = await p.evaluate(() => {
    const c = document.querySelector('#vm-mapa canvas');
    if (!c) return -1;
    try {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
      return n;
    } catch (e) { return -2; }
  });
  pravda('na mapě jsou vidět tečky pozemků', tecek > 500,
    `barevných bodů v plátně: ${tecek} — bez teček se vybírá naslepo`);

  // --- jádro stížnosti: dá se PŘEKLIKÁVAT -----------------------------
  await jdiNaMisto(p, 49.195, 16.608);   // Brno
  const jm = await stavVybiraku(p);
  pravda('výběr se dá přesunout jinam', jm.pocet !== v.pocet,
    `před: „${v.pocet.trim()}", po: „${jm.pocet.trim()}"`);
  await jdiNaMisto(p, 50.661, 14.032);   // Ústí nad Labem
  const us = await stavVybiraku(p);
  pravda('a dá se přesunout znovu (a znovu, a znovu)', us.pocet !== jm.pocet,
    `Brno: „${jm.pocet.trim()}", Ústí: „${us.pocet.trim()}" — tohle dřív nešlo vůbec`);

  /* TAŽENÍ UŽ VÝBĚR NEMĚNÍ — a je to záměr, ne regrese.
     Dřív bylo vybrané místo to, co je právě uprostřed mapy, takže každé
     posunutí i přiblížení ho přepsalo. Kdo se chtěl jen oddálit a
     podívat, kam až deset kilometrů sahá, tím zároveň vybral jinde.
     Teď se mapa posouvá volně a místo se mění jedině klepnutím —
     to musí jít pořád, libovolněkrát (ověřeno o pár řádků výš). */
  const box = await p.locator('#vm-mapa').boundingBox();
  const pred = (await stavVybiraku(p)).pocet;
  /* TÁHNE SE ZE PRÁZDNÉ MAPY, NE ZE ŠPENDLÍKU. Vybrané místo je po
     předchozím kroku přesně uprostřed mapy, takže tam stojí i špendlík —
     a tažení za špendlík výběr měnit MÁ (kontrola „tažením se značka
     opravdu přesune" o kus výš). Tažení odsud tedy neměřilo mapu, ale
     značku; procházelo to jen o pár pixelů, protože se střed mapy trefil
     těsně pod její špičku. Jakmile se panel nad mapou o kousek zvětšil,
     střed se posunul dovnitř značky a zkouška spadla — na chování webu
     se přitom nezměnilo nic.
     Bere se proto bod pod značkou, ověřeně mimo ni i mimo její úchopovou
     zónu (ta sahá 18 px do stran a 6 px nad špičku). */
  const znacka = await p.evaluate(() => {
    const m = document.querySelector('.vm-znacka');
    const mp = document.getElementById('vm-mapa');
    if (!m || !mp) return null;
    const r = m.getBoundingClientRect(), b2 = mp.getBoundingClientRect();
    return { x: r.x - b2.x, y: r.y - b2.y, w: r.width, h: r.height };
  });
  const odsazeni = Math.min(150, box.height * 0.25);
  const zacX = box.x + box.width / 2;
  const zacY = box.y + box.height / 2 + odsazeni;
  pravda('tažení začíná mimo špendlík (jinak by se měřila značka, ne mapa)',
    !znacka || (zacY - box.y) > znacka.y + znacka.h + 40,
    `značka končí na ${znacka ? Math.round(znacka.y + znacka.h) : '?'} px, tažení začíná na ${Math.round(zacY - box.y)} px`);
  await p.mouse.move(zacX, zacY);
  await p.mouse.down();
  await p.mouse.move(zacX - 120, zacY - 90, { steps: 12 });
  await p.mouse.up();
  await p.waitForTimeout(900);
  const poTazeni = (await stavVybiraku(p)).pocet;
  pravda('tažením mapy se vybrané místo nezmění', poTazeni === pred,
    `před tažením „${pred.trim()}", po tažení „${poTazeni.trim()}"`);
  /* TAŽENÍ ZNAČKY NESMÍ ROZJET MAPU. Značka měla zapnutý automatický
     posun: na telefonu leží pod prstem a ten je od kraje mapy blízko
     pořád, takže se mapa při každém doladění rozjela sama a značka se
     proti ní skoro nehnula. Přesně na to přišla stížnost — že se značka
     skoro nehýbe a mapa zato extrémně. */
  {
    const stredPred = await p.evaluate(() => window.PK_VM_MAPA.getCenter().lng.toFixed(4));
    const zn = await p.locator('.vm-znacka').boundingBox();
    if (zn) {
      /* AŽ KE KRAJI MAPY. Automatický posun se spouští, teprve když je
         značka blízko okraje (44 px) — tažení doprostřed by ho nevyvolalo
         a kontrola by prošla i se zapnutým posunem. Vyzkoušeno. */
      const mapaBox = await p.locator('#vm-mapa').boundingBox();
      await p.mouse.move(zn.x + zn.width / 2, zn.y + zn.height - 4);
      await p.mouse.down();
      await p.mouse.move(mapaBox.x + 12, zn.y + zn.height - 4, { steps: 14 });
      await p.waitForTimeout(900);            // ať má automatický posun čas se rozjet
      await p.mouse.up();
      await p.waitForTimeout(800);
      const stredPo = await p.evaluate(() => window.PK_VM_MAPA.getCenter().lng.toFixed(4));
      /* Měří se JEN zeměpisná délka. Výška mapy se mění, když se text pod
         ní přelomí na druhý řádek (z „1 pozemek" na „0 pozemků"), a s ní
         se posune i střed na šířku — to není posun mapy, ale přeskládání
         stránky. Automatický posun by se navíc projevil právě do stran,
         protože se táhne ke kraji. */
      pravda('tažení značky nerozjede mapu pod ní', stredPred === stredPo,
        'střed mapy ' + stredPred + ' → ' + stredPo);
      // Značku vrátit doprostřed, ať kontroly za tímhle blokem měří totéž co dřív.
      await klepniDoMapy(p, 0.5, 0.45);
      await p.waitForTimeout(600);
    } else {
      pravda('značka je na mapě (jinak se tažení nedá zkusit)', false, 'značka se nenašla');
    }
  }

  // Ale klepnutí ho pořád přesune — jinak by výběr nešel opravit.
  await klepniDoMapy(p, 0.35, 0.35);
  const poKlepnuti = (await stavVybiraku(p)).pocet;
  pravda('ale klepnutí ho přesune dál', poKlepnuti !== poTazeni,
    `po klepnutí pořád „${poKlepnuti.trim()}"`);

  // Panel pořád ví, u které obce se právě je — jen se k ní dojde mapou.
  await jdiNaMisto(p, 50.028, 15.200);   // Kolín
  const uKolina = await stavVybiraku(p);
  /* Obec se pojmenuje podle nejbližšího pozemku v datech, ne podle seznamu
     okresních měst — u Kolína tak vyjde sousední vesnice. Kontroluje se
     proto to, na čem záleží: že výběr vůbec řekne, KDE se člověk nachází. */
  pravda('výběr sám pojmenuje obec, u které se zrovna je',
    /u obce \s*\S/.test(uKolina.pocet), uKolina.pocet);

  /* Přiblížení se musí řídit okruhem. S pevným zoomem byl kruh o poloměru
     10 km několikanásobně širší než obrazovka — na mapě po něm nebylo ani
     vidu a nebylo poznat, co se vlastně vybírá. */
  const ramec = () => p.evaluate(() => {
    const mapa = document.getElementById('vm-mapa');
    const k = document.querySelector('#vm-mapa path[stroke-dasharray]');
    if (!mapa || !k) return null;
    const m = mapa.getBoundingClientRect(), r = k.getBoundingClientRect();
    return {
      // Kolik z kruhu je vidět v mapě a jak velký je vůči ní.
      vejdeSe: r.left >= m.left - 4 && r.right <= m.right + 4 && r.top >= m.top - 4 && r.bottom <= m.bottom + 4,
      podil: Math.round(100 * r.width / m.width),
    };
  });
  const r10 = await ramec();
  pravda('po přesunu na obec je hlídaný okruh celý vidět', r10 && r10.vejdeSe,
    r10 ? `kruh zabírá ${r10.podil} % šířky mapy a přesahuje ven` : 'kruh na mapě není');
  pravda('a není přitom zbytečně malý', r10 && r10.podil >= 30,
    r10 ? `kruh je jen ${r10.podil} % šířky mapy — mapa je zbytečně oddálená` : 'kruh na mapě není');

  // Okruh.
  const pohledPred50 = await p.evaluate(() => {
    const m = window.PK_VM_MAPA, c = m.getCenter();
    return { z: m.getZoom(), lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5) };
  });
  await p.check('input[name="vm-km"][value="50"]');
  await p.waitForTimeout(1400);
  const sirsi = await stavVybiraku(p);
  pravda('větší okruh ukáže víc pozemků už ve výběru',
    (parseInt(sirsi.pocet, 10) || 0) > (parseInt(uKolina.pocet, 10) || 0),
    `10 km: „${uKolina.pocet.trim()}", 50 km: „${sirsi.pocet.trim()}"`);
  /* MAPA SE PŘI ZVĚTŠENÍ OKRUHU NEHNE — ani tady. Dřív se čekalo, že
     padesátikilometrový kruh bude „pořád celý vidět", tedy že se mapa
     kvůli němu oddálí. Stížnost to přebila: „ať mě to nechá tam, kde
     mám přiblíženo, bez ohledu na to, jak přepínám velikost kruhu."
     Nevidět kruh je menší zlo než přijít o svůj pohled; že o tom člověk
     ví, hlídá kontrola tlačítka „Ukázat okruh" o kus výš. */
  const pohledPo50 = await p.evaluate(() => {
    const m = window.PK_VM_MAPA, c = m.getCenter();
    return { z: m.getZoom(), lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5) };
  });
  pravda('po zvětšení okruhu zůstane přiblížení i střed mapy beze změny',
    pohledPo50.z === pohledPred50.z && pohledPo50.lat === pohledPred50.lat
      && pohledPo50.lng === pohledPred50.lng,
    `před: zoom ${pohledPred50.z} na ${pohledPred50.lat},${pohledPred50.lng}; ` +
    `po: zoom ${pohledPo50.z} na ${pohledPo50.lat},${pohledPo50.lng}`);
  const r50 = await ramec();
  pravda('a kruh se pořád kreslí, jen přetéká', r50 && r50.podil > 0,
    r50 ? `kruh zabírá ${r50.podil} % šířky mapy` : 'kruh na mapě není');

  // Zavřít se dá, aniž se cokoli uloží — to je ta možnost couvnout.
  /* ALE JEN TOLIK, KOLIK JE POTŘEBA. Měří se u NEJMENŠÍHO okruhu a
     z pohledu na celou republiku — jinde je skok malý sám od sebe a
     kontrola by neměřila nic (vyzkoušeno: se starým chováním prošla).
     Rámovalo se nejtěsnějším možným rámem, takže jedno klepnutí skočilo
     ze zoomu 7 na 12, tedy dvaatřicetkrát blíž a naráz — stížnost to
     pojmenovala tak, že náhodné klepnutí extrémně přiblíží. Čtyři stupně
     (šestnáctkrát) jsou u dvoukilometrového okruhu nutné, aby bylo co
     potvrdit; pátý už jen zahodí okolí, podle kterého se člověk
     zorientuje. */
  {
    /* Okruh i výběr se na konci vrátí, jak byly — kontroly za tímhle
       blokem počítají se stavem, který si nastavily samy. */
    const puvodniKm = await p.evaluate(() => {
      const r = document.querySelector('input[name="vm-km"]:checked');
      return r ? r.value : null;
    });
    await p.evaluate(() => {
      const r = document.querySelector('input[name="vm-km"][value="2"]');
      if (r) r.click();
      window.PK_VM_MAPA.setZoom(7);
    });
    await p.waitForTimeout(700);
    const zMalo0 = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
    await klepniDoMapy(p, 0.45, 0.4);
    await p.waitForTimeout(700);
    const zMalo1 = await p.evaluate(() => window.PK_VM_MAPA.getZoom());
    pravda('u nejmenšího okruhu se měří ten největší skok (jinak zkouška nic neměří)',
      zMalo1 > zMalo0, `${zMalo0} → ${zMalo1} — nepřiblížilo se vůbec`);
    pravda('ale nespadne rovnou na nejtěsnější možný rám', zMalo1 - zMalo0 <= 4,
      `${zMalo0} → ${zMalo1}, tedy o ${zMalo1 - zMalo0} stupňů naráz`);
    if (puvodniKm) {
      await p.evaluate((v) => {
        const r = document.querySelector(`input[name="vm-km"][value="${v}"]`);
        if (r) r.click();
      }, puvodniKm);
      await p.waitForTimeout(400);
    }
    await klepniDoMapy(p, 0.5, 0.45);
    await p.waitForTimeout(600);
  }

  /* --- NULA NESMÍ BÝT SLEPÁ ULIČKA -------------------------------
     Pod „0 pozemků v okruhu 2 km" svítilo plné tlačítko „Zobrazit
     pozemky", které vede na prázdný seznam. Ze stejného průchodu se
     přitom ví, v jakém okruhu už něco je — tak se to nabídne a jedním
     klepnutím se tam dá přepnout.
     Místo se hledá v datech: bod, kde do dvou kilometrů není nic a do
     deseti ano. Kdyby se vzalo natvrdo, stačí jedna nová nabídka
     v okolí a zkouška měří něco jiného, než si myslí. */
  {
    const misto = (() => {
      const R = 6371, rad = Math.PI / 180;
      const km = (a, b, c2, e) => { const dLat = (c2 - a) * rad, dLng = (e - b) * rad;
        const q = Math.sin(dLat / 2) ** 2 + Math.cos(a * rad) * Math.cos(c2 * rad) * Math.sin(dLng / 2) ** 2;
        return 2 * R * Math.asin(Math.min(1, Math.sqrt(q))); };
      const POZEMKY = (JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8'))
        .opportunities || []).filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number' && x.price > 0);
      for (const x of POZEMKY) {
        const la = x.lat + 0.05, ln = x.lng;
        let blizko = 0, dal = 0;
        for (const y of POZEMKY) { const v = km(la, ln, y.lat, y.lng); if (v <= 2) blizko++; if (v <= 10) dal++; }
        if (!blizko && dal) return { lat: la, lng: ln, dal };
      }
      return null;
    })();
    pravda('v datech je místo, kde do 2 km nic není a do 10 km ano (jinak zkouška nic neměří)',
      !!misto, 'takové místo se nenašlo — kontroly níž by neměly co hlídat');
    if (misto) {
      const puvodni = await p.evaluate(() => {
        const r = document.querySelector('input[name="vm-km"]:checked');
        return r ? r.value : null;
      });
      await p.evaluate((m) => {
        const r = document.querySelector('input[name="vm-km"][value="2"]');
        if (r) r.click();
        window.PK_VM_MAPA.setView([m.lat, m.lng], 12);
      }, misto);
      await p.waitForTimeout(700);
      await klepniDoMapy(p, 0.5, 0.5);
      await p.waitForTimeout(900);
      const stav = await p.evaluate(() => {
        const el = document.getElementById('vm-pocet');
        const btn = el ? el.querySelector('.vm-vetsi') : null;
        return { text: el ? el.innerText.replace(/\s+/g, ' ').trim() : '',
          tlacitko: btn ? { t: btn.textContent.trim(), km: btn.getAttribute('data-km'),
            v: Math.round(btn.getBoundingClientRect().height) } : null };
      });
      pravda('na prázdném okolí to opravdu hlásí nulu (jinak se neměří ten případ)',
        /^0 /.test(stav.text), `stojí tam „${stav.text.slice(0, 70)}"`);
      pravda('a nabídne širší okruh, ve kterém něco je', !!stav.tlacitko && /\d+[\s\u00a0]km/.test(stav.tlacitko.t),
        `pod nulou nestojí žádná cesta ven: „${stav.text.slice(0, 90)}"`);
      pravda('a to tlačítko se dá trefit prstem', !!stav.tlacitko && stav.tlacitko.v >= 44,
        stav.tlacitko ? `${stav.tlacitko.v} px` : '(není)');
      if (stav.tlacitko) {
        await p.click('.vm-vetsi');
        await p.waitForTimeout(1100);
        const po = await p.evaluate(() => ({
          text: document.getElementById('vm-pocet').innerText.replace(/\s+/g, ' ').trim(),
          zvoleno: (document.querySelector('input[name="vm-km"]:checked') || {}).value }));
        pravda('klepnutí na ni okruh přepne a pozemky se objeví',
          po.zvoleno === stav.tlacitko.km && !/^0 /.test(po.text),
          `okruh ${po.zvoleno}, text „${po.text.slice(0, 70)}"`);
      }
      /* --- PŘEPÍNÁNÍ OKRUHU NESMÍ HÝBAT MAPOU ---------------------
         Patička roste s obsahem, mapa nad ní bere zbytek — takže když
         se pod nulou objevilo tlačítko „Zkusit 20 km", patička
         povyrostla a mapa se o tolik zmenšila. Naměřeno na telefonu
         390×844: 555 → 503 px, a to při každém přepnutí okruhu.
         Odtud stížnost „je to jak domeček z karet". */
      {
        const stavy = [];
        for (const v of ['2', '10', '50', '2']) {
          await p.evaluate((x) => {
            const r = document.querySelector(`input[name="vm-km"][value="${x}"]`);
            if (r) r.click();
          }, v);
          await p.waitForTimeout(650);
          stavy.push(await p.evaluate((x) => {
            const m = window.PK_VM_MAPA, c = m ? m.getCenter() : null;
            /* Posun se měří v PIXELECH proti prvnímu stavu — proč ne ve
               stupních, viz posunPx() v bloku o změně okruhu níž. */
            if (c && !window.__pkPrvniStred) window.__pkPrvniStred = { lat: c.lat, lng: c.lng };
            const o = window.__pkPrvniStred;
            let px = null;
            if (c && o) {
              const a = m.latLngToContainerPoint(window.L.latLng(o.lat, o.lng));
              const b = m.latLngToContainerPoint(c);
              px = Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 10) / 10;
            }
            return {
              posunPx: px,
              km: x,
              mapa: Math.round(document.getElementById('vm-mapa').getBoundingClientRect().height),
              pata: Math.round(document.querySelector('.vm-pata').getBoundingClientRect().height),
              tlacitko: !!document.querySelector('#vm-pocet .vm-vetsi'),
              stred: c ? c.lat.toFixed(5) + ',' + c.lng.toFixed(5) : null,
              z: m ? m.getZoom() : null,
            };
          }, v));
        }
        /* Bez těchhle dvou pojistek by kontrola prošla, i kdyby se
           vůbec nic nepřepínalo: měřila by pořád tentýž stav. */
        pravda('mezi okruhy se opravdu střídá stav s nabídkou a bez ní (jinak zkouška nic neměří)',
          stavy.some((x) => x.tlacitko) && stavy.some((x) => !x.tlacitko),
          'nabídka širšího okruhu se neukázala ani v jednom z okruhů 2/10/50');
        /* CO SE TU DÁ SLÍBIT A CO NE. Stálo tu „mapa nezmění výšku ani
           o pixel" a drželo to jen díky rezervě .vm-pocet{min-height:79px}.
           Rezerva ale platí pro JEDEN stav textu: jak se u malého okruhu
           přidá řádek s nabídkou širšího okruhu, patička je o 16 px vyšší
           a mapa o tolik nižší. Naměřeno v sandboxu na 320×640 (a v CI
           i na 390×844, kde se text láme jinak):

             2 km  mapa 218, patička 299   ← řádek s nabídkou JE
             10 km mapa 234, patička 283   ← není
             50 km mapa 234, patička 283   ← není
             2 km  mapa 218, patička 299   ← je

           Ten řádek je rozhodnutí designu, ne vada: u okruhu, kde nic
           není, se nabízí větší. Slib „ani o pixel" je proti němu
           nesplnitelný, a nesplnitelný slib se nehlídá — hlídá se ten
           pravý: ve STEJNÉM stavu musí být výška stejná (žádný domeček
           z karet při přepínání mezi 10 a 50 km) a POHLED se nesmí
           pohnout ani tak, ani tak. O tom druhém viz oddíl 425: Leaflet
           si při změně rámu drží levý horní roh, ne střed, takže se
           vybrané místo samo odsunulo o 196 m. */
        const podleStavu = {};
        for (const x of stavy) {
          const k = x.tlacitko ? 's nabídkou' : 'bez nabídky';
          (podleStavu[k] = podleStavu[k] || []).push(x.mapa);
        }
        const rozhozene = Object.keys(podleStavu).filter((k) => new Set(podleStavu[k]).size > 1);
        const vypis = stavy.map((x) => `${x.km} km → mapa ${x.mapa}, patička ${x.pata}`
          + ` (${x.tlacitko ? 's nabídkou' : 'bez nabídky'}), střed ${x.stred}@${x.z}`
          + ` (${x.posunPx} px od prvního)`).join('; ');
        pravda('a ve stejném stavu má mapa pořád stejnou výšku', rozhozene.length === 0,
          `rozchází se: ${rozhozene.join(', ')} — ${vypis}`);
        const zoomy = [...new Set(stavy.map((x) => x.z))];
        const nejvicPx = Math.max(...stavy.map((x) => (x.posunPx == null ? 999 : x.posunPx)));
        pravda('a pohled se přepínáním okruhu nepohne, ani když se rám mapy změní',
          zoomy.length === 1 && nejvicPx < 1, `nejvíc ${nejvicPx} px — ${vypis}`);
      }

      /* --- ŠTÍTEK S KILOMETRY NESMÍ LEŽET NA ZNAČCE ----------------
         Visel na kraji kruhu vystředěný, tedy půlkou dovnitř. U malého
         kruhu tím skončil na špendlíku a z „10 km" bylo vidět „0 km"
         (naměřeno: štítek 193+54 px, špendlík 181+28 px). */
      {
        /* ODDÁLIT. Blok výš pracuje na přiblížení 12, kde má i pětikilo-
           metrový kruh přes 400 px — tam se štítek na značku nedostane,
           ať visí jakkoli, a kontrola by prošla i s původním zavěšením
           (přistihla mě tím pojistka „je mezi nimi i malý kruh"). Měří
           se proto z výšky, ve které přišla stížnost. */
        /* POŘADÍ JE DŮLEŽITÉ: nejdřív okruh, teprve pak oddálit.
           Od 9. 11. si mapa sama srovná pohled, když je z okruhu tečka
           (viz přepínač okruhu v js/main.js) — takže kdyby se oddálilo
           první a okruh se přepínal potom, mapa by se vrátila zpátky
           a všechny měřené kruhy by byly velké. Přistihla mě tím
           pojistka „je mezi nimi i malý kruh": hlásila 284 až 2 832 px.
           Oddálení RUKOU se nepřebíjí, proto takhle. */
        const nalezy = [];
        for (const v of ['5', '10', '20', '50']) {
          await p.evaluate((x) => {
            const r = document.querySelector(`input[name="vm-km"][value="${x}"]`);
            if (r) r.click();
          }, v);
          await p.waitForTimeout(400);
          await p.evaluate(() => { window.PK_VM_MAPA.setZoom(8); });
          await p.waitForTimeout(500);
          nalezy.push(await p.evaluate((x) => {
            const st = document.querySelector('.vm-meritko span');
            const pin = document.querySelector('.vm-znacka');
            if (!st || !pin) return { km: x, merim: false };
            if (getComputedStyle(st.parentElement).visibility === 'hidden') return { km: x, merim: false };
            const a2 = st.getBoundingClientRect(), b2 = pin.getBoundingClientRect();
            const prekryv = !(a2.left > b2.right || a2.right < b2.left || a2.top > b2.bottom || a2.bottom < b2.top);
            /* Jak je kruh na obrazovce velký — na velkém kruhu se štítek
               na značku nedostane, ať je zavěšený jakkoli. */
            const kruh = document.querySelector('#vm-mapa path[stroke-dasharray]');
            const sirka = kruh ? Math.round(kruh.getBoundingClientRect().width) : 0;
            return { km: x, merim: true, prekryv, sirka, text: st.textContent };
          }, v));
        }
        const merene = nalezy.filter((x) => x.merim);
        pravda('štítek s kilometry je aspoň u jednoho okruhu vidět (jinak zkouška nic neměří)',
          merene.length > 0, 'ani u jednoho z okruhů 5/10/20/50 se štítek nekreslil');
        /* A hlavně: musí mezi nimi být ten TĚSNÝ případ. Na velkém kruhu
           by kontrola prošla i s původním zavěšením štítku. */
        pravda('a je mezi nimi i kruh tak malý, že o to místo se štítkem soupeří',
          merene.some((x) => x.sirka > 0 && x.sirka < 140),
          'všechny měřené kruhy byly široké — na nich štítek na značku nedosáhne tak jako tak: '
            + merene.map((x) => `${x.km} km → ${x.sirka} px`).join(', '));
        pravda('štítek s kilometry neleží na značce místa',
          merene.every((x) => !x.prekryv),
          merene.filter((x) => x.prekryv).map((x) => `${x.km} km (kruh ${x.sirka} px)`).join(', '));
      }

      if (puvodni) {
        await p.evaluate((v) => {
          const r = document.querySelector(`input[name="vm-km"][value="${v}"]`);
          if (r) r.click();
        }, puvodni);
        await p.waitForTimeout(400);
      }
    }
  }

  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  const zavreno = await stavVybiraku(p);
  pravda('výběr se dá zavřít, aniž se cokoli uloží',
    !zavreno.otevreno && !zavreno.ulozeno,
    `otevřeno: ${zavreno.otevreno}, uloženo: ${zavreno.ulozeno}`);
  pravda('při výběru místa nespadl žádný skript', chyby.length === 0, chyby[0]);
  await ctx.close();
}

// --- 1b) A hlavně: okolí opravdu OMEZÍ seznam ------------------------
{
  const { ctx, p, chyby } = await telefon(null);
  const cely = await p.evaluate(() => (document.getElementById('mvt-count') || {}).textContent || '');
  // Místo nastavíme přes výběr místa: najdeme obec a potvrdíme.
  await otevriVybirac(p, '#map-near');
  await jdiNaMisto(p, 50.028, 15.200);   // Kolín
  const nabidka = (await stavVybiraku(p)).pocet;
  await potvrdVyber(p, 'výběr místa');
  await p.waitForTimeout(2200);

  const v = await p.evaluate(() => {
    // Čísla se na webu píšou s mezerou po tisících („1 940"), takže se
    // mezery musí nejdřív vyhodit — jinak by z „1 940" vyšla jednička.
    const cislo = (t) => { const m = String(t || '').match(/\d[\d\s\u00a0]*/); return m ? +m[0].replace(/[\s\u00a0]/g, '') : null; };
    const misto = (() => { try { return JSON.parse(localStorage.getItem('pk_misto_v1') || 'null'); } catch (e) { return null; } })();
    // Vzdálenost každé vypsané karty od uloženého místa se spočítat nedá
    // (karta nenese souřadnice), takže se porovnává to, co web tvrdí:
    // číslo v hlavičce, počet v přepínači a čísla u kategorií.
    return {
      vybirac: !!document.querySelector('.vm-ov'),
      vSeznamu: cislo((document.getElementById('mvt-count') || {}).textContent),
      hlavicka: (document.querySelector('.kh-txt b') || {}).textContent || '',
      pod: (document.querySelector('.kh-txt span') || {}).textContent || '',
      znacka: !!document.querySelector('.pk-misto'),
      kruh: !!document.querySelector('#leaflet-map path[stroke-dasharray]'),
      cipy: [...document.querySelectorAll('.filter-chip')]
        .filter((b) => b.style.display !== 'none')
        .map((b) => ({ typ: b.getAttribute('data-type'), n: cislo(b.querySelector('.chip-n')?.textContent) })),
      misto,
      karet: document.querySelectorAll('.opp-item').length,
      // Dvě různé nabídky v jedné vsi jsou normální — duplicita je až tehdy,
      // když se shoduje celý obsah karty (obec, cena, výměra).
      karty: [...document.querySelectorAll('.opp-item')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    };
  });
  const celyPocet = ((cely.match(/\d[\d\s\u00a0]*/) || [''])[0] || '').replace(/[\s\u00a0]/g, '');
  pravda('bez okolí je v seznamu celá republika', +celyPocet > 500, `bylo jen ${celyPocet}`);
  pravda('potvrzení výběr zavře', v.vybirac === false);
  // TOHLE je ta chyba: dřív tu zůstalo 1940.
  pravda('po nastavení místa se seznam zúží na okolí',
    v.vSeznamu != null && v.vSeznamu < +celyPocet / 5,
    `v seznamu zůstalo ${v.vSeznamu} z ${celyPocet} — okolí se neprojevilo`);
  // Co výběr sliboval, to se má i vypsat.
  pravda('vypsaný počet sedí s tím, co výběr sliboval',
    v.vSeznamu === (parseInt(nabidka, 10) || -1),
    `výběr sliboval „${nabidka.trim()}", v seznamu je ${v.vSeznamu}`);
  pravda('hlavička nad mapou říká, že jde o okolí', /okolí/i.test(v.hlavicka), v.hlavicka);
  pravda('a uvádí okruh v kilometrech', /\d+[\s\u00a0]km/.test(v.pod), v.pod);
  // Hlídané místo musí být vidět i na hlavní mapě, ne jen v textu nad ní.
  pravda('hlídané místo je vidět na hlavní mapě', v.znacka,
    'na mapě se neobjevilo nic — text se změnil, ale mapa zůstala stejná');
  pravda('a je kolem něj vidět hlídaný okruh', v.kruh,
    'bez kruhu není poznat, jak velké okolí se vlastně hlídá');
  // Druhá polovina té chyby: čísla u kategorií zůstávala za celou ČR.
  const vse = v.cipy.find((c) => c.typ === 'all');
  pravda('čísla u kategorií sedí s tím, co je v seznamu',
    vse && vse.n === v.vSeznamu,
    `„Vše" hlásí ${vse && vse.n}, v seznamu je ${v.vSeznamu}`);
  const soucet = v.cipy.filter((c) => c.typ !== 'all').reduce((a, c) => a + (c.n || 0), 0);
  pravda('a dávají dohromady součet', soucet === vse.n, `${soucet} × ${vse.n}`);
  pravda('místo dostalo jméno podle nejbližší obce', !!(v.misto && v.misto.nazev), JSON.stringify(v.misto));

  // Ve výpisu nesmí být tentýž pozemek dvakrát.
  const dvakrat = [...new Set(v.karty.filter((o, i) => v.karty.indexOf(o) !== i))];
  pravda('ve výpisu není táž nabídka dvakrát', dvakrat.length === 0,
    'opakuje se: ' + dvakrat.map((x) => x.slice(0, 60)).join(' || '));
  /* Ve vybraném okruhu duplicita být nemusí, takže by tahle kontrola sama
     mlčela i s rozbitým odstraňováním. Spočítáme si proto rovnou z dat,
     kolik nabídek po odstranění duplicit zbýt MÁ, a porovnáme s tím, co
     web hlásí za celou republiku. */
  const surova = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  /* Dražby po termínu se do počtu nepočítají — dražit se po termínu nedá,
     takže to není příležitost (viz scripts/test-vypadky.mjs). Bez tohohle
     pravidla by kontrola hlásila rozdíl pokaždé, když v datech zrovna
     nějaká prošlá dražba je, a vypadalo by to jako rozbité odstraňování
     duplicit. Datum se čte touž funkcí jako v prohlížeči. */
  // js/terminy.js se věší na globalThis, není to modul pro require —
  // načteme ho stejně, jako to dělá generátor stránek.
  new Function(readFileSync(new URL('../js/terminy.js', import.meta.url), 'utf8'))();
  const T = globalThis.PK_TERMINY;
  const zive = surova.filter((d) => { const n = T.daysUntil(d.extra); return !(n != null && n < 0); });
  /* Pravidlo pro duplicity se tu dřív počítalo vlastní kopií (shoda obce,
     okresu, ceny, výměry a druhu). Jenže tahle kopie se rozešla s tím, co
     web opravdu dělá: shoda v těchhle pěti údajích ještě neznamená týž
     pozemek — v Polici nad Metují měly čtyři sousední parcely stejnou
     výměru i vyvolávací cenu, ale každá svůj termín dražby. Test proto
     počítá TOUŽ funkcí jako prohlížeč (js/hlidani-logika.js) a porovnává
     s tím, co web ukázal. Kdyby ji web přestal používat, čísla se rozejdou
     a test to chytí — o to tu jde. */
  const PKH = createRequire(import.meta.url)(new URL('../js/hlidani-logika.js', import.meta.url).pathname);
  const bezDupl = PKH.bezDuplicit(zive);
  pravda('v datech vůbec nějaké duplicity jsou (jinak test nic nedokazuje)',
    bezDupl.length < zive.length,
    `v souboru je ${surova.length} nabídek a všechny jsou jedinečné`);
  pravda('web ukazuje data bez duplicit',
    +celyPocet === bezDupl.length,
    `web hlásí ${celyPocet}, po odstranění duplicit a dražeb po termínu má být ${bezDupl.length}` +
    ` (v souboru ${surova.length}, z toho ${surova.length - zive.length} po termínu)`);

  // Okruh se dá změnit a seznam na to zareaguje. Nastavuje se tam, kde
  // se místo vybírá — vlastní rozbalovací seznam nad výpisem byl druhý
  // ovladač na touž práci a zmizel i s tabulí (29. 10.).
  await zapniOkoli(p, 50);
  await p.waitForTimeout(1600);
  const siroky = await p.evaluate(() => {
    const m = String((document.getElementById('mvt-count') || {}).textContent || '').match(/\d[\d\s\u00a0]*/);
    return { n: m ? +m[0].replace(/[\s\u00a0]/g, '') : null, pod: (document.querySelector('.kh-txt span') || {}).textContent || '' };
  });
  pravda('větší okruh ukáže víc pozemků', siroky.n > v.vSeznamu,
    `do 10 km ${v.vSeznamu}, do 50 km ${siroky.n}`);
  pravda('a hlavička se změní taky', /50[\s\u00a0]km/.test(siroky.pod), siroky.pod);

  // Místo se dá vybrat ZNOVU — ne že jednou klepnu a je konec.
  // Dřív na to bylo zvláštní tlačítko „Změnit místo" v tabuli nad
  // výpisem; dnes to dělá totéž „Pozemky v okolí", které místo vybírá
  // poprvé — výběr se otevře na tom uloženém.
  await rozbalHledani(p);
  const jdeZmenit = await p.locator('#map-near').isVisible().catch(() => false);
  pravda('u uloženého místa jde výběr otevřít znovu', jdeZmenit,
    'jediná cesta jinam vedla přes zrušení místa a začít od nuly');
  await otevriVybirac(p, '#map-near');
  const znovu = await stavVybiraku(p);
  pravda('výběr místa se dá otevřít znovu', znovu.otevreno,
    'po jednom výběru už se nedá nic změnit — přesně na tohle si člověk stěžoval');
  pravda('a pamatuje si zvolený okruh', znovu.km === '50', `nabízí ${znovu.km} km místo 50`);
  if (znovu.otevreno) {
    await jdiNaMisto(p, 49.414, 14.657);   // Tábor
    await potvrdVyber(p, 'výběr místa');
    await p.waitForTimeout(2200);
    const druhe = await p.evaluate(() => ({
      hlavicka: (document.querySelector('.kh-txt b') || {}).textContent || '',
      misto: (() => { try { return JSON.parse(localStorage.getItem('pk_misto_v1') || 'null'); } catch (e) { return null; } })(),
    }));
    pravda('druhý výběr hlídané místo opravdu přepíše',
      druhe.misto && v.misto && (Math.abs(druhe.misto.lat - v.misto.lat) > 0.1 || Math.abs(druhe.misto.lng - v.misto.lng) > 0.1),
      `${JSON.stringify(v.misto)} → ${JSON.stringify(druhe.misto)}`);
    pravda('a hlavička se přepíše s ním', /okolí/i.test(druhe.hlavicka), druhe.hlavicka);
  } else {
    pravda('druhý výběr hlídané místo opravdu přepíše', false, 'výběr místa se podruhé vůbec neotevřel');
    pravda('a hlavička se přepíše s ním', false, 'výběr místa se podruhé vůbec neotevřel');
  }

  /* A DÁ SE VRÁTIT NA CELOU REPUBLIKU — KŘÍŽKEM NA ODZNAKU.
     Tohle je celá nová podoba hlídaného místa (29. 10.): po výběru
     nezbyde tabule, ale jeden odznak s křížkem. Majitel: „člověk si má
     vybrat a pak tam má být jen tlačítko s křížkem na zrušení."
     Křížek ruší OBOJÍ — zobrazení i uložené místo. Dřív to byla dvě
     tlačítka („Zobrazit celou ČR" a „Zrušit místo"); bez tabule by po
     tom prvním zbyl stav, který není nikde vidět. */
  await rozbalHledani(p);
  const odznak = await p.evaluate(() => {
    const b = document.querySelector('#ms-chipy .msch[data-okoli]');
    if (!b) return null;
    const x = b.querySelector('.msch-x svg');
    const r = x ? x.getBoundingClientRect() : null;
    return { txt: b.textContent.trim(), jmeno: b.getAttribute('aria-label') || '',
      kriz: r ? Math.round(r.width) : 0, vyska: Math.round(b.getBoundingClientRect().height) };
  });
  pravda('po výběru místa zbyl odznak, ne tabule', !!odznak,
    'odznak #ms-chipy .msch[data-okoli] na stránce není');
  pravda('a žádná tabule nad výpisem nezůstala',
    await p.evaluate(() => !document.getElementById('misto-pruh')),
    'proužek #misto-pruh je zpátky — měřeno 236 px a pět ovladačů');
  if (odznak) {
    pravda('odznak říká místo i okruh',
      /50[\s\u00a0]km/.test(odznak.txt) && /okolí/i.test(odznak.txt), odznak.txt);
    /* Křížek měl přesně 0 × 0 px: `.ik` nastavuje tah, ne rozměr, a ten
       si tady nikdo nenastavil. Odznak tedy vypadal jako nápis, i když
       přístupné jméno slibovalo „Zrušit". */
    pravda('a je na něm VIDĚT křížek', odznak.kriz >= 12, `křížek má ${odznak.kriz} px`);
    pravda('odznak unese prst (44 px)', odznak.vyska >= 44, `${odznak.vyska} px`);
  }
  await p.locator('#ms-chipy .msch[data-okoli]').click().catch(() => {});
  await p.waitForTimeout(1500);
  const zpet = await p.evaluate(() => {
    const m = String((document.getElementById('mvt-count') || {}).textContent || '').match(/\d[\d\s\u00a0]*/);
    return { n: m ? +m[0].replace(/[\s\u00a0]/g, '') : null, ulozeno: !!localStorage.getItem('pk_misto_v1'),
      odznaku: document.querySelectorAll('#ms-chipy .msch[data-okoli]').length };
  });
  pravda('křížek vrátí celou republiku', zpet.n === +celyPocet, `${zpet.n} × ${celyPocet}`);
  pravda('a hlídané místo zruší celé', !zpet.ulozeno,
    'místo zůstalo uložené, ale není ho kde vidět ani zrušit');
  pravda('a odznak zmizí s ním', zpet.odznaku === 0, `zbylo ${zpet.odznaku}`);
  pravda('při práci s okolím nespadl žádný skript', chyby.length === 0, chyby[0]);
  await ctx.close();
}

// --- 1c) Prázdný okruh poradí, místo aby mlčel -----------------------
{
  const { ctx, p } = await telefon(null);
  await p.evaluate(() => {
    // Místo uprostřed republiky s malým okruhem — ať je jistota, že bude prázdno.
    localStorage.setItem('pk_misto_v1', JSON.stringify({ lat: 49.74, lng: 15.34, km: 2, nazev: null }));
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4200);
  await zapniOkoli(p);
  await p.waitForTimeout(1800);
  const v = await p.evaluate(() => ({
    zprava: (document.querySelector('.opp-list .map-count') || {}).textContent || '',
    vetsi: !!document.querySelector('#okoli-vic'),
    pryc: !!document.querySelector('#okoli-pryc'),
  }));
  pravda('prázdný okruh to řekne narovinu', /nic není/.test(v.zprava), v.zprava.slice(0, 90));
  pravda('a rovnou nabídne větší okruh', v.vetsi,
    'bez nabídky zůstane člověk u prázdného seznamu a neví, co dál');
  pravda('i cestu zpátky na celou ČR', v.pryc);
  // Nabídka musí opravdu fungovat.
  if (v.vetsi) {
    await p.locator('#okoli-vic').click();
    await p.waitForTimeout(1600);
    const po = await p.evaluate(() => {
      const m = String((document.getElementById('mvt-count') || {}).textContent || '').match(/\d[\d\s\u00a0]*/);
      return m ? +m[0].replace(/[\s\u00a0]/g, '') : 0;
    });
    pravda('po zvětšení okruhu se něco najde', po > 0, `pořád ${po}`);
  }
  // Pády: název obce se nesmí ohýbat („od Loučeň" je stejná bota jako
  // „v Vysočina kraji").
  const texty = await p.evaluate(() => [
    (document.querySelector('.kh-txt b') || {}).textContent,
    (document.querySelector('#ms-chipy .msch[data-okoli]') || {}).textContent,
    (document.querySelector('.opp-list .map-count') || {}).textContent,
  ].join(' | '));
  pravda('nikde se neskloňuje název obce', !/\bod [A-ZŠČŘŽÝÁÍÉŮÚĎŤŇ][a-zěščřžýáíéúůďťň]+(?![\p{L}])(?! \()/u.test(texty),
    texty.slice(0, 120));
  await ctx.close();
}

// --- 2) Vybrané místo se drží MAPY, ne středu okna ------------------
/* Stížnost: „proč kolo pokrývá větší vzdálenost, když oddaluju? To
   nedává smysl. Navíc se seká."
   Vybrané místo BYLO to, co je právě uprostřed mapy (kříž napevno
   uprostřed okna). Každé posunutí i přiblížení ho tedy změnilo: kdo se
   chtěl jen oddálit a podívat, kam až deset kilometrů sahá, tím zároveň
   vybral jiné místo a kruh se přesunul. Poloměr přitom vždycky seděl
   (změřeno 10 000 m na všech přiblíženích) — stěhoval se STŘED.
   A protože se přepočítávalo při každé události „move", procházelo se
   při každém tažení všech 1 966 nabídek: 20 událostí stálo 59 ms, teď 0.
   Bílé tlačítko „Moje poloha" přes mapu je pryč — místo se ukazuje
   klepnutím, jak panel pod mapou rovnou říká. */
{
  const { ctx, p } = await telefon(null);
  await otevriVybirac(p, '#map-near');
  await p.evaluate(() => { window.PK_VM_MAPA.setView([50.10, 15.85], 11); });
  await p.waitForTimeout(700);
  await klepniDoMapy(p);

  const kde = () => p.evaluate(() => {
    const m = window.PK_VM_MAPA;
    let kruh = null;
    m.eachLayer((l) => { if (l instanceof L.Circle && l.getRadius) kruh = l; });
    const c = kruh ? kruh.getLatLng() : null;
    return {
      r: kruh ? Math.round(kruh.getRadius()) : null,
      lat: c ? +c.lat.toFixed(4) : null, lng: c ? +c.lng.toFixed(4) : null,
      zoom: m.getZoom(),
      text: ((document.getElementById('vm-pocet') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    };
  });
  const po = await kde();
  pravda('po klepnutí je kruh na mapě', po.r === 10000 && po.lat !== null, JSON.stringify(po));

  await p.evaluate(() => { window.PK_VM_MAPA.setZoom(8); });
  await p.waitForTimeout(900);
  const poOddaleni = await kde();
  pravda('oddálení nezmění vybrané místo',
    poOddaleni.lat === po.lat && poOddaleni.lng === po.lng,
    `bylo ${po.lat},${po.lng}, po oddálení ${poOddaleni.lat},${poOddaleni.lng}`);
  pravda('ani velikost okruhu', poOddaleni.r === po.r, `${po.r} → ${poOddaleni.r}`);
  pravda('a počet nabídek zůstane stejný', poOddaleni.text === po.text,
    `„${po.text}" → „${poOddaleni.text}"`);

  await p.evaluate(() => { window.PK_VM_MAPA.panBy([170, 130]); });
  await p.waitForTimeout(900);
  const poPosunu = await kde();
  pravda('posunutí mapy taky ne', poPosunu.lat === po.lat && poPosunu.lng === po.lng,
    `bylo ${po.lat},${po.lng}, po posunutí ${poPosunu.lat},${poPosunu.lng}`);

  /* A po posunu ještě jednou, až se přepočet OPRAVDU spustí: změna
     okruhu. Bez tohohle kroku by sabotáž prošla — vazba na střed mapy
     se totiž projeví až ve chvíli, kdy se něco přepočítává, a posun
     sám už nepřepočítává nic. Přistiženo. */
  await p.evaluate(() => {
    const r = document.querySelector('input[name="vm-km"][value="5"]');
    if (r) r.click();
  });
  await p.waitForTimeout(900);
  const poZmeneOkruhu = await kde();
  pravda('ani změna okruhu po posunu místo nepřesune',
    poZmeneOkruhu.lat === po.lat && poZmeneOkruhu.lng === po.lng,
    `bylo ${po.lat},${po.lng}, po změně okruhu ${poZmeneOkruhu.lat},${poZmeneOkruhu.lng}`);
  pravda('a okruh se opravdu zmenšil na 5 km', poZmeneOkruhu.r === 5000, `poloměr ${poZmeneOkruhu.r} m`);

  /* SEKÁNÍ. Posun mapy nesmí nic přepočítávat — jinak se při každém
     tažení projdou všechny nabídky. Měří se dvacet událostí „move"
     naráz; před opravou to trvalo 59 ms, tedy asi 3 ms na jeden snímek. */
  const cas = await p.evaluate(() => {
    const m = window.PK_VM_MAPA; const t0 = performance.now();
    for (let i = 0; i < 20; i++) m.fire('move');
    return Math.round(performance.now() - t0);
  });
  pravda('posun mapy nic nepřepočítává (nesmí se sekat)', cas <= 12,
    `20 událostí „move" trvalo ${cas} ms — při tažení jich přijde desítky za vteřinu`);

  /* Výtka byla, že bílé tlačítko „Moje poloha" VISÍ PŘES MAPU a zakrývá
     výhled, na který se člověk jde podívat. Dřív se to hlídalo tím, že
     #vm-gps na stránce vůbec není — jenže to zakázalo i samotnou funkci,
     a bez ní se poloha zjistit nedá. Hlídá se tedy to, co bylo špatně:
     ovladač polohy nesmí ležet na plátně mapy. V řádku s hledáním nad
     mapou stát může, a stojí. */
  const zmizelo = await p.evaluate(() => {
    const g = document.getElementById('vm-gps');
    const mapa = document.querySelector('.vm-mapa');
    let prekryv = null;
    if (g && mapa) {
      const a = g.getBoundingClientRect(), b = mapa.getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      prekryv = { px: Math.round(Math.max(0, w) * Math.max(0, h)),
        mapaPx: Math.round(b.width * b.height) };
    }
    return { gps: !!g, mapa: !!mapa, prekryv,
      kriz: !!document.querySelector('.vm-kriz'),
      znacka: !!document.querySelector('.vm-znacka') };
  });
  // PŘEDPOKLAD: bez plátna mapy se překryv nedá změřit a kontrola by prošla naprázdno
  pravda('mapa výběru má změřitelné plátno', zmizelo.mapa && zmizelo.prekryv && zmizelo.prekryv.mapaPx > 10000,
    JSON.stringify(zmizelo.prekryv));
  pravda('ovladač polohy neleží přes mapu (nezakrývá výhled)',
    !zmizelo.gps || (zmizelo.prekryv && zmizelo.prekryv.px === 0),
    zmizelo.prekryv ? `tlačítko zabírá ${zmizelo.prekryv.px} px² plátna mapy` : 'nezměřeno');
  pravda('a místo kříže uprostřed okna je značka na mapě', !zmizelo.kriz && zmizelo.znacka,
    JSON.stringify(zmizelo));
  await ctx.close();
}


// --- 3) Bez polohy se web neodmlčí -----------------------------------
{
  const { ctx, p } = await telefon(null);
  await rozbalHledani(p);
  await p.locator('#map-near').scrollIntoViewIfNeeded();
  const t0 = Date.now();
  await rozbalHledani(p);
  await p.locator('#map-near').click();
  // Odezva musí přijít HNED, ne až po vypršení limitu.
  await p.waitForTimeout(250);
  const hned = await p.evaluate(() => {
    const b = document.getElementById('map-near');
    return { ceka: !!b && b.disabled, text: (b || {}).textContent || '', okno: !!document.querySelector('.vm-ov, .loc-ov') };
  });
  pravda('tlačítko hned dá najevo, že se něco děje', hned.ceka || hned.okno,
    `po 0,25 s: tlačítko „${hned.text.trim()}", okno ${hned.okno}`);
  await p.waitForSelector('.vm-ov', { timeout: 12000 }).catch(() => {});
  const cekani = (Date.now() - t0) / 1000;
  await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
  await domUtichlo(p, 300);
  const v = await p.evaluate(() => {
    const mapa = document.getElementById('vm-mapa');
    const r = mapa ? mapa.getBoundingClientRect() : null;
    return {
      okno: !!document.querySelector('.vm-ov'),
      mapa: !!r && r.height > 200,
      hledani: !!document.getElementById('vm-hledat') || !!document.getElementById('vm-kraj'),
      tlacitko: (document.getElementById('map-near') || {}).textContent || '',
      zakazano: !!document.getElementById('map-near')?.disabled,
    };
  });
  /* Dřív se tu otevíralo okénko „Kde hledat?", které chtělo napsat obec —
     a malou vesnici v datech nenajde, takže to končilo slepou uličkou.
     Teď se otevře mapa, na které si místo každý ukáže sám. */
  pravda('bez polohy se otevře mapa, kde si místo vyberu sám', v.okno && v.mapa,
    `okno ${v.okno}, mapa ${v.mapa}`);
  /* A nesmí v ní být hledání. Psát obec byla ta slepá ulička, kvůli které
     se tenhle výběr dělal — vracet ji sem jako „pomoc" by tu cestu jen
     otevřelo znovu. Místo se ukazuje na mapě. */
  pravda('a není v ní žádné psaní obce ani seznam krajů', v.hledani === false,
    'hledání je zpátky v panelu');
  pravda('a nečeká se na to deset vteřin', cekani < 8,
    `okno přišlo až po ${cekani.toFixed(1)} s — tak dlouhé ticho se čte jako „nefunguje to"`);
  /* NÁPIS SE 9. 11. ZMĚNIL z „Pozemky v okolí" na „Nabídky v okolí".
     Web tehdy vedl 3 441 nabídek a 1 311 z nich nebyl pozemek, takže
     tlačítko slibovalo užší výběr, než co po něm přijde. Kontrola se
     ptá na totéž co dřív — vrátil se tlačítku jeho nápis a dá se zase
     zmáčknout? — jen s nápisem, který na něm opravdu stojí. */
  pravda('tlačítko se potom dá zase zmáčknout', v.zakazano === false && /Nabídky[\s\u00a0]v[\s\u00a0]okolí/.test(v.tlacitko),
    `zůstalo „${v.tlacitko.trim()}", zakázané: ${v.zakazano}`);
  await ctx.close();
}

// --- Kolik dní je „končí brzy" — jedno číslo, ne tři -----------------
/* Tlačítko ve filtrech slibovalo „Končí do 14 dní", ale funkce isUrgent()
   pouštěla jen 7. Táž funkce přitom kreslí kroužek na mapě a plní popisek
   v legendě, takže z jednoho čísla byla tři tvrzení — a rozešla se.
   Změřeno na datech z 26. 9.: tlačítko slibovalo 28 nabídek a ukázalo 15;
   třináct dražeb v pásmu 8–14 dní se zamlčelo (Ondřejov za 10 dní,
   Králíky za 11, Nový Jičín za 12…).
   Teď je to konstanta DNI_KONCI a všechna tvrzení si ji berou z ní. */
{
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = /var DNI_KONCI = (\d+);/.exec(main);
  pravda('web má jedno číslo pro „končí brzy"', !!m, 'konstanta DNI_KONCI v js/main.js chybí');
  if (m) {
    const dni = +m[1];
    /* Filtr, kroužek i legenda MUSÍ počítat z ní — ne z vlastního čísla. */
    const isUrg = /function isUrgent\(d\)[\s\S]{0,260}?\n  \}/.exec(main);
    pravda('a filtr „končí brzy" z ní počítá',
      !!isUrg && /DNI_KONCI/.test(isUrg[0]) && !/<=\s*\d+\s*;/.test(isUrg[0]),
      'isUrgent() má vlastní číslo: ' + (isUrg ? isUrg[0].replace(/\s+/g, ' ').slice(0, 130) : '(nenalezeno)'));
    /* A popisky taky. Hledá se jakékoli jiné číslo ve větě o dnech —
       přesně tak ta tři tvrzení kdysi vznikla. */
    const jinde = [];
    main.split('\n').forEach((r, i) => {
      const t = r.trim();
      if (/^(\/\/|\*|\/\*)/.test(t)) return;                    // poznámka, ne kód
      const v = /(?:do|Do) (\d+) dní/.exec(t);
      if (v && +v[1] !== dni) jinde.push(`js/main.js:${i + 1}: ${t.slice(0, 80)}`);
    });
    const vHtml = /(?:do|Do) (\d+) dní/.exec(html);
    if (vHtml && +vHtml[1] !== dni) jinde.push(`index.html: „${vHtml[0]}" vs konstanta ${dni}`);
    pravda(`všechny popisky mluví o ${dni} dnech`, jinde.length === 0, jinde.join(' | '));
  }
}

// --- 5) „Nejblíž ke mně" bez povolené polohy --------------------------
/* Řazení podle vzdálenosti potřebuje vědět ODKUD. Když člověk polohu
   nepovolí, musí existovat náhrada — a ta existuje: otevře se výběr
   místa na mapě. Jenže když ho zavřel bez volby, nabídka řazení dál
   tvrdila „Nejblíž ke mně", zatímco seznam byl seřazený úplně jinak.
   Ovládací prvek, který lže o svém stavu, je horší než chybějící. */
{
  const { ctx, p } = await telefon(null);
  // Řazení je ve složené harmonice filtrů.
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(500);
  const pred = await p.evaluate(() => (document.getElementById('map-sort') || {}).value);
  await nastavRazeni(p, 'near');
  await p.waitForTimeout(2600);
  const behem = await p.evaluate(() => ({
    vybirac: !!document.querySelector('.vm-ov'),
    duvod: (document.querySelector('.vm-duvod') || {}).textContent || '',
    razeni: (document.getElementById('map-sort') || {}).value,
  }));
  pravda('bez polohy se místo nabídne na mapě', behem.vybirac,
    'poloha nevyšla a nestalo se nic — řazení podle vzdálenosti nemá od čeho měřit');
  pravda('a je napsané, proč se mapa otevřela', /polohy|Ukažte/i.test(behem.duvod),
    `v hlavičce stojí „${behem.duvod}"`);

  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  const po = await p.evaluate(() => ({
    vybirac: !!document.querySelector('.vm-ov'),
    razeni: (document.getElementById('map-sort') || {}).value,
  }));
  pravda('po zavření bez volby se výběr zavře', po.vybirac === false);
  pravda('a nabídka řazení se vrátí na to, podle čeho je seznam opravdu seřazený',
    po.razeni === pred,
    `nabídka hlásí „${po.razeni}", ale seznam je seřazený podle „${pred}"`);
  await ctx.close();
}

// A když místo vyberu, řazení podle vzdálenosti se opravdu zapne.
{
  const { ctx, p } = await telefon(null);
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(500);
  await nastavRazeni(p, 'near');
  await p.waitForSelector('.vm-ov #vm-mapa .leaflet-map-pane', { timeout: 25000 }).catch(() => {});
  await domUtichlo(p, 300);
  await jdiNaMisto(p, 50.028, 15.200);   // Kolín
  await potvrdVyber(p, 'výběr místa');
  await p.waitForTimeout(2200);
  const v = await p.evaluate(() => ({
    razeni: (document.getElementById('map-sort') || {}).value,
    hlavicka: (document.querySelector('.kh-txt b') || {}).textContent || '',
  }));
  pravda('po výběru místa se řazení podle vzdálenosti opravdu zapne',
    v.razeni === 'near', `nabídka hlásí „${v.razeni}"`);
  pravda('a seznam se přepne na okolí toho místa', /okolí/i.test(v.hlavicka), v.hlavicka);
  await ctx.close();
}

/* ---------- Změna okruhu nesmí sebrat přiblížení ----------
   Stížnost: „když si vybírám a koukám, chci, aby mi to zůstalo
   přiblížené tam, kam jsem to dal — ne že mě to oddálí, když přidám
   rozpětí okruhu."
   Při každé změně okruhu se mapa přerovnávala na kruh (fitBounds), tedy
   i při ZMENŠENÍ okruhu, kdy se nový kruh do pohledu zjevně vejde.
   Kdo si mapu nastavil, jak chtěl, o svůj pohled přišel při každém
   klepnutí na jiné kilometry.
   Přerovnat se smí jen tehdy, když by nový kruh z okna vypadl — jinak
   by člověk nevěděl, co vlastně vybírá. */
{
  const { ctx, p } = await telefon(null);
  await otevriVybirac(p, '#map-near');
  await jdiNaMisto(p, 50.53, 13.95, 11);          // Vlastislav u Třebenic

  /* MĚŘÍ SE I RÁM MAPY A PANEL POD NÍ. Pád v CI (5. 11.) ukázal, že
     přiblížení drží a ujela ŠÍŘKA — o 0,001760°, což je na přiblížení 12
     asi osm pixelů. Osm pixelů není zaokrouhlení: Leaflet při změně
     velikosti rámu posune střed o POLOVINU rozdílu, takže šestnáct
     pixelů vyšší panel pod mapou (jiné zalomení textu, nabídka většího
     okruhu) mapou hne, i když o to nikdo nežádal. Rám a výška panelu se
     proto měří spolu se středem — bez nich se o příčině jen hádá. */
  const pohled = () => p.evaluate(() => {
    const m = window.PK_VM_MAPA;
    if (!m) return null;
    const c = m.getCenter(), r = m.getSize();
    const pod = document.querySelector('#vm-pocet');
    return { z: m.getZoom(), lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5),
      ram: r.x + '×' + r.y,
      pod: pod ? Math.round(pod.getBoundingClientRect().height) : null };
  });
  /* POSUN SE MĚŘÍ V PIXELECH, NE VE STUPNÍCH.
     ------------------------------------------------------------------
     Po opravě z oddílu 425 zbyl v CI zbytek: šířka 50,53000 → 50,53002,
     tedy 0,000020°. To je na přiblížení 12 asi 2 m, tedy **desetina
     pixelu** — zaokrouhlení z převodu souřadnic tam a zpátky (Leaflet
     posouvá na celé pixely, `getCenter()` se počítá z polohy vrstvy).
     Původní vada byla 0,001760°, tedy osm pixelů. Mezi 8 px a 0,1 px je
     rozdíl na tři řády a ve stupních se to pozná špatně: na jiném
     přiblížení a jiné šířce znamená totéž číslo jinou vzdálenost.
     Hlídá se proto to, co člověk uvidí: pohled se nesmí posunout ani
     o PIXEL. Osmipixelovou vadu to chytí s rezervou 1 : 8. */
  const posunPx = (odkud) => p.evaluate((o) => {
    const m = window.PK_VM_MAPA;
    if (!m || !o) return null;
    const a = m.latLngToContainerPoint(window.L.latLng(o.lat, o.lng));
    const b = m.latLngToContainerPoint(m.getCenter());
    return Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 10) / 10;
  }, odkud);
  const nastavKm = async (km) => {
    await p.evaluate((k) => {
      const r = document.querySelector('input[name="vm-km"][value="' + k + '"]');
      if (r) { r.click(); }
    }, String(km));
    await p.waitForTimeout(700);
  };

  await nastavKm(10);
  await p.waitForTimeout(400);
  // Člověk si přiblížení dorovná sám — a od téhle chvíle mu má zůstat.
  await p.evaluate(() => { const m = window.PK_VM_MAPA; m.setZoom(m.getZoom() + 1); });
  await p.waitForTimeout(700);
  const moje = await pohled();

  if (!pravda('výběr okolí má mapu a jde v ní přiblížit', !!moje && isFinite(moje.z), JSON.stringify(moje))) {
    await ctx.close();
  } else {
    await nastavKm(5);
    const po5 = await pohled();
    pravda('po zmenšení okruhu na 5 km zůstane přiblížení', po5.z === moje.z,
      `měl jsem ${moje.z}, po změně ${po5.z}`);
    const posun5 = await posunPx(moje);
    pravda('a mapa se ani neposune', posun5 !== null && posun5 < 1,
      `${moje.lat},${moje.lng} → ${po5.lat},${po5.lng}`
      + `, tedy ${posun5} px`
      + `, rám ${moje.ram} → ${po5.ram}, panel pod mapou ${moje.pod} → ${po5.pod} px`);

    await nastavKm(2);
    const po2 = await pohled();
    /* HLÁŠKA MUSÍ POJMENOVAT, CO SE LIŠÍ. Tahle podmínka hlídá DVĚ
       věci — přiblížení i polohu — ale vypisovala jen přiblížení.
       V CI z toho byl pád se zprávou „měl jsem 12, po změně 12", což
       čte jako „obě čísla jsou stejná, a přesto je to chyba": ve
       skutečnosti se neshodla ŠÍŘKA a hláška o ní mlčela. Poslalo mě
       to 5. 11. hledat vadu v přiblížení, kde žádná nebyla.

       Je to totéž pravidlo, jaké § 332 zavedl u hlášek zdrojů:
       hlášení bez příčiny nikam nevede. */
    const posun2 = await posunPx(moje);
    pravda('a po 2 km taky', po2.z === moje.z && posun2 !== null && posun2 < 1,
      `přiblížení ${moje.z} → ${po2.z} (${po2.z === moje.z ? 'drží' : 'ZMĚNILO SE'}), šířka ${moje.lat} → ${po2.lat} (${po2.lat === moje.lat ? 'drží' : 'UJELA o ' + Math.abs(po2.lat - moje.lat).toFixed(6)})`
      + `, tedy ${posun2} px`
      + `, rám ${moje.ram} → ${po2.ram}, panel pod mapou ${moje.pod} → ${po2.pod} px`);

    /* ANI NA OKRUH, KTERÝ SE DO OKNA NEVEJDE. Dřív tu stálo, že
       přerovnat se v tom případě MUSÍ — jinak prý člověk nastavuje
       něco, co nevidí. Neobstálo to: „ať mě to nechá tam, kde mám
       přiblíženo, bez ohledu na to, jak přepínám velikost kruhu."
       Nevidět okruh je menší zlo než přijít o svůj pohled — a neví se
       o tom jen chvíli, protože se hned nabídne tlačítko. */
    await nastavKm(50);
    const po50 = await pohled();
    pravda('ani na okruh, který se do okna nevejde, mapa neuteče', po50.z === moje.z,
      `měl jsem ${moje.z}, po 50 km ${po50.z}`);
    const velky = await p.evaluate(() => {
      const m = window.PK_VM_MAPA, c = m.getCenter();
      const b2 = document.querySelector('#vm-zpet');
      const st = document.querySelector('.vm-meritko span');
      const vidno = (e) => { if (!e) return null; const r = e.getBoundingClientRect();
        return !e.hidden && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      return { vejdeSe: m.getBounds().contains(L.latLng(c.lat, c.lng).toBounds(50 * 2000)),
        tlacitko: vidno(b2), popisek: vidno(st),
        meritko: ((st || {}).textContent || '').trim() };
    }).catch(() => null);
    pravda('padesátikilometrový okruh se opravdu nevejde — je co ověřovat',
      velky && velky.vejdeSe === false, `vejde se: ${velky && velky.vejdeSe}`);
    pravda('a místo skoku se nabídne tlačítko', velky && velky.tlacitko === true,
      'okruh není vidět a nic to nenabízí');
    /* Přetékající kruh má popisek pořád čitelný — schovává se jen ten,
       který by skončil na značce. To jsou dva různé důvody a nesmí se
       slít do jednoho. */
    pravda('ale popisek s číslem zůstane, přetékající kruh ho nezakrývá',
      velky && velky.popisek === true && /^\d+[\s\u00a0]km$/.test(velky.meritko),
      `popisek vidno: ${velky && velky.popisek}, text „${velky && velky.meritko}"`);
    await ctx.close();
  }
}

// --- 7) Vzdálenost na kartě říká, od ČEHO se měří ---------------------
/* Majitel poslal snímek karty s „39 km" a zeptal se, co to znamená —
   a z obrazovky se to poznat nedalo. Uložené místo se po návratu na web
   obnoví, ale okolí se schválně NEZAPNE, takže odznak s hlídaným místem
   nad výpisem není a číslo visí ve vzduchu. Tenhle stav tu proto má
   vlastní hlídače: ne „okolí zapnuté", ale „vrátil jsem se na web". */
{
  const { ctx, p } = await telefon(null);
  await p.evaluate(() => {
    localStorage.setItem('pk_misto_v1', JSON.stringify({ lat: 50.75, lng: 15.05, km: 10, nazev: 'Liberec' }));
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await pripravenoVypis(p).catch(() => {});
  await p.waitForTimeout(1200);
  const v = await p.evaluate(() => {
    const kmy = Array.from(document.querySelectorAll('#opp-list .opp-km'));
    const list = document.getElementById('opp-list');
    // Co nad výpisem opravdu stojí — kdyby tam jméno místa bylo, stačil
    // by na kartě holý počet a tenhle hlídač by byl zbytečný.
    let nad = '';
    for (let n = list && list.previousElementSibling; n; n = n.previousElementSibling) nad = (n.innerText || '') + ' ' + nad;
    return {
      pocet: kmy.length,
      texty: kmy.map((x) => (x.textContent || '').trim()),
      titulky: kmy.map((x) => x.getAttribute('title') || ''),
      okoliZap: !!document.querySelector('#ms-chipy .msch[data-okoli]'),
      nadVypisem: nad.replace(/\s+/g, ' ').trim().slice(0, 300),
    };
  });
  /* SAMO ULOŽENÉ MÍSTO VZDÁLENOST NEDĚLÁ. Majitel: „když mám
     vyplněnou polohu, nemá to ukazovat, jak daleko to je ode mě, bez
     smyslu." Uložené místo seznam neomezuje ani neřadí, takže „107 km
     od vás" u bytu v Mostě je číslo bez otázky. Smysl dostane, až je
     podle vzdálenosti seřazeno nebo je zapnuté okolí — a právě to se
     měří o kus níž, na témž stavu, jen s okolím zapnutým. */
  pravda('po návratu na web samo uložené místo vzdálenosti nedělá', v.pocet === 0,
    `${v.pocet} karet se vzdáleností, např. „${v.texty[0] || ''}"`);
  /* Bez tohohle by hlídač níž hlídal jiný stav, než o který jde:
     se zapnutým okolím je jméno místa v odznaku nad výpisem. */
  pravda('a okolí přitom zapnuté NENÍ (odznak s místem nad výpisem chybí)',
    v.okoliZap === false && !/Liberec/.test(v.nadVypisem),
    `odznak: ${v.okoliZap}, nad výpisem: „${v.nadVypisem}"`);
  /* A TEĎ TÝŽ STAV S OKOLÍM: číslo se objeví a musí říct, od čeho se
     měří. Tohle je ta část, kvůli které oddíl vznikl — majitel poslal
     snímek karty s „39 km" a z obrazovky se nedalo poznat, co to je. */
  await zapniOkoli(p);
  const vz = await p.evaluate(() => {
    const kmy = Array.from(document.querySelectorAll('#opp-list .opp-km'));
    return { pocet: kmy.length,
      texty: kmy.map((x) => (x.textContent || '').trim()),
      titulky: kmy.map((x) => x.getAttribute('title') || '') };
  });
  pravda('se zapnutým okolím se vzdálenosti na kartách počítají', vz.pocet > 0,
    `${vz.pocet} karet se vzdáleností`);
  if (vz.pocet > 0) {
    const v = vz;
    const bezUkotveni = v.texty.filter((t) => !/od vás/.test(t));
    pravda('každá vzdálenost na kartě říká, od čeho se měří', bezUkotveni.length === 0,
      bezUkotveni.length ? `${bezUkotveni.length}× holé číslo, např. „${bezUkotveni[0]}"` : v.texty[0]);
    const bezCisla = v.texty.filter((t) => !/(\d|<1)[\s\u00a0]km od vás$/.test(t));
    pravda('a pořád je to počet kilometrů, ne jen věta', bezCisla.length === 0,
      bezCisla.length ? `např. „${bezCisla[0]}"` : v.texty[0]);
    const bezTitulku = v.titulky.filter((t) => !/vzdušnou čarou/i.test(t) || !/Liberec/.test(t));
    pravda('titulek dodá celé vysvětlení včetně jména místa', bezTitulku.length === 0,
      bezTitulku.length ? `${bezTitulku.length}× chybí, např. „${bezTitulku[0]}"` : v.titulky[0]);
  }
  await ctx.close();
}

await prohlizec.close();
console.log('\nHlídané místo a pozemky v okolí');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Okolí: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
