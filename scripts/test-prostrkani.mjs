/* Test: jedna optická stupnice prostrkání nadpisů na celém webu.
   ===================================================================
   Spuštění: node scripts/test-prostrkani.mjs
     (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=…/chrome)

   PROČ VZNIKL. (26. 12.) Měření 26 stránek našlo 18 různých receptů
   nadpisu — a mezi nimi tři různá prostrkání pro TUTÉŽ velikost:
   H1 28 px se sázel s -0.03em (22×), s -0.01em (9×) i bez prostrkání
   (1×), H2 24 px s -0.02em (13×), bez (5×) i s -0.01em (4×). Nikdo to
   nezavedl schválně; vzniklo to tak, že pravidlo písmo zvětšilo
   a prostrkání nechalo na hodnotě, která patřila menší velikosti.
   Učebnicový příklad: `.okr-blok .rules-sect h2` zvětšil nadpis na
   24 px, ale -0.01em po dvacítce zůstalo — na 48 stránkách okresů
   a krajů. V článcích se to přepsalo, tady ne.

   PRAVIDLO. Prostrkání patří VELIKOSTI, ne stránce. Čím větší písmo,
   tím těsněji k sobě písmena patří:
       28 px a výš  →  -0.03em
       24 px        →  -0.02em
       20 px        →  -0.01em
       16 px a míň  →   0
   Váha nadpisu je 700.

   VÝJIMKY. Nadpis, který není vidět jako nadpis, ale jako řádek
   ovládání — `.gl-item summary h3` ve výkladu pojmů na úvodní
   stránce dědí písmo z rozbalovacího řádku (`font:inherit`). Je to
   nadpis kvůli osnově stránky, ne kvůli vzhledu, a proto se neměří.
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
hlasPad('Prostrkání nadpisů', zpravy, () => chyb);

const STRANKY = ['index.html', 'radce.html', 'kontakt.html', 'pridat.html', 'inzerce.html',
  'porovnani.html', 'nove-pozemky.html', 'data.html', 'cena-pozemku.html',
  'hypoteka-na-pozemek.html', 'uzemni-plan-pozemek.html', 'vecne-bremeno-pozemek.html',
  'na-co-mam-pozemek.html', 'kolik-stoji-koupe-pozemku.html', 'drazby-pozemku.html',
  'kupni-smlouva-pozemek.html', 'pravidla-inzerce.html', 'podminky.html',
  'pozemky-okres-benesov.html', 'pozemky-stredocesky-kraj.html', 'pozemky-stavebni.html',
  'pozemky-podle-okresu.html', 'hlidani.html', 'zpravy.html', 'muj-inzerat.html',
  'moje-data.html'];

await new Promise((r) => setTimeout(r, 300));
const prohlizec = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'],
});
const ctx = await prohlizec.newContext({ bypassCSP: true,
  viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true,
  locale: 'cs-CZ', serviceWorkers: 'block' });

let nadpisu = 0; const mimo = [], lehke = [];
for (const str of STRANKY) {
  const p = await ctx.newPage();
  try { await p.goto(`${BASE}/${str}`, { waitUntil: 'load' }); }
  catch (e) { await p.close(); continue; }
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const ven = { pocet: 0, mimo: [], lehke: [] };
    const ocekavane = (px) => (px >= 28 ? -0.03 : px >= 24 ? -0.02 : px >= 20 ? -0.01 : 0);
    document.querySelectorAll('h1, h2, h3').forEach((e) => {
      const q = e.getBoundingClientRect();
      if (!q.width || !q.height) return;
      /* Výkladový rozbalovák: nadpis kvůli osnově, vzhled řádku. */
      if (e.closest('.gl-item summary')) return;
      const c = getComputedStyle(e);
      const fs = Math.round(parseFloat(c.fontSize));
      const ls = c.letterSpacing === 'normal' ? 0 : parseFloat(c.letterSpacing);
      const em = ls / fs;
      ven.pocet++;
      const txt = (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 26);
      if (Math.abs(em - ocekavane(fs)) > 0.004) {
        ven.mimo.push(`${e.tagName} ${fs}px má ${em.toFixed(3)}em, patří ${ocekavane(fs)}em — „${txt}"`);
      }
      if (c.fontWeight !== '700') ven.lehke.push(`${e.tagName} ${fs}px váha ${c.fontWeight} — „${txt}"`);
    });
    return ven;
  }).catch(() => ({ pocet: 0, mimo: [], lehke: [] }));
  nadpisu += r.pocet;
  r.mimo.forEach((x) => mimo.push(str + ': ' + x));
  r.lehke.forEach((x) => lehke.push(str + ': ' + x));
  await p.close();
}
await ctx.close(); await prohlizec.close();

pravda(`nadpisů se našlo dost, aby to něco znamenalo (${nadpisu} na ${STRANKY.length} stránkách)`,
  nadpisu >= 120, `nalezeno ${nadpisu}`);
pravda('každý nadpis má prostrkání podle své velikosti, ne podle stránky',
  mimo.length === 0, `mimo stupnici ${mimo.length}:\n      ` + mimo.slice(0, 6).join('\n      '));
pravda('a všechny nadpisy mají váhu 700',
  lehke.length === 0, `jinou váhu má ${lehke.length}:\n      ` + lehke.slice(0, 6).join('\n      '));

console.log('Prostrkání nadpisů');
console.log(zpravy.join('\n'));
console.log(`${ok} v pořádku, ${chyb} chyb`);
if (chyb) { console.log(pricinaChyb()); process.exit(1); }
process.exit(0);
