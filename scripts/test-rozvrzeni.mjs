// Test: rozvržení, které se rozpadá jen v určitém rozmezí šířek — a popisky
// stránek pro vyhledávače.
//
// Spuštění: node scripts/test-rozvrzeni.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome)
//
// Čtyři věci, které tu nikdo jiný nehlídá, protože nic nespadne:
//
// 1) HLAVIČKA SE ROZPADALA MEZI 881 A 1040 px. Tlačítko s menu naskakovalo
//    až pod 880, ale plná navigace se na jeden řádek vešla až kolem 1040.
//    V tom pásmu se „Ceny pozemků" a „Můj profil" zalomily na dva řádky
//    a logo se dotklo prvního odkazu, takže v liště stálo „ParcelkaMapa".
//    Žádná stránka přitom nejela do strany, takže to neodhalila ani
//    kontrola přetékání — rozvrh se nerozbil, jen zošklivěl.
//
// 2) PROUŽEK S ŽIVÝMI ÚDAJI VYTÉKAL Z RODIČE. Hlavička je svislý flex, který
//    zarovnává potomky na začátek, takže si proužek bral šířku svého OBSAHU:
//    557 px uvnitř 350px sloupce, tedy 187 px mimo obrazovku. Jeho vlastní
//    posuvník neměl co posouvat a poslední údaj se nedal přečíst.
//
// 3) „NAHORU" SEDĚLO NA OBSAHU. Na mobilu to byla pilulka se jménem přes
//    110 px široká a plavala nad seznamem — přímo na řádku s cenou za metr.
//
// 4) TITULKY DELŠÍ NEŽ VÝPIS GOOGLU. Osmnáct stránek mělo titulek přes
//    65 znaků a osmnáct popisek přes 165 — ve výsledcích z nich zbyl cár.
import { chromium } from 'playwright-core';
import { rozbalHledani } from './rozbal-hledani.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { naSeznam } from './zkouska-pohled.mjs';
/* ČEKÁ SE NA STAV, NE NA HODINKY — viz scripts/zkouska-pripraveno.mjs.
   Tahle zkouška otevírá stránku na 23 místech, některá v cyklu přes
   třináct šířek, takže se pevné čekání po goto platilo desítky krát. */
import { domUtichlo, pripravenoVypis } from './zkouska-pripraveno.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { zivaStranka } from './vzorek-pozemku.mjs';

// Tentýž server jako ostatní testy: servíruje statické soubory na 8310.
const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const KOREN = new URL('..', import.meta.url).pathname;
let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Rozvržení', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

// --- 4) Popisky pro vyhledávače — bez prohlížeče ---------------------
{
  const stranky = readdirSync(KOREN).filter((f) => f.endsWith('.html'));
  const dlouheT = [], dlouheD = [], bezT = [];
  // Stejný titulek na dvou stránkách znamená, že jedna vznikla kopií druhé
  // a titulek se zapomněl přepsat. U vygenerovaných stránek parcel to ale
  // dvě různé parcely stejného druhu, výměry a katastru mít klidně mohou,
  // takže se shoda hledá jen mezi psanými stránkami.
  const titulky = new Map();
  for (const s of stranky) {
    const h = readFileSync(path.join(KOREN, s), 'utf8');
    const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
    if (t && !s.startsWith('pozemek-') && !s.startsWith('pozemky-')) {
      if (!titulky.has(t)) titulky.set(t, []);
      titulky.get(t).push(s);
    }
    const d = (h.match(/<meta\s+name="description"\s+content="([^"]*)"/) || [])[1];
    if (!t) bezT.push(s);
    else if (t.length > 65) dlouheT.push(`${s} (${t.length})`);
    // Popisek nemají stránky, které do vyhledávače nepatří (noindex).
    if (d && d.length > 165) dlouheD.push(`${s} (${d.length})`);
    if (!d && !/noindex/.test(h)) bezT.push(s + ' — bez popisku, a přitom se indexuje');
  }
  pravda('každá stránka má titulek', bezT.length === 0, bezT.join(', '));
  pravda('žádný titulek se ve výpisu Googlu neusekne',
    dlouheT.length === 0, `přes 65 znaků: ${dlouheT.slice(0, 6).join(', ')}${dlouheT.length > 6 ? ` … a dalších ${dlouheT.length - 6}` : ''}`);
  const shodneT = [...titulky.entries()].filter(([, v]) => v.length > 1);
  pravda('žádné dvě psané stránky nemají stejný titulek',
    titulky.size > 20 && shodneT.length === 0,
    titulky.size <= 20
      ? `titulků ke srovnání jen ${titulky.size} — kontrola nic neměřila`
      : shodneT.map(([t, v]) => `„${t}" má ${v.join(' i ')}`).join(' | '));
  pravda('ani žádný popisek', dlouheD.length === 0,
    `přes 165 znaků: ${dlouheD.slice(0, 6).join(', ')}${dlouheD.length > 6 ? ` … a dalších ${dlouheD.length - 6}` : ''}`);
}

const LEAFLET = process.env.PK_LEAFLET_DIR || '';
// --- Bez prohlížeče: co je vidět v samotném HTML ----------------------
{
  const stranky = readdirSync(KOREN).filter((f) => f.endsWith('.html'));

  /* ZÁKAZ PŘIBLIŽOVÁNÍ. Kdo na drobné písmo nevidí, má jedinou možnost:
     roztáhnout stránku prsty. „user-scalable=no" mu ji bere. Skok, kvůli
     kterému to kdysi vzniklo (iOS přiblíží pole s písmem pod 16 px), se
     řeší velikostí písma, ne zákazem. */
  const zakazujiZoom = stranky.filter((f) => {
    const h = readFileSync(path.join(KOREN, f), 'utf8');
    const m = /<meta\s+name="viewport"[^>]*content="([^"]*)"/.exec(h);
    return m && /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?!\d)/.test(m[1]);
  });
  pravda('žádná stránka nezakazuje přiblížení', zakazujiZoom.length === 0,
    zakazujiZoom.join(', '));

  /* SYROVÉ DATUM. „dražba 2026-10-21" je zápis pro stroje. Česky se píše
     21. 10. 2026. */
  const sIso = [];
  for (const f of stranky) {
    const h = readFileSync(path.join(KOREN, f), 'utf8');
    // Jen viditelný text, ne JSON-LD, atributy ani skripty.
    const telo = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
    const m = telo.match(/\b20\d\d-\d\d-\d\d\b/);
    if (m) sIso.push(`${f} („${m[0]}")`);
  }
  pravda('nikde v textu nestojí datum ve tvaru pro stroje', sIso.length === 0,
    sIso.slice(0, 5).join(', '));

  /* ČÍSLA V HTML. Dokud je doplňoval až skript, viděl člověk při načtení
     „1900+" a u krajů pomlčky — a vyhledávač, který skript nespouští,
     viděl totéž. Navíc „1900+" nesedělo s živým počtem. */
  const idx = readFileSync(path.join(KOREN, 'index.html'), 'utf8');
  /* Kontrola „počet pozemků je přímo v HTML" tu byla kvůli uvítacímu
     bloku („1 955 pozemků na jedné mapě"). Ten je pryč — na přání
     majitele webu, protože to bylo číslo, které hned pod ním rozepisovaly
     pilulky. Zůstávají počty u krajů v rozcestníku, a ty se měří dál:
     tam má číslo smysl i pro vyhledávač, který skript nespouští. */
  const pomlcky = [...idx.matchAll(/<span class="kj-c mono" data-kraj="[^"]+">([^<]*)<\/span>/g)]
    .filter((m) => !/\d/.test(m[1]) && !/žádné/.test(m[1]));
  pravda('ani u krajů nejsou místo čísel pomlčky', pomlcky.length === 0,
    `${pomlcky.length} krajů bez čísla`);

  /* SLIB Z ČASTÝCH DOTAZŮ. „U každé lokality vidíte, kdy proběhla poslední
     aktualizace" — musí to být čím podepřít. */
  const slibuje = /kdy proběhla poslední aktualizace/.test(idx);
  if (slibuje) {
    const bezRazitka = ['pozemky-okres-kolin.html', 'pozemky-stredocesky-kraj.html', 'drazby-pozemku-nabidky.html']
      .filter((f) => stranky.includes(f) && !/naposledy zkontrolovány/.test(readFileSync(path.join(KOREN, f), 'utf8')));
    pravda('krajské a okresní stránky říkají, kdy se zdroje kontrolovaly',
      bezRazitka.length === 0, bezRazitka.join(', '));
  }

  /* NÁHLED PRO SDÍLENÍ. Všechny stránky měly tentýž obrázek, takže krajská
     stránka poslaná do zprávy vypadala jako kterákoli jiná — z náhledu
     nebylo poznat, o jaký kraj jde. (Favicon zůstává společný schválně:
     ikona webu je jedna, to není chyba.) */
  {
    const chybi = [], sdilene = [];
    for (const f of stranky) {
      const m = /^pozemky-okres-(.+)\.html$/.exec(f) || /^pozemky-(.+)-kraj\.html$/.exec(f);
      if (!m) continue;
      const h = readFileSync(path.join(KOREN, f), 'utf8');
      const og = (/<meta property="og:image" content="([^"]*)"/.exec(h) || [])[1] || '';
      if (!/\/assets\/og\//.test(og)) { sdilene.push(f); continue; }
      const soubor = og.split('/assets/og/')[1];
      if (!existsSync(path.join(KOREN, 'assets', 'og', soubor))) chybi.push(`${f} → ${soubor}`);
    }
    pravda('krajské a okresní stránky mají vlastní náhled pro sdílení',
      sdilene.length === 0,
      `${sdilene.length} stránek má pořád společný obrázek: ${sdilene.slice(0, 4).join(', ')}`);
    // Odkaz na obrázek, který neexistuje, je horší než obecný obrázek.
    pravda('a každý odkazovaný náhled opravdu existuje', chybi.length === 0, chybi.slice(0, 4).join(', '));
  }

  /* ODKAZ VEN. Musí se poznat, že vede mimo web — i poslechem. */
  const okres = readFileSync(path.join(KOREN, 'pozemky-okres-kolin.html'), 'utf8');
  const zdroje = [...okres.matchAll(/<a class="okr-src"[^>]*>([\s\S]*?)<\/a>/g)];
  pravda('na okresní stránce jsou odkazy na zdroj', zdroje.length > 0);
  if (zdroje.length) {
    pravda('a je u nich poznat, že vedou pryč z webu',
      zdroje.every((m) => /ext-ikona/.test(m[1]) && /visually-hidden/.test(m[1])),
      'odkaz bez značky: ' + (zdroje.find((m) => !/ext-ikona/.test(m[1])) || [])[0]);
  }
}

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const PRAZDNA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Stránka o dané šířce, bez cizích zdrojů. */
async function otevri(soubor, sirka, vyska) {
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: sirka, height: vyska },
    isMobile: sirka < 700, hasTouch: sirka < 700, locale: 'cs-CZ', permissions: [] });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    // Bez Leafletu se skript na hlavní stránce nedostane až k proužku
    // s údaji, takže by kontrola mlčela o prázdné stránce.
    if (LEAFLET && /unpkg\.com\/leaflet@/.test(r.request().url())) {
      const f = path.join(LEAFLET, path.basename(u.pathname));
      if (existsSync(f)) return r.fulfill({ status: 200,
        contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
    }
    if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    return r.abort();
  });
  if (LEAFLET) {
    await ctx.route(`${BASE}/${soubor}`, async (r) => {
      const o = await r.fetch();
      return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
        body: (await o.text()).replace(/\s+integrity="[^"]*"/g, '') });
    });
  }
  const p = await ctx.newPage();
  await p.goto(`${BASE}/${soubor}`, { waitUntil: 'domcontentloaded' });
  /* Měří se ROZVRŽENÍ desítek různých stránek, takže se nedá čekat na
     jeden konkrétní prvek — každá stránka má jiný. Čeká se proto na to,
     že stránka přestala měnit DOM. */
  await domUtichlo(p, 350);
  /* POHLED SE ŽÁDÁ JMÉNEM, AŤ JE VÝCHOZÍ KTERÝKOLI. Úvodní stránka má na
     telefonu dva pohledy nad sebou a vidět je jen jeden; výchozí se za dva
     dny obrátil dvakrát (17. 10. na mapu, 18. 10. zpátky na seznam). Co tahle
     zkouška měří, žije ve VÝPISU — tohle přepnutí je proto pojistka, ne
     reakce na jednu konkrétní podobu webu. */
  await naSeznam(p);
  return { ctx, p };
}

// --- 1) Hlavička drží na každé šířce ---------------------------------
{
  const spatne = [];
  // Krok po 20 px přes celé sporné pásmo i kus nad ním.
  for (const w of [360, 700, 860, 881, 900, 940, 980, 1020, 1040, 1041, 1100, 1280, 1440]) {
    const { ctx, p } = await otevri('drazby-pozemku.html', w, 700);
  await rozbalHledani(p);
    const v = await p.evaluate(() => {
      const nav = document.getElementById('nav');
      const logo = document.querySelector('.logo');
      const vidno = (e) => { if (!e) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
      /* HAMBURGER UŽ NEEXISTUJE a nabídka se neschovává. Na úzkém
         displeji má hlavička ZÁMĚRNĚ dvě řady: logo s tlačítkem
         a pod nimi vodorovný pás odkazů, který se posouvá prstem.
         Měřit u něj „kolik řádků zabírají odkazy" nedává smysl —
         pás je jedna řada a za okraj schválně přesahuje. Tahle
         kontrola se proto týká jen široké podoby, kde navigace
         stojí v jedné řadě vedle loga. Dřív se tu četl .nav-toggle;
         po jeho odebrání byl null a zkouška spadla výjimkou. */
      const pas = getComputedStyle(nav).overflowX === 'auto';
      const menuVidno = pas || !nav.closest('header');
      const odkazy = menuVidno ? [] : [...nav.querySelectorAll('a')].filter(vidno);
      if (menuVidno || !odkazy.length) return { menuVidno, radku: 1, mezera: 999, sirsi: [] };
      // Kolik různých řádků odkazy zabírají a jaká je mezera za logem.
      const radku = new Set(odkazy.map((a) => Math.round(a.getBoundingClientRect().top))).size;
      const mezera = Math.round(odkazy[0].getBoundingClientRect().left - logo.getBoundingClientRect().right);
      // Odkaz, který se sám zalomil na dva řádky (kromě tlačítka s výplní).
      const sirsi = odkazy.filter((a) => {
        /* Vyplněný ovladač není zalomený text: tlačítko je vyšší než
           řádek schválně, má výplň a chytací plochu. Měří se tu VADA,
           kterou to pravidlo vzniklo chytat: nápis rozsekaný na dva
           řádky uvnitř odkazu („Hledat / na / mapě").
           (Do 12. 11. tu byla druhá výjimka, .nav-typ — řada štítků
           typů nemovitostí. Majitel ji nechal z lišty odstranit, takže
           výjimka neměla co vyjímat.) */
        if (a.classList.contains('btn-primary')) return false;
        const r = a.getBoundingClientRect();
        /* VÝŠKA MÍNUS VÝPLŇ, ne celá výška (25. 12.). Odkazy v liště
           dostaly vlastní plochu (pilulka s výplní 8 px nahoře i dole),
           takže měřit celou výšku proti řádku znamenalo hlásit zalomení
           tam, kde se text nezalomil — jen kolem něj přibylo místo.
           Měří se tedy prostor, který zabírá SAZBA. */
        const cs = getComputedStyle(a);
        const text = r.height - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0);
        return text > parseFloat(cs.lineHeight) * 1.6;
      }).map((a) => a.textContent.trim());
      return { menuVidno, radku, mezera, sirsi };
    });
    if (!v.menuVidno) {
      if (v.sirsi.length) spatne.push(`${w} px: zalomil se odkaz ${v.sirsi.join(', ')}`);
      // Logo a první odkaz se nesmí dotýkat — jinak z toho je „ParcelkaMapa".
      else if (v.mezera < 20) spatne.push(`${w} px: mezi logem a navigací je jen ${v.mezera} px`);
    }
    await ctx.close();
  }
  pravda('hlavička se nerozpadá na žádné šířce', spatne.length === 0, spatne.join('\n      '));
}

// --- 2) Proužek s údaji se vejde do rodiče ---------------------------
/* Proužek s živými údaji v úvodu je ZRUŠENÝ, takže zmizely i tři
   kontroly jeho přetékání. Nemá cenu je nechávat „kdyby se vrátil":
   první by padala na chybějícím elementu a zbylé dvě byly schované za
   `if (v)`, takže by po zrušení proužku procházely naprázdno. Co z toho
   platilo obecně — že se nic nesmí vysypat ze sloupce ani z obrazovky —
   hlídají na úvodní stránce kontroly přetečení níž. */


{
  /* Proužek s živými údaji byl na malých telefonech schovaný, aby se
     hledání dostalo výš. Jenže schovat text neznamená získat místo: po
     něm i po nadstavci zbyla v tmavém pruhu prázdná díra 51 px vysoká —
     nad hledáním nezůstalo nic, jen prázdno. To je horší než řádek textu:
     nic neříká a místo bere stejně. Text je proto zpátky a místo se
     ušetřilo na odsazeních. */
  const { ctx, p } = await otevri('index.html', 360, 640);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const v = await p.evaluate(() => {
    const vidno = (id) => { const e = document.getElementById(id) || document.querySelector(id);
      return !!(e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length); };
    /* Dřív se tu hlídalo, že nad nadpisem stojí nadstavec. Ten je pryč —
       říkal potřetí totéž co nadpis a řádek pod ním. Smysl kontroly ale
       trvá: nad nadpisem nesmí zůstat prázdný pruh. Měří se proto rovnou
       ta mezera, ne přítomnost jednoho konkrétního řádku. */
    /* Nadpis úvodu je pryč (uvítací blok zrušen na přání majitele webu),
       takže se neměří prázdno nad ním, ale prázdno nad PRVNÍ VĚCÍ, kvůli
       které sem člověk jde — nad polem „Hledat obec". Smysl je týž:
       na telefonu nesmí nahoře zůstat ukradený pruh. Měří se od spodní
       hrany hlavičky, protože ta je přilepená a místo nebere. */
    /* MĚŘÍ SE PRÁZDNO, NE VZDÁLENOST. Dřív se bral odstup hlavičky
       k poli „Hledat obec" — jenže nad polem teď na telefonu stojí
       rozcestník (velká značka a šest dlaždic), a ten prázdný pruh
       není: je to obsah, kvůli kterému tam je. Kontrola se tím
       nezměkčuje, jen se ptá na to, na co se ptala vždycky: kolik
       místa pod hlavičkou nenese NIC. Že hledání nespadlo moc nízko,
       hlídá zvlášť pravidlo „v horních 60 % obrazovky" níž. */
    const hlavicka = document.querySelector('header');
    const prvni = [...document.querySelectorAll('main > *, main > * > *')]
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter((x) => x.r.height > 4 && x.r.width > 4
        && getComputedStyle(x.e).visibility !== 'hidden' && (x.e.textContent || '').trim())
      .sort((a, b) => a.r.top - b.r.top)[0];
    const nadHledanim = (prvni && hlavicka)
      ? Math.round(prvni.r.top - hlavicka.getBoundingClientRect().bottom) : null;
    return { nadHledanim };
  });
  /* MEZ JE 64, NE 60 — A TO ČÍSLO MÁ DRUHOU STRANU.
     Zespoda ho drží test-pod-hlavickou: hledání musí po posunu o 60 px
     zůstat pod lepivou hlavičkou vidět, tedy začínat aspoň na 125 px.
     Při hlavičce 65 px z toho vychází 61 px odstupu — o jediný pixel
     přes dřívější mez 60. Nerovná se to tím, že by se povolilo
     prázdno: ten pruh je místo, které si bere lepivá hlavička, aby
     první ovládání zůstalo po ruce i při rolování. Dokud byla hlavička
     dvouřádková a pás odkazů z ní při rolování mizel, uhýbala si sama;
     s jednořádkovou hlavičkou se uhnout nemá čím.
     Víc než 64 px je zase ukradená obrazovka a kontrola to má chytit. */
  pravda('nad hledáním nezůstal prázdný pruh', v.nadHledanim !== null && v.nadHledanim <= 64,
    `nad hledáním je ${v.nadHledanim} px prázdna — na telefonu je to ukradený kus obrazovky`);
  await ctx.close();
}

// --- 3) „Nahoru" nesedí na nápisu tlačítka v kartě -------------------
/* CO SE TU MĚŘÍ A PROČ PRÁVĚ TOHLE.
   Dřív tu stálo „a nezakrývá text v kartách" a počítalo se každé
   písmeno pod knoflíkem. To pravidlo se splnit nedá: karta je přes
   celou šířku displeje a knoflík visí nad výpisem, takže při nějaké
   poloze rolování leží na textu vždycky — to je u plovoucího knoflíku
   normální, člověk odroluje a čte dál. Kontrola tím nehlídala vadu,
   ale to, jaký kus dat se zrovna vykreslil, a padala podle náhody
   (naposled v běhu 1116).
   Vada je jinde a je dvojí. Dotek knoflík krade tehdy, když zakryje
   BOD DOTEKU ovladače — to hlídá test-nahoru.mjs po celém sloupci
   poloh. A nápis knoflík bere tehdy, když sedí na písmenech
   TLAČÍTKA: „Uložit" a „Skrýt" jsou jediné dva nápisy v kartě, které
   pojmenovávají ovladač, a právě na „Uložit" si majitel stěžoval
   (úkol 181). Odkaz přes tělo karty sem nepatří — ten nese celý text
   karty a zakrýt se mu dá vždycky.
   Rolovat se musí přes výšku jedné karty (~460 px), jinak se měří
   jediná poloha a kontrola je zase loterie. */
{
  const { ctx, p } = await otevri('index.html', 390, 844);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  await p.evaluate(() => scrollTo(0, 1400));
  await p.waitForTimeout(900);
  const naskocil = await p.evaluate(() => {
    const b = document.getElementById('to-top');
    return !!(b && b.classList.contains('show'));
  });
  pravda('tlačítko „Nahoru" je po odrolování vidět', naskocil, 'nenaskočilo');
  if (naskocil) {
    const pod = [];
    let meritelnych = 0;
    for (let y = 1400; y <= 1860; y += 40) {
      await p.evaluate((yy) => scrollTo(0, yy), y);
      await p.waitForTimeout(80);
      const v = await p.evaluate(() => {
        const b = document.getElementById('to-top');
        if (!b || !b.classList.contains('show')) return null;
        const r = b.getBoundingClientRect();
        /* MĚŘÍ SE NAPSANÝ TEXT, NE CELÝ ŘÁDEK. Prvky jsou blokové,
           takže jejich obdélník jde přes celou šířku karty, i když
           písmena končí v první třetině. Rozsah (Range) vrátí
           obdélníky samotných písmen, tedy to, co je opravdu vidět. */
        const protina = (t) => t.right > r.left && t.left < r.right
          && t.bottom > r.top && t.top < r.bottom;
        const out = { pod: [], tlacitek: 0 };
        for (const t of document.querySelectorAll('.opp-item button')) {
          const q = t.getBoundingClientRect();
          if (!q.width || !q.height || q.bottom < 0 || q.top > innerHeight) continue;
          out.tlacitek++;
          for (const e of [t, ...t.querySelectorAll('*')]) {
            if (e.children.length || !e.textContent.trim()) continue;
            const rng = document.createRange();
            rng.selectNodeContents(e);
            const radky = [...rng.getClientRects()].filter((x) => x.width > 0 && x.height > 0);
            rng.detach && rng.detach();
            if (radky.some(protina)) out.pod.push(e.textContent.trim().slice(0, 24));
          }
        }
        return out;
      });
      if (!v) continue;
      meritelnych += v.tlacitek;
      for (const t of v.pod) if (pod.indexOf(t) === -1) pod.push(t);
    }
    /* ANTI-PRÁZDNO: kdyby se ve výpisu nevykreslilo jediné tlačítko,
       kontrola níž by prošla, protože by nebylo co zakrýt.
       Prokázáno sabotáží: s `transform:scale(0)` na `.opp-item button`
       spadl počet na 0, kontrola překryvu zůstala zelená (nebylo co
       zakrýt) a ozvala se právě tahle. */
    pravda('je co měřit: v kartách jsou tlačítka', meritelnych >= 10,
      `tlačítek ve výhledu napříč polohami jen ${meritelnych}`);
    pravda('a nezakrývá nápis tlačítka v kartě', pod.length === 0,
      `sedí na: ${pod.join(' | ')}`);
  }
  await ctx.close();
}

// --- 5) Okna se otevírají přes celou obrazovku ------------------------
/* Okno bylo karta uprostřed ztmavené stránky: nahoře i dole prosvítal web,
   takže bylo pořád vidět, že za tím něco je. Na telefonu je proto okno celá
   obrazovka. Na velkém displeji karta zůstává (odstavec roztažený na metr
   a půl se nečte), ale pozadí musí být neprůhledné — web za ním nevykukuje. */
/* ---- Dvě dlaždice s týmž číslem: PŘESTĚHOVÁNO -----------------------
   Tady stála kontrola, že na okresní stránce nestojí vedle sebe
   „28 pozemků" a „28 na prodej". Četla ale <div class="okr-stats">, a ten
   blok zmizel v commitu b2c2583d58, když čísla přešla do hlavičky. Od té
   chvíle neměřila nic: indexOf vrátil −1, výřez byl prázdný a kontrola
   „bylo co prohlížet" sama hlásila 0 stránek — hlídač, jehož předmět se
   odstěhoval, jen hlasitě nic nedělal. Na nové podobě (.okr-cisla) totéž
   tvrzení hlídá scripts/test-cisla-okresu.mjs, a to přes 91 hlaviček
   (77 okresů + 14 krajů), ne přes 10. Dvě kopie téhož pravidla nejsou
   dvojitá pojistka, jen druhé místo, kde se zapomene. */

/* ---- Oddělovač nesmí viset na konci řádku --------------------------
   Název obce ve výpisu nabídek dostával z CSS oddělovač „ · " za sebe.
   V přehledu cen to dává smysl (odznaky okresů stojí v řadě vedle
   sebe), ve výpisu ale za názvem následuje nový řádek s údaji — tečka
   tedy visela na konci řádku bez ničeho. Na všech 77 okresních
   stránkách, u každé nabídky. Nic se nerozbije, jen to vypadá jako
   nedodělané. */
{
  const { ctx, p } = await otevri('pozemky-okres-kolin.html', 430, 932);
  await rozbalHledani(p);
  await p.waitForTimeout(900);
  const v = await p.evaluate(() => {
    const radek = document.querySelector('.okr-item .okr-place');
    const odznak = document.querySelector('.okr-stat .okr-place');
    const za = (el) => el ? getComputedStyle(el, '::after').content : 'nic';
    return { vypis: za(radek), odznak: za(odznak), radku: document.querySelectorAll('.okr-item').length };
  });
  pravda('výpis nabídek se na okresní stránce našel', v.radku > 0, `řádků ${v.radku}`);
  pravda('za názvem obce ve výpisu nevisí oddělovač',
    !/·/.test(String(v.vypis)), `za názvem se vykresluje ${v.vypis}`);
  /* A tam, kam oddělovač patří, zůstat musí — jinak by se z odznaků
     okresů v přehledu cen stala jedna slepená řada. */
  if (v.odznak !== 'nic') {
    pravda('ale u odznaků v přehledu cen zůstává', /·/.test(String(v.odznak)), String(v.odznak));
  }
  await ctx.close();
}

/* Kontrola lámání popisků u živých údajů je pryč spolu s tím pruhem.
   Byla schovaná za `if (karty.length)`, takže bez kartiček procházela
   naprázdno — a kontrola, která nemůže spadnout, se jen tváří jako
   ochrana. */


for (const [w, h, telefon] of [[390, 844, true], [1280, 860, false]]) {
  const { ctx, p } = await otevri('index.html', w, h);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const otevrelo = await p.evaluate(() => {
    const t = document.querySelector('[data-info]');
    if (!t) return false;
    t.click();
    return true;
  });
  await p.waitForTimeout(700);
  const v = await p.evaluate(() => {
    const m = document.getElementById('info-modal');
    const c = m && m.querySelector('.modal-card');
    const b = m && m.querySelector('.modal-backdrop');
    if (!c || !b) return null;
    const r = c.getBoundingClientRect();
    const poz = getComputedStyle(b).backgroundColor;
    // Průhlednost poznáme podle čtvrté složky rgba(...).
    const m4 = poz.match(/rgba?\(([^)]+)\)/);
    const slozky = m4 ? m4[1].split(',').map((x) => parseFloat(x)) : [];
    return {
      sirka: Math.round(r.width), vyska: Math.round(r.height),
      okno: `${innerWidth}×${innerHeight}`,
      pruhledne: slozky.length > 3 && slozky[3] < 0.999,
      pozadi: poz,
    };
  });
  pravda(`okno se otevřelo (${w} px)`, otevrelo && !!v, 'na stránce není nic s data-info');
  if (v) {
    if (telefon) {
      pravda('na telefonu okno zabírá celou obrazovku',
        v.sirka >= w - 1 && v.vyska >= h - 1,
        `karta ${v.sirka}×${v.vyska} v okně ${v.okno} — pod ní i nad ní prosvítá web`);
    } else {
      pravda('na velkém displeji zůstává karta čitelně široká',
        v.sirka > 320 && v.sirka < w * 0.8, `karta je ${v.sirka} px široká`);
    }
    pravda(`za oknem není vidět web (${w} px)`, v.pruhledne === false,
      `pozadí je ${v.pozadi} — průsvitné, takže stránka za ním prosvítá`);
  }
  await ctx.close();
}

// --- 6) Lišta: čtyři skupiny, nic nevisí dolů --------------------------
/* Lišta bývala plochý seznam, v němž stály vedle sebe položky jednoho účtu
   i sedm rozcestníků. Teď je rozdělená na skupiny jako u velkých inzertních
   webů: vlevo Pozemky, Příležitosti, Ceny, Rádce, Kontakt, vpravo účet
   a jediné tlačítko s výplní. Z TÉŽE značky se na telefonu stane šuplik
   s oddíly — to hlídá test-menu. */
{
  const { ctx, p } = await otevri('kontakt.html', 1440, 900);
  await rozbalHledani(p);
  const v = await p.evaluate(() => {
    const vidno = (e) => { if (!e) return false; const s = getComputedStyle(e);
      return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
    const ucet = document.querySelector('.nav-ucet-sk');
    return {
      skupin: document.querySelectorAll('#nav > details.nav-sk').length,
      ucet: !!ucet,
      polozekVListe: [...document.querySelectorAll('#nav > a, #nav > details')].filter(vidno).length,
      odkazyUctu: ucet ? [...ucet.querySelectorAll('.nav-sk-panel a')].map((a) => a.textContent.trim()) : [],
      stavVSummary: !!(ucet && ucet.querySelector('summary #nav-stav')),
      vidnoZavrene: [...document.querySelectorAll('.nav-sk-panel a')].filter(vidno).length,
    };
  });
  /* KOLIK SKUPIN — a proč už ne čtyři. Stálo tu `>= 4`, tedy Pozemky,
     Příležitosti, Rádce a účet. Od 26. 10. jsou rádci jeden odkaz na
     rozcestník radce.html: tři položky v nabídce slibovaly, že rádci
     jsou tři, zatímco jich je devět, a v šuplíku na telefonu stály
     104 px z 844 (viz scripts/hlavicka.mjs). Skupina zůstává tam, kde
     je co seskupit — dvě a účet. Pod dvě by to znamenalo, že se lišta
     zase slila do jednoho seznamu, a to je ta vada, kvůli které tahle
     kontrola vznikla. */
  /* A PAK SE TO OTOČILO. 27. 10.: „zbav se těch věcí v menu a prokliků,
     nemá to být příručka, ale web na prodej." Obsahové skupiny
     (Pozemky, Příležitosti) jsou pryč celé — co bylo pod nimi, vede
     z úvodní stránky, z mapy a z patičky. Zbyl účet, a ten skupina
     být musí: nese tři osobní stránky a stav přihlášení.
     Kontrola proto neříká „aspoň tři", ale „právě jedna" — jinými
     slovy hlídá, že se rozbalovátka na procházení nevrátí. */
  pravda(`v liště je jediná skupina, a to účet (${v.skupin})`, v.skupin === 1,
    'skupiny .nav-sk na procházení se vrátily, nebo zmizel i účet');
  /* Účet je skupina sám o sobě: v jeho rozbalovači jsou tři činnosti a stav
     přihlášení nese rovnou její nadpis. Bývaly dvě a účet stál v liště
     samostatně — jenže z toho se dalo poznat jméno, ne co pod ním je.
     (Že se stav opravdu dopisuje, hlídá test-data.mjs.) */
  pravda('účet je vlastní skupina', v.ucet, 'skupina .nav-ucet-sk v liště chybí');
  pravda('a jsou v ní všechny tři osobní stránky',
    v.odkazyUctu.length === 3 && /Moje inzeráty/.test(v.odkazyUctu.join(' '))
      && /Zprávy/.test(v.odkazyUctu.join(' ')) && /Hlídání/.test(v.odkazyUctu.join(' ')),
    v.odkazyUctu.join(' | '));
  /* Stav přihlášení visí na NADPISU skupiny, ne na odkazu uvnitř panelu:
     v šupliků na telefonu se čte celý (e-mail), na monitoru je schovaný
     (nevejde se na jeden řádek lišty) a místo něj svítí tečka — vizte níž. */
  pravda('stav přihlášení visí na nadpisu skupiny účtu', v.stavVSummary,
    'v nadpisu skupiny účtu není #nav-stav');
  /* Osm je strop, ne cíl: čtyři skupiny, Ceny, Kontakt, tlačítko
     a oddělovač. Devátá položka by se na 1440 px začala lámat do druhé
     řady — a lišta, která se láme, přestává být lišta. */
  pravda('a dohromady se jich v liště drží osm nejvýš', v.polozekVListe <= 8,
    `v liště je ${v.polozekVListe} položek`);
  pravda('zavřená nabídka nevisí pod lištou', v.vidnoZavrene === 0,
    `zavřeno, ale vidět je ${v.vidnoZavrene} odkazů`);
  // Rozbalit se musí dát. (Chybějící skupina má skončit poctivým ✕
  // u kontroly výš, ne pádem celého testu.)
  await p.click('#nav-sk-ucet', { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(400);
  const po = await p.evaluate(() => [...document.querySelectorAll('.nav-ucet-sk .nav-sk-panel a')]
    .filter((e) => e.getClientRects().length > 0).length);
  pravda('po klepnutí se rozbalí', po === 3, `vidět je ${po} ze tří`);
  /* TEČKA PŘIHLÁŠENÍHO MUSÍ BÝT V LIŠTĚ, NE V PANELU. Je to na monitoru
     jediná známka toho, že jsem přihlášený (e-mail se do lišty nevejde).
     Kreslila se na #nav-ucet — a ten je od přestavby lišty odkaz „Moje
     inzeráty" UVNITŘ rozbalovače, takže tečka svítila schovaná v panelu. */
  await p.evaluate(() => {
    try { localStorage.setItem('pk_auth', JSON.stringify({ access_token: 'tok', refresh_token: 'ref',
      user: { id: 'u1', email: 'jan@test.cz' } })); } catch (e) {}
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(900);
  const t = await p.evaluate(() => {
    const sk = document.querySelector('.nav-ucet-sk');
    const sum = sk && sk.querySelector(':scope > summary');
    if (!sum) return null;
    const b = getComputedStyle(sum, '::before');
    const r = sum.getBoundingClientRect();
    return { trida: sk.classList.contains('prihlasen'), obsah: b.content,
      sirka: parseFloat(b.width) || 0, barva: b.backgroundColor, x: Math.round(r.left) };
  });
  pravda('přihlášení poznám z lišty podle tečky u „Můj profil"',
    !!t && t.trida && t.obsah !== 'none' && t.sirka >= 4, JSON.stringify(t));
  await ctx.close();
}
{
  /* PÁS MÁ VŠECHNY CÍLE, AŤ JSEM PŘIHLÁŠENÝ NEBO NE.
     V jedné verzi jsem Zprávy a Hlídání nepřihlášenému schoval —
     obě stránky mu ukážou jen přihlašovací okénko, tak mi to přišlo
     logické. Bylo to špatně: kdo hlídá pozemky, potřebuje se k nim
     dostat na jedno klepnutí, ne přes profil. Měří se oba stavy,
     protože samotné „jsou tam" by prošlo i tehdy, kdyby se jeden
     ze stavů choval jinak. */
  const zalozky = async (prihlasen) => {
    const { ctx, p } = await otevri('kontakt.html', 390, 844);
  await rozbalHledani(p);
    if (prihlasen) {
      await p.evaluate(() => {
        try { localStorage.setItem('pk_auth', JSON.stringify({ access_token: 'tok', refresh_token: 'ref',
          user: { id: 'u1', email: 'jan@test.cz' } })); } catch (e) {}
      });
      await p.reload({ waitUntil: 'load' });
      await p.waitForTimeout(900);
    }
    const v = await p.evaluate(() => [...document.querySelectorAll('#nav a')]
      .filter((a) => a.getClientRects().length).map((a) => a.getAttribute('href')));
    await ctx.close();
    return v;
  };
  const bezUctu = await zalozky(false);
  const sUctem = await zalozky(true);
  /* DVANÁCT NEJMÉNĚ, A „Přidat pozemek" NAKONEC VE ZNAČCE.
     Bylo tu pevných sedm (šest cílů a akce) z doby, kdy byla nabídka
     plochý seznam. Teď je rozdělená na oddíly a cílů je přes dvacet;
     pevné číslo by hlídalo jen to, že nikdo nepřidal odkaz. Hlídá se
     proto to, co je na tom podstatné: že se nabídka nescvrkla (podlaha)
     a že akce je ve značce poslední — v liště na širokém displeji
     patří doprava na konec.
     NA TELEFONU JE TO OBRÁCENĚ, a je to schválně: v šuplíku stojí
     tlačítko úplně nahoře (css/styles.css, order:-2), protože
     v hlavičce na telefonu žádné není a prodávající by k němu jinak
     musel odrolovat celou nabídku. Měří to zkouška hned pod touhle.
     Co je uvnitř po oddílech, měří test-menu.
     Z PODLAHY JE STROP, a je to obrat, ne uvolnění. 14. 10. se nabídka
     zúžila z 25 odkazů na 14 a mez zněla „aspoň dvanáct", aby
     z nabídky nezmizelo něco, co jinde na webu není. 27. 10. majitel:
     „zbav se těch věcí v menu a prokliků, nemá to být příručka, ale
     web na prodej." Dražby, exekuce, nové na trhu, rozcestník okresů,
     rádce a kontakt odešly — všechno to vede z úvodní stránky nebo
     z patičky. Zůstalo šest: mapa, ceny, tři osobní stránky a akce.
     Měří se proto opačně: ať nabídka zase nenaroste. Jmenovitě se
     žádá jen to, co jinde v liště není (mapa, ceny, účet) a akce
     nakonec.
     STROP SE 30. 10. ZVEDL Z OSMI NA DEVĚT, a taky na majitelovo
     slovo: „tuhle část kompletně předělej, dodej tomu život, je to
     suché." Do šuplíku se vrátily tři cesty, které z webu vypadly,
     když zmizela řada pilulek nad výpisem — nové na trhu, dražby,
     exekuce — a každá nese počet ze skutečných dat. Jsou to nabídky,
     ne příručka, takže pravidlo z 27. 10. („nemá to být příručka")
     drží dál: rádci ani rozcestníky se nevrátily.
     Co z toho je VIDĚT na širokém displeji, zůstalo beze změny: tyhle
     tři nesou třídu .nav-mobil a v liště na monitoru se nekreslí.
     A ta vlastní otázka — vejde se nabídka na obrazovku? — se měří
     v test-menu, ne počtem řádků. */
  const MUSI = ['#mapa', 'cena-pozemku.html', 'muj-inzerat.html', 'zpravy.html', 'hlidani.html'];
  /* STROP SE 10. 11. ZVEDL Z DEVÍTI NA DVANÁCT, a zase na majitelovo
     slovo: „na hlavní funkce a hlavní menu úplně zanedbáváš, přeřež to,
     najdi si šablony a předělej to." Přibyla řada typů nemovitostí
     (Pozemky, Domy, Byty, Dražby, Exekuce, Nové na trhu) — šest položek,
     z nichž tři tu v jiné podobě už jednou byly.
     PRAVIDLO, KTERÉ TÍM NEPADÁ: „nemá to být příručka" (27. 10.).
     Typ nemovitosti není článek ani rozcestník — je to FILTR MAPY;
     pět z šesti odkazů vede na index.html s klíčem, který sdílí
     js/odkaz.js, takže se dají poslat odkazem. Že se do nabídky
     nevrátily rádce a výklady, se proto měří zvlášť a natvrdo níž. */
  const PRIRUCKA = ['radce.html', 'hypoteka', 'uzemni-plan', 'vecne-bremeno',
    'kupni-smlouva', 'pristupova-cesta', 'list-vlastnictvi', 'na-co-mam',
    'stavebni-vs', 'kolik-stoji', 'podminky.html', 'ochrana-udaju.html'];
  pravda(`nabídka nenarostla a akce „Přidat pozemek" je nakonec (${bezUctu.length})`,
    bezUctu.length <= 12 && bezUctu[bezUctu.length - 1].endsWith('pridat.html'),
    `je jich ${bezUctu.length}: ${bezUctu.join(', ')}`);
  const priruckaVNabidce = bezUctu.filter((h) => PRIRUCKA.some((x) => (h || '').includes(x)));
  pravda('a není z ní příručka — žádný rádce ani výklad',
    priruckaVNabidce.length === 0,
    `do nabídky se vrátily výklady: ${priruckaVNabidce.join(', ')}`);
  pravda('a pořád nese to, co jinde v liště není',
    MUSI.every((c) => bezUctu.some((h) => (h || '').includes(c))),
    `chybí z ${MUSI.join(', ')} — je tam: ${bezUctu.join(', ')}`);
  pravda('a přihlášení s nimi nehýbe', JSON.stringify(sUctem) === JSON.stringify(bezUctu),
    `nepřihlášený ${bezUctu.join(', ')} | přihlášený ${sUctem.join(', ')}`);
  pravda('Zprávy i Hlídání jsou v něm i bez přihlášení',
    ['zpravy.html', 'hlidani.html'].every((c) => bezUctu.some((h) => (h || '').endsWith(c))),
    `chybí: ${bezUctu.join(', ')}`);
}

/* --- „PŘIDAT POZEMEK" STOJÍ V ŠUPLÍKU NAHOŘE ------------------------
 *
 * Měřeno na 390×844 v OTEVŘENÉM šuplíku: tlačítko bylo na y 1 528
 * z 1 652 px celé nabídky, tedy až za čtrnácti odkazy — a v hlavičce
 * na telefonu žádné není (stálo tam `.header-cta`, jenže schované na
 * všech šířkách; dnes je zrušené, viz oddíl 85 v docs/optimalizace.md),
 * takže kdo přišel
 * prodat, musel nejdřív projet celý web cizíma očima. Majitel webu:
 * „a přidat pozemek bych dal nahoru."
 * Značka se kvůli tomu nepřesouvá (v liště na širokém displeji patří
 * tlačítko na konec) — dělá to `order`. Proto se to taky měří v pixelech
 * a ne ve značce: pořadí ve značce by o tomhle nevypovědělo nic.
 * Nad tlačítkem smí být jediná věc: hlavička šuplíku se značkou
 * a křížkem (.nav-hlava, od 30. 10. — do té doby visel křížek sám). */
{
  const { ctx, p } = await otevri('kontakt.html', 390, 844);
  await p.waitForTimeout(400);
  await p.click('.nav-burger');
  await p.waitForTimeout(500);
  const m = await p.evaluate(() => {
    const vidi = (e) => e.getClientRects().length > 0;
    const y = (e) => Math.round(e.getBoundingClientRect().top);
    const cta = document.querySelector('#nav a.btn-primary');
    const krizek = document.querySelector('#nav .nav-zavrit');
    const ostatni = [...document.querySelectorAll('#nav > *')]
      /* `.nav-cta-note` se tu kdysi vyjímala — prodejní věta pod
         tlačítkem. Od 26. 10. v nabídce není (stála 56 px z 844),
         tak se nevyjímá nic, co by neexistovalo. */
      /* Hlavička šuplíku (značka + křížek) stojí nad vším schválně —
         je to jeho záhlaví, ne položka nabídky. */
      .filter((e) => vidi(e) && e !== cta && e !== krizek && !e.classList.contains('nav-hlava'))
      .map((e) => ({ co: e.className || e.tagName, y: y(e) }))
      .sort((a, b) => a.y - b.y);
    return { ctaVidet: !!cta && vidi(cta), ctaY: cta ? y(cta) : null,
      krizekY: krizek && vidi(krizek) ? y(krizek) : null,
      prvniJiny: ostatni[0] || null };
  });
  await ctx.close();
  pravda('v šuplíku na telefonu stojí „Přidat pozemek" hned pod křížkem, ne až na konci',
    !!m.ctaVidet && m.prvniJiny != null && m.ctaY < m.prvniJiny.y,
    JSON.stringify(m));
  pravda('a hlavička se značkou a křížkem zůstává nad ním',
    m.krizekY != null && m.ctaY != null && m.krizekY < m.ctaY, JSON.stringify(m));
}

/* --- OVLÁDÁNÍ SE MUSÍ DÁT TREFIT PRSTEM ------------------------------
 *
 * Web si mez 44 px klade sám: hlídá ji zkouška u rozbalovátka na stránce
 * pozemku i na „Přidat pozemek". Na úvodní stránce — tedy tam, kde se
 * klepe nejvíc — ji ale půlka ovládání nesplňovala: přepínač Seznam/Mapa
 * 36 px, „Uložené" 36 px, výběr řazení 36 px, tři živé údaje 35 px,
 * hlavní tlačítko v hlavičce 41 px. Nikdo si toho nevšiml, protože se to
 * nikde neměřilo.
 * Prochází se VŠECHNO, co jde klepnout, ne jen ten seznam — jinak by
 * kontrola platila na dnešek a na nic dalšího. Co mez mít nemůže, je
 * vyjmenované i s důvodem; kdo přidá další výjimku, musí důvod napsat. */
{
  const { ctx, p } = await otevri('index.html', 390, 844);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  /* PRUH „NAPOSLEDY PROHLÉDNUTÉ" DO TOHO PATŘÍ TAKY. Jeho odznaky měly
     31 px a nikdo si toho nevšiml, protože se pruh nikdy neukázal:
     zapisovala do něj jediná funkce a k té se nedalo dostat. Ukáže se od
     dvou uložených pozemků, tak se dva uloží a stránka načte znovu. */
  const dvaKlice = (() => {
    const d = JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8')).opportunities || [];
    return d.filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number' && x.price > 0)
      .slice(0, 2)
      .map((x) => [x.place || '', x.parcel || '', x.okres || '', x.lat.toFixed(3), x.lng.toFixed(3)].join('|'));
  })();
  await p.evaluate((k) => { try { localStorage.setItem('pk_recent_v1', JSON.stringify(k)); } catch (e) {} }, dvaKlice);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await pripravenoVypis(p); await domUtichlo(p, 300);
  pravda('pruh „Naposledy prohlédnuté" se v měření objevil (jinak se jeho odznaky nezměří)',
    await p.evaluate(() => !document.getElementById('recent-strip').hidden),
    'pruh se neukázal — kontrola níž by o jeho odznacích nic neřekla');
  /* ROZBALIT, CO JE SBALENÉ. Filtry druhu a sítí („Orná půda",
     „Elektřina") sedí ve sbalené sekci a měření je přeskakovalo, protože
     zavřený blok nemá rozměr. Lidé si ho ale otevřou — a měly tam 38 px. */
  const rozbaleno = await p.evaluate(() => {
    const d = [...document.querySelectorAll('details')];
    d.forEach((x) => { x.open = true; });
    return d.length;
  });
  pravda('sbalené sekce se daly rozbalit (jinak by se jejich ovládání neměřilo)',
    rozbaleno > 0, 'na stránce není ani jeden sbalovací blok');
  await p.waitForTimeout(700);
  const male = await p.evaluate(() => {
    const VYJIMKY = {
      'skip-link': 'ukáže se jen při ovládání klávesnicí, prstem se na něj nedá narazit',
      'logo': 'odkaz domů v hlavičce je 118 px široký; vyšší hlavička by ubrala místo nad hledáním',
      'opp-fav': 'kolečko na náhledu karty — dvě 44px kolečka nad sebou by náhled zakryla',
      'opp-skryt': 'totéž, sedí hned pod ním',
      'linklike': 'podtržené slovo uvnitř věty („Už jste inzerát přidal?"), ne tlačítko — 44 px by z věty udělalo schod',
    };
    const ven = [];
    document.querySelectorAll('a[href], button, summary, select, label.chip-check').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      if (e.closest('details:not([open])')) return;
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
      const st = getComputedStyle(e);
      // Odkaz v běžném textu mez mít nemusí (a mít ani nemůže — je to slovo ve větě).
      if (e.tagName === 'A' && st.display === 'inline') return;
      const duvod = Object.keys(VYJIMKY).find((k) => e.classList.contains(k));
      if (duvod) return;
      if (r.height >= 44) return;
      ven.push({ co: e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0],
        text: (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 24),
        v: Math.round(r.height) });
    });
    const uniq = [];
    for (const m of ven) if (!uniq.some((u) => u.co === m.co)) uniq.push(m);
    return uniq;
  });
  pravda(`ovládání na úvodní stránce se dá trefit prstem (44 px)`, male.length === 0,
    male.map((m) => `${m.co} „${m.text}" ${m.v} px`).join(' | '));

  /* KŘÍŽEK „SKRÝT" NESMÍ LEŽET TAM, KAM PRST MÍŘÍ.
     Stížnost od člověka, který web používá: „klikám na pozemky
     a skrývají se mi a nevím proč." Křížek sedel na pravém okraji
     fotky ve svislém středu (109..153 × 733..777 při 390 px) — fotka
     je přitom celý terč pro otevření pozemku a prst míří na její
     střed, od kterého mělo tlačítko 14 px. Palec mířící na pozemek
     tak trefil destruktivní tlačítko.
     Mimo fotku se dát nedá: karta má 306 px, z toho fotka 116 a text
     164, a cena „379 320 000 Kč" je sama 150 px široká. Leží proto
     v LEVÉM HORNÍM ROHU fotky — nejdál od jejího středu (naměřeno
     60 px při 390 px, 82 px při 320 px), mimo srdíčko (pravý horní
     roh) i mimo odznak kategorie (levý dolní roh). Na pravém dolním
     rohu, kde stál napoprvé, ležel na odznaku „Na prodej".
     Hlídá se tedy to, co vadu způsobovalo: vzdálenost od středu fotky
     a průnik s oběma sousedy. */
  const kriz = await p.evaluate(() => {
    const prek = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left))
      * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
    const out = { karet: 0, bezKrizku: 0, naOdznaku: [], naSrdcku: [], blizkoStredu: [],
      sabotNezabrala: [], stredVTlacitku: [], odstupy: [] };
    document.querySelectorAll('.opp-item').forEach((li, i) => {
      out.karet++;
      const sk = li.querySelector('.opp-skryt');
      const md = li.querySelector('.opp-media');
      if (!sk || !md || getComputedStyle(sk).display === 'none') { out.bezKrizku++; return; }
      const rs = sk.getBoundingClientRect(), rm = md.getBoundingClientRect();
      const fav = li.querySelector('.opp-fav');
      const bg = li.querySelector('.opp-badge');
      if (fav && prek(rs, fav.getBoundingClientRect()) > 0) out.naSrdcku.push(i);
      if (bg && prek(rs, bg.getBoundingClientRect()) > 0) out.naOdznaku.push(i);
      const sx = (rm.left + rm.right) / 2, sy = (rm.top + rm.bottom) / 2;
      const odstup = (r) => {
        const dx = Math.max(r.left - sx, sx - r.right, 0);
        const dy = Math.max(r.top - sy, sy - r.bottom, 0);
        return Math.round(Math.sqrt(dx * dx + dy * dy));
      };
      const d = odstup(rs);
      /* ZÁMĚRNÁ SABOTÁŽ: týž křížek položený PŘÍMO DO STŘEDU FOTKY,
         tedy tam, kam míří prst. Mez 25 px pod tím musí spadnout na
         každé kartě — jinak nehlídá nic a jen prochází. Styl se hned
         vrací.
         MÍSTO SABOTÁŽE SE MĚNÍ UŽ DRUHÉ. Do 10. 11. bylo tlačítko
         dítětem NÁHLEDU, takže `right:0` znamenalo pravý okraj fotky;
         pak se stalo dítětem karty a totéž `right:0` padlo na pravý
         okraj KARTY, tedy dál od středu fotky než skutečnost (256
         proti 212 px) — sabotáž by vycházela lépe než web. Nahradil
         ji levý horní roh náhledu, kde křížek na PLOCHÉ kartě ležel
         4 px od středu její 70px fotky. Plochá karta ale 11. 11.
         skončila (inzeráty se zmenšovat nemají) a na vrácené svislé
         kartě je levý horní roh náhledu právě to místo, kde křížek
         OPRAVDU je: sabotáž ho posunula sama na sebe a vyšlo 108 px
         proti 108 px, tedy přesná rovnost — kontrola spadla, aniž by
         na webu byla vada. To je ta vycpávka, před kterou komentář
         varoval, jen o kartu později.
         Střed fotky žádnou takovou vazbu na tvar karty nemá: je to
         bod, od kterého se mez měří, a položit na něj tlačítko musí
         mez shodit vždy. Čísla starého místa (fotka 116 px, křížek
         14 px od jejího středu) se tu proto už neuvádějí — patřila
         vodorovné kartě s miniaturou, která na webu není. */
      const puvodni = sk.getAttribute('style') || '';
      const rsP = sk.getBoundingClientRect();
      sk.style.cssText = puvodni + ';position:fixed;left:' + (sx - rsP.width / 2) + 'px;top:'
        + (sy - rsP.height / 2) + 'px;right:auto;bottom:auto;';
      const dSabot = odstup(sk.getBoundingClientRect());
      if (puvodni) sk.setAttribute('style', puvodni); else sk.removeAttribute('style');
      out.odstupy.push(d);
      if (d < 25) out.blizkoStredu.push(`karta ${i}: ${d} px od středu fotky`);
      if (dSabot >= 25) out.sabotNezabrala.push(`karta ${i}: sabotovaný křížek ${dSabot} px od středu`);
      if (sx >= rs.left && sx <= rs.right && sy >= rs.top && sy <= rs.bottom)
        out.stredVTlacitku.push(i);
    });
    return out;
  });
  // PŘEDPOKLAD: bez karet s křížkem by kontroly níž prošly naprázdno
  pravda('ve výpisu jsou karty s křížkem „skrýt" (jinak není co měřit)',
    kriz.karet > 0 && kriz.karet - kriz.bezKrizku >= 5,
    `karet ${kriz.karet}, z nich s křížkem ${kriz.karet - kriz.bezKrizku}`);
  pravda('křížek „skrýt" neleží na srdíčku „uložit" (dvě tlačítka s opačným významem)',
    kriz.naSrdcku.length === 0, `překrývá se na kartách ${kriz.naSrdcku.join(', ')}`);
  pravda('ani na odznaku kategorie', kriz.naOdznaku.length === 0,
    `překrývá se na kartách ${kriz.naOdznaku.join(', ')}`);
  pravda('a střed fotky, kam prst míří, do něj vůbec nepadne',
    kriz.stredVTlacitku.length === 0, `padá na kartách ${kriz.stredVTlacitku.join(', ')}`);
  /* MEZ JE 25 PX, A JE NAMĚŘENÁ, NE VYMYŠLENÁ. Nejkratší karty ve
     skutečném výpisu mají nízkou fotku, takže od jejího středu k rohu
     je blíž: nejhorší naměřená karta má 34 px (napoprvé jsem mez
     napsal na 40 podle jedné vysoké karty a kontrola spadla na dvou
     skutečných). Na starém místě to bylo 14 px. */
  pravda(`a je aspoň 25 px od středu fotky (nejblíž ${kriz.odstupy.length ? Math.min(...kriz.odstupy) : '?'} px)`,
    kriz.blizkoStredu.length === 0, kriz.blizkoStredu.slice(0, 3).join('; '));
  /* A hlavně: ta mez musí být živá na KAŽDÉ kartě. Prokazuje se tím,
     že týž křížek položený do středu fotky ji shodí — kdyby ne,
     kontrola výš by jen procházela. */
  pravda('a mez 25 px je živá: křížek ve středu fotky ji na každé kartě shodí',
    kriz.sabotNezabrala.length === 0, kriz.sabotNezabrala.slice(0, 3).join('; '));

  /* DVĚ TLAČÍTKA NESMÍ SDÍLET TYTÉŽ BODY.
     Stížnost: „funkce se překrývají." Byla přesná. Ovládání nad výpisem
     („Zobrazit skryté", „Stáhnout tabulku", „Rychlý výběr") viselo na
     konci nadpisu jako podtržená slůvka a mělo kvůli dotyku 44 px na
     výšku, jenže řádek nadpisu měl 28. Jakmile se zalomilo pod sebe,
     zasahovalo jedno do druhého o 16 px (naměřeno 111×16 a 80×16 px)
     a v tom pruhu rozhodovalo pořadí v kódu, ne to, kam člověk klepl:
     klepnutí na „Stáhnout tabulku" spustilo rychlý výběr.
     Porovnávají se jen SOUROZENCI. Tlačítko uvnitř karty, která je
     sama klikací, se s ní překrývat musí — to je vnoření, ne vada;
     a pevná hlavička nad obsahem taky, ta má vlastní pozadí. */
  const prekryvy = async (kde) => kde.evaluate(() => {
    const vidno = (e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return false;
      const st = getComputedStyle(e);
      if (st.visibility === 'hidden' || st.display === 'none') return false;
      /* Co nepropouští klepnutí, není terč. Vlastní rozbalovátka si pod
         sebou nechávají původní <select> (opacity:0, pointer-events:none,
         aria-hidden) jako náhradní vrstvu téhož ovládání — to není druhá
         funkce na týchž bodech, to je tatáž funkce podruhé. */
      if (st.pointerEvents === 'none' || e.getAttribute('aria-hidden') === 'true') return false;
      return !!e.offsetParent || st.position === 'fixed';
    };
    const cile = [...document.querySelectorAll('a[href], button, summary, select, [role="button"]')]
      .filter(vidno);
    const podleRodice = new Map();
    cile.forEach((e) => {
      const k = e.parentElement;
      if (!k) return;
      if (!podleRodice.has(k)) podleRodice.set(k, []);
      podleRodice.get(k).push(e);
    });
    const nalez = [];
    const jmeno = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0])
      + ' „' + (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 18) + '"';
    podleRodice.forEach((skupina) => {
      for (let i = 0; i < skupina.length; i++) for (let j = i + 1; j < skupina.length; j++) {
        const a = skupina[i].getBoundingClientRect(), b = skupina[j].getBoundingClientRect();
        const px = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const py = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (px > 1 && py > 1) nalez.push(`${jmeno(skupina[i])} × ${jmeno(skupina[j])} = ${Math.round(px)}×${Math.round(py)} px`);
      }
    });
    return { cilu: cile.length, nalez };
  });
  const bezZasahu = await prekryvy(p);
  // PŘEDPOKLAD: bez terčů by kontrola prošla naprázdno
  pravda('na úvodní stránce je co měřit (dotykové terče)', bezZasahu.cilu > 20,
    `terčů ${bezZasahu.cilu}`);
  pravda('žádná dvě sousední tlačítka se nepřekrývají',
    bezZasahu.nalez.length === 0, bezZasahu.nalez.slice(0, 4).join('\n      '));
  /* ZÁMĚRNÁ SABOTÁŽ: vrátíme přesně to, co vadu dělalo — záporný svislý
     okraj u ovládání nad výpisem. Bez tohohle kroku by se nepoznalo,
     jestli kontrola něco hlídá, nebo jen prošla. */
  await p.evaluate(() => {
    const st = document.createElement('style');
    st.id = 'sabotaz';
    /* Úzký pruh je součást sabotáže: vada se projeví, teprve když se
       tlačítka zalomí pod sebe. V téhle chvíli jsou ve výpisu jen dvě
       („Stáhnout tabulku" a „Rychlý výběr") a ta se na 390 px vejdou
       vedle sebe — bez zúžení by tedy sabotáž nic nevyrobila a kontrola
       by se tvářila bezzubě, přestože bezzubá není. */
    st.textContent = '.mc-akce{display:block !important; max-width:170px !important;'
      + ' overflow:visible !important;}'
      + ' .mc-nastroj{margin-top:-8px !important; margin-bottom:-8px !important;}';
    document.head.appendChild(st);
    /* Mezery mezi tlačítky patří k sabotáži, ne k ozdobě: bez nich nemá
       řádek kde zalomit, tlačítka by přetekla do strany a NEPŘEKRÝVALA
       by se. Napoprvé jsem je zapomněl a sabotáž nic nevyrobila —
       vypadalo to, že kontrola je bezzubá, a přitom byla špatně
       postavená sabotáž. Takhle je to přesně ten původní stav:
       tlačítka v textovém toku, zalomená pod sebe, se záporným okrajem. */
    document.querySelectorAll('.mc-akce .mc-nastroj').forEach((b, i) => {
      if (i) b.parentNode.insertBefore(document.createTextNode(' '), b);
    });
  });
  const seZasahem = await prekryvy(p);
  await p.evaluate(() => {
    const st = document.getElementById('sabotaz'); if (st) st.remove();
    const a = document.querySelector('.mc-akce');
    if (a) [...a.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  });
  pravda('a kdyby se vrátil záporný okraj, kontrola to pozná',
    seZasahem.nalez.length > 0,
    'po sabotáži se nenašel žádný průnik — kontrola je bezzubá');
  await ctx.close();
}

/* --- PRUH „NAPOSLEDY PROHLÉDNUTÉ" MUSÍ BÝT VIDĚT --------------------
 *
 * Stížnost: „to samé by chtělo i u naposledy prohlédnutých, chce to
 * nějak zvýraznit." Pruh neměl vlastní plochu a splýval s okolím.
 * Pak přišla stížnost opačná — „je to moc velké" — a pruh se přestěhoval
 * nahoru nad výpis. Tam velký být nesmí: každý jeho pixel odsouvá první
 * nabídku. Nadpis proto zdrobněl na 13 px (nahoře s ním nic nesoutěží)
 * a měří se místo toho VÝŠKA celého pruhu. Kolik to dělá první nabídce,
 * hlídá test-prvni-obrazovka.
 * A druhá, horší půlka: řádek se posouvá do strany, posuvník je schovaný
 * a ze čtyř prohlédnutých byly na telefonu vidět dvě (naměřeno 438 px za
 * pravou hranou). Nic o zbytku neřeklo. Proto je v nadpisu počet a za
 * hranou stín.
 */
{
  const { ctx, p } = await otevri('index.html', 390, 844);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const klice = (() => {
    const d = JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8')).opportunities || [];
    return d.filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number' && x.price > 0)
      .slice(0, 5)
      .map((x) => [x.place || '', x.parcel || '', x.okres || '', x.lat.toFixed(3), x.lng.toFixed(3)].join('|'));
  })();
  await p.evaluate((k) => { try { localStorage.setItem('pk_recent_v1', JSON.stringify(k)); } catch (e) {} }, klice);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#recent-strip .rs-chip', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(900);
  const pruh = await p.evaluate(() => {
    const el = document.getElementById('recent-strip');
    const hd = document.querySelector('.rs-head');
    const row = document.querySelector('.rs-row');
    if (!el || !hd || !row) return null;
    const vyp = document.querySelector('.map-count');
    const cislo = (s) => parseFloat(s) || 0;
    return {
      skryty: el.hidden,
      cipu: row.querySelectorAll('.rs-chip').length,
      pocetVNadpisu: (document.querySelector('.rs-pocet') || { textContent: '' }).textContent.trim(),
      pismoNadpisu: cislo(getComputedStyle(hd).fontSize),
      pismoVypisu: vyp ? cislo(getComputedStyle(vyp).fontSize) : 0,
      vyskaPruhu: Math.round(el.getBoundingClientRect().height),
      vyskaCipu: Math.round(row.querySelector('.rs-chip').getBoundingClientRect().height),
      maPlochu: getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)',
      prectiva: Math.round(row.scrollWidth - row.clientWidth),
      tridy: row.className,
    };
  });
  pravda('pruh „Naposledy prohlédnuté" se ukázal (jinak není co měřit)',
    !!pruh && pruh.skryty === false && pruh.cipu >= 3, JSON.stringify(pruh));
  if (pruh) {
    /* Nahoře nad výpisem je každý pixel vidět. Naměřeno: s řádky
       a náhledem 48 px má pruh 109 px; s původními kartami měl 235
       a první nabídka kvůli němu začínala až na 606 px. Mez 150 nechá
       místo na delší jméno obce, ale velké karty neunese. */
    pravda('pruh zůstal nízký (nahoře nad výpisem je každý pixel vidět)',
      pruh.vyskaPruhu <= 150,
      `pruh je vysoký ${pruh.vyskaPruhu} px, čip ${pruh.vyskaCipu} px`);
    pravda('a jeho nadpis je pořád čitelný, ne drobek',
      pruh.pismoNadpisu >= 12, `nadpis má ${pruh.pismoNadpisu} px`);
    pravda('a pruh má vlastní plochu, ať nesplývá s okolím', pruh.maPlochu,
      'pozadí je průhledné');
    pravda('a v nadpisu stojí, kolik jich je', String(pruh.cipu) === pruh.pocetVNadpisu,
      `čipů ${pruh.cipu}, v nadpisu „${pruh.pocetVNadpisu}"`);
    // PŘEDPOKLAD: bez přetečení by kontrola stínu nic neznamenala
    pravda('řádek opravdu přetéká za hranu (jinak se stín nemá proč ukázat)',
      pruh.prectiva > 40, `za hranou ${pruh.prectiva} px`);
    pravda('a je za ní stín, který říká, že to pokračuje',
      /je-dal/.test(pruh.tridy), `třídy „${pruh.tridy}"`);
    const naKonci = await p.evaluate(async () => {
      const row = document.querySelector('.rs-row');
      row.scrollLeft = row.scrollWidth;
      row.dispatchEvent(new Event('scroll'));
      /* Obsluha přepíná třídy SYNCHRONNĚ (rsStin v js/main.js), takže
         po dispatchEvent je hotovo — čekat 120 ms nebylo na co. */
      return row.className;
    });
    pravda('a na konci řádku stín zmizí (neslibuje, co tam není)',
      !/je-dal/.test(naKonci) && /je-zpet/.test(naKonci), `třídy „${naKonci}"`);
  }
  await ctx.close();
}

/* --- 6b) A TÝŽ METR NA ZBYTEK WEBU -----------------------------------
 *
 * Mez 44 px se měřila JEN na úvodní stránce, takže na ostatních o ní
 * nikdo nevěděl. Změřeno na 390×844: hlídání mělo tlačítka 40 px,
 * upozornění 39, odhlášení v profilu 34, drobečková cesta 27, jméno
 * kraje v rozcestníku 24, odkaz zpět na stránce pozemku 22 a ovládání
 * mapy 31–36 px — a to jsou prvky, kterými se mapa na telefonu jedině
 * ovládá. Stránky za přihlášením se musí otevřít přihlášené, jinak by
 * se měřila jen přihlašovací karta.
 */
{
  const DATA_H = { updated: '2026-01-01', opportunities: [
    { place: 'Kolín', okres: 'Kolín', type: 'sale', parcel: '1/1', druh: 'orná půda',
      area: 1200, price: 400000, lat: 50.02, lng: 15.20, extra: 'inzerát', site: ['elektrina'] },
  ] };
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ', permissions: [] });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  await ctx.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: JSON.stringify(DATA_H) }));
  await ctx.route('**/data/user-listings.json*', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(() => {
    localStorage.setItem('pk_auth', JSON.stringify({ access_token: 'tok-majitel',
      refresh_token: 'ref-majitel', user: { id: '11111111-1111-4111-8111-111111111111' } }));
  });
  const p2 = await ctx.newPage();
  const STRANKY = ['hlidani.html', 'zpravy.html', 'muj-inzerat.html',
    'pridat.html', 'pozemek.html?ll=50.02,15.20', 'pozemky-podle-okresu.html',
    'kontakt.html', 'cena-pozemku.html',
    /* STRÁNKA S VÝPISEM NABÍDEK TU CHYBĚLA, a je to nejčastější tvar
       obsahu na webu (2 164 řádků na 92 stránkách). Rozcestník okresů
       vypadá podobně, ale nese jen jména okresů — odkaz na zdroj,
       odznak typu ani cena v něm nejsou. Díky tomu uniklo, že
       „Zdroj ↗" měl 21 px. */
    'pozemky-okres-kolin.html', 'pozemky-do-500-tisic.html'];
  const nalezy = [];
  const nalezyKlavesnice = [];
  for (const stranka of STRANKY) {
    await p2.goto(`${BASE}/${stranka}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await domUtichlo(p2, 350);
    // Sbalené sekce se rozbalí — zavřený blok nemá rozměr a měření by ho minulo.
    await p2.evaluate(() => { document.querySelectorAll('details').forEach((x) => { x.open = true; }); });
    await domUtichlo(p2, 200);
    const male = await p2.evaluate(() => {
      /* „linklike" z výjimek odešel: tahle třída nese „Odhlásit" a měla
         22 px, tedy polovinu normy. Dnes má pod (hover:none) 44 px, takže
         výjimku nepotřebuje — a výjimka, kterou nic nepotřebuje, jen
         zakrývá další takový případ.

         A ze stejného důvodu odešly i „opp-fav" a „opp-skryt". Byly to
         holé ikonky na kartě (34 a 28 px) a výjimku měly proto, že měly
         větší klikací obálku. Od chvíle, kdy u obou stojí slovo
         („Skrýt", „Uložit"), mají pod dotykem 44 px samy o sobě —
         naměřeno 80×44 a 88×44. Výjimka už nekryje nic.

         Zbývají dvě, u nichž 44 px nemá smysl: skip-link je pro čtečky
         a logo je nadpis s odkazem. */
      const VYJIMKY = ['skip-link', 'logo'];
      const ven = [];
      document.querySelectorAll('a[href], button, summary, select, label.chip-check').forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        if (e.closest('details:not([open])')) return;
        if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
        if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') return;
        if (VYJIMKY.some((k) => e.classList.contains(k))) return;
        if (r.height >= 44) return;
        ven.push(e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]
          + ' „' + (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 20)
          + '" ' + Math.round(r.height) + ' px');
      });
      return [...new Set(ven)];
    });
    male.forEach((m) => nalezy.push(`${stranka}: ${m}`));

    /* A CO JDE KLEPNOUT, MUSÍ JÍT I KLÁVESNICÍ. Volby „Musí mít"
       u hlídání (Elektřina, Voda, …) byly obyčejné <span> s obsluhou
       klepnutí: myší ano, klávesnicí nijak, a čtečka je četla jako holý
       text bez stavu — přitom je to půlka toho, co hlídání umí. Hledá se
       to podle kurzoru: co má tvar ruky, na to člověk klepne. */
    const bezKlavesnice = await p2.evaluate(() => {
      const FOKUS = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
      const ven = [];
      document.querySelectorAll('*').forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return;
        if (!e.offsetParent) return;
        if (getComputedStyle(e).cursor !== 'pointer') return;
        if (e.matches(FOKUS) || e.closest(FOKUS)) return;
        if (e.querySelector(FOKUS)) return;
        /* Popisek s „for" ovládá pole, které zaměřit jde — na ten se
           klávesnicí dostat netřeba, stačí na jeho pole. */
        const l = e.tagName === 'LABEL' ? e : e.closest('label[for]');
        if (l && l.getAttribute('for')) {
          const cil = document.getElementById(l.getAttribute('for'));
          if (cil && cil.matches(FOKUS)) return;
        }
        ven.push(e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]
          + ' „' + (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 18) + '"');
      });
      return [...new Set(ven)];
    });
    bezKlavesnice.forEach((m) => nalezyKlavesnice.push(`${stranka}: ${m}`));
  }
  /* Ať kontrola není prázdná: na těch stránkách musí něco měřitelného
     vůbec být. Kdyby se neotevřely (třeba kvůli přihlášení), našlo by se
     nula prvků a kontrola níž by mlčela. */
  const merenych = await p2.evaluate(() => document.querySelectorAll('a[href], button').length);
  pravda('poslední z procházených stránek má co měřit', merenych > 3,
    `měřitelných prvků: ${merenych}`);
  pravda(`ovládání se dá trefit prstem i mimo úvodní stránku (${STRANKY.length} stránek)`,
    nalezy.length === 0, nalezy.slice(0, 8).join(' | '));
  pravda(`a co jde klepnout, jde i klávesnicí (${STRANKY.length} stránek)`,
    nalezyKlavesnice.length === 0, nalezyKlavesnice.slice(0, 8).join(' | '));
  await ctx.close();
}

/* --- 6a2) CO JE VIDĚT, MUSÍ JÍT PŘEČÍST ------------------------------
 *
 * Mez 44 px výš hlídá, co jde trefit prstem. Druhá polovina téhož je,
 * jestli se to dá přečíst. Na telefonu se 27. 10. měřilo, kde stojí
 * VĚTA (dvanáct znaků a víc) pod dvanácti pixely — jedenáctky nesou
 * po webu štítky, čísla os grafu a značku „↗" u odkazu ven, a tam je
 * drobné písmo záměr, protože se to nečte, to se pozná.
 *
 * Nález byl jediný: „pořadí se střídá každý den" pod řádkem s počtem
 * nabídek mělo 11 px. Byl to zbytek doby, kdy poznámka stála v řádku
 * a musela se do něj vejít; dnes má vlastní řádek, takže se zmenšovat
 * nemá proč. Kontrola drží, že další takové místo nevznikne.
 */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const p3 = await ctx.newPage();
  const STRANKY = ['index.html', 'pozemky-okres-kolin.html', 'data.html', 'porovnani.html',
    'cena-pozemku.html', 'nove-pozemky.html', 'kolik-stoji-koupe-pozemku.html', 'kontakt.html'];
  const drobne = [];
  let vetCelkem = 0;
  for (const stranka of STRANKY) {
    await p3.goto(`${BASE}/${stranka}`, { waitUntil: 'load' }).catch(() => {});
    await domUtichlo(p3, 400);
    const v = await p3.evaluate(() => {
      const male = []; let vet = 0;
      document.querySelectorAll('body *').forEach((e) => {
        if (e.children.length) return;                 // měří se list, ne obal
        const t = (e.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.length < 12) return;                     // štítek, číslo, značka — ne věta
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || !e.getClientRects().length) return;
        vet++;
        const fs = parseFloat(cs.fontSize);
        if (fs >= 12) return;
        male.push(e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]
          + ' „' + t.slice(0, 24) + '" ' + fs + 'px');
      });
      return { male: [...new Set(male)], vet };
    });
    vetCelkem += v.vet;
    v.male.forEach((m) => drobne.push(`${stranka}: ${m}`));
  }
  // PŘEDPOKLAD: bez vykreslených vět by kontrola níž prošla naprázdno
  pravda('na procházených stránkách se našly věty k měření', vetCelkem > 100,
    `vět: ${vetCelkem}`);
  pravda(`žádná věta na telefonu není pod 12 px (${STRANKY.length} stránek)`,
    drobne.length === 0, drobne.slice(0, 8).join(' | '));
  await ctx.close();
}

/* --- 6b2) NAŠEPTÁVAČ U HLEDÁNÍ --------------------------------------
 *
 * Objeví se až při psaní, takže ho měření stránky minulo — a je to
 * hlavní způsob, jak si na telefonu vybrat obec. Řádky měly 38 px;
 * netrefený řádek tu znamená jinou vesnici, ne jen nepřesnost.
 */
{
  const { ctx, p: p5 } = await otevri('index.html', 390, 844);
  await rozbalHledani(p5);
  await pripravenoVypis(p5); await domUtichlo(p5, 300);
  await p5.fill('#map-search', 'Kol');
  await p5.waitForTimeout(1200);
  const v = await p5.evaluate(() => {
    const n = document.getElementById('map-search-navrhy');
    if (!n || n.hidden) return null;
    const polozky = [...n.querySelectorAll('li')];
    return { pocet: polozky.length,
      male: polozky.map((e) => ({ t: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20),
        v: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.v < 44) };
  });
  pravda('našeptávač se po napsání obce otevřel (jinak zkouška nic neměří)',
    !!v && v.pocet > 0, v ? `návrhů: ${v.pocet}` : 'seznam návrhů se neukázal');
  if (v) {
    pravda('a jeho řádky se dají trefit prstem (44 px)', v.male.length === 0,
      v.male.map((x) => `„${x.t}" ${x.v} px`).join(' | '));
  }
  await ctx.close();
}

/* --- 6b3) FORMULÁŘ „NOVÉ HLÍDÁNÍ" ------------------------------------
 *
 * Volby „Musí mít" (Elektřina, Voda, …) byly obyčejné <span> s obsluhou
 * klepnutí: myší ano, klávesnicí nijak, a čtečka je četla jako holý text
 * bez stavu — přitom je to půlka toho, co hlídání umí.
 *
 * Formulář je ve druhé záložce, takže ho procházení stránek nevidí: kdo
 * má uložené hlídání, tomu se otevře seznam. Zkouška proto na tu záložku
 * napřed klepne — jinak měří skrytý panel, což se mi taky stalo a prošlo
 * to i se sabotáží.
 */
{
  /* Vlastní okno: hlidani.html ukáže bez přihlášení přihlašovací kartu,
     ne formulář — a kontrola by měřila ji. */
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ', permissions: [] });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  await ctx.addInitScript(() => {
    localStorage.setItem('pk_auth', JSON.stringify({ access_token: 'tok-majitel',
      refresh_token: 'ref-majitel', user: { id: '11111111-1111-4111-8111-111111111111' } }));
  });
  const p6 = await ctx.newPage();
  await p6.goto(`${BASE}/hlidani.html`, { waitUntil: 'domcontentloaded' });
  await p6.waitForTimeout(2600);
  await p6.evaluate(() => {
    const t = document.querySelector('.hl-tab[data-zalozka="nove"]');
    if (t) t.click();
  });
  await p6.waitForTimeout(900);
  const v = await p6.evaluate(() => {
    const FOKUS = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
    const chipy = [...document.querySelectorAll('.hl-chip')].filter((e) => e.offsetParent);
    const bezKlaves = chipy.filter((e) => !e.matches(FOKUS) && !e.closest(FOKUS));
    const male = chipy.filter((e) => e.getBoundingClientRect().height < 44)
      .map((e) => (e.textContent || '').trim().slice(0, 14) + ' ' + Math.round(e.getBoundingClientRect().height) + ' px');
    const bezStavu = chipy.filter((e) => !e.hasAttribute('aria-pressed'));
    return { pocet: chipy.length, bezKlaves: bezKlaves.length, male, bezStavu: bezStavu.length };
  });
  pravda('formulář „Nové hlídání" se otevřel a volby „Musí mít" jsou vidět',
    v.pocet >= 5, `voleb: ${v.pocet} — bez nich kontroly níž nic neměří`);
  pravda('a dají se zapnout klávesnicí, ne jen myší', v.bezKlaves === 0,
    `${v.bezKlaves} z ${v.pocet} voleb se nedá zaměřit`);
  pravda('a čtečka u nich pozná, jestli jsou zapnuté', v.bezStavu === 0,
    `${v.bezStavu} z ${v.pocet} voleb nemá aria-pressed`);
  pravda('a dají se trefit prstem (44 px)', v.male.length === 0, v.male.join(' | '));
  await ctx.close();
}

/* --- 6c) VÝBĚR OKOLÍ SE OVLÁDÁ JEDINĚ PRSTEM -------------------------
 *
 * Dialog „Pozemky v okolí" se otevře až po klepnutí, takže ho měření
 * stránky minulo — a přitom v něm bylo pod mírou úplně všechno:
 * přepínače okruhu 37 px, křížek 38, zoom mapy 30×30. Zrovna na jeho
 * ovládání přišly stížnosti.
 *
 * Zvětšit se přitom musí ŠTÍTEK, ne jen nápis v něm: klikací je
 * průhledné políčko natažené přes štítek, takže výška nápisu s ním nehne.
 */
{
  const { ctx, p: p3 } = await otevri('index.html', 390, 844);
  await rozbalHledani(p3);
  await p3.waitForTimeout(3200);
  const jeTlacitko = await p3.evaluate(() => !!document.querySelector('.map-near-btn'));
  pravda('tlačítko „Pozemky v okolí" na úvodní stránce je', jeTlacitko,
    'bez něj se výběr okolí neotevře a kontrola níž nic nezměří');
  if (jeTlacitko) {
    await p3.click('.map-near-btn');
    await p3.waitForTimeout(1800);
    const male = await p3.evaluate(() => {
      const ov = document.querySelector('.vm-ov');
      if (!ov) return null;
      const ven = [];
      ov.querySelectorAll('a[href], button, label, input, summary').forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
        if (r.height >= 44) return;
        ven.push(e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]
          + ' „' + (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 16)
          + '" ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      return { pocet: ov.querySelectorAll('a[href], button, label, input').length, male: [...new Set(ven)] };
    });
    pravda('výběr okolí se otevřel a má co měřit', !!male && male.pocet > 3,
      male ? `ovládacích prvků: ${male.pocet}` : 'dialog .vm-ov se neotevřel');
    if (male) {
      pravda('a všechno se v něm dá trefit prstem (44 px)', male.male.length === 0,
        male.male.join(' | '));
    }
  }
  await ctx.close();
}

/* --- 6d) MAPA NA STRÁNCE POZEMKU SE STAVÍ AŽ NA DOHLED ---------------
 *
 * Proto ji měření stránky nevidělo: v okamžiku, kdy se měřilo, tam
 * mapa ještě nebyla. Změřeno po doscrollování: přepínač podkladu 31 px,
 * vrstev 34, zvětšení 36, zoom 30×30 a posuvník průhlednosti vrstvy
 * 16 px — do šestnácti pixelů se prstem netrefí nikdo, a je to jediný
 * způsob, jak si prohlédnout, co je pod úřední vrstvou.
 */
{
  /* Skutečný pozemek z dat, ne vymyšlené souřadnice: bez nálezu se
     stránka vůbec nevykreslí a mapa nevznikne — kontrola by pak měřila
     prázdno (což se mi taky povedlo, než to pojistka ukázala). */
  const vzorek = (JSON.parse(readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8')).opportunities || [])
    .find((x) => typeof x.lat === 'number' && typeof x.lng === 'number' && x.price > 0);
  const klicVzorku = [vzorek.place || '', vzorek.parcel || '', vzorek.okres || '',
    vzorek.lat.toFixed(3), vzorek.lng.toFixed(3)].join('|');
  const { ctx, p: p4 } = await otevri(
    `pozemek.html?p=${encodeURIComponent(klicVzorku)}&ll=${vzorek.lat},${vzorek.lng}`, 390, 844);
  await p4.waitForTimeout(2000);
  await p4.locator('#pzm').scrollIntoViewIfNeeded().catch(() => {});
  await p4.waitForTimeout(4000);
  const v = await p4.evaluate(() => {
    const ven = [];
    document.querySelectorAll('.pzm a[href], .pzm button, .pzm label, .pzm input, .leaflet-control a').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return;
      /* Uvedení autorů mapové knihovny je povinná drobnost v rohu, ne
         ovládání — na tu se neklepe a zvětšovat ji nemá smysl. */
      if (e.closest('.leaflet-control-attribution')) return;
      /* Štítek u posuvníku je jen slovo; chytá se samotný posuvník. */
      if (e.tagName === 'LABEL' && e.querySelector('input')) return;
      if (r.height >= 44) return;
      ven.push(e.tagName.toLowerCase() + '.' + String(e.className || '').split(' ')[0]
        + ' „' + (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 16)
        + '" ' + Math.round(r.height) + ' px');
    });
    return { vsech: document.querySelectorAll('.pzm a[href], .pzm button, .pzm input').length, male: [...new Set(ven)] };
  });
  pravda('mapa na stránce pozemku se postavila a má co měřit', v.vsech > 3,
    `ovládacích prvků v mapě: ${v.vsech}`);
  pravda('a její ovládání se dá trefit prstem (44 px)', v.male.length === 0,
    v.male.join(' | '));

  /* HLAVIČKA JE NAHOŘE, TAK AŤ JE NAHOŘE I NA PLÁTNĚ. Měla z-index 1000 —
     jenže přesně tolik si dává Leaflet na ovládání mapy (.leaflet-top
     i .leaflet-bottom), a při shodě rozhoduje pořadí v dokumentu: mapa
     je níž, takže vyhrála a zoom se kreslil přes logo. Měří se to
     jediným pravdivým způsobem: co je na daném bodě opravdu navrchu.

     Projíždí se DVĚ polohy — mapa horním i dolním okrajem pod hlavičkou.
     Ovládání mapy sedí v rozích a při jedné poloze se hlavičky dotýkají
     jen ty horní, při druhé jen ty dolní; s jedinou polohou by zkouška
     po přesunu zoomu do jiného rohu tiše přestala měřit cokoli. */
  let potkalo = 0;
  const cizi = [];
  for (const kam of ['horni', 'dolni']) {
    await p4.evaluate((k) => {
      /* Mapa, ne celý panel: #pzm nese pod mapou ještě přepínače vrstev
         a posuvník průhlednosti, takže podle jeho spodního okraje by
         mapa skončila nad oknem a s hlavičkou by se nepotkala. */
      const m = document.querySelector('#pzm .leaflet-container') || document.getElementById('pzm');
      if (!m) return;
      const r = m.getBoundingClientRect();
      window.scrollBy(0, k === 'horni' ? r.top - 20 : r.bottom - 60);
    }, kam);
    /* Při rolování hlavička zhasíná (a s ní ztrácí i pointer-events),
       takže dokud se nevrátí, ukazoval by elementFromPoint mapu i na
       zdravém webu. Měří se až rozsvícená hlavička. */
    await p4.waitForFunction(
      () => !document.querySelector('header').classList.contains('hl-zhasnuta'),
      null, { timeout: 5000 }).catch(() => {});
    await p4.waitForTimeout(500);
    const v2 = await p4.evaluate((k) => {
      const hl = document.querySelector('header');
      if (!hl) return { ovl: 0, cizi: [] };
      const h = hl.getBoundingClientRect();
      /* Kolik ovládacích prvků mapy do pruhu hlavičky vůbec zasahuje —
         bez nich není co překrývat a kontrola by prošla i rozbitá. */
      let ovl = 0;
      document.querySelectorAll('.leaflet-control').forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width > 0 && r.top < h.bottom && r.bottom > h.top) ovl++;
      });
      const ven = [];
      for (let x = 6; x < h.width; x += 18) {
        for (let y = Math.round(h.top) + 4; y < h.bottom - 2; y += 8) {
          const e = document.elementFromPoint(x, y);
          if (!e || hl.contains(e)) continue;
          ven.push(k + ': ' + e.tagName.toLowerCase() + '.'
            + String(e.className || '').split(' ')[0] + ' na [' + x + ',' + Math.round(y) + ']');
        }
      }
      return { ovl, cizi: [...new Set(ven)] };
    }, kam);
    potkalo += v2.ovl;
    cizi.push(...v2.cizi);
  }
  pravda('ovládání mapy se s hlavičkou opravdu potkalo (jinak zkouška nic neměří)',
    potkalo > 0, 'v žádné z obou poloh nezasahoval do pruhu hlavičky ani jeden prvek mapy');
  pravda('a nic se přes hlavičku nekreslí', cizi.length === 0,
    `navrchu je místo hlavičky: ${cizi.slice(0, 5).join(', ')}`);
  await ctx.close();
}

// --- 7) Úvod na telefonu nedrží hledání pod obzorem -------------------
/* Na displeji 320×568 bylo pole „Hledat obec" až v 72 % výšky obrazovky.
   Člověk, který přišel hledat pozemek, se k hledání dostal jako
   k poslednímu. */
for (const [w, h] of [[320, 568], [375, 667], [390, 844]]) {
  const { ctx, p } = await otevri('index.html', w, h);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const v = await p.evaluate(() => {
    const e = document.getElementById('map-search');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { horni: Math.round(r.top + scrollY), okno: innerHeight };
  });
  pravda(`hledání je na stránce (${w}×${h})`, !!v, 'pole #map-search chybí');
  if (v) {
    const podil = Math.round(100 * v.horni / v.okno);
    /* Strop je 60 %, ne 56 %: v úvodu je zpátky nadstavec i proužek
       s živými údaji (schovat je znamenalo nechat tam prázdnou díru).
       Naměřeno s nimi: 320×568 → 58 %, 375×667 → 50 %, 390×844 → 40 %.
       Kdyby někdo přidal do úvodu další řádek, tahle mez to zachytí. */
    pravda(`hledání je v horních 60 % obrazovky (${w}×${h})`, podil <= 60,
      `pole začíná v ${podil} % výšky (${v.horni} z ${v.okno} px) — před ním je moc úvodu`);
  }
  await ctx.close();
}

// --- 8) Dražba po termínu: zmizí, a je napsáno proč -------------------
/* Nedalo se poznat, co se stane s dražbou, která proběhla. Seznam ji jen
   odsunul dolů a odznak „proběhlo" si člověk musel najít sám; na stránce
   pozemku se blok s termínem prostě vynechal, takže tam o tom nepadlo
   slovo. Prošlá dražba už není příležitost — dražit se nedá.

   V ostrých datech žádná prošlá není (robot bere jen aktivní), takže se
   tu podstrkují vlastní: jinak by kontrola mlčela a tvářila se spokojeně. */
{
  const dnes = new Date();
  const posun = (dni) => { const d = new Date(dnes); d.setDate(d.getDate() + dni);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const data = { updated: posun(0), opportunities: [
    { place: 'Budoucí', okres: 'Kolín', type: 'drazba', parcel: '1/1', druh: 'orná půda',
      area: 2000, price: 300000, lat: 50.02, lng: 15.20, extra: 'dražba ' + posun(20) },
    { place: 'Prošlá', okres: 'Kolín', type: 'drazba', parcel: '2/2', druh: 'orná půda',
      area: 2000, price: 300000, lat: 50.04, lng: 15.22, extra: 'dražba ' + posun(-9) },
    { place: 'Prodej', okres: 'Kolín', type: 'sale', parcel: '3/3', druh: 'orná půda',
      area: 2000, price: 300000, lat: 50.06, lng: 15.24, extra: 'inzerát' },
  ] };
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'cs-CZ', permissions: [] });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1') return r.continue();
    if (LEAFLET && /unpkg\.com\/leaflet@/.test(r.request().url())) {
      const f = path.join(LEAFLET, path.basename(u.pathname));
      if (existsSync(f)) return r.fulfill({ status: 200,
        contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
    }
    if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    return r.abort();
  });
  await ctx.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: JSON.stringify(data) }));
  await ctx.route('**/data/user-listings.json*', (r) => r.fulfill({ status: 200,
    contentType: 'application/json', body: '[]' }));
  await ctx.route(`${BASE}/index.html`, async (r) => {
    const o = await r.fetch();
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
      body: (await o.text()).replace(/\s+integrity="[^"]*"/g, '') });
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3600);
  // Nářadí výpisu („Dražby po termínu") je v mapovém pohledu skryté.
  await naSeznam(p);
  const cti = () => p.evaluate(() => ({
    obce: [...document.querySelectorAll('.opp-item')].map((e) => (e.querySelector('.opp-place') || e).textContent.trim().slice(0, 30)),
    karet: document.querySelectorAll('.opp-item').length,
    tlacitko: (document.querySelector('#mc-prosle') || {}).textContent || '',
    vse: (() => { const b = document.querySelector('.filter-chip[data-type="all"] .chip-n');
      return b ? +b.textContent.replace(/[^\d]/g, '') : null; })(),
  }));
  const pred = await cti();
  pravda('dražba po termínu se do výpisu nedostane',
    pred.karet === 2 && !pred.obce.join(' ').includes('Prošlá'),
    `ve výpisu je ${pred.karet} karet: ${pred.obce.join(', ')}`);
  pravda('a nepočítá se ani do čísel u kategorií', pred.vse === 2, `„Vše" hlásí ${pred.vse}`);
  // Tohle je to jádro: nemá tiše zmizet, má být napsané, že zmizela.
  pravda('nad seznamem je napsané, kolik jich je stranou',
    /po termínu \(1\)/.test(pred.tlacitko), `tlačítko hlásí „${pred.tlacitko.trim()}"`);
  if (pred.tlacitko) {
    await p.click('#mc-prosle');
    await p.waitForTimeout(900);
    const po = await cti();
    pravda('a dají se zobrazit', po.karet === 3 && po.obce.join(' ').includes('Prošlá'),
      `po klepnutí je ve výpisu ${po.karet} karet: ${po.obce.join(', ')}`);
    pravda('a zase schovat', /Schovat/.test(po.tlacitko), `tlačítko hlásí „${po.tlacitko.trim()}"`);
  }
  await ctx.close();
}

/* --- NÁHLED, KTERÝ JE AŽ POD TLAČÍTKEM, JE K NIČEMU -----------------
 *
 * Karty s náhledem („Takhle bude nabídka vypadat" a „Kde se pozemek
 * ukáže") jsou ve zdroji v bočním panelu. Ten se na mobilu skládá POD
 * formulář, takže tam obě skončí až za tlačítkem „Zveřejnit" — a náhled,
 * který člověk uvidí teprve po odeslání, nemá smysl. js/pridat.js je
 * proto na úzké obrazovce přesouvá do toku formuláře.
 *
 * Naměřeno na 390 px, než se to spravilo: stránka 6 470 px vysoká,
 * „Kde se pozemek ukáže" na 4 033 px, tlačítko na 3 892 px. Tuhle chybu
 * jsem si přivezl sám, když jsem tu kartu přidal — v panelu vypadala
 * správně, na telefonu byla pod odesláním.
 */
for (const [w, h] of [[390, 844], [360, 780]]) {
  const { ctx, p } = await otevri('pridat.html', w, h);
  await rozbalHledani(p);
  /* Formulář je za přihlášením — bez sezení by se neukázal a kontrola
     by měřila prázdnou stránku. */
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('pk_auth', JSON.stringify({ access_token: 't', refresh_token: 'r',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '11111111-1111-4111-8111-111111111111', email: 'majitel@parcelka.test' } }));
    } catch (e) {}
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  await p.fill('#p-obec', 'Kolín').catch(() => {});
  await p.fill('#p-okres', 'Kolín').catch(() => {});
  await p.waitForTimeout(2400);
  const v = await p.evaluate(() => {
    const y = (s) => { const e = document.querySelector(s); if (!e) return null;
      const r = e.getBoundingClientRect(); return r.height ? Math.round(r.top + window.scrollY) : null; };
    return { odeslat: y('#form-prodej button[type="submit"]'),
      nahled: y('#live-preview-card'), mapa: y('#mp-card'), obec: y('#p-obec') };
  });
  pravda(`${w} px: formulář je vidět (jinak zkouška nic neměří)`, v.obec !== null && v.odeslat !== null,
    JSON.stringify(v));
  if (v.odeslat !== null) {
    pravda(`${w} px: živý náhled je nad tlačítkem „Zveřejnit"`,
      v.nahled !== null && v.nahled < v.odeslat, `náhled ${v.nahled}, tlačítko ${v.odeslat}`);
    pravda(`${w} px: „kde se pozemek ukáže" je taky nad ním`,
      v.mapa !== null && v.mapa < v.odeslat, `karta ${v.mapa}, tlačítko ${v.odeslat}`);
  }
  await ctx.close();
}

/* A na velké obrazovce se obě karty vrátí do bočního panelu — jinak by
   se přesouvání jen posunulo do formuláře a panel zůstal prázdný. */
{
  const { ctx, p } = await otevri('pridat.html', 1280, 900);
  await rozbalHledani(p);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('pk_auth', JSON.stringify({ access_token: 't', refresh_token: 'r',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '11111111-1111-4111-8111-111111111111', email: 'majitel@parcelka.test' } }));
    } catch (e) {}
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  const v = await p.evaluate(() => ({
    nahled: !!document.querySelector('.add-aside #live-preview-card'),
    mapa: !!document.querySelector('.add-aside #mp-card'),
  }));
  pravda('1280 px: obě karty jsou v bočním panelu', v.nahled && v.mapa, JSON.stringify(v));
  await ctx.close();
}

/* ---- Žádná karta nesmí zůstat v řádku sama ------------------------
   Tipů na dobrou koupi se vybírají tři nebo čtyři (víc se jich nebere,
   míň než tři se oddíl radši neukáže). Mřížka je ale „kolik se vejde",
   takže při třech sloupcích zůstal čtvrtý tip sám a vedle něj dvě
   třetiny prázdna — naměřeno: řádky 3 a 1, karta 296 px.
   Hlídá se NÁSLEDEK, ne počet sloupců: poslední řádek nesmí mít jednu
   kartu, když jich je nad mřížkou víc. */
for (const [w, h] of [[1440, 900], [1280, 900], [1100, 900], [1024, 900], [820, 900]]) {
  const { ctx, p } = await otevri('index.html', w, h);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const v = await p.evaluate(() => {
    const g = document.getElementById('deals-grid');
    if (!g || !g.children.length) return null;
    const radky = {};
    [...g.children].forEach((e) => { const t = Math.round(e.getBoundingClientRect().top); radky[t] = (radky[t] || 0) + 1; });
    const poradi = Object.keys(radky).map(Number).sort((a, b) => a - b).map((k) => radky[k]);
    return { karet: g.children.length, poradi,
      sirka: Math.round(g.children[0].getBoundingClientRect().width) };
  });
  /* Pojistka: bez vykreslených tipů by kontrola pod tím prošla naprázdno. */
  pravda(`${w} px: tipy na dobrou koupi se vůbec vykreslily`, !!(v && v.karet >= 3),
    v ? `karet ${v.karet}` : 'mřížka #deals-grid v DOMu není');
  if (v && v.karet >= 3) {
    const posledni = v.poradi[v.poradi.length - 1];
    pravda(`${w} px: a žádný tip nezůstal v řádku sám`,
      v.poradi.length === 1 || posledni > 1,
      `${v.karet} karet po řádcích ${v.poradi.join(' + ')}, karta ${v.sirka} px`);
  }
  await ctx.close();
}

/* ---- Výzva v prázdném oddílu patří POD text, ne vedle něj ----------
   Text i tlačítko byly inline-block, takže se na širokém okně srovnaly
   vedle sebe a dotýkaly se: odstavec končil na 814 px a tlačítko
   začínalo na 813. Na telefonu to vypadalo správně jen proto, že se to
   tam nevešlo. */
for (const [w, h] of [[1440, 900], [1280, 900], [390, 844]]) {
  const { ctx, p } = await otevri('index.html', w, h);
  await rozbalHledani(p);
  await pripravenoVypis(p); await domUtichlo(p, 300);
  const v = await p.evaluate(() => {
    const sp = document.querySelector('.odl-empty span'), bt = document.querySelector('.odl-empty-btn');
    if (!sp || !bt) return null;
    const a = sp.getBoundingClientRect(), c = bt.getBoundingClientRect();
    return { mezera: Math.round(c.top - a.bottom), stejnyRadek: Math.abs(c.top - a.top) < 30,
      sirkaKarty: Math.round((document.querySelector('.odl-empty') || sp).getBoundingClientRect().width) };
  });
  if (v) {    // oddíl se ukazuje jen dokud nejsou inzeráty od majitelů
    pravda(`${w} px: tlačítko v prázdném oddílu stojí pod textem`,
      !v.stejnyRadek && v.mezera >= 8,
      `mezera ${v.mezera} px, na stejném řádku ${v.stejnyRadek} (karta ${v.sirkaKarty} px)`);
  }
  await ctx.close();
}

/* ---- Obsah rádce vedle sazby --------------------------------------
   Čtecí sloupec má 656 px a obrazovka 1280; po stranách zbývalo přes
   500 px prázdna na dvanácti rádcovských stránkách. Obsah to místo
   využívá a zároveň dává dlouhému článku, co mu chybělo: přeskakování
   mezi oddíly.
   Hlídá se tu trojí, protože každé se už jednou pokazilo:
   · že se obsah vůbec postaví (staví ho skript, ne značky),
   · že NELEŽÍ PŘES TEXT — pravidlo `> *{grid-column:2}` váží víc než
     samotné `.obsah{grid-column:1}` a obsah se vykreslil přes článek,
   · že úvodní pás stojí na TÉŽE svislici jako text pod ním; než se
     srovnal, začínal nadpis na 312 px a článek na 438. */
{
  const CLANKY = readdirSync(KOREN).filter((f) => f.endsWith('.html') &&
    /class="add-card clanek"/.test(readFileSync(path.join(KOREN, f), 'utf8'))).sort();
  pravda('rádcovské stránky se našly (jinak zkouška nic neměří)',
    CLANKY.length >= 8, `nalezeno ${CLANKY.length}`);

  for (const sirka of [1280, 1024]) {
    const ceka = sirka >= 1100;
    let bezObsahu = [], prekryv = [], jinaSvislice = [], malo = [], mrtvyOdkaz = [];
    for (const s of CLANKY) {
      const { ctx, p } = await otevri(s, sirka, 900);
  await rozbalHledani(p);
      await p.waitForTimeout(500);
      const v = await p.evaluate(() => {
        const o = document.querySelector('.obsah');
        const videt = !!o && getComputedStyle(o).display !== 'none';
        const sec = document.querySelector('.clanek .rules-sect');
        const h1 = document.querySelector('.add-hero h1');
        const le = (e) => e ? Math.round(e.getBoundingClientRect().left) : null;
        const odkazy = o ? [...o.querySelectorAll('a')].map((a) => a.getAttribute('href')) : [];
        return { videt, polozek: odkazy.length,
          slepe: odkazy.filter((h) => !h || !document.querySelector(h)).length,
          lezi: videt && sec ? o.getBoundingClientRect().right > sec.getBoundingClientRect().left + 1 : false,
          levyNadpis: le(h1), levyText: le(sec) };
      });
      if (v.videt !== ceka) bezObsahu.push(s + ' (vidět: ' + v.videt + ')');
      if (v.lezi) prekryv.push(s);
      if (v.levyNadpis !== v.levyText) jinaSvislice.push(`${s}: nadpis ${v.levyNadpis}, text ${v.levyText}`);
      if (ceka && v.polozek < 5) malo.push(s + ' (' + v.polozek + ')');
      if (v.slepe) mrtvyOdkaz.push(s + ' (' + v.slepe + ')');
      await ctx.close();
    }
    pravda(`${sirka} px: obsah rádce je ${ceka ? 'vidět' : 'schovaný'} na všech stránkách`,
      !bezObsahu.length, bezObsahu.join(', '));
    pravda(`${sirka} px: obsah neleží přes text článku`, !prekryv.length, prekryv.join(', '));
    pravda(`${sirka} px: nadpis i text začínají na téže svislici`,
      !jinaSvislice.length, jinaSvislice.slice(0, 3).join(' · '));
    if (ceka) pravda(`${sirka} px: obsah má aspoň pět položek`, !malo.length, malo.join(', '));
    pravda(`${sirka} px: žádná položka obsahu nevede do prázdna`, !mrtvyOdkaz.length, mrtvyOdkaz.join(', '));
  }
}

/* ---- Předloha musí říkat, co šablona opravdu dělá ----------------
   Vzorník měl u ukázek čísla napsaná ručně a rozešel se s webem:
   sliboval nadpis stránky 44 px a váhu 800, zatímco css/styles.css ho
   dělá 50 px a 700; u nadpisu sekce 30 px proti skutečným 33. Podle
   takového vzorníku člověk něco navrhne a pak mu to nesedí — a nikdo
   neví, které z těch dvou čísel platí.
   Popisky teď dopisuje js/predloha-mery.js z vypočtených stylů, takže
   se rozejít NEMŮŽOU. Hlídá se dvojí: že se vůbec dopsaly (rozbitý
   skript by nechal prázdná místa a nikdo by si nevšiml) a že velikost
   nadpisu stránky sedí na to, co stojí v šabloně. */
{
  const { ctx, p } = await otevri('predloha.html', 1280, 900);
  await rozbalHledani(p);
  await p.waitForTimeout(700);
  const v = await p.evaluate(() => {
    const mista = [...document.querySelectorAll('[data-mera]')];
    const h1 = document.querySelector('.typ h1');
    return {
      mist: mista.length,
      prazdnych: mista.filter((e) => !e.textContent.trim()).length,
      bezCisla: mista.filter((e) => !/\d/.test(e.textContent)).length,
      h1px: h1 ? Math.round(parseFloat(getComputedStyle(h1).fontSize)) : null,
      /* NA CO SE ROZVINE STUPEŇ Z PALETY, tady a teď. Nadpis stránky už
         nenese opsané číslo, ale --h1-stranka s clamp(), takže se velikost
         mění se šířkou okna a v šabloně žádné pevné číslo není. Jediné
         poctivé srovnání je proto s hodnotou, na kterou se ta proměnná
         rozvine v témž prohlížeči při téže šířce. */
      stupenPx: (function () {
        const t = document.createElement('span');
        t.style.cssText = 'position:absolute;visibility:hidden;font-size:var(--h1-stranka)';
        document.body.appendChild(t);
        const px = Math.round(parseFloat(getComputedStyle(t).fontSize));
        t.remove();
        return px;
      }()),
    };
  });
  pravda('předloha má ukázky s doplňovanou mírou', v.mist >= 5, `míst: ${v.mist}`);
  pravda('a všechny se opravdu doplnily', v.prazdnych === 0 && v.bezCisla === 0,
    `prázdných ${v.prazdnych}, bez čísla ${v.bezCisla}`);
  const css = readFileSync(path.join(KOREN, 'css', 'styles.css'), 'utf8');
  pravda('nadpis stránky bere velikost z pojmenovaného stupně, ne z opsaného čísla',
    /(?:^|\n)h1\{[^}]*font-size:\s*var\(--h1-stranka\)/.test(css),
    'pravidlo h1{…font-size:var(--h1-stranka)} v css/styles.css nenalezeno');
  pravda('a ten stupeň se v prohlížeči na něco rozvine (jinak se nemá s čím porovnat)',
    Number.isFinite(v.stupenPx) && v.stupenPx > 0, `rozvinulo se na ${v.stupenPx}`);
  pravda('a předloha ukazuje touž velikost, na jakou se stupeň rozvine',
    v.h1px === v.stupenPx, `předloha ${v.h1px} px, stupeň --h1-stranka ${v.stupenPx} px`);
  await ctx.close();
}

/* --- 6f) ODZNAK KATEGORIE SE OŘÍZL O HRANU NÁHLEDU -------------------
 * Na mobilu je náhled karty 116 px široký a má overflow:hidden.
 * Sešly se tam dvě vady naráz a obě vypadaly stejně — jako uříznuté
 * písmeno:
 *
 * a) ODZNAK ZAJÍŽDĚL POD ZÁLOŽKU. Vpravo nahoře sedí srdíčko (36 px,
 *    dotykové minimum) a pod ním křížek. Na odznak vlevo nahoře tím
 *    zbývalo 63 px — míň než nejkratší popisek. Odznak se pod záložku
 *    natáhl a ta ho překreslila, takže z „Na prodej" zbylo „Na prode".
 *    Měření šířky to neodhalí: odznak má správný rozměr, jen ho něco
 *    překrývá. Proto se tu neměří hrana, ale PRŮNIK s ovládacími
 *    prvky uvnitř náhledu.
 *
 * b) DLOUHÝ POPISEK SE OŘÍZL O HRANU. „Obecní záměr" a „Přímo od
 *    majitele" přesáhly i volnou šířku a text se ořízl uprostřed
 *    slova, bez výpustky. Odznak proto nese popisek dvakrát: plný
 *    pro široký náhled, zkratku pro úzký.
 *
 * Ani jedna vada nic nerozbila — nic nepřeteklo z obrazovky, karta
 * měla správnou výšku — takže je neodhalila žádná jiná kontrola.
 */
{
  /* Popisky a zkratky se čtou ze zdroje, aby kontrola nehlídala svou
     vlastní kopii seznamu. Šestá kategorie se tím ohlásí sama.
     TABULKA SE PŘESTĚHOVALA: bývala v js/main.js jako `var TYPE`, od
     sjednocení karty nabídky (js/karta-nabidky.js, `PKKarta.TYPY`) je
     tam, protože kartu kreslí i stránky, kde main.js vůbec není.
     main.js si ji od té doby jen bere. Zkouška to nepoznala a hlásila
     „seznam kategorií se nenašel" — tedy nález o sobě, ne o webu. */
  const zdroj = readFileSync(path.join(KOREN, 'js', 'karta-nabidky.js'), 'utf8');
  const blok = /var TYPY = \{([\s\S]*?)\n  \};/.exec(zdroj);
  pravda('v js/karta-nabidky.js se našel seznam kategorií (bez něj není co měřit)', !!blok);
  const DRUHY = [];
  if (blok) {
    const re = /^\s{4}(\w+):\s*\{\s*label: '([^']+)'(?:,\s*zkratka: '([^']+)')?/gm;
    for (let m = re.exec(blok[1]); m; m = re.exec(blok[1]))
      DRUHY.push({ k: m[1], dlouhy: m[2], kratky: m[3] || m[2] });
  }
  pravda('a je v něm aspoň pět kategorií', DRUHY.length >= 5, `nalezeno ${DRUHY.length}`);
  pravda('a aspoň jedna má zkratku jinou než plný popisek (jinak se záměna nemá na čem poznat)',
    DRUHY.some((d) => d.kratky !== d.dlouhy),
    'žádná kategorie nemá zkratka: — plný popisek se do úzkého náhledu nevejde');

  if (DRUHY.length >= 5) {
    // Jeden pozemek od každé kategorie, ať se vykreslí všechny odznaky.
    const DATA_O = { updated: '2026-01-01', opportunities: DRUHY.map((d, i) => ({
      place: 'Kolín', okres: 'Kolín', type: d.k, parcel: (i + 1) + '/1', druh: 'orná půda',
      area: 1200 + i, price: 400000 + i * 1000, lat: 50.02 + i * 0.01, lng: 15.20 + i * 0.01,
      /* S FOTKOU A S GALERIÍ, JINAK SE POČÍTADLO NEVYKRESLÍ. Kontrola
         kolizí níž se ptá i na `.opp-count`, jenže data tu fotku do
         18. 12. neměla, takže se odznak počtu nikdy neobjevil a jeho
         překryv s odznakem kategorie (oba seděly dole vlevo) tahle
         zkouška slepě přešla. `fi` + `f` + `fn` je přesně to, co nese
         úvodní řez dat (data/mapa.json). */
      f: 'foto-1.jpg', fi: '1076264', fn: 5 + i,
      extra: 'inzerát', site: [] })) };
    for (const sirka of [1400, 1040, 320]) {
      const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: sirka, height: 900 },
        locale: 'cs-CZ', permissions: [] });
      await ctx.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
        contentType: 'application/json', body: JSON.stringify(DATA_O) }));
      await ctx.route('**/data/user-listings.json*', (r) => r.fulfill({ status: 200,
        contentType: 'application/json', body: '[]' }));
      // Uložené filtry z jiného testu by výpis zúžily na jednu kategorii.
      await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
      const po = await ctx.newPage();
      await po.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
      // Odznaky jsou na kartách VÝPISU; v mapovém pohledu mají nulové rozměry.
      await naSeznam(po);
      await po.waitForSelector('.opp-item .opp-badge', { timeout: 20000 }).catch(() => {});
      await po.waitForTimeout(500);
      const v = await po.evaluate(() => {
        const prekryv = (a, b) => !(a.right <= b.left || b.right <= a.left ||
          a.bottom <= b.top || b.bottom <= a.top);
        const out = [];
        document.querySelectorAll('.opp-item').forEach((li) => {
          const bg = li.querySelector('.opp-badge'), md = li.querySelector('.opp-media');
          if (!bg || !md) return;
          /* ODZNAK MÁ JEDEN POPISEK. Dřív nesl plný i zkrácený a CSS
             podle šířky náhledu vybíralo; od přestavby karet na výšku
             má náhled celou šířku karty a plný popisek se vejde všude,
             takže zkrácená podoba zanikla (js/main.js, odznakDruhu). */
          const rb = bg.getBoundingClientRect(), rm = md.getBoundingClientRect();
          /* Co všechno na kartě leží nad snímkem a může odznak
             překreslit. HLEDÁ SE NA KARTĚ, NE V NÁHLEDU: od 10. 11.
             jsou „uložit" a „skrýt" dětmi karty (náhled má na ploché
             kartě 112×70 px a tři překryvné prvky se na něm bily),
             takže dotaz do náhledu by našel nula ovladačů — a kontrola
             pod tím by prošla naprázdno nad odznakem, který se
             s tlačítkem klidně překrývá. */
          const ovladani = [];
          li.querySelectorAll('.opp-fav, .opp-skryt, .opp-count').forEach((e) => {
            const st = getComputedStyle(e);
            if (st.display === 'none' || st.visibility === 'hidden') return;
            const re = e.getBoundingClientRect();
            if (re.width && re.height) ovladani.push({ jm: e.className.split(' ')[0], r: re });
          });
          out.push({
            druh: (bg.className.match(/opp-badge\s+(\w+)/) || [])[1] || '?',
            videt: bg.innerText.trim(),
            presah: Math.round((rb.right - rm.right) * 10) / 10,
            vyska: Math.round(rb.height),
            nahled: Math.round(rm.width),
            ovladani: ovladani.length,
            ovladaniJmena: ovladani.map((o) => o.jm),
            koliduje: ovladani.filter((o) => prekryv(rb, o.r)).map((o) => o.jm),
          });
        });
        return out;
      }).catch(() => []);
      pravda(`${sirka} px: vykreslily se odznaky všech kategorií`, v.length >= DRUHY.length,
        `odznaků ${v.length}, kategorií ${DRUHY.length}`);
      if (!v.length) { await ctx.close(); continue; }
      pravda(`${sirka} px: každý odznak má na sobě napsáno, co je zač`,
        v.every((o) => o.videt.length > 2), 'některý odznak je prázdný');
      // Hlavní kontrola: odznak se musí vejít do náhledu s rezervou,
      // a na jeden řádek (zalomený odznak je taky vada, jen tišší).
      const orez = v.filter((o) => o.presah > -1);
      pravda(`${sirka} px: žádný odznak nesahá až na hranu náhledu`, orez.length === 0,
        orez.map((o) => `${o.druh} „${o.videt}" přesah ${o.presah} px v náhledu ${o.nahled} px`).join('; '));
      /* Pojistka: kdyby v náhledu žádné ovládání nebylo, kontrola pod tím
         by prošla naprázdno — a přesně to je vada, kterou má chytat. */
      pravda(`${sirka} px: v náhledu je ovládání, které může odznak překrýt`,
        v.every((o) => o.ovladani > 0), 'žádné srdíčko ani křížek — není s čím kolidovat');
      /* A jmenovitě počítadlo fotek: pojistka nad tím by se spokojila
         se samotným srdíčkem a přesně tak nám překryv „5" přes
         „Na prodej" proklouzl až na majitelův telefon. */
      pravda(`${sirka} px: a mezi nimi je i počet fotek`,
        v.every((o) => o.ovladaniJmena.indexOf('opp-count') >= 0),
        'odznak s počtem fotek se nevykreslil, kolize s ním se nedá změřit');
      const kolize = v.filter((o) => o.koliduje.length);
      pravda(`${sirka} px: a žádný odznak pod ně nezajíždí`, kolize.length === 0,
        kolize.map((o) => `${o.druh} „${o.videt}" leží pod ${o.koliduje.join(' a ')}`).join('; '));
      const zalomene = v.filter((o) => o.vyska > 30);
      pravda(`${sirka} px: a žádný se nezalomil na dva řádky`, zalomene.length === 0,
        zalomene.map((o) => `${o.druh} „${o.videt}" vysoký ${o.vyska} px`).join('; '));
      /* PLNÝ POPISEK VŠUDE. Zkrácená podoba zanikla s tím, jak náhled
         na telefonu vyrostl ze 116 px na celou šířku karty; že se plný
         popisek opravdu vejde, hlídá kontrola „žádný odznak nesahá až
         na hranu náhledu" výš — tady se jen ověří, že se doopravdy
         ukazuje ten plný, ne nějaký ořez. */
      const PLNE = ['Na prodej', 'Dražba', 'Exekuce', 'Obecní záměr', 'Přímo od majitele'];
      const divne = v.filter((o) => PLNE.indexOf(o.videt) === -1);
      pravda(`${sirka} px: na odznaku stojí plný popisek kategorie`, divne.length === 0,
        divne.map((o) => `${o.druh} ukazuje „${o.videt}"`).join('; '));
      await ctx.close();
    }
  }
}

/* ---- JMÉNO OBCE SE NA ÚZKÉ OBRAZOVCE NEROZPADÁ ----
   Víceslovných obcí je v datech 266 a nejdelší má 31 znaků
   („Blatnice pod Svatým Antonínkem"). Zlomené jméno se ve výpisu čte
   jako dvě obce a seznam z toho má zuby.
   NAMĚŘENO PŘED OPRAVOU: při 320 px se lámalo 35 jmen, dvě dokonce
   přes TŘI řádky; při 390 px pět. Jméno totiž sdílelo řádek s cenou
   a zbylo na něj 138 px z 222. Po opravě (jméno má na nejužší
   obrazovce celý řádek) zbyla při 320 px dvě dvouřádková jména a při
   390 px žádné.

   POZOR NA ZPŮSOB MĚŘENÍ. Napoprvé se počítaly obdélníky
   (getClientRects().length) — jenže .okr-place je blokový prvek, takže
   vrací JEDEN obdélník i tehdy, když se text uvnitř láme přes tři
   řádky. Vycházelo z toho „nula zlomených" a málem jsem tu vadu
   zamítl jako neexistující. Měří se proto VÝŠKA proti výšce řádku. */
{
  const STRANKY = ['pozemky-okres-hodonin.html', 'pozemky-okres-mlada-boleslav.html'];
  let mereno = 0, dlouhych = 0;
  const pres3 = [], pres2pri390 = [];
  for (const sirka of [320, 390]) {
    for (const soubor of STRANKY) {
      const { ctx, p } = await otevri(soubor, sirka, 900);
  await rozbalHledani(p);
      const v = await p.evaluate(() => {
        const out = { vice: 0, dlouha: 0, radky: [] };
        for (const e of document.querySelectorAll('.okr-place')) {
          const t = ((e.firstChild && e.firstChild.nodeValue) || e.textContent).trim();
          if (!/\s/.test(t)) continue;
          out.vice++;
          if (t.length >= 25) out.dlouha++;
          const cs = getComputedStyle(e);
          let lh = parseFloat(cs.lineHeight);
          if (!isFinite(lh)) lh = parseFloat(cs.fontSize) * 1.2;
          const radku = Math.max(1, Math.round(e.getBoundingClientRect().height / lh));
          if (radku > 1) out.radky.push({ t: t.slice(0, 36), radku });
        }
        return out;
      });
      mereno += v.vice; dlouhych += v.dlouha;
      for (const x of v.radky) {
        if (x.radku >= 3) pres3.push(`${sirka}px ${soubor}: ${x.t} → ${x.radku} řádky`);
        if (sirka === 390 && x.radku > 1) pres2pri390.push(`${soubor}: ${x.t} → ${x.radku} řádky`);
      }
      await ctx.close();
    }
  }
  // PŘEDPOKLADY: bez víceslovných a bez DLOUHÝCH jmen by kontroly prošly naprázdno
  pravda('je co měřit — víceslovná jména obcí ve výpisech okresů', mereno >= 10,
    `naměřeno ${mereno} víceslovných jmen`);
  pravda('a jsou mezi nimi i opravdu dlouhá (nad 25 znaků)', dlouhych >= 2,
    `dlouhých jmen: ${dlouhych}`);
  pravda('žádné jméno obce se nerozpadne na tři řádky ani při 320 px',
    pres3.length === 0, pres3.slice(0, 4).join('\n      '));
  /* Na „při 390 px se neláme vůbec" se spoléhat NEJDE: zkouška blokuje
     vnější zdroje, takže běží bez webového písma a náhradní je širší —
     láme se v ní i „Moravský Písek", který se ve skutečném prohlížeči
     vejde. Hlídá se proto MECHANISMUS, který na písmu nezávisí: na
     nejužší obrazovce musí jméno dostat celý řádek. Právě to je ta
     oprava a právě to se dá pokazit. */
  {
    const { ctx, p } = await otevri('pozemky-okres-hodonin.html', 320, 900);
  await rozbalHledani(p);
    const v = await p.evaluate(() => {
      const it = document.querySelector('.okr-item');
      const pl = document.querySelector('.okr-place');
      if (!it || !pl) return null;
      const cs = getComputedStyle(it);
      const ir = it.getBoundingClientRect(), pr = pl.getBoundingClientRect();
      const vnitrni = ir.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { podil: pr.width / vnitrni, areas: cs.gridTemplateAreas,
        sirkaJmena: Math.round(pr.width), sirkaRadku: Math.round(vnitrni) };
    });
    pravda('při 320 px má jméno obce k dispozici celý řádek',
      v && v.podil > 0.8,
      v ? `jméno ${v.sirkaJmena} px z ${v.sirkaRadku} px (${Math.round(v.podil * 100)} %), mřížka ${v.areas}`
        : 'řádek výpisu se nenašel');
    await ctx.close();
  }

  /* A DRUH JE PRVNÍ, NA KAŽDÉ ŠÍŘCE.
     Od 24. 12. jede celý web ve stylu karty nabídky (majitel: „předělat
     celou webovku do stylu, jaký máme u inzerátů na hlavní ploše").
     Karta čte shora: co se prodává a kolik to má metrů, pak místo se
     špendlíkem, pak cena. Výpis okresu a kraje to měl obráceně.
     Zdejší důvod z 27. 10. — „pětadvacet řádků začínajících ostatní
     plocha se očima neprojíždí" — platil pro holý textový rejstřík
     a opíral se o to, že „na kartě na úvodní stránce je obec první".
     Ani jedno už neplatí: každý řádek má od listopadu snímek a karta
     na úvodu má odjakživa první DRUH (.opp-druh nad .opp-place).
     Měří se POLOHA, ne mřížka: `grid-template-areas` se dá přepsat
     i jinde a vyjde z toho týž rozpor. Rozhoduje, co je na obrazovce
     výš. */
  for (const sirka of [320, 390, 1280]) {
    const { ctx, p } = await otevri('pozemky-okres-hodonin.html', sirka, 900);
    await rozbalHledani(p);
    const v = await p.evaluate(() => {
      const it = document.querySelector('.okr-item');
      if (!it) return null;
      const pl = it.querySelector('.okr-place'), me = it.querySelector('.okr-meta');
      if (!pl || !me) return null;
      return { obec: Math.round(pl.getBoundingClientRect().top),
        druh: Math.round(me.getBoundingClientRect().top) };
    });
    pravda(`${sirka} px: druh pozemku stojí nad jménem obce`,
      !!v && v.druh < v.obec,
      v ? `druh na ${v.druh} px, obec na ${v.obec} px` : 'řádek výpisu se nenašel');
    await ctx.close();
  }
}

/* --- Stránka pozemku se nerozpíná do šířky okna -------------------
   Mřížka s cenou vpravo začíná na 1 100 px. Pod ní se obsah dřív
   rozpínal přes celé okno: naměřeno na 1 024 px (iPad naležato, půlka
   okna na monitoru) dlaždice parametrů 992 px, zatímco odstavec popisu
   má čtecí míru 636 px — bloky téže stránky o 356 px rozdílné. Nečte se
   to jako sloupec, ale jako rozsypané bloky.
   Měří se obojí: že blok nepřeroste míru sloupce, A ŽE PŘITOM NEZEŠIROKL
   odstavec. Při první opravě se totiž stalo přesně tohle — pravidlo
   `#pz-detail > *{max-width:…}` přebilo svou specificitou čtecí míru
   odstavce a rozšířilo ho ze 636 na 720 px. */
{
  const STRANKA = zivaStranka();
  pravda('je na čem měřit — stránka pozemku', !!STRANKA, 'žádná stránka pozemku');
  if (STRANKA) {
    for (const sirka of [820, 1024, 1099, 1440]) {
      const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block',
        viewport: { width: sirka, height: 900 } });
      const p = await ctx.newPage();
      await p.goto(`${BASE}/${STRANKA}`, { waitUntil: 'load' }).catch(() => {});
      await p.waitForSelector('.pz-klice', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(600);
      const v = await p.evaluate(() => {
        const m = (sel) => { const e = document.querySelector(sel); if (!e) return null;
          return Math.round(e.getBoundingClientRect().width); };
        return { klice: m('.pz-klice'), specs: m('.pz-specs'), popis: m('.pz-popis-inzerent') };
      });
      // PŘEDPOKLAD: bez vykreslených dlaždic by kontroly níž prošly naprázdno
      pravda(`${sirka} px: dlaždice parametrů se vykreslily`, !!v.klice,
        'dlaždice nejsou — nic se neměří');
      if (v.klice) {
        pravda(`${sirka} px: bloky nepřerostou míru sloupce (720 px)`,
          v.klice <= 724 && (v.specs == null || v.specs <= 724),
          `dlaždice ${v.klice} px, tabulka ${v.specs} px`);
        pravda(`${sirka} px: a odstavec popisu drží čtecí míru, ne šířku bloku`,
          v.popis == null || v.popis <= 660,
          `popis ${v.popis} px (blok ${v.klice} px)`);
      }
      await ctx.close();
    }
  }
}

/* ---- NA 320 px SE STRÁNKA NESMÍ ROLOVAT DO STRANY ----
   320 CSS px je mez, se kterou počítá WCAG 1.4.10 (reflow) — je to
   šířka nejmenšího běžného telefonu a zároveň to, co zbude z velkého
   displeje při 400% zvětšení. Vodorovné rolování celé stránky je na
   takové šířce vada, kterou se dá ztratit obsah: text uteče za okraj
   a půlka řádku není, jak přečíst.
   Hlídá se jediná věc, protože ta rozhoduje: `scrollWidth` CELÉ
   stránky proti jejímu `clientWidth`. Jednotlivé prvky, které jdou za
   okraj uvnitř posuvné nebo ostříhané oblasti (dlaždice mapy, tabulka
   s posuvem), přetékat SMÍ — to je záměr a hlídají ho zkoušky
   u těch oblastí.
   Naměřeno (oddíl 100): na třinácti typech stránek je přestřel 0 px
   všude. Je to tedy hlídač proti příštímu kroku vedle, ne nález.
   CO TUHLE KONTROLU SHODÍ A CO NE (zkoušeno sabotáží): pevná šířka
   420 px na KARTĚ ve výpisu nezmůže nic — výpis ji ostříhá a stránka
   se nepohne. Táž šířka na PATIČCE, tedy na prvku v běžném toku,
   stránku rozjede o 100 px a kontrola spadne. Hlídá se tím přesně to,
   co vodorovné rolování dělá: široký prvek, který nikdo neostříhá. */
{
  /* Jedna stránka pozemku a jedna okresní, obě první podle abecedy —
     ať je volba zapsatelná a nezávisí na tom, co zrovna přinesl robot. */
  const POZEMEK = zivaStranka();
  const OKRES = readdirSync(KOREN).filter((f) => /^pozemky-okres-.+\.html$/.test(f)).sort()[0];
  const UZKE = ['index.html', POZEMEK, OKRES, 'pridat.html', 'muj-inzerat.html',
    'hlidani.html', 'zpravy.html', 'porovnani.html', 'moje-data.html', 'data.html',
    'kontakt.html', 'nove-pozemky.html', 'podminky.html'].filter(Boolean);
  let merenych = 0;
  for (const s of UZKE) {
    const { ctx, p } = await otevri(s, 320, 800);
    const v = await p.evaluate(() => ({
      prestrel: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sirka: document.documentElement.clientWidth,
      obsahu: document.body ? Math.round(document.body.getBoundingClientRect().height) : 0,
    }));
    /* PŘEDPOKLAD: prázdná nebo nenačtená stránka se do strany neroluje
       taky — a neměřilo by se nic. */
    if (v.obsahu > 400) merenych++;
    pravda(`${s}: na 320 px se stránka neroluje do strany (přestřel ${v.prestrel} px)`,
      v.prestrel <= 1 && v.sirka === 320, JSON.stringify(v));
    await ctx.close();
  }
  pravda(`a bylo co měřit — ${merenych} stránek s obsahem`, merenych >= UZKE.length - 1,
    `stránek s obsahem jen ${merenych} z ${UZKE.length}`);
}

/* ---- ČÍSLA V TMAVÉM PÁSU: ŽÁDNÉ Z NICH NEMÁ VEDLE SEBE DÍRU ----
   Do 27. 10. byla čísla v pásu dvousloupcová mřížka a poslední položkou
   je vždy rozpětí cen, které si bere celý řádek. Třetí číslo („1 exekuce")
   proto zbývalo samo a vedle něj zela prázdná půlka řádku — na 74 ze 101
   stránek s čísly. Nic to neshodilo: nic nepřetékalo, jen to bylo ošklivé.
   Měří se tedy přímo to, co vadilo: stojí-li některé číslo na řádku samo,
   ačkoli by se vedle čísel na řádku NAD ním ještě vešlo, je to díra.
   Rozpětí cen (široká položka) vlastní řádek mít smí — je na něj dlouhé. */
{
  const CISELNE = [
    readdirSync(KOREN).filter((f) => /^pozemky-okres-.+\.html$/.test(f)).sort()[0],
    readdirSync(KOREN).filter((f) => /^pozemky-.+-kraj\.html$/.test(f)).sort()[0],
    'pozemky-louka.html',
  ].filter((f) => f && existsSync(path.join(KOREN, f)));
  let mereno = 0;
  for (const s of CISELNE) {
    for (const sirka of [320, 390, 1280]) {
      const { ctx, p } = await otevri(s, sirka, 900);
      const v = await p.evaluate(() => {
        const g = document.querySelector('.okr-cisla');
        if (!g) return null;
        const sirkaG = g.getBoundingClientRect().width;
        const mezera = parseFloat(getComputedStyle(g).columnGap) || 0;
        /* ŠÍŘKA TEXTU, NE KRÁBICE — A TEXTOVÝCH UZLŮ, NE PRVKU.
           V mřížce se krábice natáhne na celou buňku, takže sečtené šířky
           vyjdou přesně na šířku řádku a žádná díra nevyjde najevo
           (vyzkoušeno sabotáží: s původní mřížkou kontrola prošla).
           Rozsah přes CELÝ prvek nepomůže: číslo i popisek jsou bloky,
           takže jejich řádkové krábice jsou taky široké jako buňka
           (naměřeno 163 px místo 57). Až rozsah nad TEXTOVÝM UZLEM dá
           šířku písmen: 57 „32 pozemků", 58 „31 na prodej", 52 „1 exekuce". */
        const sirkaTextu = (el) => {
          const chodec = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const rozsah = document.createRange();
          let w = 0, uzel;
          while ((uzel = chodec.nextNode())) {
            rozsah.selectNodeContents(uzel);
            w = Math.max(w, rozsah.getBoundingClientRect().width);
          }
          return Math.ceil(w);
        };
        const polozky = [...g.children].map((c) => {
          const r = c.getBoundingClientRect();
          return { top: Math.round(r.top), sirka: sirkaTextu(c) || r.width,
            krabice: Math.round(r.width),
            siroka: c.classList.contains('okr-cislo-siroky'),
            text: c.textContent.trim().replace(/\s+/g, ' ') };
        });
        return { sirkaG, mezera, polozky, smer: getComputedStyle(g).flexDirection };
      });
      await ctx.close();
      if (!v) continue;
      /* Na širokém okně stojí čísla ve SLOUPCI u pravého okraje hlavičky —
         jedno pod druhým je tam záměr, ne díra. */
      if (/^column/.test(v.smer)) continue;
      mereno++;
      /* Obsahová šířka položky, ne natažená: v řádku se natahují, takže
         sečtené šířky řádku dají přesně jeho využití. */
      const radky = new Map();
      for (const x of v.polozky) {
        if (!radky.has(x.top)) radky.set(x.top, []);
        radky.get(x.top).push(x);
      }
      const poradi = [...radky.keys()].sort((a, b) => a - b);
      const dira = [];
      for (let i = 1; i < poradi.length; i++) {
        const r = radky.get(poradi[i]);
        if (r.length !== 1 || r[0].siroka) continue;      // široká položka smí být sama
        const nad = radky.get(poradi[i - 1]);
        if (nad.some((x) => x.siroka)) continue;          // nad ní je široká — neměla kam
        const zabrano = nad.reduce((a, x) => a + x.sirka, 0) + v.mezera * (nad.length - 1);
        if (zabrano + v.mezera + r[0].sirka <= v.sirkaG + 1) dira.push(r[0].text);
      }
      pravda(`${s} @${sirka}: čísla v pásu se skládají bez díry vedle sebe`,
        dira.length === 0, `samo na řádku, a přitom by se vešlo výš: ${dira.join(', ')}`);
    }
  }
  // PŘEDPOKLAD: bez stránek s čísly by kontrola proběhla naprázdno
  pravda(`a bylo co měřit — ${mereno} měření čísel v pásu`, mereno >= 6,
    `měření jen ${mereno}`);
}

/* ----------------------------------------------------------------------
   PRUH ROZVRŽENÍ NESMÍ UJET DO STRANY
   ----------------------------------------------------------------------
   NAMĚŘENÁ VADA, KTERÁ TUHLE MEZ VYNUTILA (12. 11.). Řádek filtrů nad
   výpisem dostal vodorovné rolování na vnitřním pásu. V každém jeho
   otvírači je `<span class="visually-hidden">` a .visually-hidden je
   `position:absolute`; jeho nejbližší pozicovaný předek byl .mc-rada,
   tedy PŘEDEK pásu, takže ho pás nezastříhl a u pátého otvírače skončil
   82 px za pravou hranou. Tím přetekla .mc-rada (scrollWidth 440 proti
   clientWidth 358) a vodorovně rolovatelnými se staly i
   .map-controls-panel a .map-app (456 proti 390). Na telefonu to
   znamenalo, že zaměření klávesnicí na pátý otvírač odrolovalo celý
   výpis o 66 px do strany a panel filtru se otevřel levou hranou na
   −50 px. Žádný hlídač to neviděl: měřily se rozměry a překryvy prvků,
   ne to, jestli se dá obsahem hýbat do strany.
   PROČ SE NEMĚŘÍ scrollWidth DOKUMENTU. Změřeno: nezmění se. Celá
   stránka má vodorovný přetok zastřižený výš, takže se ujetí nikdy
   neprojeví na `document.scrollingElement` — projeví se na tom bloku,
   ve kterém vada vznikla. Měří se proto každý blok.
   PROČ SE NEMĚŘÍ JEN scrollWidth > clientWidth. Taky změřeno: na 320 px
   to na úvodní stránce našlo 22 nálezů a všechny byly nevinné —
   .visually-hidden je 1 px široký blok s `overflow:hidden` a dlouhým
   textem, takže „přetéká" o 260 px, a stejně tak usekávané nápisy
   (.skip-link, .hu-out). Měří se proto SKUTEČNÉ UJETÍ:
   scrollLeft se nastaví na konec, přečte a vrátí zpátky.
   PROČ SE MĚŘÍ JEN ŠIROKÉ BLOKY. Štítek široký 1 px, který ujede, nikoho
   neposune. Co bolí, je pruh rozvržení: ten pod prstem ujede celý
   i s obsahem. Hranice je 60 % šířky okna — .map-app z té vady měl
   plných 100 %, kdežto nevinné nálezy výš 0,3 až 33 %.
   `overflow-x: auto` a `scroll` se vynechávají: to jsou ZAMÝŠLENÉ pásy
   (řádek filtrů, rozpoznané odznaky, tabulka na porovnani.html).
   Mez je 1 px, ne 0: prohlížeč zaokrouhluje zlomky pixelů u zaoblení
   a obrysů a půl pixelu nikdo neodroluje. */
{
  /* Měří se v prohlížeči, a týmž kódem i po sabotáži — jinak by sabotáž
     prokazovala jinou kontrolu, než jaká web hlídá. */
  const MERENI = () => {
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const cw = e.clientWidth;
      if (!cw || cw < innerWidth * 0.6) continue;
      if (e.scrollWidth - cw <= 1) continue;
      const ox = getComputedStyle(e).overflowX;
      if (ox === 'auto' || ox === 'scroll') continue;
      const puv = e.scrollLeft;
      e.scrollLeft = 99999;
      const ujelo = Math.round(e.scrollLeft);
      e.scrollLeft = puv;
      if (ujelo <= 1) continue;
      out.push({ t: (e.id ? '#' + e.id : '.' + (String(e.className).trim().split(/\s+/)[0] || e.tagName)),
        ujelo, sirka: cw, obsah: e.scrollWidth, ox });
    }
    return out.slice(0, 6);
  };
  const STRANKY = ['index.html', 'pozemky-okres-kolin.html', 'data.html',
    'porovnani.html', 'cena-pozemku.html', 'hlidani.html'];
  let mereno = 0;
  const ujely = [];
  for (const sirka of [320, 390]) {
    for (const soubor of STRANKY) {
      const { ctx, p } = await otevri(soubor, sirka, 844);
      await domUtichlo(p, 350);
      const v = await p.evaluate(MERENI);
      mereno++;
      for (const x of v) {
        ujely.push(`${sirka}px ${soubor}: ${x.t} ujede o ${x.ujelo} px `
          + `(široký ${x.sirka}, obsah ${x.obsah}, overflow-x:${x.ox})`);
      }
      await ctx.close();
    }
  }
  pravda(`žádný pruh rozvržení neujede do strany (${mereno} měření)`, ujely.length === 0,
    ujely.slice(0, 8).join('\n      '));

  /* A MEZ JE ŽIVÁ — PROKÁZÁNO SABOTÁŽÍ.
     Do řádku filtrů se vloží týž tvar vady, jaká se 12. 11. opravovala:
     absolutně umístěný prvek ukotvený na .mc-rada (tedy MIMO rolovací
     pás), posazený za pravou hranu. Táž kontrola to musí poznat. Pak se
     sabotáž zruší a měří se znovu: kdyby stránka zůstala špinavá,
     neznamenalo by „zabrala" nic. */
  const { ctx, p } = await otevri('index.html', 390, 844);
  await domUtichlo(p, 350);
  const sabot = await p.evaluate((kod) => {
    const merit = new Function('return (' + kod + ')()');
    const rada = document.getElementById('mc-rada');
    if (!rada) return { chyba: 'řádek filtrů se nenašel' };
    /* NEJDŘÍV ROZKLIKNOUT HLEDÁNÍ. Od 13. 11. večer je řada otvíračů
       na telefonu v klidu schovaná (majitel: „to v modrém tam nemá
       být … a když rozklikne vyhledávání, bude tam to původní
       řazení"), takže do ní sabotáž nemá co vložit — bez tohohle
       kroku vyšlo `pri: 0` a kontrola by se sama odkývala.
       Třída je táž, jakou navěsí js/main.js při klepnutí do pole
       hledání; zkouška si tedy nevyrábí stav, který by člověk neuměl
       vyrobit taky.
       (Ráno 13. 11. tu stálo otevírání obalu #mf-vse — jiný pokus
       o totéž, který majitel zamítl. Obal je pryč, tahle cesta je
       jeho vlastní.) */
    const pnl = document.querySelector('.map-controls-panel');
    if (pnl) pnl.classList.add('mc-hledani');
    const pred = merit().length;
    const z = document.createElement('span');
    z.id = 'sabot-pretok';
    z.style.cssText = 'position:absolute;left:100%;top:0;width:80px;height:1px;';
    rada.appendChild(z);
    const pri = merit();
    z.remove();
    const po = merit().length;
    return { pred, pri: pri.length, kdo: pri.map((x) => x.t + ' o ' + x.ujelo + ' px'), po };
  }, MERENI.toString());
  await ctx.close();
  pravda('a mez je živá: prvek 80 px za hranou řádku filtrů ji shodí',
    !sabot.chyba && sabot.pred === 0 && sabot.pri > 0 && sabot.po === 0,
    JSON.stringify(sabot));
}

await prohlizec.close();
console.log('\nRozvržení a popisky stránek');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Rozvržení: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
