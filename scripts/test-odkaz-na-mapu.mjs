/* Test: odkaz, který slibuje mapu, mapu opravdu ukáže.
   ===================================================================
   Spuštění: node scripts/test-odkaz-na-mapu.mjs
     (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=…/chrome)

   PROČ VZNIKL. (26. 12.) Pohled Seznam/Mapa se na telefonu vybíral
   jen ze `sessionStorage`; na adresu se nikdo nepodíval. Odkaz
   „Otevřít okres Benešov na mapě" (index.html?okres=…#mapa) tedy
   skončil na SEZNAMU — naměřeno na 430 × 932 px: po načtení měl
   `Seznam` aria-pressed="true" a mapa 0 × 0 px. Takhle končil každý
   odkaz s `#mapa`: dvě pozvánky na každé ze 77 stránek okresů, dvě na
   každém ze 14 krajů, „Otevřít mapu" pod rádci, „Zpět na mapu všech
   nabídek" na archivech, „Otevřít mapu pozemků" na 404 i „Hledat na
   mapě" v nabídce. Na monitoru je mapa vidět vedle seznamu, takže se
   to tam neprojevilo a nikdo si toho nevšiml.

   CO SE MĚŘÍ.
   1) Že ty odkazy na webu pořád jsou (jinak by zkouška hlídala vzduch).
   2) Že `#mapa` na telefonu otevře mapu.
   3) Že `?okres=…#mapa` otevře mapu zaostřenou na ten okres.
   4) Že se tím NEROZBIL obyčejný příchod bez značky: index.html sám
      o sobě začíná v seznamu. Mapa si do adresy píše vlastní značku
      `#m=49.8,15.4,9` při každé návštěvě, takže kdyby se brala i ona,
      vnutila by po obnovení stránky mapu i tomu, kdo si čte seznam.
   5) Že `#mapa` zabere i uvnitř úvodní stránky (klepnutí v nabídce
      stránku nenačte, proběhne jen hashchange) a že se z takhle
      otevřené mapy dá vrátit šipkou zpět.
   =================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { BASE } from './falesna-supabase-chat.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

let ok = 0, chyb = 0; const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
hlasPad('Odkaz na mapu', zpravy, () => chyb);

/* --- 1) Kolik takových odkazů na webu je ------------------------- */
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let slibu = 0; const kde = new Set();
for (const f of fs.readdirSync(ROOT)) {
  if (!f.endsWith('.html')) continue;
  /* Stránky pozemků jsou tisíce téhož; stačí vzorek. */
  if (/^pozemek-/.test(f) && kde.size > 3 && [...kde].some((x) => /^pozemek-/.test(x))) continue;
  let h; try { h = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
  const n = (h.match(/href="index\.html[^"]*#mapa"/g) || []).length;
  if (n) { slibu += n; kde.add(f); }
}
pravda('odkazy, které slibují mapu, na webu jsou',
  slibu >= 20 && kde.size >= 10, `nalezeno ${slibu} odkazů na ${kde.size} stránkách`);

await new Promise((r) => setTimeout(r, 300));
const prohlizec = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'],
});
const ctx = await prohlizec.newContext({ bypassCSP: true,
  viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true,
  locale: 'cs-CZ', serviceWorkers: 'block' });
const p = await ctx.newPage();

const stav = () => p.evaluate(() => {
  const akt = document.querySelector('.mvt-btn.active');
  const l = document.querySelector('.leaflet-container');
  const q = l ? l.getBoundingClientRect() : null;
  return { pohled: akt ? (akt.getAttribute('data-mv') || '') : '',
    vyskaMapy: q ? Math.round(q.height) : 0, hash: location.hash };
});
const otevri = async (adresa) => {
  await p.goto(`${BASE}/${adresa}`, { waitUntil: 'load' });
  await p.waitForTimeout(3800);
  return stav();
};

/* --- 2) #mapa otevře mapu ---------------------------------------- */
const sMapou = await otevri('index.html#mapa');
pravda('index.html#mapa otevře na telefonu MAPU, ne seznam',
  sMapou.pohled === 'mapa' && sMapou.vyskaMapy > 200, JSON.stringify(sMapou));

/* --- 3) …i s okresem v adrese ------------------------------------ */
const sOkresem = await otevri('index.html?okres=Bene%C5%A1ov#mapa');
pravda('„Otevřít okres na mapě" otevře mapu zaostřenou na ten okres',
  sOkresem.pohled === 'mapa' && sOkresem.vyskaMapy > 200
  && /okres=/.test(sOkresem.hash), JSON.stringify(sOkresem));

/* --- 4) Bez značky zůstává seznam -------------------------------- */
const bezZnacky = await otevri('index.html');
pravda('obyčejný příchod bez #mapa začíná pořád v seznamu',
  bezZnacky.pohled === 'seznam' && bezZnacky.vyskaMapy === 0, JSON.stringify(bezZnacky));
/* Obnovení stránky, na které si mapa přepsala adresu na #m=…, nesmí
   vnutit mapu — právě proto se bere jen #mapa. */
const poObnoveni = await otevri('index.html' + (bezZnacky.hash || ''));
pravda('a ani po obnovení s vlastní značkou mapy (#m=…) se mapa nevnutí',
  poObnoveni.pohled === 'seznam', JSON.stringify(poObnoveni));

/* --- 5) #mapa uvnitř stránky + cesta zpět ------------------------ */
await p.evaluate(() => { location.hash = 'mapa'; });
await p.waitForTimeout(1800);
const poKliku = await stav();
pravda('odkaz na #mapa uvnitř úvodní stránky mapu taky otevře',
  poKliku.pohled === 'mapa' && poKliku.vyskaMapy > 200, JSON.stringify(poKliku));
await p.goBack({ waitUntil: 'load' }).catch(() => {});
await p.waitForTimeout(1800);
const poZpet = await stav();
pravda('a šipka zpět z ní vrátí seznam, ne prázdno',
  poZpet.pohled === 'seznam', JSON.stringify(poZpet));

await ctx.close(); await prohlizec.close();
console.log('Odkaz na mapu');
console.log(zpravy.join('\n'));
console.log(`${ok} v pořádku, ${chyb} chyb`);
if (chyb) { console.log(pricinaChyb()); process.exit(1); }
process.exit(0);
