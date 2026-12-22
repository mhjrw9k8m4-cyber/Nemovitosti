#!/usr/bin/env node
/* ŘEZY DAT MUSÍ DÁT DOHROMADY CELEK
   ==================================================================
   Řez okresu je kopie části dat. Kopie se rozcházejí — a u dat je to
   horší než u kódu, protože rozejitá kopie vypadá úplně normálně:
   soubor se stáhne, JSON se přečte, čísla se zobrazí. Jen jsou stará.

   Kontroluje se:
     1. že každý okres z celku má svůj řez a žádný nepřebývá,
     2. že se součet řezů rovná celku — nabídka po nabídce, podle klíče,
     3. že hlavička řezu (datum obnovy) souhlasí s celkem,
     4. že rejstřík data/index.json popisuje to, co na disku opravdu je,
     5. že tvar nabídky v řezu je týž jako v celku (aby stačilo přepnout
        adresu a nic jiného),
     6. že to vůbec k něčemu je — tedy že řez je řádově menší než celek.
   ================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { slug, tabulkaOkresKraj, seskupPodleUzemi, okresyKraje, inzerentiSloupcove, osireleRezy }
  from './generate-data-rezy.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const celek = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8'));
const syrove = celek.opportunities || [];
/* ŘEZ JE TO, CO WEB UKAZUJE — tedy celek BEZ duplicit, a odstraněné
   TOUŽ funkcí jako na mapě. Dokud se tu srovnávalo se syrovým souborem,
   mluvila kontrola jiným jazykem než stránky: rejstřík tvrdil u Hodonína
   121 pozemků, stránka 119, a nic to nehlásilo. */
const PKH = createRequire(import.meta.url)(path.join(ROOT, 'js', 'hlidani-logika.js'));
/* A NEJEN BEZ DUPLICIT — taky bez dražeb po termínu. Proběhlá dražba
   není nabídka a okresní stránky ji nepočítají odjakživa; řezy ji
   počítaly dál, takže web o Praze-východ tvrdil 54 na stránce a 55
   v datech. Pozná se to jediný den v roce, totiž den po dražbě.
   Podmínka je společná, viz js/terminy.js. */
createRequire(import.meta.url)(path.join(ROOT, 'js', 'terminy.js'));
const T = globalThis.PK_TERMINY;
const bezDuplicit = PKH.bezDuplicit(syrove);
const vse = bezDuplicit.filter((o) => !T.poTerminu(o));
/* SLOVO SE ODVOZUJE Z MNOŽINY, KTEROU TO ČÍSLO POČÍTÁ (§ 420).
   Stál tu vzorek s „pozem" napevno. Jak přišly první nepozemkové
   nabídky, začaly dotčené stránky správně hlásit „nemovitostí" — a
   vzorek pak sedl na JINOU dlaždici, takže kontrola porovnávala cizí
   číslo. Rozhodnutí se bere ze stejného modulu jako na webu. */
/* SLOVO SE TU ODVOZUJE ZNOVU, NE Z TÉŽE FUNKCE JAKO NA WEBU.

   Napsal jsem to nejdřív přes KATEGORIE.slovaPoctu() — tedy přes
   tutéž funkci, jakou se řídí generátor. Sabotáž to shodila hned:
   když slovaPoctu začne vracet „pozemků" vždycky, generátor i zkouška
   se shodnou na té samé lži a hlídač MLČÍ. Dvě pravdy, které se
   shodnou na nepravdě, nejsou kontrola.

   Pravidlo je proto vysloveno ZNOVU a z dat: jsou-li v té množině
   samé pozemky, musí stránka říkat „pozemků"; je-li mezi nimi cokoli
   jiného, musí říkat „nemovitostí". Je to druhá kopie dvou podmínek
   — a je tu schválně, ze stejného důvodu, z jakého si test-kam-dal
   přepočítává celý rozcestník. */
const kmenSlova = (nab) => ((nab || []).every((o) => !o || !o.kat || o.kat === 'pozemek') ? 'pozemk' : 'nemovitost');
const POD_OKRESY = {};
for (const o of vse) (POD_OKRESY[o.okres] = POD_OKRESY[o.okres] || []).push(o);
pravda(`celek se přečetl (${syrove.length} nabídek, bez duplicit ${vse.length})`,
  syrove.length > 500, `nabídek ${syrove.length}`);
pravda('a duplicity v něm opravdu jsou (jinak kontroly níž nic nerozliší)',
  syrove.length > vse.length, `syrově ${syrove.length}, bez duplicit ${vse.length}`);
/* Odstranit se smí jen hrstka. Kdyby pravidlo začalo zahazovat skutečné
   nabídky, řezy by tichounku zhubly a tahle mez to zastaví. */
pravda('a odstraní se jich jen hrstka, ne desetina webu',
  syrove.length - vse.length < syrove.length * 0.05,
  `odstraněno ${syrove.length - vse.length} z ${syrove.length}`);

const dirOkres = path.join(ROOT, 'data', 'okres');
pravda('adresář s řezy existuje', fs.existsSync(dirOkres), 'data/okres/ chybí');
if (!fs.existsSync(dirOkres) || !vse.length) {
  console.log(zpravy.join('\n')); process.exit(1);
}

/* 1) každý okres má řez, žádný nepřebývá */
const okresyVDatech = [...new Set(vse.map((o) => o.okres).filter(Boolean))].sort();
const soubory = fs.readdirSync(dirOkres).filter((f) => f.endsWith('.json'));
const chybi = okresyVDatech.filter((o) => !soubory.includes(`${slug(o)}.json`));
pravda(`každý okres z dat má svůj řez (${okresyVDatech.length})`,
  chybi.length === 0, `chybí: ${chybi.slice(0, 4).join(', ')}`);

/* 2) součet řezů = celek, nabídka po nabídce */
const klic = (o) => [o.place, o.parcel, o.okres, o.price, o.area, o.lat, o.lng].join('|');
const vCelku = new Map(vse.map((o) => [klic(o), o]));
const vRezech = new Map();
let bajtuNejvetsi = 0, bajtuNejmensi = Infinity;
const spatnaHlavicka = [], cizi = [];
for (const f of soubory) {
  const r = JSON.parse(fs.readFileSync(path.join(dirOkres, f), 'utf8'));
  const b = fs.statSync(path.join(dirOkres, f)).size;
  bajtuNejvetsi = Math.max(bajtuNejvetsi, b);
  if ((r.opportunities || []).length) bajtuNejmensi = Math.min(bajtuNejmensi, b);
  if (r.updated !== celek.updated || r.updated_at !== celek.updated_at) spatnaHlavicka.push(f);
  for (const o of r.opportunities || []) {
    vRezech.set(klic(o), o);
    /* Nabídka z jiného okresu v řezu je tišší vada než chybějící:
       číslo na stránce okresu by pak bylo vyšší, než má být. */
    if (r.rez && r.rez.nazev && o.okres !== r.rez.nazev) cizi.push(`${f}: ${o.okres}`);
  }
}
pravda('a hlavička (datum obnovy) každého řezu souhlasí s celkem',
  spatnaHlavicka.length === 0, `${spatnaHlavicka.length}: ` + spatnaHlavicka.slice(0, 3).join(', '));
pravda('v řezu nestojí nabídka z jiného okresu',
  cizi.length === 0, cizi.slice(0, 3).join('; '));

const nejsouVRezech = [...vCelku.keys()].filter((k) => !vRezech.has(k));
const nejsouVCelku = [...vRezech.keys()].filter((k) => !vCelku.has(k));
pravda(`součet řezů se rovná celku (${vRezech.size} nabídek)`,
  nejsouVRezech.length === 0 && nejsouVCelku.length === 0,
  `v celku a ne v řezech: ${nejsouVRezech.length}, v řezech a ne v celku: ${nejsouVCelku.length}`);

/* 5) tvar nabídky je týž */
const pole = (o) => Object.keys(o).sort().join(',');
const tvaryCelek = new Set(vse.map(pole));
const tvaryRez = new Set([...vRezech.values()].map(pole));
const noveTvary = [...tvaryRez].filter((t) => !tvaryCelek.has(t));
pravda('nabídka v řezu má tytéž klíče jako v celku (stačí přepnout adresu)',
  noveTvary.length === 0, `${noveTvary.length} neznámých tvarů`);

/* 4) rejstřík */
const rejstrikCesta = path.join(ROOT, 'data', 'index.json');
pravda('rozcestník data/index.json existuje', fs.existsSync(rejstrikCesta));
if (fs.existsSync(rejstrikCesta)) {
  const R = JSON.parse(fs.readFileSync(rejstrikCesta, 'utf8'));
  const sedi = [];
  for (const r of R.rezy || []) {
    const c = path.join(ROOT, r.soubor);
    if (!fs.existsSync(c)) { sedi.push(`${r.soubor} neexistuje`); continue; }
    const obsah = JSON.parse(fs.readFileSync(c, 'utf8'));
    /* Vstup cenového modelu (uroven: 'model') nenese „opportunities",
       ale sloupce — počet se u něj čte z délky sloupce s výměrou.
       Měří ho scripts/test-model-vstup.mjs; tady jde jen o to, aby
       rejstřík nelhal o tom, co na disku je. */
    const kolik = r.uroven === 'model'
      ? (Array.isArray(obsah.a) ? obsah.a.length : -1)
      : (obsah.opportunities || []).length;
    if (kolik !== r.pocet) {
      sedi.push(`${r.soubor}: rejstřík ${r.pocet}, soubor ${kolik}`);
    }
  }
  /* A ten jeden model v rejstříku být MUSÍ — jinak by se dal tiše
     přestat vyrábět a stránky pozemků by zase sáhly po celku. */
  pravda('rejstřík jmenuje i vstup cenového modelu',
    (R.rezy || []).some((r) => r.uroven === 'model' && r.soubor === 'data/model.json'),
    'data/model.json v rozcestníku není');
  pravda(`rozcestník popisuje to, co na disku je (${(R.rezy || []).length} řezů)`,
    sedi.length === 0, sedi.slice(0, 3).join('; '));
  pravda('a jmenuje okresy každého kraje (krajské řezy se schválně nedělají)',
    R.kraje && Object.keys(R.kraje).length >= 10
    && Object.values(R.kraje).every((k) => Array.isArray(k.okresy) && k.okresy.length),
    'chybí soupis krajů nebo je prázdný');
  const soucetKraju = Object.values(R.kraje || {}).reduce((s, k) => s + k.pocet, 0);
  pravda('a počty v krajích dávají dohromady celek',
    soucetKraju === vse.filter((o) => o.okres).length,
    `kraje ${soucetKraju}, celek ${vse.length}`);
  pravda('a rejstřík přiznává, kolik duplicit z celku odpadlo',
    R.celek && R.celek.pocet === vse.length
    && R.celek.pocet_v_souboru === syrove.length
    && R.celek.duplicit === syrove.length - bezDuplicit.length
    && R.celek.po_terminu === bezDuplicit.length - vse.length,
    `rejstřík: ${JSON.stringify(R.celek)}`);
}

/* 5b) POČET V ŘEZU SE MUSÍ ROVNAT ČÍSLU NA STRÁNCE OKRESU.
   Tohle je ta kontrola, která chyběla. Řezy a stránky vznikají ze
   stejných dat, ale každé svým skriptem — a dokud se nikde nesrovnávaly,
   mohly si tiše odporovat: u deseti okresů tvrdil řez o jeden až tři
   pozemky víc než stránka, protože stránka duplicity odstraňuje a řez
   ne. Číslo na stránce je to, co člověk vidí; číslo v datech je to, co
   si odnese stroj. Dvě různá čísla pro tutéž věc jsou vada bez ohledu
   na to, které z nich je „správnější". */
{
  const nesedi = [];
  let zmereno = 0;
  for (const r of (JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8')).rezy || [])) {
    const stranka = path.join(ROOT, `pozemky-okres-${slug(r.nazev)}.html`);
    if (!fs.existsSync(stranka)) continue;
    const h = fs.readFileSync(stranka, 'utf8');
    /* Číslo se bere z věty „… 119 pozemků …" — mezery v něm mohou být
       nezlomitelné (sazba), tak se odstraní obojí. */
    const m = new RegExp('(\\d[\\d\\u00a0\\u202f ]*)\\s*' + kmenSlova(POD_OKRESY[r.nazev] || [])).exec(h);
    if (!m) continue;
    zmereno++;
    const naStrance = parseInt(m[1].replace(/[^\d]/g, ''), 10);
    if (naStrance !== r.pocet) nesedi.push(`${r.nazev}: stránka ${naStrance}, řez ${r.pocet}`);
  }
  pravda(`srovnalo se ${zmereno} okresních stránek s řezy (jinak kontrola měří prázdno)`,
    zmereno >= 70, `jen ${zmereno}`);
  pravda('a u každého okresu stojí v datech totéž číslo jako na jeho stránce',
    nesedi.length === 0, `${nesedi.length}: ` + nesedi.slice(0, 5).join('; '));
}

/* 6) k čemu to je */
pravda(`největší řez je řádově menší než celek (${(bajtuNejvetsi / 1024).toFixed(0)} kB`
  + ` proti ${(fs.statSync(path.join(ROOT, 'data', 'opportunities.json')).size / 1024).toFixed(0)} kB)`,
  bajtuNejvetsi < fs.statSync(path.join(ROOT, 'data', 'opportunities.json')).size / 3,
  'řezy nejsou o mnoho menší — k čemu by pak byly');

/* 7) ŘEZ PRO ÚVODNÍ STRÁNKU: celek bez jediného pole
   ------------------------------------------------------------------
   Úvodní stránka stahuje data/mapa.json, což má být TÝŽ soubor jako
   celek bez pole `url` a navíc s polem `dm`. Kdyby se rozešel v čemkoli
   jiném — jiné pořadí, chybějící nabídka, zaokrouhlená cena — vypadal by
   web normálně a jen by ukazoval jiná data než zbytek. Srovnává se proto
   nabídka po nabídce ZNAK ZA ZNAKEM, ne počty.

   `dm` je skóre pro pořadí výpisu: úvodní stránka řadí podle něj a bez
   předpočítaného čísla by si pro KAŽDOU nabídku musela spočítat odhad
   ceny z okolí (naměřeno 1 925 odhadů na jedno vykreslení při 24 kartách).
   Že se rovná tomu, co by spočítal prohlížeč, přeměřuje
   scripts/test-poptavka.mjs; tady se jen hlídá, že je to JEDINÉ pole,
   které řez přidává — jinak by tahle kontrola přestala být „znak za
   znakem" a propustila by cokoli dalšího. */
{
  const cesta = path.join(ROOT, 'data', 'mapa.json');
  const je = fs.existsSync(cesta);
  pravda('řez pro úvodní stránku existuje (data/mapa.json)', je, 'soubor chybí');
  if (je) {
    const M = JSON.parse(fs.readFileSync(cesta, 'utf8'));
    const mapa = M.opportunities || [];
    /* SROVNÁVÁ SE S CELKEM BEZ DUPLICIT, ne se syrovým souborem.
       Duplicity se slučují podle ADRESY ZDROJE, a tu řez nenese —
       stránka by je tedy znovu nenašla a ukázala by 24 nabídek dvakrát.
       Dělá se to proto už v překladu, touž funkcí. */
    pravda(`a má tytéž nabídky jako celek bez duplicit, v témže pořadí (${mapa.length})`,
      mapa.length === bezDuplicit.length, `řez ${mapa.length}, bez duplicit ${bezDuplicit.length}`);
    const bezUrl = (o) => { const c = Object.assign({}, o); delete c.url; delete c.fs; return JSON.stringify(c); };
    /* `dm` se před srovnáním odebere, ale NEJDŘÍV se spočítá, kolika
       nabídkám chybí — jinak by se dalo projít tím, že se pole přestane
       psát vůbec. */
    /* `fi` SE ODEČÍTÁ TAKY — PŘIBYLO 18. 12. Řez nese u nabídek
       s fotkou číslo inzerátu, protože adresu fotky z ničeho jiného
       složit nejde: `url` se v řezu maže a z názvu souboru číslo
       přečíst nelze (změřeno: začíná jím jen 1 531 z 3 277 jmen).
       Bez tohohle odečtení by kontrola hlásila rozdíl u každé
       nabídky od Bezrealitek. Že se `fi` opravdu doplňuje a odpovídá
       adrese, hlídá kontrola o kus níž — tady jde o to, že se jinak
       záznam nesmí lišit ANI ZNAKEM. */
    /* `fs` TAKY — ŘEZ HO ZKRACUJE. Stránka nabídky unese dvanáct fotek,
       úvod jen čtyři (změřeno 18. 12.: každé tři fotky navíc stojí
       28 kB po brotli na souboru, který si stahuje úvodní stránka).
       Pole se tedy liší záměrně a porovnává se zvlášť o kus níž. */
    const bezDm = (o) => { const c = Object.assign({}, o); delete c.dm; delete c.fi; delete c.fs; delete c.fn; return JSON.stringify(c); };
    const bezSkore = mapa.filter((o) => typeof o.dm !== 'number').length;
    pravda(`a skóre pro pořadí výpisu nese každá nabídka (${mapa.length})`,
      bezSkore === 0, bezSkore + ' nabídek je bez pole `dm` — spusťte node scripts/oprav.mjs');
    let rozdilny = null;
    for (let i = 0; i < Math.min(mapa.length, bezDuplicit.length); i++) {
      if (bezDm(mapa[i]) !== bezUrl(bezDuplicit[i])) { rozdilny = i; break; }
    }
    pravda('a každá nabídka je znak za znakem tatáž, jen bez pole url, se skóre a číslem fotky',
      rozdilny === null, rozdilny === null ? '' : `první rozdíl u nabídky ${rozdilny}: `
        + `řez ${JSON.stringify(mapa[rozdilny]).slice(0, 90)}`);
    /* A TO ČÍSLO MUSÍ SEDĚT NA ADRESU INZERÁTU. Kdyby se `fi` doplnilo
       špatně, složila by se adresa cizí fotky — a nikdo by si toho
       nevšiml, protože obrázek by se prostě nenačetl. Proto se
       porovnává s číslem vyčteným z `url` v celku bez duplicit. */
    const cisloZUrl = (u) => { const m = /\/(\d{3,})-nabidka-/.exec(String(u || '')); return m ? m[1] : null; };
    /* VÝJIMKA, KTERÁ NENÍ DÍRA. Fotka z Exdražeb (`fz:'ex'`) se neskládá
       z čísla inzerátu: její adresa je …/api/file/<klíč souboru> a ten
       klíč stojí celý v poli `f`. Číslo by tam bylo k ničemu, takže se
       u ní místo něj kontroluje, že ten klíč vypadá jako klíč — jinak by
       se adresa fotky nespravím způsobem taky nesložila. */
    let spatne = 0, bezCisla = 0, exKlicu = 0, exSpatnych = 0;
    for (let i = 0; i < Math.min(mapa.length, bezDuplicit.length); i++) {
      if (!mapa[i] || !mapa[i].f) continue;
      if (mapa[i].fz === 'ex') {
        exKlicu++;
        if (!/^[0-9a-f]{6,32}$/i.test(String(mapa[i].f))) exSpatnych++;
        continue;
      }
      const ocekavane = cisloZUrl(bezDuplicit[i] && bezDuplicit[i].url);
      if (!mapa[i].fi) { bezCisla++; continue; }
      if (ocekavane && String(mapa[i].fi) !== ocekavane) spatne++;
    }
    pravda('a u každé fotky sedí číslo inzerátu, ze kterého se skládá její adresa',
      spatne === 0 && bezCisla === 0,
      `špatné číslo u ${spatne}, bez čísla ${bezCisla} nabídek s fotkou`);
    pravda(`a fotka z Exdražeb má místo čísla klíč souboru (${exKlicu})`,
      exSpatnych === 0, `klíč nevypadá jako klíč u ${exSpatnych} nabídek`);
    /* POČET FOTEK V ODZNAKU MUSÍ SEDĚT NA SKUTEČNOST.
       Úvodní řez nenese jména ostatních fotek (karta vykresluje jen
       první), ale jejich POČET — a ten se nesmí rozejít s tím, kolik
       jich nabídka doopravdy má, jinak odznak slíbí osm fotek a stránka
       nabídky ukáže dvě. Jména v řezu nemají co dělat: byly by to bajty
       navíc u souboru, který si stahuje úvodní stránka. */
    let spatnyPocet = 0, jmenaVRezu = 0, sGalerii = 0;
    for (let i = 0; i < Math.min(mapa.length, bezDuplicit.length); i++) {
      const r = mapa[i] || {}, celek = bezDuplicit[i] || {};
      const maBy = (celek.f && Array.isArray(celek.fs) && celek.fs.length)
        ? celek.fs.length + 1 : 0;
      if (maBy) sGalerii++;
      if (r.fs !== undefined) jmenaVRezu++;
      if ((Number(r.fn) || 0) !== maBy) spatnyPocet++;
    }
    pravda(`a počet fotek do odznaku sedí, jména v řezu nejsou (galerie u ${sGalerii})`,
      spatnyPocet === 0 && jmenaVRezu === 0,
      `špatný počet u ${spatnyPocet}, jména zbyla u ${jmenaVRezu} nabídek`);
    /* A ŽE SE TÍM NIC NESLOUČÍ NAVÍC: pustit `bezDuplicit` na řez (tedy
       to, co udělá stránka) už nesmí najít co slučovat. Jinak by se
       počet na úvodu rozešel s počtem v řezech a na stránkách. */
    pravda('a stránka na něm už nemá co slučovat (pustí bezDuplicit znovu)',
      PKH.bezDuplicit(mapa).length === mapa.length,
      `po druhém sloučení ${PKH.bezDuplicit(mapa).length} z ${mapa.length}`);
    pravda('a adresa inzerátu v něm není ani jednou',
      !/"url"\s*:/.test(fs.readFileSync(cesta, 'utf8')),
      'pole url v řezu zůstalo — pak nic neušetří');
    const uspora = fs.statSync(path.join(ROOT, 'data', 'opportunities.json')).size - fs.statSync(cesta).size;
    pravda(`a je o co stát (${(uspora / 1024).toFixed(0)} kB surově méně než celek)`,
      uspora > 100 * 1024, `ušetří jen ${(uspora / 1024).toFixed(0)} kB`);
    pravda('a hlavička souhlasí s celkem (datum i soupis zdrojů)',
      M.updated === celek.updated && M.updated_at === celek.updated_at
        && JSON.stringify(M.sources || null) === JSON.stringify(celek.sources || null),
      `řez ${M.updated}, celek ${celek.updated}`);
  }
  /* A ŽE SI HO ÚVOD OPRAVDU BERE. Bez tohohle by se řez vyráběl do
     prázdna a nikdo by si toho nevšiml — soubor na disku je, stránka
     funguje, jen stahuje o 160 kB víc. */
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  pravda('úvodní stránka přednačítá řez, ne celek',
    /rel="preload"[^>]+data\/mapa\.json/.test(idx) && !/rel="preload"[^>]+data\/opportunities\.json/.test(idx),
    'v index.html stojí preload na celek');
  const main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  pravda('a stahuje ho i skriptem', /loadJSON\('data\/mapa\.json'\)/.test(main),
    "js/main.js si řez nebere");
  pravda('a celek si nechává jen jako záložní cestu',
    /nabidkyProUvod\(\)/.test(main) && !/Promise\.all\(\[loadJSON\('data\/opportunities\.json'\)/.test(main),
    'úvod si pořád bere celek jako první');
  /* ADRESA SE NEPŘEDÁVÁ DÁL. Handoff do sessionStorage ji nosil, a to by
     znamenalo, že ji úvod potřebuje — změřeno, že nešetří nic. */
  pravda('a handoff na stránku pozemku adresu nepředává',
    !/url: d\.url/.test(main), 'v handoffu zůstalo url: d.url');
  /* ODZNAK „ZLEVNĚNO" MUSÍ NA ŘEZ DOSEDNOUT. Historie cen je
     v data/zlevneni.json a dokud byla klíčovaná klíčem NABÍDKY (ten
     nese otisk adresy inzerátu), nenašla by se na úvodu ani jednou —
     a odznak by zmizel u 1 720 nabídek z 1 940, aniž by to cokoli
     ohlásilo. Klíč je proto klíč POZEMKU; kontrola to počítá na
     skutečných datech, ne na vzorku. */
  const KLIC = createRequire(import.meta.url)(path.join(ROOT, 'js', 'klic.js')).PKKlic;
  const zl = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'zlevneni.json'), 'utf8')); }
    catch (e) { return { nabidky: {} }; }
  })();
  const M2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'mapa.json'), 'utf8'));
  let sedi = 0;
  for (const o of M2.opportunities || []) if (zl.nabidky[KLIC.klicPozemku(o)]) sedi++;
  const celkemZl = Object.keys(zl.nabidky || {}).length;
  pravda(`a historie cen na řez dosedne (${sedi} z ${celkemZl} v zlevneni.json)`,
    celkemZl > 0 && sedi >= celkemZl * 0.9,
    `našlo se ${sedi} z ${celkemZl} — odznak „Zlevněno" by na mapě chyběl`);
  pravda('a stránka ji hledá klíčem pozemku, ne nabídky',
    /zl\.nabidky\[window\.PKKlic\.klicPozemku\(d\)\]/.test(main),
    'js/main.js hledá historii klíčem, který nese adresu inzerátu');
}

/* ---- ČISTÉ ROZVAHY SESTAVENÍ ----------------------------------------
   ==================================================================
   PROČ TEPRVE TEĎ. Smyčka samorozvoje 4. 11. změřila, že tahle zkouška
   nechytí ANI JEDNU z pěti sabotáží v `generate-data-rezy.mjs`: celé
   sestavení běželo v jedné funkci, která čte a zapisuje soubory, takže
   zkouška měřila jen HOTOVÉ řezy na disku — a ty při sabotáži vznikly
   ještě před ní. Rozvahy se vytáhly do čistých funkcí (viz hlavička
   generátoru) a tady se měří po jedné. Výstup generátoru se tím
   nezměnil: všech 106 souborů v `data/` vyšlo bajtově totožně. */
{
  /* 1) TABULKA OKRES → KRAJ AŤ JE TABULKA, NE CELÝ MODUL.
     `js/ceny.js` nese vedle tabulky i modely a meze. Kdyby se vrátil
     celý modul, `OKRES_KRAJ[okres]` by tiše vracelo `undefined`,
     krajské soupisy by byly prázdné a v rejstříku by u každého kraje
     chyběly jeho okresy — a nic by nespadlo. */
  const modul = { OKRES_KRAJ: { 'Tábor': 'Jihočeský' }, MEZ_JEDEN_INZERENT: 3, postav() {} };
  const tab = tabulkaOkresKraj(modul);
  pravda('z modulu cen se vezme JEN tabulka okres → kraj',
    Object.keys(tab).length === 1 && tab['Tábor'] === 'Jihočeský',
    'klíče: ' + JSON.stringify(Object.keys(tab)));
  pravda('a když modul chybí, vyjde prázdná tabulka, ne výjimka',
    JSON.stringify(tabulkaOkresKraj(null)) === '{}'
    && JSON.stringify(tabulkaOkresKraj({})) === '{}',
    JSON.stringify(tabulkaOkresKraj(null)));

  /* 2) ROZDĚLENÍ NA OKRESY A KRAJE.
     Nabídka bez okresu nemá kam patřit a musí se zahodit — kdyby
     propadla dál, `podleOkresu` by dostal přihrádku `undefined` a řez
     by se zapsal do souboru se jménem z prázdného slugu. */
  const KRAJE = { 'Tábor': 'Jihočeský', 'Písek': 'Jihočeský', 'Cheb': 'Karlovarský' };
  const vzorek = [
    { id: 'a', okres: 'Tábor' }, { id: 'b', okres: 'Písek' },
    { id: 'c', okres: 'Cheb' }, { id: 'd', okres: 'Neznámý' },
    { id: 'e' }, null,
  ];
  const g = seskupPodleUzemi(vzorek, KRAJE);
  pravda('nabídka bez okresu se do řezů nedostane',
    g.podleOkresu.size === 4 && !g.podleOkresu.has(undefined) && !g.podleOkresu.has(''),
    'přihrádky: ' + JSON.stringify([...g.podleOkresu.keys()]));
  pravda('okres mimo tabulku má svůj řez, ale žádný kraj',
    g.podleOkresu.has('Neznámý') && g.podleKraje.size === 2
    && !g.podleKraje.has(undefined),
    'kraje: ' + JSON.stringify([...g.podleKraje.keys()]));
  pravda('a kraj sečte své okresy',
    (g.podleKraje.get('Jihočeský') || []).length === 2
    && (g.podleKraje.get('Karlovarský') || []).length === 1,
    'Jihočeský ' + (g.podleKraje.get('Jihočeský') || []).length);

  /* 3) SOUPIS OKRESŮ KRAJE. Rovnost se tu čte na jméno kraje; obrácená
     by do soupisu nasypala okresy VŠECH ostatních krajů. */
  const sou = okresyKraje(['Cheb', 'Tábor', 'Písek'], KRAJE, 'Jihočeský');
  pravda('soupis kraje nese jen jeho okresy, abecedně',
    sou.join('|') === 'Písek|Tábor', sou.join('|'));
  pravda('a kraj bez okresů v datech dá prázdný soupis',
    okresyKraje(['Cheb'], KRAJE, 'Jihočeský').length === 0,
    JSON.stringify(okresyKraje(['Cheb'], KRAJE, 'Jihočeský')));

  /* 4) INZERENTI SLOUPCOVĚ. Rejstřík drží jen opravdová jména —
     prázdné by zabralo index 0 a nabídky bez inzerenta by se jedna
     s druhou slily do jednoho „inzerenta", který by pak na srovnávací
     hladině přebil celou přihrádku. */
  const proModel = [
    { inz: 'Bezrealitky' }, { inz: '' }, { inz: 'SPÚ' },
    { }, { inz: 'Bezrealitky' }, { inz: null },
  ];
  const iz = inzerentiSloupcove(proModel);
  pravda('rejstřík inzerentů nese jen vyplněná jména',
    iz.inzerenti.join('|') === 'Bezrealitky|SPÚ', iz.inzerenti.join('|'));
  pravda('a nabídka bez inzerenta má −1, ne index prvního',
    iz.si.join(',') === '0,-1,1,-1,0,-1', iz.si.join(','));
  pravda('sloupec má tolik hodnot, kolik je nabídek',
    iz.si.length === proModel.length, iz.si.length + ' ku ' + proModel.length);

  /* 5) OSIŘELÉ ŘEZY. Co se tady přehlédne, zůstane na disku se starými
     nabídkami a vypadá jako aktuální — to je ta nejhorší vada, jakou
     řezy mohou mít, protože se nijak neprojeví. */
  const zive = new Set(['tabor.json', 'pisek.json']);
  const naDisku = ['tabor.json', 'pisek.json', 'cheb.json', 'beroun.json', 'pole.txt', '.keep'];
  const osirele = osireleRezy(naDisku, zive);
  pravda('osiřelé řezy se najdou všechny a nic živého mezi nimi není',
    osirele.join('|') === 'beroun.json|cheb.json', osirele.join('|'));
  pravda('a bere se jen .json, ne co v adresáři leží jinak',
    !osirele.some((f) => !f.endsWith('.json')), osirele.join('|'));
  pravda('a když je živé všechno, není co uklízet',
    osireleRezy(['tabor.json'], new Set(['tabor.json'])).length === 0,
    JSON.stringify(osireleRezy(['tabor.json'], new Set(['tabor.json']))));
}

/* ---- POČET VYPRÁZDNĚNÝCH ŘEZŮ SOUHLASÍ S DISKEM --------------------
   Řez okresu, který už nabídku nemá, se přepíše na prázdný (ne smaže,
   ať odkaz nevrací 404). Kolik jich bylo, stojí v rejstříku — a živý
   okres má vždycky aspoň jednu nabídku, takže řezů s nulou musí být na
   disku přesně tolik. Dřív to bylo jen číslo ve výpisu sestavení,
   kde by posunutá hodnota nikomu nepřišla divná. */
{
  const rej = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8'));
  const dir = path.join(ROOT, 'data', 'okres');
  let nulovych = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (j.rez && j.rez.pocet === 0) nulovych++;
  }
  pravda('rejstřík říká počet vyprázdněných řezů',
    typeof rej.celek.vyprazdnenych === 'number',
    'v rejstříku: ' + JSON.stringify(rej.celek.vyprazdnenych));
  pravda(`a souhlasí s diskem (${nulovych} řezů s nulou)`,
    rej.celek.vyprazdnenych === nulovych,
    `rejstřík ${rej.celek.vyprazdnenych}, na disku ${nulovych}`);
}

console.log('\nŘezy dat po okresech');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) { console.log(`::error::Řezy dat: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
