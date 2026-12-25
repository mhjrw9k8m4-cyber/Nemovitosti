// Test: našeptávač obcí a nabídka opravy překlepu — v prohlížeči.
//
// Spuštění: node scripts/test-naseptavac.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// Proč to nestačí testovat jako funkci: našeptávač je z půlky ovládání.
// Může se správně spočítat a přesto být k ničemu — když se nabídka schová
// dřív, než se do ní stihne klepnout, když ji nejde ovládat klávesnicí,
// nebo když jsou řádky na mobilu tak nízké, že se do nich netrefíte.
// Tohle všechno se pozná jen v prohlížeči.
//
// Hlídá se:
//   1. nabídka se objeví a ukáže obec i okres s počtem nabídek,
//   2. klepnutí ji vybere a výpis se podle toho zúží,
//   3. dá se ovládat šipkami a Enterem, Escape ji zavře,
//   4. řádky jsou na dotyk dost velké (stejné pravidlo jako test-dotyk),
//   5. při překlepu web nabídne opravu místo strohého „nic nemáme".
//   6. seznam návrhů se vešel nad vyjetou klávesnici,
//   7. překlep našeptávač nezavře — ukáže opravu i názvy k ní.
import { chromium } from 'playwright-core';
import { rozbalHledani, otevriSkupinu, zavriSkupiny } from './rozbal-hledani.mjs';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
/* ČEKÁ SE NA PŘEKRESLENÍ VÝPISU, ne na hodinky: odznaky filtrů kreslí
   `prekresliChipy()` na konci `renderList()` v js/main.js, a ten si
   přičte počitadlo. Viz scripts/zkouska-pripraveno.mjs (vykresleniPo). */
import { vykresleniPo } from './zkouska-pripraveno.mjs';
const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Našeptávač', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
  // Vrací výsledek, aby se na něm dalo větvit: když neprojde krok, na
  // kterém stojí ty další, nemá cenu je zkoušet — spadly by výjimkou
  // místo toho, aby řekly, co je špatně.
  return !!vyslo;
}
const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

async function otevri(opt, init) {
  const ctx = await prohlizec.newContext(Object.assign({ bypassCSP: true,  serviceWorkers: 'block' }, opt));
  /* Init skript musí jít do kontextu PŘED prvním načtením stránky —
     potom už by se do běžícího main.js nedostal. */
  if (init) await ctx.addInitScript(init);
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
  });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  if (LEAFLET) {
    await ctx.route('https://unpkg.com/leaflet@**', (r) => {
      const f = path.join(LEAFLET, path.basename(new URL(r.request().url()).pathname));
      if (!existsSync(f)) return r.abort();
      return r.fulfill({ status: 200, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
    });
    await ctx.route(`${BASE}/index.html*`, async (r) => {
      const o = await r.fetch();
      return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
        body: (await o.text()).replace(/\s+integrity="[^"]*"/g, '') });
    });
  }
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3600);
  /* POHLED SE ŽÁDÁ JMÉNEM. Všechno, co tahle zkouška měří — našeptávač,
     počet nad výpisem, nabídka „zobrazit i podobné názvy" — žije ve VÝPISU.
     Výchozí pohled se za dva dny obrátil dvakrát (17. 10. na mapu, 18. 10.
     zpátky na seznam), takže se na něj nespoléhá: bez přepnutí čekala
     zkouška v mapovém pohledu třicet vteřin na tlačítko, které v DOMu je,
     ale není vidět. */
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('.mv-toggle .mvt-btn')]
      .find((x) => /seznam/i.test(x.textContent || ''));
    if (b) b.click();
  });
  await p.waitForTimeout(900);
  return { ctx, p };
}
const TELEFON = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

// Obec, kterou v datech opravdu máme — test si ji vezme z dat, ne z hlavy.
const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const pocty = {};
for (const d of DATA) if (d.place && d.okres) { const k = d.place + '|' + d.okres; pocty[k] = (pocty[k] || 0) + 1; }
const nejcastejsi = Object.entries(pocty).sort((a, b) => b[1] - a[1])[0][0].split('|');
const OBEC = nejcastejsi[0];
const ZACATEK = norm(OBEC).slice(0, 4);
/* Začátek jména, na který se v datech shodne nejvíc různých obcí — ať je
   našeptávač plný a je na čem měřit, co se vejde nad klávesnici. Bere se
   z dat, ne z hlavy: „Pra" by u jiné sady mohlo nabídnout jediný řádek. */
const podleZacatku = {};
for (const d of DATA) if (d.place) {
  const z = norm(d.place).slice(0, 2);
  if (z.length === 2) (podleZacatku[z] = podleZacatku[z] || new Set()).add(norm(d.place));
}
const HODNE = Object.entries(podleZacatku).sort((a, b) => b[1].size - a[1].size)[0][0];

const { ctx, p } = await otevri(TELEFON);
  await rozbalHledani(p);
const pole = p.locator('#map-search');
const seznam = p.locator('#map-search-navrhy');

// --- 1) Nabídka se objeví a něco v ní je ----------------------------
await pole.click();
await pole.type(ZACATEK, { delay: 40 });
await p.waitForTimeout(250);
const videt = await seznam.isVisible();
pravda(`našeptávač se po napsání „${ZACATEK}" ukáže`, videt);
const radky = await p.locator('#map-search-navrhy li').count();
pravda('a něco nabízí', radky > 0, `řádků: ${radky}`);
const prvni = await p.locator('#map-search-navrhy li').first().innerText().catch(() => '');
pravda('u nabídky je vidět okres i počet', /okr\.|celý okres/.test(prvni) && /\d+×/.test(prvni), prvni);

// --- 2) Řádky se dají trefit prstem ---------------------------------
const vysky = await p.$$eval('#map-search-navrhy li', (ls) => ls.map((l) => l.getBoundingClientRect().height));
pravda('řádky nabídky jsou na dotyk dost velké (≥ 36 px)',
  vysky.length > 0 && Math.min(...vysky) >= 36, 'nejnižší ' + Math.min(...vysky).toFixed(1) + ' px');

// --- 3) Ovládání klávesnicí -----------------------------------------
/* ČEKÁ SE NA STAV, NE NA LHŮTU. Dřív tu stálo waitForTimeout(120) a za ním
   hned tvrzení — tedy spoleh na to, že prohlížeč stihne za sto dvacet
   milisekund překreslit. Čekání na podmínku je proti tomu lepší bez
   ohledu na stroj a zkoušku to neoslabuje: rozbité ovládání klávesnicí
   nabídku neoznačí ani za tři sekundy, takže kontrola padne stejně.

   POCTIVĚ: NEJDE O PROKÁZANOU OPRAVU ZNÁMÉ VADY. Tahle zkouška v CI
   desetkrát po sobě padla („Našeptávač: 1 kontrol neprošlo", běhy #278
   až #290), zatímco lokálně procházela, a od běhu #291 prochází i tam.
   Tyhle dvě tvrzení jsou jediná, která stojí každé samo, takže by
   odpovídala tomu „1 kontrol" — jenže reprodukovat se to nepovedlo:
   při zpomalení procesoru šestkrát, desetkrát ani čtrnáctkrát stará
   pevná lhůta nespadla, a při dvacetkrát umře celá zkouška neodchycenou
   výjimkou, což CI nehlásilo. Příčina tedy zůstává neznámá.

   Co se vyloučit DALO: na data to nebylo. Past, kterou si zkouška z dat
   vybírá, je v obou sadách shodná (Benešov, cizí „Benešovice
   u Všelibic") a zemědělských nabídek bylo 1 237 proti 1 234, obojí
   vysoko nad mezí tisíc. */
await p.keyboard.press('ArrowDown');
const oznacena = p.locator('#map-search-navrhy li.on');
await oznacena.first().waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
pravda('šipka dolů označí první nabídku', (await oznacena.count()) === 1);
await p.keyboard.press('Escape');
await seznam.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
pravda('Escape nabídku zavře', !(await seznam.isVisible()));

// --- 4) Výběr nabídky zúží výpis ------------------------------------
/* Pozor na klepání naslepo: když se nabídka neukáže, Playwright čeká
   třicet vteřin a test spadne výjimkou místo srozumitelné hlášky. Proto
   se nejdřív ověří, že je vidět, a teprve pak se kliká. */
await pole.fill('');
await pole.type(ZACATEK, { delay: 40 });
await p.waitForTimeout(250);
/* NA DÉLKU SE TO MĚŘIT NESMÍ. Dřív tu stálo `hodnota.length >
   ZACATEK.length`, tedy „do políčka se dostalo něco delšího, než jsem
   napsal". To je zástupné měřítko a rozbilo se, jakmile se v datech
   změnila nejčastější obec: ZACATEK je první čtyři znaky jejího jména,
   a u Brna jsou to znaky všechny. Políčko se vyplnilo správně („Brno"),
   jen to nebylo DELŠÍ, a zkouška hlásila vadu, která na webu není.
   Měří se proto to, o co jde: v políčku stojí přesně ten název, na který
   se kleplo. To je zároveň přísnější — odhalí i vyplnění odrhnutou
   podobou („brno" bez velkého B), kterou by délka propustila.

   Klepnout se musí na nabídku MÍSTA, ne na slovníkové slovo: slovníkové
   se k větě přidává, nenahrazuje ji, takže by se políčko s názvem
   neporovnávalo. Místo se pozná tím, co o sobě nabídka píše v .msn-kde
   („okr. …" nebo „celý okres"); slovníkové tam má jméno skupiny. */
const mistaVNabidce = p.locator('#map-search-navrhy li').filter({
  has: p.locator('.msn-kde', { hasText: /^(okr\.|celý okres)/ })
});
if (await seznam.isVisible() && (await mistaVNabidce.count()) > 0) {
  const prvni = mistaVNabidce.first();
  const jmeno = (await prvni.locator('.msn-jmeno').innerText()).trim();
  await prvni.click({ timeout: 3000 });
  await p.waitForTimeout(400);
  const hodnota = await pole.inputValue();
  pravda('klepnutí na nabídku vyplní políčko celým názvem', hodnota === jmeno,
    `v políčku „${hodnota}", v nabídce „${jmeno}"`);
  pravda('a nabídka se zavře', !(await seznam.isVisible()));
  const poVyberu = await p.locator('#opp-list li.opp-item, #opp-list li').count();
  pravda('výpis po výběru něco ukazuje', poVyberu > 0, `položek: ${poVyberu}`);
} else {
  const proc = (await seznam.isVisible())
    ? `nabídka je vidět, ale ani jedna položka není místo (${await p.locator('#map-search-navrhy li').count()} řádků)`
    : 'nabídka se vůbec neukázala';
  pravda('klepnutí na nabídku vyplní políčko celým názvem', false, proc);
  pravda('a nabídka se zavře', false, proc);
  pravda('výpis po výběru něco ukazuje', false, proc);
}

// --- 4c) Slovník: největší kategorie webu se musí nabídnout ----------
/* „Zemědělská půda" není druh v katastru, ale nadřazená skupina (orná
   půda + louky). Mapa ji odfiltrovat umí — jenže počet u nabídky se
   počítal rovností `druhGroup(x) === 'Zemědělská půda'`, která neplatí
   nikdy, takže vyšel nula. A nabídka s nulou se do našeptávače vůbec
   nepřidává: 1 182 nabídek, tedy 59 % všeho, co web má, se nenabízelo.
   Zkouší se celá cesta — že se nabídka ukáže, že u ní stojí počet a že
   po klepnutí zbyde výpis, ne prázdno. */
await pole.fill('');
await pole.type('zeměděl', { delay: 30 });
await p.waitForTimeout(300);
const slovnik = await p.$$eval('#map-search-navrhy li', (ls) => ls.map((l) => l.innerText.replace(/\s+/g, ' ')));
const radekZem = slovnik.filter((t) => /Zemědělská půda/.test(t))[0] || '';
pravda('našeptávač nabídne „Zemědělská půda"', !!radekZem,
  slovnik.length ? slovnik.join(' | ') : 'nic se nenabídlo');
const mPocetZem = /(\d[\d\s\u00a0]*)×/.exec(radekZem);
const pocetZem = mPocetZem ? Number(mPocetZem[1].replace(/[\s\u00a0]/g, '')) : 0;
pravda('a u ní stojí počet za ornou půdu i louky dohromady (> 1 000)',
  pocetZem > 1000, `stojí tam „${radekZem}"`);
if (radekZem) {
  await p.locator('#map-search-navrhy li', { hasText: 'Zemědělská půda' }).first().click({ timeout: 3000 });
  await p.waitForTimeout(500);
  const poZem = await p.locator('#opp-list li').count();
  pravda('a po klepnutí se výpis zúží na ně, ne na nulu', poZem > 0, `položek: ${poZem}`);
  const chipy = await p.locator('#ms-chipy').innerText().catch(() => '');
  pravda('a odznak nad výpisem to pojmenuje', /Zemědělská půda/.test(chipy), `odznaky: „${chipy}"`);
}

// --- 4d) Okruh kolem místa: „do 30 km od Brna" -----------------------
/* Nejpřirozenější dotaz na pozemek vracel nulu: „do" a „od" jsou
   výplňová slova, „km" nebyla jednotka — a do hledání obce šlo „30 km
   brna", což není žádná obec. Zkouší se celá cesta až na obrazovku:
   odznak, zúžený výpis a to, že se výpis fakt zúžil (ne že se jen
   nezměnil). */
await pole.fill('');
await p.waitForTimeout(400);
const cislo = async () => {
  const t = (await p.locator('#map-count').innerText().catch(() => '')).replace(/[\s\u00a0]/g, '');
  const m = /(\d+)/.exec(t);
  return m ? Number(m[1]) : 0;
};
const vseCelkem = await cislo();
await pole.fill('do 30 km od Brna');
await pole.press('Enter');
await p.waitForTimeout(700);
const chipyOkruh = await p.locator('#ms-chipy').innerText().catch(() => '');
pravda('odznak nad výpisem řekne „do 30 km (Brno)"',
  /do\s*30\s*km\s*\(Brno\)/.test(chipyOkruh.replace(/\u00a0/g, ' ')),
  `odznaky: „${chipyOkruh}"`);
const poOkruhu = await cislo();
pravda('a výpis něco ukazuje (dřív vracela tahle věta nulu)', poOkruhu > 0, `položek: ${poOkruhu}`);
pravda('a je kratší než bez okruhu (jinak filtr nic nedělá)',
  vseCelkem > 0 && poOkruhu < vseCelkem, `${poOkruhu} proti ${vseCelkem}`);

// --- 4b) Hotový název je volba, ne začátek ---------------------------
/* Dvě stížnosti od lidí, obě o tomtéž:
     „když dám okres MOST, tak mi tam vyjede i Most u Jablunkova"
     „nevyhledává to konkrétní Most, ale vše, co obsahuje začátek most"
   Na dnešních datech vracel dotaz „most" pět nabídek a v okrese Most
   byly tři; zbytek Mosty u Jablunkova (Frýdek-Místek) a Dlouhý Most
   (Liberec). Hledání podle začátku má smysl, dokud člověk píše — jakmile
   napíše celý název, který v nabídce je, je to volba.

   Nesmí se ale nic tiše ztratit: podobné názvy se odloží stranou, je nad
   výpisem napsané kolik jich je, a jedním klepnutím se přidají zpět.

   Okres i obec se hledají v datech, ne napevno, ať test platí i po
   výměně nabídky. */
{
  const norm2 = (x) => norm(x).replace(/[-‐-―]/g, ' ').replace(/\s+/g, ' ').trim();
  let past = null;
  for (const okres of [...new Set(DATA.map((d) => d.okres).filter(Boolean))]) {
    const no = norm2(okres);
    if (!no || no.indexOf(' ') >= 0) continue;         // jednoslovný, ať jde napsat
    const cizi = DATA.filter((d) => d.okres !== okres &&
      norm2(d.place) !== no && norm2(d.place).split(' ').some((w) => w.indexOf(no) === 0));
    if (cizi.length && DATA.some((d) => d.okres === okres)) {
      past = { okres: okres, text: no, cizi: [...new Set(cizi.map((d) => d.place))] };
      break;
    }
  }
  if (!past) {
    zpravy.push('  – v dnešních datech není okres, jehož název nese i obec odjinud (přeskočeno)');
  } else {
    const pocet = async () => {
      const t = await p.locator('#map-count').innerText().catch(() => '');
      const m = /(\d+)\s*na mapě/.exec(t.replace(/ /g, ' '));
      return m ? +m[1] : -1;
    };
    const vypis = () => p.locator('#opp-list').innerText().catch(() => '');

    await pole.fill('');
    await pole.type(past.text, { delay: 40 });
    await p.waitForTimeout(500);
    await p.keyboard.press('Escape');      // ať nabídka nepřekrývá výpis
    await p.waitForTimeout(400);

    const uzky = await pocet();

    /* Pozor na falešnou útěchu: výpis je stránkovaný, takže „obec odjinud
       tam není" projde i tehdy, když se jen nevešla. Kontroluje se proto
       jen to, co je vidět po ROZŠÍŘENÍ — a teprve pak, že to po zúžení
       zmizelo. (Ověřeno sabotáží: bez tohohle kroku prošla tahle kontrola
       i s úplně vypnutým zúžením.) */
    const nabidka = p.locator('#mc-podobne');
    const jeNabidka = (await nabidka.count()) === 1;
    pravda('a nad výpisem stojí, kolik podobných názvů se nepočítá', jeNabidka,
      'zúžit výpis a mlčet o tom je horší než vrátit moc');
    if (jeNabidka) {
      const popis = (await nabidka.innerText()).replace(/\s+/g, ' ');
      const mSlib = /\((\d+)\)/.exec(popis);
      pravda('u té nabídky je i počet', !!mSlib, `stojí tam „${popis}"`);
      const slibeno = mSlib ? +mSlib[1] : -1;
      await nabidka.click();
      await p.waitForTimeout(500);
      const siroky = await pocet();
      pravda('a po klepnutí se podobné názvy vrátí', siroky > uzky,
        `přesný název ${uzky}, s podobnými ${siroky}`);
      /* Slíbené číslo musí sedět s tím, co se po klepnutí opravdu
         přidalo. Je to přesnější než hledat konkrétní obce ve výpisu:
         ten je natvrdo omezený na osm položek a řadí se podle
         doporučení, takže obec odjinud se do něj vejít nemusí. (Dřív se
         to hledalo ve výpisu a prošlo to jen náhodou — spadlo to, jakmile
         se změnilo bodování doporučení a pořadí se přeskládalo.) */
      pravda('a slíbený počet sedí s tím, co přibylo', uzky + slibeno === siroky,
        `přesný název ${uzky} + slibovaných ${slibeno} ≠ ${siroky}`);
      const seznamSiroky = await vypis();
      const vidiny = past.cizi.filter((o) => seznamSiroky.indexOf(o) >= 0);
      await nabidka.click();               // zpátky na přesný název
      await p.waitForTimeout(400);
      const zpet = await vypis();
      if (vidiny.length) {
        const zbyle = vidiny.filter((o) => zpet.indexOf(o) >= 0);
        pravda(`a napsané „${past.text}" je zase nevrací`, zbyle.length === 0,
          've výpisu visí: ' + zbyle.join(', ') + ' — hotový název se pořád bere jako začátek');
      } else {
        zpravy.push('  – obce odjinud se do osmi vypsaných položek nevešly (kontroluje se počtem)');
      }
    }

    // --- a volba „celý okres" z našeptávače ---------------------------
    await pole.fill('');
    await pole.type(past.text, { delay: 40 });
    await p.waitForTimeout(500);
    let kliknuto = false;
    for (const r of await p.locator('#map-search-navrhy li').all()) {
      const t = (await r.innerText().catch(() => '')).replace(/\s+/g, ' ');
      if (/celý okres/.test(t) && norm2(t).indexOf(norm2(past.okres)) >= 0) {
        await r.click({ timeout: 3000 }); kliknuto = true; break;
      }
    }
    if (pravda(`našeptávač nabídne „celý okres ${past.okres}"`, kliknuto,
        'v nabídce žádný řádek „celý okres" nebyl')) {
      await p.waitForTimeout(500);
      const poVolbe = await pocet();
      pravda(`„celý okres ${past.okres}" nepřidá obce odjinud`,
        poVolbe > 0 && poVolbe <= uzky,
        `přesný název ${uzky}, po volbě okresu ${poVolbe}`);
      const seznamOkres = await vypis();
      const zbyle2 = past.cizi.filter((o) => seznamOkres.indexOf(o) >= 0);
      pravda('a ve výpisu po volbě okresu žádná není', zbyle2.length === 0,
        've výpisu visí: ' + zbyle2.join(', '));

      const odznak = await p.locator('#ms-chipy .msch[data-misto]').count();
      pravda('vybrané místo je vidět jako odznak', odznak === 1, `odznaků: ${odznak}`);
      if (odznak === 1) {
        await p.locator('#ms-chipy .msch[data-misto]').click();
        await p.waitForTimeout(400);
        pravda('a po zrušení odznaku zmizí i on', (await p.locator('#ms-chipy .msch[data-misto]').count()) === 0);
      }
    }
  }
}

// --- 5) Překlep: web nabídne opravu ---------------------------------
const n = norm(OBEC);
const preklep = n.slice(0, 2) + (n.charAt(2) === 'x' ? 'y' : 'x') + n.slice(3);
await pole.fill('');
await pole.type(preklep, { delay: 20 });
await p.waitForTimeout(500);
const text = await p.locator('#opp-list').innerText().catch(() => '');
pravda('při překlepu web nabídne opravu, ne jen „nic nemáme"',
  /Mysleli jste/i.test(text), text.slice(0, 200));
const tlacitko = p.locator('#hledat-opravu');
if (await tlacitko.count() && await tlacitko.isVisible()) {
  await tlacitko.click({ timeout: 3000 });
  await p.waitForTimeout(400);
  const po = await pole.inputValue();
  pravda('a klepnutím se oprava rovnou vyhledá', norm(po) === n, `„${po}"`);
} else {
  pravda('a klepnutím se oprava rovnou vyhledá', false, 'tlačítko s opravou se vůbec neukázalo');
}

/* --- 6) Cena a výměra se nastavují V PANELU ---------------------------
 *
 * Čtyři podoby před touhle: pět pilulek → osm s počty → posuvník →
 * souhrnná řada, která otevírala celou obrazovku s histogramem.
 * 29. 10. majitel zrušil nejdřív graf a pak i to okno: „nechápu, proč
 * mě to hází na tuhle stránku, proč mě to nenechá v menu. Prostě ať mi
 * tam vyskočí klávesnice na psaní."
 *
 * Zkouška tedy měří tohle: políčka od–do jsou v panelu, klepnutí do
 * nich jen zaostří (žádné okno přes obrazovku), napsané číslo zúží
 * výpis a tlačítko v patě panelu průběžně hlásí, kolik toho zbylo. */
{
  const { ctx: ctx2, p: p2 } = await otevri(TELEFON, 'index.html');
  /* Panel s filtry je sbalený — otevře se ten, ve kterém políčka ceny
     a výměry opravdu bydlí. Od 10. 11. to není `#ms-filters` („Další
     filtry"), ale skupina „Cena a výměra"; bez toho Playwright třicet
     vteřin čeká na neviditelné políčko a test spadne výjimkou místo
     čitelné hlášky. Otevírá se JEN ta jedna skupina, protože otevřené
     panely leží přes sebe — viz rozbal-hledani.mjs. */
  await otevriSkupinu(p2, '#map-cena-od', 400);

  const vPanelu = await p2.evaluate(() => {
    const pole = ['map-cena-od', 'map-cena', 'map-area', 'map-area-do']
      .map((id) => document.getElementById(id));
    if (pole.some((e) => !e)) return null;
    /* PANEL SE BERE OD POLÍČKA, NE PODLE JMÉNA TŘÍDY. Ta se za dva
       měsíce vystřídala dvakrát: do 10. 11. byly filtry v jednom obalu
       `.map-controls`, pak měla každá skupina svůj `.mf-panel`
       a od 17. 12. je zase jeden panel (`.map-controls` v #ms-filters).
       Dotaz psaný na jedno jméno by proto hlásil, že políčka v panelu
       nejsou — hledá se tedy nejbližší obal kterékoli podoby. */
    const panel = pole[0].closest('.mf-panel, #ms-filters .map-controls');
    return {
      vsechnaVPanelu: pole.every((e) => panel && panel.contains(e)),
      videt: pole.every((e) => e.getClientRects().length > 0),
      pismo: pole.map((e) => parseFloat(getComputedStyle(e).fontSize)),
      vyska: pole.map((e) => Math.round(e.getBoundingClientRect().height)),
      klavesnice: pole.map((e) => e.getAttribute('inputmode')),
      obrazovek: document.querySelectorAll('.rz-ov').length,
      souhrnu: document.querySelectorAll('.mc-shrnuti, .mcs-btn').length,
    };
  });
  pravda('je co měřit — v panelu jsou všechna čtyři políčka', !!vPanelu, 'některé políčko chybí');
  if (vPanelu) {
    pravda('cena i výměra se nastavují přímo v panelu',
      vPanelu.vsechnaVPanelu && vPanelu.videt, JSON.stringify(vPanelu));
    pravda('a nic neotevírá vlastní obrazovku',
      vPanelu.obrazovek === 0 && vPanelu.souhrnu === 0,
      `oken ${vPanelu.obrazovek}, souhrnů ${vPanelu.souhrnu} — majitel je nechal zrušit`);
    /* 16 px, jinak iPhone při zaostření pole celou stránku přiblíží;
       44 px na prst; a číselná klávesnice, ať se nehledají číslice. */
    pravda('políčka mají 16px písmo a 44 px na prst',
      vPanelu.pismo.every((x) => x >= 16) && vPanelu.vyska.every((x) => x >= 44),
      JSON.stringify({ pismo: vPanelu.pismo, vyska: vPanelu.vyska }));
    pravda('a vyvolají číselnou klávesnici',
      vPanelu.klavesnice.every((x) => x === 'numeric'), JSON.stringify(vPanelu.klavesnice));
  }

  /* Klepnutí do políčka nesmí nic otevřít ani zavřít — jen zaostřit.
     Přesně na tohle si majitel stěžoval: „proč mě to hází na tuhle
     stránku, proč mě to nenechá v menu". */
  /* Políčka ceny jsou v panelu skupiny „Cena a výměra"; klepnutí do
     pole hledání výš panely zavírá (je to klepnutí mimo ně), tak se
     otevřou znovu — a jen ta jedna skupina, protože otevřené panely
     leží přes sebe a klepnutí by trefilo ten vrchní. */
  await otevriSkupinu(p2, '#map-cena-od');
  await p2.locator('#map-cena-od').click();
  await p2.waitForTimeout(400);
  const poKlepnuti = await p2.evaluate(() => ({
    zaostreno: document.activeElement && document.activeElement.id,
    obrazovka: !!document.querySelector('.rz-ov:not([hidden])'),
    /* Panel, ve kterém políčko bydlí — od 17. 12. zase jediný. */
    panelOtevreny: !!(document.getElementById('mf-cena')
      || document.getElementById('ms-filters') || {}).open,
  }));
  pravda('klepnutí do políčka ho jen zaostří', poKlepnuti.zaostreno === 'map-cena-od',
    `zaostřeno „${poKlepnuti.zaostreno}"`);
  pravda('žádná obrazovka přes celý displej nevyskočí', !poKlepnuti.obrazovka,
    'okno .rz-ov se vrátilo');
  pravda('a člověk zůstane v panelu', poKlepnuti.panelOtevreny, 'panel filtrů se zavřel');

  // Napsané číslo musí zúžit výpis a tlačítko v patě to musí říct.
  const pred = await p2.locator('#mcf-hotovo-t').innerText();
  await p2.locator('#map-cena-od').fill('200000');
  await p2.locator('#map-cena').fill('900000');
  await p2.waitForTimeout(900);
  const po = await p2.evaluate(() => ({
    hotovo: (document.getElementById('mcf-hotovo-t') || {}).textContent || '',
    od: document.getElementById('map-cena-od').value,
    do: document.getElementById('map-cena').value,
    karet: document.querySelectorAll('.opp-item').length,
  }));
  pravda('napsaná čísla v políčkách zůstanou', po.od === '200000' && po.do === '900000',
    `${po.od}–${po.do}`);
  pravda('tlačítko v patě panelu hlásí, kolik toho zbylo', /\d/.test(po.hotovo) && po.hotovo !== pred,
    `„${pred}" → „${po.hotovo}"`);
  pravda('a výpis se opravdu zúžil', po.karet > 0, 'výpis je prázdný');

  // „Zrušit filtry" políčka vyprázdní.
  await p2.evaluate(() => {
    const b = document.getElementById('mcf-zrusit');
    if (b) b.click();
  });
  await p2.waitForTimeout(700);
  const poZruseni = await p2.evaluate(() => document.getElementById('map-cena-od').value
    + ',' + document.getElementById('map-cena').value);
  pravda('„Zrušit filtry" políčka vyprázdní', poZruseni === ',', `zbylo „${poZruseni}"`);
  await ctx2.close();
}

/* --- Celá věta doopravdy: napsat, uvidět odznaky, zúžit výpis --------
   Rozbor věty má vlastní test bez prohlížeče (test-dotaz.mjs). Tady jde
   o to, co z něj člověk uvidí: že se počet nabídek opravdu změní, že se
   pochopené části ukážou jako odznaky a že příklad pod políčkem není jen
   text, ale vyplní se klepnutím.
   Kraj se přidával naposledy a je na něm vidět celá pointa: „Jihočeský
   kraj" dřív spadlo do hledání OBCE a vracelo nulu. */
{
  const { ctx: c3, p: p3 } = await otevri({ viewport: { width: 1280, height: 900 } });
  await rozbalHledani(p3);
  async function pocet() {
    return p3.$eval('#map-count', (e) => {
      const m = e.textContent.match(/([\d\s\u00a0]+)\s*na mapě/);
      return m ? parseInt(m[1].replace(/[\s\u00a0]/g, ''), 10) : -1;
    }).catch(() => -1);
  }
  async function napis(v) {
    await p3.fill('#map-search', v);
    await p3.waitForTimeout(700);
    return pocet();
  }
  const vse = await pocet();
  pravda('výchozí počet se dá přečíst', vse > 100, 'vyšlo ' + vse);

  const kraj = await napis('Jihočeský kraj');
  pravda('„Jihočeský kraj" něco najde', kraj > 0 && kraj < vse, `${vse} → ${kraj}`);
  const odznaky = await p3.$$eval('.msch', (n) => n.map((x) => x.textContent.replace(/[✕\s]+/g, ' ').trim()));
  pravda('a ukáže se jako odznak', odznaky.some((t) => /Jihočeský/.test(t)), JSON.stringify(odznaky));

  const hovorove = await napis('jižní Čechy');
  pravda('hovorový název dává totéž', hovorove === kraj, `„jižní Čechy" ${hovorove} vs. ${kraj}`);

  const site = await napis('s elektřinou');
  pravda('„s elektřinou" je filtr, ne prázdný výpis', site > 0 && site < vse, `${vse} → ${site}`);

  /* Tohle je ta chyba, kvůli které se výplňová slova zavedla: jedno
     přebytečné slovo („jen", „pozemek") vynulovalo celý výpis. */
  const celek = await napis('jen celé pozemky');
  pravda('„jen celé pozemky" nevrátí prázdno', celek > 0, `vyšlo ${celek}`);

  /* Řádek s příkladem pod políčkem byl na přání odstraněn — místo toho
     se hlídá, že se vyčištěním políčka výpis zase rozšíří na všechno. */
  const poVycisteni = await napis('');
  pravda('vyčištění políčka vrátí celý výpis', poVycisteni === vse, `${vse} → ${poVycisteni}`);
  await c3.close();
}

/* --- Prázdný výpis musí říct, CO ho vyprázdnilo ----------------------
   „Zkuste filtry zmírnit" je rada, která neřekne který. Když jich má
   člověk navrstvených pět (věta, rozbalovátko, pásmo ceny, pilulka),
   hádá je pak jeden po druhém. Spočítat se to dá: každé omezení se
   zvlášť vypne a řekne se to, po jehož vypnutí zbude nejvíc nabídek.

   Druhá věc, která se tu hlídá, je horší: kontrola „je vůbec zapnutý
   nějaký filtr" měla vlastní výčet, který neznal kraj, cenu za metr,
   vybavení ANI NIC z toho, co se pochopí z věty. Čím líp web větě
   rozuměl, tím spíš na „stavební Vysočina do 50 tis" odpověděl
   „Tady zrovna nic není, zkuste to za pár dní" — přestože filtrů bylo
   pět a stačilo povolit cenu. */
{
  const { ctx: c4, p: p4 } = await otevri({ viewport: { width: 1280, height: 900 } });
  /* TENHLE BLOK PANELY NEPOTŘEBUJE: píše se do hledání a klepá do
     hlášky ve VÝPISU. Otevřený panel přes výpis leží (viz
     zavriSkupiny v rozbal-hledani.mjs), takže ať jsou zavřené. */
  await zavriSkupiny(p4);
  /* DOTAZ SE DOTÁHNE, DOKUD VÝPIS OPRAVDU NEZBUDE PRÁZDNÝ. Celý tenhle
     blok měří HLÁŠKU PRÁZDNÉHO VÝPISU, takže potřebuje dotaz, na který
     nic nesedí — jenže co na web nesedí, rozhodují data, ne web.
     Naměřeno 18. 12.: „stavební Vysočina do 50 tis" vrátilo JEDNU
     nabídku (a stejně tak do 20 i do 10 tis), takže hláška se neměla
     kde vzít, `$eval` nenašel `#opp-list .map-count` a zkouška PADLA —
     tři kontroly přitom hlídají něco jiného než data. Je to pátý případ
     téhož vzorce (viz poznámka o 2. 11. níž), a tak se mez nepřepisuje
     na nové číslo, které zase zestárne: cena v dotazu se utahuje, dokud
     výpis nezbude prázdný. Když nepomůže ani nejnižší, je to nález
     — hlásí se, ne obchází. */
  async function prazdno(q) {
    const nizsi = /do\s+[\d\s\u00a0]+\s*tis/i.test(q) ? [20, 5, 2, 1] : [];
    let dotaz = q;
    for (let i = 0; ; i++) {
      await p4.fill('#map-search', '');
      await p4.waitForTimeout(400);
      await p4.fill('#map-search', dotaz);
      await p4.waitForTimeout(900);
      const stav = {
        dotaz,
        polozek: await p4.$$eval('#opp-list .opp-item', (n) => n.length).catch(() => 0),
        zprava: await p4.$eval('#opp-list .map-count', (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => ''),
        tlacitka: await p4.$$eval('#opp-list .reset-btn', (n) => n.map((x) => x.textContent.trim())),
      };
      if (stav.polozek === 0 || i >= nizsi.length) return stav;
      dotaz = q.replace(/do\s+[\d\s\u00a0]+\s*tis/i, 'do ' + nizsi[i] + ' tis');
    }
  }
  /* KTERÝ filtr to zrovna je, závisí na datech, ne na webu: dnes
     „stavební Vysočina do 50 tis" nejvíc omezuje druh pozemku, včera
     cena. Hlídá se proto PRAVIDLO: hláška jmenuje některý skutečný
     filtr a tlačítko u něj má správný pád. Pevně zapsané „cena" tuhle
     zkoušku 2. 11. 2026 shodilo po noční obměně dat — pátý případ
     téhož vzorce za den (viz docs/optimalizace.md §330, §331). */
  const mainJs = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const pary = new Map([...mainJs
    .matchAll(/\n\s*pol\('([^']+)', '([^']+)'/g)].map((m) => [m[1], m[2]]));
  pravda(`tabulka pádů filtrů se přečetla (${pary.size} filtrů)`, pary.size >= 10);
  /* Měření výš bere očekávání z TÉŽE tabulky, ze které staví web, takže
     by samo nepoznalo, že tlačítko sáhlo po prvním pádu místo čtvrtého
     — u filtrů, kde se oba tvary neliší („druh pozemku"), a tedy i u
     toho dnešního. Ta vada je ale v kódu vidět: hláška má brát `nazev`,
     tlačítko `ctvrty`. Hlídá se tady, na datech nezávisle. */
  pravda('hláška jmenuje filtr v prvním pádu a tlačítko ve čtvrtém',
    /Nejvíc omezuje <b>' \+ esc\(vinik\.nazev\)/.test(mainJs)
    && /Zrušit ' \+ esc\(vinik\.ctvrty\)/.test(mainJs),
    'kdyby si tlačítko vzalo vinik.nazev, stálo by na něm „Zrušit cena"');
  async function vinik(q) {
    const z = await prazdno(q);
    const jmeno = await p4.$eval('#opp-list .map-count b', (e) => e.textContent.trim()).catch(() => '');
    return { ...z, jmeno };
  }
  for (const q of ['stavební Vysočina do 50 tis', 'zahrada nad 50 ha']) {
    const a = await vinik(q);
    pravda(`„${a.dotaz}": výpis je opravdu prázdný (je co měřit)`,
      a.polozek === 0, `zbylo ${a.polozek} nabídek — hláška prázdného výpisu se nemá kde vzít`);
    pravda(`„${a.dotaz}": netvrdí se, že prostě nic nemáme`,
      !/Tady zrovna nic není/.test(a.zprava), `zpráva: „${a.zprava}"`);
    pravda('a řekne se, které omezení to způsobilo',
      /Nejvíc omezuje/.test(a.zprava) && pary.has(a.jmeno),
      `jmenovaný filtr: „${a.jmeno}" · zpráva: „${a.zprava}"`);
    pravda('i s číslem, kolik by jich bez něj bylo',
      /bez tohoto filtru by/.test(a.zprava) && /\d/.test(a.zprava), `zpráva: „${a.zprava}"`);
    /* Čeština: „Nejvíc omezuje CENA" a „Zrušit CENU" jsou dva pády.
       S jedním tvarem stálo na tlačítku „Zrušit cena". */
    const cekam = 'Zrušit ' + (pary.get(a.jmeno) || '?');
    pravda(`tlačítko má správný pád (${cekam})`, a.tlacitka.indexOf(cekam) >= 0,
      `tlačítka: ${JSON.stringify(a.tlacitka)}, jmenovaný filtr „${a.jmeno}"`);
  }

  /* Zrušení „hledaného textu" se musí týkat JEN hledání místa, ne celé
     věty. Když se vyčistilo celé políčko, spadly s ním i druh a cena —
     slíbené číslo pak bylo vždycky celá databáze a „hledaný text"
     vyhrál pokaždé, ať za to mohl, nebo ne. */
  /* DOTAZ SE SKLÁDÁ Z DAT, NE Z HLAVY — jinak zkouška měří náhodu.
     Stálo tu natvrdo „les Praha do 10 tis" a prošlo to, dokud v datech
     byl aspoň jeden les pod deset tisíc. Robot takovou nabídku jednou
     v noci přinesl a podruhé nepřinesl: dnes není levnější les než
     26 500 Kč, takže dotaz nevrátil nic ANI po zrušení místa — a
     protože se tím nedá ukázat, který filtr to způsobil, web správně
     napsal obecnou hlášku a zkouška spadla. Vada byla ve zkoušce.

     Scénář teď stojí na dvou číslech z dat: nejlevnější les (aby mez
     „do X tis" aspoň jeden pustila) a obec, ve které les není ani
     jeden (aby to nejvíc omezovalo právě místo). Když takovou obec
     v datech nenajdeme, zkouška to řekne — mlčící kontrola je horší
     než žádná. */
  const lesy = DATA.filter((d) => /les/i.test(d.druh || '') && d.price > 0);
  const nejlevnejsiLes = Math.min(...lesy.map((d) => d.price));
  const mezTis = Math.ceil(nejlevnejsiLes / 1000);
  const obceSLesem = new Set(lesy.map((d) => norm(d.place)));
  const obecBezLesa = Object.entries(pocty)
    .map(([k, n]) => ({ obec: k.split('|')[0], n }))
    .filter((x) => !obceSLesem.has(norm(x.obec)))
    .sort((a2, b2) => b2.n - a2.n)[0];
  /* A rovnou se ověří, že scénář OPRAVDU drží — obě podmínky, na
     kterých stojí. Bez toho by stačilo, aby se obec vybrala jinak, a
     zkouška by měřila něco jiného, než si myslí (vyzkoušeno sabotáží:
     obec, která lesy MÁ, prošla taky, protože je nemusí mít pod mezí). */
  const podMezi = lesy.filter((d) => d.price <= mezTis * 1000);
  const podMeziVObci = obecBezLesa
    ? podMezi.filter((d) => norm(d.place) === norm(obecBezLesa.obec)).length : 0;
  pravda(`scénář se dal z dat složit (nejlevnější les ${nejlevnejsiLes} Kč, obec ${obecBezLesa && obecBezLesa.obec})`,
    !!(lesy.length && obecBezLesa && mezTis > 0),
    `lesů ${lesy.length}, obec ${JSON.stringify(obecBezLesa)}`);
  pravda(`a drží: pod mezí ${mezTis} tis je ${podMezi.length} lesů, v té obci ${podMeziVObci}`,
    podMezi.length > 0 && podMeziVObci === 0,
    'scénář nedrží — po zrušení místa by nezbylo nic, a pak nelze říct, který filtr omezuje');
  const dotaz = `les ${obecBezLesa.obec} do ${mezTis} tis`;
  const c = await prazdno(dotaz);
  /* HLÁSÍ SE SLOVO, KTERÉ ČLOVĚK NAPSAL — ne „hledaný text" (17. 12.).
     Do té chvíle tu stálo /hledaný text/ a zpráva zněla „Nejvíc
     omezuje hledaný text". Majitel nad hledáním: „je to nepřehledné
     a nefunguje." Na „zahrada Zlín" je vidět proč: odpověď je věcně
     správná (zahrad je 124, ve Zlíně žádná), ale člověk se z ní
     nedozví, že na vině je obec, kterou sám napsal. Omezení se proto
     jmenuje tím slovem a kontrola hlídá přesně to: ve zprávě stojí
     název obce z dotazu a obecná náhražka tam není. */
  pravda(`u volného textu se hlásí napsané slovo (dotaz „${dotaz}")`,
    /Nejvíc omezuje/.test(c.zprava) && c.zprava.includes(obecBezLesa.obec)
      && !/hledaný text/.test(c.zprava),
    `zpráva: „${c.zprava}"`);
  {
    const slib = parseInt(((c.zprava.match(/bez tohoto filtru by (?:jich bylo|zbyla)\s*([\d\s\u00a0]+)/) || [])[1] || '0').replace(/\D/g, ''), 10);
    await p4.fill('#map-search', '');
    await p4.waitForTimeout(700);
    const vse = await p4.$eval('#map-count', (e) => {
      const m = e.textContent.match(/([\d\s\u00a0]+)\s*na mapě/);
      return m ? parseInt(m[1].replace(/[\s\u00a0]/g, ''), 10) : 0;
    }).catch(() => 0);
    pravda('a slíbené číslo není celá databáze (ruší se místo, ne celá věta)',
      slib > 0 && vse > 0 && slib < vse / 2, `slíbeno ${slib}, celkem ${vse}`);
  }

  /* A hlavně: to tlačítko musí opravdu fungovat. */
  await prazdno('stavební Vysočina do 50 tis');
  const cisloVeZprave = parseInt(((await p4.$eval('#opp-list .map-count', (e) => e.textContent)).match(/bez tohoto filtru by jich bylo\s*([\d\s\u00a0]+)/) || [])[1]?.replace(/\D/g, '') || '0', 10);
  /* LOCATOR, NE ULOŽENÝ UZEL. `$()` vrátí odkaz na konkrétní prvek —
     jenže výpis nabídek se mezitím překreslí a ten prvek z dokumentu
     zmizí. Playwright pak třicet vteřin klepe na souřadnice, kde už
     tlačítko není, a hlásí, že mu tam „překáží" aside s výpisem nebo
     oddíl s mapou. (Napřed jsem to svedl na plynulé rolování, které
     jsem webu přidal; vyzkoušel jsem režim pro omezený pohyb a nepomohl
     — tak jsem ho zase odebral.) Locator se před každým pokusem
     dohledá znovu, takže klepne na ten prvek, který tam je teď. */
  const btn = p4.locator('#pusti-vinika');
  const jeBtn = (await btn.count()) > 0;
  pravda('tlačítko „Zrušit …" je na stránce', jeBtn);
  if (jeBtn) {
    await btn.first().click();
    await p4.waitForTimeout(900);
    const po = await p4.$eval('#map-count', (e) => {
      const m = e.textContent.match(/([\d\s\u00a0]+)\s*na mapě/);
      return m ? parseInt(m[1].replace(/[\s\u00a0]/g, ''), 10) : -1;
    }).catch(() => -1);
    pravda('a po klepnutí je nabídek přesně tolik, kolik slibovalo',
      po === cisloVeZprave && po > 0, `slíbeno ${cisloVeZprave}, vyšlo ${po}`);
  }
  await c4.close();
}

// --- Je vidět, JAKÉ filtry mám nastavené? ---------------------------
/* Stížnost: „štve mě, že špatně vidím, jaké filtry mám nastavené."
   U zavřeného panelu se ukazovalo jen číslo v odznaku — a to číslo
   navíc lhalo: mělo vlastní ruční výčet, neznalo kraj, cenu za metr,
   „pod obvyklou cenou" ani okolí, zato počítalo řazení (které nic
   nefiltruje). Klidně hlásilo „2" u pěti zapnutých filtrů.
   Teď má každý zapnutý filtr vlastní odznak s hodnotou a číslo se
   počítá z týchž odznaků. */
{
  const { ctx, p } = await otevri(TELEFON);
  await rozbalHledani(p);
  const st = () => p.evaluate(() => ({
    odznaky: [...document.querySelectorAll('#ms-chipy .msch')].map((x) => x.textContent.replace('✕', '').trim()),
    cislo: (document.getElementById('msf-badge') || {}).hidden ? 0
      : +((document.getElementById('msf-badge') || {}).textContent || 0),
  }));

  const prazdno = await st();
  pravda('bez filtrů nejsou žádné odznaky', prazdno.odznaky.length === 0 && prazdno.cislo === 0,
    JSON.stringify(prazdno));

  /* Každé ovládání v panelu musí být po zapnutí vidět jako odznak.
     Prochází se VŠECHNA, ne vyjmenovaná hrstka — tenhle hlídač má
     chytit i filtr, který teprve přibude. Řazení se vynechává: nic
     nefiltruje, jen mění pořadí. */
  const ovladani = await p.evaluate(() => {
    const ven = [];
    document.querySelectorAll('#ms-filters select').forEach((el) => {
      if (el.id === 'map-sort') return;
      const jina = [...el.options].find((o) => o.value && o.value !== 'all' && o.value !== '');
      if (jina) ven.push({ sel: '#' + el.id, druh: 'select', hodnota: jina.value, popis: el.id });
    });
    document.querySelectorAll('#ms-filters .mc-toggles button').forEach((el) => {
      ven.push({ sel: '#' + el.id, druh: 'tlacitko', popis: el.id });
    });
    ['map-cena', 'map-cena-od', 'map-area', 'map-area-do'].forEach((id) => {
      if (document.getElementById(id)) ven.push({ sel: '#' + id, druh: 'cislo', hodnota: '500000', popis: id });
    });
    return ven;
  });
  pravda(`panel má ovládání, která jde projít (${ovladani.length})`, ovladani.length >= 6);

  const bezOdznaku = [];
  for (const o of ovladani) {
    const pred = (await st()).odznaky.length;
    await vykresleniPo(p, () => p.evaluate((x) => {
      const el = document.querySelector(x.sel);
      if (!el) return;
      if (x.druh === 'tlacitko') { el.click(); return; }
      el.value = x.hodnota;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, o));
    const po = await st();
    if (po.odznaky.length <= pred) bezOdznaku.push(o.popis);
    // zpátky do výchozího stavu, ať se filtry nesčítají
    await vykresleniPo(p, () => p.evaluate((x) => {
      const el = document.querySelector(x.sel);
      if (!el) return;
      if (x.druh === 'tlacitko') { el.click(); return; }
      el.value = x.druh === 'select' ? (el.querySelector('option[value="all"]') ? 'all' : '') : '';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, o));
  }
  pravda('každý zapnutý filtr je vidět jako odznak', bezOdznaku.length === 0,
    'bez odznaku zůstalo: ' + bezOdznaku.join(', '));

  /* Číslo v odznaku musí sedět s tím, kolik odznaků je vidět. Dřív to
     byly dva nezávislé výčty a rozešly se. */
  /* TŘI ZÁSAHY, TŘI ČEKÁNÍ. Dohromady by se nepoznalo, kdy je hotový
     ten poslední: hledání je odložené (debounce), kdežto rozbalovátko
     a přepínač překreslují hned — po jednom překreslení by zkouška
     čtla stav, ve kterém věta ještě není. Konečný stav je týž. */
  await vykresleniPo(p, () => p.evaluate(() => {
    const q = document.getElementById('map-search');
    q.value = 'orná do 1 mil'; q.dispatchEvent(new Event('input', { bubbles: true }));
  }));
  await vykresleniPo(p, () => p.evaluate(() => {
    const m = document.getElementById('map-perm2');
    m.value = '50'; m.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  await vykresleniPo(p, () => p.evaluate(() => document.getElementById('map-urgent').click()));
  const spolu = await st();
  pravda('věta i ovládání dají dohromady odznaky', spolu.odznaky.length >= 4, JSON.stringify(spolu.odznaky));
  pravda('a číslo u panelu sedí s počtem odznaků', spolu.cislo === spolu.odznaky.length,
    `číslo ${spolu.cislo}, odznaků ${spolu.odznaky.length}: ${JSON.stringify(spolu.odznaky)}`);
  /* Co nastavila věta, nesmí přibýt podruhé jako naklikané. */
  const dvakrat = spolu.odznaky.filter((x, i, a) => a.indexOf(x) !== i);
  pravda('a žádný filtr tam není dvakrát', dvakrat.length === 0, 'dvakrát: ' + dvakrat.join(', '));
  /* Odznak musí nést HODNOTU, ne jen jméno filtru — o to celé jde. */
  pravda('u ceny za metr je vidět i hodnota', spolu.odznaky.some((x) => /50/.test(x)),
    JSON.stringify(spolu.odznaky));
  await ctx.close();
}

// --- Souhrnná tlačítka vypadají jako tlačítka -----------------------
/* Stížnost: „cena nepůsobí jako klikatelné tlačítko". Byla to bílá
   krabička s tenkou linkou a textem „CENA / libovolná" — od vypsaného
   údaje k nerozeznání, takže lidem nedošlo, že se dá otevřít.
   A k tomu: „pořád tam blbě ten text a je to bílé" — na snímku z lišty
   filtrů zbyla jen ikona a odznak, popisek ani šipka vidět nebyly.
   Reprodukovat se to nepovedlo (naměřeno 16,3 : 1), ale způsob selhání,
   který by k tomu vedl — barva propadlá na dědění po rodiči — je tady
   pojmenovaný a hlídaný. */
{
  const { ctx, p } = await otevri(TELEFON);
  /* Řady od–do jsou ve skupině „Cena a výměra" (do 10. 11. to byl
     jediný panel `#ms-filters`). Otevře se jen ona. */
  await otevriSkupinu(p, '#map-cena-od', 700);

  const v = await p.evaluate(() => {
    /* Řady od–do bydlí v oddílu „Cena a výměra", a ten je od 17. 12.
       zase uvnitř jediného panelu filtrů (#ms-filters). */
    const rady = [...document.querySelectorAll('#ms-filters .mc-rozsah')];
    const vidno = (e) => !!e && e.getClientRects().length > 0;
    /* POPISEK OTVÍRAČE FILTRŮ. Za dva měsíce se přestěhoval dvakrát:
       do 10. 11. ho nesla jedna lišta (`.msf-text` + `.msf-chev`), pak
       měla každá z pěti skupin svůj (`.mf-jm` dlouze, `.mf-jm-k`
       krátce) a od 17. 12. je zase jeden — majitel vrátil filtrování
       do podoby z fotky. Měří se ten, který je VIDĚT, ať je to která
       podoba chce; místo šipky se bere ikona, ta je na každé šířce. */
    const vidnoE = (e) => !!e && e.getClientRects().length > 0;
    const t = [...document.querySelectorAll('#ms-filters > summary .msf-text,'
      + ' #mf-cena .mf-jm, #mf-cena .mf-jm-k')].filter(vidnoE)[0] || null;
    const ch = document.querySelector('#ms-filters > summary .msf-ic, #mf-cena .mf-ic');
    const barva = (e) => e ? getComputedStyle(e).color : null;
    /* PRŮSVITNOU VRSTVU JE TŘEBA SLOŽIT, NE BRÁT JAKO NEPRŮHLEDNOU.
       Procházení nahoru se zastavovalo na PRVNÍM pozadí, které není
       úplně průhledné — a tím je u téhle pilulky `rgba(201,210,203,0.1)`,
       tedy desetiprocentní světlý závoj NAD tmavým pásem hledání.
       Brát ho jako hotovou barvu znamená počítat „bílá na skoro bílé"
       a hlásit 1,55 : 1, zatímco na obrazovce je bílý text na tmavě
       zeleném a čte se dobře (vyfoceno 28. 10. na 1280 px).
       Planý poplach není neškodný: tahle zkouška kvůli němu držela CI
       červené, a v červeném běhu se skutečný pád (mapa skákala na první
       dotek) ztratil mezi ostatními.
       Vrstvy se proto skládají shora dolů, dokud se nedojde k něčemu
       neprůhlednému — teprve to je pozadí, které oko vidí. */
    const slozit = (vrch, spod) => {
      const a = vrch[3];
      return [0, 1, 2].map((i) => Math.round(vrch[i] * a + spod[i] * (1 - a))).concat(1);
    };
    const rozloz = (c) => {
      const d = (c || '').match(/[\d.]+/g);
      if (!d) return null;
      return [Number(d[0]), Number(d[1]), Number(d[2]), d.length > 3 ? Number(d[3]) : 1];
    };
    let vrstvy = [];
    let n = t;
    while (n && n !== document.documentElement) {
      const c = rozloz(getComputedStyle(n).backgroundColor);
      if (c && c[3] > 0) { vrstvy.push(c); if (c[3] >= 1) break; }
      n = n.parentElement;
    }
    /* Pod vším je stránka. Když se po cestě nic neprůhledného nenajde,
       je to bílá — ne poslední průsvitný závoj. */
    let slozeno = [255, 255, 255, 1];
    for (let i = vrstvy.length - 1; i >= 0; i--) slozeno = slozit(vrstvy[i], slozeno);
    const pozadi = `rgb(${slozeno[0]}, ${slozeno[1]}, ${slozeno[2]})`;
    const pole = rady.reduce((a, r) => a.concat([...r.querySelectorAll('input')]), []);
    return {
      rad: rady.length,
      bezNavesti: rady.filter((r) => !vidno(r.querySelector('.mc-cap'))).length,
      poli: pole.length,
      nizka: pole.filter((e) => e.getBoundingClientRect().height < 44).length,
      malePismo: pole.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
      popisek: t ? t.textContent.trim() : '(chybí)',
      popisekVidno: vidno(t),
      sipkaVidno: vidno(ch),
      barvaPopisku: barva(t), pozadi,
    };
  });

  /* Do 29. 10. tu stála dvě tlačítka („Cena · libovolná"), která otevírala
     vlastní obrazovku. Majitel je nechal zrušit — „proč mě to nenechá
     v menu, ať mi tam vyskočí klávesnice na psaní" — takže se měří to,
     co je v panelu dnes: dvě řady od–do. */
  pravda('cena i výměra se nastavují v panelu', v.rad === 2, `nalezeno ${v.rad} řad od–do`);
  pravda('a obě řady mají návěští', v.bezNavesti === 0,
    `${v.bezNavesti} řad bez popisku — pak se neví, co se do nich píše`);
  pravda('jsou v nich čtyři políčka', v.poli === 4, `nalezeno ${v.poli}`);
  pravda('a dají se trefit prstem (≥ 44 px)', v.nizka === 0, `${v.nizka} políček je nižších`);
  pravda('a mají 16px písmo (jinak iPhone při psaní přiblíží stránku)',
    v.malePismo === 0, `${v.malePismo} políček má menší písmo`);

  /* Popisek lišty filtrů: musí být vidět a musí být čitelný proti pozadí.
     Bílý text na bílém panelu je přesně to, co uživatel nafotil. */
  pravda('otvírač skupiny má popisek', v.popisekVidno && v.popisek.length > 3, v.popisek);
  pravda('a ikonu u něj taky', v.sipkaVidno, 'ikona skupiny není vidět');
  {
    const svet = (x) => {
      const [r, g, b] = x.match(/\d+/g).map(Number).map((u) => {
        u /= 255; return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const l1 = svet(v.barvaPopisku), l2 = svet(v.pozadi);
    const pomer = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    pravda('a popisek je proti pozadí čitelný', pomer >= 4.5,
      `kontrast ${pomer.toFixed(2)} : 1 — ${v.barvaPopisku} na ${v.pozadi}`);
  }
  await ctx.close();
}

// --- Konec panelu filtrů: „kolik jich zbylo" a „zrušit" -------------
/* Stížnost: „naklikám tam, co chci, a ani nevím, že změny byly
   aplikované, ani mě to neposune na inzeráty a nechá nahoře ve
   vyhledávání. Navíc tam není jedno větší tlačítko na zrušení filtru."
   Filtry se používaly hned, ale nic to neřeklo a k výpisu se člověk
   musel dorolovat sám. Zrušit všechno šlo jen tlačítkem, které se
   ukazovalo jen u PRÁZDNÉHO výpisu — tedy až když bylo pozdě. */
{
  const { ctx, p } = await otevri(TELEFON);
  await rozbalHledani(p);
  await p.evaluate(() => { document.getElementById('ms-filters').open = true; });
  await p.waitForTimeout(400);

  /* Klepnutí, které raději NAHLÁSÍ, než aby spadlo. Když prvek není
     vidět (třeba proto, že se rozbilo jeho překreslení), Playwright by
     třicet vteřin čekal a pak shodil celý test výjimkou — a po padlém
     testu nezbude souhrn, jen stopa zásobníku. Přistiženo sabotáží:
     vypnutí přepočtu počtu shodilo test místo toho, aby ho obarvilo. */
  const klikni = async (sel, popis) => {
    const el = p.locator(sel);
    try {
      await el.waitFor({ state: 'visible', timeout: 4000 });
      await el.scrollIntoViewIfNeeded({ timeout: 4000 });
      await el.click({ timeout: 4000 });
      return true;
    } catch (e) {
      chyb++; zpravy.push(`  ✕ ${popis} — na ${sel} nejde klepnout (není vidět)`);
      return false;
    }
  };

  const stav = () => p.evaluate(() => {
    const t = document.getElementById('mcf-hotovo-t');
    const z = document.getElementById('mcf-zrusit');
    const h = document.getElementById('mcf-hotovo');
    const mc = (document.getElementById('map-count') || {}).textContent || '';
    const m = /(\d[\d\s ]*)\s*na mapě/.exec(mc.replace(/ /g, ' '));
    return {
      popis: t ? t.textContent.trim() : '(chybí)',
      cislo: t ? +(t.textContent.replace(/[^\d]/g, '') || 0) : -1,
      zrusitVidet: !!(z && !z.hidden),
      vyskaHotovo: h ? Math.round(h.getBoundingClientRect().height) : 0,
      /* Vejde se popisek do tlačítka? Samotná výška nestačí: text má
         nowrap, takže se při nedostatku místa nezalomí — jen se oreže,
         a tlačítko zůstane nízké. Přistiženo sabotáží. */
      prete: h ? h.scrollWidth - h.clientWidth : 0,
      panelOtevren: !!(document.getElementById('ms-filters') || {}).open,
      naMape: m ? +m[1].replace(/\s/g, '') : -1,
      scroll: Math.round(window.scrollY),
      /* Kde je výpis vůči oknu. Měřit „odrolovalo se dolů" nejde: než se
         na tlačítko klepne, musí se k němu sjet, takže správné chování
         je posun NAHORU, k výsledkům. Podstatné je, že výpis je po
         klepnutí vidět. */
      vypisTop: (() => { const l = document.getElementById('opp-list');
        return l ? Math.round(l.getBoundingClientRect().top) : null; })(),
      okno: window.innerHeight,
    };
  });

  const bez = await stav();
  pravda('na konci panelu je tlačítko s počtem', /^Zobrazit \d/.test(bez.popis.replace(/ /g, ' ')),
    `stojí tam „${bez.popis}"`);
  pravda('a bez filtrů se „Zrušit filtry" nenabízí', !bez.zrusitVidet);
  /* Tlačítko se musí vejít na JEDEN řádek. Na 390px se „Zobrazit 983
     pozemků" vedle „Zrušit filtry" lámalo na tři řádky — přistiženo
     na snímku, ne testem, tak ať to příště chytí test. */
  pravda('a vejde se na jeden řádek', bez.vyskaHotovo > 0 && bez.vyskaHotovo <= 58,
    `tlačítko je vysoké ${bez.vyskaHotovo} px — text se láme`);
  pravda('a celý popisek se do něj vejde', bez.prete <= 1,
    `popisek přetéká o ${bez.prete} px — na úzkém displeji se oreže`);
  /* Měřením se tohle uhlídat nedá: v sandboxu se nenačte Archivo a
     v náhradním písmu se „Zobrazit 1 952 pozemků" vedle „Zrušit filtry"
     ještě vejde. Ve skutečném písmu se lámalo na tři řádky — viděno na
     snímku. Hlídá se proto samo pravidlo: na úzkém displeji jdou obě
     tlačítka pod sebe. */
  {
    const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
    const m = /@media\s*\(max-width:\s*4\d\dpx\)\s*\{[^}]*\.mcf-akce\{[^}]*flex-direction:\s*column/.test(css);
    pravda('a na úzkém displeji jdou tlačítka pod sebe', m,
      'pravidlo .mcf-akce{flex-direction:column-reverse} v úzkém @media chybí');
  }

  await vykresleniPo(p, () => p.evaluate(() => {
    const e = document.getElementById('map-cena');
    e.value = '300000'; e.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  const sFiltrem = await stav();
  pravda('po nastavení filtru se počet na tlačítku změní', sFiltrem.cislo !== bez.cislo && sFiltrem.cislo > 0,
    `bez filtru ${bez.cislo}, s filtrem ${sFiltrem.cislo}`);
  pravda('a sedí s tím, co web hlásí nad výpisem', sFiltrem.cislo === sFiltrem.naMape,
    `na tlačítku ${sFiltrem.cislo}, nad výpisem ${sFiltrem.naMape}`);
  pravda('teprve teď se nabídne „Zrušit filtry"', sFiltrem.zrusitVidet);

  /* Zpátky úplně nahoru a klepnout PROGRAMOVĚ, bez dorolování. Jinak
     by kontrola neměřila posun: Playwright si k tlačítku sám sjede a
     samotné zavření panelu pak výpis vytáhne nahoru i bez posouvání.
     Přistiženo sabotáží — po odstranění posunu test procházel dál. */
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(500);
  const predKlepnutim = await stav();
  /* MEZ JE POLOVINA OKNA, NE CELÉ OKNO. Kontrola níž tvrdí, že
     klepnutí vytáhne výpis do HORNÍ POLOVINY okna; tahle před ní jen
     ověřuje, že tam výpis ještě není — jinak by neměřila nic. Celé okno
     byla mez z doby jednoho dlouhého panelu filtrů (výpis začínal
     1 907 px hluboko). Od 10. 11. je nad výpisem řádek otvíračů, a to
     je 802 px z 844 (naměřeno 11. 11. na 390 px se zapnutým filtrem):
     výpis je tedy pořád pod polovinou okna — vidět je z něj 42 px —,
     ale do okna už zasahuje. Měřit se má to, co se tvrdí. */
  pravda('před klepnutím je výpis pod polovinou okna',
    predKlepnutim.vypisTop > predKlepnutim.okno / 2,
    `výpis je na ${predKlepnutim.vypisTop} px z ${predKlepnutim.okno} — kontrola posunu by nic neměřila`);
  const kliklo = await p.evaluate(() => {
    const b = document.getElementById('mcf-hotovo');
    if (!b || b.disabled) return false;
    b.click(); return true;
  });
  if (!kliklo) { chyb++; zpravy.push('  ✕ na „Zobrazit pozemky" nejde klepnout'); }
  await p.waitForTimeout(1600);
  const poKlepnuti = await stav();
  pravda('klepnutí panel zavře', !poKlepnuti.panelOtevren);
  /* MĚŘÍ SE TO, CO SE TVRDÍ: že je výpis po klepnutí vidět v horní části
     okna. Dřív tu stála pevná mez 220 px a ta byla naladěná na jedno
     konkrétní vykreslení — lokálně vycházelo 217 px, tedy průchod
     o tři pixely. Na běžci v CI je stránka nad výpisem o 52 px vyšší
     (před klepnutím 1 959 px proti 1 907, po klepnutí 269 proti 217),
     takže zkouška tam dvanáct běhů z třinácti padala, zatímco lokálně
     procházela 117 ze 117. Výpis je přitom na 269 px při okně 844
     normálně vidět — chovalo se správně a padala MEZ, ne web.

     Rozdíl 52 px sám není vada: běžec má jiné vykreslení (jiný build
     prohlížeče a jiná výchozí písma) a stránka tam prostě vyjde vyšší.
     Naladit mez znovu by znamenalo jen přesunout ten problém o pár
     pixelů dál. Kontrola proto žádá dvě věci, které obě plynou z toho,
     co se tvrdí, a ani jedna nezávisí na pár pixelech:
       – výpis je v okně a v jeho horní polovině,
       – a posunul se nahoru proti stavu před klepnutím.
     Zkoušku to neoslabuje: bez posouvání zůstane výpis na 1 907 px,
     což je čtyřikrát dál než polovina okna. */
  pravda('a vytáhne výpis nahoru',
    poKlepnuti.vypisTop !== null && poKlepnuti.vypisTop >= 0
      && poKlepnuti.vypisTop <= poKlepnuti.okno / 2
      && poKlepnuti.vypisTop < predKlepnutim.vypisTop,
    `před klepnutím ${predKlepnutim.vypisTop} px, po klepnutí ${poKlepnuti.vypisTop} px `
    + `(okno ${poKlepnuti.okno}, čekáno 0 až ${Math.round(poKlepnuti.okno / 2)})`);

  await p.evaluate(() => { document.getElementById('ms-filters').open = true; });
  await p.waitForTimeout(300);
  await klikni('#mcf-zrusit', 'klepnutí na „Zrušit filtry"');
  await p.waitForTimeout(1200);
  const poZruseni = await stav();
  pravda('„Zrušit filtry" vrátí celou nabídku', poZruseni.cislo === bez.cislo,
    `před filtrem ${bez.cislo}, po zrušení ${poZruseni.cislo}`);
  pravda('a samo se schová', !poZruseni.zrusitVidet);
  await ctx.close();
}

/* --- OVLÁDÁNÍ MUSÍ ŘÍKAT TO, CO PLATÍ ---------------------------------
 *
 * Filtr se dá vypnout třemi cestami: tlačítkem v panelu, křížkem na
 * štítku nad výpisem a „Zrušit filtry". Jenom ta první o tom ovládání
 * řekla, takže model a panel se rozešly. Naměřeno na pěti filtrech, u
 * čtyř z nich: po křížku se počet vrátil na 1 953 (filtr tedy přestal
 * platit), ale „Pod obvyklou cenou" i „Končí do 14 dní" dál vypadaly
 * zapnuté a v políčkách zůstalo 500 000 a 5 000.
 *
 * A právě z toho to působí rozbitě: tlačítko se přepíná podle modelu,
 * takže další klepnutí filtr ZAPNE a vzhled se nezmění — už zapnuté
 * vypadalo. Člověk klepne na „zapnuté" tlačítko, ono zůstane „zapnuté",
 * a výpis se přitom rázem zmenší.
 *
 * Druhá polovina: „Zrušit filtry" mělo ruční výčet, ve kterém „cena za
 * metr" a „pod obvyklou cenou" chyběly. Z 1 953 nabídek po jeho stisku
 * zůstalo 1 087, respektive 299, a odznak u panelu dál hlásil „1".
 *
 * Hlídá se to na následku: zapnout, zrušit, přečíst počet A ovládání.
 */
{
  const { ctx, p } = await otevri(TELEFON);
  await rozbalHledani(p);
  await p.evaluate(() => { document.getElementById('ms-filters').open = true; });
  await p.waitForTimeout(500);
  const kolik = () => p.evaluate(() => {
    const t = document.getElementById('mcf-hotovo-t');
    return t ? +(t.textContent.replace(/[^\d]/g, '') || 0) : -1;
  });
  /* Zapnuté se čte z OVLÁDÁNÍ, ne z modelu: právě rozchod těch dvou je
     to, co se tu měří. */
  const PRIPADY = [
    ['Pod obvyklou cenou', () => { const e = document.getElementById('map-levne'); e.click(); },
      () => document.getElementById('map-levne').classList.contains('on')],
    ['Končí do', () => { const e = document.getElementById('map-urgent'); e.click(); },
      () => document.getElementById('map-urgent').classList.contains('on')],
    ['Kč/m²', () => { const e = document.getElementById('map-perm2'); e.value = '100'; e.dispatchEvent(new Event('change', { bubbles: true })); },
      () => !!document.getElementById('map-perm2').value],
    ['Cena', () => { const e = document.getElementById('map-cena'); e.value = '500000'; e.dispatchEvent(new Event('change', { bubbles: true })); },
      () => !!document.getElementById('map-cena').value],
    ['Výměra', () => { const e = document.getElementById('map-area'); e.value = '5000'; e.dispatchEvent(new Event('change', { bubbles: true })); },
      () => !!document.getElementById('map-area').value],
    ['Dražba', () => { document.querySelector('.filter-chip[data-type="drazba"]').click(); },
      () => document.querySelector('.filter-chip[data-type="drazba"]').classList.contains('active')],
  ];
  const cele = await kolik();
  pravda(`bez filtrů je v nabídce celý výpis (${cele})`, cele > 100,
    'počet se nepřečetl — kontroly níž by nic neměřily');
  const nesedi = [], nezrusilo = [], neslo = [];
  for (const [jm, zapni, jeZap] of PRIPADY) {
    await p.evaluate(zapni);
    await p.waitForTimeout(700);
    const sFiltrem = await kolik();
    const zapnuto = await p.evaluate(jeZap);
    /* Pojistka na každý případ zvlášť: filtr, který nic neubere (nebo se
       ani nezapne), by kontrolu níž nechal projít naprázdno. */
    if (sFiltrem === cele || !zapnuto) { neslo.push(`${jm} (počet ${cele}→${sFiltrem}, ovládání ${zapnuto ? 'zap' : 'vyp'})`); continue; }
    /* Křížek na TOM štítku — ne na prvním, ten by rušil něco jiného. */
    const kliklo = await p.evaluate((h) => {
      const b = [...document.querySelectorAll('#ms-chipy .msch')]
        .find((e) => (e.textContent || '').replace(/\s+/g, ' ').toLowerCase().indexOf(h.toLowerCase()) >= 0);
      if (!b) return false; b.click(); return true;
    }, jm);
    if (!kliklo) { neslo.push(`${jm} (štítek se nenašel)`); await p.evaluate(() => { const e = document.getElementById('mcf-zrusit'); if (e) e.click(); }); await p.waitForTimeout(600); continue; }
    await p.waitForTimeout(800);
    const poKrizku = await kolik();
    if (poKrizku !== cele) nezrusilo.push(`${jm}: po křížku ${poKrizku} místo ${cele}`);
    if (await p.evaluate(jeZap)) nesedi.push(`${jm}: filtr zrušen, ale ovládání dál vypadá zapnuté`);
  }
  pravda(`každý zkoušený filtr se dal zapnout a našel svůj štítek (${PRIPADY.length - neslo.length}/${PRIPADY.length})`,
    neslo.length === 0, `nešlo změřit: ${neslo.join('; ')}`);
  pravda('křížek na štítku filtr opravdu zruší', nezrusilo.length === 0, nezrusilo.join('; '));
  pravda('a ovládání v panelu o tom ví', nesedi.length === 0, nesedi.join('; '));

  /* A teď všechno naráz na „Zrušit filtry" — to je ta druhá polovina. */
  for (const [, zapni] of PRIPADY) { await p.evaluate(zapni); await p.waitForTimeout(220); }
  await p.waitForTimeout(700);
  const vse = await kolik();
  pravda(`se všemi filtry naráz je výpis menší (${vse})`, vse < cele,
    'nic se nezúžilo — kontrola „Zrušit filtry" by nic neměřila');
  await p.evaluate(() => { document.getElementById('ms-filters').open = true; const e = document.getElementById('mcf-zrusit'); if (e) e.click(); });
  await p.waitForTimeout(1400);
  const poVsem = await kolik();
  pravda('„Zrušit filtry" vrátí celou nabídku i po naklikání všeho', poVsem === cele,
    `po zrušení ${poVsem}, čekáno ${cele}`);
  const zbyla = [];
  for (const [jm3, , jeZap3] of PRIPADY) {
    if (await p.evaluate(jeZap3)) zbyla.push(jm3);
  }
  pravda('a žádné ovládání nezůstalo vypadat zapnuté', zbyla.length === 0,
    `dál vypadá zapnutě: ${zbyla.join(', ')}`);
  await ctx.close();
}

/* --- PANEL FILTRŮ MUSÍ MÍT KOMPOZICI, NE BÝT ZEĎ -------------------
 *
 * Zpětná vazba: „vypadá to strašně slitě jako starý text na zdi." Dalo
 * se to změřit a všechno sedělo:
 *  · mezera mezi skupinami 11 px, mezera mezi pilulkami uvnitř řady
 *    6 px — poměr 1,8, tedy skoro žádný rozdíl. Oko pak nepozná, kde
 *    jedna skupina končí a druhá začíná.
 *  · popisek skupiny měl TUTÉŽ barvu jako běžný text (rgb(21,35,27)),
 *    takže „Druh pozemku" splývalo s pilulkami pod ním.
 *  · dva souhrny (cena, výměra) měly 114 px a vedle nich leželo 81 px
 *    prázdna; řádek akcí 194 px z 328 a vedle něj 134 px prázdna.
 *  · skupina přepínačů neměla vůbec žádný popisek.
 *  · „Končí do 14 dní" přišlo o zaškrtávací čtvereček: skript nastavoval
 *    textContent celého tlačítka a smazal tím i <span class="mcp-v">.
 *    Dva stejné přepínače, jeden s kolečkem a druhý bez.
 *
 * Hlídá se to na následku — na rozměrech a barvách, ne na zápisu v CSS.
 */
{
  const { ctx, p } = await otevri(TELEFON);
  await rozbalHledani(p);
  await p.evaluate(() => { document.getElementById('ms-filters').open = true; });
  await p.waitForTimeout(600);
  const v = await p.evaluate(() => {
    const ov = document.querySelector('.map-controls');
    if (!ov) return null;
    const deti = [...ov.children].filter((e) => e.getBoundingClientRect().height > 2);
    /* VIZUÁLNÍ mezera, ne mezera mezi rámečky: oddělovač si vzduch
       přidává odsazením UVNITŘ bloku, takže rozdíl bottom→top by zůstal
       stejný, i kdyby vzduchu přibylo. */
    const obsah = (e) => {
      let t = Infinity, d = -Infinity;
      e.querySelectorAll('*').forEach((x) => {
        const r = x.getBoundingClientRect();
        if (r.height < 2 || r.width < 2) return;
        t = Math.min(t, r.top); d = Math.max(d, r.bottom);
      });
      const r = e.getBoundingClientRect();
      return { t: isFinite(t) ? t : r.top, d: isFinite(d) ? d : r.bottom };
    };
    const mezery = [];
    for (let i = 1; i < deti.length; i++) mezery.push(Math.round(obsah(deti[i]).t - obsah(deti[i - 1]).d));
    const rada = document.querySelector('#mc-druhy');
    const uvnitr = rada ? Math.round(parseFloat(getComputedStyle(rada).gap) || 0) : 0;
    const sirka = Math.round(ov.getBoundingClientRect().width);
    /* MRTVÉ MÍSTO SE MĚŘÍ V OBALU, KDE PRVEK OPRAVDU BYDLÍ. Do 10. 11.
       byly filtry i řádek akcí dětmi jednoho panelu `.map-controls`,
       takže se obojí dalo poměřit jeho šířkou. Dnes má cena a výměra
       svůj panel (skupina „Cena a výměra") a řádek akcí stojí pod celým
       řádkem otvíračů — dotaz uvnitř `.map-controls` by je nenašel
       a vracel `null`, čímž by kontrola měřila prázdno. */
    const prazdnoVpravo = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const obal = e.closest('.mf-panel') || e.closest('#ms-filters .map-controls')
        || e.closest('.map-controls-panel');
      if (!obal) return null;
      const ro = obal.getBoundingClientRect();
      const pravyOkraj = ro.right - parseFloat(getComputedStyle(obal).paddingRight);
      return Math.round(pravyOkraj - e.getBoundingClientRect().right);
    };
    const cap = ov.querySelector('.mc-cap');
    /* Skupina je pojmenovaná i tehdy, když název nesou její prvky samy:
       souhrny mají „CENA" a „VÝMĚRA" přímo v tlačítku (.mcs-k), a to
       týmž stylem jako .mc-cap. Dát nad ně ještě společné návěští by
       znamenalo napsat totéž dvakrát. Řádek akcí název nepotřebuje —
       „Zobrazit N pozemků" je sám o sobě věta. */
    const bezPopisku = deti.filter((e) => !e.querySelector('.mc-cap')
      && !e.querySelector('.mcs-k')
      && !e.classList.contains('mcf-akce')).map((e) => String(e.className).split(' ')[0]);
    const prepinace = [...ov.querySelectorAll('.mc-prep')].map((e) => ({
      text: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20),
      ctverecek: (() => { const q = e.querySelector('.mcp-v'); if (!q) return false;
        const r = q.getBoundingClientRect(); return r.width > 4 && r.height > 4; })(),
    }));
    return { mezery, uvnitr, sirka, bezPopisku, prepinace,
      capBarva: cap ? getComputedStyle(cap).color : null,
      capVaha: cap ? Number(getComputedStyle(cap).fontWeight) : null,
      capVelikost: cap ? parseFloat(getComputedStyle(cap).fontSize) : null,
      textBarva: getComputedStyle(ov).color,
      textVaha: Number(getComputedStyle(ov).fontWeight),
      textVelikost: parseFloat(getComputedStyle(ov).fontSize),
      prazdnoUSouhrnu: prazdnoVpravo('.mc-hodnoty'),
      prazdnoUAkci: prazdnoVpravo('.mcf-akce') };
  });
  pravda('panel filtrů se dá změřit', !!v, '.map-controls se nenašlo');
  if (v) {
    /* Pojistky, aby kontroly níž nemohly projít naprázdno. */
    /* KOLIK SKUPIN JE POTŘEBA. Rytmus se dá poměřit už u dvou skupin
       (jedna mezera mezi nimi). Dřív se tu žádaly čtyři, protože v tom
       jediném panelu byly všechny filtry naráz; od 10. 11. je každá
       pojmenovaná skupina ve svém panelu a v „Dalších filtrech" zbyly
       dvě podskupiny — co uvádí inzerát a příležitosti. Pořád je to
       MÍSTO, kde dvě skupiny stojí pod sebou, a právě tam vada vznikla. */
    pravda(`panel má víc skupin pod sebou (${v.mezery.length + 1})`, v.mezery.length >= 1,
      'skupin je málo — rytmus se nedá měřit');
    pravda(`pilulky uvnitř řady mají mezeru (${v.uvnitr} px)`, v.uvnitr > 0,
      'gap řady je 0 — poměr níž by se nedal spočítat');
    /* RYTMUS. Mezera mezi skupinami musí být zřetelně větší než mezera
       uvnitř skupiny, jinak splynou v jednu zeď. Dvojnásobek je mez, pod
       kterou to vypadalo „slitě" (naměřeno 11:6 = 1,8). */
    const nejmensi = Math.min.apply(null, v.mezery);
    pravda(`skupiny jsou od sebe dál než pilulky uvnitř nich (nejmenší ${nejmensi} px proti ${v.uvnitr} px)`,
      nejmensi >= v.uvnitr * 2, `poměr ${(nejmensi / v.uvnitr).toFixed(1)} — skupiny splývají`);
    /* NÁVĚŠTÍ SKUPINY se musí lišit od běžného textu, jinak je to jen
       další řádek. */
    pravda('popisek skupiny není stejný jako běžný text', v.capBarva !== v.textBarva,
      `popisek i text mají ${v.capBarva}`);
    /* VERZÁLKY TU STÁLY DO 24. 12. a zkouška je vyžadovala. Pak šly
       z celého webu pryč — „CENA (KČ)“ a „VÝMĚRA (M²)“ je chybný zápis
       jednotky a přepisování textu velkými písmeny webu ubíralo na klidu.
       Návěští se tedy od běžného textu neliší verzálkami, ale tím, čím
       se liší teď: menší stupeň a vyšší váha (a barva, kterou měří
       kontrola nad tímhle řádkem). To, co se hlídá, zůstává: není to
       jen další řádek textu. */
    pravda(`a liší se i sazbou (${v.capVelikost} px / ${v.capVaha} proti ${v.textVelikost} px / ${v.textVaha})`,
      v.capVelikost < v.textVelikost && v.capVaha >= v.textVaha,
      'návěští skupiny má totéž písmo jako běžný text');
    pravda('každá skupina v panelu má svůj název', v.bezPopisku.length === 0,
      `bez popisku: ${v.bezPopisku.join(', ')}`);
    /* MRTVÉ MÍSTO. Souhrny i hlavní tlačítko se držely v jednom sloupci
       mřížky a vedle nich zůstávalo prázdno. */
    pravda(`cena a výměra jdou přes celou šířku (vpravo zbývá ${v.prazdnoUSouhrnu} px)`,
      v.prazdnoUSouhrnu !== null && v.prazdnoUSouhrnu < 24,
      `vpravo od nich leží ${v.prazdnoUSouhrnu} px prázdna z ${v.sirka} px`);
    pravda(`a hlavní tlačítko taky (vpravo zbývá ${v.prazdnoUAkci} px)`,
      v.prazdnoUAkci !== null && v.prazdnoUAkci < 24,
      `vpravo od něj leží ${v.prazdnoUAkci} px prázdna z ${v.sirka} px`);
    /* ZAŠKRTÁVÁTKO U OBOU PŘEPÍNAČŮ. */
    pravda(`přepínače se v panelu našly (${v.prepinace.length})`, v.prepinace.length >= 2,
      'kontrola níž by nic neměřila');
    const bezCtverecku = v.prepinace.filter((x) => !x.ctverecek).map((x) => x.text);
    pravda('a každý má svůj zaškrtávací čtvereček', bezCtverecku.length === 0,
      `bez čtverečku: ${bezCtverecku.join(', ')}`);
  }
  await ctx.close();
}

/* --- 7) Našeptávač a klávesnice ----------------------------------
 *
 * Dvě vady, které nahlásil člověk z iPhonu:
 *
 *   a) Seznam návrhů se schoval pod klávesnici. Jeho výška se v CSS
 *      počítala z min(46vh,320px), jenže vh je LAYOUTOVÝ viewport — ten
 *      se vyjetím klávesnice nezmenší. Na 390×844 se tedy seznam měřil
 *      proti 844 px, i když nad klávesnicí bylo vidět něco přes 400.
 *   b) Jedno písmeno vedle a našeptávač zml…kl — při nula shodách se
 *      prostě zavřel, takže člověk nevěděl, jestli tu obec nemáme, nebo
 *      jestli má překlep. Oprava (HL.mysleliJste) se používala teprve
 *      v hlášce pod výpisem, tedy až když už bylo pozdě.
 *
 * BEZHLAVÝ PROHLÍŽEČ ŽÁDNOU KLÁVESNICI NEVYSUNE, takže visualViewport
 * se podstrčí: falešný objekt se stejným rozhraním (height, offsetTop,
 * událost resize), jehož výšku zkouška řídí. Co se tím NEDOKAZUJE: že
 * prohlížeč na telefonu visualViewport při vyjetí klávesnice opravdu
 * zmenší (to je vlastnost platformy, nikoli tohoto webu). Co se tím
 * dokazuje: že se web podle naměřené volné výšky zařídí — až do
 * posledního pixelu, včetně odsunu seznamu (offsetTop).
 */
{
  const PODSTRC = () => {
    const et = new EventTarget();
    const vv = {
      get width() { return 390; },
      get height() { return window.__vvH === undefined ? window.innerHeight : window.__vvH; },
      get offsetTop() { return window.__vvT || 0; },
      get offsetLeft() { return 0; },
      get pageTop() { return 0; }, get pageLeft() { return 0; }, get scale() { return 1; },
      addEventListener: et.addEventListener.bind(et),
      removeEventListener: et.removeEventListener.bind(et),
      dispatchEvent: et.dispatchEvent.bind(et),
    };
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    window.__klavesnice = (h, t) => {
      window.__vvH = h; window.__vvT = t || 0;
      vv.dispatchEvent(new Event('resize'));
    };
  };
  const { ctx: k, p: q } = await otevri(TELEFON, PODSTRC);
  await rozbalHledani(q);
  const kPole = q.locator('#map-search');
  const kSeznam = q.locator('#map-search-navrhy');

  const podstrceno = await q.evaluate(() => typeof window.__klavesnice === 'function');
  pravda('falešný visualViewport se do stránky dostal',
    podstrceno, 'bez něj by celá sekce neměřila nic');

  /* Změří seznam proti dolní hraně toho, co je po vyjetí klávesnice
     vidět. Při tom si odloží i stav, ve kterém by byl seznam BEZ opravy
     (tedy jen podle CSS) — aby šlo říct, jestli se vůbec měří vada. */
  const zmer = () => q.evaluate(() => {
    const n = document.getElementById('map-search-navrhy');
    const o = document.querySelector('.msn-oprava');
    const dno = window.visualViewport.offsetTop + window.visualViewport.height;
    const li = [...n.querySelectorAll('li')];
    const nb = n.getBoundingClientRect();
    const po = { presah: Math.round(Math.max(0, nb.bottom - dno)), vyska: Math.round(nb.height) };
    const dovnitr = n.scrollHeight > n.clientHeight + 1;
    const ulozeno = n.style.maxHeight;
    n.style.maxHeight = '';          // jak by to vypadalo jen podle CSS
    const sb = n.getBoundingClientRect();
    const pred = { presah: Math.round(Math.max(0, sb.bottom - dno)), vyska: Math.round(sb.height) };
    n.style.maxHeight = ulozeno;
    /* Kolik obsahu v seznamu je a kolik se ho vejde — bez toho se
       nedá rozhodnout, jestli „zkrácený" seznam opravdu něco ukrajuje. */
    const vejdeSe = n.scrollHeight <= n.clientHeight + 1;
    return { po, pred, dovnitr, vejdeSe, polozek: li.length, skryty: n.hidden,
      top: Math.round(nb.top), dno: Math.round(dno), maxh: ulozeno,
      oprava: o && !o.hidden ? o.textContent.trim() : null,
      opravaDno: o && !o.hidden ? Math.round(o.getBoundingClientRect().bottom) : null,
      jmena: li.map((x) => x.querySelector('.msn-jmeno').textContent) };
  });
  const napis = async (text, h, t) => {
    await kPole.click();
    await kPole.fill('');
    await q.evaluate(([a, b]) => window.__klavesnice(a, b), [h, t || 0]);
    /* POLE SE POSTAVÍ TAM, KDE STOJÍ, KDYŽ ČLOVĚK HLEDÁ.
       Oddíl měří jedinou věc: že se seznam vejde nad klávesnici. K tomu
       potřebuje pole v ustálené poloze — jinak se měří rozvržení
       stránky, ne našeptávač. Dřív pole leželo 115 px od horní hrany
       samo od sebe; od chvíle, co je nad hledáním rozcestník, leží na
       312 a při volné výšce 300 px by bylo celé POD klávesnicí. V tom
       stavu se seznam nemá kam vejít (je přilepený k poli) a v
       prohlížeči nenastane, protože ten si zaostřené pole přiroluje.
       Stránka se proto posune na týchž 115 px — a kontroly níž měří
       zase našeptávač. */
    await q.evaluate(() => {
      const r = document.getElementById('map-search').getBoundingClientRect();
      scrollBy(0, Math.round(r.top - 115));
    });
    await kPole.fill(text);
    await q.waitForTimeout(450);
    return zmer();
  };

  // a) Seznam se vešel nad klávesnici
  const plno = await napis(HODNE, 844, 0);
  pravda(`našeptávač nabízí na „${HODNE}" dost řádků, aby se mělo co schovat (${plno.polozek})`,
    plno.polozek >= 4, 'při dvou řádcích by kontroly níž procházely naprázdno');
  pravda(`bez klávesnice zůstává strop 320 px jako v CSS (${plno.maxh || 'nic nenastaveno'})`,
    parseInt(plno.maxh, 10) > 0 && parseInt(plno.maxh, 10) <= 320,
    plno.maxh ? `nastaveno ${plno.maxh}` : 'výška se vůbec neměří, seznam se řídí jen CSS');

  let merilosePred = 0;
  for (const volno of [440, 414, 380, 300]) {
    const r = await napis(HODNE, volno, 0);
    if (r.pred.presah > 0) merilosePred++;
    pravda(`při volné výšce ${volno} px seznam nepřelézá pod klávesnici`,
      r.po.presah === 0,
      `seznam y ${r.top}–${r.top + r.po.vyska}, vidět je po ${r.dno} → přesáhá ${r.po.presah} px`);
    if (r.po.vyska < r.pred.vyska) {
      /* ZKRÁCENÝ NEZNAMENÁ UŘÍZNUTÝ. Strop výšky se počítá z místa nad
         klávesnicí, takže seznam může po zkrácení pořád ukazovat
         všechny návrhy — a pak není co posouvat. Naměřeno 30. 10. při
         volné výšce 414 px: strop 273 px, seznam podle CSS 274 px,
         tedy o PIXEL víc, a po zkrácení se do boxu vejde celý obsah
         (scrollHeight = clientHeight). Žádá se proto to, oč tu jde:
         buď se vejde celý, nebo se v něm dá rolovat. (Do té doby
         stálo „zkrátil se → musí jít rolovat" a po zvýšení lišty
         o 9 px to padlo přesně na tomhle jednom pixelu.) */
      pravda(`a zkrácený seznam se dá posouvat (${volno} px)`, r.dovnitr || r.vejdeSe,
        'je uříznutý a nejde v něm rolovat — spodní návrhy by byly nedostupné');
    }
  }
  /* POJISTKA PROTI PROCHÁZENÍ NAPRÁZDNO. Kdyby se seznam jednou zkrátil
     (méně návrhů, nižší řádky), vešel by se i bez opravy a kontroly
     výš by potvrzovaly něco, co se nemůže pokazit. */
  pravda(`CSS samo by seznam pod klávesnici schovalo (${merilosePred} ze 4 výšek)`,
    merilosePred >= 2, 'ani v jedné výšce by CSS nepřesahovalo — sekce neměří vadu');

  /* ODSUN SE TAKY POČÍTÁ. Když prohlížeč stránku při zaostření posune,
     visualViewport má nenulový offsetTop a volného místa je o něj víc.
     Bez něj by se seznam řezal zbytečně krátký. */
  const bezOdsunu = await napis(HODNE, 300, 0);
  const sOdsunem = await napis(HODNE, 300, 90);
  pravda(`posun stránky se do volné výšky započítá (${bezOdsunu.po.vyska} → ${sOdsunem.po.vyska} px)`,
    sOdsunem.po.vyska > bezOdsunu.po.vyska,
    'offsetTop se nebere v potaz — seznam zůstává krátký, i když je místo');
  pravda('a přitom pod klávesnici nepřelézá ani tak', sOdsunem.po.presah === 0,
    `přesáhá ${sOdsunem.po.presah} px`);

  // b) Překlep: návrhy zůstanou a je vidět, co se hledalo
  const PREKLEP = preklep.charAt(0).toUpperCase() + preklep.slice(1);
  const op = await napis(PREKLEP, 414, 0);
  const ukazal = pravda(`překlep „${PREKLEP}" našeptávač nezavře`,
    !op.skryty && op.polozek > 0,
    `skrytý: ${op.skryty}, položek: ${op.polozek} — člověk se nedozví, že má překlep`);
  pravda('a nad návrhy stojí „Mysleli jste…"', !!op.oprava && /Mysleli jste/i.test(op.oprava || ''),
    String(op.oprava));
  pravda('oprava jmenuje správnou obec', !!op.oprava && norm(op.oprava).indexOf(norm(OBEC)) >= 0,
    String(op.oprava));
  pravda('a v hlášce je napsané to, co člověk opravdu napsal (ne počítačová podoba)',
    !!op.oprava && op.oprava.indexOf(PREKLEP) >= 0,
    `čekalo se „${PREKLEP}" v „${op.oprava}"`);
  if (ukazal) {
    pravda('a nabídnuté názvy už patří k opravenému slovu',
      op.jmena.some((j) => norm(j).indexOf(norm(OBEC)) >= 0), op.jmena.join(' | '));
    pravda('hláška seznam nepřekrývá', op.opravaDno !== null && op.opravaDno <= op.top,
      `hláška končí na y ${op.opravaDno}, seznam začíná na y ${op.top}`);
    /* HLÁŠKA LEŽÍ MIMO <ul>. Uvnitř by to byla položka listboxu, která
       se nedá vybrat — a hlavně by posunula indexy: označování jede přes
       children, takže by šipka dolů svítila na jiný návrh, než který by
       se pak Enterem vybral. */
    const vUl = await q.evaluate(() => {
      const n = document.getElementById('map-search-navrhy');
      return { cizi: n.children.length - n.querySelectorAll('li[role="option"]').length,
        rozbaleno: document.getElementById('map-search').getAttribute('aria-expanded') };
    });
    pravda('v seznamu nejsou jiné prvky než nabízené položky', vUl.cizi === 0,
      `navíc prvků: ${vUl.cizi}`);
    pravda('a pole hlásí rozbalenou nabídku', vUl.rozbaleno === 'true', String(vUl.rozbaleno));
    await q.keyboard.press('ArrowDown');
    await q.waitForTimeout(150);
    const prvniJmeno = op.jmena[0];
    await q.keyboard.press('Enter');
    await q.waitForTimeout(400);
    const napsano = await kPole.inputValue();
    pravda('šipka dolů a Enter vybere právě první návrh',
      norm(napsano).indexOf(norm(prvniJmeno)) >= 0,
      `první návrh byl „${prvniJmeno}", v poli je „${napsano}"`);
  }

  /* AŤ to není ochotné až k lži: na co oprava není, u toho se nic
     nevymýšlí a nabídka se zavře. */
  const nesmysl = await napis('qwxzj', 414, 0);
  pravda('na smyšlené slovo si našeptávač nic nevymyslí',
    nesmysl.skryty || nesmysl.polozek === 0,
    `nabízí ${nesmysl.polozek}: ${nesmysl.jmena.join(' | ')}`);

  await k.close();
}

await ctx.close();
await prohlizec.close();
console.log('\nNašeptávač obcí, oprava překlepu a výběr ceny/výměry');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  /* KAŽDÁ SPADLÁ KONTROLA DOSTANE SVOU ANOTACI. Shrnutí „1 kontrol
     neprošlo" je v CI k ničemu: anotace u běhu nese jen tuhle větu a
     nepojmenuje, CO spadlo. Celý výpis je sice v logu kroku, jenže ten
     se z prostředí, kde pracuju, stahovat nedá (GitHub ho podává z jiného
     serveru). Tahle zkouška padá v CI dvanáct běhů z posledních třinácti,
     zatímco lokálně prochází 117 ze 117 — a bez jména kontroly se to
     hádat nedá. */
  for (const z of zpravy.filter((x) => x.indexOf('✕') >= 0).slice(0, 12)) {
    console.log('::error::Našeptávač: ' + z.replace(/\s+/g, ' ').replace(/^ *✕ */, '').trim());
  }
  console.log('::error::Našeptávač: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
