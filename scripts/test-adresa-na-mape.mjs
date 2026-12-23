// Zkouška: stojí nabídka tam, kde podle své adresy stát má?
//
// Spuštění: node scripts/test-adresa-na-mape.mjs   (nepotřebuje prohlížeč)
//
// ODKUD SE VZALA. Majitel 23. 12. poslal snímek stránky bytu: špendlík
// na střeše průmyslové haly v Horních Počernicích, inzerát z Vinohrad.
// „Adresy nesedí." Příčina byla v robotovi — bod na ulici, který si
// krok 1b dohledal, přepsal pozdější průchod středem obce s rozptylem,
// a štítek „bod na uvedené ulici" (pz:'u') u nabídky zůstal. Z 1 040
// nabídek s tím štítkem jich na své ulici stálo 19. Nikdo si toho
// nevšiml, protože to žádné pravidlo neměřilo.
//
// CO SE TEDY MĚŘÍ. Tři věci, každá na ostrých datech:
//   1. Nabídka, která uvádí ulici a ta ulice je v paměti geokodéru,
//      stojí na ní (do 250 m — rozptyl proti překryvu špendlíků).
//   2. Štítek přesnosti nelže: pz:'u' znamená bod na ulici, pz:'o'
//      střed obce. Štítek, který tvrdí ulici a stojí jinde, je horší
//      než žádný — web podle něj přibližuje mapu.
//   3. Bod leží v okrese, který nabídka uvádí. (Hranice okresů, ne
//      kruh kolem středu; tutéž odpověď dává robot i test-okres-poloha.)
//
// CO TAHLE ZKOUŠKA NEHLÍDÁ. Jestli je bod na SPRÁVNÉM MÍSTĚ TÉ ULICE —
// číslo popisné data nenesou a geokodér by na to musel dostat dotaz za
// dotazem. Ulice je řádově desítky metrů, obec kilometry; tenhle rozdíl
// zkouška uhlídá, přesnost na dům ne. A nehlídá ani to, že geokodér
// trefil tu správnou ulici: na to by byl potřeba dotaz ven.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { maHranice, kmVenZOkresu } from './okres-podle-gps.mjs';
import { rozborPoloh, klicUlice, metru, MEZ_ULICE_M, MEZ_OKRES_KM } from './poloha-adresy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push('  ✕ ' + popis + (proc ? '\n      ' + proc : '')); }
}

const data = JSON.parse(readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8'));
const nabidky = data.opportunities || data;
const cache = JSON.parse(readFileSync(path.join(ROOT, 'data', 'geocode-cache.json'), 'utf8'));

/* --- 1. Nabídka s adresou stojí na své ulici ------------------------- */
const r = rozborPoloh(nabidky, cache);
/* Pojistka proti měření prázdna: kdyby nabídky přestaly nést ulici,
   kontrola níž by prošla s nulou porovnání a nikdo by si toho nevšiml. */
pravda(`je na čem měřit — nabídek s ulicí v paměti je ${r.sedi + r.opravy.length}`,
  r.sedi + r.opravy.length >= 100,
  'míň než sto — na tolika se o poloze nedá tvrdit nic');
pravda(`každá nabídka s uvedenou ulicí stojí na ní (${r.sedi} z ${r.sedi + r.opravy.length})`,
  r.opravy.length === 0,
  `${r.opravy.length} stojí jinde, nejdál: `
  + r.opravy.slice().sort((a, b) => b.metru - a.metru).slice(0, 3)
    .map((x) => `${x.o.ul}, ${x.o.place} o ${(x.metru / 1000).toFixed(1)} km`).join(', ')
  + ' — spusťte node scripts/poloha-adresy.mjs --zapsat');
zpravy.push(`  · bez ulice ${r.bezUlice}, ulici geokodér nezná ${r.neznama},`
  + ` bod z paměti mimo okres ${r.mimoOkres}`);

/* --- 2. Štítek přesnosti nelže --------------------------------------- */
let uJinde = 0, uBezUlice = 0, naUlici = 0, naObci = 0, bezStitku = 0;
const uJindePriklady = [];
for (const o of nabidky) {
  if (typeof o.lat !== 'number') continue;
  if (o.pz === 'u') naUlici++;
  else if (o.pz === 'o') naObci++;
  else { bezStitku++; continue; }
  if (o.pz !== 'u') continue;
  if (!o.ul) { uBezUlice++; continue; }
  const bod = cache[klicUlice(o.ul, o.place)];
  if (!Array.isArray(bod)) continue;
  if (metru(o.lat, o.lng, bod[0], bod[1]) > MEZ_ULICE_M) {
    uJinde++;
    if (uJindePriklady.length < 3) uJindePriklady.push(`${o.ul}, ${o.place}`);
  }
}
pravda(`štítek „bod na ulici" nikde nelže (${naUlici} nabídek ho nese)`,
  uJinde === 0 && uBezUlice === 0,
  `mimo svou ulici ${uJinde} (${uJindePriklady.join(', ')}), bez ulice v datech ${uBezUlice}`);
zpravy.push(`  · přesnost: na ulici ${naUlici}, střed obce ${naObci}, bez štítku ${bezStitku}`);

/* --- 3. Bod leží v okrese, který nabídka uvádí ----------------------- */
if (!maHranice()) {
  zpravy.push('  · hranice okresů nejsou po ruce — třetí část se přeskočila');
} else {
  /* Měří se MEZ_OKRES_KM, ne „uvnitř nebo venku". Hrubé polygony
     okresů hranici přesně nekopírují a vesnice na ní opravdu sedí
     (Koberovy přečnívají o 80 m). Kilometr je dvanáctkrát víc než
     ten přesah a zároveň málo na to, aby prošel byt z jiného města. */
  let mimo = 0, merenych = 0;
  const priklady = [];
  for (const o of nabidky) {
    if (typeof o.lat !== 'number' || !o.okres) continue;
    const ven = kmVenZOkresu(o.lat, o.lng, o.okres);
    if (ven == null) continue;
    merenych++;
    if (ven > MEZ_OKRES_KM) {
      mimo++;
      if (priklady.length < 3) priklady.push(`${o.place} (${o.okres}) o ${ven.toFixed(1)} km`);
    }
  }
  pravda(`žádný bod nepřečnívá z okresu nabídky víc než ${MEZ_OKRES_KM} km (${merenych} měřených)`,
    mimo === 0, `${mimo} dál: ${priklady.join(' | ')}`
    + ' — spusťte node scripts/poloha-adresy.mjs --zapsat');
}

/* NA JEDNOM KLÍČI NEJVÝŠ DVĚ. Klíč zaokrouhluje souřadnice na tři
   desetinná místa, tedy na zhruba sto metrů, a šest bytů z jedné ulice
   se do toho políčka vejde. Generátor umí z jednoho klíče udělat dvě
   stránky, ne šest — třetí byt pak na své stránce ukazoval výměru
   souseda. Dvojice jsou tedy v pořádku, třetice už ne. Rozestup dělá
   poloha-adresy.mjs; tohle hlídá, že se to stalo. */
{
  const kl = (x) => [x.place || '', x.parcel || '', x.okres || '',
    x.lat.toFixed(3), x.lng.toFixed(3)].join('|');
  const kolik = new Map();
  for (const o of nabidky) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
    const k = kl(o);
    kolik.set(k, (kolik.get(k) || 0) + 1);
  }
  const prelidnene = [...kolik.entries()].filter(([, n]) => n > 2)
    .sort((x, y) => y[1] - x[1]);
  pravda(`na žádném klíči nesedí víc než dvě nabídky (${kolik.size} klíčů)`,
    prelidnene.length === 0,
    `${prelidnene.length} klíčů přelidněných, nejhorší`
    + ` ${prelidnene[0] ? prelidnene[0][1] + '× ' + prelidnene[0][0] : ''}`
    + ' — spusťte node scripts/poloha-adresy.mjs --zapsat');
}

console.log('\nAdresa na mapě — stojí nabídka tam, kde má?');
console.log(zpravy.join('\n'));
console.log('\n' + ok + ' v pořádku, ' + chyb + ' chyb\n');
if (chyb) {
  console.log('::error::Adresa na mapě: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
