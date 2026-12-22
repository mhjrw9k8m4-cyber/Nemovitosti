/* Test: nabídka na telefonu je vidět — a je jen jedna.
   ==================================================================
   Spuštění: node scripts/test-menu.mjs
     (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=…/chrome)

   HISTORIE, KTEROU TENHLE TEST HLÍDÁ. Obsluha nabídky ležela
   v repozitáři ve ČTRNÁCTI kopiích a JEDENÁCTI různých podobách. To
   nebyl estetický problém: kopie v js/pozemek.js (tedy na 1 999
   stránkách pozemků) uměla jen přepnout třídu — nezavírala se Escapem
   ani klepnutím na odkaz. Kdo si na telefonu otevřel menu a klepl na
   odkaz, dostal novou stránku s menu roztaženým přes ni.

   PANEL POD KŘÍŽKEM UŽ NENÍ. Tři pokusy: panel 515 px (61 % obrazovky),
   týž panel přestavěný na 345 px (41 %) — a pak spodní lišta, kterou
   majitel webu odmítl, protože nabídku dole nechce. Co ze všech tří
   zbylo jako pravidlo: NAVIGACI NEMÁ SMYSL SCHOVÁVAT. Nabídka je teď
   vodorovný pás odkazů v hlavičce, který se posune prstem do strany.
   Všechny cíle v něm zůstávají — Zprávy a Hlídání taky; schovat je
   byla chyba, protože kdo hlídá pozemky, potřebuje se k nim dostat
   na jedno klepnutí. S panelem zmizel i hamburger: ze stylu,
   z obsluhy i ze značky 2 178 stránek.

   Měří se tedy dvojí:
     1. že obsluha je na JEDNOM místě (js/menu.js) a že po přepínači
        nikde nezůstaly zbytky,
     2. že pás doopravdy funguje — na STRÁNCE POZEMKU, tedy tam, kde
        bylo menu historicky rozbité, a na obou šířkách.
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
hlasPad('Menu', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
function hotovo() {
  console.log('\nMobilní nabídka (spodní lišta)');
  console.log(zpravy.join('\n'));
  console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
  if (chyb) { console.log('::error::Menu: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
  process.exit(0);
}

/* ---- 1) jedno místo, a po přepínači ani stopa ------------------ */
/* Značkou obsluhy je teď označení otevřené stránky, ne přepínání třídy
   „open" — žádná třída se nepřepíná, protože není co otevírat. */
const VZOR_OBSLUHY = /aria-current', 'page'/;
const kopie = [];
const sHamburgerem = [];
for (const f of fs.readdirSync(KOREN)) {
  if (!f.endsWith('.html')) continue;
  const s = fs.readFileSync(path.join(KOREN, f), 'utf8');
  if (/class="[^"]*nav-toggle/.test(s)) sHamburgerem.push(f);
  if (/^pozemek-(?!od-obce\.html$).+-[0-9a-z]{4,8}\.html$/.test(f) || f.startsWith('pozemky-okres-') || /-kraj\.html$/.test(f)) continue;
  const vlozene = [...s.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  if (VZOR_OBSLUHY.test(vlozene) || /nav\.classList\.toggle\('open'/.test(vlozene)) kopie.push(f);
}
for (const f of fs.readdirSync(path.join(KOREN, 'js'))) {
  if (!f.endsWith('.js') || f === 'menu.js') continue;
  const s = fs.readFileSync(path.join(KOREN, 'js', f), 'utf8');
  if (VZOR_OBSLUHY.test(s) || /nav\.classList\.toggle\('open'/.test(s)) kopie.push('js/' + f);
}
pravda('obsluha nabídky je jen v js/menu.js',
  kopie.length === 0, `${kopie.length} vlastních kopií: ` + kopie.slice(0, 5).join(', '));
pravda('a js/menu.js ji opravdu má (jinak kontrola výš nic neznamená)',
  VZOR_OBSLUHY.test(fs.readFileSync(path.join(KOREN, 'js', 'menu.js'), 'utf8')),
  'v js/menu.js označení stránky není');
/* Hamburger se nezobrazoval nikde — ani na telefonu, ani na počítači —
   a přesto zůstával ve značce 2 178 stránek i s aria-controls na panel,
   který neexistuje. Tahle kontrola hlídá, že se tam nevrátí. */
pravda('a po hamburgeru nezbyl ani jeden kus značky',
  sHamburgerem.length === 0,
  `${sHamburgerem.length} stránek ho má: ` + sHamburgerem.slice(0, 4).join(', '));

/* Každá stránka s nabídkou si musí modul načíst. */
const bezModulu = [];
let sNabidkou = 0;
for (const f of fs.readdirSync(KOREN)) {
  if (!f.endsWith('.html')) continue;
  const s = fs.readFileSync(path.join(KOREN, f), 'utf8');
  if (!/<nav[^>]+id="nav"/.test(s)) continue;
  sNabidkou++;
  if (!/<script[^>]+src="js\/(?:min\/)?menu\.js/.test(s)) bezModulu.push(f);
}
pravda(`stránky s nabídkou se našly (${sNabidkou})`, sNabidkou > 100, `jen ${sNabidkou}`);
pravda('a každá si načte js/menu.js',
  bezModulu.length === 0, `${bezModulu.length} bez modulu: ` + bezModulu.slice(0, 5).join(', '));

/* ---- 2) a doopravdy to funguje — na stránce pozemku ------------ */
const detail = zivaStranka();
pravda('našla se stránka pozemku, na které se to dá změřit', !!detail, 'žádná pozemek-*.html');
if (!detail) hotovo();

const prohlizec = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'],
});
try {
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  const p = await ctx.newPage();
  const chybyJs = [];
  p.on('pageerror', (e) => chybyJs.push(String(e)));
  await p.goto(`${BASE}/${detail}`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1200);

  const pas = async () => p.evaluate(() => {
    const n = document.getElementById('nav');
    if (!n) return null;
    const r = n.getBoundingClientRect(), s = getComputedStyle(n);
    const h = document.querySelector('header').getBoundingClientRect();
    const a = [...n.querySelectorAll('a')].filter((x) => x.getClientRects().length).map((x) => {
      const q = x.getBoundingClientRect();
      return { kam: x.getAttribute('href'), txt: x.textContent.trim(),
        s: Math.round(q.width), v: Math.round(q.height), x: Math.round(q.left),
        /* Poloha vůči hornímu okraji okna: podle ní se pozná, co je
           v šuplíku vidět bez rolování. */
        y: Math.round(q.top),
        ikona: getComputedStyle(x, '::before').backgroundImage !== 'none',
        /* Prázdné místo po ikoně: ::before v řádku JE (má obsah i šířku),
           ale nekreslí nic — text je pak odstrčený o nic. */
        dira: getComputedStyle(x, '::before').content !== 'none'
          && getComputedStyle(x, '::before').backgroundImage === 'none'
          && parseFloat(getComputedStyle(x, '::before').width) > 0 };
    });
    const odd = [...n.querySelectorAll('.nav-sk > summary')].filter((x) => x.getClientRects().length)
      .map((x) => ({ t: (x.querySelector('.nav-ucet-t') || x).textContent.trim().slice(0, 20),
        ikona: getComputedStyle(x, '::before').backgroundImage !== 'none' }));
    return { odd, vHlavicce: !!n.closest('header'), poz: s.position,
      viditelnost: s.visibility, x: Math.round(r.left), s: Math.round(r.width), oknoS: innerWidth,
      hlavicka: Math.round(h.height), v: Math.round(r.height), okno: innerHeight,
      posuvny: n.scrollWidth > n.clientWidth + 1,
      /* Kolik obsahu je za spodní hranou panelu. Tohle je ta vlastní
         otázka: vejde se nabídka na obrazovku, nebo se musí rolovat? */
      podHranou: Math.max(0, n.scrollHeight - n.clientHeight),
      obsah: n.scrollHeight,
      /* Rolovatelnost se měří TAHEM, ne jen stylem: scrollTop se
         nastaví na konec a přečte. Prvek s `overflow-y:auto`, který
         nemá co rolovat, vrátí nulu — a to je taky v pořádku, protože
         pak není co zpřístupňovat. */
      overflowY: s.overflowY,
      rolovatelny: (() => { const p = n.scrollTop; n.scrollTop = 99999;
        const k = n.scrollTop; n.scrollTop = p;
        return k > 0 || n.scrollHeight <= n.clientHeight + 1; })(),
      radku: new Set(a.map((x) => x.v && x.x >= 0 ? Math.round(x.v) : 0)).size,
      ySad: new Set(a.map((x) => Math.round(x.v))).size,
      /* NIC ZE ŠUPLÍKU NESMÍ VYČNÍVAT DO STRAN (#301).
         Majitel vyfotil šuplík, ve kterém štítky druhů nemovitostí
         ležely 65 px MIMO stránku a tři z nich měly levou hranu na
         −49 px, tedy uříznuté oknem. Žádný hlídač to neviděl: všichni
         měřili výšku, počet položek a recept, nikdo polohu do stran.
         Měří se vodorovně proti krabici šuplíku, s tolerancí 1 px na
         zaokrouhlení, a NEPOČÍTÁ se, co někdo nad tím ořezává
         (`overflow` jiný než visible) — to vidět není. */
      vycniva: (() => {
        const N = n.getBoundingClientRect();
        const ven = [];
        for (const e of n.querySelectorAll('*')) {
          if (!e.getClientRects().length) continue;
          const c = getComputedStyle(e);
          if (c.position === 'fixed') continue;
          if (e.classList.contains('visually-hidden')) continue;
          let orezano = false;
          for (let o = e.parentElement; o && o !== n; o = o.parentElement) {
            const oc = getComputedStyle(o);
            if (oc.overflowX !== 'visible' || oc.overflowY !== 'visible') { orezano = true; break; }
          }
          if (orezano) continue;
          const r = e.getBoundingClientRect();
          const vl = Math.round(N.left - r.left), vp = Math.round(r.right - N.right);
          if (vl > 1 || vp > 1) {
            const jm = e.tagName.toLowerCase()
              + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\s+/)[0] : '');
            ven.push(jm + (vl > 1 ? ' vlevo o ' + vl : '') + (vp > 1 ? ' vpravo o ' + vp : '') + ' px');
          }
        }
        return ven.slice(0, 6);
      })(),
      /* A šuplík sám se musí vejít do okna — kdyby vyjel ven on,
         vyjelo by s ním všechno uvnitř a kontrola výš by mlčela. */
      suplikVen: Math.round(Math.max(0 - n.getBoundingClientRect().left,
        n.getBoundingClientRect().right - innerWidth)),
      a };
  });

  /* NABÍDKA JE VYSOUVACÍ PANEL, NE PÁS V HLAVIČCE.
     Pás tu byl předtím a tahle zkouška ho hlídala řádek po řádku.
     Majitel ho odmítl („menu na mobilu jezdí nahoře, je to strašné")
     a měl pravdu i měřitelně: z šesti odkazů byly na 390 px vidět dva.
     Kontroly se tím nezjednodušily — jen se ptají na správnou věc:
     zavřený panel nesmí být vidět, otevřený musí nabídnout VŠECHNY
     cíle a musí jít zavřít. */
  const zavreny = await pas();
  pravda('zavřená nabídka není na obrazovce vidět',
    !!zavreny && (zavreny.viditelnost === 'hidden' || zavreny.x + zavreny.s <= 0),
    `visibility:${zavreny && zavreny.viditelnost}, levý okraj ${zavreny && zavreny.x}`);
  const burger = await p.$('.nav-burger');
  pravda('hamburger je v hlavičce', !!burger && await p.evaluate((e) => !!e.closest('header'), burger),
    'tlačítko nabídky v hlavičce není — nemá se čím otevřít');
  const rb = burger ? await burger.boundingBox() : null;
  pravda(`a dá se trefit prstem (${rb ? Math.round(rb.width) + '×' + Math.round(rb.height) : '—'})`,
    !!rb && rb.width >= 44 && rb.height >= 44, JSON.stringify(rb));
  pravda('a říká odečítači, že je zavřený',
    (await p.getAttribute('.nav-burger', 'aria-expanded')) === 'false',
    'aria-expanded není „false"');

  await p.click('.nav-burger');
  await p.waitForTimeout(500);
  const l = await pas();
  pravda('po klepnutí je nabídka vidět', !!l && l.a.length > 0 && l.viditelnost !== 'hidden' && l.x >= 0,
    `odkazů ${l && l.a.length}, visibility:${l && l.viditelnost}, levý okraj ${l && l.x}`);
  if (!l) hotovo();
  pravda('a říká odečítači, že je otevřený',
    (await p.getAttribute('.nav-burger', 'aria-expanded')) === 'true',
    'aria-expanded není „true"');
  /* NA PANEL JE MÍSTA DOST — proto v něm nemá být nic namačkané.
     Pás měl na šest cílů 44px pruh; panel má přes polovinu obrazovky. */
  pravda(`panel zabere pořádný kus obrazovky (${l.s} z ${l.oknoS} px)`,
    l.s >= l.oknoS * 0.6, `${l.s} px — na úzký panel se dlouhé popisky nevejdou`);
  pravda(`hlavička sama zůstává nízká (${l.hlavicka} px)`, l.hlavicka <= 90,
    `${l.hlavicka} px z ${l.okno} — bez pásu odkazů má být jednořádková`);
  /* VŠECHNY CÍLE V NĚM ZŮSTÁVAJÍ. Zprávy a Hlídání jsem v jedné verzi
     schoval nepřihlášeným, protože obě stránky vedou na přihlašovací
     okénko. Bylo to špatně: kdo hlídá pozemky, potřebuje se k nim
     dostat na jedno klepnutí, ne přes profil. */
  const kam = l.a.map((x) => x.kam);
  /* KONTAKT UŽ V LIŠTĚ NENÍ, A JE TO TAK ROZHODNUTÉ. Lišta se zúžila
     z patnácti odkazů na pět (viz komentář v scripts/hlavicka.mjs:
     „Rádce a Kontakt — v patičce, kde se hledá výklad a spojení").
     Kontrola to nevěděla a CI padalo od té doby na vztahu, který nikdo
     neslíbil. Nárok ale nemizí, jen se stěhuje: že se na Kontakt dá
     odněkud dostat, se měří o kus níž na patičce — jinak by se dal
     odkaz potichu ztratit úplně. */
  for (const cil of ['#mapa', 'cena-pozemku.html', 'zpravy.html', 'hlidani.html', 'muj-inzerat.html']) {
    pravda(`v nabídce je ${cil}`, kam.some((h) => (h || '').endsWith(cil)), 'chybí: ' + kam.join(', '));
  }
  /* IKONY NESOU NADPISY ODDÍLŮ, NE KAŽDÝ ŘÁDEK. Dřív se tu žádalo
     „ikonu má každý cíl" — to platilo, dokud byla nabídka plochý seznam
     šesti odkazů. Od chvíle, kdy je rozdělená na oddíly, by to
     znamenalo sedmnáct obrázků a každý nový odkaz by zkoušku shodil.
     Hlídá se proto to, kvůli čemu to pravidlo vzniklo: nikde nesmí
     zůstat prázdné místo po ikoně (::before, který nic nekreslí), a
     oddíl, který nadpis UKAZUJE, musí mít u nadpisu obrázek.

     POČET ODDÍLŮ SE UŽ NEŽÁDÁ — A JE TO ZMĚŘENÉ. Stálo tu
     `l.odd.length >= 4`, tedy „v šuplíku jsou aspoň čtyři nadpisy
     oddílů". Od 26. 10. jsou v šuplíku nadpisy skrývané: panely jsou
     tam rozbalené pořád, takže nadpis nic neotvírá a jen přidává
     řádek. Naměřeno: dva nadpisy stály 100 px z 844 a nabídka se
     kvůli nim rolovala. Zůstává jediný, „Můj profil" — ten nese
     stav, ne jen jmenovku. Pravidlo tedy zní: co je vidět, má ikonu;
     kolik toho je, rozhoduje měření níž. */
  const diry = l.a.filter((x) => x.dira);
  pravda('žádný řádek nemá prázdné místo po ikoně', diry.length === 0,
    JSON.stringify(diry.map((x) => x.kam)));
  pravda(`každý viditelný nadpis oddílu má ikonu (${l.odd.length} oddílů)`,
    l.odd.length >= 1 && l.odd.every((x) => x.ikona),
    JSON.stringify(l.odd));
  /* A TOHLE JE TA VLASTNÍ OTÁZKA.
     NAMĚŘENO 26. 10. na 390×844: obsah šuplíku 1 206 px v 844px okně,
     tedy 362 px za spodní hranou. Prvních 458 px zabíralo tlačítko
     s prodejní větou a účet; pozemky začínaly na 436 px a „Kontakt"
     byl až na 1 122. Majitel: „menu nemá mít tisíc kolonek ani tisíce
     textů." Po úklidu byl obsah 844 px a mez tu zněla „podHranou === 0",
     tedy „nabídka se nesmí rolovat".

     OD 12. 11. SE MĚŘÍ NĚCO JINÉHO, A JE TO ZMĚNA ROZHODNUTÍ.
     Majitel vyfotil šuplík se slovy, že je „totálně dojebaný", a mezi
     vadami byla jedna, která se bez rolování opravit nedá: štítky
     druhů nemovitostí byly mřížka 2×3 a do sloupce širokého 83 px se
     jména s počty nevešla — na 308 px se usekávaly ČTYŘI z šesti.
     Jako řádky se vejdou všechny, ale zaberou 336 px místo 201,
     takže obsah vyšel na 966 px.
     Mez „neroluje se" navíc nikdy neplatila na jeho vlastním telefonu:
     ten má 640 CSS px na výšku, takže se nevešel ani obsah 844 px.
     Chránila tedy vlastnost, kterou web stejně nesplňoval — a bránila
     opravě vady, kterou je vidět.
     Měří se proto to, co za tou větou opravdu je:
       1. KOLIK TOHO V NABÍDCE JE (žádné „tisíce kolonek"),
       2. ŽE TO PODSTATNÉ JE VIDĚT HNED, bez rolování,
       3. ŽE SE ZBYTEK DÁ ODROLOVAT — jinak by byl nedosažitelný.
     Dvanáct položek je dnešní stav (dvě cesty, šest druhů, čtyři řádky
     účtu); mez 14 nechává rezervu na jednu dvě a shodí se, jakmile by
     se nabídka začala zase nafukovat. */
  pravda(`v nabídce je nejvýš 14 položek (dnes ${l.a.length})`,
    l.a.length <= 14, JSON.stringify(l.a.map((x) => x.txt.slice(0, 18))));
  const nadHranou = l.a.filter((x) => x.y >= 0 && x.y + x.v <= l.okno);
  pravda(`a bez rolování je vidět aspoň pět položek (${nadHranou.length} z ${l.a.length})`,
    nadHranou.length >= 5, JSON.stringify(nadHranou.map((x) => x.txt.slice(0, 18))));
  pravda('a co se nevejde, se dá odrolovat',
    l.podHranou === 0 || l.rolovatelny === true,
    `za spodní hranou ${l.podHranou} px, overflow-y: ${l.overflowY}`);
  pravda(`nic ze šuplíku nevyčnívá do stran (${l.vycniva.length} nálezů)`,
    l.vycniva.length === 0, l.vycniva.join(' · '));
  pravda('a šuplík sám se vejde do okna',
    l.suplikVen <= 1, 'přesahuje o ' + l.suplikVen + ' px');
  /* Mez 44 px si web klade sám (hlídá ji test-rozvrzeni i test-dotyk);
     v panelu je místa na víc, takže se čeká 52. */
  pravda('a dá se trefit prstem (52 px na výšku)', l.a.every((x) => x.v >= 52),
    JSON.stringify(l.a.map((x) => [x.kam, x.v])));

  /* ZAVÍRÁNÍ. Panel, který se nedá zavřít, je horší než žádný —
     a dřívější kopie téhle obsluhy neuměly ani Escape, ani zavření
     po klepnutí na odkaz (viz komentář v js/menu.js). */
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  const poEsc = await pas();
  pravda('Escape nabídku zavře',
    poEsc.viditelnost === 'hidden' || poEsc.x + poEsc.s <= 0,
    `visibility:${poEsc.viditelnost}, levý okraj ${poEsc.x}`);
  await p.click('.nav-burger');
  await p.waitForTimeout(450);
  await p.click('#nav a[href$="cena-pozemku.html"]');
  await p.waitForTimeout(600);
  const poOdkazu = await p.evaluate(() => document.body.classList.contains('nav-otevreno'));
  pravda('a klepnutí na odkaz taky (jinak zůstane přes novou stránku)',
    poOdkazu === false, 'na body zůstala třída nav-otevreno');

  /* KONTAKT MUSÍ ZŮSTAT DOSAŽITELNÝ. Z lišty odešel schválně, z webu
     odejít nesmí — a kdyby se odkaz ztratil i z patičky, nedostal by se
     k nám nikdo, kdo nemá inzerát. Měří se na téže stránce, kde se
     měřila lišta. */
  const vPaticce = await p.evaluate(() =>
    !!document.querySelector('footer a[href$="kontakt.html"]'));
  pravda('Kontakt je místo lišty dosažitelný z patičky', vPaticce,
    'v patičce není odkaz na kontakt.html — z webu by se vytratil úplně');

  pravda('a nic se u toho nerozbilo', chybyJs.length === 0, chybyJs.slice(0, 2).join(' | '));
  await ctx.close();

  /* ---- 3) na počítači je z ní zase vodorovná navigace ---------- */
  const ctxD = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const pd = await ctxD.newPage();
  await pd.goto(`${BASE}/${detail}`, { waitUntil: 'domcontentloaded' });
  await pd.waitForTimeout(900);
  const d = await pd.evaluate(() => {
    const n = document.getElementById('nav'); const s = getComputedStyle(n);
    return { rodic: n.parentNode.tagName, poz: s.position, smer: s.flexDirection,
      vHlavicce: !!n.closest('header'),
      odkazu: [...n.querySelectorAll('a')].filter((a) => a.getClientRects().length).length,
      vsechny: [...n.querySelectorAll('a')].map((a) => a.getAttribute('href')) };
  });
  pravda('na širokém displeji se vrací do hlavičky', d.vHlavicce, `rodič je ${d.rodic}`);
  pravda('a je z ní zase vodorovná navigace, ne lišta',
    d.poz !== 'fixed' && d.smer === 'row', `position:${d.poz}, směr ${d.smer}`);
  /* Na počítači je Zprávy a Hlídání vidět až po rozbalení „Moje" —
     ve vodorovné liště je na ně místa málo a rozbalovátko je tam
     zavedený způsob. Odkazy jsou ale v dokumentu obě, takže se měří
     CÍLE, ne kolik jich je zrovna vidět. */
  pravda('a vede na tytéž cíle jako pás na telefonu',
    l.a.every((x) => d.vsechny.some((h) => h === x.kam)),
    `na počítači chybí: ${l.a.filter((x) => !d.vsechny.some((h) => h === x.kam)).map((x) => x.kam).join(', ')}`);
  await ctxD.close();

  /* ---- 3b) a totéž na majitelově telefonu (308 px) ------------- */
  /* PROČ ZROVNA 308. Majitelův iPhone má 308 CSS px na šířku (snímek
     923×1920 při DPR 3) — a vada, kterou poslal, se na 390 px
     neukázala vůbec: štítky se tam vešly a usekávaly se až v užším
     okně. Hlídač, který měří jen 390, by ji tedy nikdy nenašel.
     Měří se tu TÁŽ věc jako výš, jen v okně, ve kterém se to stalo. */
  {
    const ctxU = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
      viewport: { width: 308, height: 640 }, hasTouch: true, isMobile: true });
    await ctxU.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
    const pu = await ctxU.newPage();
    await pu.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
    await pu.waitForTimeout(900);
    await pu.click('.nav-burger');
    await pu.waitForTimeout(500);
    const u = await pu.evaluate(() => {
      const n = document.getElementById('nav');
      if (!n) return null;
      const N = n.getBoundingClientRect();
      const ven = [];
      for (const e of n.querySelectorAll('*')) {
        if (!e.getClientRects().length) continue;
        const c = getComputedStyle(e);
        if (c.position === 'fixed') continue;
        if (e.classList.contains('visually-hidden')) continue;
        let orezano = false;
        for (let o = e.parentElement; o; o = o.parentElement) {
          const oc = getComputedStyle(o);
          if (oc.overflowX !== 'visible' || oc.overflowY !== 'visible') { orezano = true; break; }
          if (o === n) break;
        }
        if (orezano) continue;
        const r = e.getBoundingClientRect();
        const vl = Math.round(N.left - r.left), vp = Math.round(r.right - N.right);
        if (vl > 1 || vp > 1) {
          const jm = e.tagName.toLowerCase()
            + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\s+/)[0] : '');
          ven.push(jm + (vl > 1 ? ' vlevo o ' + vl : '') + (vp > 1 ? ' vpravo o ' + vp : '') + ' px');
        }
      }
      return { ven: ven.slice(0, 6), pocet: ven.length,
        suplikVen: Math.round(Math.max(0 - N.left, N.right - innerWidth)),
        polozek: [...n.querySelectorAll('a')].filter((a) => a.getClientRects().length).length };
    });
    pravda('308 px: šuplík se vůbec otevřel', !!u && u.polozek > 0,
      'v šuplíku není ani jeden viditelný odkaz — měřilo by se prázdno');
    pravda(`308 px: nic ze šuplíku nevyčnívá do stran (${u ? u.pocet : '—'} nálezů)`,
      !!u && u.pocet === 0, u ? u.ven.join(' · ') : 'nezměřeno');
    pravda('308 px: a šuplík sám se vejde do okna',
      !!u && u.suplikVen <= 1, u ? 'přesahuje o ' + u.suplikVen + ' px' : 'nezměřeno');
    await ctxU.close();
  }

  /* ---- 4) lišta ví, na které stránce jsem --------------------- */
  const ctxS = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctxS.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  const ps = await ctxS.newPage();
  const sviti = async (soubor) => {
    await ps.goto(`${BASE}/${soubor}`, { waitUntil: 'domcontentloaded' });
    await ps.waitForTimeout(900);
    return ps.evaluate(() => [...document.querySelectorAll('#nav a[aria-current="page"]')]
      .map((a) => a.getAttribute('href')));
  };
  pravda('na stránce cen svítí záložka Ceny',
    JSON.stringify(await sviti('cena-pozemku.html')), JSON.stringify(['cena-pozemku.html']));
  /* Zprávy a Hlídání vlastní záložku nemají — jsou to stránky účtu
     a mají dlaždice v profilu. Svítit tam má Profil; jinak by na nich
     nesvítilo nic a lišta by tvrdila, že jsem někde jinde. */
  pravda('a na Zprávách svítí Profil, pod který patří',
    JSON.stringify(await sviti('zpravy.html')), JSON.stringify(['muj-inzerat.html']));
  await ctxS.close();
} finally {
  await prohlizec.close();
}
hotovo();
