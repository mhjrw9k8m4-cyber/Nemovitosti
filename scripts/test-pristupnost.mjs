/* Zkouška: projde web i ten, kdo nevidí na obrazovku a nemá myš?
 *
 * Spuštění: PW_CHROMIUM=… node scripts/test-pristupnost.mjs
 *
 * PROČ TAHLE ZKOUŠKA EXISTUJE. Web měl do dneška šest hlídačů vzhledu
 * (deska, odstupy, písmo, zaoblení, vrstvy, rozvržení) a ani jednoho
 * hlídače toho, jestli se stránka dá vůbec OBSLOUŽIT. Rozvržení umí
 * změřit, že terč má 44 px, ale ne že tlačítko nemá jméno, že pole
 * nemá popisek, že se do posuvné tabulky nedá dostat klávesnicí nebo
 * že nadpisy přeskakují stupeň. Takové vady nejdou vidět na snímku
 * a nespadne po nich jediná jiná zkouška — proto vydrží.
 *
 * MĚŘÍ SE CIZÍM PRAVÍTKEM. Kontroly nepíšu sám: pouští se axe-core,
 * knihovna pravidel WCAG 2.1 AA (Deque), a to NA VYKRESLENÉ STRÁNCE
 * v prohlížeči. Vlastní dojem o tom, co je přístupné, by měřil moje
 * mínění; axe měří, co předepisuje norma. Vybrané značky: wcag2a,
 * wcag2aa, wcag21a, wcag21aa. Nic víc, aby zkouška netvrdila víc, než
 * na čem se dá stát (best-practice pravidla axe jsou názor, ne norma).
 *
 * CO SE TÍM NEUHLÍDÁ — ať se na to nespoléhá víc, než snese. Axe sama
 * říká, že automatem se dá najít kolem třetiny vad. Nepozná, že je
 * popisek nesmyslný, že pořadí zaostření je sice ohlásitelné, ale
 * nelogické, ani že alternativní text lže. Tahle zkouška tedy netvrdí
 * „web je přístupný"; tvrdí „neprošla mu vada, kterou stroj pozná".
 *
 * PŘIHLÁŠENÁ ČÁST SE MĚŘÍ TAKY. Nejvíc ovladačů na webu je za
 * přihlášením (zprávy, hlídání, můj inzerát, moje data) a právě ty
 * vznikaly nejrychleji. Proto si zkouška v localStorage postaví
 * přihlášení na falešný server a projde je taky — bez toho by měřila
 * jen uvítací stránky.
 *
 * DVĚ ŠÍŘKY. Telefon (430) a stůl (1280). Důvod: skrytá navigace,
 * jiné ovladače a jiné terče. Vada se na jedné šířce schová.
 */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { adresaPozemku } from './adresa-pozemku.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* Knihovna se přikládá ze souboru, ne ze sítě: zkoušky běží bez ní
   (a CI ji instaluje zámkem, takže verze je daná). Kdyby chyběla,
   má zkouška spadnout nahlas — mlčky přeskočená kontrola je horší
   než žádná, protože vypadá jako zelená. */
let AXE;
try {
  AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
} catch (e) {
  console.log('::error::Přístupnost: chybí node_modules/axe-core — spusť `npm ci`.');
  process.exit(1);
}

/* Po jednom představiteli každé předlohy. Víc stránek téže předlohy
   by zkoušku jen prodloužilo a hlásilo tutéž vadu stokrát. */
const VENKU = ['index.html', 'cena-pozemku.html', 'porovnani.html', 'kontakt.html',
  'data.html', 'pridat.html', 'drazby-pozemku.html', 'nove-pozemky.html',
  'na-co-mam-pozemek.html', 'radce.html', 'hypoteka-na-pozemek.html', 'podminky.html',
  'pozemky-okres-zlin.html', 'pozemky-jihomoravsky-kraj.html', 'pozemky-do-500-tisic.html',
  'pozemky-lesni.html', 'inzerce.html', '404.html',
  (adresaPozemku() || {}).url || 'pozemek.html'];
/* Za přihlášením. Tady je ovladačů nejvíc a vznikaly nejrychleji. */
const UVNITR = ['zpravy.html', 'hlidani.html', 'muj-inzerat.html', 'moje-data.html'];

const PRIHLASENI = JSON.stringify({ access_token: 'tok-majitel', refresh_token: 'ref-majitel',
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'majitel@example.cz' } });

const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] },
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}));

/* Co se vypíná a proč:
   • `region` — axe chce každý kus textu v orientačním bodu. Web má
     main/header/footer, ale plovoucí prvky (toast, knoflík nahoru)
     stojí mimo schválně, a to není vada obsluhy.
   • `color-contrast` se MĚŘÍ, jen se vypisuje zvlášť: jeho výsledek
     závisí na vykreslení písma a na jedné stránce se umí rozkmitat.
     Běží proto v témž průchodu, ale hlásí se jako vlastní tvrzení. */
const VYNECHANO = new Set(['region']);

const nalezy = [];
for (const [kdo, seznam, sirka] of [['venku', VENKU, 430], ['venku', VENKU, 1280],
  ['přihlášený', UVNITR, 430], ['přihlášený', UVNITR, 1280]]) {
  const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: sirka, height: 900 }, locale: 'cs-CZ',
    isMobile: sirka < 700, hasTouch: sirka < 700 });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    if (r.request().resourceType() === 'image') {
      return r.fulfill({ status: 200, contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    }
    return r.abort();
  });
  if (kdo === 'přihlášený') {
    await ctx.addInitScript((v) => { try { localStorage.setItem('pk_auth', v); } catch (e) {} }, PRIHLASENI);
  }
  const p = await ctx.newPage();
  p.on('pageerror', () => {});
  for (const s of seznam) {
    await p.goto(BASE + '/' + s, { waitUntil: 'load' }).catch(() => {});
    await p.waitForTimeout(1600);
    await p.addScriptTag({ content: AXE }).catch(() => {});
    const vady = await p.evaluate(() => (window.axe
      ? window.axe.run(document, { runOnly: { type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
        .then((v) => v.violations.map((x) => ({ id: x.id, dopad: x.impact,
          kde: x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', '),
          kolik: x.nodes.length, proc: (x.help || '').slice(0, 90) })))
        .catch((e) => [{ id: 'axe-spadla', dopad: 'critical', kde: String(e).slice(0, 80), kolik: 1, proc: '' }])
      : [{ id: 'axe-se-nenahrala', dopad: 'critical', kde: '', kolik: 1, proc: '' }]))
      .catch(() => [{ id: 'stranka-neodpovedela', dopad: 'critical', kde: '', kolik: 1, proc: '' }]);
    for (const v of vady) nalezy.push(Object.assign({ stranka: s, kdo, sirka }, v));
  }
  await ctx.close();
}
await prohlizec.close();

pravda(`prošlo se ${VENKU.length * 2 + UVNITR.length * 2} stránek (dvě šířky, venku i přihlášený)`,
  true);

const popis = (v) => `${v.stranka} @${v.sirka} (${v.kdo}): ${v.id} ×${v.kolik} — ${v.kde}`;
const kontrast = nalezy.filter((v) => v.id === 'color-contrast');
const zbytek = nalezy.filter((v) => v.id !== 'color-contrast' && !VYNECHANO.has(v.id));

pravda('axe-core se na každé stránce opravdu spustila',
  !nalezy.some((v) => v.id === 'axe-se-nenahrala' || v.id === 'axe-spadla' || v.id === 'stranka-neodpovedela'),
  nalezy.filter((v) => v.id.startsWith('axe') || v.id === 'stranka-neodpovedela').map(popis).join('\n      '));

/* Jedno tvrzení za každé porušené pravidlo, ne jedno za všechno:
   hláška pak jmenuje vadu, ne jen počet. */
const dleId = new Map();
for (const v of zbytek) { if (!dleId.has(v.id)) dleId.set(v.id, []); dleId.get(v.id).push(v); }
pravda('žádná stránka neporušuje WCAG 2.1 AA (mimo kontrast, ten je níž)',
  dleId.size === 0,
  [...dleId.entries()].map(([id, v]) => `${id} (${v[0].dopad}): ${v[0].proc}\n      ` + v.map(popis).join('\n      ')).join('\n      '));

pravda('a text má proti pozadí poměr aspoň 4,5 : 1 (velký 3 : 1)',
  kontrast.length === 0,
  kontrast.map(popis).join('\n      '));

console.log('\nPřístupnost: dá se web obsloužit bez myši a bez zraku (axe-core, WCAG 2.1 AA)');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Přístupnost: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
