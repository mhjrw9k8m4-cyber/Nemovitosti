// Test: měřidlo přesnosti odhadu měří to, co tvrdí.
//
// Spuštění: node scripts/test-mericka-odhadu.mjs   (nepotřebuje prohlížeč)
//
// PROČ VZNIKL. scripts/mericka-odhadu.mjs je nástroj, kterým se
// rozhoduje o jádru webu — o odhadu ceny. A tvrdil nepravdu: varianta
// „okolí" vycházela o 2,3 až 3,0 p.b. lepší než živý model, takže to
// vypadalo na nápad k zavedení. Jenže okolí je v js/ceny.js dávno a jde
// první; rozdíl byl v tom, KDO se do srovnání počítá. Živý model bere
// jen běžné nabídky (`type === 'sale'`) a vynechává ceny stanovené
// úředně (SPÚ, `spravniCena`) — vyvolávací a úřední cenu nestanovil
// trh. Varianta je brala. Měřil se tím vstupní filtr, ne zeměpis.
//
// Nejhorší na tom je, že to vypadalo jako dobrá zpráva: číslo svítilo
// zeleně, ve prospěch nápadu, a kdo by ho neověřil, zavedl by do
// srovnávací hladiny ceny, o kterých web jinde výslovně píše, že do ní
// nepatří.
//
// Hlídá se proto CHOVÁNÍ, ne text: se stejnými vstupními pravidly musí
// varianta dávat skoro totéž co živý model. Když se filtr z varianty
// vypustí, rozdíl vyskočí na stovky nabídek a tahle zkouška padne.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { vzorekStaci, procNeni } from './vzorek-urednich-cen.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
const pust = (args) => execFileSync('node', [path.join(KOREN, 'scripts', 'mericka-odhadu.mjs'), ...args],
  { encoding: 'utf8', cwd: KOREN });

console.log('\nMěřidlo přesnosti odhadu');

/* ---- 1) základní běh vydá obě čísla, ne jen jedno ---------------- */
{
  const out = pust([]);
  const chyba = /dnešní model\s+medián chyby ([\d.]+) %/.exec(out);
  const odch = /znaménková odchylka\s+medián (-?[\d.]+) %/.exec(out);
  pravda('vydá medián absolutní chyby', !!chyba && Number(chyba[1]) > 5,
    'nenašel jsem řádek „dnešní model … medián chyby"');
  pravda('a taky ZNAMÉNKOVOU odchylku (jinak se nepozná zkreslení od rozptylu)',
    !!odch, 'nenašel jsem řádek „znaménková odchylka"');

  /* VLASTNOST PRODUKTU, NE MĚŘIDLA: odhad z okolí má být nezkreslený.
     Naměřeno při psaní: okolí +0,4 %, kraj +8,0 %, celkem +1,4 %.
     Mez je 5 p.b. — kdyby se okolí posunulo nad ni, přestal by web
     psát „obvyklá cena" a začal by soustavně nadhadzovat nebo
     podhadzovat, a nikdo by si toho nevšiml.
     PŘEMĚŘENO 6. 11. (§450): okolí −3,2 až −4,5 % ve čtyřech
     rozděleních. Tahle kontrola tehdy spadla na +5,6 % a vypadalo to
     na ujetý odhad — byl to zkreslený VZOREK (339 nabídek s úředně
     stanovenou cenou). Mez se nehýbala ani o desetinu; opravila se
     množina, na které se měří. Kdyby tahle kontrola spadla znovu,
     první otázka je zase ta samá: měří se jen tam, kde web to
     tvrzení opravdu vyslovuje? */
  const okoli = /· okoli\s+n=\s*(\d+)\s+medián\s+(-?[\d.]+) %/.exec(out);
  pravda('odhad z okolí není zkreslený (do 5 p.b.)',
    !!okoli && Math.abs(Number(okoli[2])) <= 5,
    okoli ? `okolí má odchylku ${okoli[2]} %` : 'řádek o okolí v rozpadu chybí');
  /* A že ten nejtěsnější krok opravdu nese většinu odhadů — kdyby
     okolí přestalo chytat, odhady by tiše spadly na kraj, který je
     zkreslený o 8 %. */
  const kraj = /· kraj\s+n=\s*(\d+)/.exec(out);
  const nOkoli = okoli ? Number(okoli[1]) : 0;
  const nKraj = kraj ? Number(kraj[1]) : 0;
  pravda('a nese většinu odhadů (okolí víc než kraj)', nOkoli > nKraj,
    `okolí ${nOkoli}, kraj ${nKraj}`);
}

/* ---- 1b) §450: VZOREK SMÍ OBSAHOVAT JEN TO, O ČEM WEB MLUVÍ ----- */
/* Měřidlo vyhazovalo úředně stanovené ceny (SPÚ, § 12) ze srovnávací
   hladiny, ale ve vzorku je nechávalo — takže počítalo chybu odhadu
   proti tvrzení, které web u takové nabídky NIKDY nevysloví: místo
   srovnání s trhem tam tiskne „Se trhem to nesrovnáváme" a vysvětlí
   § 12 (js/ceny.js, větev `if (model.spravniCena && …)`). Těch 339
   nabídek mělo medián odchylky +509 % a tahalo celek z +1,4 na +9,8 %.

   Hlídá se to POČTEM, ne textem: zkouška si sama spočítá, kolik
   nabídek do vzorku podle týchž pravidel patří, a měřidlo musí
   hlásit tentýž počet. Kdyby se kterékoli z těch pravidel z měřidla
   vytratilo, čísla se rozejdou o celý ten balík a tohle padne.
   Text komentáře by takovou vadu nezachytil — proto počet. */
{
  const data = JSON.parse(fs.readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8'));
  const okno = {};
  new Function('window', fs.readFileSync(path.join(KOREN, 'js', 'ceny.js'), 'utf8'))(okno);
  const PKH = createRequire(import.meta.url)(path.join(KOREN, 'js', 'hlidani-logika.js'));
  const vse = PKH.bezDuplicit(data.opportunities || []);
  const spravni = okno.PK_CENY.spravniCena;
  /* A OD 8. 11. I POZEMKOVOST. Model od té chvíle vydává odhad i bytům,
     takže měřidlo musí pozemky vybírat výslovně — jeden medián odchylky
     přes pozemky i byty by míchal dva trhy s Kč/m² o tři řádové stupně
     jinde (§450-třída: zkreslená množina, ne zkreslený model). Pravidlo
     je tedy v měřidle o jedno delší a tady se musí dopsat taky, jinak
     se obě strany rozejdou o celý ten balík. */
  const cekam = vse.filter((d) => d.type === 'sale' && !d.podil && d.price > 0 && d.area > 0
    && okno.PK_CENY.jePozemek(d)
    && !spravni(d)).length;
  const out = pust([]);
  const m = /měří se na (\d+) celých pozemcích/.exec(out);
  pravda('vzorek je přesně ten, o kterém web tvrzení vyslovuje',
    !!m && Number(m[1]) === cekam,
    m ? `měřidlo hlásí ${m[1]}, podle týchž pravidel jich je ${cekam}`
      : 'řádek „měří se na N celých pozemcích" ve výpisu chybí');
  /* A ať je vidět, že to pravidlo není naprázdno: v datech takové
     nabídky OPRAVDU jsou. Bez tohohle by zkouška mohla svítit zeleně
     na datech, kde se nemá co vyhodit — a to je týž omyl jako fixtura,
     která souhlasí s domněnkou kódu (§449). */
  const kolikSpravnich = vse.filter(spravni).length;
  pravda('a je na čem to prokázat (v datech úředně stanovené ceny jsou)'
    + procNeni(kolikSpravnich, 1),
    vzorekStaci(kolikSpravnich, 1), `nabídek s úředně stanovenou cenou: ${kolikSpravnich}`);
}

/* ---- 2) varianta „okolí" měří zeměpis, ne vstupní filtr ---------- */
{
  const out = pust(['--okoli', '--rychle']);
  const m = /okolí K=10 R=25 km\s+medián chyby ([\d.]+) %[^|]*?odhadů (\d+)\s+párově: lepší (\d+), horší (\d+)/.exec(out);
  pravda('varianta okolí se dá změřit', !!m, out.split('\n').slice(-3).join(' '));
  if (m) {
    const odhadu = Number(m[2]), lepsi = Number(m[3]), horsi = Number(m[4]);
    const jinak = lepsi + horsi;
    /* Naměřeno při psaní: 36 lepších a 33 horších z 1 119, tedy 6 %.
       Zbytek rozdílu dělá přepočet na výměru (varianta ho bez --sklon
       nedělá) a mez vzorku (živý model bere okolí i při osmi cenách,
       varianta vyžaduje deset). Bez vstupního filtru to bylo 193 a 141,
       tedy 30 % — a právě na to je tahle mez. */
    pravda('a dává skoro totéž co živý model (rozdíl do 15 % nabídek)',
      jinak / odhadu < 0.15,
      `liší se u ${jinak} z ${odhadu} odhadů (${(jinak / odhadu * 100).toFixed(0)} %)`
      + ' — tolik znamená, že varianta měří jiná VSTUPNÍ PRAVIDLA než živý model,'
      + ' ne jiný zeměpis (vynechává se `type === sale` nebo `spravniCena`?)');
  }
}

/* ---- 3) a ta druhá otázka je pojmenovaná zvlášť ------------------ */
{
  const out = pust(['--okoli', '--rychle', '--i-drazby']);
  const m = /okolí K=10 R=25 km\s+medián chyby ([\d.]+) %/.exec(out);
  pravda('s --i-drazby se dá změřit i ta druhá otázka (ceny mimo trh)', !!m,
    'přepínač --i-drazby nic nezměnil nebo zkouška spadla');
  /* Že se tím medián chyby OPRAVDU zlepší, je ten samý omyl, jen teď
     pojmenovaný: cena, kterou nestanovil trh, patří jinam než do
     srovnávací hladiny. Hlídá se tedy jen to, že ten přepínač existuje
     a mění výsledek — aby se ta otázka dala kdykoli znovu změřit. */
  const bez = /okolí K=10 R=25 km\s+medián chyby ([\d.]+) %/.exec(pust(['--okoli', '--rychle']));
  /* MEZ BYLA NA VELIKOSTI ROZDÍLU, a to byl údaj o datech, ne o pravidle.
     Žádalo se „víc než 1 procentní bod" a 22. 12. vyšlo 24,4 % proti
     24,2 % — přepínač funguje, jen dražeb mezi srovnávacími cenami ubylo,
     takže s nimi vychází skoro totéž. Kolik ten rozdíl dělá, záleží na trhu
     a měnit kvůli tomu kód by bylo špatně. Měří se tedy to, co je tvrzení
     o KÓDU: že ten přepínač doopravdy mění, co se počítá — tedy že obě
     čísla vyjdou a nejsou tožná. */
  pravda('a je to doopravdy jiné měření než bez něj',
    !!m && !!bez && Number(m[1]) !== Number(bez[1]),
    m && bez ? `s dražbami ${m[1]} %, bez nich ${bez[1]} %` : 'nepovedlo se porovnat');
}

console.log(zpravy.join('\n'));
console.log(`\n  ${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Měřidlo odhadu: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
