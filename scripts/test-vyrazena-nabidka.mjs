/* Test: stránka vyřazené nabídky je taky stránka.
 * ====================================================================
 * Spuštění: node scripts/test-vyrazena-nabidka.mjs
 *   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta)
 *
 * PROČ TAHLE ZKOUŠKA EXISTUJE. Když pozemek zmizí ze zdroje, generátor
 * stránku schválně NEPŘEGENERUJE — uložený odkaz si má udržet podobu
 * z doby, kdy nabídka platila — a jen jí nahoru dopíše pruh „Tato
 * nabídka už není aktuální". Vykreslený detail se pak nekoná, protože
 * data chybí, a na stránce zůstane STATICKÁ ZÁLOHA: ta, kterou
 * js/pozemek.js jinak celou přepíše a kterou tedy nikdy nikdo neviděl.
 * Naměřeno 27. 10.: týká se to 327 z 2 271 stránek pozemků (14,4 %)
 * a `article.pz-staticky` neměl ve stylopisu JEDINÉ pravidlo. Vypadalo
 * to jako holý dokument — nadpis, odstavec a osm dvojic <dt>/<dd> pod
 * sebou v jednom sloupci, bez karty, bez mřížky, bez odstupů.
 *
 * Nespadlo nic, nic nehlásilo chybu a žádná zkouška se na tyhle
 * stránky nedívala, protože všechny braly stránku pozemku jako něco,
 * co vykreslí skript. Proto tahle: dívá se na tu druhou polovinu.
 *
 * CO SE TVRDÍ. Ne „vypadá hezky" — to se změřit nedá. Měří se čtyři
 * věci, které z toho dokumentu dělají stránku:
 *   1. rozcestí (kam místo toho) je NAD záznamem, ne pod ním,
 *   2. odkazy v něm jsou plochy, na které se dá klepnout (≥44 px),
 *   3. popisek a hodnota v tabulce se nepřekrývají a vejdou se,
 *   4. záznam i tabulka stojí na vlastní ploše, ne na pozadí stránky.
 */
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const KOREN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DOTYK = 44;   // nejmenší rozumná chytací plocha

let ok = 0, chyb = 0;
const zpravy = [];
hlasPad('Vyřazená nabídka', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* Vzorek se hledá v souborech, ne podle seznamu: které nabídky skončí,
   se mění každým během robota a natvrdo zapsaný název by zkoušku
   jednou rozbil bez jediné změny ve webu. */
const vsechny = readdirSync(KOREN).filter((f) => /^pozemek-.+\.html$/.test(f)).sort();
const vyrazene = vsechny.filter((f) =>
  readFileSync(path.join(KOREN, f), 'utf8').includes('class="pz-konec'));
// PŘEDPOKLAD: bez vyřazené stránky by zkouška prošla naprázdno
pravda('v repozitáři je aspoň jedna vyřazená nabídka',
  vyrazene.length > 0, `nalezeno ${vyrazene.length} z ${vsechny.length}`);

const VZOREK = [vyrazene[0], vyrazene[Math.floor(vyrazene.length / 2)], vyrazene[vyrazene.length - 1]]
  .filter((v, i, p) => v && p.indexOf(v) === i);

const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] },
  kde ? { executablePath: kde } : {}));

for (const [W, H] of [[390, 844], [1280, 900]]) {
  const ctx = await prohlizec.newContext({ bypassCSP: true, serviceWorkers: 'block',
    viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: W < 700, hasTouch: W < 700,
    locale: 'cs-CZ' });
  /* Ven se nechodí: stránka vyřazené nabídky mapu nekreslí a čekání na
     dlaždice by zkoušku jen zpomalilo. */
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
  });

  for (const s of VZOREK) {
    const p = await ctx.newPage();
    const nactena = await p.goto(`${BASE}/${s}`, { waitUntil: 'domcontentloaded' })
      .then((r) => r && r.ok()).catch(() => false);
    if (!nactena) { pravda(`${W}px ${s} se načetla`, false, 'stránka nedojela'); await p.close(); continue; }
    /* Skript stránky se o vyřazenou nabídku pokusí a vzdá to; čeká se,
       až to má za sebou, jinak by se měřil mezistav. */
    await p.waitForTimeout(1800);

    const v = await p.evaluate(() => {
      const det = document.getElementById('pz-detail');
      const konec = det && det.querySelector(':scope > .pz-konec');
      const zaznam = det && det.querySelector(':scope > .pz-staticky');
      if (!konec || !zaznam) return { chybi: true, konec: !!konec, zaznam: !!zaznam };
      const rk = konec.getBoundingClientRect(), rz = zaznam.getBoundingClientRect();
      const odkazy = [...konec.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().height));
      /* Popisek a hodnota: na úzkém okně mají být pod sebou, na širokém
         vedle sebe — a nikdy jeden přes druhý. */
      const dvojice = [];
      const dl = zaznam.querySelector('dl');
      const dts = [...zaznam.querySelectorAll('dt')];
      dts.forEach((dt) => {
        const dd = dt.nextElementSibling;
        if (!dd || dd.tagName !== 'DD') return;
        const a = dt.getBoundingClientRect(), b = dd.getBoundingClientRect();
        dvojice.push({ popisek: dt.textContent.trim().slice(0, 20),
          prekryv: (a.right > b.left + 0.5 && a.left < b.right - 0.5
                 && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5),
          vedleSebe: Math.abs(a.top - b.top) < 4,
          /* Hodnota má být u pravé hrany tabulky, ne hned za popiskem:
             tak se čtou čísla pod sebou. Měří se proti obalu, ne proti
             okraji okna. */
          uPravehoKraje: Math.abs(b.right - dl.getBoundingClientRect().right) < 20,
          preteklo: Math.round(dd.scrollWidth - dd.clientWidth) > 1 });
      });
      const plocha = (e) => getComputedStyle(e).backgroundColor;
      const prusvitna = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
      return { poradi: Math.round(rk.top) < Math.round(rz.top),
        konecPlocha: plocha(konec), zaznamPlocha: plocha(zaznam),
        tabulkaPlocha: plocha(zaznam.querySelector('dl') || zaznam),
        uPravehoKraje: dvojice.filter((x) => x.uPravehoKraje).length,
        prusvitny: [konec, zaznam.querySelector('dl')].filter(Boolean)
          .filter((e) => prusvitna(plocha(e))).length,
        zaznamPrusvitny: prusvitna(plocha(zaznam)),
        nejmensiOdkaz: odkazy.length ? Math.min(...odkazy) : null, odkazu: odkazy.length,
        dvojic: dvojice.length,
        prekryvy: dvojice.filter((d) => d.prekryv).map((d) => d.popisek),
        pretekly: dvojice.filter((d) => d.preteklo).map((d) => d.popisek),
        vedleSebe: dvojice.filter((d) => d.vedleSebe).length };
    });

    if (v.chybi) {
      pravda(`${W}px ${s}: má pruh i záznam`, false,
        `pruh ${v.konec}, záznam ${v.zaznam} — vybral se špatný vzorek?`);
      await p.close(); continue;
    }
    // PŘEDPOKLAD: bez dvojic v tabulce by kontroly níž prošly naprázdno
    pravda(`${W}px ${s}: záznam má tabulku údajů`, v.dvojic >= 4, `dvojic ${v.dvojic}`);
    pravda(`${W}px ${s}: rozcestí stojí nad záznamem`, v.poradi === true,
      'kdo sem přijde z uloženého odkazu, hledá, kam místo toho');
    pravda(`${W}px ${s}: na odkazy v rozcestí se dá klepnout`,
      v.nejmensiOdkaz !== null && v.nejmensiOdkaz >= DOTYK,
      `nejmenší ${v.nejmensiOdkaz} px z ${v.odkazu} odkazů, mez ${DOTYK}`);
    pravda(`${W}px ${s}: popisek a hodnota se nepřekrývají`, v.prekryvy.length === 0,
      'překrývá se: ' + v.prekryvy.join(', '));
    pravda(`${W}px ${s}: a žádná hodnota nepřetekla`, v.pretekly.length === 0,
      'přeteklo: ' + v.pretekly.join(', '));
    /* DVĚ PLOCHY, NE TŘI (24. 12.). Do dneška se tu žádalo, ať má
       vlastní plochu i obal záznamu — jenže pruh, obal a tabulka
       v něm daly tři skoro stejné odstíny na sobě (242 / 248 / 255),
       každý s vlastním rámem. Deska je od té doby jedna: tabulka
       údajů. Obal nad ní nese nadpis a nadpisek „Archiv záznamu",
       plochu mít nemá a nesmí. */
    pravda(`${W}px ${s}: pruh i tabulka mají vlastní plochu`, v.prusvitny === 0,
      `průhledných ${v.prusvitny} ze dvou (${v.konecPlocha} | ${v.tabulkaPlocha})`);
    pravda(`${W}px ${s}: a obal záznamu mezi nimi plochu nemá`, v.zaznamPrusvitny === true,
      `obal záznamu má ${v.zaznamPlocha} — tři odstíny na sobě`);
    /* DVA SLOUPCE I NA TELEFONU — a je to změna oproti 27. 10.
       -----------------------------------------------------------------
       Do 24. 12. tady stálo opačné pravidlo: na telefonu hodnota POD
       popiskem. Dávalo smysl, dokud byl záznam holý dokument bez jediného
       pravidla ve stylopisu — řádek „Cena za m²" a pod ním „1 234 Kč" se
       aspoň dal přečíst. Jenže zbytek webu mluví jazykem karty nabídky:
       popisek vlevo šedě, hodnota vpravo tučně, čísla pod sebou
       (tabulková číslice). Tak vypadá karta ve výpisu, pruh účtu
       i tabulky na stránce dat, a od 24. 12. i tenhle záznam.
       Dvě podoby téhož řádku na jednom webu jsou horší než kterákoli
       z nich zvlášť.
       Pravidlo se tedy neruší, obrací se — a přidává se k němu to, co
       u řádku s číslem rozhoduje: hodnota u PRAVÉ hrany, aby se čísla
       dala srovnat okem. Že se popisek s hodnotou nepřekrývají a že
       hodnota nepřetekla, se měří dál (o dva kroky výš); na 390 px to
       prošlo pro všechny osm dvojic na každé ze tří stránek. */
    pravda(`${W}px ${s}: popisek vlevo, hodnota vpravo na témž řádku`,
      v.vedleSebe === v.dvojic, `vedle sebe ${v.vedleSebe} z ${v.dvojic}`);
    pravda(`${W}px ${s}: a hodnota stojí u pravé hrany tabulky`,
      v.uPravehoKraje === v.dvojic, `u pravé hrany ${v.uPravehoKraje} z ${v.dvojic}`);
    await p.close();
  }
  await ctx.close();
}

await prohlizec.close();
console.log('\nStránka vyřazené nabídky');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Vyřazená nabídka: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
