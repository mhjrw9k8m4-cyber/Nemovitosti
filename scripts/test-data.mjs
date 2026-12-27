// Test: datový soubor si sám neodporuje.
//
// Spuštění: node scripts/test-data.mjs   (bez prohlížeče, běží v sekundě)
//
// Proč: web může být bezvadně naprogramovaný a přesto lhát, protože lžou
// data. Tohle je ten druh chyby, kterou žádný test rozhraní nechytí —
// stránka se vykreslí, nic nespadne, jen je špendlík jinde než pozemek.
//
// Co se stalo: robot si dohledával přesnou polohu podle názvu katastrálního
// území. Okres funkci předával, ale jen do klíče mezipaměti — do DOTAZU ne.
// Ptal se tedy prostě na „Police, Česko" a bral první výsledek. Jenže Polic
// je v Česku víc, a tak nabídka z okresu Vsetín přistála u Jemnice, 177 km
// jinde. Stejně dopadly Rataje (180 km), Lukavec (125), Karlovice (90)
// a Křakov (84). Sedm nabídek mělo špendlík na druhém konci republiky, a to
// se propisovalo i do „pozemků v okolí" a do cen podle kraje.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { okresPodleHranice } from './okres-podle-gps.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';

const pozadavek = createRequire(import.meta.url);

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const data = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8'));
const nabidky = data.opportunities || [];
const OKRESY = JSON.parse(readFileSync(new URL('../data/okresy.json', import.meta.url), 'utf8')).okresy || {};

function km(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

pravda('datový soubor něco obsahuje', nabidky.length > 500, `jen ${nabidky.length} nabídek`);

// --- 1) Špendlík patří do okresu, který je u nabídky napsaný ---------
/* Mez 55 km je změřená, ne odhadnutá: u nabídek, jejichž poloha s okresem
   souhlasí, je nejvzdálenější 47 km od jeho středu (medián 12 km,
   devětadevadesátý percentil 30). Padesát pět je tedy nad vším, co je
   v pořádku, a hluboko pod omyly, které byly 84 až 180 km daleko. */
const MEZ_KM = 55;
const daleko = [];
let sSouradnicemi = 0, bezStredu = 0;
for (const o of nabidky) {
  if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
  sSouradnicemi++;
  const stred = OKRESY[o.okres];
  if (!stred) { bezStredu++; continue; }
  const d = km(stred[0], stred[1], o.lat, o.lng);
  if (d > MEZ_KM) daleko.push(`${o.place} / okres ${o.okres}: ${Math.round(d)} km od středu okresu`);
}
pravda('skoro všechny nabídky mají souřadnice', sSouradnicemi > nabidky.length * 0.95,
  `souřadnice má jen ${sSouradnicemi} z ${nabidky.length}`);
pravda('každý okres v datech známe', bezStredu === 0, `${bezStredu} nabídek má okres, který neznáme`);
pravda('žádný špendlík neleží mimo svůj okres',
  daleko.length === 0,
  `${daleko.length} nabídek: ${daleko.slice(0, 6).join(' | ')}${daleko.length > 6 ? ` … a dalších ${daleko.length - 6}` : ''}`);

// --- 2) Souřadnice vůbec leží v Česku --------------------------------
const mimoCR = nabidky.filter((o) => typeof o.lat === 'number' &&
  (o.lat < 48.5 || o.lat > 51.1 || o.lng < 12.0 || o.lng > 18.9));
pravda('všechny souřadnice leží v Česku', mimoCR.length === 0,
  mimoCR.slice(0, 4).map((o) => `${o.place} ${o.lat},${o.lng}`).join(' | '));

/* Obdélník kolem republiky pustí i kus Německa a Rakouska. Skutečné
   hranice okresů máme, tak se ptáme přesně: leží bod v některém z nich?
   Bez toho visely na webu dva zahraniční pozemky („Sasko" u Děčína a
   „Reiserdorf 173" u Tachova) s okresem dopočítaným podle nejbližšího
   českého města — na webu o českých pozemcích. */
const zaHranici = nabidky.filter((o) => typeof o.lat === 'number' && !okresPodleHranice(o.lat, o.lng));
pravda('žádný pozemek neleží za hranicemi státu', zaHranici.length === 0,
  `${zaHranici.length}: ` + zaHranici.slice(0, 4).map((o) => `${o.place} (${o.okres}) ${o.lat},${o.lng}`).join(' | '));

/* A PROČ SE TO STÁVALO: ROZPTYL. Poloha obce se rozhodí o ±0,012°
   (~1,3 km), ať dvě nabídky z jedné obce neleží na jednom špendlíku.
   U obce PŘÍMO NA HRANICI to ale bod vystrčí z republiky — naměřeno
   8. 11. 2026 na „Loučné pod Klínovcem": geokodér vrátil bod v okrese
   Chomutov (to se ověřuje), rozptyl ho posunul 2 km na německou stranu
   a nabídka visela za hranicí. jitterVCesku proto rozptýlený bod
   prověří TOUŽ funkcí, jakou měří tahle zkouška, a když vypadne ven,
   platí ten původní.
   Měří se to na pohraniční obci a na STU semínek: jedno semínko by
   neřeklo nic (zrovna to jedno může padnout dovnitř). */
{
  const F = await import('./fetch-opportunities.mjs');
  const hranicni = [50.4035, 12.9705];   // Loučná pod Klínovcem
  let venku = 0, hnuto = 0;
  /* Amplituda 0,06 je ta, se kterou se opravdu počítá u náhradní polohy
     kolem středu okresu (geocode()); 0,012 u pohraniční obce ven
     nedosáhne, takže by ta kontrola nic neprokázala — vyzkoušeno. */
  for (let i = 0; i < 100; i++) {
    const j = F.jitterVCesku(hranicni[0], hranicni[1], 'semeno-' + i, 0.06);
    if (!okresPodleHranice(j.lat, j.lng)) venku++;
    if (j.lat !== hranicni[0] || j.lng !== hranicni[1]) hnuto++;
  }
  pravda('rozptyl u pohraniční obce nevystrčí bod z republiky (100 semínek, ±0,06°)',
    venku === 0, `${venku} ze 100 skončilo venku`);
  /* A NEJDE O TO VYPNOUT ROZPTYL. Kdyby funkce vracela vždycky vstup,
     kontrola výš by prošla a špendlíky by se slily do jednoho bodu. */
  pravda('a rozptyl se tím nevypnul (aspoň někde se bod pohnul)',
    hnuto > 0, `pohnul se ${hnuto}× ze 100`);
  /* A HLAVNĚ: GEOKODÉR SÁM. Bod 50.4223,12.97674 u Loučné žádný český
     okres nezná, a přesto se do dat dostal — podmínka u geocodeName
     měřila jen vzdálenost od středu okresu (55 km). Síť se tu rozjíždět
     nedá, tak se čte zdroj: obě podmínky tam musí stát vedle sebe. */
  pravda('naměřený bod u Loučné opravdu není v žádném okrese (na čem to stojí)',
    !okresPodleHranice(50.4223, 12.97674), 'hranice ho berou — pak ta vada nebyla v hranicích');
  const zdrojF = readFileSync(new URL('./fetch-opportunities.mjs', import.meta.url), 'utf8');
  const kus = zdrojF.slice(zdrojF.indexOf('async function geocodeName'),
    zdrojF.indexOf('async function geocodeObec'));
  pravda('geocodeName ověřuje hranice okresů, ne jen vzdálenost od středu',
    /okresPodleHranice\(la, ln\)/.test(kus) && /polohaSediSOkresem\(la, ln/.test(kus),
    'v geocodeName chybí jedna z obou podmínek');

  /* A ROZPTYL MUSÍ ROZLIŠIT NABÍDKU, NE OBEC.
     Semeno rozptylu bylo `(o.parcel || '') + o.place`. U nabídek
     z Bezrealitek je `parcel` vždy „—" a `place` je obec — takže každá
     nabídka z téže obce dostala týž bod. Naměřeno 8. 11. 2026:
     3 426 nabídek na 1 653 bodech a na jediném bodu v Praze
     (50.10466, 14.64874) jich leželo 583. Na mapě jeden špendlík
     místo pěti set osmdesáti tří; v uložených pozemcích se takové
     nabídky nedaly rozlišit, protože klíč nese souřadnice.
     Měří se tady na zdroji: v DATECH se to pozná až po nejbližším
     běhu robota a zkouška má chytit i to, kdyby se semeno vrátilo. */
  const dopocet = zdrojF.slice(zdrojF.indexOf('let refined = 0'),
    zdrojF.indexOf('BEZ SOUŘADNIC SE NABÍDKA NEZVEŘEJNÍ'));
  pravda('semeno rozptylu nese adresu inzerátu, tedy nabídku, ne jen obec',
    /const semeno = \(o\.url \|\| ''\)/.test(dopocet) && /jitterVCesku\(nm\[0\], nm\[1\], semeno,/.test(dopocet),
    'rozptyl se počítá ze semene, které je pro celou obec stejné — všechny nabídky z obce skončí na jednom bodu');
  /* A že na tom semeni opravdu záleží: dvě adresy ze stejné obce musí
     dát dva různé body. Bez toho by kontrola výš hlídala jen zápis. */
  {
    const a = F.jitterVCesku(50.1, 14.6, 'https://e.cz/1-nabidka|—|Praha', 0.012);
    const b = F.jitterVCesku(50.1, 14.6, 'https://e.cz/2-nabidka|—|Praha', 0.012);
    pravda('a dvě nabídky z jedné obce neskončí na jednom bodu',
      a.lat !== b.lat || a.lng !== b.lng,
      `obě vyšly na ${a.lat},${a.lng}`);
  }
}

/* Druh pozemku se píše jednotně. Evidence dražeb ho posílá s velkým
   počátečním písmenem, ostatní zdroje s malým — v datech pak ležely dvě
   hodnoty pro tutéž věc: „Zastavěná plocha a nádvoří" (1×) a
   „zastavěná plocha a nádvoří" (8×). Filtr to nerozhodí (druhGroup si
   text nejdřív sníží), ale stránka pozemku druh opisuje tak, jak přišel,
   takže jeden pozemek z devíti měl druh napsaný jinak. */
const druhy = {};
for (const o of nabidky) druhy[o.druh || ''] = (druhy[o.druh || ''] || 0) + 1;
const rozdvojene = Object.keys(druhy).filter((k) => {
  const jinak = k.charAt(0).toLowerCase() + k.slice(1);
  return jinak !== k && druhy[jinak] !== undefined;
});
pravda('žádný druh pozemku není v datech dvakrát jinak napsaný', rozdvojene.length === 0,
  rozdvojene.map((k) => `„${k}" (${druhy[k]}×) vs „${k.charAt(0).toLowerCase() + k.slice(1)}"`).join(' | '));
pravda(`a žádný nezačíná velkým písmenem (${Object.keys(druhy).length} druhů)`,
  Object.keys(druhy).every((k) => !/^[A-ZÁ-Ž]/.test(k)),
  Object.keys(druhy).filter((k) => /^[A-ZÁ-Ž]/.test(k)).join(', '));

// --- 3) Čísla dávají smysl -------------------------------------------
const zapornaCena = nabidky.filter((o) => o.price != null && !(o.price > 0));
const zapornaVymera = nabidky.filter((o) => o.area != null && !(o.area > 0));
pravda('žádná cena není nula ani záporná', zapornaCena.length === 0, `${zapornaCena.length} nabídek`);
pravda('žádná výměra není nula ani záporná', zapornaVymera.length === 0, `${zapornaVymera.length} nabídek`);
// Výměra nad tisíc hektarů u jedné parcely znamená špatně načtené číslo.
const obri = nabidky.filter((o) => o.area > 1e7);
pravda('žádná výměra není nesmyslně velká', obri.length === 0,
  obri.slice(0, 3).map((o) => `${o.place} ${o.area} m²`).join(' | '));

// --- 4) „Poprvé viděno" je použitelné --------------------------------
const bezData = nabidky.filter((o) => !/^\d{4}-\d{2}-\d{2}$/.test(o.first_seen || ''));
pravda('každá nabídka ví, kdy ji robot viděl poprvé', bezData.length === 0, `${bezData.length} nabídek bez data`);

// --- 5) Termíny dražeb mají jen jednu kopii ---------------------------
/* Tenhle projekt už jednou zaplatil za to, že tentýž výpočet žil ve víc
   souborech: cenový verdikt se ve třech kopiích rozešel a mapa tvrdila
   něco jiného než stránka pozemku. Totéž hrozilo u termínů dražeb —
   daysUntil a countdownText byly doslovně v js/main.js i v js/pozemek.js.
   Teď jsou v js/terminy.js. Tahle kontrola hlídá, ať se nevrátí. */
{
  const ctiJs = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  const modul = ctiJs('terminy.js');
  pravda('sdílený modul termínů existuje a počítá dny',
    /function daysUntil/.test(modul) && /PK_TERMINY/.test(modul));
  for (const f of ['main.js', 'pozemek.js']) {
    const t = ctiJs(f);
    // Vlastní kopie poznáme podle těla výpočtu, ne podle jména funkce —
    // tenké přesměrování na PK_TERMINY je v pořádku.
    /* Tělo se nedá omezit přes [^}]: hned na prvním řádku výpočtu je
       /(\\d{4})-/ a složená závorka uvnitř regulárního výrazu hledání
       utne dřív, než se dojde k samotnému výpočtu. */
    const maKopii = /function (daysUntil|countdownText)[\s\S]{0,420}?(86400000|'proběhlo')/.test(t);
    pravda(`js/${f} nemá vlastní kopii výpočtu termínů`, !maKopii,
      'výpočet se vrátil do souboru — dvě kopie se dřív nebo později rozejdou');
    pravda(`js/${f} sahá na sdílený modul`, /PK_TERMINY/.test(t));
  }
  // Syrové ISO datum patří strojům, ne stránce.
  const zdroj = ctiJs('pozemek.js');
  pravda('stránka pozemku nepíše datum ve tvaru pro stroje',
    /zdrojText\(d\.extra\)/.test(zdroj),
    '„Stav / zdroj" ukazoval „dražba 2026-10-12" místo „dražba 12. 10. 2026"');
}

/* --- Souřadnice od zdroje se musí prověřovat stejně jako dohledané ----
 *
 * Tohle chytil až tenhle test na ostrých datech: oficiální registr dražeb
 * (cevd.gov.cz) poslal u dvou RŮZNÝCH dražeb tytéž souřadnice, a to 350 km
 * od okresu, který stál v jejich vlastní vyhlášce. Robot je do té doby bral
 * jako svaté („přeskakujeme záznamy s reálnou GPS z evidence dražeb").
 * Okres z vyhlášky je přitom spolehlivější než GPS od zdroje, takže když
 * si odporují, vyhrává vyhláška. Kdyby ta kontrola z robota zmizela, chyba
 * by se vrátila a tenhle test by ji sice našel — ale až po dalším běhu,
 * s rozbitými daty na webu. */
{
  const robot = readFileSync(new URL('../scripts/fetch-opportunities.mjs', import.meta.url), 'utf8');
  pravda('robot prověřuje i souřadnice, které dostal od zdroje',
    /if \(!o\._gps\) continue;[\s\S]{0,400}o\._gps = false;/.test(robot),
    'bez toho se špatná GPS z registru dostane na web beze změny');
  // A dvě různé nabídky nesmí sdílet přesně tentýž bod — to je otisk
  // zkopírované nebo zástupné souřadnice, ne náhoda.
  const kde = {};
  for (const o of nabidky) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue;
    const k = o.lat.toFixed(6) + ',' + o.lng.toFixed(6);
    (kde[k] = kde[k] || []).push(o.place + ' / ' + o.okres);
  }
  /* A TOTÉŽ PRAVIDLO PŘÍMO V ROBOTOVI. Kontrola níž najde následek, ale
     až po dalším běhu a s rozbitými daty na webu — stejná úvaha jako
     u „robot prověřuje i souřadnice, které dostal od zdroje" výš.
     Zkouší se CHOVÁNÍM, ne regulárem nad zdrojem: funkce dostane tři
     nabídky na jednom bodu a musí jim souřadnice vzít. */
  {
    const R = await import('../scripts/fetch-opportunities.mjs');
    const vzorek = [
      { place: 'Mrsklesy', okres: 'Litoměřice', lat: 50.476488, lng: 13.989744, _gps: true },
      { place: 'Kololeč', okres: 'Litoměřice', lat: 50.476488, lng: 13.989744, _gps: true },
      { place: 'Medvědice', okres: 'Litoměřice', lat: 50.476488, lng: 13.989744, _gps: true },
      { place: 'Úštěk', okres: 'Litoměřice', lat: 50.588000, lng: 14.348000, _gps: true },
      /* Tentýž pozemek podruhé (táž obec) NENÍ zástupný bod — dvakrát
         stažená jedna nabídka se stát může a souřadnice je u ní pravá. */
      { place: 'Polepy', okres: 'Litoměřice', lat: 50.502000, lng: 14.191000, _gps: true },
      { place: 'Polepy', okres: 'Litoměřice', lat: 50.502000, lng: 14.191000, _gps: true },
    ];
    const zahozeno = R.zahodZastupneGps(vzorek);
    pravda('robot zahodí souřadnici, kterou sdílí víc různých obcí', zahozeno === 3,
      `zahozeno ${zahozeno} nabídek místo tří`);
    pravda('a nechá na pokoji tu, která je na bodu sama',
      vzorek[3].lat === 50.588000 && vzorek[3]._gps === true, 'vzala se i osamocená nabídka');
    pravda('a nechá na pokoji tutéž obec dvakrát na jednom bodu',
      vzorek[4].lat === 50.502000 && vzorek[5].lat === 50.502000,
      'dvě nabídky z téže obce se braly jako zástupný bod');

    /* NÁHRADNÍ POLOHA MUSÍ BÝT U KAŽDÉ NABÍDKY JINÁ. Semínko rozptylu
       bralo parcelní číslo — a to je u 1 723 z 2 020 nabídek „—", takže
       vycházelo „—" + okres, tedy totéž pro celý okres. Většinou se to
       nepozná (polohu vzápětí přepíše geokódování podle jména obce),
       projeví se to až tam, kde geokodér mlčí. */
    const a = R.geocode({ place: 'Mrsklesy', okres: 'Litoměřice', parcel: '—', url: 'https://x/28331' });
    const b = R.geocode({ place: 'Kololeč', okres: 'Litoměřice', parcel: '—', url: 'https://x/28329' });
    pravda('náhradní poloha se vůbec spočítá (jinak zkouška nic neměří)',
      typeof a.lat === 'number' && typeof b.lat === 'number', 'geocode nevrátil souřadnice');
    pravda('a dvě nabídky bez parcelního čísla nedostanou tentýž bod',
      a.lat !== b.lat || a.lng !== b.lng,
      `obě leží na ${a.lat},${a.lng} — celý okres by skončil na jednom špendlíku`);
  }
  const shodne = Object.entries(kde).filter(([, v]) => new Set(v).size > 1);
  pravda('dvě různé obce nesdílejí přesně tentýž bod', shodne.length === 0,
    shodne.slice(0, 3).map(([k, v]) => k + ': ' + [...new Set(v)].join(' + ')).join(' | '));
}

/* --- Jedno číslo, ne tři ---------------------------------------------
   Úvodní stránka, rozcestník okresů a mapa mluví o tomtéž: kolik je na
   webu pozemků. Každé z nich to ale počítalo po svém — úvod po
   odstranění duplicit, rozcestník ze syrových dat, mapa zase po
   odstranění. Výsledkem byla tři různá čísla pro tutéž věc:
   1 954 / 1 971 / 1 958. Rozcestník navíc sliboval „na jedné mapě" víc,
   než na té mapě doopravdy bylo.
   Duplicity se teď odstraňují jednou při načtení dat v generátoru —
   stejně jako je odstraňuje aplikace. Tenhle test hlídá, že se to
   nerozejde znovu. */
{
  const PKH = pozadavek('../js/hlidani-logika.js');
  /* Od chvíle, kdy se vyřazují dražby po termínu, nestačí odstranit
     duplicity: aplikace si prošlou dražbu odečítá z výpisu, z mapy
     I Z POČTŮ („dražit se nedá"), a generované stránky to teď dělají
     taky. Kdyby tahle kontrola porovnávala jen proti syrovému počtu,
     vynutila by si zpátky to, kvůli čemu vznikla — dvě různá čísla
     o téže věci: v úvodu 1 994, na mapě pod ním 1 991. */
  const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const poTerminu = (o) => {
    const m = /(\d{4})-(\d{2})-(\d{2})/.exec(o.extra || '');
    if (!m) return false;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return !isNaN(d) && d < dnes;
  };
  const bezDuplicit = PKH.bezDuplicit(nabidky);
  const skutecne = bezDuplicit.filter((o) => !poTerminu(o)).length;
  const cislo = (t) => parseInt(String(t || '').replace(/[^\d]/g, ''), 10);

  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const roz = readFileSync(new URL('../pozemky-podle-okresu.html', import.meta.url), 'utf8');
  const rozcestnik = cislo((roz.match(/přes <b>([^<]*)<\/b>/) || [])[1]);

  /* Úvod už žádné své číslo nemá: uvítací blok („1 955 pozemků na jedné
     mapě") majitel webu zrušil. Porovnání „úvod proti rozcestníku" tím
     padá, zůstává ale to podstatné — že číslo na rozcestníku sedí
     s daty. Právě na tomhle se kdysi rozešla tři čísla
     (1 954 / 1 971 / 1 958), takže pásmo níž platí dál, jen se měří
     na rozcestníku. */
  const hero = rozcestnik;

  /* Proti DATŮM se ale nedá porovnávat na kus. Stránky jsou snímek
     z chvíle, kdy je robot sestavil; „po termínu" se posouvá každou
     půlnocí, takže den po sestavení jich může být po termínu o pár víc
     než při stavbě. Kontrola na rovnost by se v takový den rozsvítila
     červeně, aniž by se cokoli pokazilo — a červený běh, který nic
     neznamená, je horší než žádný.
     Platí tedy pásmo: nikdy víc než po odstranění duplicit (to by
     znamenalo, že se počítá něco, co v datech není) a nikdy míň než
     po odečtení dražeb, kterým termín prošel UŽ TEĎ. */
  pravda('a nehlásí víc pozemků, než kolik jich v datech je',
    hero <= bezDuplicit.length, `na stránce ${hero}, v datech ${bezDuplicit.length}`);
  pravda('ani míň, než kolik jich po odečtení prošlých dražeb zbývá',
    hero >= skutecne, `na stránce ${hero}, po odečtení ${skutecne}`);

  /* A po krajích taky — součet přes kraje nesmí být jiný než celek. */
  const CEN = pozadavek('../js/ceny.js');
  const KR = (CEN && CEN.OKRES_KRAJ) || (globalThis.PK_CENY && globalThis.PK_CENY.OKRES_KRAJ) || {};
  const poKraji = {};
  /* Totéž pravidlo jako u celkového čísla: dražba po termínu se nepočítá. */
  for (const d of bezDuplicit) { if (poTerminu(d)) continue; const k = KR[d.okres]; if (k) poKraji[k] = (poKraji[k] || 0) + 1; }
  const naStrance = [...idx.matchAll(/data-kraj="([^"]+)">([^<]*)</g)]
    .map((m) => [m[1], cislo(m[2])]).filter(([, n]) => n > 0);
  pravda('na úvodu jsou vypsané kraje', naStrance.length >= 10, `jen ${naStrance.length}`);
  /* Totéž pásmo jako u celkového čísla: stránka je snímek z chvíle
     sestavení, kdežto „po termínu" se posouvá každou půlnocí. Nikdy
     víc než kolik je v datech, nikdy míň než po odečtení prošlých. */
  const poKrajiVse = {};
  for (const d of bezDuplicit) { const k = KR[d.okres]; if (k) poKrajiVse[k] = (poKrajiVse[k] || 0) + 1; }
  const neshody = naStrance
    .filter(([k, n]) => n > (poKrajiVse[k] || 0) || n < (poKraji[k] || 0))
    .map(([k, n]) => `${k}: na stránce ${n}, v datech ${poKrajiVse[k] || 0}, po odečtení prošlých ${poKraji[k] || 0}`);
  pravda('a u každého sedí počet', neshody.length === 0, neshody.slice(0, 5).join('; '));

  /* A robot ta čísla musí taky opravdu zveřejnit.
     Tohle je ta tichá půlka téže chyby. Generátor do index.html čísla
     dopisuje (poslední krok, řádek s writeFileSync), jenže úloha
     update-data.yml zařazovala do commitu ručně psaný seznam souborů —
     a index.html v něm nebyl. Robot tedy čtyřikrát denně čísla přepočítal
     a tu změnu zahodil: v repozitáři leželo 1 954, z dat vycházelo 1 958.
     Úvodní stránka se takhle sama vracela k zastaralému číslu, i když
     kontrola výš byla zelená v okamžiku, kdy ji spustil člověk. */
  const gen = readFileSync(new URL('../scripts/generate-region-pages.mjs', import.meta.url), 'utf8');
  const uloha = readFileSync(new URL('../.github/workflows/update-data.yml', import.meta.url), 'utf8');
  const pisemeUvod = /writeFileSync\(\s*idx\b/.test(gen);
  pravda('generátor dopisuje čísla do index.html', pisemeUvod,
    'kdyby přestal, je kontrola výš bezpředmětná');
  if (pisemeUvod) {
    /* ZAŘAZOVÁNÍ SE PŘESTĚHOVALO DO AKCE. Od 3. 11. úloha nemá vlastní
       `git add` — commit i odeslání dělá .github/actions/commit-a-push
       (kvůli opakování při cizím pushi, §347) a úloha jí jen řekne
       `co:`. Hlídač se napoprvé díval jen do YAMLu úlohy, nenašel nic
       a ohlásil, že se index.html nezařazuje. Měl pravdu v tom, že se
       to z úlohy nedočte — tak se teď dočte i z té akce. */
    const sCo = [...uloha.matchAll(/^\s*co:\s*(.+)$/gm)].map((m) => m[1].trim());
    /* Úloha, která `co:` NENAPÍŠE, zařazuje to, co má akce jako
       výchozí — a právě tak to update-data dělá. Číst jen napsané
       `co:` by znamenalo tvrdit, že nezařazuje nic. */
    if (/uses:\s*\.\/\.github\/actions\/commit-a-push/.test(uloha) && !sCo.length) {
      const vychoziAkce = readFileSync(new URL('../.github/actions/commit-a-push/action.yml', import.meta.url), 'utf8');
      const vychozi = (vychoziAkce.match(/co:[\s\S]*?default:\s*'([^']+)'/) || [])[1];
      if (vychozi) sCo.push(vychozi);
    }
    const pridani = [...uloha.matchAll(/^\s*git add (.+)$/gm)].map((m) => m[1].trim())
      .concat(sCo);
    /* A ať „co: -A" opravdu znamená „zařaď všechno": kdyby akce
       přestala `git add $CO` volat, byl by ten vstup jen ozdoba. */
    const teloAkce = readFileSync(new URL('../.github/actions/commit-a-push/action.yml', import.meta.url), 'utf8');
    pravda('a akce ten vstup opravdu použije (git add $CO)',
      /git add \$CO/.test(teloAkce), 'bez toho je `co:` jen ozdoba');
    const berevse = pridani.some((r) => /^-A\s*$/.test(r));
    const jmenujeUvod = pridani.some((r) => /\bindex\.html\b/.test(r));
    pravda('a robot index.html opravdu commitne', berevse || jmenujeUvod,
      `v update-data.yml se zařazuje: ${pridani.join(' | ') || '(nic)'} — index.html mezi tím není, takže se přepočet zahodí`);
  }
}

/* --- Co stránky slibují, to musí platit -------------------------------
   Skoro sto stránek webu slibuje „prodeje, dražby i exekuce z celé ČR na
   jedné mapě". Ten slib nedrží kód, ale data: až robotovi vyschne jeden
   ze zdrojů, začne tentýž den lhát celý web najednou a nikdo si toho
   nevšimne, protože se nic nerozbije — jen jeden druh nabídek zmizí.

   Druhá půlka: nabídka v exekuci posílala „kde si to ověřím" do
   insolvenčního rejstříku. Jenže insolvence je úpadek dlužníka, kdežto
   exekuce je vymáhání jednoho dluhu — v rejstříku úpadků se exekuce na
   pozemku nenajde. Vlastní rádce to má správně: ukáže ji list vlastnictví.
   Teď se tedy míří do katastru a tenhle test hlídá, ať se to nevrátí. */
{
  const druhy = {};
  for (const o of nabidky) druhy[o.type] = (druhy[o.type] || 0) + 1;

  const stranky = readdirSync(new URL('..', import.meta.url))
    .filter((f) => f.endsWith('.html'))
    .filter((f) => /dražby (i|a) exekuce/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')));
  pravda('slib „prodeje, dražby i exekuce" na stránkách opravdu je',
    stranky.length >= 10, `našel jsem ho jen na ${stranky.length} stránkách`);

  for (const [typ, popis] of [['sale', 'prodeje'], ['drazba', 'dražby'], ['exekuce', 'exekuce']]) {
    pravda(`a data ${popis} opravdu obsahují`, (druhy[typ] || 0) > 0,
      `${stranky.length} stránek slibuje ${popis}, ale v datech není ani jedna nabídka typu „${typ}"`);
  }

  /* A obecně: co věta slibuje „na mapě", to na mapě musí být.
     Chytlo to rádce o obecních pozemcích. Sliboval „prodeje, dražby,
     exekuce i obecní pozemky z celé ČR na jednom místě" — jenže obecní
     záměr v datech nebyl nikdy ani jeden. Kdo si ten rádce přečetl,
     klikl na mapu a zapnul filtr „Obecní záměr", dostal prázdno.
     Připravená kategorie není totéž co kategorie, kterou máme. */
  const KATEGORIE = [
    ['sale', /\bprodeje?\b/i, 'prodeje'],
    ['drazba', /\bdražby\b/i, 'dražby'],
    ['exekuce', /\bexekuce(mi)?\b/i, 'exekuce'],
    ['obec', /\bobecní(mi)?\s+(záměry|pozemky)\b/i, 'obecní záměry'],
  ];
  const lzi = [];
  for (const f of readdirSync(new URL('..', import.meta.url)).filter((x) => x.endsWith('.html'))) {
    /* LIŠTA A PATIČKA NEJSOU PRÓZA STRÁNKY — a stálo to jeden
       falešný poplach. Text se tu slévá do jednoho proudu a dělí se
       na věty podle `.!?`. V navigaci žádná tečka není, takže „Hledat
       na mapě" splývalo s první větou obsahu: na pozemek-od-obce.html
       z toho vyšlo, že stránka „slibuje na mapě obecní záměry".
       Nesliboval to článek, slepila to zkouška. Do 26. 10. ji kryla
       věta „Prodáváte pozemek? Přidejte ho zdarma a bez provize." na
       konci nabídky — ta nesla otazník i tečku a proud rozdělila.
       Jakmile z nabídky zmizela (viz scripts/hlavicka.mjs), vada se
       ukázala. Hlídá se tedy OBSAH: hlavička, navigace a patička
       se odstřihnou. */
    const text = readFileSync(new URL('../' + f, import.meta.url), 'utf8')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ')
      .replace(/<(header|nav|footer)\b[\s\S]*?<\/\1>/g, ' ')
      .replace(/<[^>]+>/g, ' ');
    /* Jen věty, které o mapě opravdu mluví — ne každá zmínka o dražbě. */
    for (const veta of text.split(/[.!?]/)) {
      if (!/na (naší |jedné )?map|na jednom míst/i.test(veta)) continue;
      for (const [typ, re, popis] of KATEGORIE) {
        if (re.test(veta) && !(druhy[typ] > 0)) lzi.push(`${f}: slibuje ${popis}, v datech 0`);
      }
    }
  }
  pravda('a žádná stránka neslibuje na mapě druh, který v datech není',
    lzi.length === 0, [...new Set(lzi)].slice(0, 5).join('; '));

  /* „Robot je prochází každých 6 hodin (4× za den)" — to číslo je v úvodu
     napsané dvakrát a nikde nevzniká z plánu robota, takže po změně plánu
     by tiše lhalo. Bere se tedy z cronu a porovná se s textem. */
  const uvod = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const plan = readFileSync(new URL('../.github/workflows/update-data.yml', import.meta.url), 'utf8');
  const kazdych = (plan.match(/cron:\s*'0 \*\/(\d+) \* \* \*'/) || [])[1];
  pravda('plán robota se dá přečíst', !!kazdych, 'v update-data.yml není cron tvaru 0 */N * * *');
  if (kazdych) {
    const zaDen = 24 / Number(kazdych);
    pravda(`úvod říká pravdu o tom, jak často robot běží (každých ${kazdych} h, ${zaDen}× denně)`,
      uvod.includes(`každých ${kazdych} hodin`) && uvod.includes(`${zaDen}× za den`) && uvod.includes(`${zaDen}× denně`),
      `podle cronu běží každých ${kazdych} h, tedy ${zaDen}× denně — a to musí sedět i v textu úvodní stránky`);
  }

  /* Komentáře pryč, ať test nechytá vlastní vysvětlení místo kódu. */
  const bezKomentaru = (k) => k.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const soubor of ['js/main.js', 'js/pozemek.js']) {
    const kod = bezKomentaru(readFileSync(new URL('../' + soubor, import.meta.url), 'utf8'));
    pravda(`${soubor} neposílá exekuci do insolvenčního rejstříku`,
      !/isir\.justice\.cz/.test(kod), 'exekuce a insolvence jsou dvě různá řízení');
  }
}

/* --- Navigace říká všude totéž ----------------------------------------
   Dvě věci, které se rozešly a nikdo si toho nevšiml:

   1) Odkaz na úvodní stránku se jmenoval „Mapa", jenže hlavní pohled je
      seznam a mapa je jen jedna ze dvou záložek. Přejmenovalo se to na
      „Pozemky" — ale přepínač pohledu uvnitř aplikace se pořád jmenuje
      „Mapa" správně, protože tam mapu opravdu znamená.
   2) Po přejmenování zůstalo ve strukturovaných datech pro vyhledávače
      staré jméno. Viditelný drobeček tedy říkal „Pozemky" a JSON-LD
      „Mapa" — dvě jména pro touž věc na téže stránce.

   Účet je v nabídce první a nese stav přihlášení; bez něj se nedalo
   poznat, jestli je člověk přihlášený. */
{
  const vsechny = readdirSync(new URL('..', import.meta.url)).filter((f) => f.endsWith('.html'));
  const bezUctu = [], starePojmenovani = [], rozchod = [], prvniJine = [];
  for (const f of vsechny) {
    const h = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    const nav = (h.match(/<nav id="nav"[\s\S]*?<\/nav>/) || [])[0];
    if (!nav) continue;
    if (!/id="nav-ucet"/.test(nav) || !/id="nav-stav"/.test(nav)) bezUctu.push(f);
    /* Odkaz (ne tlačítko přepínače) nesmí být pojmenovaný „Mapa". */
    if (/<a[^>]*>Mapa<\/a>/.test(nav)) starePojmenovani.push(f);
    /* POŘADÍ: PRVNÍ ODKAZ JE HLEDÁNÍ POZEMKŮ, ÚČET JE V NABÍDCE TAKY.
       Tahle kontrola si prošla obojím a je poučné, že obojí mělo důvod:
         • nejdřív stála na „první odkaz vede na hledání" — pokazilo se
           to, když se účet posunul nahoru a hledání spadlo na páté
           místo,
         • pak se přepsala na „první je účet, druhý hledání", protože
           účet byl schovaný čtvrtý ve skupině „Moje".
       Od přestavby nabídky podle velkých realitních webů (14. 10.) má
       lišta oddíly a účet stojí vzadu u „Přidat pozemek", kam patří —
       vepředu je to, proč na web lidé chodí. Je to ROZHODNUTÍ MAJITELE
       o podobě nabídky, ne závěr z měření, takže kontrola hlídá jeho:
       první odkaz vede na VÝPIS a účet v nabídce nechybí. (Kánon
       nabídky skládá scripts/hlavicka.mjs, hlídá ho test-menu.)
       27. 12.: první řádek míval `#mapa` a jmenoval se „Hledat na
       mapě". Majitel: „proč mám v menu hledat na mapě, když mapa
       není dávno hlavní." Položka zůstala na svém místě, jen vede
       tam, kde web začíná — na výpis nabídek. */
    const odkazy = [...nav.matchAll(/<a\s[^>]*href="([^"]*)"[^>]*>/g)].map((x) => x[1]);
    if (odkazy.length >= 2) {
      if (!/(^|\/)index\.html$|^\/?$|#mapa$/.test(odkazy[0]) || !odkazy.some((x) => /muj-inzerat\.html$/.test(x))) {
        prvniJine.push(`${f}: 1. ${odkazy[0]}, účet ${odkazy.some((x) => /muj-inzerat\.html$/.test(x)) ? 'je' : 'CHYBÍ'}`);
      }
    }
    const ld = h.match(/"name":"([^"]+)","item":"https:\/\/www\.parcelaka\.cz\/"/);
    const drobecek = h.match(/aria-label="[Dd]robečková navigace"[\s\S]{0,200}?<a href="index\.html"[^>]*>([^<]+)<\/a>/);
    if (ld && drobecek && ld[1] !== drobecek[1].trim()) {
      rozchod.push(`${f}: vidět „${drobecek[1].trim()}", ve strukturovaných datech „${ld[1]}"`);
    }
  }
  pravda('nabídka je na všech stránkách a nese stav účtu', bezUctu.length === 0,
    `chybí na ${bezUctu.length}: ${bezUctu.slice(0, 4).join(', ')}`);
  pravda('a odkaz na úvod se nejmenuje „Mapa" (hlavní pohled je seznam)',
    starePojmenovani.length === 0,
    `${starePojmenovani.length} stránek: ${starePojmenovani.slice(0, 4).join(', ')}`);
  pravda('nahoře je hledání pozemků a účet v nabídce nechybí',
    prvniJine.length === 0,
    `na ${prvniJine.length} stránkách je pořadí jiné: ${prvniJine.slice(0, 3).join('; ')}`);
  pravda('drobeček a strukturovaná data se shodují', rozchod.length === 0,
    rozchod.slice(0, 3).join('; '));
}

/* Legenda druhů na úvodu nesmí naší kategorii přisuzovat, co nemáme.
   Stálo tam „Pozemky v exekuci či insolvenci", jenže insolvence je jiné
   řízení — úpadek dlužníka, ne vymáhání jednoho dluhu — a v datech není
   ani jedna taková nabídka. Táž záměna vedla k tomu, že odkaz „kde si to
   ověřím" mířil u exekucí do insolvenčního rejstříku, kde se exekuce na
   pozemku nedohledá.

   Hlídá se JEN legenda druhů, ne slovníček: tam je heslo „Insolvence"
   jako vysvětlení pojmu správně a má zůstat. */
{
  const uvodni = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const maInsolvenci = nabidky.some((o) => /insolven/i.test(JSON.stringify(o)));
  const legenda = (uvodni.match(/<ul class="status-list">[\s\S]*?<\/ul>/g) || []).join(' ');
  pravda('legenda druhů na úvodu vůbec je', legenda.length > 0,
    'bez ní tahle kontrola nic nehlídá');
  pravda('a nepřisuzuje exekucím insolvenci, kterou v datech nemáme',
    maInsolvenci || !/insolven/i.test(legenda),
    'insolvence je úpadek dlužníka, exekuce vymáhání jednoho dluhu — a v datech není ani jedna insolvence');
}

console.log('\nIntegrita datového souboru');
/* ---- SÍDLO OKRESU LEŽÍ TAM, KDE MÁ (26. 12. 2026) ----
   Rozbor webu (bod A1): v mezipaměti geokodéru stál pro „Praha|Praha"
   bod 17 km východně od středu Prahy a 150 nabídek z toho mělo na mapě
   špatné místo. Kontrola hlídá obojí — nezkažený záznam v mezipaměti
   i to, že nabídky v sídle okresu leží poblíž jeho středu. */
{
  const C = JSON.parse(readFileSync(new URL('../data/geocode-cache.json', import.meta.url), 'utf8'));
  const O = JSON.parse(readFileSync(new URL('../data/okresy.json', import.meta.url), 'utf8')).okresy;
  const kmOd = (a, b, c, d) => {
    const R = 6371, r = Math.PI / 180;
    const dLat = (c - a) * r, dLng = (d - b) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const n = (x) => String(x || '').trim().toLowerCase().replace(/-(město|venkov)$/, '');
  const zatoulana = [];
  for (const [k, v] of Object.entries(C)) {
    if (!Array.isArray(v) || v.length !== 2) continue;
    const [place, okres] = k.split('|');
    const jm = Object.keys(O).find((x) => x.toLowerCase() === okres);
    if (!jm || n(place) !== n(okres)) continue;
    const d = kmOd(O[jm][0], O[jm][1], v[0], v[1]);
    if (d > 8) zatoulana.push(`${k} ${Math.round(d)} km`);
  }
  pravda('v mezipaměti geokodéru neleží sídlo okresu dál než 8 km od jeho středu',
    zatoulana.length === 0, zatoulana.slice(0, 5).join(', '));

  /* JEN TAM, KDE POLOHU POČÍTÁME MY (`pz` je 'o' nebo 'u'). Dražební
     portály posílají souřadnice samy a občas uvedou sídlo soudu místo
     nemovitosti („České Budějovice" 24 km na sever); to je vada
     zdroje, ne našeho geokódování, a opravit ji odsud nejde. */
  const daleko = [];
  for (const o of nabidky) {
    if (o.pz !== 'o' && o.pz !== 'u') continue;
    if (!o.okres || !O[o.okres] || n(o.place) !== n(o.okres)) continue;
    if (!isFinite(o.lat) || !isFinite(o.lng)) continue;
    const d = kmOd(O[o.okres][0], O[o.okres][1], o.lat, o.lng);
    if (d > 20) daleko.push(`${o.place} (${o.okres}) ${Math.round(d)} km`);
  }
  pravda('a nabídka v sídle okresu leží poblíž něj (do 20 km)',
    daleko.length === 0, `${daleko.length}: ` + daleko.slice(0, 5).join(', '));
}

console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
console.log('::error::Data: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
