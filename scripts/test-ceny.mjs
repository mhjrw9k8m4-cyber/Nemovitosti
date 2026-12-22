// Test cenového modelu (js/ceny.js) — bez prohlížeče, na vymyšlených datech.
//
// Spuštění: node scripts/test-ceny.mjs
//
// Proč vymyšlená data a ne ostrá: u ostrých dat neznám správnou odpověď,
// takže bych mohl leda porovnávat výpočet sám se sebou. Tady vím dopředu,
// co má vyjít, takže se dá ověřit i to, co je na odhadu ceny nejdůležitější:
//
//  · vyvolávací ceny dražeb se NESMÍ počítat do srovnávací hladiny (jsou pod
//    trhem z podstaty — jinak bychom srovnávali dražby samy se sebou a žádný
//    rozdíl by nevyšel),
//  · nevěrohodné nabídky (spoluvlastnické podíly, překlepy) nesmí hladinu
//    stahovat dolů ani se samy tvářit jako výhodná koupě,
//  · když je v okrese málo srovnání, musí model přejít na kraj — a dál už NE,
//    protože celostátní medián o konkrétním okrese nevypovídá nic,
//  · a vždy musí přiznat, z čeho počítal.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { vzorekStaci, procNeni } from './vzorek-urednich-cen.mjs';

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
function je(popis, vyslo, cekano) {
  const a = JSON.stringify(vyslo), b = JSON.stringify(cekano);
  if (a === b) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}\n      čekáno ${b}, vyšlo ${a}`); }
}

// js/ceny.js je prostý skript, ne modul — načteme ho do globálního prostoru.
const zdroj = readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8');
new Function(zdroj)();
const PK_CENY = globalThis.PK_CENY;
pravda('cenový model se načetl', !!(PK_CENY && PK_CENY.postav), 'globální PK_CENY chybí');

const OKRES_KRAJ = { 'Kolín': 'Středočeský', 'Kutná Hora': 'Středočeský', 'Cheb': 'Karlovarský' };

function pole(n, f) { return Array.from({ length: n }, (_, i) => f(i)); }
// V okrese Kolín deset nabídek orné půdy za rovných 40 Kč/m² (medián 40).
const KOLIN = pole(10, (i) => ({
  place: 'K' + i, okres: 'Kolín', type: 'sale', druh: 'orná půda',
  area: 10000, price: 400000,
}));
// V Kutné Hoře jen dvě — na okresní odhad je to málo, musí se přejít na kraj.
const KUTNA = pole(2, (i) => ({
  place: 'KH' + i, okres: 'Kutná Hora', type: 'sale', druh: 'orná půda',
  area: 10000, price: 900000,   // 90 Kč/m²
}));
// Dražba v Kolíně: 1 ha orné půdy s vyvolávací cenou 100 000 Kč (10 Kč/m²).
const DRAZBA = { place: 'Dražebnice', okres: 'Kolín', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 100000 };
// A ještě deset dalších dražeb po 10 Kč/m². Je to schválně VÍC než nabídek:
// kdyby se vyvolávací ceny počítaly do srovnávací hladiny, medián by spadl
// ze 40 na 10 a bylo by to vidět. S jedinou dražbou by se medián nepohnul
// a test by tu chybu přehlédl — což se mi taky stalo.
const DALSI_DRAZBY = pole(10, (i) => ({
  place: 'D' + i, okres: 'Kolín', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 100000,
}));

const model = PK_CENY.postav([...KOLIN, ...KUTNA, DRAZBA, ...DALSI_DRAZBY], OKRES_KRAJ);

// --- 1) Odhad v okrese ------------------------------------------------
const o = model.odhad(DRAZBA);
pravda('dražba dostala odhad', !!o, 'odhad vyšel null');
if (o) {
  je('odhad se počítá z mediánu nabídek v okrese', o.zaM2, 40);
  je('odhadovaná částka je medián × výměra', o.castka, 400000);
  je('model přiznává, na jaké úrovni počítal', o.uroven, 'okres');
  je('model přiznává, z kolika nabídek', o.vzorek, 10);
  je('rozdíl proti vyvolávací ceně', o.rozdil, 300000);
  je('o kolik procent je pod odhadem', o.podOdhadem, 75);
}

// --- 2) Vyvolávací ceny dražeb se do hladiny nesmí počítat ------------
// Kdyby se počítaly, medián by spadl ze 40 na méně (dražba má 10 Kč/m²)
// a odhad by vyšel nižší než 400 000.
pravda('vyvolávací cena dražby neovlivnila srovnávací hladinu',
  !!o && o.zaM2 === 40,
  `medián vyšel ${o && o.zaM2} Kč/m² — do hladiny se nejspíš připletly dražby`);

// --- 3) Málo srovnání v okrese → přechod na kraj ----------------------
const drazbaKH = { place: 'X', okres: 'Kutná Hora', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 100000 };
const oKH = model.odhad(drazbaKH);
pravda('při málo datech v okrese se přejde na kraj', !!oKH && oKH.uroven === 'kraj',
  `úroveň vyšla ${oKH && oKH.uroven}`);
if (oKH) {
  // Kraj = 10× Kolín po 40 + 2× Kutná Hora po 90 → medián dvanácti hodnot je 40.
  je('krajský medián bere nabídky z celého kraje', oKH.zaM2, 40);
  je('u krajského odhadu se uvádí kraj', oKH.kde, 'Středočeský');
}

// --- 4) Dál než kraj se nejde ----------------------------------------
// Celostátní medián tu dřív byl jako poslední záchrana a na ostrých datech
// by z něj padalo 56 ze 73 odhadů. Medián orné půdy za celou republiku ale
// o konkrétním okrese nevypovídá nic — je to číslo, které jen vypadá jako
// odhad. Radši žádný.
const cizi = { place: 'Y', okres: 'Neznámý', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 100000 };
je('u neznámého okresu se odhad nedělá vůbec', model.odhad(cizi), null);

// --- 4b) Cena vysoko nad místní hladinou = nesrovnatelný pozemek ------
// Na ostrých datech vycházely perly jako „vyvolávací 576 000 Kč, odhad
// 8 062 Kč". Za tím bývá stavba na pozemku nebo špatně přečtená výměra.
// Dolů se naopak nic neořezává — dražby pod odhadem jsou přesně to, co
// má web ukazovat.
const sestavba = { place: 'Z', okres: 'Kolín', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 9000000 };   // 900 Kč/m² proti hladině 40
je('pozemek hluboko nad místní hladinou odhad nedostane', model.odhad(sestavba), null);
const levnaDrazba = { place: 'W', okres: 'Kolín', type: 'drazba', druh: 'orná půda',
  area: 10000, price: 20000 };     // 2 Kč/m², tedy 95 % pod hladinou
const oLevna = model.odhad(levnaDrazba);
pravda('hluboko POD hladinou se odhad naopak udělá (o to celé jde)',
  !!oLevna && oLevna.podOdhadem === 95, `vyšlo ${oLevna && oLevna.podOdhadem}`);

// --- 4c) Srovnává se s podobně VELKÝMI pozemky -----------------------
// Cena za m² s výměrou klesá, takže velký pozemek proti mediánu z malých
// parcel vyjde jako trhák vždycky. Na ostrých datech se takhle hlásilo
// „o 95 % pod obvyklou" u pozemku o 12 hektarech.
const MALE = pole(10, (i) => ({
  place: 'M' + i, okres: 'Cheb', type: 'sale', druh: 'orná půda',
  area: 1000, price: 100000,        // 100 Kč/m² u malých parcel
}));
const VELKE = pole(10, (i) => ({
  place: 'V' + i, okres: 'Cheb', type: 'sale', druh: 'orná půda',
  area: 100000, price: 1000000,     // 10 Kč/m² u velkých — pětkrát levněji
}));
const model4 = PK_CENY.postav([...MALE, ...VELKE], OKRES_KRAJ);
const velkaDrazba = { place: 'Velká', okres: 'Cheb', type: 'drazba', druh: 'orná půda',
  area: 100000, price: 900000 };    // 9 Kč/m², tedy jen kousek pod velkými
const oVelka = model4.odhad(velkaDrazba);
pravda('velký pozemek se srovnává s velkými', !!(oVelka && oVelka.podleVelikosti),
  `podleVelikosti=${oVelka && oVelka.podleVelikosti}`);
je('hladina je z velkých parcel, ne ze všech', oVelka && oVelka.zaM2, 10);
je('a rozdíl proti obvyklé ceně vyjde malý, ne 90 %', oVelka && oVelka.podOdhadem, 10);

// Když podobně velkých není dost, model ustoupí — ale přizná to.
const model5 = PK_CENY.postav(MALE, OKRES_KRAJ);
const oUstup = model5.odhad(velkaDrazba);
pravda('bez dost podobně velkých se ustoupí ke srovnání bez ohledu na velikost',
  !!(oUstup && oUstup.podleVelikosti === false),
  `vyšlo ${JSON.stringify(oUstup && { u: oUstup.uroven, v: oUstup.podleVelikosti })}`);

// --- 5) Nevěrohodná cena: žádný odhad, žádná „výhodná koupě" ---------
// Stavební pozemky: devět po 2 000 Kč/m² a jeden za 3 Kč/m² (podíl).
const STAVEBNI = pole(9, (i) => ({
  place: 'S' + i, okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
  area: 1000, price: 2000000,
}));
const PODIL = { place: 'Podíl', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
  area: 1000, price: 3000 };   // 3 Kč/m² proti mediánu 2 000
const model2 = PK_CENY.postav([...STAVEBNI, PODIL], OKRES_KRAJ);
pravda('podíl je rozpoznaný jako nevěrohodná cena', model2.neduveryhodna(PODIL) === true);
// Shora se schválně neoznačuje nic: poměr k místní hladině měří město,
// ne kvalitu dat. Zahrada v Klatovech vyjde 56× nad hladinou a je to běžná
// cena. Nesmyslné odhady řeší kontrola uvnitř odhadu, ne tenhle štítek.
const NAFOUKLY = { place: 'Nafouklý', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
  area: 1000, price: 100000000 };  // 100 000 Kč/m² proti hladině 2 000
pravda('vysoká cena sama o sobě štítek „k ověření" nedostane',
  model2.neduveryhodna(NAFOUKLY) === false,
  'označeno jako nevěrohodné — horní mez se sem nejspíš vrátila');
pravda('běžná nabídka jako nevěrohodná označená není', model2.neduveryhodna(STAVEBNI[0]) === false);
je('nevěrohodná nabídka nedostane odhad', model2.odhad(PODIL), null);
je('nevěrohodná nabídka nedostane ani percentil', model2.percentil(PODIL), null);

// --- 6) Bez výměry nebo bez ceny se nepočítá nic ---------------------
je('bez výměry žádný odhad', model.odhad({ okres: 'Kolín', type: 'sale', druh: 'orná půda', price: 100000 }), null);
je('bez ceny žádný odhad', model.odhad({ okres: 'Kolín', type: 'sale', druh: 'orná půda', area: 1000 }), null);

// --- 7) Percentil funguje na běžných datech --------------------------
const levny = { place: 'L', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek', area: 1000, price: 900000 };
const model3 = PK_CENY.postav([...pole(12, (i) => ({
  place: 'P' + i, okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
  area: 1000, price: 1000000 + i * 200000,
})), levny], OKRES_KRAJ);
const pc = model3.percentil(levny);
pravda('nejlevnější nabídka je v dolní části žebříčku', !!pc && pc.cheaper >= 90,
  `levnější než ${pc && pc.cheaper} % podobných`);

// --- 7b) Podíl, o kterém VÍME, se nesmí chválit jako výhodná koupě ----
/* Spoluvlastnický podíl má cenu za m² nízkou z podstaty věci: prodává se
   se slevou, protože se o pozemku rozhoduje společně s dalšími vlastníky
   (naměřeno na orné půdě: medián 51 Kč/m² bez podílu, 40 s podílem).
   U části podílů je navíc v inzerátu výměra celé parcely, ale cena jen
   za zlomek — to je ten druhý, hrubší případ. Dokud se to nedalo
   poznat, model to nemohl vědět a v komentářích u MEZ_POCHYBNA se
   poctivě píše, že rozlišit trhák od podílu z dat nejde.
   Jenže teď to u části nabídek jde — inzerát to sám říká a robot to čte
   do pole `podil`. Změřeno na ostrých datech: ze 629 nabídek označených
   jako výhodné jich 194 (31 %) mělo v popisu napsáno, že jde o podíl.
   Web je tím pádem chválil za cenu, která se s ostatními nedá srovnat —
   a na hlavní stránce je rovnou nabízel jako nejlepší příležitosti. */
{
  const PORAD = pole(14, (i) => ({
    place: 'Srov' + i, okres: 'Cheb', type: 'sale', druh: 'orná půda',
    area: 1000, price: 40000 + i * 3000,
  }));
  /* Cena schválně nízká, ale ne extrémní: kdyby byla pod hranicí
     MEZ_POCHYBNA, byla by pochybná i bez podílu a test by neměřil to,
     co má. Tady vychází zhruba 27 % pod odhadem — to je pořád sleva,
     kterou by web běžně pochválil. */
  const LEVNY = { place: 'Levný', okres: 'Cheb', type: 'sale', druh: 'orná půda',
    area: 1000, price: 41000 };
  const LEVNY_PODIL = Object.assign({}, LEVNY, { place: 'Podílový', podil: true });
  const m = PK_CENY.postav([...PORAD, LEVNY, LEVNY_PODIL], OKRES_KRAJ);

  const bezPodilu = m.percentil(LEVNY);
  pravda('levná nabídka bez podílu percentil dostane', !!bezPodilu && bezPodilu.cheaper >= 80,
    JSON.stringify(bezPodilu));
  je('ale nabídka, u které inzerát mluví o podílu, percentil nedostane',
    m.percentil(LEVNY_PODIL), null);

  const odB = m.odhad(LEVNY), odP = m.odhad(LEVNY_PODIL);
  pravda('odhad u podílu se nezahazuje — jen se za něj neručí',
    !!odP, 'odhad zmizel úplně; číslo samo o sobě je pořád užitečné');
  pravda('a je u něj vidět, že jde o podíl', !!odP && odP.podil === true, JSON.stringify(odP));
  /* `podil` je VLASTNÍ důvod, ne podtyp pochybnosti. Přimíchat ho do
     `pochybna` se zkoušelo a kontrola v test-doporuceni to právem
     shodila: pochybných by bylo 38 % nabídek, a to už není varování,
     ale šum. „Pochybná" má dál znamenat jedinou věc — tahle sleva je
     moc velká na to, aby byla pravda. */
  pravda('ale „pochybná" tím nezhoustne', !!odP && odP.pochybna === false, JSON.stringify(odP));
  pravda('tatáž nabídka bez podílu podíl nehlásí',
    !!odB && odB.podil === false && odB.pochybna === false, JSON.stringify(odB));

  /* A opačný směr: podíl se nesmí stát univerzální výmluvou. Když je
     cena běžná, žádné varování se nevymýšlí — jen se netvrdí sleva. */
  const BEZNY_PODIL = { place: 'Běžný podíl', okres: 'Cheb', type: 'sale', druh: 'orná půda',
    area: 1000, price: 55000, podil: true };
  const odBP = m.odhad(BEZNY_PODIL);
  pravda('u podílu s běžnou cenou se nehlásí žádná sleva',
    !!odBP && odBP.podOdhadem < 25, JSON.stringify(odBP));
}

// --- 7c) „Průměrná cena" nad vytištěnou slevou -----------------------
/* Na stránce pozemku stojí verdikt a hned pod ním blok odhadu. Verdikt
   srovnává cenu za metr se všemi výměrami, odhad jen s podobnými — a tím
   si ta dvě čísla mohou odporovat. Krajní verdikt („Vyšší cena") už
   pojistka hlídala, prostřední ne, a tak na webu stálo tohle (Koloveč,
   okres Domažlice, stavební pozemek 1 161 m², naměřeno 12. 10. na
   1 987 nabídkách u 39 z 981 verdiktů):

       Průměrná cena · Cena za m² je zhruba UPROSTŘED pozemků téhož
       druhu v prodeji v Plzeňském kraji (10 nabídek).
       Obvyklá cena v Plzeňském kraji   4 122 087 Kč
       o 69 % NÍŽ

   Obě věty mluví o témže kraji a témže druhu, a říkají opak.

   Zkouška je PÁROVÁ a liší se jedinou věcí: cenou podobně velkých
   sousedů. Pozemek je v obou případech na 36. percentilu, takže kdyby
   verdikt zmizel kvůli datům (málo vzorku, malý rozptyl), zmizel by
   v obou — a to je přesně to, co by jinak nešlo rozpoznat. */
{
  const VELKE = pole(5, (i) => ({ place: 'V' + i, okres: 'Cheb', type: 'sale',
    druh: 'stavební pozemek', area: 20000, price: 6000000 + i * 10000 }));   // 300 Kč/m²
  const sousedi = (zaM2) => pole(8, (i) => ({ place: 'M' + i, okres: 'Cheb', type: 'sale',
    druh: 'stavební pozemek', area: 1000, price: zaM2 * 1000 + i * 10000 }));
  const CIL = { place: 'Cíl', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
    area: 1000, price: 1000000 };                                            // 1 000 Kč/m²

  // A) sousedé stejné velikosti za 3 500 Kč/m² → blok odhadu vytiskne slevu.
  const mA = PK_CENY.postav([...VELKE, ...sousedi(3500), CIL], OKRES_KRAJ);
  const odA = mA.odhad(CIL);
  pravda('kontrolní podmínka: odhad podle velikosti slevu opravdu tiskne',
    !!odA && odA.podleVelikosti && odA.podOdhadem >= 15 && !odA.podil,
    `podleVelikosti ${odA && odA.podleVelikosti}, pod odhadem ${odA && odA.podOdhadem} % — bez vytištěné slevy by zkouška nic neměřila`);
  je('verdikt „Průměrná cena" se nad vytištěnou slevou neukáže', mA.percentil(CIL), null);

  // D) tíž sousedé za 1 100 Kč/m² → sleva vyjde 12 %, blok ji netiskne.
  const mD = PK_CENY.postav([...VELKE, ...sousedi(1100), CIL], OKRES_KRAJ);
  const odD = mD.odhad(CIL), pcD = mD.percentil(CIL);
  pravda('kontrolní podmínka: bez drahých sousedů se sleva netiskne',
    !!odD && odD.podleVelikosti && odD.podOdhadem < 15,
    `pod odhadem ${odD && odD.podOdhadem} %`);
  pravda('a tentýž pozemek pak verdikt dostane — pojistka není plošná',
    !!pcD && pcD.pct > 35 && pcD.pct < 65,
    pcD ? `percentil ${pcD.pct} %` : 'verdikt zmizel i tam, kde si nic neodporuje');
  /* 36 %, ne 43: od opravy se počítá OSTŘE a nabídka se nepočítá
     sama k sobě (viz percentil v js/ceny.js). Pod sebou má pět
     ze čtrnácti. */
  je('a je to týž 36. percentil jako v případě A', pcD && pcD.pct, 36);
}

/* --- 7b) Percentil se nepočítá sám k sobě ---------------------------
   Přihrádka, se kterou se nabídka srovnává, OBSAHUJE TU NABÍDKU.
   Dokud se počítalo `cena <= moje`, byla každá nabídka „dražší" i než
   sama sebe — na ostrých datech to dělalo mediánově 4 body, nejvíc 24,
   a u 108 z 1 276 verdiktů to měnilo i odznak nad cenou.
   Měří se to na krajích, kde musí vyjít kulatá čísla: nejlevnější
   z deseti není dražší než nikdo (0 %), nejdražší není levnější než
   nikdo (0 %). Se starou podmínkou vyšlo 10 % a zkouška padá. */
{
  const PRIHRADKA = pole(8, (i) => ({ place: 'P' + i, okres: 'Cheb', type: 'sale',
    druh: 'orn\u00e1 p\u016fda', area: 10000, price: (60 + i * 10) * 10000 }));
  const NEJLEVNEJSI = { place: 'Nej', okres: 'Cheb', type: 'sale',
    druh: 'orn\u00e1 p\u016fda', area: 10000, price: 50 * 10000 };
  const NEJDRAZSI = { place: 'Dra', okres: 'Cheb', type: 'sale',
    druh: 'orn\u00e1 p\u016fda', area: 10000, price: 200 * 10000 };
  const m7b = PK_CENY.postav([...PRIHRADKA, NEJLEVNEJSI, NEJDRAZSI], OKRES_KRAJ);
  const pcL = m7b.percentil(NEJLEVNEJSI), pcD2 = m7b.percentil(NEJDRAZSI);
  // PŘEDPOKLAD: bez verdiktů by se neporovnávalo nic
  pravda('obě krajní nabídky verdikt dostanou (jinak zkouška neměří nic)',
    !!pcL && !!pcD2 && pcL.sample === 10 && pcD2.sample === 10,
    `vzorek ${pcL && pcL.sample} a ${pcD2 && pcD2.sample}`);
  je('nejlevnější z deseti není dražší než nikdo', pcL && pcL.pct, 0);
  je('a je levnější než zbylých devět z deseti', pcL && pcL.cheaper, 90);
  je('nejdražší z deseti není levnější než nikdo', pcD2 && pcD2.cheaper, 0);
  je('a je dražší než zbylých devět z deseti', pcD2 && pcD2.pct, 90);

  /* Shodně drahá nabídka není ani levnější, ani dražší. Dvě dvojčata
     za tutéž cenu uprostřed řady: každé má pod sebou čtyři z deseti
     a nad sebou čtyři, zbývá ono samo a jeho dvojče. */
  const RADA = pole(8, (i) => ({ place: 'R' + i, okres: 'Cheb', type: 'sale',
    druh: 'orn\u00e1 p\u016fda', area: 10000, price: (i < 4 ? 40 + i * 10 : 120 + i * 10) * 10000 }));
  const DVOJ = { place: 'D1', okres: 'Cheb', type: 'sale', druh: 'orn\u00e1 p\u016fda',
    area: 10000, price: 100 * 10000 };
  const DVOJ2 = Object.assign({}, DVOJ, { place: 'D2' });
  const m7c = PK_CENY.postav([...RADA, DVOJ, DVOJ2], OKRES_KRAJ);
  const pcT = m7c.percentil(DVOJ);
  je('shodně drahá nabídka se nepočítá ani k levějším, ani k dražším',
    pcT && [pcT.pct, pcT.cheaper], [40, 40]);
}

// --- 8) Skloňování krajů ---------------------------------------------
// Vlastní chyba, která se objevila hned na třech místech: web psal
// „v Středočeský kraji", „v Vysočina kraji". Českému čtenáři to okamžitě
// řekne, že text psal stroj a že se na něj nedá spolehnout. Proto je na to
// jedna společná funkce — a proto se tu kontroluje každý kraj zvlášť.
const KRAJE = ['Praha', 'Středočeský', 'Jihočeský', 'Plzeňský', 'Karlovarský',
  'Ústecký', 'Liberecký', 'Královéhradecký', 'Pardubický', 'Vysočina',
  'Jihomoravský', 'Olomoucký', 'Zlínský', 'Moravskoslezský'];
je('Praha není kraj, takže „v Praze"', PK_CENY.kdeText('kraj', 'Praha'), 'v Praze');
je('Vysočina se neohýbá na „v Vysočina kraji"', PK_CENY.kdeText('kraj', 'Vysočina'), 'na Vysočině');
je('Středočeský se skloní i s předložkou', PK_CENY.kdeText('kraj', 'Středočeský'), 've Středočeském kraji');
je('Zlínský dostane „ve", ne „v"', PK_CENY.kdeText('kraj', 'Zlínský'), 've Zlínském kraji');
je('okres se píše jako „v okrese X"', PK_CENY.kdeText('okres', 'Benešov'), 'v okrese Benešov');
/* HRANICE SLOVA TU NESMÍ BÝT `\b` (§460). `\b` se řídí `\w`, kam
   písmeno s diakritikou nepatří — a dvanáct ze čtrnácti jmen krajů
   diakritiku na kraji slova má: „Středočeský", „Ústecký",
   „Královéhradecký". Změřeno 6. 11.:
     /\bKarlovarský\b/.test('v kraji Karlovarský kraj')  → false
     /\bÚstecký\b/     (ani úvodní hranice)              → false
   Tahle kontrola je NEGATIVNÍ — hledá první pád a nesmí ho najít —
   takže s mrtvým vzorem byla vždycky zelená a dvanáct krajů ze
   čtrnácti nehlídala vůbec. Lookaroundy na `\p{L}` platí pro obě
   strany a flaga `u` je k nim potřeba. */
const JAKO_SLOVO = (k) => new RegExp('(?<![\\p{L}])' + k + '(?![\\p{L}])', 'u');
pravda('žádný kraj nezůstal v prvním pádě',
  KRAJE.every((k) => !JAKO_SLOVO(k).test(PK_CENY.kdeText('kraj', k))),
  KRAJE.map((k) => PK_CENY.kdeText('kraj', k)).filter((t, i) => JAKO_SLOVO(KRAJE[i]).test(t)).join(', '));
pravda('neznámý kraj text nerozbije (nevypíše undefined)',
  /^v kraji /.test(PK_CENY.kdeText('kraj', 'Nějaký')) && !/undefined/.test(PK_CENY.kdeText('kraj', 'Nějaký')));

// A hlavně: nikdo si ten text nesmí skládat po svém, jinak se to vrátí.
for (const f of ['../js/main.js', '../js/pozemek.js', '../js/radce.js']) {
  const t = readFileSync(new URL(f, import.meta.url), 'utf8');
  pravda(`${f.replace('../', '')} si název kraje neskládá sám`,
    !/'v(e)? ' \+|' kraji'/.test(t),
    'text se lepí ručně — přesně tak vzniklo „v Vysočina kraji"');
}

/* --- Velikost pozemku se promítá do ceny za metr --------------------
   U stavebních pozemků je metr na malé parcele výrazně dražší než na velké.
   Dokud se srovnávalo jen „podobně velkými" (třetina až trojnásobek) a
   uvnitř okna se na velikost nehledělo, byl odhad u stavebních pozemků
   nejhorší ze všech druhů. Model proto počítá, jak rychle cena za metr
   s výměrou klesá — ale jen tam, kde to data potvrzují (R² ≥ 0,15).
   Měřeno vynecháním sebe sama na 232 nabídkách: celkem 30,1 % → 27,7 %,
   stavební pozemky 49,3 % → 42,5 %, ostatní druhy beze změny. */
{
  // Data, kde cena za metr s výměrou opravdu klesá (malé draze, velké levně).
  const data = [];
  for (let i = 0; i < 40; i++) {
    const a2 = 300 + i * 100;
    const zaM2 = 300000 / Math.pow(a2, 0.6);     // jasný pokles s výměrou
    data.push({ type: 'sale', okres: 'Kolín', druh: 'stavební parcela', area: a2, price: Math.round(zaM2 * a2) });
  }
  const m = PK_CENY.postav(data, { 'Kolín': 'Středočeský' });
  const male = { type: 'sale', okres: 'Kolín', druh: 'stavební parcela', area: 400, price: 1 };
  const velke = { type: 'sale', okres: 'Kolín', druh: 'stavební parcela', area: 4000, price: 1 };
  const oM = m.odhad(Object.assign({}, male, { price: Math.round(300000 / Math.pow(400, 0.6) * 400) }));
  const oV = m.odhad(Object.assign({}, velke, { price: Math.round(300000 / Math.pow(4000, 0.6) * 4000) }));
  pravda('odhad vznikne u malé i velké parcely', !!(oM && oV));
  if (oM && oV) {
    pravda('malá parcela má vyšší cenu za metr než velká', oM.zaM2 > oV.zaM2 * 1.5,
      `malá ${Math.round(oM.zaM2)} Kč/m², velká ${Math.round(oV.zaM2)} Kč/m² — model velikost nezohlednil`);
    // A hlavně: obě musí vyjít blízko skutečnosti, ne jen být různé.
    const cilM = 300000 / Math.pow(400, 0.6), cilV = 300000 / Math.pow(4000, 0.6);
    pravda('a obě trefí skutečnou hladinu do 15 %',
      Math.abs(oM.zaM2 - cilM) / cilM < 0.15 && Math.abs(oV.zaM2 - cilV) / cilV < 0.15,
      `malá ${Math.round(oM.zaM2)} vs ${Math.round(cilM)}, velká ${Math.round(oV.zaM2)} vs ${Math.round(cilV)}`);
  }

  /* A obráceně: kde na velikosti nezáleží, model nesmí nic „opravovat".
     Orná půda má cenu za metr skoro nezávislou na výměře — kdyby se
     přepočítávalo i tam, odhad by se zhoršil (naměřeno 22,9 % → 24,7 %). */
  /* Data se SLABÝM, ale nenulovým sklonem: kdyby se přepočítávalo i tady,
     model by si vymyslel rozdíl, který v datech není. Rozptyl je schválně
     tak velký, aby sklon skoro nic nevysvětloval (R² pod mezí). */
  const pole = [];
  let sem = 7;
  const nahodne = () => { sem = (sem * 1103515245 + 12345) % 2147483648; return sem / 2147483648; };
  for (let i = 0; i < 60; i++) {
    const a2 = 5000 + i * 2000;
    const zaM2 = 45 * (0.45 + 1.6 * nahodne());   // velký rozptyl, žádný skutečný trend
    pole.push({ type: 'sale', okres: 'Kolín', druh: 'orná půda', area: a2, price: Math.round(zaM2 * a2) });
  }
  // Ověříme, že zkouška opravdu vyrobila slabý sklon — jinak nic nedokazuje.
  {
    const lx = pole.map((p) => Math.log(p.area)), ly = pole.map((p) => Math.log(p.price / p.area));
    const mx = lx.reduce((x, y) => x + y, 0) / lx.length, my = ly.reduce((x, y) => x + y, 0) / ly.length;
    let num = 0, den = 0, ss = 0, sr = 0;
    for (let i = 0; i < lx.length; i++) { num += (lx[i] - mx) * (ly[i] - my); den += (lx[i] - mx) ** 2; }
    const bb = den ? num / den : 0;
    for (let i = 0; i < lx.length; i++) { const pred = my + bb * (lx[i] - mx); sr += (ly[i] - pred) ** 2; ss += (ly[i] - my) ** 2; }
    const r2 = ss ? 1 - sr / ss : 0;
    pravda('zkouška vyrobila sklon, který data skoro nevysvětluje',
      Math.abs(bb) > 0.01 && r2 < 0.15, `sklon ${bb.toFixed(3)}, R² ${r2.toFixed(3)}`);
  }
  const mp = PK_CENY.postav(pole, { 'Kolín': 'Středočeský' });
  const maleP = mp.odhad({ type: 'sale', okres: 'Kolín', druh: 'orná půda', area: 6000, price: 270000 });
  const velkeP = mp.odhad({ type: 'sale', okres: 'Kolín', druh: 'orná půda', area: 120000, price: 5400000 });
  pravda('u slabého sklonu model velikost neřeší (jinak si vymýšlí rozdíl)',
    !!(maleP && velkeP) && Math.abs(maleP.zaM2 - velkeP.zaM2) / maleP.zaM2 < 0.05,
    maleP && velkeP ? `${Math.round(maleP.zaM2)} vs ${Math.round(velkeP.zaM2)} Kč/m² — přepočet se pustil tam, kde nemá`
                    : 'odhad nevznikl');
}

/* --- Vysvětlující blok je JEDEN, ne dva -----------------------------
   Blok „Nabídková cena / Obvyklá cena / o X % níž" byl dvakrát: v okně na
   mapě (js/main.js) a na stránce pozemku (js/pozemek.js). Rozešly se:
   na stránce se u hluboké slevy psalo varování „bývá to spoluvlastnický
   podíl, ověřte si to", kdežto v okně na mapě totéž číslo svítilo jako
   dobrá zpráva. Na ostrých datech to bylo 149 nabídek — tentýž pozemek,
   dvě různá čtení podle toho, kam člověk klepl. */
{
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const detail = readFileSync(new URL('../js/pozemek.js', import.meta.url), 'utf8');
  pravda('okno na mapě nemá vlastní kopii bloku s odhadem', !/mo-rozdil/.test(main),
    'js/main.js si znovu skládá blok sám — dřív mu v něm chybělo varování');
  pravda('stránka pozemku taky ne', !/mo-rozdil/.test(detail),
    'js/pozemek.js si znovu skládá blok sám');

  // A hlavně: u pochybně hluboké slevy musí varování zaznít v obou podobách.
  /* Hladina vyjde kolem 50 Kč/m²; tahle nabídka má 5 Kč/m², tedy 90 % pod
     ní — hluboko, ale ne pod 1/50 hladiny, kde model odhad vůbec nevydá
     (to je práh „tohle už nejsou data, to je překlep"). */
  const d = { type: 'sale', okres: 'Kolín', druh: 'orná půda', area: 5000, price: 25000 };
  const data = [];
  for (let i = 0; i < 30; i++) {
    data.push({ type: 'sale', okres: 'Kolín', druh: 'orná půda', area: 5000 + i * 10, price: 250000 + i * 100 });
  }
  data.push(d);
  const m = PK_CENY.postav(data, { 'Kolín': 'Středočeský' });
  const o = m.odhad(d);
  pravda('zkouška opravdu vyrobila pochybně hlubokou slevu', !!(o && o.pochybna),
    o ? `sleva vyšla ${o.podOdhadem} %` : 'odhad vůbec nevznikl');
  const vMape = PK_CENY.blokOdhadu(m, d, { fmt: (x) => String(x) });
  const vDetailu = PK_CENY.blokOdhadu(m, d, { fmt: (x) => String(x), trida: ' pz-odhad', dlouhy: true });
  pravda('varování je v okně na mapě', /ověřte si to/.test(vMape), vMape.slice(0, 160));
  pravda('i na stránce pozemku', /ověřte si to/.test(vDetailu), vDetailu.slice(0, 160));
  /* Obě strany musí NĚCO najít. Dřív tu stálo porovnání dvou match()
     s obyčejnými mezerami, jenže blok tiskne nezlomitelné — obě strany
     vracely undefined a tvrzení bylo pravdivé, aniž cokoli změřilo
     (§436). Číslo se proto vytáhne zvlášť a nejdřív se ověří, že vzniklo. */
  const cisloSlevy = (html) => (html.match(/o[\s\u00a0](\d+)[\s\u00a0]% níž/) || [])[1];
  pravda('v okně na mapě je vytištěné procento slevy', !!cisloSlevy(vMape), vMape.slice(0, 160));
  pravda('a obě podoby uvádějí totéž číslo', cisloSlevy(vMape) === cisloSlevy(vDetailu),
    `mapa ${cisloSlevy(vMape)} vs. detail ${cisloSlevy(vDetailu)}`);
}

/* --- Kdy odhadu sami nevěříme --------------------------------------
 *
 * Medián z cen, které se mezi sebou liší násobky, je náhoda. Model to pozná
 * podle rozptylu srovnávacího vzorku (mezikvartil / medián) a takový odhad
 * označí jako nejistý — neskrývá ho, jen u něj netvrdí přesnou částku.
 *
 * Nejdřív na vymyšlených datech, kde je odpověď známá dopředu.
 */
{
  const jednotne = [];   // ceny skoro stejné → odhad má být jistý
  for (let i = 0; i < 20; i++) jednotne.push({ place: 'Stejnov', okres: 'Kolín', type: 'sale', druh: 'orná půda', area: 5000, price: 5000 * (48 + (i % 5)) });
  const rozhazene = [];  // ceny se liší násobky → odhad má být nejistý
  for (let i = 0; i < 20; i++) rozhazene.push({ place: 'Rozhazov', okres: 'Tábor', type: 'sale', druh: 'orná půda', area: 5000, price: 5000 * [5, 12, 30, 80, 200][i % 5] });
  const m = PK_CENY.postav([...jednotne, ...rozhazene], OKRES_KRAJ);
  /* Ceny volené tak, aby sleva vyšla kolem 40 % — tedy pod hranicí
     uvěřitelnosti (60 %). Jinak by o znění rozhodovalo „pochybná" a o
     nejistotě by test nezjistil nic. */
  const pozemekJ = { place: 'Stejnov', okres: 'Kolín', type: 'sale', druh: 'orná půda', area: 5000, price: 5000 * 30 };
  const pozemekR = { place: 'Rozhazov', okres: 'Tábor', type: 'sale', druh: 'orná půda', area: 5000, price: 5000 * 18 };
  const oJ = m.odhad(pozemekJ);
  const oR = m.odhad(pozemekR);
  pravda('model zná hranici rozptylu', typeof m.MEZ_ROZPTYL === 'number' && m.MEZ_ROZPTYL > 0, `MEZ_ROZPTYL = ${m.MEZ_ROZPTYL}`);
  pravda('u jednotných cen je odhad jistý', !!(oJ && oJ.nejisty === false), oJ ? `rozptyl ${oJ.rozptyl}` : 'bez odhadu');
  pravda('u cen rozhozených přes násobky je odhad označený jako nejistý',
    !!(oR && oR.nejisty === true), oR ? `rozptyl ${oR.rozptyl}` : 'bez odhadu');
  pravda('a rozptyl je číslo, ne nic', !!(oJ && oR && isFinite(oJ.rozptyl) && isFinite(oR.rozptyl)));

  // Vysvětlující blok nesmí u nejistého odhadu tvrdit částku.
  const fmt = (x) => String(Math.round(x));
  const blokR = PK_CENY.blokOdhadu(m, pozemekR, { fmt });
  const blokJ = PK_CENY.blokOdhadu(m, pozemekJ, { fmt });
  pravda('ani jeden z nich není „pochybný" (jinak by test měřil něco jiného)',
    !!(oJ && oR && !oJ.pochybna && !oR.pochybna), `${oJ && oJ.podOdhadem} % a ${oR && oR.podOdhadem} %`);
  pravda('u nejistého odhadu se nepíše „tedy zhruba o X Kč"', !/tedy zhruba o/.test(blokR), blokR.slice(0, 200));
  pravda('a místo toho se řekne, proč je to jen vodítko', /liší násobky/.test(blokR));
  pravda('u jistého odhadu částka zůstává', /tedy zhruba o/.test(blokJ));
}

/* Teď totéž na OSTRÝCH datech — a hlavně důkaz, že hranice MEZ_ROZPTYL
 * něco znamená.
 *
 * MĚŘÍ SE PROTI CENĚ, KTEROU MODEL NEVIDĚL. Nabídky se rozdělí na deset
 * dílů; model se postaví z devíti a odhaduje ten desátý. Chyba je rozdíl
 * proti nabídkové ceně toho pozemku. Tu cenu model při odhadu nemá, takže
 * se neporovnává sám se sebou — a „správná odpověď" nepochází z jeho
 * kódu, ale z inzerátu.
 *
 * Příznak „nejistý" tvrdí jednu věc: tomuhle číslu nevěřte jako číslu.
 * Test to bere za slovo a žádá, aby u označených odhadů byla chyba
 * alespoň 1,7krát větší než u ostatních.
 *
 * PROČ UŽ NE ROZCHOD DVOU PŮLEK DAT. Dřív se tady půlila data, z každé
 * půlky se postavil model a měřilo se, jak moc se o témž pozemku
 * rozejdou. Jenže od chvíle, kdy se nejdřív srovnává s deseti nejbližšími
 * pozemky, se mezi půlkami mění i to, KTEŘÍ sousedé to jsou — rozchod tedy
 * měří hlavně přelosování sousedů. Přeměřeno na dvanácti různých
 * půleních: se správnou hranicí (1,2) vyšla míra 62–82 %, s rozbitou
 * hranicí 2 vyšla 51–75 %. Ty dva rozsahy se překrývají, takže ta míra
 * neumí rozlišit funkční hranici od nefunkční — a test, který neoddělí
 * správné od rozbitého, nehlídá nic. Chyba proti zadržené ceně to umí:
 * 1,90–2,11 se správnou hranicí proti 1,20–1,26 (nejhorší případ)
 * s rozbitou, měřeno přes šest různých rozdělení do desetin.
 *
 * Měří se na CELÝCH POZEMCÍCH NA PRODEJ: u spoluvlastnického podílu je
 * cena za zlomek a výměra celá, u dražby je cena vyvolávací — v obou
 * případech by „chyba odhadu" měřila tu nesrovnalost, ne model. */
{
  const SYROVE = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  /* Duplicitní inzeráty téhož pozemku odstraňuje i web, tak ať model
     ve testu dostane přesně to, z čeho počítá na stránce. */
  const PKH = createRequire(import.meta.url)('../js/hlidani-logika.js');
  const DATA = PKH.bezDuplicit(SYROVE);
  const CELY = PK_CENY.postav(DATA);
  const med = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), n = b.length;
    return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };

  let sStitkem = 0, zNichNejistych = 0, sOdhadem = 0, nejistychCelkem = 0;
  for (const d of DATA) {
    const o = CELY.odhad(d);
    if (!o || !o.podleVelikosti) continue;
    sOdhadem++;
    if (o.nejisty) nejistychCelkem++;
    if (o.podOdhadem >= CELY.MEZ_SLEVA) { sStitkem++; if (o.nejisty) zNichNejistych++; }
  }
  pravda('na ostrých datech vůbec nějaké odhady podle velikosti jsou',
    sOdhadem > 500, `jen ${sOdhadem} — pak následující čísla nic neváží`);
  pravda('a nějaké nejisté odhady mezi nimi', nejistychCelkem > 50, `jen ${nejistychCelkem}`);
  pravda('ale je to menšina štítků „pod odhadem"', zNichNejistych < sStitkem * 0.25,
    `${zNichNejistych} z ${sStitkem} — to už by nebylo upozornění, ale šum`);

  /* Jen celé pozemky na prodej — viz úvodní komentář. */
  /* MĚŘÍ SE JEN TO, CO MODEL MODELUJE. Prodej státní půdy podle § 12 má
     cenu stanovenou úředně a model ho proto do sebe vůbec nepouští
     (js/ceny.js, spravniCena). Chtít po něm, aby takovou cenu uhodl, je
     měření jiné věci: u orné půdy je úřední cena 8 Kč/m² proti 74 na
     trhu, takže odhad se nutně „mýlí" o stovky procent — a protože tyhle
     nabídky spadnou do hromádky „jistých", shrne se tím rozdíl mezi
     jistými a nejistými odhady do nicoty. Naměřeno: s nimi v cíli vyšel
     poměr 1,67 (a test padal), bez nich 1,97 — a medián chyby VŠECH
     odhadů je přitom po vynechání státní půdy z modelu nižší (23,5 proti
     23,8 %), tedy model se nezhoršil, jen se přestalo měřit, co nemodeluje. */
  const MERENE = new Set(DATA.filter((d) => d.type === 'sale' && !d.podil
    && d.price > 0 && d.area > 0 && !PK_CENY.spravniCena(d)));
  /* Rozdělení do desetin: jedno podle pořadí v datech, dvě podle obsahu
     nabídky. Obsahové proto, aby se výsledek neopíral o jedno jediné
     rozdělení — a hash se bere po tisícovkách, ne po dvojkách: nejnižší
     bit FNV-1a je pouhý XOR nejnižších bitů znaků, takže „jiný posun" by
     vracel tutéž (nebo zrcadlenou) hromádku. Na to se tady už jednou
     narazilo. */
  const otisk = (d, posun) => {
    const t = `${posun}|${d.place}|${d.okres}|${d.price}|${d.area}`;
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h) % 1000;
  };
  const POMERY = [];
  for (const posun of [0, 1, 2]) {
    const dil = (d, i) => (posun === 0 ? i % 10 : Math.floor(otisk(d, posun) / 100));
    const chybyN = [], chybyJ = [];
    for (let k = 0; k < 10; k++) {
      const M = PK_CENY.postav(DATA.filter((d, i) => dil(d, i) !== k));
      for (let i = 0; i < DATA.length; i++) {
        const d = DATA[i];
        if (dil(d, i) !== k || !MERENE.has(d)) continue;
        const o = M.odhad(d);
        if (!o || !o.podleVelikosti) continue;
        (o.nejisty ? chybyN : chybyJ).push(Math.abs(o.castka - d.price) / d.price * 100);
      }
    }
    /* Bez téhle podmínky by poměr mohl vyjít z pěti pozemků a test by
       procházel na náhodě. */
    pravda(`rozdělení ${posun}: označených odhadů je dost na medián`,
      chybyN.length >= 50 && chybyJ.length >= 200, `nejistých ${chybyN.length}, jistých ${chybyJ.length}`);
    const mN = med(chybyN), mJ = med(chybyJ);
    POMERY.push({ posun, mN, mJ, pomer: mN && mJ ? mN / mJ : 0, pocet: chybyN.length });
  }
  /* PRÁH PŘEMĚŘEN, A BYL PŘÍLIŠ TĚSNÝ. Stál na 1,7 a odůvodnění znělo, že
     leží mezi dnem správné hranice (1,90) a stropem rozbité (1,26). To dno
     ale bylo z TŘÍ rozdělení — a poměr dvou mediánů se mezi rozděleními
     pohybuje víc. Naměřeno na osmi rozděleních téhož pravidla:
         1,81 · 1,77 · 1,69 · 1,91 · 1,65 · 1,55 · 1,87 · 1,65   → dno 1,55
     Práh 1,7 tedy ležel NAD skutečným dnem, takže test padal na losu
     rozdělení, ne na vadě. (Objevilo se to, až když vynechání úředně
     stanovených cen hromádky trochu přeskládalo; samo to vada nebyla —
     medián chyby VŠECH odhadů se tím zlepšil z 23,8 na 23,5 %.)
     Sabotáž: když příznak „nejistý" přestane cokoli znamenat (hodí si
     korunou podle rozptylu), vyjde na týchž osmi rozděleních
         0,64 · 0,84 · 0,90 · 1,01 · 0,82 · 0,75 · 0,98 · 0,75   → strop 1,01
     Práh 1,3 má tedy odstup na obě strany: 1,29× nad stropem rozbité
     a 1,19× pod dnem funkční. */
  const nejhorsi = POMERY.reduce((a, b) => (a.pomer < b.pomer ? a : b));
  pravda('nejisté odhady se od zadržené ceny mýlí nejmíň 1,3krát víc než jisté',
    nejhorsi.pomer >= 1.3,
    `nejhůř vyšlo rozdělení ${nejhorsi.posun}: nejisté ${nejhorsi.mN && nejhorsi.mN.toFixed(0)} %, `
    + `jisté ${nejhorsi.mJ && nejhorsi.mJ.toFixed(0)} % (poměr ${nejhorsi.pomer.toFixed(2)}, `
    + `${nejhorsi.pocet} označených) — příznak „nejistý" pak neodděluje spolehlivé odhady od nespolehlivých; `
    + `všechna rozdělení: ${POMERY.map((x) => x.pomer.toFixed(2)).join(', ')}`);
}

/* A že se podle toho web opravdu řídí — jinak by model věděl a stránka
   tvrdila dál svoje. */
{
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const radce = readFileSync(new URL('../js/radce.js', import.meta.url), 'utf8');
  /* Čte se JEN tělo té jedné funkce. Když se hledalo v celém souboru,
     výraz se trefil do řazení podle slevy o pár řádků výš a kontrola
     prošla i s rozbitým skóre — přistiženo sabotáží.
     FORMULE SE PŘESTĚHOVALA z js/main.js (demand) do cenového modelu
     (js/ceny.js, poptavka), protože ji od té doby počítá sestavení do dat
     — viz scripts/test-poptavka.mjs. Kontrola jde za ní: dokud měřila
     main.js, měřila po přestěhování prázdno, a to je ta nejtišší vada,
     jakou zkouška může mít. */
  const cenyZdroj = readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8');
  const zacSkore = cenyZdroj.indexOf('function poptavka(d, o)');
  const teloSkore = zacSkore >= 0 ? cenyZdroj.slice(zacSkore, zacSkore + 2600) : '';
  pravda('skóre pro doporučení nejistý odhad neodměňuje',
    teloSkore.length > 100 && /!o\.nejisty/.test(teloSkore),
    'v těle poptavka() v js/ceny.js se na nejistotu nekouká');
  /* A že si ho web opravdu bere odtud, ne z vlastní kopie. */
  pravda('výpis si skóre bere z modelu nebo z dat, vlastní kopii nemá',
    /MODEL\.poptavka\(d\)/.test(main) && /typeof d\.dm === 'number'/.test(main),
    'js/main.js nikde nevolá MODEL.poptavka ani nečte předpočítané d.dm');
  pravda('filtr „pod obvyklou cenou" nejistý odhad nepustí', /!od\.nejisty/.test(main));
  /* Čte se TĚLO funkce, ne doslovný tvar podmínky. Dřív tu stál přesný
     opis zdrojového řádku — a rozbilo ho přidání další podmínky do téže
     závorky, přestože záměr („nejistý odhad se neřadí nahoru") platil
     dál. Test, který spadne po správné změně, učí člověka testy obcházet. */
  {
    const zac = main.indexOf('var slevaVal = function');
    const teloRazeni = zac >= 0 ? main.slice(zac, zac + 400) : '';
    pravda('řazení podle slevy nejistý odhad nebere',
      teloRazeni.length > 50 && /!o\.nejisty/.test(teloRazeni) && /!o\.pochybna/.test(teloRazeni)
        && /podOdhadem/.test(teloRazeni),
      'v těle slevaVal() se na nejistotu nebo pochybnost nekouká');
  }
  pravda('odznak na kartě u nejistého odhadu netvrdí slevu', /_od\.nejisty && _od\.podOdhadem >= 25/.test(main));
  pravda('rádce u nejistého odhadu nemluví o příležitosti', /o\.nejisty && o\.podOdhadem >= 25/.test(radce));
}

/* ---- Cena za metr u spoluvlastnického podílu ----------------------
 *
 * Nejnebezpečnější číslo na webu: u podílu stojí v inzerátu výměra CELÉ
 * parcely, ale cena jen za zlomek. Kdo dělí cenu celou výměrou, dostane
 * číslo, které neplatí pro nikoho — a přesně podle něj se řadilo
 * „Nejlepší cena/m²" a filtrovalo „do X Kč/m²".
 *
 * Skutečný případ z Prahy: lesní pozemek za 579 000 Kč se 7 770 m²
 * svítil jako 75 Kč/m², tedy nejlevnější z prvních pěti nabídek. Je to
 * ale podíl 1/13 — kupujícímu připadne 598 m² a platí 969 Kč/m². Ve
 * skutečnosti NEJDRAŽŠÍ z té pětice. Pořadí bylo přesně obrácené, a to
 * u čísla, kvůli kterému lidé na web chodí.
 */
{
  const les = { price: 579000, area: 7770, podil: true, zlomek: '1/13', druh: 'lesní pozemek', type: 'sale' };
  const cely = { price: 809000, area: 5394, druh: 'trvalý travní porost', type: 'sale' };
  const pul = { price: 149000, area: 1305, podil: true, zlomek: '1/2', druh: 'orná půda', type: 'sale' };
  const neznamy = { price: 100000, area: 2000, podil: true, druh: 'orná půda', type: 'sale' };

  je('podíl 1/13 se počítá z výměry, která kupci připadne',
    Math.round(PK_CENY.zaMetr(les)), 969);
  je('celý pozemek se počítá beze změny', Math.round(PK_CENY.zaMetr(cely)), 150);
  je('podíl 1/2 taky', Math.round(PK_CENY.zaMetr(pul)), 228);
  /* Raději žádné číslo než číslo, o kterém víme, že neplatí. */
  je('u podílu neznámé velikosti se cena za metr neurčuje',
    PK_CENY.zaMetr(neznamy), null);
  je('a výměra, která kupci připadne, taky ne',
    PK_CENY.vymeraVCene(neznamy), null);

  /* A hlavně: pořadí. Tohle je to, co člověk na webu uvidí. */
  pravda('podíl už se neřadí před celý pozemek, který je levnější',
    PK_CENY.zaMetr(les) > PK_CENY.zaMetr(cely),
    `podíl ${Math.round(PK_CENY.zaMetr(les))} Kč/m², celý pozemek ${Math.round(PK_CENY.zaMetr(cely))} Kč/m² — podíl je dražší, nesmí být první`);

  /* Nesmysly nesmí projít: zlomek větší než celek, nula ve jmenovateli. */
  je('zlomek větší než celek se nebere', PK_CENY.zlomekPodilu({ podil: true, zlomek: '3/2' }), null);
  je('ani nula ve jmenovateli', PK_CENY.zlomekPodilu({ podil: true, zlomek: '1/0' }), null);
  je('a u nepodílu je zlomek celý', PK_CENY.zlomekPodilu({ price: 1, area: 1 }), 1);

  /* Číslo přepočtené z podílu se nesmí tvářit jako obyčejná cena za metr —
     u něj musí být řečeno, odkud se vzalo. */
  pravda('u přepočteného čísla je vysvětlení', /podíl/i.test(PK_CENY.zaMetrPopis(les)),
    'přepočtená cena za metr se ukazuje bez vysvětlení, odkud se vzala');
  je('u celého pozemku žádné vysvětlení netřeba', PK_CENY.zaMetrPopis(cely), '');
}

/* ---- A používá to i mapa a stránka pozemku ------------------------- */
{
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const poz = readFileSync(new URL('../js/pozemek.js', import.meta.url), 'utf8');
  /* Dokud se cena za metr počítala na pěti místech ručně, stačilo opravit
     čtyři. Tohle hlídá, že se dělí celou výměrou UŽ NIKDE. */
  pravda('mapa si cenu za metr nepočítá sama', !/d\.price \/ d\.area/.test(main),
    'v js/main.js se zase někde dělí cena celou výměrou — u podílu to dá číslo, které neplatí');
  pravda('ani stránka pozemku', !/d\.price \/ d\.area/.test(poz),
    'v js/pozemek.js se zase někde dělí cena celou výměrou');
  pravda('obě berou výpočet z cenového modelu',
    /PK_CENY[\s\S]{0,40}zaMetr/.test(main) && /PK_CENY[\s\S]{0,40}zaMetr/.test(poz));
}

/* ---- Kde se mluví o SLEVĚ, musí se koukat na podíl ---------------
 *
 * Cenový model podíl nezahazuje: odhad vydá a označí ho příznakem
 * `podil` — a u sebe má napsáno, že „tam, kde se o slevě mluví, se na
 * něj musí koukat". Jenže koukalo se jen na kartách u štítku
 * „−X % proti okolí". Čtyři další místa ne:
 *   • filtr „Pod obvyklou cenou" (a totéž slovo ve větě),
 *   • řazení podle slevy,
 *   • body za slevu ve skóre doporučení,
 *   • titulek „NEJVÝHODNĚJŠÍ DNES" na úvodní stránce.
 *
 * Změřeno na ostrých datech: ve filtru „pod obvyklou cenou" bylo 127
 * podílů ze 437 (29 %) a body za slevu dostávalo 110 podílů z 280
 * (39 %) — web je tedy sám doporučoval nahoru. Sleva u podílu přitom
 * vzniká tím, že se cena za zlomek poměřuje výměrou CELÉ parcely.
 */
{
  /* 1) Model dál dělá, co má: odhad u podílu vydá a označí ho. Kdyby ho
     zahodil, tenhle oddíl by „prošel" úplně bez zásluhy — proto se to
     kontroluje dřív než cokoli dalšího. */
  const BEZNE = pole(12, (i) => ({
    place: 'B' + i, okres: 'Kolín', type: 'sale', druh: 'orná půda',
    area: 10000, price: 500000,           // 50 Kč/m²
  }));
  const POLOVINA = { place: 'Podíl', okres: 'Kolín', type: 'sale', druh: 'orná půda',
    area: 10000, podil: true, zlomek: '1/2', price: 300000 };   // 30 Kč/m² z celé výměry
  const m = PK_CENY.postav([...BEZNE, POLOVINA], OKRES_KRAJ);
  const oP = m.odhad(POLOVINA);
  pravda('model u podílu odhad pořád vydá', !!oP, 'odhad zmizel — pak tenhle oddíl nic neměří');
  pravda('a označí ho příznakem podil', !!oP && oP.podil === true, JSON.stringify(oP));
  pravda('a je to sleva, které by si web jinak všiml', !!oP && oP.podOdhadem >= 15,
    `podOdhadem ${oP && oP.podOdhadem} % — zkušební podíl je moc drahý, test by nic neměřil`);

  /* 2) A teď na SKUTEČNÝCH datech, přes týž výpočet, jaký má web. */
  const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const M = PK_CENY.postav(DATA);
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const radce = readFileSync(new URL('../js/radce.js', import.meta.url), 'utf8');

  const podily = DATA.filter((x) => x.podil);
  pravda(`v datech je dost podílů, aby to něco znamenalo (${podily.length})`, podily.length >= 50);

  const podObvyklou = (d) => {
    const o = M.odhad(d);
    return !!(o && o.podleVelikosti && !o.nejisty && !o.podil && o.podOdhadem >= 15);
  };
  je('žádný podíl není „pod obvyklou cenou"', podily.filter(podObvyklou).length, 0);

  /* 3) Ale hlavně: chová se tak OPRAVDU web? Výpočet výš je jen opis.
     Kdyby se v js/main.js na příznak nekoukalo, tenhle oddíl by prošel
     a nezměnilo by se nic. Proto se čte zdroj: každé místo, které mluví
     o `podOdhadem`, musí v téže podmínce řešit i podíl. Tohle je ta
     kontrola, která chytí i PÁTÉ takové místo, až vznikne. */
  /* POZNÁMKY SE MUSÍ ODSTRANIT. Jinak hlídač uklidní vlastní komentář:
     nad podObvyklou() je odstavec vysvětlující, proč se na podíl kouká —
     a slovo „podil" v něm stačilo na to, aby kontrola prošla i s úplně
     odstraněnou podmínkou. Přistiženo sabotáží; bez tohohle kroku by
     hlídač chytil tři místa ze čtyř a to čtvrté zamlčel. */
  /* Skenují se OBA soubory, které o slevě mluví. Páté takové místo se
     našlo právě v rádci (js/radce.js): u podílu říkal zeleně „může to
     být příležitost" — 66 nabídek ze 186 (35 %). */
  const zdrojeSlevy = { 'js/main.js': main, 'js/radce.js': radce };
  const ocisti = (t) => t
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + ' ');
  const hrisnici = [];
  let rozhodnuti = 0;
  Object.keys(zdrojeSlevy).forEach((jmeno) => {
    /* Okno se počítá jen přes ŘÁDKY KÓDU. Poznámky se sice vymažou, ale
       pořád zabírají řádky — a dlouhý komentář nad větví pro podíl tak
       okno „snědl" a hlídač hlásil místo, které je podílem odbavené
       o kousek výš. Čísla řádků zůstávají původní, ať se dá nález najít. */
    const kod = ocisti(zdrojeSlevy[jmeno]).split('\n')
      .map((r, i) => ({ t: r.trim(), c: i + 1 }))
      .filter((x) => x.t !== '');
    const radky = kod.map((x) => x.t);
    kod.forEach((zaznam, i) => {
      const r = zaznam.t;
      const t = r;
    /* Hlídá se jen místo, kde se podle slevy ROZHODUJE — tedy porovnání
       (`podOdhadem >= 25`) nebo dosazení jako hodnoty k řazení
       (`podOdhadem || 0`). Vypsání čísla do textu odznaku uvnitř už
       ohlídané podmínky sem nepatří; ověřeno, že jinak hlásí tři místa,
       která podíl řeší o pár řádků výš. */
      if (!/podOdhadem\s*(?:[<>]=?|===?|\|\|)/.test(t)) return;
      rozhodnuti++;
      /* Okno čtrnácti řádků zpět. Podmínky i celé větve, které podíl
         odbaví dřív (a tím ho z dalších větví vyloučí), bývají delší než
         pár řádků; při osmi hlásil hlídač i místo, které je za osmnáct
         řádků dlouhou větví pro podíl. */
      /* Hledá se od začátku OBKLOPUJÍCÍ FUNKCE, ne v okně pevné délky.
         Větev pro podíl často končí `return`, takže všechno za ní je už
         podílu prosté — a to se počtem řádků vyjádřit nedá. Okno se
         zkoušelo (osm i čtrnáct řádků) a pokaždé hlásilo místo, které je
         odbavené o kousek výš. Je to volnější síto: stačí, že se funkce
         o podíl někde stará. Že se stará SPRÁVNĚ, hlídají kontroly na
         skutečných datech výš. */
      let zacFn = 0;
      /* Jen POJMENOVANÁ deklarace na začátku řádku. Na `var cis = function`
         uvnitř větve se scan zastavoval a ukazoval pak na kus vlastního
         těla — hlásil tedy místo, které je o osm řádků výš odbavené. */
      for (let j = i; j >= 0; j--) if (/^function\s+\w+\s*\(/.test(radky[j])) { zacFn = j; break; }
      const telo = radky.slice(zacFn, i + 2).join(' ');
      if (!/\bpodil\b/.test(telo)) hrisnici.push(`${jmeno}:${zaznam.c}: ${t.slice(0, 90)}`);
    });
  });
  pravda('hlídá se aspoň pár míst (jinak by vzorek nic nenašel)', rozhodnuti >= 5,
    `nalezeno jen ${rozhodnuti} rozhodnutí podle slevy`);
  je('každé místo, které rozhoduje podle slevy, řeší i podíl', hrisnici, []);
}

console.log('\nCenový model — odhad obvyklé ceny a věrohodnost');
/* --- ODZNAK A RÁDCE SI NESMÍ ODPOROVAT ------------------------------
 * Percentil bral pozemky téhož druhu z CELÉ republiky, odhad jen
 * z okresu a kraje. Na jedné obrazovce pak stálo „Vyšší cena — dražší
 * než 78 % podobných" a hned pod tím „o 26 % pod obvyklou cenou
 * v okrese Praha-západ". Změřeno: ze 1 403 odznaků by 410 (33 %) při
 * místním srovnání vyšlo jinak, a devět si odporovalo viditelně.
 */
{
  const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const M = PK_CENY.postav(DATA);

  const sOdznakem = DATA.filter((d) => M.percentil(d));
  je(`odznak dostane dost nabídek (${sOdznakem.length})`, sOdznakem.length > 300, true);

  /* 1) Musí být vidět, s čím se srovnávalo. Bez toho se „dražší než
        78 % podobných pozemků" čte jako „než pozemky v okolí". */
  const bezMista = sOdznakem.filter((d) => {
    const p2 = M.percentil(d);
    return !p2.uroven || !p2.kde || (p2.uroven !== 'okres' && p2.uroven !== 'kraj');
  });
  je('u každého odznaku se ví, s čím se srovnával', bezMista.length, 0);

  /* 2) Srovnávací skupina je MÍSTNÍ. Kontroluje se to tím, že se
        z ní vezme jméno a ověří, že sedí na okres nebo kraj pozemku. */
  const cizi = sOdznakem.filter((d) => {
    const p2 = M.percentil(d);
    if (p2.uroven === 'okres') return p2.kde !== d.okres;
    return p2.kde !== PK_CENY.OKRES_KRAJ[d.okres];
  });
  je('a je to okres nebo kraj TOHO pozemku, ne cizí', cizi.length, 0);

  /* A TEĎ DŮKAZ CHOVÁNÍM, ne jen podle nálepky. Předchozí kontrola se
     ptá, co model o srovnání TVRDÍ — to se dá napsat i tehdy, když se
     ve skutečnosti srovnává celostátně. (Přišlo se na to sabotáží:
     stačilo podstrčit celostátní pole a nechat nálepku „okres", a
     testy mlčely.)
     Tohle je nepodvratné: dva pozemky se STEJNOU cenou za metr, ale
     v okresech s různou cenovou hladinou, musí dostat RŮZNÝ percentil.
     Při celostátním srovnání by dostaly tentýž. */
  {
    const g = 'Orná půda';
    const pom = {};
    DATA.forEach((d) => {
      if (d.type !== 'sale' || !(d.area > 0) || !(d.price > 0)) return;
      if (PK_CENY.druhGroup(d.druh) !== g || !d.okres) return;
      (pom[d.okres] = pom[d.okres] || []).push(d.price / d.area);
    });
    /* PRÁH MUSÍ BÝT TEN, KTERÝ POUŽÍVÁ MODEL. Stálo tu 12, kdežto model
       počítá percentil z okresu až od PK_CENY.DOST_NABIDEK (25) nabídek —
       pod tím sáhne po kraji nebo po celé ČR. Zkouška si tedy mohla
       vybrat okres, pro který model žádnou vlastní hladinu nemá, a pak
       porovnávala tutéž rozdělovací křivku se sebou. Přesně to se stalo
       13. 10.: Česká Lípa 82 % vs Brno-město 83 %, tedy opačně, než má
       vyjít — ne proto, že by model lhal, ale protože Brno-město má
       v tomhle druhu míň nabídek, než model potřebuje. */
    /* A JEN OKRESY, KDE VERDIKT OPRAVDU VZNIKNE. Od 23. 10. se hladina,
       kterou drží jediný inzerent, nepoužije (MEZ_JEDEN_INZERENT
       v js/ceny.js) — a protože jeden velkoobchodník drží skoro polovinu
       dat, nejlevnější a nejdražší okres podle `pom` může být zrovna
       z těch mlčících. Pak se porovnávala dvě prázdna a kontrola padla
       na vadu, která žádná nebyla. Vybírá se proto měřením: zkušební
       pozemek musí v tom okrese dostat percentil. */
    const maVerdikt = (okres) => !!M.percentil({ type: 'sale', druh: 'orná půda', area: 5000,
      price: Math.round(((pom[okres].slice().sort((x, y) => x - y)[pom[okres].length >> 1]) || 0) * 5000), okres });
    const hladiny = Object.keys(pom).filter((o) => pom[o].length >= PK_CENY.DOST_NABIDEK)
      .filter(maVerdikt)
      .map((o) => { const a2 = pom[o].slice().sort((x, y) => x - y); return { okres: o, med: a2[a2.length >> 1] }; })
      .sort((x, y) => x.med - y.med);
    if (hladiny.length >= 2) {
      const levny = hladiny[0], drahy = hladiny[hladiny.length - 1];
      je(`jsou okresy s jinou cenovou hladinou (${levny.okres} ${Math.round(levny.med)} vs ${drahy.okres} ${Math.round(drahy.med)} Kč/m²)`,
        drahy.med > levny.med * 1.5, true);
      /* Tentýž pozemek, jen jinde. Cena za metr uprostřed mezi oběma
         hladinami, ať v jednom okrese vyjde draze a v druhém levně. */
      const m2 = (levny.med + drahy.med) / 2;
      const vzor = { type: 'sale', druh: 'orná půda', area: 5000, price: Math.round(m2 * 5000) };
      const vLevnem = M.percentil(Object.assign({}, vzor, { okres: levny.okres }));
      const vDrahem = M.percentil(Object.assign({}, vzor, { okres: drahy.okres }));
      je('tentýž pozemek v levném a v drahém okrese dostane jiný percentil',
        !!(vLevnem && vDrahem) && vLevnem.pct !== vDrahem.pct, true);
      /* A ještě jednou totéž na výsledku: oba percentily musí stát na
         vlastním okrese. Kdyby jeden spadl na kraj, porovnávalo by se
         jablko s týmž jablkem. */
      if (vLevnem && vDrahem && vLevnem.uroven === 'okres' && vDrahem.uroven === 'okres') {
        je(`a v levnějším okrese vyjde dráž (${levny.okres} ${vLevnem.pct} % vs ${drahy.okres} ${vDrahem.pct} %)`,
          vLevnem.pct > vDrahem.pct, true);
      }
    }
  }

  /* 3) A hlavně: odznak a odhad nesmí říkat opak. Tohle je ta chyba,
        kterou by člověk viděl na jedné obrazovce. */
  const odporuje = sOdznakem.filter((d) => {
    const p2 = M.percentil(d), o = M.odhad(d);
    if (!o || !o.podleVelikosti || o.podil) return false;
    /* NEJEN „Vyšší cena". Dřív tu stálo `>= 65`, a tím kontrole propadl
       prostřední verdikt: „Cena je zhruba uprostřed" a pod tím „o 69 %
       níž" je na jedné obrazovce týž rozpor. Když odhad tiskne slevu,
       smí nad ní stát jen ten nízký verdikt. */
    const neniLevny = p2.pct > 35;
    const podObvyklou = o.podOdhadem >= 15;
    return neniLevny && podObvyklou;
  });
  je('žádný verdikt kromě „Výhodné ceny" nestojí nad radou „pod obvyklou"' +
    (odporuje.length ? ' — ' + odporuje.slice(0, 3).map((d) => `${d.place} (${d.okres}): percentil ${M.percentil(d).pct} %, pod odhadem ${M.odhad(d).podOdhadem} %`).join(' | ') : ''),
    odporuje.length, 0);

  /* 4) Opačný směr taky: „Výhodná cena" nad radou „nad obvyklou". */
  const naopak = sOdznakem.filter((d) => {
    const p2 = M.percentil(d), o = M.odhad(d);
    if (!o || !o.podleVelikosti || o.podil) return false;
    return p2.pct <= 35 && o.podOdhadem <= -15;
  });
  je('ani „Výhodná cena" nad radou, že je to nad obvyklou', naopak.length, 0);
}

/* ---------- Odhad se pro tutéž nabídku počítá jednou ----------
 *
 * odhad() je čistý výpočet: podruhé nad toutéž nabídkou vyjde totéž.
 * Volá se ale pořád dokola — naměřeno v prohlížeči 6 004 volání na 1 996
 * nabídek při načtení úvodní stránky a dalších ~1 500 při každé změně
 * filtru. Uvnitř se přitom filtrovalo a třídilo okolí, a to čtyřikrát,
 * i když se skoro vždycky použil hned první krok.
 *
 * Neměří se ČAS proti pevné mezi — ten na zatíženém stroji nic neřekne
 * (naučil jsem se to v témže sezení: táž stránka vyšla jednou na 51,
 * podruhé na 20 snímků). Měří se POMĚR dvou průchodů po sobě na tomtéž
 * stroji: druhý musí být řádově rychlejší, jinak se nepamatuje nic.
 * A hlavně: musí vyjít TOTÉŽ. Zapamatovaná odpověď, která se liší, by
 * byla horší než pomalý výpočet. */
{
  const vzorek = [...KOLIN, ...KUTNA, DRAZBA, ...DALSI_DRAZBY];
  const m = PK_CENY.postav(vzorek, OKRES_KRAJ);
  const prvni = [], druhy = [];
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 40; i++) for (const d of vzorek) prvni.push(JSON.stringify(m.odhad(d)));
  const t1 = process.hrtime.bigint();
  for (let i = 0; i < 40; i++) for (const d of vzorek) druhy.push(JSON.stringify(m.odhad(d)));
  const t2 = process.hrtime.bigint();
  const a = Number(t1 - t0) / 1e6, b = Number(t2 - t1) / 1e6;
  pravda(`je co měřit (${prvni.length} odhadů v průchodu, první trval ${a.toFixed(1)} ms)`,
    prvni.length >= 200 && a > 0, `odhadů ${prvni.length}, čas ${a} ms`);
  pravda('druhý průchod dá do posledního znaku totéž',
    prvni.join('|') === druhy.join('|'), 'zapamatovaná odpověď se liší od spočítané');
  /* První průchod počítá jen NA PRVNÍ OBRÁTKU (dál už se pamatuje), takže
     poměr celých průchodů by byl skoro 1. Porovnává se proto první
     obrátka proti zbytku — to je přesně to, co paměť mění. */
  const m2 = PK_CENY.postav(vzorek, OKRES_KRAJ);
  const s0 = process.hrtime.bigint();
  for (const d of vzorek) m2.odhad(d);
  const s1 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) for (const d of vzorek) m2.odhad(d);
  const s2 = process.hrtime.bigint();
  const naJedno1 = Number(s1 - s0) / vzorek.length;
  const naJedno2 = Number(s2 - s1) / (vzorek.length * 20);
  pravda(`opakovaný odhad je aspoň pětkrát levnější (${(naJedno1 / naJedno2).toFixed(1)}×)`,
    naJedno1 / naJedno2 >= 5, `poprvé ${Math.round(naJedno1)} ns, podruhé ${Math.round(naJedno2)} ns na nabídku`);
}

/* --- Hledání okolí: síto nesmí zaříznout nic z okruhu --------------
 *
 * Odhad bere deset nejbližších nabídek do 25 km. Procházet kvůli tomu
 * celé pásmo tři na tři přihrádky (přes sto šedesát kilometrů) je plýtvání,
 * takže se sousedi nejdřív přesívají podle rozdílu zeměpisných
 * souřadnic — ten je skoro zadarmo, kdežto skutečná vzdálenost stojí
 * šest goniometrických funkcí.
 *
 * TOHLE JE PRÁVĚ TO MÍSTO, KDE SE DÁ TIŠE UBRAT. Kdyby bylo síto
 * o kousek těsnější, než má být, odhad by se počítal z méně sousedů —
 * nic by nespadlo, jen by vycházela jiná čísla. Nejhůř je na tom
 * vzdálenost na VÝCHOD A ZÁPAD: stupeň zeměpisné délky měří na jihu
 * Česka asi 74 km, na severu už jen 70 — pevné číslo by tedy sedělo
 * jen někde. Zkouší se proto na obou krajích republiky a těsně pod
 * hranicí okruhu. */
{
  const KM_STUPEN = 111.32;
  /* Dva body, které jsou od sebe přesně na východ–západ danou vzdálenost. */
  const naVychod = (lat, km) => km / (KM_STUPEN * Math.cos(lat * Math.PI / 180));
  for (const [kde, lat] of [['na jihu Česka', 48.6], ['na severu Česka', 51.0]]) {
    /* Jedna nabídka uprostřed a jedenáct sousedů 24 km na východ — tedy
       uvnitř okruhu. Musí se najít (deset stačí) a odhad vyjít. */
    const krok = naVychod(lat, 24);
    const sousedi = [];
    for (let i = 0; i < 11; i++) {
      sousedi.push({ okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
        area: 10000, price: 600000, lat: lat, lng: 15 + krok + i * 0.0002 });
    }
    const stred = { okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
      area: 10000, price: 900000, lat: lat, lng: 15 };
    const m = PK_CENY.postav([stred, ...sousedi], OKRES_KRAJ);
    const o = m.odhad(stred);
    pravda(`soused 24 km na východ se ${kde} do okruhu počítá`,
      !!o && o.uroven === 'okoli',
      `odhad vyšel ${JSON.stringify(o)} — čekala se úroveň „okoli“; síto je užší než okruh 25 km`);
    /* A pojistka na druhou stranu: 40 km už je mimo okruh, tam odhad
       z okolí vzniknout nesmí — jinak by kontrola výš prošla i se sítem
       roztáhnutým do nekonečna a neměřila by nic. */
    const daleko = naVychod(lat, 40);
    const sousedi2 = [];
    for (let i = 0; i < 11; i++) {
      sousedi2.push({ okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
        area: 10000, price: 600000, lat: lat, lng: 15 + daleko + i * 0.0002 });
    }
    const stred2 = { okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
      area: 10000, price: 900000, lat: lat, lng: 15 };
    const m2x = PK_CENY.postav([stred2, ...sousedi2], OKRES_KRAJ);
    const o2 = m2x.odhad(stred2);
    pravda(`a soused 40 km daleko se ${kde} do okruhu nepočítá`,
      !o2 || o2.uroven !== 'okoli',
      `odhad se opřel o okolí přes 25 km: ${JSON.stringify(o2)}`);

    /* A TOTÉŽ NA SEVER A JIH. Síto má dvě meze, jednu pro každý směr,
       a zkouška, která klade sousedy jen na východ, tu druhou nehlídá
       vůbec — naměřeno: utáhnutí meze na šířku o pětinu neshodilo nic. */
    const krokS = 24 / KM_STUPEN;
    const sousediS = [];
    for (let i = 0; i < 11; i++) {
      sousediS.push({ okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
        area: 10000, price: 600000, lat: lat + krokS + i * 0.0002, lng: 15 });
    }
    const stredS = { okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
      area: 10000, price: 900000, lat: lat, lng: 15 };
    const oS = PK_CENY.postav([stredS, ...sousediS], OKRES_KRAJ).odhad(stredS);
    pravda(`soused 24 km na sever se ${kde} do okruhu počítá`,
      !!oS && oS.uroven === 'okoli',
      `odhad vyšel ${JSON.stringify(oS)} — síto na šířku je užší než okruh`);
    const dalekoS = 40 / KM_STUPEN;
    const sousediS2 = [];
    for (let i = 0; i < 11; i++) {
      sousediS2.push({ okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
        area: 10000, price: 600000, lat: lat + dalekoS + i * 0.0002, lng: 15 });
    }
    const stredS2 = { okres: 'Kolín', druh: 'Zemědělská půda', type: 'sale',
      area: 10000, price: 900000, lat: lat, lng: 15 };
    const oS2 = PK_CENY.postav([stredS2, ...sousediS2], OKRES_KRAJ).odhad(stredS2);
    pravda(`a soused 40 km na sever se ${kde} do okruhu nepočítá`,
      !oS2 || oS2.uroven !== 'okoli',
      `odhad se opřel o okolí přes 25 km: ${JSON.stringify(oS2)}`);
  }
}

/* --- S ČÍM SE PERCENTIL SROVNÁVAL, MUSÍ STÁT VE VĚTĚ -----------------
 *
 * Přihrádka percentilu je `type|druh|okres` — tedy JEN týž typ nabídky.
 * U dražby to znamená vyvolávací cenu proti vyvolávacím cenám, ne proti
 * tomu, za kolik se pozemky v okolí prodávají. Je to jiné tvrzení a web
 * ho na dvou místech vyslovoval jako to první:
 *
 *     stránka pozemku  „levnější než 78 % pozemků téhož druhu
 *                       V DRAŽBĚ v okrese Litoměřice (53 nabídek)"
 *     karta na mapě    „levnější než 78 % pozemků téhož druhu
 *                       v okrese Litoměřice (53 nabídek)"
 *
 * Naměřeno na ostrých datech: percentil z přihrádky dražeb dostane 62
 * nabídek, všech 62 v jediném okrese — na Litoměřicku, kde je dražeb
 * nejvíc. Týž pozemek tak o sobě na kartě a na své vlastní stránce
 * tvrdil dvě různé věci.
 *
 * Hlídají se obě strany: že je přihrádka opravdu podle typu (jinak by
 * ta věta být nemusela) a že ji všechna tři místa pojmenovávají jedním
 * společným kusem kódu. */
{
  const SYR = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  /* VZOREK SE STAVÍ, NE HLEDÁ. Dřív tahle kontrola procházela ostrá
     data a čekala aspoň pět nabídek mimo prodej, jejichž percentil
     vyjde na úrovni okresu. Byla to sázka na náhodu: percentil chce
     MIN_VZOREK (8) srovnání téhož TYPU v téže skupině druhu a okresu,
     a 29. 10. po noční aktualizaci robota zbylo 20 dražeb na 77 okresů
     — na osmičku v jedné skupině se nedostala ani jedna a zkouška
     spadla, ačkoli se na webu ani v modelu nic nezměnilo (dřív jich
     bylo 51).
     Staví se tedy takto: vezme se skupina druhu a okres s nejvíc
     prodeji, deset z nich se naklonuje jako dražba se stejnou cenou
     a model se postaví nad rozšířenou sadou. Měří se pořád TÁŽ věc —
     že percentil mimo prodej vyjde a že se vzorek bere jen z nabídek
     téhož typu — jen už to nezávisí na tom, co zrovna visí na webu. */
  /* ÚŘEDNĚ STANOVENÁ CENA SE DO PŘIHRÁDEK NEDOSTANE — a zkouška to
     musí počítat stejně jako model. Naměřeno 4. 11.: po zapojení
     ÚZSVM a po opravě výběru prodejů (§371) vyrostla státní půda na
     429 nabídek a největší skupina druhu a okresu už obsahovala
     i nabídku podle § 12. Zkouška ji naklonovala a čekala ji
     v přihrádce, model ji tam ale právem nepustil — vzorek vyšel 19
     z 20 a kontrola spadla na vlastní naivitě, ne na vadě modelu.
     Proto se tu filtruje `spravniCena` týmž pravidlem (je kvůli tomu
     vyvezené z js/ceny.js). */
  const uredni = (x) => !!(PK_CENY.spravniCena && PK_CENY.spravniCena(x));
  /* PRIHRADKU POJMENUJE MODEL, NE ZKOUSKA. Naměřeno 8. 11.: zkouška
     si klíč skládala sama jako `druhGroup(x.druh)|okres` a vyšla jí
     největší přihrádka „Jiný pozemek|Praha" se 664 nabídkami. Model
     ale od zapojení bytů a domů klíčuje podle skupinaNabidky(), a ta
     tu jednu přihrádku rozděluje na šest (Byt 596, Dům 49, Garáž 10,
     Komerční objekt 5, Areál 3, Jiný pozemek 1) a 57 nabídek do
     modelu nepustí vůbec (meritelnaVymera je u domu false, protože
     se neví, jestli uložené číslo je plocha parcely, nebo zastavěná).
     Prvních dvacet klonů proto padlo mezi domy, model je do žádné
     přihrádky nedal a percentil vyšel u NULY z dvaceti — zkouška
     hlásila vadu modelu, ačkoli vada byla v jejím vlastním klíči.
     Je to §436-třída: klíč, který zná jen zkouška. Bere se tedy
     skupinaNabidky() i vstupní síto meritelnaVymera() z modelu. */
  const doPrihradky = (x) => x.type === 'sale' && x.area > 0 && !!x.price && !!x.okres
    && !uredni(x) && PK_CENY.meritelnaVymera(x);
  const poSkupinach = new Map();
  for (const x of SYR) {
    if (!doPrihradky(x)) continue;
    const k = PK_CENY.skupinaNabidky(x) + '|' + x.okres;
    if (!poSkupinach.has(k)) poSkupinach.set(k, []);
    poSkupinach.get(k).push(x);
  }
  const nejvetsi = [...poSkupinach.values()].sort((a, b) => b.length - a.length)[0] || [];
  /* DVACET, A KAŽDÝ OD JINÉHO INZERENTA. Percentil chce v přihrádce
     aspoň deset nabídek, rozptyl cen (nejvyšší nad 1,2× nejnižší)
     a žádného převládajícího inzerenta. Prvních deset klonů zdědilo
     inzerenta po originálu, takže je ta poslední pojistka správně
     odmítla — je to §89, přihrádka držená jedním velkoobchodníkem.
     Klony se rozprostřou mezi pět inzerentů, aby ta pojistka nesedla.

     ČTYŘICET, NE DVACET. Percentil se nevyslovuje, když si odporuje
     s odhadem (viz pojistka v percentil() v js/ceny.js: tiskne-li
     odhad slevu, smí verdikt být jen ten nízký). Naměřeno 8. 11. na
     ostrých datech, kolik ze klonů verdikt dostane: 20 → 5, 30 → 9,
     40 → 17, 60 → 34. Při dvaceti klonech by kontrola stála přesně
     na meze pěti a padala by při každé noční obměně dat, aniž by se
     v modelu cokoli změnilo. Čtyřicet dává rezervu. */
  const KLONU = 40;
  const klony = nejvetsi.slice(0, KLONU).map((x, i) => Object.assign({}, x, {
    type: 'drazba', url: 'https://zkouska.invalid/drazba/' + i,
    inz: 'zkouska-inzerent-' + (i % 5),
  }));
  const M = PK_CENY.postav(SYR.concat(klony));
  let mimoProdej = 0, prvni = null;
  for (const o of klony) {
    const pc = M.percentil(o);
    if (!pc || pc.uroven !== 'okres') continue;
    mimoProdej++;
    if (!prvni) prvni = { o, pc };
  }
  pravda(`percentil mimo prodej se opravdu počítá (${mimoProdej} z ${klony.length} postavených)`,
    mimoProdej >= 5,
    `skupina ${nejvetsi.length} prodejů, naklonováno ${klony.length} dražeb — `
    + 'kdyby ani tak percentil nevyšel, je vada v modelu, ne v datech');
  if (prvni) {
    const VSE = SYR.concat(klony);
    const { o, pc } = prvni;
    let tehoTypu = 0, vsechTypu = 0;
    for (const x of VSE) {
      if (!(x.area > 0) || !x.price || uredni(x) || !PK_CENY.meritelnaVymera(x)) continue;
      if (PK_CENY.skupinaNabidky(x) !== PK_CENY.skupinaNabidky(o) || x.okres !== o.okres) continue;
      vsechTypu++;
      if (x.type === o.type) tehoTypu++;
    }
    pravda(`vzorek je jen z nabídek téhož typu (${o.type}: ${pc.sample} z ${vsechTypu})`,
      pc.sample === tehoTypu && tehoTypu < vsechTypu,
      `vzorek ${pc.sample}, téhož typu ${tehoTypu}, všech typů ${vsechTypu} — `
      + 'kdyby se srovnávalo přes typy, je věta „v dražbě" naopak zavádějící');
  }
  const cen = readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8');
  const mn = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const pz = readFileSync(new URL('../js/pozemek.js', import.meta.url), 'utf8');
  pravda('skupinu pojmenovává jedno místo (PK_CENY.skupinaText)',
    /function skupinaText/.test(cen) && /skupinaText: skupinaText/.test(cen));
  pravda('a dražbu i exekuci rozlišuje',
    PK_CENY.skupinaText('drazba') === 'v dražbě' && PK_CENY.skupinaText('sale') === 'v prodeji'
    && PK_CENY.skupinaText('exekuce') === 'v nabídce',
    `vyšlo ${PK_CENY.skupinaText('drazba')} / ${PK_CENY.skupinaText('sale')} / ${PK_CENY.skupinaText('exekuce')}`);
  for (const [jmeno, txt, kolik] of [['js/main.js', mn, 2], ['js/pozemek.js', pz, 1]]) {
    const n = (txt.match(/PK_CENY\.skupinaText\(/g) || []).length;
    pravda(`${jmeno} ji použije u každého verdiktu (${n}×)`, n >= kolik,
      `nalezeno ${n}, čekáno nejméně ${kolik} — verdikt bez skupiny tvrdí o dražbě něco, co neplatí`);
  }
  /* Přesné staré znění: „% podobných" bez typu. Kdyby se vrátilo, čte se
     jako srovnání s trhem. */
  for (const [jmeno, txt] of [['js/main.js', mn], ['js/pozemek.js', pz]]) {
    pravda(`${jmeno} už neříká jen „% podobných"`,
      !/%\s*podobných/.test(txt.replace(/\/\*[\s\S]*?\*\//g, ' ')),
      'bez typu nabídky je to u dražby nepravda');
  }
}

/* --- O ÚŘEDNĚ STANOVENÉ CENĚ SE VERDIKT NEVYNÁŠÍ ---------------------
 *
 * Do srovnávacích přihrádek se státní půda podle § 12 nedostane (to tu
 * hlídá scripts/test-statistika.mjs) — ale POČÍTAT se pro ni verdikt
 * dal dál, a vycházel z toho nesmysl: cenu, kterou stanovil úřad,
 * srovnanou s nabídkovými cenami na trhu. Naměřeno před opravou na
 * ostrých datech:
 *
 *     percentil („Výhodná cena, levnější než 98 %")    162 z 204
 *     blok odhadu s tučným „o N % níž"                 154
 *     karta na mapě „ověřit cenu" / „cena k ověření"   136 + 11
 *     body za slevu v doporučení (plných 45)             2
 *
 * Ověřeno v prohlížeči: pozemek-nymburk-velke-vykleky-1ahu3b2.html
 * tiskl „Výhodná cena — levnější než 98 % pozemků téhož druhu v prodeji
 * v okrese Nymburk", k tomu „Nabídková cena 5 057 Kč" a „o 82 % níž —
 * takový rozdíl bývá spoluvlastnický podíl nebo jiná výměra, ověřte si
 * to". Ani jedna z těch tří vět nebyla pravda a web si přitom na
 * cena-pozemku.html sám vysvětluje, proč. */
{
  const SYR2 = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const M2 = PK_CENY.postav(SYR2);
  const spu = SYR2.filter((o) => PK_CENY.spravniCena(o));
  pravda(`nabídek se správní cenou je dost na měření (${spu.length})` + procNeni(spu.length, 50),
    vzorekStaci(spu.length, 50), `jen ${spu.length} — kontroly níž by neměřily nic`);
  pravda('žádná z nich nedostane percentil', spu.every((o) => M2.percentil(o) === null),
    `s percentilem: ${spu.filter((o) => M2.percentil(o)).length}`);
  /* A že to NENÍ tím, že by percentil nefungoval vůbec. */
  const beznePct = SYR2.filter((o) => o.type === 'sale' && !PK_CENY.spravniCena(o) && M2.percentil(o));
  pravda(`u běžných nabídek percentil dál funguje (${beznePct.length})`, beznePct.length > 500,
    `jen ${beznePct.length} — výjimka zasáhla i trh`);
  /* Blok odhadu se u nich ukazuje, ale JINAK: řekne, co ta cena je, a že
     se s trhem nesrovnává. Tučné „o N % níž" v něm stát nesmí. */
  const fmt = (x) => String(x);
  const bloky = spu.map((o) => PK_CENY.blokOdhadu(M2, o, { fmt, esc: (x) => x, dlouhy: true })).filter(Boolean);
  pravda(`blok odhadu se u státní půdy pořád ukazuje (${bloky.length})` + procNeni(bloky.length, 50),
    vzorekStaci(bloky.length, 50),
    `jen ${bloky.length} — mlčet by znamenalo nenapsat ani to, co je na trhu`);
  pravda('ale netiskne tučnou slevu', bloky.every((b) => !/<b>o[\s\u00a0]\d+[\s\u00a0]% níž<\/b>/.test(b)),
    `se slevou: ${bloky.filter((b) => /<b>o[\s\u00a0]\d+[\s\u00a0]% níž<\/b>/.test(b)).length}`);
  pravda('a řekne, že cenu stanovil úřad podle § 12',
    bloky.every((b) => /§ 12/.test(b) && /nestanovil trh/.test(b)));
  pravda('cena se v něm nejmenuje „nabídková"',
    bloky.every((b) => /Cena stanovená úředně/.test(b) && !/Nabídková cena/.test(b)));
  /* Karta na mapě a řádek výpisu to musí říkat taky — a jedním jménem. */
  const mn2 = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const gen2 = readFileSync(new URL('./generate-region-pages.mjs', import.meta.url), 'utf8');
  pravda('karta na mapě má odznak „úřední cena (§ 12)"',
    /opp-urad/.test(mn2) && /úřední cena \(§ 12\)/.test(mn2));
  pravda('a řádek výpisu taky', /okr-urad/.test(gen2) && /úřední cena \(§ 12\)/.test(gen2));
  /* DOPORUČENÍ SE HLÍDÁ NA DVOU MÍSTECH ZVLÁŠŤ, A KAŽDÉ VE SVÉM TĚLE.
     Původně tu stála jedna podmínka na celý js/main.js — a ta prošla
     i se sabotáží, protože výraz `MODEL.spravniCena(d)` zůstal na tom
     DRUHÉM místě. Kontrola, která projde s rozbitým kódem, je horší než
     žádná, takže se každé tělo vyřízne a prohlíží samo. */
  function telo(zdroj, zacatek) {
    const i = zdroj.indexOf(zacatek);
    if (i < 0) return '';
    return zdroj.slice(i, i + 2600);
  }
  /* Skóre se počítá v js/ceny.js (poptavka), ne v js/main.js — viz
     poznámka u první kontroly skóre výš. */
  const ceny2 = readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8');
  const teloPoptavka = telo(ceny2, 'function poptavka(d, o) {');
  pravda('tělo poptavka() se našlo', /podOdhadem >= MEZ_SLEVA/.test(teloPoptavka),
    'bez něj by kontrola níž měřila prázdno');
  pravda('body za slevu se úřední ceně nedávají',
    /spravniCena\(d\)/.test(teloPoptavka.slice(0, teloPoptavka.indexOf('podOdhadem >= MEZ_SLEVA') + 200)),
    'bez té podmínky měly dvě takové nabídky plných 45 bodů, tedy mezi vším viditelným nejvíc');
  /* Pojistka u štítku se od té doby čte jinak: místo filtrování celého
     výpisu se pořadí seřadí podle skóre a hledá se první nabídka, která
     projde (jinak si web sahal po odhadu ceny pro všech dva tisíce
     nabídek, aby z nich vybral jednu). Obě podmínky tam ale zůstat musí,
     proto se tu nehledá doslovný tvar, ale OBĚ JMÉNA vlastností v témže
     těle — jak se jmenuje pomocná proměnná, je jedno. */
  const teloHot = telo(mn2, 'var hotIds = {};');
  pravda('a štítek „Doporučujeme" na ni nesedne ani přes pojistku',
    /spravniCena\(\w+\)/.test(teloHot) && /\.pochybna \|\| \w+\.nejisty/.test(teloHot),
    'pojistka u hotIds o úřední ceně nebo o nejistotě nevěděla');
}
/* ---- VÝMĚRA, KTERÁ UŽ JE PODÍLOVÁ ------------------------------
 *
 * `vymeraVCene` dělila `area × zlomek` vždycky. U jednoho zdroje je
 * ale uložená výměra UŽ ta podílová (inzerát vypíše parcely zvlášť
 * a ty jsou větší), takže se dělilo dvakrát: u podílu 1/2 vyšla cena
 * za metr dvojnásobná, u 3/20 sedminásobná. Doloženo aritmeticky na
 * 219 z 308 podílů s neuříznutým výpisem parcel; příznak
 * `vymera_podilu` nasazuje robot jen tam, kde to text dokazuje
 * (359 z 522 podílů v datech z 10. 10.).
 */
{
  const podil = { place: 'P', okres: 'Cheb', type: 'sale', druh: 'lesní pozemek',
    area: 1976, price: 29000, podil: true, zlomek: '1/2' };
  pravda('bez příznaku se cena za metr pořád dělí zlomkem (29 Kč/m²)',
    Math.round(PK_CENY.zaMetr(podil)) === 29, String(PK_CENY.zaMetr(podil)));
  pravda('s příznakem se nedělí a vyjde 15 Kč/m²',
    Math.round(PK_CENY.zaMetr({ ...podil, vymera_podilu: true })) === 15,
    String(PK_CENY.zaMetr({ ...podil, vymera_podilu: true })));
  pravda('výměra v ceně je pak ta uložená, ne její polovina',
    PK_CENY.vymeraVCene({ ...podil, vymera_podilu: true }) === 1976
    && PK_CENY.vymeraVCene(podil) === 988,
    `${PK_CENY.vymeraVCene({ ...podil, vymera_podilu: true })} / ${PK_CENY.vymeraVCene(podil)}`);
  /* A věta pod číslem nesmí tvrdit, že se přepočítávalo. */
  const popisS = PK_CENY.zaMetrPopis({ ...podil, vymera_podilu: true });
  const popisBez = PK_CENY.zaMetrPopis(podil);
  pravda('a vysvětlení u příznaku netvrdí, že se přepočítávalo',
    !/Přepočteno/.test(popisS) && /podílová/.test(popisS), popisS);
  pravda('kdežto bez příznaku to tvrdí dál', /Přepočteno/.test(popisBez), popisBez);
  /* Na ostrých datech: příznak tam je a ceny za metr spadly. Data se
     čtou tady vlastním načtením — blok s SYR2 je o kus níž a zkouška
     si nemá zavádět závislost na tom, v jakém pořadí bloky stojí. */
  const OSTRA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const sPriznakem = OSTRA.filter((o) => o.vymera_podilu);
  pravda(`v datech ten příznak je (${sPriznakem.length})`, sPriznakem.length >= 100,
    `jen ${sPriznakem.length} — kontrola níž by neměla co měřit`);
  const chybne = sPriznakem.filter((o) => {
    const z = /^(\d+)\/(\d+)$/.exec(String(o.zlomek || ''));
    if (!z) return true;
    return Math.round(PK_CENY.vymeraVCene(o)) !== o.area;
  });
  pravda('a u všech se výměra v ceně rovná uložené výměře',
    chybne.length === 0, `${chybne.length} výjimek`);
}

/* ---- SMLOUVA MEZI ROBOTEM A WEBEM O ZNAČCE „§ 12" ----------------
 *
 * Celé zacházení s úředně stanovenou cenou stojí na jedné větě, kterou
 * si robot SÁM píše do pole `extra`, a na výrazu, kterým ji web pak
 * poznává. Změřeno: všech 204 shod pochází z jediného doslovného
 * řetězce `prodej státní půdy (SPÚ, § 12)` ze scripts/fetch-opportunities.mjs
 * — takže žádný planý poplach z cizího inzertního textu nehrozí.
 *
 * ZA TO SE ALE PLATÍ TÍM, ŽE TO JE DOHODA NA SLOVO. Kdyby robot začal
 * psát třeba „SPU" bez diakritiky nebo „Státní pozemkový úřad", přestane
 * web na 204 nabídkách poznávat, že cenu stanovil úřad — a tiše se
 * vrátí všechno, co se 10. 10. opravovalo: odznak „výhodná cena",
 * percentil, srovnatelné pozemky, rádce i porovnávací tabulka. Nic
 * z toho by nespadlo: zkoušky té značky si ten řetězec OPISUJÍ u sebe
 * (např. scripts/test-statistika.mjs), takže by zůstaly zelené.
 *
 * Proto se tu čte řetězec PŘÍMO Z ROBOTA a zkouší se na všech kopiích
 * toho výrazu, které web má. Kopií je víc než jedna schválně: `isSPU`
 * v js/pozemek.js a `jeSPU` v generátoru odpovídají na jinou otázku
 * (má se odkázat na nabídku SPÚ), ale shodný výraz v nich zůstat musí,
 * jinak by stránka označila cenu za úřední a odkaz vedl jinam.
 */
{
  const vyrazy = [
    ['js/ceny.js', 'spravniCena'],
    ['js/pozemek.js', 'isSPU'],
    ['js/radce.js', 'rada o pachtýřích'],
    ['scripts/generate-region-pages.mjs', 'jeSPU'],
  ];
  const nalezene = [];
  for (const [soubor, kde] of vyrazy) {
    const src = readFileSync(new URL('../' + soubor, import.meta.url), 'utf8');
    const m = /\/((?:SP[ÚU]|)[^/\n]*st[áa]tn[íi] p[ůu]d[^/\n]*)\/i/.exec(src);
    nalezene.push({ soubor, kde, vyraz: m ? m[1] : null });
  }
  pravda(`výraz na úřední cenu se našel ve všech ${vyrazy.length} souborech`,
    nalezene.every((x) => x.vyraz),
    nalezene.filter((x) => !x.vyraz).map((x) => x.soubor).join(', '));
  const unikaty = [...new Set(nalezene.map((x) => x.vyraz))];
  pravda('a všechny kopie toho výrazu jsou shodné',
    unikaty.length === 1, JSON.stringify(nalezene));

  /* A teď to hlavní: ZNĚNÍ, KTERÉ ROBOT OPRAVDU PÍŠE. */
  const robot = readFileSync(new URL('../scripts/fetch-opportunities.mjs', import.meta.url), 'utf8');
  const znaceni = [...robot.matchAll(/extra:\s*'([^']*(?:SP[ÚU]|st[áa]tn[íi] p[ůu]d)[^']*)'/g)]
    .map((m) => m[1]);
  pravda(`v robotovi se našlo, co píše o státní půdě (${znaceni.length})`,
    znaceni.length >= 1, 'žádné `extra:` se zmínkou o SPÚ — kontrola níž by neměla co zkoušet');
  for (const text of znaceni) {
    pravda(`model pozná, co robot píše: „${text}"`,
      PK_CENY.spravniCena({ extra: text }) === true, 'spravniCena na tom nesedí');
    for (const x of nalezene) {
      if (!x.vyraz) continue;
      pravda(`a pozná to i ${x.kde} (${x.soubor})`,
        new RegExp(x.vyraz, 'i').test(text), `výraz ${x.vyraz} na „${text}" nesedí`);
    }
  }
}


/* ---- ŽEBŘÍČEK KRAJŮ MUSÍ BÝT ÚPLNÝ, NEBO PŘIZNAT, KDO V NĚM NENÍ ----

   Nahlášeno z průchodu webem: v žebříčku „Ceny po krajích" na
   cena-pozemku.html stálo třináct krajů ze čtrnácti a Praha chyběla,
   aniž by stránka řekla slovo. Kdo je z Prahy, prohlédl celý seznam
   a nenašel sebe.

   Důvod je správné pravidlo: zemědělská půda nad 500 Kč/m² se do ceny
   zemědělské půdy nepočítá (fakticky je to stavební parcela vedená jako
   „orná") a v Praze je takových většina — naměřeno 10 nabídek, z toho
   6 pod mezí, a na obvyklou cenu je potřeba aspoň 10. Pravidlo zůstává;
   co chybělo, bylo přiznání.

   Hlídá se tedy vztah, ne konkrétní počet: každý kraj, který má na webu
   vlastní stránku, musí být BUĎ v žebříčku, NEBO jmenovitě ve větě
   o tom, kdo v něm není. Kraj, který není ani tam, ani tam, je ta
   vada. */
{
  const htmlCeny = readFileSync(new URL('../cena-pozemku.html', import.meta.url), 'utf8');
  const bezZnacek = htmlCeny.replace(/<!--[\s\S]*?-->/g, ' ');
  const vZebricku = [...bezZnacek.matchAll(/class="cenk-kraj">([^<]+)</g)].map((m) => m[1].trim());
  /* PŘIZNANÉ KRAJE SE ČTOU Z OZNAČENÉHO PRVKU, NE ZE ZNĚNÍ VĚTY.
     Do 7. 11. se tahle zkouška chytala doslovného začátku („Jeden kraj
     tu není:</b>") a pak větu krájela na tečce a čárkách. Fungovalo to,
     dokud se ta věta nepřepsala — a přepsat se musela, protože byla
     dlouhá a majitel si na texty téhle stránky stěžoval. Hlídač, který
     drží znění, drží i jeho vady: pak se buď nesmí psát líp, nebo
     hlídač zrezaví.
     Co se hlídat MÁ, je tvrzení: každý kraj s vlastní stránkou je
     v žebříčku, nebo se o něm řekne, že v tabulce není. Proto si ta
     věta nese `data-chybi` se jmény oddělenými svislítkem — strojové
     pole vedle lidského textu, a každá strana může být psaná po svém. */
  const vetaChybi = /<p[^>]*class="[^"]*cenk-chybi[^"]*"[^>]*data-chybi="([^"]*)"[^>]*>([\s\S]*?)<\/p>/.exec(bezZnacek);
  const priznane = vetaChybi
    ? vetaChybi[1].split('|').map((x) => x.trim()).filter(Boolean) : [];
  const stranky = [...htmlCeny.matchAll(/href="(pozemky-[a-z0-9-]+-kraj\.html)"/g)].map((m) => m[1]);
  pravda(`žebříček krajů má řádky (${vZebricku.length})`, vZebricku.length >= 10,
    'v tabulce „Ceny po krajích" nejsou kraje: ' + vZebricku.join(', '));
  /* Jména se píšou třemi způsoby: „Ústecký kraj", „Kraj Vysočina"
     a „Praha". Porovnává se proto jméno bez slova „kraj" na obou
     stranách — bez toho zkouška hlásila jako chybějící i Vysočinu,
     která v žebříčku je. */
  const prvni = (x) => String(x).replace(/^kraj\s+/i, '').replace(/\s*kraj$/i, '').trim().toLowerCase();
  const pokryte = new Set([...vZebricku, ...priznane].map(prvni));
  const KRAJE = ['Praha', 'Středočeský', 'Jihočeský', 'Plzeňský', 'Karlovarský', 'Ústecký',
    'Liberecký', 'Královéhradecký', 'Pardubický', 'Vysočina', 'Jihomoravský', 'Olomoucký',
    'Zlínský', 'Moravskoslezský'];
  const mimo = KRAJE.filter((k) => {
    const soubor = 'pozemky-' + k.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') + '-kraj.html';
    if (!stranky.includes(soubor)) return false;      // kraj bez vlastní stránky sem nepatří
    return !pokryte.has(prvni(k));
  });
  pravda('každý kraj s vlastní stránkou je v žebříčku, nebo se přiznává, že v něm není',
    mimo.length === 0, 'ani v žebříčku, ani ve větě o chybějících: ' + mimo.join(', '));
  if (priznane.length) {
    /* DŮVOD SMÍ STÁT JINDE NA STRÁNCE. Patří k výhradám, a ty má tahle
       stránka schválně na jednom místě ve sbalené metodice — u tabulky
       je jen krátká věta. Hlídá se tedy, že důvod na stránce JE, ne
       že stojí zrovna v té větě. */
    pravda('a u chybějících je napsané PROČ',
      /aspoň \d+ nabídek/.test(bezZnacek) && /500/.test(bezZnacek),
      'věta o chybějících krajích neříká, jaká mez to způsobila');
  }
}

/* ---- CO ČLOVĚK HLEDÁ, STOJÍ NAHOŘE A NADPISY MAJÍ IKONU -----------
 *
 * Majitel se 7. 11. na tuhle stránku podíval a řekl dvě věci: že
 * nedává lidem, co by chtěli, a že tam nejsou „naše ikonky".
 *
 * První věta je o POŘADÍ. Člověk, který si přijde pro cenu pozemku,
 * chce cenu u SVÉ obce. Dokud stránka začínala celostátními průměry
 * a žebříčkem krajů, musel se k vyhledávání prorolovat — a statistika
 * mu přitom neřekla nic, co by použil. Karta „Kolik stojí půda u vás"
 * proto stojí jako první a až za ní jdou souhrny. To je tvrzení
 * o stránce, ne vkus, takže se dá hlídat: kdyby ji příští úprava
 * generátoru vrátila pod tabulky, nikdo si toho na statickém webu
 * nevšimne, dokud si nestěžuje další člověk.
 *
 * Druhá věta je o ZNAČENÍ. Každý nadpis sekce nese ikonu ze sady
 * (`#i-…` ze spritu na téže stránce) — a právě proto nesmí nést
 * ZÁROVEŇ tu bezejmennou vlasovou linku, kterou `.rules-sect > h2`
 * kreslí přes `::before`. Dvě značky vedle sebe jsou horší než jedna.
 * Hlídá se obojí: že ikona je, a že CSS tu linku u `.s-ik` vypíná. */
{
  const htmlC = readFileSync(new URL('../cena-pozemku.html', import.meta.url), 'utf8');
  const telo = htmlC.replace(/<!--[\s\S]*?-->/g, ' ');
  const vSade = new Set([...telo.matchAll(/<symbol id="(i-[a-z0-9-]+)"/g)].map((m) => m[1]));
  const nadpisy = [...telo.matchAll(/<h2([^>]*)>([\s\S]*?)<\/h2>/g)].map((m) => ({
    atr: m[1],
    vnitrek: m[2],
    id: (/id="([^"]+)"/.exec(m[1]) || [, ''])[1],
  }));

  pravda(`stránka má nadpisy sekcí (${nadpisy.length})`, nadpisy.length >= 5,
    'na cena-pozemku.html se nenašly nadpisy <h2> — zkouška by měřila prázdno');

  /* POŘADÍ: vyhledávání první, souhrny za ním. */
  const poradi = nadpisy.map((n) => n.id);
  const kdeHledani = poradi.indexOf('ceny-hledat-nadpis');
  pravda('karta „Kolik stojí půda u vás" na stránce je', kdeHledani >= 0,
    'nadpis #ceny-hledat-nadpis zmizel — kde si člověk zjistí cenu u sebe?');
  if (kdeHledani >= 0) {
    pravda('a stojí nad všemi souhrnnými kartami', kdeHledani === 0,
      'před vyhledáváním ceny u obce stojí: ' + poradi.slice(0, kdeHledani).join(', ')
        + ' — statistika se čte dřív než odpověď, kterou si člověk přišel pro');
  }

  /* ZNAČENÍ: ikona u každého nadpisu, a jen ta. */
  const bezIkony = nadpisy.filter((n) => !/\bs-ik\b/.test(n.atr)
    || !/<use href="#(i-[a-z0-9-]+)"/.test(n.vnitrek));
  pravda('každý nadpis sekce nese ikonu ze sady', bezIkony.length === 0,
    'bez ikony: ' + bezIkony.map((n) => n.id || n.vnitrek.slice(0, 30)).join(', '));

  const cizi = [];
  for (const n of nadpisy) {
    const m = /<use href="#(i-[a-z0-9-]+)"/.exec(n.vnitrek);
    if (m && !vSade.has(m[1])) cizi.push((n.id || '?') + ' → ' + m[1]);
  }
  pravda('a je to ikona, kterou sprite na té stránce opravdu má', cizi.length === 0,
    'nadpis odkazuje na ikonu, která ve spritu není: ' + cizi.join(', '));

  const styly = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  const vypnutaLinka = /\.rules-sect\s*>\s*h2\.s-ik::before\s*\{[^}]*display\s*:\s*none/.test(styly);
  pravda('a vlasová linka je u nadpisu s ikonou vypnutá', vypnutaLinka,
    'CSS nechává u .s-ik běžet `.rules-sect > h2::before` — nadpis by nesl dvě značky');
}

/* ---- ODHAD PŘIZNÁVÁ, JAK DALEKO MINE -------------------------------
 *
 * Číslo vedle percentilu se tvářilo přesněji, než jak to umíme: křížově
 * naměřený medián chyby je u orné půdy 22 %, u stavebního pozemku 35 %
 * a u „jiného pozemku" 284 %. Od 22. 10. to web u čísla říká — a tam,
 * kde je chyba přes polovinu, částku nevydává vůbec.
 *
 * Měří se tři věci, protože každá se může pokazit zvlášť:
 *   1) s naměřenou přesností se věta ukáže a rozmezí sedí na procento,
 *   2) BEZ ní se nic nevymýšlí (volající přesnost předat nemusí),
 *   3) nad mezí se částka netvrdí, ale percentil zůstává.
 */
{
  const PRESNA = { 'Orná půda': { ch: 20, z: 90, n: 100 } };
  const HROZNA = { 'Orná půda': { ch: 80, z: 10, n: 100 } };
  const vzorek = pole(12, (i) => ({
    place: 'Vzorkov', okres: 'Kolín', type: 'sale', druh: 'orná půda',
    area: 5000, price: 5000 * (60 + i), lat: 50 + i / 1000, lng: 15,
  }));
  const levny = { place: 'Levná', okres: 'Kolín', type: 'sale', druh: 'orná půda',
    area: 5000, price: 5000 * 40, lat: 50.004, lng: 15 };
  const fmt = (x) => String(x);
  const sPresnosti = PK_CENY.postav([...vzorek, levny], OKRES_KRAJ, PRESNA);
  const bezPresnosti = PK_CENY.postav([...vzorek, levny], OKRES_KRAJ);
  const sHroznou = PK_CENY.postav([...vzorek, levny], OKRES_KRAJ, HROZNA);

  const bS = PK_CENY.blokOdhadu(sPresnosti, levny, { fmt, esc: (x) => x });
  const bB = PK_CENY.blokOdhadu(bezPresnosti, levny, { fmt, esc: (x) => x });
  const bH = PK_CENY.blokOdhadu(sHroznou, levny, { fmt, esc: (x) => x });

  pravda('u odhadu stojí, jak daleko obvykle mine', /mine odhad typicky o <b>20/.test(bS), bS.slice(-200));
  const o = sPresnosti.odhad(levny);
  const dolni = Math.round(o.zaM2 * 0.8), horni = Math.round(o.zaM2 * 1.2);
  pravda('a rozmezí odpovídá tomu procentu (' + dolni + '–' + horni + ' Kč/m²)',
    bS.indexOf(String(dolni)) >= 0 && bS.indexOf(String(horni)) >= 0, bS.slice(-200));
  pravda('bez naměřené přesnosti se žádná nejistota nevymýšlí',
    bB.indexOf('mine odhad typicky') < 0, bB.slice(-160));
  pravda('nad mezí chyby se částka netvrdí', bH.indexOf('neuvádíme') >= 0, bH.slice(0, 200));
  pravda('a je u toho napsané proč', /Proto u tohoto druhu obvyklou cenu neuvádíme/.test(bH), bH.slice(-220));
  pravda('percentilový verdikt tím netrpí — ten se o model neopírá',
    sHroznou.percentil(levny) != null && sPresnosti.percentil(levny) != null,
    'percentil u nepřesného druhu zmizel, a to je chyba: řadí se podle cen, ne podle modelu');
  /* A pojistka proti bezzubosti: mez musí být mezi těmi dvěma vzorky. */
  pravda('mez chyby leží mezi 20 % a 80 % (jinak by ta dvojice neměřila nic)',
    sPresnosti.MEZ_CHYBA_DRUHU > 20 && sPresnosti.MEZ_CHYBA_DRUHU < 80,
    'MEZ_CHYBA_DRUHU = ' + sPresnosti.MEZ_CHYBA_DRUHU);
}

/* ---- PAMĚŤ NA SKUPINU DRUHU ------------------------------------
 *
 * druhGroup() je čistá funkce jednoho textu a volá se nesrovnatelně
 * častěji, než kolik má různých vstupů: naměřeno 3 954 volání na
 * 13 různých hodnot `druh` při jednom načtení úvodní stránky. Od té
 * doby si výsledek pamatuje — a paměť je přesně to místo, kde se dá
 * potichu změnit odpověď.
 *
 * NAPOPRVÉ JSEM PAMĚŤ NAPSAL JAKO OBYČEJNÝ OBJEKT a druh „constructor"
 * z ní vytáhl funkci Object, „__proto__" prototyp a „toString" funkci.
 * Druhy přicházejí z dat, ne z našeho kódu, takže by takový text šel do
 * stránky — a ne jako text. Proto se tu zkouší i tahle jména.
 */
{
  /* Porovnává se s formulí OPSANOU V TÉHLE ZKOUŠCE, ne s funkcí samou —
     kdyby se tu volal týž kód, neporovnávalo by se nic. */
  const skupina = (s) => {
    s = (s || '').toLowerCase();
    if (s.indexOf('les') !== -1) return 'Lesní pozemek';
    if (s.indexOf('stavební') !== -1 || s.indexOf('zastav') !== -1) return 'Stavební / zastavěná';
    if (s.indexOf('orná') !== -1) return 'Orná půda';
    if (s.indexOf('zahrad') !== -1) return 'Zahrada';
    if (s.indexOf('travní') !== -1 || s.indexOf('louk') !== -1 || s.indexOf('pastvin') !== -1) return 'Louka / travní porost';
    if (s.indexOf('vinice') !== -1 || s.indexOf('sad') !== -1) return 'Vinice / sad';
    if (s.indexOf('ostatní') !== -1) return 'Ostatní plocha';
    return 'Jiný pozemek';
  };
  const ZRADNA = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf',
    'undefined', 'null', '', 'LES', 'Orná Půda'];
  const NAB = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const zData = [...new Set(NAB.map((o) => o.druh))];
  const vzorky = zData.concat(ZRADNA).concat([null, undefined]);
  let lisi = [];
  let neText = [];
  const zkus = () => {
    for (const v of vzorky) {
      const vyslo = PK_CENY.druhGroup(v);
      if (typeof vyslo !== 'string') neText.push(JSON.stringify(v) + ' → ' + typeof vyslo);
      else if (vyslo !== skupina(v)) lisi.push(JSON.stringify(v) + ': ' + vyslo + ' místo ' + skupina(v));
    }
  };
  zkus();
  pravda(`skupina druhu vyjde u všech ${vzorky.length} vzorků jako dřív`,
    lisi.length === 0, lisi.slice(0, 3).join(' | '));
  pravda('a vždycky jako TEXT, i u jmen z prototypu (constructor, __proto__, toString)',
    neText.length === 0, neText.slice(0, 3).join(' | ')
    + ' — paměť na skupinu druhu dědí jména z prototypu; má to být Map, ne objekt');
  /* A ZA STROPEM PAMĚTI — V ČISTÉ INSTANCI MODELU. Nad stropem se počítá
     bez pamatování, a to je cesta, kterou nikdo nikdy nevyzkouší: druhů
     je v datech třináct, stropu pět set.
     NAPOPRVÉ JSEM TO NAPSAL ŠPATNĚ a přistihla to sabotáž. Přetekl jsem
     strop a pak zkoušel TYTÉŽ vzorky jako výš — jenže ty už v paměti
     ležely z prvního průchodu, takže se odpovídalo z ní a za stropem se
     nikdy nic nespočítalo. Sabotáž „nad stropem vracej Zahradu" prošla.
     Teď se model načte znovu do vlastního okna (čistá paměť), strop se
     přeteče NEJDŘÍV a vzorky se zkoušejí teprve potom — tedy poprvé
     a bez pamatování. */
  {
    const okno2 = {};
    new Function('window', readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8'))(okno2);
    const C2 = okno2.PK_CENY;
    pravda('model se načetl i do vlastního okna (čistá paměť)',
      !!(C2 && typeof C2.druhGroup === 'function'), 'bez něj se za stropem neměří nic');
    if (C2 && C2.druhGroup) {
      for (let i = 0; i < 600; i++) C2.druhGroup('vymyslene-' + i);
      const lisi2 = [], neText2 = [];
      for (const v of vzorky) {
        const vyslo = C2.druhGroup(v);
        if (typeof vyslo !== 'string') neText2.push(JSON.stringify(v) + ' → ' + typeof vyslo);
        else if (vyslo !== skupina(v)) lisi2.push(JSON.stringify(v) + ': ' + vyslo + ' místo ' + skupina(v));
      }
      pravda(`a za přeteklým stropem taky, poprvé a bez pamatování (${vzorky.length} vzorků)`,
        lisi2.length === 0 && neText2.length === 0,
        (lisi2.concat(neText2)).slice(0, 3).join(' | '));
      /* A ŽE TEN STROP VŮBEC JE. Bez téhle kontroly se dal zrušit a nic
         by se nezměnilo — zkoušel jsem to sabotáží a prošla. Paměť má po
         šesti stech vymyšlených druzích stát na stropu, ne nad ním. */
      const kolik = typeof C2.druhPametKolik === 'function' ? C2.druhPametKolik() : null;
      pravda('a paměť na skupinu druhu má strop, který drží (nejvýš 500 záznamů)',
        kolik !== null && kolik <= 500 && kolik >= 100,
        'v paměti je ' + kolik + ' záznamů po 600 vymyšlených druzích — '
        + 'strop chybí nebo je jinde, než říká komentář v js/ceny.js');
    }
  }
}

/* ---- TŘI SLEPÁ MÍSTA, KTERÁ UKÁZAL SABOTÁŽNÍ STROJ --------------
 *
 * Sabotáž 4. 11.: obrácené porovnání, `&&` za `||` a posunutá
 * konstanta prošly v js/ceny.js bez povšimnutí. Všechny tři sedí na
 * čísle, které web tiskne jako Kč/m², takže jsou věcné.
 */
{
  /* 1) VÝMĚRA NULA NENÍ VÝMĚRA. `hasArea` stojí na „je to číslo A je
        větší než nula"; po záměně && za || projde i nula — a cena za
        metr vyjde dělením nulou, tedy Infinity. Web by na kartě ukázal
        nekonečno, nebo (po zaokrouhlení) nesmysl. */
  je('pozemek s výměrou 0 nemá cenu za metr',
    PK_CENY.zaMetr({ area: 0, price: 500000 }), null);
  je('a ani s výměrou jako textem', PK_CENY.zaMetr({ area: '500', price: 500000 }), null);
  je('a ani se zápornou výměrou', PK_CENY.zaMetr({ area: -500, price: 500000 }), null);
  je('kdežto poctivá výměra cenu za metr dá',
    PK_CENY.zaMetr({ area: 1000, price: 500000 }), 500);

  /* 2) MEZ NEUVĚŘITELNÉ CENY je pevné číslo a má být vidět v obou
        kopiích pravidla (prohlížeč i rozesílání mailů). Posunutá
        konstanta znamená, že se na web dostane cena, o které jsme se
        shodli, že je to chyba v inzerátu. Hlídá se hodnota I hranice. */
  je('mez neuvěřitelné ceny je 30 000 Kč/m²', PK_CENY.MEZ_NEUVERITELNA, 30000);
  je('cena přesně na mezi se ještě ukáže',
    PK_CENY.zaMetr({ area: 1, price: 30000 }), 30000);
  je('a o korunu výš už ne', PK_CENY.zaMetr({ area: 1, price: 30001 }), null);

  /* 3) OKOLÍ SE PROHLÍŽÍ VE VŠECH DEVÍTI PŘIHRÁDKÁCH. Mřížka má krok
        0,5°, hledá se do 25 km — soused tedy může ležet v přihrádce
        šikmo o jednu dál a pořád být blíž než kilometr. Zkrácená smyčka
        (`i <= 1` na `i < 1`) ho vynechá a odhad spadne na okresní
        hladinu, která o tom místě neříká nic.

        DVĚ MĚŘENÍ, NEŽ TO ZABRALO, a obě patří sem, ať to příště nikdo
        nehledá znovu: úroveň „okolí" chce PŘESNĚ DESET sousedů
        (`OKOLI_K`, viz `if (mam < OKOLI_K) return null`), ne osm jako
        ostatní hladiny (`MIN_VZOREK`). S devíti sousedy odhad vyjde
        taky — jenže z okresu, takže kontrola měří něco jiného, než si
        myslí. Proto je jich tu deset.

        Cíl leží těsně pod hranicí mřížky (49,999 / 14,999 = přihrádka
        99|29), všichni sousedi těsně nad ní (50,001 / 15,001 = 100|30),
        tedy 0,3 km daleko a VŠICHNI šikmo. */
  {
    const OKRES_KRAJ2 = { 'Zkouška': 'Kraj zkoušky' };
    const spol = { type: 'sale', okres: 'Zkouška', druh: 'Zahrada', place: 'Mřížka' };
    const cil = { ...spol, lat: 49.999, lng: 14.999, area: 1000, price: 1000000, url: 'c' };
    const sousedi = Array.from({ length: 10 }, (_, i) => ({
      ...spol, lat: 50.001 + i * 0.0001, lng: 15.001, area: 1000, price: 300000, url: 's' + i,
    }));
    const odh = PK_CENY.postav([cil, ...sousedi], OKRES_KRAJ2).odhad(cil);
    pravda('pozemek, jehož sousedé leží šikmo za hranicí mřížky, odhad dostane',
      !!odh, `bez odhadu: ${JSON.stringify(odh)}`);
    if (odh) {
      je('a je to odhad Z OKOLÍ, ne z okresní hladiny', odh.uroven, 'okoli');
      je('a sedí na ceně těch sousedů (300 Kč/m²)', odh.zaM2, 300);
      je('a vzorek je všech deset', odh.vzorek, 10);
    }
  }
}

/* --- DVĚ ČÍSLA ZA METR, A KAŽDÉ NA JINOU PRÁCI ----------------------
 *
 * `zaMetr()` je KLÍČ KE SROVNÁNÍ: čte ho řazení podle ceny za metr,
 * filtr „jen levné", stupnice barev na mapě, karta ve výpisu,
 * porovnání, vývoz do tabulky a hlídání „do N Kč/m²". Proto zůstává
 * pozemková — byt za 50 000 Kč/m² podlahové plochy v jedné stupnici
 * s polem za 50 Kč/m² znamená, že každý pozemek vyjde jako zdarma,
 * a nespadne nic: čísla se jen tiše pokřiví.
 *
 * `zaMetrVeSkupine()` je ČÍSLO DO VĚTY o téhle jedné nabídce. Rádce
 * říká „o 32 % pod obvyklou cenou" a bez čísel se to nedá přepočítat;
 * u bytů a garáží věta čísla neměla vůbec (naměřeno 8. 11.,
 * scripts/test-radce.mjs: „bez čísel: tř. Budovatelů, Praha").
 * Počítá se v téže přihrádce, v jaké vyšel verdikt nad ním.
 *
 * Hlídá se, že se ty dvě práce nesloučí ANI JEDNÍM směrem: kdyby se
 * zaMetr() pustil na byty, pokřiví se stupnice; kdyby zaMetrVeSkupine()
 * zůstalo pozemkové, rádce zmlkne. */
{
  const byt = { kat: 'byt', druh: 'byt', area: 60, price: 3000000, type: 'sale' };
  const garaz = { kat: 'garaz', druh: 'garáž', area: 18, price: 300000, type: 'sale' };
  const pole = { druh: 'orná půda', area: 10000, price: 500000, type: 'sale' };
  const dum = { kat: 'dum', druh: 'dům', area: 200, price: 5000000, type: 'sale' };
  pravda('zaMetr zůstává pozemková (byt ani garáž číslo nedostanou)',
    PK_CENY.zaMetr(byt) === null && PK_CENY.zaMetr(garaz) === null
      && PK_CENY.zaMetr(pole) === 50,
    `byt ${PK_CENY.zaMetr(byt)}, garáž ${PK_CENY.zaMetr(garaz)}, pole ${PK_CENY.zaMetr(pole)}`);
  pravda('zaMetrVeSkupine číslo dá tomu, co model umí změřit',
    PK_CENY.zaMetrVeSkupine(byt) === 50000 && PK_CENY.zaMetrVeSkupine(garaz) > 0,
    `byt ${PK_CENY.zaMetrVeSkupine(byt)}, garáž ${PK_CENY.zaMetrVeSkupine(garaz)}`);
  pravda('a u pozemku vrací totéž co zaMetr (jedna pravda, dvě jména)',
    PK_CENY.zaMetrVeSkupine(pole) === PK_CENY.zaMetr(pole),
    `${PK_CENY.zaMetrVeSkupine(pole)} vs ${PK_CENY.zaMetr(pole)}`);
  pravda('a u domu mlčí obojí (neví se, jestli je výměra parcela, nebo zastavěná plocha)',
    PK_CENY.zaMetrVeSkupine(dum) === null && PK_CENY.zaMetr(dum) === null,
    `veSkupine ${PK_CENY.zaMetrVeSkupine(dum)}, zaMetr ${PK_CENY.zaMetr(dum)}`);
  /* A RÁDCE SI BERE TO SPRÁVNÉ Z TĚCH DVOU. */
  const rad = readFileSync(new URL('../js/radce.js', import.meta.url), 'utf8');
  pravda('rádce bere zaMetrVeSkupine, ne zaMetr',
    /zaMetrVeSkupine/.test(rad), 'js/radce.js by u bytů zmlkl');
}


console.log(zpravy.join('\n'));

console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Cenový model: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);

