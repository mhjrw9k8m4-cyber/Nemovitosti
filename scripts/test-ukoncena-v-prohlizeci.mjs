// Test: stránka ukončené nabídky přežije i vykreslení.
//
// Spuštění: PW_CHROMIUM=… node scripts/test-ukoncena-v-prohlizeci.mjs
//
// NALEZENO MĚŘENÍM v prohlížeči. Generátor stránky zmizelých nabídek
// schválně NEMAŽE a nechává na nich všechno, co o pozemku víme — cenu,
// výměru, parcelu, zdroj, tři podobné pozemky v okrese a pruh „Tato
// nabídka už není aktuální" i s datem. Důvod je v generátoru napsaný:
// smazaná stránka vrátí 404 a neřekne nic, a hlavní aktivum webu jsou
// zaindexované adresy. Hlídá to scripts/test-ukonceno.mjs — jenže
// ZE SOUBORU, a ten byl v pořádku.
//
// V prohlížeči to dopadlo jinak. Nabídka v datech logicky není (proto
// je stránka ukončená), js/pozemek.js ji nenašel a celý #pz-detail
// přepsal hláškou „Pozemek nenalezen". Pro člověka prázdná stránka,
// pro vyhledávač měkká čtyřistačtyřka — tedy přesně to, čemu se mělo
// předejít. Takových stránek bylo 128 a žádná zkouška to neviděla,
// protože všechny četly HTML, ne vykreslenou stránku.
//
// Hlídá se obojí: že ukončená stránka svůj obsah udrží, A že se hláška
// pořád objeví tam, kam patří — na pozemek.html s neznámým klíčem.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { chromium } from 'playwright-core';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { BASE, PORT } from './port-zkousky.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Ukončená stránka', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
const bezNbsp = (s) => String(s == null ? '' : s).replace(/ /g, ' ');
/* Titulek je ve zdroji escapovaný, kdežto document.title vrací text.
   Bez rozkódování by se „Pole &amp; louka" nikdy nerovnalo samo sobě. */
const rozkoduj = (s) => bezNbsp(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/* Ukončené stránky se poznají podle pruhu, který na ně generátor
   přidává — ne podle toho, že nejsou v datech: tím by zkouška
   opisovala totéž pravidlo, které má hlídat. */
const vsechny = readdirSync(KOREN).filter((f) => /^pozemek-(?!od-obce\.html$).+-[0-9a-z]{4,8}\.html$/.test(f));
/* TŘI STAVY, NE DVA. Pruh nahoře (`pz-konec` je jeho rozvržení) nosí
   i stránka, jejíž pozemek se jen PŘESTĚHOVAL na jinou adresu —
   opravilo se jméno obce, a to je součást jména souboru. Pozná se podle
   druhé třídy `pz-presun`. Kdyby se tyhle dva stavy nerozlišily,
   rozcestí by zkouška brala za živou stránku a čekala od ní vykreslený
   detail; tenhle řádek s uzavírací uvozovkou (`pz-konec"`) je přitom
   nerozlišoval ani náhodou — do ukončených by je nepustil. */
const maTridu = (f, t) => new RegExp('class="[^"]*\\b' + t + '\\b')
  .test(readFileSync(path.join(KOREN, f), 'utf8'));
const rozcesti = vsechny.filter((f) => maTridu(f, 'pz-presun'));
const ukoncene = vsechny.filter((f) => maTridu(f, 'pz-konec') && !rozcesti.includes(f));
const zive = vsechny.filter((f) => !ukoncene.includes(f) && !rozcesti.includes(f));

console.log(`Stránek pozemků: ${vsechny.length} (ukončených ${ukoncene.length}, živých ${zive.length})`);
pravda('je co měřit — ukončené stránky na webu jsou', ukoncene.length >= 20,
  `našlo se ${ukoncene.length}`);
pravda('a živé taky', zive.length >= 500, `našlo se ${zive.length}`);

const TYPY = { '.html': 'text/html;charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.xml': 'application/xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(KOREN, p);
  if (!f.startsWith(KOREN)) { res.writeHead(403); return res.end(); }
  let telo;
  try { telo = readFileSync(f); } catch (e) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPY[path.extname(f)] || 'application/octet-stream' });
  res.end(telo);
});
await new Promise((r) => server.listen(PORT, r));

const prohlizec = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block' });
const page = await ctx.newPage();

async function otevri(adresa) {
  await page.goto(`${BASE}/${adresa}`, { waitUntil: 'load' });
  /* Počká se na skript, ne na pevný čas: skript si sahá pro řez dat
     okresu a na pomalém stroji by pevná pauza měřila prázdno. */
  await page.waitForFunction(() => !!document.querySelector('#pz-detail'), null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  return {
    text: bezNbsp(await page.$eval('main', (e) => e.innerText)),
    titulek: bezNbsp(await page.title()),
    robots: await page.$eval('meta[name="robots"]', (e) => e.content).catch(() => ''),
  };
}

// ---- 1) ukončená stránka si obsah udrží --------------------------
/* Vzorek napříč abecedou, ne prvních šest: soubory jdou po okresech.
   A k tomu TEN TĚŽKÝ PŘÍPAD: ukončená stránka, jejíž nabídka v datech
   pořád je. Dostala jen jiný soubor (stránky se rozlišují otiskem
   klíče), takže ji skript najde a dřív ji vykreslil jako živou —
   i když o sobě o kus výš tvrdila, že aktuální není. Dnes jsou takové
   tři; kdyby je zkouška brala jen náhodou, nic by neuhlídala. */
const vzorek = [];
const serazene = ukoncene.slice().sort();
const krok = Math.max(1, Math.floor(serazene.length / 6));
for (let i = 0; i < serazene.length && vzorek.length < 6; i += krok) vzorek.push(serazene[i]);

const nabidkyVData = JSON.parse(
  readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8')).opportunities || [];
const podleKlice = new Map();
for (const o of nabidkyVData) {
  const k = [o.place, o.parcel || '—', o.okres,
    (o.lat || 0).toFixed(3), (o.lng || 0).toFixed(3)].join('|');
  if (!podleKlice.has(k)) podleKlice.set(k, []);
  podleKlice.get(k).push(o);
}
const poradVDatech = serazene.filter((f) => {
  const m = /window\.PK_POZEMEK=(\{.*?\});/.exec(readFileSync(path.join(KOREN, f), 'utf8'));
  if (!m) return false;
  let d; try { d = JSON.parse(m[1]); } catch (e) { return false; }
  return (podleKlice.get(d.k) || []).some((o) => (o.price || 0) === d.c && (o.area || 0) === d.v);
});
console.log(`Z toho ukončených, jejichž nabídka je pořád v datech: ${poradVDatech.length}`);
for (const f of poradVDatech.slice(0, 3)) if (!vzorek.includes(f)) vzorek.push(f);

const vyprazdnene = [];
const bezPruhu = [];
const spatnyTitulek = [];
for (const f of vzorek) {
  const zdroj = bezNbsp(readFileSync(path.join(KOREN, f), 'utf8'));
  const h1 = (zdroj.match(/<article class="pz-staticky">[\s\S]*?<h1>(.*?)<\/h1>/) || [])[1] || '';
  const v = await otevri(f);
  /* Hláška se 24. 12. přejmenovala na „Nabídka nenalezena“ (pod
     odkazem bývá i dům nebo chata). Hlídáme obě znění: kdyby se
     někde vrátilo to staré, je to pořád vyprázdněná stránka. */
  if (/Pozemek nenalezen|Nabídka nenalezena/.test(v.text)) vyprazdnene.push(f);
  if (!/není aktuální/.test(v.text)) bezPruhu.push(f);
  if (h1 && v.text.indexOf(h1) < 0) vyprazdnene.push(`${f} (chybí nadpis „${h1}")`);
  /* TITULEK SE SROVNÁVÁ S TÍM, CO SERVÍRUJE SOUBOR, ne s nadpisem.
     Dřív se ptalo, jestli titulek obsahuje statický <h1> — a to je
     vztah, který generátor NIKDY nesliboval: nadpis a titulek jsou
     o téže nabídce, ale titulek se musí vejít do 65 znaků i se jménem
     webu, takže v něm sloveso ustupuje dřív než okres (viz komentář
     „STATICKÝ NADPIS SE DĚLÍ Z `nadpis`, NE Z `titul`" v
     scripts/generate-parcel-pages.mjs). Na exekuční dražbě v Hodoníně
     to vyšlo najevo: <h1> „Exekuční dražba lesního pozemku…", titulek
     „Lesní pozemek… — Hodonín". Nic nebylo rozbité, jen kontrola
     měřila něco jiného, než jak se jmenovala.
     Teď měří přesně to, co má: na ukončené stránce se detail
     nevykresluje, takže titulek musí po vykreslení zůstat DOSLOVA
     ten, který přišel ze serveru. To chytne i hlášku „Pozemek
     nenalezen", i jakýkoli jiný přepis. */
  const titulZdroje = rozkoduj((zdroj.match(/<title>(.*?)<\/title>/) || [])[1] || '');
  if (titulZdroje && v.titulek.trim() !== titulZdroje.trim())
    spatnyTitulek.push(`${f}: servírováno „${titulZdroje}", vykresleno „${v.titulek}"`);
}
pravda('ukončená stránka po vykreslení nehlásí „Nabídka nenalezena“',
  vyprazdnene.length === 0, `${vyprazdnene.length}×: ${vyprazdnene.slice(0, 3).join(', ')}`);
pravda('a pruh „nabídka už není aktuální" na ní zůstává',
  bezPruhu.length === 0, bezPruhu.slice(0, 3).join(', '));
pravda('a titulek stránky se nepřepíše na hlášku',
  spatnyTitulek.length === 0, spatnyTitulek.slice(0, 2).join(' | '));

// ---- 2) živá stránka se pořád vykresluje celá --------------------
/* Jinak by se dala „oprava" udělat tak, že se skript vypne. */
{
  const f = zive.sort()[Math.floor(zive.length / 2)];
  const v = await otevri(f);
  /* Dřív se vykreslení poznávalo podle verzálkového popisku „CENA"
     nad částkou. Ten u běžného prodeje zmizel — slovo „cena" nad cenou
     je tautologie a byl to přesně ten úřední dojem, na který si majitel
     webu stěžoval (u dražby a exekuce „Vyvolávací"/„Odhadní cena"
     zůstává, tam to NENÍ totéž co cena prodejní). Hledá se proto
     samotná částka: popisek je ozdoba, číslo je ten obsah. */
  /* NADPIS NAD MAPOU SE ŘÍDÍ KATEGORIÍ, tady stálo napevno „pozemek
     na mapě". Od §420 ho skládá KATEGORIE.nadpisMapy(): u pozemku
     „Pozemek na mapě", u bytu, domu nebo garáže „Nemovitost na mapě".
     Vzorek se bere jako PROSTŘEDNÍ z živých stránek, takže co se sem
     dostane, rozhodují data — a jak jich přibylo nepozemkových, vyšel
     11. 11. prostřední dům v Pelhřimově. Stránka byla celou dobu
     v pořádku (cena, mapa i srovnání na ní jsou), mýlila se zkouška.
     Přijímají se proto obě slova; na tom, co tahle kontrola hlídá —
     že se živá stránka vykreslí celá — se nic nemění. */
  pravda('živá stránka nabídky se pořád vykreslí celá (cena, mapa, srovnání)',
    /\d\s*Kč/.test(v.text) && /(pozemek|nemovitost) na mapě/i.test(v.text)
    && !/Pozemek nenalezen/.test(v.text),
    `${f}: ${v.text.slice(0, 120).replace(/\n/g, ' / ')}`);
  /* NÁPIS NA TLAČÍTKU ZPĚT SE 9. 11. ZMĚNIL na „Zpět na nabídky"
     (majitel: „zpět na pozemky by mělo být všude a víc viditelné",
     úkol #196). Tahle kontrola si nechala ten starý a od té chvíle
     padala v CI — stránka byla celou dobu v pořádku, mýlila se
     zkouška. Text se tu hledá proto, že je PRVNÍ na stránce: tím se
     pozná, že se statická část vykreslila celá a nenahradila ji
     hláška. Když se nápis zase přejmenuje, patří sem taky. */
  pravda('a statická část se na ní opravdu nahradila',
    v.text.indexOf('Zpět na nabídky') === 0 && /Rozbalit|Uložit/.test(v.text),
    `${f}: text začíná „${v.text.slice(0, 40).replace(/\n/g, ' / ')}"`);
}

// ---- 3) hláška se objeví tam, kam patří --------------------------
/* Stránka pozemek.html s klíčem, který v datech není, žádný statický
   obsah nemá — tam je „Nabídka nenalezena" ta správná odpověď, a taky
   noindex, aby si ji vyhledávač neukládal. (Do 24. 12. se hláška
   jmenovala „Pozemek nenalezen"; pod tím odkazem bývá i dům nebo chata.) */
{
  const v = await otevri('pozemek.html?p=' + encodeURIComponent('Nikde|—|Nikde|0|0'));
  pravda('neznámá nabídka na pozemek.html pořád hlásí „Nabídka nenalezena"',
    /Nabídka nenalezena/.test(v.text), v.text.slice(0, 120).replace(/\n/g, ' / '));
  pravda('a taková stránka se neindexuje', /noindex/.test(v.robots), `robots: „${v.robots}"`);
}

// ---- 4) obě stráže ve skriptu opravdu stojí ----------------------
/* Vzorek je šest až devět stránek ze 127. Kdyby stráž ve skriptu
   zmizela a vzorek ji minul, zkouška by mlčela — proto se hledá
   i přímo v kódu. */
{
  const pz = readFileSync(path.join(KOREN, 'js', 'pozemek.js'), 'utf8');
  pravda('js/pozemek.js ukončenou stránku pozná podle pruhu',
    /function strankaUkoncena\(\)[\s\S]{0,200}querySelector\('\.pz-konec'\)/.test(pz));
  pravda('a na ukončené stránce se detail nevykresluje',
    /function render\(d\) \{\s*if \(strankaUkoncena\(\)\) return;/.test(pz));
  pravda('a hláška nepřepíše stránku, která statický obsah má',
    /function renderEmpty\(\)[\s\S]{0,1600}querySelector\('\.pz-staticky'\)\) return;/.test(pz));
}

// ---- 4) rozcestí na novou adresu v prohlížeči --------------------
/* STEJNÁ PAST JAKO U UKONČENÝCH, JEN O STUPEŇ TIŠŠÍ. Rozcestí vzniká
   při opravě jména obce: stará adresa dostane pruh s odkazem na novou,
   `noindex` a canonical. Jenže #pz-detail přepisuje js/pozemek.js —
   a nabídka v datech JE (jen pod jiným jménem obce), takže by ji mohl
   vykreslit jako živou a pruh zahodit. Že se to nestane, drží na
   strankaUkoncena(), která se dívá na `.pz-konec`; a to je přesně to,
   co se měřit musí v prohlížeči, ne ve zdroji. */
/* A KDYŽ ŽÁDNÉ ROZCESTÍ NENÍ, MUSÍ SE TO ŘÍCT. Rozcestí přirozeně
   přicházejí a mizí (po DNI_ARCHIV dnech se maže), takže „aspoň jedno"
   by zkoušku za tři měsíce rozbilo bez vady. Prázdno se ale nesmí
   tvářit jako průchod: pravidlo se pak hlídá aspoň ve zdroji
   generátoru. Sabotáž na JEDNÉ stránce tahle zkouška nechytí — seznam
   rozcestí si vyrábí ze samotných cedulí, takže by si vzala jinou —
   a právě proto je tu tenhle zdrojový háček: chytí to, co je
   nebezpečné, totiž vypnuté pravidlo. */
{
  const gen = readFileSync(path.join(KOREN, 'scripts', 'generate-parcel-pages.mjs'), 'utf8');
  pravda('generátor rozcestí umí (pruh, canonical i og:url na novou adresu)',
    /class="pz-konec pz-presun"/.test(gen)
    && /<link rel="canonical" href="\$\{novaAdresa\}">/.test(gen)
    && /og:url" content="\)\[\^"\]\*\(">\)/.test(gen),
    'scripts/generate-parcel-pages.mjs už rozcestí nestaví celé');
  if (!rozcesti.length) console.log('Rozcestí na novou adresu: žádné (nic se nepřejmenovalo) — měří se jen zdroj.');
}
if (rozcesti.length) {
  const f = rozcesti.slice().sort()[0];
  await page.goto(`${BASE}/${f}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!document.querySelector('#pz-detail'), null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  const v = await page.evaluate(() => {
    const pruh = document.querySelector('.pz-presun');
    const a = pruh && pruh.querySelector('a[href^="pozemek-"]');
    return {
      videt: !!pruh && pruh.getBoundingClientRect().height > 10,
      kam: a ? a.getAttribute('href') : '',
      text: (pruh ? pruh.textContent : '').replace(/\s+/g, ' ').trim(),
      prazdno: /Pozemek nenalezen/.test(document.body.innerText),
    };
  });
  pravda(`rozcestí (${rozcesti.length}) je po vykreslení pořád vidět`, v.videt,
    `pruh .pz-presun: ${v.videt ? 'vidět' : 'není vidět'} — skript ho přepsal`);
  pravda('a říká, že se stránka přestěhovala', /přestěhovala/.test(v.text), v.text.slice(0, 80));
  pravda('a odkazuje na stránku, která existuje',
    !!v.kam && readdirSync(KOREN).includes(v.kam), `odkaz: ${v.kam || '(žádný)'}`);
  pravda('a nevypíše „Pozemek nenalezen"', !v.prazdno);
  pravda('a neindexuje se',
    /noindex/.test(await page.$eval('meta[name="robots"]', (e) => e.content).catch(() => '')));
}

await prohlizec.close();
server.close();

console.log('\nUkončená stránka v prohlížeči');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb`);
if (chyb) { console.log(`\n::error::Ukončená stránka: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
