/* PŘESNOST BODU NA MAPĚ — co web smí tvrdit o poloze nabídky
 * =====================================================================
 * Majitel 19. 12. 2026, se snímkem stránky bytu: „na mapě vyznačený bod
 * nesedí na místo, kde je nemovitost, ale je trochu vedle."
 *
 * Měl pravdu a příčiny byly dvě.
 *
 * 1) JAKO MÍSTO NABÍDKY STÁLA ULICE. Adresa bytu z Bezrealitek má tvar
 *    „Nerudova, Rýmařov - …" a rozbor poznával ulici jen podle
 *    správního obvodu v adrese inzerátu (`-so-pou-`), což je tvar
 *    POZEMKU. U bytů, domů, garáží a nebytových prostor se tedy
 *    nepoznalo nic a geokodéru se poslala samotná „Nerudova" — a těch
 *    jsou v republice stovky. Naměřeno na datech z 19. 12.: takových
 *    nabídek bylo přes čtyři sta, nabídka z Rýmařova (okres Bruntál)
 *    seděla u Prahy a měla i okres Praha. Hlídá
 *    scripts/test-misto-inzeratu.mjs.
 *
 * 2) MAPA PŘIBLIŽOVALA PODLE VÝMĚRY, NE PODLE PŘESNOSTI BODU. Byt
 *    o 110 m² má stranu deset metrů, takže stránka šla na zoom 18
 *    a měřítko deseti metrů — nad bodem, který není zaměřený, ale
 *    dopočítaný z adresy. Na takovém přiblížení je vedle vždycky.
 *
 * Tahle zkouška hlídá druhou část: že se web k dopočítanému bodu chová
 * jako k dopočítanému. Nepotřebuje síť ani prohlížeč.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOREN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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

/* js/snimek.js je psaný pro prohlížeč (zapisuje se do `window`), takže
   se tu spustí s podvrženým globálem — stejně, jako to dělá stránka. */
const okno = {};
new Function('window', readFileSync(path.join(KOREN, 'js', 'snimek.js'), 'utf8'))(okno);
const SNIMEK = okno.PK_SNIMEK;
pravda('modul snímku se načte i mimo prohlížeč', !!(SNIMEK && SNIMEK.priblizeni));

/* ---- 1) STROP PŘIBLÍŽENÍ PODLE PŘESNOSTI ---- */
{
  const byt = { lat: 50.0755, lng: 14.4378, area: 110 };
  je('zaměřený bod se přibližuje podle výměry jako dřív',
    SNIMEK.priblizeni(byt, 640, 420), 18);
  je('bod na ulici dál než na zoom 16 nejde',
    SNIMEK.priblizeni({ ...byt, pz: 'u' }, 640, 420), 16);
  je('bod ve středu obce dál než na zoom 15 nejde',
    SNIMEK.priblizeni({ ...byt, pz: 'o' }, 640, 420), 15);

  /* Strop je STROP, ne nastavení: pozemek, který se musí oddálit víc,
     se oddálí dál i s ním. Čtyři kilometry čtvereční mají stranu
     2 000 m a nevejdou se ani na zoom 14, takže vyjde spodní mez 13 —
     s dopočítaným bodem i bez něj. */
  const pole = { lat: 49.5, lng: 15.5, area: 4000000 };
  je('velký pozemek se oddálí podle výměry, strop mu nepřekáží',
    [SNIMEK.priblizeni(pole, 640, 420), SNIMEK.priblizeni({ ...pole, pz: 'o' }, 640, 420)],
    [13, 13]);
  /* A naopak: devět hektarů (strana 300 m) se bez `pz` vejde na 16,
     se středem obce ale ne — tam strop zabere, a tak to má být. */
  const devetHa = { lat: 49.5, lng: 15.5, area: 90000 };
  je('středně velký pozemek strop oddálí o stupeň',
    [SNIMEK.priblizeni(devetHa, 640, 420), SNIMEK.priblizeni({ ...devetHa, pz: 'o' }, 640, 420)],
    [16, 15]);

  /* Nabídka bez výměry: dřív z toho padlo rovnou 16. S dopočítaným
     bodem to musí ctít týž strop, jinak by zrovna nejméně jisté
     nabídky byly nejvíc přiblížené. */
  je('nabídka bez výměry a se středem obce taky nejde přes strop',
    SNIMEK.priblizeni({ lat: 50.0755, lng: 14.4378, pz: 'o' }, 640, 420), 15);
  je('a bez výměry se zaměřeným bodem zůstává 16',
    SNIMEK.priblizeni({ lat: 50.0755, lng: 14.4378 }, 640, 420), 16);
}

/* ---- 2) STRÁNKA NABÍDKY TO ŘEKNE I SLOVEM A TVAREM ----
   Kolo nejistoty a věta pod mapou. Čte se zdroj: vykreslit tohle
   v Node nejde (je to Leaflet), a „vždyť je to tam" je přesně ten druh
   jistoty, kvůli které se zoom osmnáct kreslil nad středem obce. */
{
  const pz = readFileSync(path.join(KOREN, 'js', 'pozemek.js'), 'utf8');
  pravda('kolem špendlíku se kreslí kolo nejistoty', /L\.circle\(/.test(pz));
  pravda('a jen u bodu, který dopočítal robot', /PRESNOST_METRY\[d\.pz\]/.test(pz));
  pravda('přerušovanou čarou, ne plným kruhem', /dashArray/.test(pz));
  pravda('pod mapou stojí, odkud bod je', /PRESNOST_TEXT\[d\.pz\]/.test(pz));
  for (const klic of ['u', 'o']) {
    pravda(`a pro „${klic}" je ta věta napsaná`,
      new RegExp(klic + ":\\s*'[^']{40,}'").test(pz));
  }
  /* KOLO JEN TAM, KDE SE VEJDE DO MAPY. Napoprvé bylo u obou
     přesností a u obce mělo 900 m, tedy 1,8 km napříč; aby bylo
     vidět, mapa se na ně oddalovala, a tím se 2 059 stránek ze 3 361
     otevíralo v měřítku 1 km. Majitel to nahlásil obratem jako „mapa
     blbne" — poctivost, kterou nejde použít, je jen horší mapa.
     U obce to říká věta pod mapou; kolo zůstává u bodu na ulici,
     kde se do mapy vejde. A mapa se kvůli kolu nikam neposouvá. */
  pravda('kolo je jen u bodu na ulici', /PRESNOST_METRY = \{ u: 180 \};/.test(pz));
  pravda('u obce se žádné nekreslí', !/o:\s*900/.test(pz));
  pravda('a mapa se kvůli kolu neoddaluje',
    !/getBoundsZoom/.test(pz), 'výřez stránky si kolo neurčuje');

  /* A NESMÍ SE PSÁT TAM, KDE JE BOD ZAMĚŘENÝ: u dražeb a ÚZSVM by to
     lhalo opačným směrem. Zařídí to prostý výběr z tabulky — klíč
     `undefined` v ní není. */
  pravda('u nabídky bez `pz` se nepíše nic',
    !/PRESNOST_TEXT\[[^\]]*\]\s*\|\|/.test(pz), 'výchozí hodnota by větu nasadila všem');
}

/* ---- 3) ROBOT TO POLE OPRAVDU UKLÁDÁ ---- */
{
  const r = readFileSync(path.join(KOREN, 'scripts', 'fetch-opportunities.mjs'), 'utf8');
  pravda('robot zkouší posunout bod na uvedenou ulici', /async function geocodeUlice\(/.test(r));
  pravda('a ulici bere jen v témž okrese, jinak by bod zhoršil',
    /okresPodleHranice\(coord\[0\], coord\[1\]\) !== a\.okres/.test(r));
  pravda('do nabídky se zapíše, jak přesná poloha je', /pz: a\.pz === 'u' \? 'u' : 'o'/.test(r));
  const pole = JSON.parse(readFileSync(path.join(KOREN, 'data', 'pole.json'), 'utf8'));
  pravda('a je to popsané pro každého, kdo si data vezme',
    !!(pole.pole && pole.pole.pz && pole.pole.pz.popis.length > 80));
}

console.log('\nPřesnost bodu na mapě');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb`);
if (chyb) process.exit(1);
