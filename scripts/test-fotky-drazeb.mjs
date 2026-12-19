/* FOTKY DRAŽEB (OK dražby) — druhý zdroj obrázků na webu
 * =====================================================================
 * Majitel 18. 12. 2026: „u některých inzerátů chybí fotky, i když
 * inzeráty, ze kterých je bereme, je mají."
 *
 * Měl pravdu a bylo to měřitelné: z 3 383 nabídek v datech mělo fotku
 * 3 143 — a všechny byly z Bezrealitek. Zbylých 239 nabídek (ÚZSVM 134,
 * OK dražby 63, Dražby 14, Nabídky státu 13, Farmy 9, Veřejné dražby 6)
 * nemělo ani jednu, a u dražeb to nebylo tím, že by fotky neexistovaly.
 *
 * PROČ TO VYPADALO NA SLEPOU CESTU. `imageSnippets` z API dražby nese
 * jen `id` a `created`, žádnou adresu, a domyšlené tvary
 * (`/portal/image-snippets/<id>`) vracely 404. Adresa se našla až ve
 * ZDROJI stránky dražby — je to aplikace Next.js a tyhle řádky visí
 * uvnitř `<script>`, kam se sonda do té doby nedívala:
 *
 *   "src":"…/api/v1/portal/auctions/31571/images/180241?created=…"
 *   "thumbnail":"…/auctions/31571/images/180241/preview?created=…"
 *
 * Změřeno toutéž sondou: adresa BEZ `?created=` odpoví 200 a
 * `image/jpeg` o 94 485 B — ten parametr je jen proti mezipaměti.
 *
 * CO SE TU HLÍDÁ. Že se adresa skládá na jednom místě a správně, že se
 * přes ni nedá podstrčit cizí odkaz, že druhý zdroj nerozbil první
 * a že hostitele pouští CSP servírovaných stránek — bez toho by
 * prohlížeč fotku zahodil a v konzoli by stálo jen „Refused to load
 * the image", což se na webu nepozná.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOREN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require_ = createRequire(import.meta.url);
const FOTKA = require_(path.join(KOREN, 'js', 'fotka.js'));

let ok = 0, chyb = 0;
const zpravy = [];
function je(popis, vyslo, cekano) {
  const a = JSON.stringify(vyslo), b = JSON.stringify(cekano);
  if (a === b) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}\n      vyšlo:  ${a}\n      čekáno: ${b}`); }
}
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

/* Doslovné hodnoty z měření dražby 31571 (sonda 18. 12. 2026). */
const DRAZBA = 'https://www.okdrazby.cz/drazba/31571';
const CDN = 'https://d1ws838f4e5d65.cloudfront.net/api/v1/portal/auctions/31571/images/';

/* ---- 1) ADRESA SE SKLÁDÁ PŘESNĚ TAK, JAK JI MÁ SÁM ZDROJ ---- */
{
  const d = { fz: 'okd', f: '180241', fs: ['180242', '180243'], url: DRAZBA };
  je('hlavní fotka dražby má změřený tvar adresy', FOTKA.url(d), CDN + '180241');
  je('a galerie nese všechny tři v pořadí',
    FOTKA.urls(d), [CDN + '180241', CDN + '180242', CDN + '180243']);
  /* Číslo dražby se bere z adresy nabídky — žádné druhé místo, kde by
     se dalo rozejít. */
  je('číslo dražby se přečte z adresy', FOTKA.cisloDrazby(DRAZBA), '31571');
  je('cizí adresa číslo nedá', FOTKA.cisloDrazby('https://zlo.example/drazba/31571'), null);
}

/* ---- 2) ÚVODNÍ STRÁNKA ADRESU NABÍDKY NEMÁ — MÁ `fi` ----
   Řez data/mapa.json se maže `url`, takže bez `fi` by na úvodu zůstal
   letecký výřez. Je to táž past, která 8. 11. připravila o fotku všech
   3 277 inzerátů Bezrealitek. */
{
  je('číslo dražby v `fi` stačí i bez adresy',
    FOTKA.url({ fz: 'okd', f: '180241', fi: '31571' }), CDN + '180241');
  je('bez adresy i bez `fi` se adresa nevymýšlí',
    FOTKA.url({ fz: 'okd', f: '180241' }), null);
}

/* ---- 3) PŘES FOTKU SE NEDÁ PODSTRČIT CIZÍ ODKAZ ----
   Číslo snímku jde rovnou do `src`, takže tudy nesmí projít lomítko,
   dotazník ani `javascript:`. */
{
  je('cesta ven se nesloží',
    FOTKA.url({ fz: 'okd', f: '../../zlo.jpg', url: DRAZBA }), null);
  je('dotaz v čísle snímku se nesloží',
    FOTKA.url({ fz: 'okd', f: '180241?x=1', url: DRAZBA }), null);
  je('prázdné číslo snímku se nesloží',
    FOTKA.url({ fz: 'okd', f: '', url: DRAZBA }), null);
  je('a v galerii se cizí tvar jen přeskočí, zbytek zůstane',
    FOTKA.urls({ fz: 'okd', f: '180241', fs: ['../zlo', '180242'], url: DRAZBA }),
    [CDN + '180241', CDN + '180242']);
  pravda('branka na jméno fotky zná oba zdroje',
    FOTKA.platneJmeno('okd', '180241') === true
    && FOTKA.platneJmeno('okd', 'a.jpg') === false
    && FOTKA.platneJmeno(undefined, 'a.jpg') === true
    && FOTKA.platneJmeno(undefined, '180241') === false);
}

/* ---- 4) DRUHÝ ZDROJ NEROZBIL PRVNÍ ----
   Bez `fz` se musí chovat přesně jako dřív: 3 143 nabídek z 3 383 jsou
   Bezrealitky a ty se nesmějí hnout. */
{
  const b = {
    f: '1795630955-fqtafwoihv-kondrac-1.jpg',
    fs: ['1795630955-rijqhovmcw-kondrac-2.jpg'],
    url: 'https://www.bezrealitky.cz/nemovitosti-byty-domy/992722-nabidka-prodej-pozemku',
  };
  const zaklad = 'https://api.bezrealitky.cz/media/cache/record_main/data/images/advert/992k/992722/';
  je('inzerát Bezrealitek se skládá dál stejně',
    FOTKA.urls(b), [zaklad + b.f, zaklad + b.fs[0]]);
  je('číslo snímku bez `fz` se jako fotka Bezrealitek nesloží',
    FOTKA.url({ f: '180241', url: DRAZBA }), null);
}

/* ---- 5) HOSTITELE PUSTÍ CSP SERVÍROVANÝCH STRÁNEK ----
   Měří se hotová stránka, ne zdroj scripts/csp.mjs: teprve ta se
   posílá člověku. */
{
  for (const stranka of ['index.html', 'pozemek.html']) {
    let html = '';
    try { html = readFileSync(path.join(KOREN, stranka), 'utf8'); } catch (e) {}
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html);
    const img = csp ? (/img-src ([^;]*)/.exec(csp[1]) || [])[1] || '' : '';
    pravda(`${stranka}: img-src pouští hostitele fotek dražeb`,
      img.indexOf(FOTKA.OKD_HOSTITEL) > 0, 'img-src: ' + img.slice(0, 240));
    /* A TOTÉŽ PRO ZBYLÉ DVA. Hostitel, který v img-src chybí, se na
       webu nepozná: obrázek se prostě nevykreslí a v konzoli stojí
       „Refused to load the image". */
    pravda(`${stranka}: img-src pouští hostitele fotek z Farmy.cz`,
      img.indexOf(FOTKA.FARMY_HOSTITEL) > 0, 'img-src: ' + img.slice(0, 240));
    pravda(`${stranka}: img-src pouští hostitele náhledů aukcí`,
      img.indexOf(FOTKA.VD_HOSTITEL) > 0, 'img-src: ' + img.slice(0, 240));
    pravda(`${stranka}: img-src pouští hostitele fotek z Exdražeb`,
      img.indexOf(FOTKA.EX_HOSTITEL) > 0, 'img-src: ' + img.slice(0, 240));
  }
}

/* ---- 6) ROBOT FOTKY OPRAVDU UKLÁDÁ ----
   Složit adresu umí modul, ale bez čísel snímků v datech nemá z čeho.
   Čte se zdroj stahovače: spustit ho tady nejde (je to síť), a „vždyť
   to tam je" je přesně ten druh jistoty, kvůli kterému fotka u dražeb
   chyběla od začátku. */
{
  const zdroj = readFileSync(path.join(KOREN, 'scripts', 'fetch-opportunities.mjs'), 'utf8');
  pravda('stahovač dražeb bere `imageSnippets`', /imageSnippets/.test(zdroj));
  pravda('řadí je podle `created`, aby hlavní byla první',
    /imageSnippets[\s\S]{0,400}localeCompare/.test(zdroj));
  pravda('a ukládá `fz`, aby se vědělo, ze kterého zdroje adresa je',
    /fz: 'okd'/.test(zdroj));
  const rezy = readFileSync(path.join(KOREN, 'scripts', 'generate-data-rezy.mjs'), 'utf8');
  pravda('řez pro úvodní stránku drží u dražeb číslo dražby',
    /cisloDrazby/.test(rezy), 'generate-data-rezy.mjs');
}

/* --- TŘETÍ A ČTVRTÝ ZDROJ: FARMY.CZ A VEŘEJNÉ DRAŽBY ------------------
   Po dražbách zbyly bez fotky čtyři zdroje. U dvou se fotky našly
   sondou 19. 12. 2026 a obě adresy jsou ověřené odpovědí serveru, ne
   dohadem:
     Farmy.cz  /pictures/catalog/nabidka_original_184_01.jpg  (200, 76 154 B)
     Veř. dr.  /media/cache/vypis_aukci/A8151/f_6af0….jpg     (200, 34 022 B)
   Hlídá se totéž co u dražeb: tvar adresy, že se číslo bere i z `fi`
   (úvodní stránka `url` nemá), že se přes název souboru nedá podstrčit
   cizí odkaz, a že oba hostitele pouští CSP. */
{
  const FARMY = 'https://www.farmy.cz/nabidka_detail?nab=184';
  const F_CDN = 'https://www.farmy.cz/pictures/catalog/nabidka_original_184_';
  je('hlavní fotka z Farmy.cz má změřený tvar adresy',
    FOTKA.url({ fz: 'fa', f: '01', url: FARMY }), F_CDN + '01.jpg');
  je('a galerie se skládá ze stejného čísla',
    FOTKA.urls({ fz: 'fa', f: '01', fs: ['02', '06'], url: FARMY }),
    [F_CDN + '01.jpg', F_CDN + '02.jpg', F_CDN + '06.jpg']);
  je('číslo nabídky se přečte z adresy', FOTKA.cisloFarmy(FARMY), '184');
  je('cizí adresa číslo nedá', FOTKA.cisloFarmy('https://zlo.example/nabidka_detail?nab=184'), null);
  je('řez bez adresy si vystačí s `fi`',
    FOTKA.url({ fz: 'fa', f: '01', fi: '184' }), F_CDN + '01.jpg');
  je('bez čísla se adresa neskládá', FOTKA.url({ fz: 'fa', f: '01' }), null);
  je('a název souboru se nedá podstrčit',
    FOTKA.url({ fz: 'fa', f: '../zlo', url: FARMY }), null);

  const AUKCE = 'https://www.verejnedrazby.cz/aukce/prodej-neceho-8151/';
  const V_CDN = 'https://www.verejnedrazby.cz/media/cache/vypis_aukci/A8151/';
  je('náhled aukce má změřený tvar adresy',
    FOTKA.url({ fz: 'vd', f: 'f_6af0d1215b09d4.76067406.jpg', url: AUKCE }),
    V_CDN + 'f_6af0d1215b09d4.76067406.jpg');
  je('evidenční číslo se přečte i z krátké adresy',
    FOTKA.cisloAukce('https://www.verejnedrazby.cz/A8151'), '8151');
  je('cizí adresa číslo nedá', FOTKA.cisloAukce('https://zlo.example/A8151'), null);
  je('a cesta se nedá podstrčit',
    FOTKA.url({ fz: 'vd', f: '../../zlo.jpg', url: AUKCE }), null);

  /* STARÉ ZDROJE SE TÍM NESMĚLY ROZEJÍT — galerie se po téhle změně
     skládá jinak (každá adresa znovu, místo ořezu té hlavní). */
  const BR = 'https://www.bezrealitky.cz/x/1015464-nabidka-prodej-bytu-y';
  je('Bezrealitky mají galerii pořád',
    FOTKA.urls({ f: 'a.jpg', fs: ['b.jpg'], url: BR }).length, 2);
  je('a OK dražby taky',
    FOTKA.urls({ fz: 'okd', f: '1', fs: ['2'], url: 'https://www.okdrazby.cz/drazba/9' }).length, 2);
}

/* --- PÁTÝ ZDROJ: EXDRAŽBY, A DOTAZ V ADRESE, KTERÝ NENÍ ZBYTEČNÝ -----
   Stránka dražby na exdrazby.cz hlásí hlavní fotku v `og:image`.
   Rozdíl proti OK dražbám, kde se dotaz v adrese zahazoval: tady je
   nutný. Změřeno sondou 19. 12. 2026 na témž souboru:
     bez dotazu   200, application/json,     327 B  (popis souboru)
     s dotazem    200, image/png,        438 940 B  (fotka)
   Proto je přípona součástí skládané adresy, ne něco, co se uklidí. */
{
  const KLIC = '6b1278dc39e02';
  const CEKANO = 'https://exdrazby.cz/api/file/' + KLIC + '?view=true&size=auction.crop';
  je('fotka z Exdražeb má změřený tvar adresy', FOTKA.url({ fz: 'ex', f: KLIC }), CEKANO);
  pravda('a dotaz v adrese tam zůstává', FOTKA.url({ fz: 'ex', f: KLIC }).includes('view=true'));
  je('klíč souboru se přečte z adresy obrázku', FOTKA.klicSouboru(CEKANO), KLIC);
  je('cizí hostitel klíč nedá',
    FOTKA.klicSouboru('https://zlo.example/api/file/' + KLIC), null);
  je('a klíč se nedá podstrčit', FOTKA.url({ fz: 'ex', f: '../../zlo.jpg' }), null);
  /* Klíč souboru s odkazem na dražbu nijak nesouvisí, takže se z něj
     nic nedopočítává — a nabídka bez klíče fotku nemá. */
  je('bez klíče se adresa neskládá',
    FOTKA.url({ fz: 'ex', url: 'https://exdrazby.cz/drazba/34244' }), null);
}

/* --- A ROBOT TY DVĚ POLE OPRAVDU UKLÁDÁ ------------------------------ */
{
  const zdroj = readFileSync(path.join(KOREN, 'scripts', 'fetch-opportunities.mjs'), 'utf8');
  pravda('stahovač Farmy.cz čte náhledy z detailu, který už má v ruce',
    /nabidka_\(\?:nahled\|original\)_/.test(zdroj));
  pravda('a ukládá `fz` pro Farmy.cz', /fz: 'fa'/.test(zdroj));
  pravda('obecná čtečka nese fotku ze záznamu', /n\.fotka/.test(zdroj));
  pravda('a čí ta fotka je, říká předpis, ne robot',
    /predpis\.fotkaZdroj/.test(zdroj), 'jinak by druhý zdroj dostal cizí předponu');

  const cteni = readFileSync(path.join(KOREN, 'scripts', 'cteni-zdroje.mjs'), 'utf8');
  pravda('fotka se páruje číslem záznamu, ne pořadím na stránce',
    /fotkaPodleCisla/.test(cteni));

  const predpisy = readFileSync(path.join(KOREN, 'scripts', 'predpisy-zdroju.mjs'), 'utf8');
  pravda('předpis Veřejných dražeb ten náhled umí najít',
    /vypis_aukci/.test(predpisy));
  pravda('a říká, ze kterého zdroje je', /fotkaZdroj: 'vd'/.test(predpisy));

  const rezy = readFileSync(path.join(KOREN, 'scripts', 'generate-data-rezy.mjs'), 'utf8');
  pravda('řez pro úvodní stránku drží číslo i u těchhle dvou',
    /cisloFarmy/.test(rezy) && /cisloAukce/.test(rezy), 'generate-data-rezy.mjs');

  /* DOPLNĚNÍ FOTKY U NABÍDEK Z EVIDENCE. Zdroj „Dražby" je otevřená
     data CEVD, ve kterých fotky nejsou vůbec — každý záznam jen
     odkazuje na portál, který dražbu vede. Na dva z nich dosáhneme. */
  pravda('robot umí dojít pro fotku na portál dražby',
    /doplnFotkyPortalu/.test(zdroj));
  pravda('zná OK dražby i Exdražby',
    /PORTALY_S_FOTKOU/.test(zdroj) && /og:image/.test(zdroj));
  pravda('a má strop dotazů, ať z doplňku není druhý sken',
    /OKD_DOPLNENI_STROP/.test(zdroj));
  pravda('fotku doplňuje jen tam, kde žádná není',
    /if \(!o \|\| o\.f\) continue;/.test(zdroj));
}

console.log('\nFotky dražeb (OK dražby)');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb`);
if (chyb) process.exit(1);
