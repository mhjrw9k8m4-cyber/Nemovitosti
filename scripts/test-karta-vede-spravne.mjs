/* Test: klepnutí na kartu otevře TU nabídku, ne její dvojče.
   ==================================================================
   Spuštění: PW_CHROMIUM=… node scripts/test-karta-vede-spravne.mjs

   PROČ. V datech chybí u 86 % nabídek parcelní číslo a souřadnice se
   zaokrouhlují na tři desetinná místa, takže několik RŮZNÝCH pozemků
   má shodný klíč — dnes 26 klíčů na 59 nabídek. Odkaz z výpisu proto
   nese rozlišovače: `v` (výměra) a `c` (cena).

   `v` tam byla, `c` ne. Změřeno v prohlížeči: v Stínavě jsou dva
   lesní pozemky po 7 994 m² za 260 000 a 270 000 Kč, a klepnutí na
   kartu za 270 000 otevřelo stránku s 260 000 — a tlačítko „Inzerát"
   na ní vedlo na inzerát toho DRUHÉHO pozemku. findTarget()
   v js/pozemek.js přitom `c` umí odjakživa, jen mu ho nikdo neposílal.

   Tahle zkouška nepočítá klíče v datech — projde SKUTEČNÉ kolizní
   skupiny a u každé nabídky zvlášť otevře adresu, jakou web vyrábí,
   a porovná cenu i výměru na stránce s tím, na co se klepalo. Kolize
   je přitom vlastnost dat, která se mění: kdyby zmizely, zkouška to
   řekne, místo aby prošla naprázdno.
   ================================================================== */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
/* ČEKÁ SE NA PŘEKRESLENÍ VÝPISU, ne na hodinky — viz
   scripts/zkouska-pripraveno.mjs (vykresleniPo). */
import { vykresleniPo } from './zkouska-pripraveno.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const K = req(path.join(ROOT, 'js', 'klic.js')).PKKlic;
const PKC = req(path.join(ROOT, 'js', 'cisteni.js'));
const PKH = req(path.join(ROOT, 'js', 'hlidani-logika.js'));

let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Karta vede na svůj pozemek', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* ---- kolizní skupiny ze skutečných dat ---- */
const data = JSON.parse(readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8'));
const vse = PKH.bezDuplicit(PKC.pozemky((data.opportunities || data).slice()));
const skupiny = (() => {
  const m = new Map();
  for (const d of vse) { const k = K.pkey(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); }
  return [...m.values()].filter((v) => v.length > 1);
})();
pravda(`v datech je ${skupiny.length} skupin nabídek se shodným klíčem`, skupiny.length > 0,
  'kolize zmizely — tahle zkouška by měřila naprázdno a musí se přepsat, ne smazat');
/* Ty nejzrádnější jsou skupiny, které se NELIŠÍ výměrou: tam rozhoduje
   jedině cena, a právě na nich chyběl rozlišovač `c`. */
const jenCena = skupiny.filter((v) => new Set(v.map((d) => Math.round(d.area || 0))).size === 1);
/* KDYŽ TAKOVÁ SKUPINA V DATECH ZROVNA NENÍ, NENÍ TO VADA WEBU.
   22. 12. jich bylo 0 ze 180 kolizních skupin a zkouška z toho udělala
   chybu — přitom to je údaj o datech: dvě nabídky se shodným klíčem
   a shodnou výměrou prostě dneska na webu nejsou. Klepnutí se proto
   nevynechá (to by zkouška přestala měřit, co tvrdí): vezme se
   NEJTĚŽŠÍ skutečná skupina, kterou data mají — ta s nejmenším
   rozdílem výměr — a řekne se, že se měří na ní. */
const rozptylVymer = (v) => Math.max(...v.map((d) => Math.round(d.area || 0)))
  - Math.min(...v.map((d) => Math.round(d.area || 0)));
const naKlepnuti = jenCena.length ? jenCena
  : skupiny.slice().sort((x, y) => rozptylVymer(x) - rozptylVymer(y));
console.log(`  · skupin bez rozdílu výměry: ${jenCena.length}`
  + (jenCena.length ? '' : ', klepe se tedy na nejtěžší, co data mají'
    + ` (rozdíl výměr ${naKlepnuti.length ? rozptylVymer(naKlepnuti[0]) : 0} m²)`));
// PŘEDPOKLAD: bez kolizní skupiny by se chybějící rozlišovač nepoznal vůbec
pravda('je na čem to prokládat — kolizní skupina v datech je',
  naKlepnuti.length > 0, 'ani jedna dvojice se shodným klíčem')

/* Adresa se skládá PŘESNĚ tak, jak ji vyrábí js/main.js (gotoInzerat).
   Kdyby se tu psala po svém, zkouška by prověřovala samu sebe. */
const zdrojMapy = readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
pravda('js/main.js posílá do adresy výměru i cenu',
  /&v=' \+ Math\.round\(d\.area\)/.test(zdrojMapy) && /&c=' \+ Math\.round\(d\.price\)/.test(zdrojMapy),
  'gotoInzerat() neposílá „v" a „c" — stránka pak otevře první z dvojice');
const adresa = (d) => `pozemek.html?p=${encodeURIComponent(K.pkey(d))}`
  + `&ll=${d.lat},${d.lng}`
  + (isFinite(d.area) ? `&v=${Math.round(d.area)}` : '')
  + (isFinite(d.price) ? `&c=${Math.round(d.price)}` : '');

const kde = process.env.PW_CHROMIUM || '';
const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
/* serviceWorkers: 'block' — jinak stránku obsluhuje uložená kopie. */
const ctx = await prohlizec.newContext({ bypassCSP: true,  viewport: { width: 390, height: 844 },
  isMobile: true, hasTouch: true, locale: 'cs-CZ', serviceWorkers: 'block' });
await ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') ? r.continue() : r.abort();
});

async function otevri(d) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/${adresa(d)}`, { waitUntil: 'load' });
  await page.waitForSelector('.pz-price .pv', { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(() => {
    const cis = (t) => Number(String(t || '').replace(/[^\d]/g, ''));
    let vym = 0;
    for (const e of document.querySelectorAll('.pz-klic')) {
      /* `span:not(.pz-klic-ic)` — ten druhý span v dlaždici je ozdobná značka. */
      if (((e.querySelector('span:not(.pz-klic-ic)') || {}).textContent || '').trim() !== 'Výměra') continue;
      vym = cis((e.querySelector('b') || {}).textContent); break;
    }
    /* Hlavní tlačítko na zdroj je <a class="pz-btn primary" target="_blank">.
       Nejdřív jsem ho hledal podle textu rovného „Inzerát" — a nenašel
       nic, protože za popiskem je ještě značka „odkaz mimo web". */
    const a = document.querySelector('a.pz-btn.primary[target="_blank"]');
    const h1 = document.querySelector('h1.pz-place');
    const kde = document.querySelector('.pz-okres');
    return { cena: cis((document.querySelector('.pz-price .pv') || {}).textContent), vymera: vym,
      odkaz: a ? a.getAttribute('href') : null, popisek: a ? (a.textContent || '').trim() : null,
      h1: h1 ? (h1.textContent || '').trim() : '', kde: kde ? (kde.textContent || '').trim() : '' };
  });
  await page.close();
  return r;
}

/* Zkouší se KAŽDÁ nabídka z každé kolizní skupiny — i ta, která by se
   vybrala jako první, protože na té se vada nepozná. */
let zkouseno = 0;
for (const skupina of skupiny.slice(0, 8)) {
  for (const d of skupina) {
    const r = await otevri(d);
    zkouseno++;
    const jm = `${d.place}, ${Math.round(d.area)} m², ${Math.round(d.price)} Kč`;
    pravda(`${jm}: stránka ukazuje tutéž cenu`, r.cena === Math.round(d.price),
      `stránka ukazuje ${r.cena} Kč`);
    pravda(`${jm}: a tutéž výměru`, r.vymera === Math.round(d.area),
      `stránka ukazuje ${r.vymera} m²`);
    /* NADPIS MUSÍ ŘÍKAT, CO SE PRODÁVÁ (27. 12. 2026).
       Nabídka bez předem sestavené stránky se otevírá dynamicky a jako
       nadpis tam zbývala OBEC: nad dražbou bytu v Mostě stálo
       „tř. Budovatelů", ačkoli karta, ze které se kleplo, nese
       „Dražba bytu · 76 m²". Karta a stránka za ní mají mluvit stejně. */
    pravda(`${jm}: nadpis říká, co se prodává, ne jen kde to je`,
      !!r.h1 && r.h1 !== d.place,
      `nadpis zní „${r.h1}", obec je „${d.place}"`);
    /* A obec se tím nesmí ztratit — jen se přesouvá o řádek níž. */
    pravda(`${jm}: a obec zůstala na stránce`,
      (r.h1 + ' ' + r.kde).indexOf(d.place) >= 0,
      `nadpis „${r.h1}", řádek místa „${r.kde}"`);
    /* A to hlavní, co člověk opravdu zmáčkne: odkaz na zdroj. */
    if (d.url) {
      pravda(`${jm}: tlačítko „${r.popisek}" vede na JEHO inzerát`, r.odkaz === d.url,
        `vede na ${String(r.odkaz).slice(-40)}, má na ${String(d.url).slice(-40)}`);
    }
  }
}
pravda(`prošlo se ${zkouseno} nabídek z kolizních skupin`, zkouseno >= 10,
  'zkoušelo se jen ' + zkouseno);

/* ---- A NAKONEC SKUTEČNÉ KLEPNUTÍ ----
   Všechno výš si adresu skládá samo, takže to prověřuje findTarget(),
   ne kartu. Při sabotáži (karta přestane posílat cenu) proto spadla
   jen kontrola čtená ze zdroje js/main.js a chování zůstalo zelené.
   Tohle tedy otevře mapu, vyhledá obec, najde ve výpisu kartu s tou
   cenou, KLEPNE na ni a podívá se, kde skončila. Je to dražší a dělá
   se jen u skupin, které se liší pouze cenou — právě tam vada byla. */
/* A KLEPE SE TAM, KDE JE NA KARTU VIDĚT. Výpis vykreslí jen první
   dávku karet, takže ve velkém městě může hledaná nabídka zůstat za
   obzorem: 23. 12. padla kontrola s „karet 24, hledaná nenalezena",
   protože první kolizí skupina ležela v Praze. Která skupina vyjde
   první, přitom rozhodují data. Skupiny se proto seřadí podle toho,
   kolik nabídek je v té obci — od nejmenší — a měří se na té první.
   Měří se táž věc, jen tam, kde je na ni vidět. */
const vObci = new Map();
for (const d of vse) {
  const k = String(d.place || '');
  vObci.set(k, (vObci.get(k) || 0) + 1);
}
const kolikVObci = (sk) => vObci.get(String((sk[0] || {}).place || '')) || 0;
const poradi = naKlepnuti.slice().sort((x, y) => kolikVObci(x) - kolikVObci(y));
for (const skupina of poradi.slice(0, 1)) {
  /* Ta dražší z dvojice: na té první v pořadí se vada nepozná. */
  const cil = skupina.slice().sort((a, b) => b.price - a.price)[0];
  const page = await ctx.newPage();
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => {
    const e = document.getElementById('map-count');
    return e && /\d/.test(e.textContent);
  }, { timeout: 25000 }).catch(() => {});
  await vykresleniPo(page, () => page.evaluate((obec) => {
    const i = document.getElementById('map-search');
    if (i) { i.value = obec; i.dispatchEvent(new Event('input', { bubbles: true })); }
  }, cil.place));
  /* HLEDÁ SE PODLE ADRESY KARTY, NE PODLE CENY V TEXTU.
     Praha má 625 nabídek a víc z nich stojí totéž, takže „karta s touhle
     cenou" není tá nabídka: 23. 12. se tak otevřel byt v jiné ulici za
     stejných 5 990 000 Kč a kontrola to četla jako vadu webu. Karta nese
     cíl v odkazu (`c=` cena, `v=` výměra), a to už tu nabídku určuje
     — právě tyhle dva rozlišovače zkouška hlídá. */
  const najdi = () => page.evaluate((hledam) => {
    const karty = [...document.querySelectorAll('#opp-list > li')].filter((li) => li.querySelector('.opp-body'));
    const i = karty.findIndex((li) => {
      const a = li.querySelector('a[href*="pozemek.html"]');
      const h = a ? String(a.getAttribute('href') || '') : '';
      return h.indexOf('c=' + hledam.cena) >= 0 && h.indexOf('v=' + hledam.vymera) >= 0;
    });
    const kde = document.querySelector('.ops-kde');
    return { i, karet: karty.length, strana: kde ? kde.textContent.replace(/\s+/g, ' ').trim() : '' };
  }, { cena: String(Math.round(cil.price)), vymera: String(Math.round(cil.area || 0)) });
  /* A KDYŽ JE KARTA AŽ NA DALŠÍ STRANĚ, DOLISTUJE SE K NÍ.
     Výpis má strany po 24 kartách, takže ve velkém městě hledaná
     nabídka na první straně být nemusí: 23. 12. padla kontrola s „karet
     24, hledaná nenalezena", protože jediná skupina bez rozdílu výměry
     leží v Praze (625 nabídek v obci) — a člověk by si prostě přelistoval.
     Měří se dál totéž: klepnutí na kartu a kam vede. */
  let nasel = await najdi();
  for (let kolo = 0; kolo < 30 && nasel.i < 0; kolo++) {
    const sel = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.ops-btn')].filter((x) => x.getAttribute('data-krok') === '1' && !x.disabled)[0];
      if (!b) return false;
      b.click();
      return true;
    });
    if (!sel) break;
    await page.waitForTimeout(260);
    nasel = await najdi();
  }
  pravda(`ve výpisu se po vyhledání „${cil.place}" našla karta za ${Math.round(cil.price)} Kč`,
    nasel.i >= 0, `karet ${nasel.karet}, ${nasel.strana || 'bez stran'} — hledaná nenalezena ani po přelistování`);
  if (nasel.i >= 0) {
    await page.evaluate((i) => {
      const karty = [...document.querySelectorAll('#opp-list > li')].filter((li) => li.querySelector('.opp-body'));
      karty[i].click();
    }, nasel.i);
    await page.waitForURL(/pozemek/, { timeout: 15000 }).catch(() => {});
    await page.waitForSelector('.pz-price .pv', { timeout: 15000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const a = document.querySelector('a.pz-btn.primary[target="_blank"]');
      return { cena: Number(String((document.querySelector('.pz-price .pv') || {}).textContent || '').replace(/[^\d]/g, '')),
        odkaz: a ? a.getAttribute('href') : null, adresa: location.search };
    });
    pravda(`a KLEPNUTÍ na ni otevřelo stránku s ${Math.round(cil.price)} Kč`,
      r.cena === Math.round(cil.price),
      `otevřelo se ${r.cena} Kč — karta vede na dvojče (adresa: ${r.adresa})`);
    if (cil.url) {
      pravda('a tlačítko na zdroj vede na inzerát té nabídky', r.odkaz === cil.url,
        `vede na ${String(r.odkaz).slice(-40)}`);
    }
  }
  await page.close();
}

await ctx.close();
await prohlizec.close();

console.log('\nKarta vede na svůj pozemek: ' + (ok + chyb) + ' kontrol');
console.log(zpravy.join('\n'));
if (chyb) { console.error(`\n::error::Karta vede na svůj pozemek: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
console.log('\nVšechny prošly.\n');
process.exit(0);
