/* Čtení stránky, která se vykresluje až v prohlížeči
   ==================================================================
   PROČ TENHLE SOUBOR VZNIKL. Obě sondy čtou jen HTML, které server
   pošle — a na tom 3. 11. naostro skončily:

     · podmínky Bezrealitek: „málo textu — stránka se vykresluje až
       v prohlížeči, takhle se to nezjistí",
     · elektronickedrazby.cz: totéž,
     · ÚZSVM: verdikt „skořápka", 0 m² a 0× slovo „pozemek" i po třech
       dalších adresách a po cestě přes sitemap.

   U všech tří platí, že text TAM JE — jen ho skládá skript. Odpověď
   na majitelovu otázku („smělo by se to čist?", „nese to pozemky?")
   tedy nestála na zdroji, ale na tom, čím ho čteme.

   CO SE TÍM NEMĚNÍ, A JE TO DŮLEŽITÉ. robots.txt platí dál, a platí
   PŘÍSNĚJI než u běžného prohlížeče: kontroluje se nejen ta stránka,
   ale KAŽDÝ podřízený soubor, který by si vykreslování vyžádalo.
   Co robots.txt nedovoluje, se zahodí — stránka se pak vykreslí jen
   částečně a zapíše se, kolik požadavků se zahodilo. Cizí hosty
   (měřidla, reklama, fonty) se nestahují vůbec; nemají s podmínkami
   ani s nabídkami nic společného a stránka je k přečtení nepotřebuje.

   ŽÁDNÉ VYDÁVÁNÍ SE ZA NĚKOHO JINÉHO. Jde ven táž hlavička
   user-agent jako u obyčejného čtení, tedy včetně jména robota a
   odkazu. Nic se neobchází, jen se čte to, co by viděl člověk.
   ================================================================== */

/**
 * Co se při vykreslování zahodilo, ve tvaru pro nález sondy.
 * Prázdné seznamy se nezapisují, aby nález nenafukovaly.
 */
export function zahozene(v) {
  const z = { zablokovano: (v && v.zablokovano) || 0, cizich: (v && v.cizich) || 0 };
  if (v && v.cizinci && v.cizinci.length) z.cizinci = v.cizinci;
  if (v && v.zakazane && v.zakazane.length) z.zakazane = v.zakazane;
  return z;
}

/** Kolik jmen zahozených hostů a zakázaných cest se nejvýš zapíše. */
export const STROP_JMEN = 8;

/* PŘÍPONY, ZA KTERÝMI ZAČÍNÁ CIZÍ ORGANIZACE. Bez nich by se dvě
   poslední části jména čítaly jako doména, a pak by `cizi-urad.gov.cz`
   vycházel jako TÝŽ web jako `nabidkamajetku.gov.cz` — jiný úřad,
   vlastní robots.txt. Změřeno 3. 11.: `stejnyWeb` to tak opravdu
   vracela, a protože se právě na gov.cz má začít čist, nešlo to
   nechat. Seznam je krátký a jen z toho, co nás může potkat. */
export const VICEDILNE_PRIPONY = [
  'gov.cz', 'gov.sk', 'gov.uk', 'co.uk', 'org.uk', 'ac.uk', 'com.au', 'com.br',
];

/** Stejný host, nebo jeho podřízená část (www.x.cz ↔ x.cz ↔ api.x.cz). */
export function stejnyWeb(host, cil) {
  const a = String(host || '').replace(/^www\./, '').toLowerCase();
  const b = String(cil || '').replace(/^www\./, '').toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const koren = (x) => {
    const c = x.split('.');
    const dve = c.slice(-2).join('.');
    return c.slice(VICEDILNE_PRIPONY.includes(dve) ? -3 : -2).join('.');
  };
  return koren(a) === koren(b);
}

/**
 * Prohlížeč, kterým se dá přečíst jedna stránka.
 *
 * `smiCist(url)` je funkce zvenčí: vrací `true/false`, jestli to
 * robots.txt dovoluje. Předává se, aby se dala ve zkoušce podstrčit —
 * a aby tenhle soubor nemusel vědět nic o tom, jak se robots.txt čte.
 */
export async function tvorProhlizec({ chromium, smiCist, ua, casLimit = 20000 } = {}) {
  if (!chromium) throw new Error('bez prohlížeče: chromium se nepředalo');
  const kde = process.env.PW_CHROMIUM || '';
  const prohlizec = await chromium.launch(Object.assign(
    { args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
  const ctx = await prohlizec.newContext({
    userAgent: ua || undefined, locale: 'cs-CZ', serviceWorkers: 'block',
  });
  let zablokovano = 0, cizich = 0;
  /* PROČ SE ZAHOZENÉ ZAPISUJÍ JMENOVITĚ. Samo číslo („8 cizích hostů")
     neodpovídá na nic. Teprve jméno rozhodne, jestli šlo o měřidla a
     reklamu — pak je skořápka opravdu skořápka — nebo o vlastní datové
     rozhraní na sousední doméně, a to je druhá cesta, o které má
     majitel vědět. Totéž u zákazů: když robots.txt nedovoluje právě tu
     adresu, ze které se nabídky načítají, je odpověď na „smíme to
     čist?" záporná, a je to měřením podložené, ne odhad. */
  const cizinci = new Map();
  const zakazane = new Map();
  await ctx.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (!stejnyWeb(u.hostname, ctx.__host)) {
      cizich++;
      cizinci.set(u.hostname, (cizinci.get(u.hostname) || 0) + 1);
      return r.abort();
    }
    let smi = true;
    try { smi = await smiCist(u.href); } catch (e) { smi = false; }
    if (!smi) {
      zablokovano++;
      zakazane.set(u.pathname, (zakazane.get(u.pathname) || 0) + 1);
      return r.abort();
    }
    return r.continue();
  });
  /* Seřadit podle počtu požadavků: co se stahuje nejčastěji, bývá to
     podstatné. Strop je proti tomu, aby se do nálezu nevešla stovka
     měřidel. */
  const nejcastejsi = (m) => [...m.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0]))
    .slice(0, STROP_JMEN)
    .map(([co, kolik]) => ({ co, kolik }));
  /* DATOVÉ ODPOVĚDI. Nalezeno měřením 4. 11.: ÚZSVM je aplikace, která
     si obsah dotahuje sama, takže ve vykresleném HTML nabídky nejsou
     a ze samotné stránky se čtečka napsat nedá. Co se ale dá udělat,
     je POSLECHNOUT SI, odkud si ta aplikace data bere — a to je přesně
     ta adresa, kterou by čtečka potřebovala. Zapisuje se jen to, co
     prohlížeč stejně stahoval (žádný požadavek se nepřidává) a jen
     odpovědi, které vypadají na data, ne na obrázky a styly. */
  /* `image/svg+xml` je OBRÁZEK, ne data. Chytlo se to na první ostré
     ohledání (ÚZSVM 4. 11.): mezi třemi „datovými" odpověďmi byly dvě
     loga a jen jedna byla to, o co šlo. */
  const DATOVY_TYP = /json|csv|xml|text\/plain/i;
  const NENI_DATO = /^image\//i;
  const STROP_DATOVYCH = 12;
  /* OBRÁZKY SE ZAPISUJÍ ZVLÁŠŤ — PROTOŽE JE TAKY POTŘEBUJEME NAJÍT.
     Přidáno 18. 12. 2026. Z 226 nabídek bez fotky jich 225 je ze
     zdrojů, kde fotky na webu JSOU, jen nevíme, na jaké adrese: třeba
     OK dražby mají v odpovědi API `imageSnippets` jen s čísly, a to,
     jak z čísla vznikne adresa obrázku, se dá zjistit jedině tím, že
     se člověk podívá, co si stránka stahuje. Dřív to sonda zahazovala
     (a správně — mezi „datové" to nepatří), takže zbývalo hádat.
     Zapisují se TVARY adres, ne tři sta konkrétních obrázků. */
  const STROP_OBRAZKU = 10;
  /* KLEPNUTÍ ZA OPONU. Přidáno 18. 12. 2026, a je to nález z ostrého
     ohledání: Státní pozemkový úřad přepsal web na aplikaci, takže
     čtečka, která v HTML hledala odkaz na CSV, přestala najednou
     přinášet cokoli (0 nabídek proti mediánu 549). Vykreslení samo
     nestačilo — seznam kampaní na stránce JE, ale soubory visí za
     tlačítkem „Soubory ke stažení" a dokud na ně nikdo neklepne,
     neudělá prohlížeč ten dotaz, kvůli kterému se celé ohledání dělá.
     Je to pořád jen dívání: klepne se na to, nač by klepl člověk, na
     téže stránce, a robots.txt platí u každého požadavku dál. Strop je
     nízký schválně — sonda má ukázat TVAR, ne proklikat web. */
  const STROP_KLEPNUTI = 3;
  return {
    async vykresli(url, { klepni = '' } = {}) {
      ctx.__host = new URL(url).hostname;
      zablokovano = 0; cizich = 0; cizinci.clear(); zakazane.clear();
      const datove = [];
      const obrazky = new Map();
      const page = await ctx.newPage();
      page.on('response', (odp) => {
        try {
          const typ = odp.headers()['content-type'] || '';
          const u = odp.url();
          if (NENI_DATO.test(typ)) {
            /* Týž tvar jako u odkazů: čísla pryč, ať je vidět vzor.
               DOTAZ ZŮSTÁVÁ. Zahazoval se — a hned na prvním ostrém
               ohledání (OK dražby) z toho zbylo „/_next/image", což
               je jen optimalizátor obrázků a skutečná adresa fotky
               stojí právě v tom dotazu (?url=…). Čísla se maskují
               i v něm, takže je to pořád tvar, ne výpis souborů. */
            const vzor = u.replace(/\d{2,}/g, '<číslo>').slice(0, 200);
            if (obrazky.size < STROP_OBRAZKU || obrazky.has(vzor)) {
              obrazky.set(vzor, (obrazky.get(vzor) || 0) + 1);
            }
            return;
          }
          if (!DATOVY_TYP.test(typ)) return;
          if (datove.length >= STROP_DATOVYCH) return;
          /* A ZPŮSOB I TĚLO DOTAZU. Naměřeno 4. 11. u ÚZSVM: na nalezené
             adrese `/api/Property/List` vrátí GET rovnou HTTP 405 —
             je to POST s filtrem v těle. Bez toho těla je adresa sama
             k ničemu, čtečka by neměla co poslat. */
          const r = odp.request();
          let telo = null;
          try { telo = r.method() === 'GET' ? null : (r.postData() || null); } catch { telo = null; }
          datove.push({ url: u.slice(0, 300), stav: odp.status(), typ: typ.slice(0, 60),
            zpusob: r.method(), telo: telo ? String(telo).slice(0, 400) : null });
        } catch { /* odpověď, na kterou se už nedá dosáhnout, se jen nezapíše */ }
      });
      try {
        /* `domcontentloaded` a pak doběh na síti: `load` na stránkách
           s nekonečným měřením nedojde nikdy. */
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: casLimit });
        await page.waitForLoadState('networkidle', { timeout: casLimit }).catch(() => {});
        /* A teprve teď se klepne — až po doběhu, ať je vidět, co přibylo
           klepnutím, a ne co se stahovalo při načtení. */
        const klepnuto = [];
        if (klepni) {
          let vzor = null;
          try { vzor = new RegExp(klepni, 'i'); }
          catch (e) { klepnuto.push({ popis: klepni, chyba: 'vzor nejde přečíst: ' + e.message }); }
          if (vzor) {
            const kandidati = page.locator('button, a, summary, [role="button"], [role="tab"]')
              .filter({ hasText: vzor });
            const nalezeno = await kandidati.count().catch(() => 0);
            if (!nalezeno) klepnuto.push({ popis: klepni, chyba: 'na stránce není nic, na co by to sedělo' });
            for (let i = 0; i < Math.min(nalezeno, STROP_KLEPNUTI); i++) {
              const e = kandidati.nth(i);
              let popis = '';
              try { popis = ((await e.innerText()) || '').replace(/\s+/g, ' ').trim().slice(0, 80); }
              catch { popis = '(bez textu)'; }
              let chyba = null;
              try { await e.click({ timeout: 5000 }); }
              catch (x) { chyba = (x && x.message ? x.message : String(x)).split('\n')[0].slice(0, 120); }
              /* A POČKAT, I KDYŽ SÍŤ UŽ MLČÍ. Naměřeno 18. 12. na SPÚ:
                 po klepnutí stálo ve vykresleném textu „Načítání
                 nabídek…" a mezi datovými odpověďmi nic — dotaz se
                 vypravil AŽ POTOM, co networkidle dohlásilo klid.
                 Prohlížeč totiž hlásí klid od posledního požadavku, ne
                 od chvíle, kdy aplikace dopočítá, že nějaký udělá.
                 Dvě vteřiny navíc a pak znovu na klid: levnější než
                 ohledání, které skončí u „načítá se". */
              await page.waitForLoadState('networkidle', { timeout: casLimit }).catch(() => {});
              await page.waitForTimeout(2000);
              await page.waitForLoadState('networkidle', { timeout: casLimit }).catch(() => {});
              klepnuto.push(chyba ? { popis, chyba } : { popis });
            }
          }
        }
        const html = await page.content();
        const text = await page.evaluate(() => (document.body && document.body.innerText) || '');
        /* ODKAZY NA VLASTNÍM WEBU. U aplikace, která si obsah dotahuje
           sama, je tohle jediný způsob, jak zjistit, jak vypadá adresa
           jedné nabídky — a bez té by nabídka na našem webu neměla kam
           odkazovat. Bere se jen vlastní web a jen prvních pár tvarů,
           ne celé menu. */
        const odkazy = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]'))
          .map((a) => a.getAttribute('href') || '')
          .filter((h) => h && !/^(#|mailto:|tel:|javascript:)/i.test(h))
          .slice(0, 400));
        /* Tvary adres: čísla se zahodí, ať je vidět VZOR, ne tři sta
           konkrétních nabídek. `/detail/150921` → `/detail/<číslo>`. */
        const vzory = new Map();
        for (const h of odkazy) {
          const vzor = h.replace(/\d{2,}/g, '<číslo>').replace(/[?&][^=]+=[^&]*/g, (m) => m.replace(/=[^&]*/, '=…'));
          vzory.set(vzor, (vzory.get(vzor) || 0) + 1);
        }
        const tvaryOdkazu = [...vzory.entries()]
          .sort((a, b) => b[1] - a[1]).slice(0, 15).map(([vzor, kolik]) => ({ vzor, kolik }));
        return {
          html, text, zablokovano, cizich, datove, tvaryOdkazu, klepnuto,
          tvaryObrazku: [...obrazky.entries()].sort((x, y) => y[1] - x[1])
            .map(([vzor, kolik]) => ({ vzor, kolik })),
          cizinci: nejcastejsi(cizinci), zakazane: nejcastejsi(zakazane),
        };
      } finally { await page.close().catch(() => {}); }
    },
    async zavri() { await ctx.close().catch(() => {}); await prohlizec.close().catch(() => {}); },
  };
}
