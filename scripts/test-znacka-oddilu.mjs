// Test: oddíl značí IKONA, NEBO VLASOVKA, NEBO ČÍSLO — nikdy dvě naráz.
//
// Spuštění: node scripts/test-znacka-oddilu.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome)
//
// PROČ TAHLE ZKOUŠKA VZNIKLA. Pravidlo je majitelovo (24. 12.) a je
// zapsané v docs/zadani.md i ve stylopisu u `.rules-sect > h2.s-ik`.
// Hlídal ho ale jen komentář — a 26. 12. se ukázalo, co to stojí:
// třináct rádcovských stránek mělo nad každým oddílem OBĚ značky
// naráz, vlasovku přes celý sloupec A nad ní číslo oddílu. Nikdo si
// toho dva měsíce nevšiml, protože obě značky vypadají samy o sobě
// nevinně; vedle sebe z nich je šum, který nadpis neoznačuje, jen
// zdvojuje.
//
// CO SE MĚŘÍ. U každého nadpisu (h2, h3) v obsahu stránky se ptáme na
// tři značky:
//   • IKONA — <svg> nebo obrázek přímo v nadpisu;
//   • VLASOVKA — vodorovná linka nad nadpisem: border-top nadpisu nebo
//     jeho oddílu, anebo ::before, které kreslí tenký pruh;
//   • ČÍSLO — ::before s obsahem (counter nebo číslice).
// Když vyjdou dvě a víc, je to vada.
//
// CO SE NEMĚŘÍ. Linka, která odděluje CELÝ oddíl stránky (`.section`,
// `hr`, pata), není značkou nadpisu — ta odděluje bloky a nadpis pod
// ní může mít svou vlastní značku. Pozná se podle toho, že mezi ní
// a nadpisem stojí ještě něco (odstavec, karta), nebo že ji nese
// prvek o dvě úrovně výš než nadpis.
//
// Měří se VYKRESLENÝ stav v prohlížeči, ne zápis ve stylopisu: právě
// proto, že v souboru to vypadá jako dvě nezávislá pravidla.
import { chromium } from 'playwright-core';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { adresaPozemku } from './adresa-pozemku.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

let ok = 0, chyb = 0;
const zpravy = [];
hlasPad('Značka oddílu', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* Po jednom představiteli každé předlohy — tytéž stránky jako hlídá
   test-deska, ať se nové předlohy přidávají na jednom místě. */
const STRANKY = ['index.html', 'cena-pozemku.html', 'hlidani.html', 'porovnani.html',
  'pridat.html', 'moje-data.html', 'kontakt.html', 'data.html', 'drazby-pozemku.html',
  'muj-inzerat.html', 'zpravy.html', 'nove-pozemky.html', 'pozemky-okres-zlin.html',
  'pozemky-jihomoravsky-kraj.html', 'inzerce.html', 'radce.html',
  'uzemni-plan-pozemek.html', 'hypoteka-na-pozemek.html', 'podminky.html',
  'pozemky-do-500-tisic.html', 'pozemky-lesni.html', 'pravidla-inzerce.html',
  (adresaPozemku() || {}).url || 'pozemek.html'];

const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] },
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}));
const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
  viewport: { width: 1280, height: 900 }, locale: 'cs-CZ' });
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
  if (r.request().resourceType() === 'image') {
    return r.fulfill({ status: 200, contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  }
  return r.abort();
});
const p = await ctx.newPage();

let nadpisu = 0;
const vady = [];
for (const s of STRANKY) {
  await p.goto(BASE + '/' + s, { waitUntil: 'load' }).catch(() => {});
  await p.waitForTimeout(1200);
  const nalez = await p.evaluate(() => {
    const ven = [];
    const linka = (cs) => {
      const w = parseFloat(cs.borderTopWidth) || 0;
      if (w < 0.5) return false;
      const b = cs.borderTopStyle;
      return b !== 'none' && b !== 'hidden';
    };
    /* ::before, které kreslí tenký vodorovný pruh — vlasovka stavěná
       obsahem "" a výškou do 4 px. Číslo pozná podle toho, že má
       obsah; prázdný obsah a nějaká šířka je linka. */
    const pseudo = (el) => {
      const b = getComputedStyle(el, '::before');
      if (b.content === 'none') return { je: false };
      const text = b.content.replace(/^["']|["']$/g, '');
      const v = parseFloat(b.height) || 0;
      const s = parseFloat(b.width) || 0;
      const vidi = b.display !== 'none' && b.visibility !== 'hidden';
      if (!vidi) return { je: false };
      if (text && text !== 'normal' && text !== 'counter') return { je: true, cislo: true, text: text.slice(0, 8) };
      /* counter() vrátí vypočtený text, takže sem spadne taky — a když
         ne, pozná se podle toho, že prvek není plochý pruh. */
      if (v > 0 && v <= 4 && s >= 16) return { je: true, linka: true };
      if (v > 4 && s > 0) return { je: true, cislo: true, text: '(obsah)' };
      return { je: false };
    };
    document.querySelectorAll('main h2, main h3, .wrap h2, .wrap h3').forEach((h) => {
      const r = h.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const cs = getComputedStyle(h);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const znacky = [];
      if (h.querySelector('svg, img')) znacky.push('ikona');
      const pb = pseudo(h);
      if (pb.je && pb.cislo) znacky.push('číslo ' + (pb.text || ''));
      if (pb.je && pb.linka) znacky.push('vlasovka (::before nadpisu)');
      if (linka(cs)) znacky.push('vlasovka (rám nadpisu)');
      /* Rodič se počítá JEN když je nadpis jeho prvním viditelným
         dítětem: pak linka sedí těsně nad nadpisem a čte se jako jeho
         značka. Když je mezi nimi ještě něco, odděluje blok. */
      const rodic = h.parentElement;
      if (rodic) {
        const prvni = Array.from(rodic.children).find((d) => {
          const q = d.getBoundingClientRect();
          return q.width && q.height;
        });
        if (prvni === h) {
          const cr = getComputedStyle(rodic);
          if (linka(cr)) znacky.push('vlasovka (rám oddílu)');
          const pr = pseudo(rodic);
          if (pr.je && pr.linka) znacky.push('vlasovka (::before oddílu)');
          /* Číslo oddílu bydlí na OBALU, ne na nadpisu (counter se
             počítá přes celou sekci). Právě tahle dvojice — číslo na
             obalu a jeho rám — byla ta vada z 26. 12., takže se musí
             počítat obojí. */
          if (pr.je && pr.cislo) znacky.push('číslo oddílu ' + (pr.text || ''));
        }
      }
      ven.push({ text: (h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 42),
        tridy: (h.className || '').toString().slice(0, 30), znacky });
    });
    return ven;
  });
  for (const n of nalez) {
    nadpisu++;
    if (n.znacky.length > 1) {
      vady.push(`${s}: „${n.text}" má ${n.znacky.length} značky naráz — ${n.znacky.join(' + ')}`);
    }
  }
}
await prohlizec.close();

pravda('je co měřit — nadpisů v obsahu', nadpisu > 60, `jen ${nadpisu}`);
pravda('žádný nadpis nemá dvě značky oddílu naráz', vady.length === 0,
  vady.slice(0, 12).join('\n      ') + (vady.length > 12 ? `\n      …a dalších ${vady.length - 12}` : ''));

console.log('\nZnačka oddílu: ikona, nebo vlasovka, nebo číslo — nikdy dvě naráz');
console.log(zpravy.join('\n'));
console.log(`\nZměřeno nadpisů: ${nadpisu}`);
console.log(`${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Značka oddílu: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
