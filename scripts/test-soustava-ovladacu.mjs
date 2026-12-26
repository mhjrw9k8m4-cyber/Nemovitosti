/* Test: tlačítka na celém webu mluví jednou řečí.
   ===================================================================
   Spuštění: node scripts/test-soustava-ovladacu.mjs
     (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=…/chrome)

   PROČ VZNIKL. (26. 12.) Majitel: „pořád jsi nesjednotil design webu,
   pořád je na webu několik designů naráz." Změřeno na dvanácti
   stránkách v obou stavech přihlášení: 26 různých receptů tlačítka.
   Lišila se výška (44, 46, 48, 62), písmo (13, 13,3, 14, 16), tučnost
   (400, 600, 700), pozadí téže role (bílá, #F8FAF9, zapuštěná) i síla
   a barva rámečku. Nikdo z toho nepozná pravidlo, protože žádné
   nebylo — každá stránka si tlačítko dopsala po svém.

   CO SE MĚŘÍ. Každý viditelný ovladač s textem musí sednout do
   soustavy:

     VELIKOST    výška   písmo     kde
     běžná       44 px   16 / 700  všude, kde tlačítko stojí samo
     drobná      36 px   14 / 700  uvnitř karty nebo řádku s víc akcemi
     volba       44 px   14 / 600  zaškrtávací dlaždice (.mcv-btn a spol.)
     na kartě    44 px   13 / 600  pilulka nad náhledem nabídky

   Zaoblení je vždy --r-ovladani (14 px) nebo pilulka (999 px)
   u kulatých; nic mezi tím.

   A TOTÉŽ PRO POLE. Textové pole, rozbalovátko i textová plocha mají
   jeden recept: 44 px (plocha víc), písmo 16 px, bílá plocha
   --plocha-karta, rámeček --line-ui, zaoblení --r-ovladani. Změřeno
   26. 12.: formuláře na kontakt.html a pro-realitky.html měly pole
   52 px vysoká na zapuštěné šedi — vedle ostatních to vypadalo jako
   formulář z jiného webu.

   VÝJIMKY, a každá má důvod:
   · „Zpět na nabídky" (.zpet-btn) — majitelův recept, nesahá se na něj.
   · Ovladače bez textu (hamburger, křížek, „Nahoru", „i") — tvar jim
     dává ikona, ne sazba; měří je test-ovladace a test-tvary.
   · Karty, které jsou klikací celé (role="button" na .deal-card,
     .pf-stat) — to nejsou tlačítka, to jsou karty.
   · `.linklike` — podtržený odkaz uvnitř věty („Už jste inzerát
     přidal?"). Tlačítkem by z té věty udělal formulář.
   =================================================================== */
import { chromium } from 'playwright-core';
import { BASE } from './falesna-supabase-chat.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

let ok = 0, chyb = 0; const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
hlasPad('Soustava ovladačů', zpravy, () => chyb);

const UID = '11111111-1111-4111-8111-111111111111';
const STRANKY = ['index.html', 'hlidani.html', 'muj-inzerat.html', 'zpravy.html',
  'inzerce.html', 'ceny.html', 'moje-data.html', 'prihlaseni.html', 'kontakt.html',
  'pridat.html', 'pro-realitky.html', 'pozemky-okres-benesov.html'];

await new Promise((r) => setTimeout(r, 300));
const prohlizec = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'],
});
const ctx = await prohlizec.newContext({ bypassCSP: true,
  viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true,
  locale: 'cs-CZ', serviceWorkers: 'block' });
await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
  body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon-klic';window.PK_MAIL_ZAPNUTO=false;` }));
await ctx.addInitScript((uid) => {
  localStorage.setItem('pk_auth', JSON.stringify({ access_token: 'tok', refresh_token: 'ref',
    user: { id: uid, email: 'majitel@test.cz' } }));
}, UID);

let ovladacu = 0; const mimo = [], zaoblení = [];
let poli = 0; const poleMimo = [];
for (const str of STRANKY) {
  const p = await ctx.newPage();
  try { await p.goto(`${BASE}/${str}`, { waitUntil: 'load' }); }
  catch (e) { await p.close(); continue; }
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const ven = { pocet: 0, mimo: [], zaobleni: [], poli: 0, poleMimo: [] };
    /* Soustava: [výška, písmo, tučnost]. Výška se měří s tolerancí,
       protože dvouřádkový nápis řádek legitimně zvýší — měří se, že
       NENÍ NIŽŠÍ než předpis. */
    const SOUSTAVA = [
      { v: 44, f: 16, w: 700 },   // běžná
      { v: 36, f: 14, w: 700 },   // drobná
      { v: 44, f: 14, w: 600 },   // volba (zaškrtávací dlaždice)
      { v: 44, f: 13, w: 600 },   // pilulka na kartě nabídky
    ];
    document.querySelectorAll('button, a.btn-primary, a.btn-secondary, a.btn-ghost, [role="button"]')
      .forEach((e) => {
        const q = e.getBoundingClientRect();
        if (q.width < 8 || q.height < 8) return;
        const txt = (e.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt) return;                                   // ovladač bez textu
        if (e.closest('.zpet-btn') || e.classList.contains('zpet-btn')) return;
        if (e.classList.contains('deal-card') || e.classList.contains('pf-stat')) return;
        /* Nápis o jednom znaku („i") je značka, ne sazba. */
        if (txt.length < 2) return;
        /* .linklike je schválně odkaz, ne tlačítko — viz výklad výš. */
        if (e.classList.contains('linklike')) return;
        const c = getComputedStyle(e);
        const f = Math.round(parseFloat(c.fontSize));
        const w = parseInt(c.fontWeight, 10);
        const v = Math.round(q.height);
        ven.pocet++;
        const sedi = SOUSTAVA.some((s) => f === s.f && w === s.w && v >= s.v - 1);
        if (!sedi) {
          ven.mimo.push(((e.className || '').toString().split(' ')[0] || e.tagName)
            + ' „' + txt.slice(0, 18) + '" ' + v + 'px ' + f + '/' + w);
        }
        const r0 = c.borderTopLeftRadius;
        if (!/^(14px|999px|50%|9999px)$/.test(r0)) ven.zaobleni.push(
          ((e.className || '').toString().split(' ')[0] || e.tagName) + ' ' + r0);
      });
    /* POLE. Jeden recept: 44 px (textová plocha víc), 16 px, bílá
       plocha --plocha-karta, rámeček --line-ui, zaoblení --r-ovladani.
       Změřeno 26. 12.: formulář na kontakt.html a pro-realitky.html
       měl pole 52 px vysoká a šedivá (zapuštěná plocha), zatímco
       všude jinde byla 44 px a bílá — dva formuláře ze dvou webů. */
    document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea')
      .forEach((e) => {
        const q = e.getBoundingClientRect();
        if (q.width < 20 || q.height < 10) return;
        const c = getComputedStyle(e);
        ven.poli++;
        const jeTextovaPlocha = e.tagName === 'TEXTAREA';
        const v = Math.round(q.height);
        const vysSedi = jeTextovaPlocha ? v >= 44 : v >= 43 && v <= 48;
        const bila = /255, 255, 255|253, 254, 253|248, 250, 249/.test(c.backgroundColor);
        if (!vysSedi || Math.round(parseFloat(c.fontSize)) !== 16 || !bila
            || c.borderTopLeftRadius !== '14px') {
          ven.poleMimo.push(((e.id || e.className || e.tagName).toString().split(' ')[0])
            + ' ' + v + 'px ' + c.fontSize + ' ' + c.backgroundColor + ' r' + c.borderTopLeftRadius);
        }
      });
    return ven;
  });
  poli += r.poli;
  r.poleMimo.forEach((x) => poleMimo.push(str + ': ' + x));
  ovladacu += r.pocet;
  r.mimo.forEach((x) => mimo.push(str + ': ' + x));
  r.zaobleni.forEach((x) => zaoblení.push(str + ': ' + x));
  await p.close();
}
await ctx.close();
await prohlizec.close();

pravda(`na dvanácti stránkách se našly ovladače (${ovladacu})`, ovladacu >= 60,
  `jen ${ovladacu} — zkouška by neměřila nic`);
pravda('každý ovladač sedí do soustavy (výška, písmo, tučnost)', mimo.length === 0,
  `${mimo.length} mimo:\n      ` + [...new Set(mimo)].slice(0, 14).join('\n      '));
pravda(`a pole se našla taky (${poli})`, poli >= 15, `jen ${poli}`);
pravda('každé pole má tentýž recept (44 px, 16 px, bílá, --r-ovladani)',
  poleMimo.length === 0,
  `${poleMimo.length} mimo:\n      ` + [...new Set(poleMimo)].slice(0, 12).join('\n      '));
pravda('a zaoblení je buď --r-ovladani, nebo pilulka', zaoblení.length === 0,
  `${zaoblení.length} jinak:\n      ` + [...new Set(zaoblení)].slice(0, 10).join('\n      '));

console.log('\nSoustava ovladačů');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb`);
if (chyb) { console.log(`\n::error::Soustava ovladačů: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
