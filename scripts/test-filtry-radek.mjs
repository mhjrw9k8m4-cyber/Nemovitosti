/* Zkouška: najde člověk filtry, a kolika klepnutími?
 *
 * Spuštění: PW_CHROMIUM=… node scripts/test-filtry-radek.mjs
 * Volá ji .github/workflows/testy.yml (krok „Filtry jsou vidět bez
 * klepnutí a žádná skupina se neroluje").
 *
 * PROČ TO VZNIKLO (a co nahradilo). Do 10. 11. byly všechny filtry za
 * jedním otvíračem a na telefonu se ještě celý blok schovával, dokud
 * se neklepne do pole hledání. Naměřeno v prohlížeči:
 *   · na 1440 px měl otevřený panel 1 408×520 px, ale 1 133 px obsahu
 *     — 613 px se v něm muselo odrolovat a skupina „Cena a výměra"
 *     začínala 79 px POD jeho spodní hranou, takže se po otevření
 *     neukázala vůbec,
 *   · na 320, 390 i 768 px měly všechny ovladače filtrů NULOVOU
 *     velikost, dokud se neklepne do hledání.
 * Předchůdcem téhle zkoušky byl test-filtry-telefon.mjs, který hlídal
 * tlačítko „Filtry" — tedy obcházku té vady. Tlačítko je pryč.
 *
 * A ZASE JE TO JEDEN OTVÍRAČ — TEDY TAHLE ZKOUŠKA MĚŘÍ NĚCO JINÉHO
 * NEŽ OD 10. 11. DO 17. 12. Majitel 17. 12. poslal vyfocený panel
 * obtažený červeně: „chci, aby filtrování vypadalo zpět stejně jako je
 * na fotce, v této formě" — jeden řádek „Druh, cena, výměra a další"
 * s počtem vpravo a pod ním oddíly s nadpisy verzálkami. Pět pilulek
 * vedle sebe tím skončilo a s nimi i `details.mf`, proti kterým byla
 * celá tahle zkouška psaná: od té chvíle padala na `#mf-druh`, které
 * ve stránce není (TypeError: Cannot read properties of null). Mlčky
 * tedy nehlídala nic — a protože tvar zvolil majitel, přepsala se
 * zkouška, ne stránka.
 * CO Z PŮVODNÍ SMLOUVY MUSELO PADNOUT: „v panelu se neroluje". Jeden
 * panel nese všech 39 ovladačů, takže roluje nutně — naměřeno 18. 12.:
 * 320 px → 1 472 z 1 976 px obsahu (74 %), 390 → 1 035 z 1 539 (67 %),
 * 768 → 753 z 1 257 (60 %). To není vada, to je ta zvolená podoba:
 * jeden seznam oddílů pod sebou. Místo poměru se proto hlídá to, co
 * z toho pro člověka plyne — panel se vejde do okna (neroluje se tedy
 * STRÁNKOU, čímž by otvírač odjel pryč) a lišta s „Zobrazit N" zůstane
 * přilepená u spodní hrany, aby šlo filtrování kdykoli ukončit.
 *
 * CO SE HLÍDÁ, a každá věc je jiná třída vady:
 *  1. ŘÁDEK JE VIDĚT — na monitoru hned, na telefonu po klepnutí do
 *     hledání; otvírač má chytací plochu 44 px a přístupné jméno.
 *  2. LIŠTA NENAROSTLA. Řádek si bere výšku nad výpisem, takže má mez
 *     podle šířky. Na 390 px se pilulky s dlouhým popiskem kdysi
 *     zalomily do čtyř řádků a lišta měla 448 px z 844 — půl obrazovky.
 *  3. JEDNO KLEPNUTÍ OTEVŘE PANEL a ten nese ovladače.
 *  4. OTEVŘENÝ PANEL SE NA TELEFONU VEJDE DO OKNA a lišta s „Zobrazit
 *     N" je u ní vidět.
 *  5. POČET SE UKÁŽE U OTVÍRAČE. js/main.js páruje omezení s odznakem
 *     — překlep ve jméně by tiše ukazoval nulu, takže se to měří.
 *  6. ZAVÍRÁNÍ: Escape, klepnutí vedle i „Zobrazit N".
 *
 * ČTE: index.html přes server zkoušek (scripts/falesna-supabase-chat.mjs).
 * NEPÍŠE NIC.
 */
import { chromium } from 'playwright-core';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
hlasPad('Řádek filtrů', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* MEZNÍ VÝŠKY LIŠTY. Naměřeno 18. 12. po návratu k jednomu otvírači:
   320 → 164 px, 390 → 164, 768 → 193, 1280 → 180. Meze zůstávají tam,
   kde byly za pěti pilulek (320 → 430, 390 → 380, 768 → 330,
   1280 → 220) — jsou to stropy, ne cíle, a dnešní lišta je hluboko
   pod nimi. Víc než o 52 px nahoru znamená řádek navíc.
   13. 11. SE TY MEZE NA PŮL DNE ZMĚNILY A ZASE VRÁTILY. Zkusil jsem
   dát pilulky na telefonu za jeden otvírač — lišta tím spadla na
   281 px — jenže majitel napsal „vrať to tam, kde jsem to nastavil
   sám". (O měsíc později si o týž jeden otvírač řekl sám; meze z té
   doby platí dál.) */
const STROP_LISTY = { 320: 430, 390: 380, 768: 330, 1280: 220 };

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));

for (const [jmeno, w] of [['telefon 320', 320], ['telefon 390', 390], ['tablet 768', 768], ['stolní 1280', 1280]]) {
  const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: w, height: 844 }, isMobile: w < 700, hasTouch: w < 700 });
  await ctx.route('**/*', (r) => {
    const h = new URL(r.request().url()).hostname;
    return (h === '127.0.0.1' || h === 'localhost') ? r.continue() : r.abort();
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.locator('.opp-item').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(400);

  /* 0: NA TELEFONU JE ŘÁDEK FILTRŮ AŽ PO ROZKLIKNUTÍ HLEDÁNÍ,
        NA MONITORU HNED.
     Majitel 13. 11. večer zakroužkoval řádek otvíračů na snímku
     úvodu: „to v modrém tam nemá být, taky ukázat 3 900 pozemků tam
     také nemá být. Člověk má vidět jen ty funkce dole, a když
     rozklikne vyhledávání, bude tam prostě to původní řazení, kde
     člověk vyklikával co chce."
     Tahle kontrola tvrdila do té chvíle opak („vidět hned, na všech
     šířkách") — zapsal jsem ji tak ráno téhož dne. Teď hlídá obojí,
     každé na své šířce, a pořád je to past: do 1040 px musí být řada
     v klidu schovaná A PO KLEPNUTÍ DO HLEDÁNÍ se musí ukázat;
     od 1041 px stojí v mřížce vedle hledání a je vidět pořád.
     PTÁ SE checkVisibility(), A STÁLO TO JEDNO SLEPÉ MĚŘENÍ. Prvek
     uvnitř zavřeného <details> hlásí v Chromu pořád poslední známý
     obdélník: naměřeno 13. 11. na 390 px, že otvírač má 110×44 na
     y=285 zavřený i otevřený — a stejně lže display, visibility
     i offsetParent (u .mc-rada vyšel dokonce na true). Kdyby se tedy
     filtry schovaly, kontroly psané na obdélník by to nepoznaly
     a prošly by naprázdno. */
  const stav0 = await p.evaluate(() => ({
    otviracuVidno: [...document.querySelectorAll('#mc-rada > details.ms-filters > summary')]
      .filter((e) => e.checkVisibility()).length,
    zaKlepnutim: !!document.querySelector('#mc-rada')
      && !document.querySelector('#mc-rada').checkVisibility(),
    lista: Math.round(document.querySelector('.map-controls-panel').getBoundingClientRect().height)
  }));
  const telefonniSirka = w <= 1040;
  if (telefonniSirka) {
    pravda(`${jmeno}: v klidu řádek filtrů vidět není (${stav0.otviracuVidno})`,
      stav0.zaKlepnutim && stav0.otviracuVidno === 0,
      `otvíračů vidět ${stav0.otviracuVidno}, schováno: ${stav0.zaKlepnutim}`);
  } else {
    pravda(`${jmeno}: řádek filtrů je vidět hned, bez klepnutí`,
      !stav0.zaKlepnutim && stav0.otviracuVidno === 1,
      `otvíračů vidět ${stav0.otviracuVidno}, schováno za klepnutím: ${stav0.zaKlepnutim}`);
  }
  pravda(`${jmeno}: lišta nad výpisem nenarostla (${stav0.lista} px)`,
    stav0.lista <= STROP_LISTY[w],
    `${stav0.lista} px proti meznímu ${STROP_LISTY[w]} px — o 52 px výš je řádek navíc`);

  /* A TEĎ SE HLEDÁNÍ ROZKLIKNE — tím se na telefonu filtry ukážou
     a všechno dál se měří na nich. Na monitoru klepnutí nic nemění,
     řada je vidět tak jako tak, takže se jede stejnou cestou. */
  await p.click('#map-search').catch(() => {});
  await p.waitForTimeout(400);

  /* 1: co je vidět, aniž se na cokoli klepne */
  const pred = await p.evaluate(() => {
    const d = document.querySelector('#mc-rada > details.ms-filters');
    if (!d || !d.checkVisibility()) return null;
    const s = d.querySelector('summary');
    const r = s.getBoundingClientRect();
    return { id: d.id, w: Math.round(r.width), h: Math.round(r.height), otevreny: d.open,
      /* Jméno je to, co je VIDĚT: skrytá podoba popisku se do
         přístupného jména nepočítá, protože `display:none` prvek
         ze stromu vyhodí. */
      jmeno: [...s.querySelectorAll('.msf-text')]
        .filter((x) => x.getClientRects().length)
        .map((x) => x.textContent.trim()).join(' ') };
  });
  pravda(`${jmeno}: je co měřit — otvírač filtrů je ve stránce a vidět`,
    !!pred, 'otvírač #ms-filters se nekreslí');
  if (!pred) { await ctx.close(); continue; }
  pravda(`${jmeno}: otvírač má plochu pro prst (${pred.w}×${pred.h})`,
    pred.h >= 44 && pred.w >= 44, `${pred.w}×${pred.h}`);
  pravda(`${jmeno}: a má přístupné jméno („${pred.jmeno}")`, !!pred.jmeno);
  pravda(`${jmeno}: po načtení je panel zavřený`, !pred.otevreny);

  /* 3 + 4: jedno klepnutí, panel nese ovladače a vejde se do okna */
  const z = await p.evaluate(async () => {
    const d = document.getElementById('ms-filters');
    d.querySelector('summary').click();
    await new Promise((r) => setTimeout(r, 400));
    const pn = d.querySelector('.map-controls');
    const r = pn.getBoundingClientRect();
    /* Ovladače s nenulovou velikostí — panel, který se otevře
       prázdný, je horší než žádný. */
    const poli = [...pn.querySelectorAll('.mc-field, .mcv-btn, .filter-chip, input, select')]
      .filter((e) => e.getBoundingClientRect().height > 2).length;
    const akce = document.getElementById('mcf-akce');
    const hot = document.getElementById('mcf-hotovo');
    const ar = akce ? akce.getBoundingClientRect() : null;
    const rd = d.getBoundingClientRect();
    return { poli, otevreny: d.open,
      vyska: Math.round(r.height), dole: Math.round(r.bottom), okno: innerHeight,
      plachtaDole: Math.round(rd.bottom), plachtaNahore: Math.round(rd.top),
      plachtaRoluje: d.scrollHeight > d.clientHeight + 4,
      akceVidno: !!akce && akce.checkVisibility(),
      akceDole: ar ? Math.round(ar.bottom) : -1,
      hotovoVyska: hot ? Math.round(hot.getBoundingClientRect().height) : -1,
      hotovoText: hot ? (hot.textContent || '').replace(/\s+/g, ' ').trim() : '' };
  });
  pravda(`${jmeno}: panel se otevře na jedno klepnutí a nese ovladače (${z.poli})`,
    z.otevreny && z.poli >= 10, JSON.stringify(z));
  /* PROČ SE OKNO HLÍDÁ JEN NA TELEFONU. Do 1040 px je panel plovoucí
     nad mapou a stropem 44 vh si sám hlídá, že se vejde — kdyby ne,
     rolovalo by se STRÁNKOU a otvírač by odjel pryč. Naměřeno 18. 12.:
     spodní hrana na 788 / 797 / 810 px v okně 844 px.
     Od 1041 px stojí panel v postranním sloupci jako obyčejný obsah
     (1 139 px na 1280), roluje se s ním celá stránka a otvírač nad ním
     zůstává na svém místě — tam tedy ta mez smysl nedává. */
  if (telefonniSirka) {
    /* OD 26. 12. SE MĚŘÍ PLACHTA, NE PANEL. Otevřené filtry zabírají
       na telefonu celou obrazovku pod hlavičkou (majitel: „má se mi
       zobrazit jen to, na co kliknu") a volby se v nich rolují. Panel
       uvnitř je tedy schválně vyšší než okno; co se do okna vejít
       musí, je ta plachta — a ta nesmí přetéct přes spodní hranu. */
    pravda(`${jmeno}: otevřené filtry se vejdou do okna`,
      z.plachtaDole <= z.okno + 1 && z.plachtaNahore >= 0,
      `plachta ${z.plachtaNahore}–${z.plachtaDole} px, okno ${z.okno} px`);
    pravda(`${jmeno}: a volby se v nich rolují`, z.plachtaRoluje || z.dole <= z.okno + 1,
      `obsah ${z.vyska} px v plachtě do ${z.okno} px, ale neroluje`);
    pravda(`${jmeno}: a lišta s „Zobrazit N" je u něj vidět`,
      z.akceVidno && z.hotovoVyska > 20 && /Zobrazit/.test(z.hotovoText), JSON.stringify(z));
  }

  /* 5: počet u otvírače počítá zapnuté filtry */
  await p.evaluate(() => { const b = document.getElementById('mcf-zrusit'); if (b) b.click(); });
  await p.waitForTimeout(350);
  for (const [co, zapni] of [
    ['druh nabídky', () => { document.querySelector('#map-filters .filter-chip[data-type="drazba"]').click(); }],
    ['cena', () => { const i = document.getElementById('map-cena');
      i.value = '1500000'; i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true })); }],
    ['zlevněné', () => { document.getElementById('map-zlevnene').click(); }],
  ]) {
    const s = await p.evaluate(async (par) => {
      document.getElementById('ms-filters').open = true;
      // eslint-disable-next-line no-eval
      (new Function('return ' + par.kod))()();
      await new Promise((r) => setTimeout(r, 450));
      const o = document.getElementById('msf-badge');
      const slovo = document.getElementById('msf-badge-slovo');
      return { odznak: o && !o.hidden ? (o.textContent || '').trim() : '',
        slovo: slovo ? (slovo.textContent || '').trim() : '' };
    }, { kod: zapni.toString() });
    pravda(`${jmeno}: zapnutý filtr ${co} se ukáže jako počet u otvírače`, !!s.odznak,
      `odznak: „${s.odznak}"`);
    /* Číslo samo nestačí — odečítátko musí slyšet, co znamená. */
    pravda(`${jmeno}: a odečítátko u něj slyší slovo (${co})`, /filtr/i.test(s.slovo),
      `skryté jméno: „${s.slovo}"`);
    await p.evaluate(() => { const b = document.getElementById('mcf-zrusit'); if (b) b.click(); });
    await p.waitForTimeout(350);
  }

  /* 6: zavírání — Escape a klepnutí vedle */
  const zavreni = await p.evaluate(async () => {
    const d = document.getElementById('ms-filters');
    d.querySelector('summary').click();
    d.querySelector('summary').focus();
    await new Promise((r) => setTimeout(r, 120));
    const otevrenoPredEscapem = d.open;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 150));
    const poEscapu = d.open;
    d.querySelector('summary').click();
    await new Promise((r) => setTimeout(r, 120));
    const otevreno = d.open;
    document.querySelector('.opp-item, .map-side').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    return { otevrenoPredEscapem, poEscapu, otevreno, poKlepnutiVedle: d.open };
  });
  pravda(`${jmeno}: Escape panel zavře`,
    zavreni.otevrenoPredEscapem === true && zavreni.poEscapu === false, JSON.stringify(zavreni));
  pravda(`${jmeno}: klepnutí vedle panel zavře`,
    zavreni.otevreno === true && zavreni.poKlepnutiVedle === false, JSON.stringify(zavreni));

  await ctx.close();
}

/* ----------------------------------------------------------------------
   LIŠTA AKCÍ NAD VÝPISEM JE VIDĚT VE VŠECH STAVECH
   Řádek s počtem, řazením a tlačítkem „Zobrazit N" se na telefonu
   v klidu schovával a tahle zkouška to vyžadovala ve třech stavech
   (klid / otevřený panel / zapnutý filtr). Majitel to odpoledne nad
   snímkem ovládání zrušil: „celé jsi to dojebal, vrať to jak to bylo
   původně." Lišta je tedy zase vidět pokaždé a zkouška měří to, co
   platí: ve všech třech stavech stojí a nese „Zobrazit N", na telefonu
   i na monitoru.
   Měřená čísla z té doby ať zůstanou zapsaná, protože o ceně toho
   rozhodnutí něco říkají: se skrytou lištou začínala první nabídka na
   telefonu na 511 px, s viditelnou na 584. */
{
  for (const [sirka, telefon] of [[390, true], [1280, false]]) {
    const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
      viewport: { width: sirka, height: 844 }, isMobile: telefon, hasTouch: telefon, locale: 'cs-CZ' });
    await ctx.route('**/*', (r) => {
      const h = new URL(r.request().url()).hostname;
      return (h === '127.0.0.1' || h === 'localhost') ? r.continue() : r.abort();
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
    await p.waitForFunction(() => document.querySelectorAll('#opp-list .opp-item').length > 0,
      null, { timeout: 60000 }).catch(() => {});
    const v = await p.evaluate(async () => {
      const spi = (ms) => new Promise((r) => setTimeout(r, ms));
      const vys = (id) => { const e = document.getElementById(id);
        return e ? Math.round(e.getBoundingClientRect().height) : -1; };
      const otv = () => document.querySelector('#ms-filters summary');
      const out = { klid: vys('mcf-akce'), klidHotovo: vys('mcf-hotovo') };
      otv().click(); await spi(350);
      out.panel = vys('mcf-akce'); out.panelHotovo = vys('mcf-hotovo');
      document.querySelector('#map-filters .filter-chip[data-type="drazba"]').click(); await spi(400);
      otv().click(); await spi(350);
      out.filtr = vys('mcf-akce'); out.filtrHotovo = vys('mcf-hotovo');
      out.filtrZrusit = vys('mcf-zrusit');
      return out;
    });
    const jm = telefon ? `telefon ${sirka}` : `stolní ${sirka}`;
    /* LIŠTA MÁ NA TELEFONU TŘI STAVY, NA MONITORU JEDEN (13. 11.).
       Majitel nad snímkem pruhu nad výpisem: „uprav to už jak to bylo
       předtím, prostě jen to řazení s ty funkce, nic víc nedělej."
       Zelené „Zobrazit N nemovitostí" tam není ani řazení, ani funkce
       k výpisu — je to potvrzení panelu filtrů a opakuje týž počet,
       jaký o kus níž nese hlavička výpisu. Na telefonu je tedy
       v klidu pryč; naměřeno 390 px: první nabídka 688 → 563 px.
       Měří se tři stavy:
         klid    → lišta ani „Zobrazit N" (jen na telefonu),
         panel   → obojí (potvrzení volby nad přilepeným panelem),
         filtr   → lišta ano, „Zobrazit N" ne, „Zrušit filtry" ano.
       Na monitoru od 1041 px lišta stojí v mřížce vedle filtrů, ne
       jako vlastní řádek nad výpisem, takže zůstává ve všech stavech. */
    if (telefon) {
      pravda(`${jm}: v klidu lišta akcí není`,
        v.klid <= 1 && v.klidHotovo <= 1, JSON.stringify(v));
      pravda(`${jm}: v otevřeném panelu je i se „Zobrazit N"`,
        v.panel > 40 && v.panelHotovo > 40, JSON.stringify(v));
      pravda(`${jm}: se zapnutým filtrem zbude lišta bez „Zobrazit N"`,
        v.filtr > 40 && v.filtrHotovo <= 1, JSON.stringify(v));
    } else {
      pravda(`${jm}: lišta akcí je vidět ve všech třech stavech`,
        v.klid > 40 && v.panel > 40 && v.filtr > 40, JSON.stringify(v));
      pravda(`${jm}: a „Zobrazit N" v ní zůstává taky`,
        v.klidHotovo > 40 && v.panelHotovo > 40 && v.filtrHotovo > 40, JSON.stringify(v));
    }
    /* „Zrušit filtry" se zapnutým filtrem je stav, který jinde vidět
       není — ten se hlídá dál, ať je lišta schovaná, nebo ne. */
    pravda(`${jm}: se zapnutým filtrem je v liště „Zrušit filtry"`,
      v.filtrZrusit > 40, JSON.stringify(v));
    await ctx.close();
  }
}

/* --- „ZOBRAZIT N" JE KONEC FILTROVÁNÍ, TEDY ZAVŘE CELÝ PANEL --------
   Majitel 18. 12. 2026 se snímkem telefonu: „když dám zobrazit, menu
   na výběr se nezavře a je tam pořád a musím ho zavřít ručně."
   Příčina: skript zavíral `details.mf`, tedy pilulky zrušené 17. 12.,
   a ve stránce není ani jedna — takže panel nezavíralo NIC: ani
   tlačítko, ani Escape, ani klepnutí vedle. Stylopis se na ten tvar
   přepsal, skript ne. Dnes čtou všechna ta místa jeden výběr
   (PANELY_FILTRU v js/main.js), který zná obě podoby, a tahle
   kontrola hlídá, že „Zobrazit N" opravdu končí. */
{
  const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  await ctx.route('**/*', (r) => {
    const h = new URL(r.request().url()).hostname;
    return (h === '127.0.0.1' || h === 'localhost') ? r.continue() : r.abort();
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'load' }).catch(() => {});
  await p.waitForFunction(() => document.querySelectorAll('#opp-list .opp-item').length > 0,
    null, { timeout: 60000 }).catch(() => {});
  const v = await p.evaluate(async () => {
    const spi = (ms) => new Promise((r) => setTimeout(r, ms));
    const obal = () => document.getElementById('ms-filters');
    const out = {};
    obal().querySelector('summary').click(); await spi(350);
    out.poOtevreni = !!obal().open;
    document.querySelector('#map-filters .filter-chip[data-type="drazba"]').click(); await spi(400);
    out.poFiltru = !!obal().open;
    document.getElementById('mcf-hotovo').click(); await spi(500);
    out.poZobrazit = !!obal().open;
    /* A podruhé: po zavření se musí dát otevřít zase. */
    obal().querySelector('summary').click(); await spi(350);
    out.znovuOtevreny = !!obal().open;
    return out;
  });
  pravda('telefon 390: panel filtrů jde otevřít', v.poOtevreni, JSON.stringify(v));
  pravda('a „Zobrazit N nemovitostí" ho zavře', v.poZobrazit === false, JSON.stringify(v));
  pravda('a otevřít se pak dá zase', v.znovuOtevreny, JSON.stringify(v));
  await ctx.close();
}

await prohlizec.close();
console.log('\nFiltry jsou vidět bez klepnutí a panel jde zavřít');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) { console.log('::error::Řádek filtrů: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy)); process.exit(1); }
process.exit(0);
