#!/usr/bin/env node
/* OHLEDÁNÍ KANDIDÁTA — podívat se, CO na té adrese je
   ==================================================================
   Spuštění:  node scripts/ohledej.mjs <adresa>
   V Actions: workflow „Ohledání zdroje" (workflow_dispatch).

   PROČ. Sonda zdrojů řekne ANO/NE — robots dovoluje, odpověď přišla,
   slovo „pozemek" tam je 20×. To stačí na rozhodnutí „má smysl se tím
   zabývat", ale ne na napsání čtečky: k tomu je potřeba vidět TVAR —
   jaké má CSV sloupce, jestli je to JSON, kolik tam je řádků.
   Naměřeno 3. 11.: portal.gov.cz vede centrální evidenci nepotřebného
   majetku státu a nabízí export do CSV. Jestli se z něj dají číst
   pozemky, nejde zjistit jinak než se na ten soubor podívat — a ze
   sandboxu ven nevidíme, takže to musí proběhnout v Actions.

   ROBOTS.TXT SE ČTE PRVNÍ A VÝJIMKA NENÍ ŽÁDNÁ. Když cesta zakázaná
   je, nestahuje se nic a vypíše se proč. Tohle není nástroj na
   obcházení, je to nástroj na dívání.

   NIC NEZAPISUJE. Jen vypíše na výstup. Co s tím, rozhodne člověk.  */
import { BOT_UA } from './bot-ua.mjs';
import { smimeCist } from './robots.mjs';
import { rozdelRadek } from './cti-nabidky-statu.mjs';
const { stahni } = await import('./fetch-opportunities.mjs');

/* KOLIK TEXTU VYPSAT. Mez je proto, že výpis jde do logu Actions
   a ten se při nabobtnání zkrátí — a zkrácený log je horší než
   krátký, protože se v něm nepozná, že něco chybí. 4 000 znaků je
   asi padesát řádků: dost na to, aby se poznal TVAR odpovědi, a málo
   na to, aby se v tom utopila hlášení pod ním. Vyváží se: vystavuje
   se, aby na tom mohl stát hlídač. */
export const STROP_ZNAKU = 4000;
const STROP_RADKU = 25;       // kolik řádků u řádkových formátů
const PROHLIZECEM = process.argv.includes('--prohlizecem')
  || /^(1|ano|true)$/i.test(process.env.PROHLIZECEM || '');
/* TĚLO DOTAZU. Nalezeno měřením 4. 11. u ÚZSVM: adresa, ze které si
   aplikace bere nabídky, odpoví na GET rovnou HTTP 405 — je to POST
   s filtrem v těle. Bez možnosti to tělo poslat je nalezená adresa
   k ničemu, protože tvar odpovědi se nedá vidět. */
const TELO = (process.argv.find((a) => a.startsWith('--telo=')) || '').slice(7)
  || process.env.TELO || '';
/* A JAKÝM ZPŮSOBEM SE TO TĚLO POŠLE. Naměřeno 4. 11. na Portálu
   dražeb: výpis dražeb si stránka bere metodou **PUT** na
   `/drazby/probihajici.json` (tělo `{"filter":{…,"limit":20}}`);
   obyčejné GET na tutéž adresu odpoví 200, ale dvanácti znaky — tedy
   prázdnem. Nástroj umel jen GET a POST, takže na nalezenou adresu
   nedosáhl a cesta se tím jevila jako slepá, přestože slepá nebyla.
   Zdroje se tím neměří podle toho, co umí nástroj, ale podle toho, co
   umí ony. */
const METODA = ((process.argv.find((a) => a.startsWith('--metoda=')) || '').slice(9)
  || process.env.METODA || '').trim().toUpperCase();

/* Který způsob se použije: co je řečeno, jinak POST s tělem a GET bez
   něj. Čistá funkce, aby na tom mohl stát hlídač — a aby se „nic
   neřečeno" nepletlo s „řečeno špatně": neznámý způsob se NEPOUŽIJE
   a je to vidět. */
export const ZPUSOBY = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

export function zpusobDotazu(metoda, telo) {
  const m = String(metoda || '').trim().toUpperCase();
  if (m && ZPUSOBY.includes(m)) return m;
  return telo ? 'POST' : 'GET';
}
/* VZOR ADRES, KTERÉ ZAJÍMAJÍ. Naměřeno 4. 11. na katalogu otevřených
   dat: prvních devětadvacet odkazů na stránce výsledků je NABÍDKA
   WEBU (Portál o datech, Správa dat, Pro poskytovatele…) a datové
   sady začínají až za nimi. Výpis bez vzoru tedy ukáže všechno jiné
   než to, o co jde. */
const VZOR = (process.argv.find((a) => a.startsWith('--vzor=')) || '').slice(7)
  || process.env.VZOR || '';
/* CO V OBSAHU HLEDAT. Naměřeno 4. 11. u ÚZSVM: stránka jedné nabídky
   má 54 619 znaků a `ZAČÁTEK OBSAHU` z ní ukáže hlavičku a nabídku
   webu — tedy přesně to, co nezajímá. Otázka „je na té stránce
   výměra?" se z toho zodpovědět nedá, a hádat se nemá. S `--najdi`
   se vypíše okolí každého nálezu, ne začátek souboru. */
const NAJDI = (process.argv.find((a) => a.startsWith('--najdi=')) || '').slice(8)
  || process.env.NAJDI || '';
/* NA CO KLEPNOUT, NEŽ SE ZAČNE POSLOUCHAT. Platí jen s --prohlizecem.
   Důvod stojí u STROP_KLEPNUTI v cti-prohlizecem.mjs: u aplikace visí
   to podstatné za tlačítkem a bez klepnutí ten dotaz nikdy nepadne. */
const KLEPNI = (process.argv.find((a) => a.startsWith('--klepni=')) || '').slice(9)
  || process.env.KLEPNI || '';
export const STROP_NALEZU = 12;
export const SIRKA_OKOLI = 120;

/* Okolí nálezů jako prostý text. Vrací pole řetězců, ať se to dá
   změřit bez sítě a bez výpisu na obrazovku. */
export function okoliNalezu(text, vzor, strop = STROP_NALEZU, sirka = SIRKA_OKOLI, syrove = false) {
  const t = String(text || '');
  if (!t || !vzor) return [];
  /* Značky pryč: na HTML stránce je hledaná hodnota skoro vždycky
     v textu buňky, ne v atributu, a mezi ní a popiskem stojí
     `</td><td>`. Bez odstranění značek by okolí nálezu bylo plné
     tříd a ten popisek by se do něj nevešel. */
  /* SYROVĚ ZNAMENÁ „VČETNĚ SKRIPTŮ A ATRIBUTŮ". Je to oprava slepé
     skvrny, na kterou se přišlo 18. 12. 2026 na stránce dražby
     okdrazby.cz: 279 484 znaků HTML, a hledané „imageSnippet" ani
     jedna přípona obrázku se „nenašly ani jednou". Nebyla to pravda.
     Stránka je Next.js: celá data visí uvnitř
     `<script>self.__next_f.push(…)` a adresy obrázků v atributech —
     tedy přesně v tom, co odstranění značek zahodí jako první.
     Sonda tak o moderní aplikaci hlásila „nic tam není", kdežto
     správná odpověď byla „nedívala jsem se tam". */
  const cisty = syrove ? t : t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ');
  const re = new RegExp(vzor.source, vzor.flags.includes('g') ? vzor.flags : vzor.flags + 'g');
  const ven = [];
  let m;
  while ((m = re.exec(cisty)) !== null && ven.length < strop) {
    const od = Math.max(0, m.index - sirka);
    const do_ = Math.min(cisty.length, m.index + m[0].length + sirka);
    ven.push((od > 0 ? '…' : '') + cisty.slice(od, do_).trim() + (do_ < cisty.length ? '…' : ''));
    if (m[0].length === 0) re.lastIndex++;    // prázdná shoda by se zacyklila
  }
  return ven;
}

/* Vypsání nálezů. Když vzor nesedí ani jednou, řekne se to nahlas:
   „nenašlo se" je odpověď, kdežto mlčení by se dalo číst jako
   „nehledalo se". */
export function vypisNalezy(text, VZOR_TEXT) {
  if (!VZOR_TEXT) return [];
  let vzor;
  try { vzor = new RegExp(VZOR_TEXT, 'i'); }
  catch (e) { return ['Vzor v obsahu se nepodařilo přečíst jako regulární výraz: ' + e.message]; }
  const nalezy = okoliNalezu(text, vzor);
  const radky = [];
  if (nalezy.length) {
    radky.push(`NALEZENO „${VZOR_TEXT}" (${nalezy.length}${nalezy.length >= STROP_NALEZU ? '+' : ''}):`);
    for (const n of nalezy) radky.push('  ' + n);
  }
  /* A TEPRVE KDYŽ V TEXTU NENÍ NIC, PODÍVÁ SE DO ZDROJE. Dvě hlášení
     místo jednoho: „v textu to není, ale ve zdroji ano" je jiná
     odpověď než „není to nikde", a vede jinam — do skriptu stránky.
     Pořadí je schválně tohle: kdo hledá popisek, dostane napřed
     čitelný text, ne kus minifikovaného skriptu. */
  if (!nalezy.length) {
    const zdroj = okoliNalezu(text, vzor, STROP_NALEZU, SIRKA_OKOLI, true);
    if (zdroj.length) {
      radky.push(`V TEXTU SE „${VZOR_TEXT}" NENAŠLO, ALE VE ZDROJI STRÁNKY ANO`
        + ` (${zdroj.length}${zdroj.length >= STROP_NALEZU ? '+' : ''}× ve skriptech a atributech):`);
      for (const n of zdroj) radky.push('  ' + n);
    } else {
      radky.push(`V OBSAHU SE „${VZOR_TEXT}" NENAŠLO ANI JEDNOU (ani v textu, ani ve zdroji stránky).`);
    }
  }
  return radky;
}

export function tvarCsv(text, stropRadku = STROP_RADKU) {
  const radky = String(text || '').split(/\r?\n/).filter((r) => r.trim());
  if (!radky.length) return { radku: 0, sloupcu: 0, hlavicka: [], ukazka: [] };
  /* Oddělovač se HÁDAT NEBUDE: spočítá se, kterého je v hlavičce víc.
     Český export bývá středníkem, mezinárodní čárkou, a kdo to splete,
     dostane jeden sloupec a myslí si, že je soubor rozbitý. */
  const h = radky[0];
  const kandidati = [[';', (h.match(/;/g) || []).length], [',', (h.match(/,/g) || []).length],
    ['\t', (h.match(/\t/g) || []).length], ['|', (h.match(/\|/g) || []).length]];
  kandidati.sort((a, b) => b[1] - a[1]);
  const odd = kandidati[0][1] > 0 ? kandidati[0][0] : ';';
  const hlavicka = h.split(odd).map((x) => x.replace(/^"|"$/g, '').trim());
  return {
    radku: radky.length - 1, sloupcu: hlavicka.length, oddelovac: odd === '\t' ? 'tabulátor' : odd,
    hlavicka, ukazka: radky.slice(1, 1 + stropRadku),
  };
}

/* TVAR JSONU: co autor čtečky potřebuje vidět. Vypsat 4 000 znaků
   odpovědi nestačí — u seznamu s pětadvaceti záznamy se do nich vejde
   první a půl. Podstatné je, KDE je ten seznam, kolik je v něm prvků,
   kolik jich je celkem a jaká pole má jeden záznam. */
export function tvarJson(data, strop = 40) {
  const radky = [];
  const popis = (v) => Array.isArray(v) ? `pole(${v.length})`
    : (v === null ? 'null' : typeof v === 'object' ? `objekt(${Object.keys(v).length})` : typeof v);
  if (Array.isArray(data)) {
    radky.push(`na nejvyšší úrovni POLE o ${data.length} prvcích`);
    if (data.length) {
      radky.push('POLE PRVNÍHO PRVKU:');
      for (const k of Object.keys(data[0]).slice(0, strop)) radky.push(`  ${k}: ${popis(data[0][k])}`);
    }
    return radky;
  }
  if (!data || typeof data !== 'object') return [`na nejvyšší úrovni ${popis(data)}`];
  radky.push('POLE NA NEJVYŠŠÍ ÚROVNI:');
  for (const k of Object.keys(data).slice(0, strop)) radky.push(`  ${k}: ${popis(data[k])}`);
  /* Seznam záznamů bývá nejdelší pole v odpovědi. */
  let nej = null;
  for (const k of Object.keys(data)) {
    const v = data[k];
    if (Array.isArray(v) && (!nej || v.length > data[nej].length)) nej = k;
  }
  if (nej && data[nej].length) {
    radky.push(`NEJDELŠÍ SEZNAM je „${nej}" (${data[nej].length} prvků), jeden záznam má:`);
    const prvni = data[nej][0];
    if (prvni && typeof prvni === 'object') {
      for (const k of Object.keys(prvni).slice(0, strop)) radky.push(`  ${k}: ${popis(prvni[k])} = ${JSON.stringify(prvni[k]).slice(0, 120)}`);
    } else radky.push(`  ${JSON.stringify(prvni).slice(0, 200)}`);
  }
  return radky;
}

/* KRÁTKÉ SEZNAMY SE VYPÍŠOU CELÉ. Nalezeno naostro 4. 11. u ÚZSVM:
   v odpovědi je vedle 25 nabídek i `Categories` o čtyřech prvcích —
   a právě v nich je číslo kategorie „Pozemky", bez kterého se zdroj
   nedá filtrovat. Nejdelší seznam (nabídky) tedy není ten, který
   rozhoduje. */
export function malySeznam(v, strop = 20) {
  return Array.isArray(v) && v.length > 0 && v.length <= strop
    && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
}

export function vypisSeznam(nazev, pole, uroven = 0) {
  const radky = [];
  const mezera = '  '.repeat(uroven + 1);
  radky.push(`${'  '.repeat(uroven)}SEZNAM „${nazev}" (${pole.length}):`);
  for (const x of pole) {
    const kousky = [];
    for (const k of Object.keys(x)) {
      const val = x[k];
      if (val === null || typeof val === 'object') continue;
      if (typeof val === 'string' && val.length > 60) continue;
      kousky.push(`${k}=${JSON.stringify(val)}`);
    }
    radky.push(mezera + kousky.join(' '));
    /* Podseznamy (u ÚZSVM `Subcategories`) nesou právě ta čísla,
       o která jde. */
    for (const k of Object.keys(x)) {
      if (malySeznam(x[k]) && uroven < 2) radky.push(...vypisSeznam(k, x[k], uroven + 2));
    }
  }
  return radky;
}

/* Dlouhé řetězce se do výpisu nedávají celé: jeden náhledový obrázek
   v base64 (ÚZSVM je posílá přímo v odpovědi) zabral v logu víc místa
   než celý zbytek. */
export function zkratDlouhe(data, strop = 160) {
  if (typeof data === 'string') {
    return data.length > strop ? data.slice(0, strop) + `…(celkem ${data.length} znaků)` : data;
  }
  if (Array.isArray(data)) return data.map((x) => zkratDlouhe(x, strop));
  if (data && typeof data === 'object') {
    const ven = {};
    for (const k of Object.keys(data)) ven[k] = zkratDlouhe(data[k], strop);
    return ven;
  }
  return data;
}

/* SLOUPEC, KTERÝ MÁ MÁLO RŮZNÝCH HODNOT, SE VYPÍŠE CELÝ.
   U CSV je to táž potřeba jako krátký seznam u JSONu: prvních
   pětadvacet řádků neřekne, KOHO ten soubor sdružuje. Měřeno
   u centrální evidence státu — otázka „pokrývá i Lesy ČR, Vojenské
   lesy a Správu železnic?" se z ukázky zodpovědět nedá, z přehledu
   hodnot jednoho sloupce ano. */
export function hodnotySloupcu(text, stropRuznych = 20, stropRadku = 400) {
  const t = tvarCsv(text, stropRadku);
  if (!t.radku) return [];
  const odd = t.oddelovac === 'tabulátor' ? '\t' : (t.oddelovac || ';');
  const sloupce = t.hlavicka.map(() => new Map());
  for (const radek of t.ukazka) {
    const kousky = rozdelRadek(radek, odd);
    for (let i = 0; i < sloupce.length; i++) {
      const v = String(kousky[i] == null ? '' : kousky[i]).trim();
      if (!v) continue;
      sloupce[i].set(v, (sloupce[i].get(v) || 0) + 1);
    }
  }
  const ven = [];
  for (let i = 0; i < sloupce.length; i++) {
    const m = sloupce[i];
    if (!m.size || m.size > stropRuznych) continue;
    /* Sloupec, kde je každá hodnota jiná, nic neříká; stejně tak
       sloupec, kde je jediná. Zajímavý je ten mezi. */
    if (m.size === 1 && t.ukazka.length > 3) continue;
    /* A sloupec, kde je každá hodnota jiná (čísla záznamů, odkazy),
       taky ne: přehled hodnot by byl opis souboru. */
    if (m.size === t.ukazka.length && t.ukazka.length > 3) continue;
    ven.push({
      sloupec: t.hlavicka[i] || ('[' + i + ']'),
      hodnoty: [...m.entries()].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ v: v.slice(0, 80), n })),
    });
  }
  return ven;
}

/* ODKAZY S TEXTEM. U stránky, která se vykresluje na serveru, je to
   celý tvar dat: v katalogu otevřených dat (data.gov.cz) je na jedné
   stránce výsledků 25 odkazů `datová-sada?iri=…` a vedle každého stojí
   název té sady. Bez textu odkazu je to jen seznam náhodných adres,
   s textem je to seznam zdrojů. */
export function odkazySTextem(html, strop = 30, vzor = null) {
  const ven = [];
  const re = /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) && ven.length < strop) {
    const adresa = m[1];
    if (vzor && !vzor.test(adresa)) continue;
    const text = m[2].replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (!text) continue;
    ven.push({ adresa: adresa.slice(0, 200), text: text.slice(0, 120) });
  }
  return ven;
}

export function cojeto(text, typ) {
  const t = String(text || '').trimStart();
  if (/^application\/json|^text\/json/.test(typ || '')) return 'JSON';
  if (t.startsWith('{') || t.startsWith('[')) return 'JSON';
  if (/^<\?xml|^<rss|^<feed/i.test(t)) return 'XML';
  if (/^</.test(t)) return 'HTML';
  if (/[;,\t|]/.test(t.split(/\r?\n/)[0] || '')) return 'CSV';
  return 'text';
}

/* OHLEDÁNÍ PROHLÍŽEČEM. Pro aplikace, které si obsah dotahují samy:
   ve vykresleném HTML nabídky nejsou, takže ze stránky se čtečka
   napsat nedá. Dá se ale POSLECHNOUT, odkud si ta aplikace data bere.
   Naměřeno 3. 11. u ÚZSVM: domovská stránka je skořápka a šest
   požadavků šlo na sousední doménu — jenže která adresa nese data,
   z toho poznat nejde. Tohle to řekne. */
export function vypisDatove(datove) {
  const radky = [];
  const d = datove || [];
  if (!d.length) {
    radky.push('ŽÁDNÁ DATOVÁ ODPOVĚĎ. Stránka si nic ve tvaru JSON/CSV/XML'
      + ' nestahovala — obsah tedy buď přišel přímo v HTML, nebo z adresy,'
      + ' kterou robots.txt nedovoluje (viz počty výš).');
    return radky;
  }
  radky.push(`DATOVÉ ODPOVĚDI (${d.length}) — tudy si stránka bere obsah:`);
  for (const o of d) {
    radky.push(`  ${o.stav}  ${o.zpusob || 'GET'}  ${o.typ}  ${o.url}`);
    /* Tělo dotazu je u POST stejně důležité jako adresa: bez něj by
       čtečka neměla co poslat (naměřeno u ÚZSVM, kde GET vrací 405). */
    if (o.telo) radky.push(`      tělo dotazu: ${o.telo}`);
  }
  return radky;
}

async function main() {
  const url = process.argv[2] || process.env.ADRESA;
  if (!url) { console.error('Chybí adresa. Použití: node scripts/ohledej.mjs <adresa>'); process.exit(1); }
  console.log('Ohledávám: ' + url);
  const mezipamet = new Map();
  let smime;
  try { smime = await smimeCist(url, { stahni, ua: BOT_UA, mezipamet }); }
  catch (e) { console.error('robots.txt se nepodařilo přečíst: ' + (e && e.message)); process.exit(1); }
  console.log('robots.txt: ' + (smime.dovoleno ? 'DOVOLUJE' : 'NEDOVOLUJE') + ' — ' + (smime.duvod || ''));
  if (!smime.dovoleno) {
    console.log('Nestahuje se nic. Tohle rozhodnutí patří tomu webu, ne nám.');
    return;
  }
  const zpusob = zpusobDotazu(METODA, TELO);
  if (METODA && zpusob !== METODA) {
    console.log(`Způsob dotazu „${METODA}" neznám, posílám ${zpusob}`
      + ` (umím: ${ZPUSOBY.join(', ')}).`);
  }
  const odp = zpusob === 'GET'
    ? await stahni(url, { pokusy: 1 })
    : await stahni(url, { pokusy: 1, method: zpusob, body: TELO || undefined,
      headers: { 'content-type': 'application/json', accept: 'application/json' } });
  if (zpusob !== 'GET') {
    console.log(`posláno ${zpusob}` + (TELO ? ', tělo: ' + TELO.slice(0, 400) : ', bez těla'));
  }
  const typ = (odp.headers && odp.headers.get && odp.headers.get('content-type')) || '';
  const text = await odp.text();
  const co = cojeto(text, typ);
  console.log('odpověď ' + odp.status + ', content-type „' + typ + '", ' + text.length + ' znaků → vypadá na ' + co);
  console.log('');
  if (co === 'CSV') {
    const t = tvarCsv(text);
    console.log('ŘÁDKŮ (bez hlavičky): ' + t.radku + ' | SLOUPCŮ: ' + t.sloupcu + ' | oddělovač: ' + t.oddelovac);
    console.log('HLAVIČKA:');
    t.hlavicka.forEach((s, i) => console.log('  [' + i + '] ' + s));
    console.log('\nPRVNÍCH ' + t.ukazka.length + ' ŘÁDKŮ:');
    t.ukazka.forEach((r) => console.log('  ' + r.slice(0, 400)));
    for (const r of vypisNalezy(text, NAJDI)) console.log(r);
    const prehled = hodnotySloupcu(text);
    if (prehled.length) {
      console.log('\nSLOUPCE S MÁLO RŮZNÝMI HODNOTAMI (koho ten soubor sdružuje):');
      for (const sl of prehled) {
        console.log('  ' + sl.sloupec + ':');
        for (const h of sl.hodnoty) console.log(`      ${h.n}×  ${h.v}`);
      }
    }
  } else if (co === 'JSON') {
    /* NAJDI PLATÍ I NA JSON — a dlouho neplatilo.
       Změřeno 4. 11.: dotaz na ÚZSVM s `--najdi` na podíly nevypsal
       NIC, ani „nenašlo se": hledání viselo jen na HTML a na „ostatním".
       U API je přitom JSON ten hlavní tvar, takže nástroj mlčel právě
       tam, kde se měří nejčastěji — a mlčení se nedá odlišit od nuly
       nálezů. Hledá se v SUROVÉM těle, ne v rozebraném objektu: tak se
       najde i to, co se do zkráceného výpisu nevejde. */
    for (const r of vypisNalezy(text, NAJDI)) console.log(r);
    let data = null;
    try { data = JSON.parse(text); } catch (e) { console.log('JSON se nepodařilo přečíst: ' + e.message); }
    if (data !== null) {
      for (const r of tvarJson(data)) console.log(r);
      /* A krátké seznamy celé: tam bývají čísla, podle kterých se dá
         zdroj filtrovat. */
      if (data && !Array.isArray(data) && typeof data === 'object') {
        for (const k of Object.keys(data)) {
          if (malySeznam(data[k])) { console.log(''); for (const r of vypisSeznam(k, data[k])) console.log(r); }
        }
      }
      console.log('\nODPOVĚĎ (dlouhé řetězce zkrácené):');
      console.log(JSON.stringify(zkratDlouhe(data), null, 1).slice(0, STROP_ZNAKU * 2));
    } else {
      console.log('\nZAČÁTEK OBSAHU:');
      console.log(text.slice(0, STROP_ZNAKU));
    }
  } else if (co === 'HTML') {
    let vzor = null;
    if (VZOR) {
      try { vzor = new RegExp(VZOR, 'i'); }
      catch (e) { console.log('Vzor adres se nepodařilo přečíst jako regulární výraz: ' + e.message); }
    }
    const odkazy = odkazySTextem(text, 30, vzor);
    if (vzor) console.log('(vypisují se jen odkazy, které odpovídají vzoru ' + VZOR + ')');
    if (odkazy.length) {
      console.log('ODKAZY S TEXTEM (prvních ' + odkazy.length + '):');
      for (const o of odkazy) console.log(`  ${o.text}\n      ${o.adresa}`);
      console.log('');
    }
    for (const r of vypisNalezy(text, NAJDI)) console.log(r);
    console.log('ZAČÁTEK OBSAHU:');
    console.log(text.slice(0, STROP_ZNAKU));
  } else {
    for (const r of vypisNalezy(text, NAJDI)) console.log(r);
    console.log('ZAČÁTEK OBSAHU:');
    console.log(text.slice(0, STROP_ZNAKU));
  }

  /* A na přání ještě prohlížečem. Zvlášť, ne vždycky: spustit prohlížeč
     je o dvě třídy dražší než stáhnout soubor, a u CSV by to nic
     nepřidalo. */
  if (!PROHLIZECEM) {
    console.log('\n(Pro aplikaci, která si obsah dotahuje sama, přidejte'
      + ' --prohlizecem — vypíše se, odkud si bere data.)');
    return;
  }
  console.log('\nOHLEDÁNÍ PROHLÍŽEČEM');
  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch { console.log('Prohlížeč není k dispozici (playwright se nenačetl).'); return; }
  const { tvorProhlizec } = await import('./cti-prohlizecem.mjs');
  const p = await tvorProhlizec({
    chromium, ua: BOT_UA,
    /* ROBOTS SE DRŽÍ I TADY, u každého jednoho požadavku. */
    smiCist: async (u) => (await smimeCist(u, { stahni, ua: BOT_UA, mezipamet })).dovoleno,
  });
  try {
    const v = await p.vykresli(url, { klepni: KLEPNI });
    console.log(`vykreslený text: ${(v.text || '').length} znaků`
      + `, cizích požadavků ${v.cizich}, zakázaných ${v.zablokovano}`);
    if (v.cizinci && v.cizinci.length) {
      console.log('CIZÍ HOSTITELÉ: ' + v.cizinci.map((c) => c.co + ' ×' + c.kolik).join(', '));
    }
    if (v.klepnuto && v.klepnuto.length) {
      console.log('KLEPNUTO NA:');
      for (const k of v.klepnuto) {
        console.log(`  „${k.popis}"` + (k.chyba ? ' — NEPOVEDLO SE: ' + k.chyba : ''));
      }
    }
    for (const r of vypisNalezy(v.text, NAJDI)) console.log(r);
    for (const r of vypisDatove(v.datove)) console.log(r);
    if (v.tvaryObrazku && v.tvaryObrazku.length) {
      console.log('TVARY ADRES OBRÁZKŮ (čísla zaměněna za <číslo>):');
      for (const t of v.tvaryObrazku) console.log(`  ${t.kolik}×  ${t.vzor}`);
    }
    if (v.tvaryOdkazu && v.tvaryOdkazu.length) {
      console.log('TVARY ADRES NA TOMTO WEBU (čísla zaměněna za <číslo>):');
      for (const t of v.tvaryOdkazu) console.log(`  ${t.kolik}×  ${t.vzor}`);
    }
  } finally { await p.zavri(); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error('Ohledání spadlo:', e && e.message ? e.message : e); process.exit(1); });
}
