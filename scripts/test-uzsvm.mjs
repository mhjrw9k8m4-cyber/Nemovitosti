/* Test: čtení nabídek ÚZSVM z jejich API
   ==================================================================
   Spuštění: node scripts/test-uzsvm.mjs   (bez prohlížeče i sítě)

   FIXTURY JSOU SKUTEČNÉ ZÁZNAMY z běhu ohledání 41802028063
   (4. 11. 2026, POST /api/Property/List, CategoryId 13 „Pozemky").
   Vymyšlené fixtury mě dnes jednou stály půl práce: u čtečky
   otevřených dat státu jsem podle vymyšleného popisu napsal „ber
   poslední výměru", kdežto skutečná data říkají „dvě výměry = dvě
   parcely, sečti je" (§365). Co tu stojí, to opravdu přišlo po drátě.

   CO SE TU MĚŘÍ NEJVÍC: ŽE SE PACHT NEVYDÁVÁ ZA PRODEJ. Ze pěti
   prvních pozemků byly čtyři pacht a cena u nich je ROČNÍ NÁJEM
   (500 Kč, 1 207 Kč, 2 824 Kč). Kdyby se to čtlo jako prodej, na webu
   by stál „pozemek za 500 Kč" a pokazilo by to i statistiku Kč/m².
   ================================================================== */
import { readFileSync } from 'node:fs';
import { pricinaChyb } from './chyby-hlaska.mjs';
import * as U from './cti-uzsvm.mjs';
import { vymeraZPopisu, druhZPopisu } from './cti-nabidky-statu.mjs';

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

/* --- SKUTEČNÉ ZÁZNAMY ------------------------------------------- */
const PRODEJ = {
  Id: 149475,
  Name: 'pozemek p. č. 233/3 v k. ú. Bukovec',
  Description: 'Pozemek p. č. 233/3 o výměře 15 003 m2 se nachází v okrajové části obce.'
    + ' Větší část pozemku se nachází v zastavěném území obce, menší část s hřištěm mimo zastavěné území.',
  CategoryName: 'Pozemky',
  Price: '35 000 000,00',
  NoPrice: false,
  EndOfUserApplying: '04.01.2027 23:59',
  StatusName: 'Aukce vyhlášena (05.01.2027 11:00 - 06.01.2027 11:00)',
  DistrictName: 'Plzeň-město',
};
const PACHT = {
  Id: 167814,
  Name: 'Pacht pozemku p.č. 3264, 3266, 2228/74, Tlumačov na Moravě',
  Description: 'Předmětem aukce je pacht pozemku(ů) ve vlastnictví státu, příslušnosti'
    + ' hospodařit Státního pozemkového úřadu. Nabízené pozemky jsou zapsány na LV 10002'
    + ' a jsou o celkové výměře 12 345 m2.',
  CategoryName: 'Pozemky',
  Price: '3 265,00',
  NoPrice: false,
  StatusName: 'Aukce vyhlášena (10.11.2026 10:00 - 24.11.2026 14:30)',
  DistrictName: 'Zlín',
};
const PACHT2 = {
  Id: 167811,
  Name: 'Pacht pozemku p.č. 4862/16, Napajedla',
  Description: 'Předmětem aukce je pacht pozemku(ů) ve vlastnictví státu o výměře 500 m2.',
  CategoryName: 'Pozemky',
  Price: '500,00',
  NoPrice: false,
  StatusName: 'Aukce vyhlášena (10.11.2026 10:00 - 24.11.2026 13:00)',
  DistrictName: 'Zlín',
};

/* ---- 1) CENA JE ČESKY NAPSANÝ ŘETĚZEC -------------------------- */
{
  je('„35 000 000,00" je pětatřicet milionů', U.cena('35 000 000,00'), 35000000);
  je('nedělitelná mezera nevadí', U.cena('1 207,00'), 1207);
  je('haléře se zaokrouhlí', U.cena('2 824,60'), 2825);
  je('prázdno není cena', U.cena(''), null);
  je('nula není cena', U.cena('0,00'), null);
  je('a nesmysl taky ne', U.cena('na dotaz'), null);
}

/* ---- 2) PARCELNÍ ČÍSLO A MÍSTO Z NÁZVU ------------------------- */
{
  je('parcela z „p. č. 233/3 v k. ú. Bukovec"', U.parcelaZNazvu(PRODEJ.Name), '233/3');
  je('víc parcel se vypíše, jak jsou', U.parcelaZNazvu(PACHT.Name), '3264, 3266, 2228/74');
  je('bez parcelního čísla vyjde prázdno', U.parcelaZNazvu('Pozemek u lesa'), '');
  je('místo z katastrálního území', U.mistoZNazvu(PRODEJ.Name), 'Bukovec');
  je('místo za poslední čárkou', U.mistoZNazvu(PACHT2.Name), 'Napajedla');
  je('a víceslovné místo zůstane celé', U.mistoZNazvu(PACHT.Name), 'Tlumačov na Moravě');
  /* Kdyby za poslední čárkou stálo jen číslo, místo to není. */
  je('číslo za čárkou se za místo nevydává', U.mistoZNazvu('Pozemek p.č. 12, 13/4'), '');
  /* OBEC STOJÍ I NA ZAČÁTKU NÁZVU. Takhle vypadala nabídka 143848, která se
     22. 12. dostala na web s obcí „se": poslední část názvu je samé parcelní
     číslo a po očištění z ní zbyla předložka. Obec je přitom hned v prvním
     slově. */
  je('obec z první části názvu',
    U.mistoZNazvu('Racov, RD č.p. 58, se st.p.č. 95; ppč. 982/1; 984/2'), 'Racov');
  je('a předložka se za obec nevydává nikdy',
    U.mistoZNazvu('RD č.p. 58, se st.p.č. 95'), '');
  /* A úvod názvu se obcí stát nesmí: první část se bere, jen když vypadá
     jako jméno. */
  je('„Pozemek" na začátku obec nedělá',
    U.mistoZNazvu('Pozemek, p.č. 95'), '');
  je('ani „Stavba"', U.mistoZNazvu('Stavba, st.p.č. 7'), '');
}

/* ---- 3) PACHT SE NEVYDÁVÁ ZA PRODEJ ---------------------------- */
{
  const z = {};
  const { nabidky } = U.nabidkyZOdpovedi(
    { Properties: [PRODEJ, PACHT, PACHT2] }, vymeraZPopisu, druhZPopisu, z);
  je('ze tří záznamů zůstane jediný prodej', nabidky.length, 1);
  je('a dva pachty se započítají', z.pacht, 2);
  const n = nabidky[0] || {};
  je('prodej je celý a správně', {
    place: n.place, okres: n.okres, parcel: n.parcel, area: n.area, price: n.price, type: n.type,
  }, { place: 'Bukovec', okres: 'Plzeň-město', parcel: '233/3', area: 15003, price: 35000000, type: 'sale' });
  pravda('nese termín aukce i lhůtu přihlášek',
    /Aukce vyhlášena/.test(n.extra || '') && /přihlášky do 04\.01\.2027/.test(n.extra || ''),
    String(n.extra));
  pravda('a vlastní klíč podle čísla nabídky', n._key === 'uzsvm-149475', String(n._key));
  je('a štítek zdroje', n.zdroj, 'ÚZSVM');
  /* Cena za metr musí vyjít rozumně — tohle je ta kontrola, která by
     u pachtu (500 Kč za pozemek) vyšla jako 1 Kč/m². */
  pravda('cena za metr je u prodeje v řádu tisíců, ne jednotek',
    Math.round(n.price / n.area) > 1000, String(Math.round(n.price / n.area)) + ' Kč/m²');
}

/* ---- 3b) TŘI VADY Z PRVNÍHO BĚHU NAOSTRO ----------------------
   Všechny tři ukázal až ostrý běh, protože vznikly z toho, co jsem
   v pěti ukázkových záznamech neviděl.

   1) Prodej za 35 milionů se zahodil jako PACHT, protože v jeho
      1 521 znaků dlouhém popisu je zmínka o nájmu. Pozemek se prodává
      a zároveň je pronajatý — u státních pozemků spíš pravidlo než
      výjimka. Rozhoduje proto název a z popisu jen věta o PŘEDMĚTU.
   2) „k. ú." se v názvu píše i bez „v" („- k. ú. Sedlec u Mikulova"),
      a tím zmizelo 67 nabídek jako „bez místa".
   3) Spoluvlastnický podíl: cena je za PODÍL, výměra v popisu za celou
      parcelu. Kč/m² by vyšlo o tolik nižší, kolikátý ten podíl je. */
{
  const prodejPronajaty = {
    ...PRODEJ,
    Description: 'Pozemek p. č. 233/3 o výměře 15 003 m2 je pronajat na základě'
      + ' nájemní smlouvy do roku 2030. Prodává se v elektronické aukci.',
  };
  pravda('pronajatý pozemek, který se PRODÁVÁ, je prodej', U.jeProdej(prodejPronajaty) === true);
  pravda('pacht podle názvu se pozná', U.jeProdej(PACHT) === false);
  pravda('a pacht i tehdy, když je jen v „předmětem aukce je pacht"',
    U.jeProdej({ Name: 'Pozemky v k. ú. Nové Sedlo',
      Description: 'Předmětem aukce je pacht pozemku(ů) ve vlastnictví státu.' }) === false);
  const z = {};
  const { nabidky } = U.nabidkyZOdpovedi({ Properties: [prodejPronajaty] }, vymeraZPopisu, druhZPopisu, z);
  je('takže na web projde', nabidky.length, 1);
  pravda('a nezapočítá se jako pacht', !z.pacht, JSON.stringify(z));

  je('místo se přečte i z „- k. ú. Sedlec u Mikulova"',
    U.mistoZNazvu('EA/BBV/66/2026 - k. ú. Sedlec u Mikulova, p.č. 1239/1'), 'Sedlec u Mikulova');

  const z2 = {};
  U.nabidkyZOdpovedi({ Properties: [{
    ...PRODEJ,
    Name: 'Vrátno - id. spoluvl. podíl ve výši 1/2 st.p.č. 13',
    Description: 'Pozemek st.p.č. 13 o výměře 240 m2 se nachází v intravilánu obce Vrátno.',
  }] }, vymeraZPopisu, druhZPopisu, z2);
  /* PODÍL SE ZLOMKEM SE NEZAHAZUJE — ZVEŘEJNÍ SE. Zbytek webu podíly
     ukazuje a cenu za metr u nich dělí zlomkem (js/ceny.js), protože
     výměra v popisu je výměra celku a cena je za podíl. Zahodit podíl,
     u kterého zlomek známe, by znamenalo vyhodit nabídku, kterou web
     umí ukázat poctivě; zahodit se má naopak podíl BEZ zlomku, kde by
     stála cena celku proti výměře celku. */
  pravda('podíl se známým zlomkem se nezahodí', !z2.podilBezZlomku, JSON.stringify(z2));
  pravda('a nevydává se za „bez výměry"', !z2.bezVymery, JSON.stringify(z2));

  /* DÍRA V TOMHLE SÍTĚ, KTEROU NAŠEL AŽ WEB. Na stránce stál „les
     8 927 m² za 80 000 Kč", tedy 8,96 Kč/m² — nejlevnější pozemek
     v republice. Detail nabídky 96857 ale říká „Břežany u Rakovníka,
     id. 1/2 pozemků parc.č. 213/51, 303/115 a 303/116": cena je za
     POLOVINU, výměra v popisu je výměra celku. Výraz znal „id. podíl"
     a „podíl ve výši 1/2", tvar „id. 1/2 pozemků" ne.
     Hlídá se na obou stranách: co podíl JE, a co podílem NENÍ —
     jinak by se síto dalo „opravit" tak, že propadne všechno. */
  const JE_PODIL = [
    'Břežany u Rakovníka, id. 1/2 pozemků parc.č. 213/51, 303/115 a 303/116',
    'Vrátno - id. spoluvl. podíl ve výši 1/2 st.p.č. 13',
    'id. podíl 1/4 pozemku p.č. 55',
    'ideální 1/2 pozemku p. č. 12/3',
    'pozemek, ideální podíl 1/6, k.ú. Nové Dvory',
  ];
  const NENI_PODIL = [
    'pozemek p. č. 233/3 v k. ú. Bukovec',
    'Pacht pozemku p.č. 2025, Racková',
    'pozemky parc.č. 213/51, 303/115 a 303/116, Břežany',
    'trvalý travní porost 1/2 ha, Lhota',
  ];
  je('všech pět tvarů podílu se pozná (včetně „id. 1/2 pozemků")',
    JE_PODIL.filter((t) => !U.SPOLUVLASTNICKY_PODIL.test(t)), []);
  je('a celý pozemek se za podíl nevydává (ani „1/2 ha")',
    NENI_PODIL.filter((t) => U.SPOLUVLASTNICKY_PODIL.test(t)), []);
  const z3 = {};
  U.nabidkyZOdpovedi({ Properties: [{
    ...PRODEJ,
    Name: 'Břežany u Rakovníka, id. 1/2 pozemků parc.č. 213/51, 303/115 a 303/116',
    Description: 'lesní pozemek o výměře 3439 m2, zapsaných na LV č. 89 pro k.ú. Břežany u Rakovníka, obec Břežany.',
  }] }, vymeraZPopisu, druhZPopisu, z3);
  pravda('a ta nabídka z webu se nezahodí (zlomek 1/2 známe)',
    !z3.podilBezZlomku, JSON.stringify(z3));

  /* VELIKOST PODÍLU: ČTE SE, A KDYŽ SE PŘEČÍST NEDÁ, NABÍDKA PADÁ.
     „1/2" a „1/88" jsou úplně jiná nabídka — naměřeno 4. 11. na dražbě
     54 ha lesa s podílem 1/88 za 42 000 Kč. */
  const ZLOMKY = [
    ['Břežany u Rakovníka, id. 1/2 pozemků parc.č. 213/51', '1/2'],
    ['Dražba spoluvlastnického podílu ve výši id. 1/88 na lesních pozemcích, Mikulčice', '1/88'],
    ['Vrátno - id. spoluvl. podíl ve výši 1/2 st.p.č. 13', '1/2'],
    ['ideální 1/6 pozemku', '1/6'],
    ['spoluvlastnický podíl, velikost neuvedena', ''],
    ['podíl 3/2 nesmysl', ''],
    ['pozemek p. č. 233/3 v k. ú. Bukovec', ''],
  ];
  je('zlomek podílu se přečte, a nesmyslný se nevrátí',
    ZLOMKY.filter(([t, ocek]) => U.zlomekPodilu(t) !== ocek).map(([t]) => t), []);
  const z4 = {};
  const vysl4 = U.nabidkyZOdpovedi({ Properties: [{
    ...PRODEJ,
    Name: 'Mikulčice - spoluvlastnický podíl na lesních pozemcích',
    Description: 'Lesní pozemky o výměře 547418 m2 v k.ú. Mikulčice, obec Mikulčice.',
  }] }, vymeraZPopisu, druhZPopisu, z4);
  je('podíl BEZ čitelného zlomku se zahodí a má vlastní jméno', z4.podilBezZlomku, 1);
  je('a na web se z něj nedostane nic', ((vysl4 || {}).nabidky || []).length, 0);
}

/* ---- 3c) MÍSTO PŘED POMLČKOU A NEPŘEČTENÉ METRY ---------------
   Druhý ostrý běh: zdroj dal 91 nabídek (bylo 68) a zbyly dvě velké
   ztráty. `bezMista 45` mělo ukázku „Otinoves - pozemek parc. č. st.
   37" — místo je PŘED POMLČKOU, což je nejčastější tvar vůbec. */
{
  je('místo před pomlčkou', U.mistoZNazvu('Otinoves - pozemek parc. č. st. 37'), 'Otinoves');
  je('i víceslovné', U.mistoZNazvu('Bakov nad Jizerou - pozemek pozemková parcela č. 553/7'),
    'Bakov nad Jizerou');
  /* Před pomlčkou ale stojí i číslo jednacího spisu — tam musí dál
     rozhodovat „k. ú.". */
  je('číslo spisu před pomlčkou se za místo nevydává',
    U.mistoZNazvu('EA/BBV/66/2026 - k. ú. Sedlec u Mikulova, p.č. 1239/1'), 'Sedlec u Mikulova');
  /* A TOHLE je ten případ, kde o tom rozhoduje JEN pravidlo „před
     pomlčkou nesmí být číslice": kdyby chybělo, místem by se stalo
     „EA/BBV/66/2026" a geokodér by hledal spisovou značku.
     (Předchozí kontrola to neprokáže — tam vyhraje „k. ú.".) */
  je('a bez katastru z čísla spisu místo nevznikne',
    U.mistoZNazvu('EA/BBV/66/2026 - pozemek parc. č. 12/3'), '');
  je('a obecné slovo před pomlčkou taky ne', U.mistoZNazvu('Pozemek - bez místa'), '');

  /* A rozdíl mezi „výměra v popisu není" a „neumíme ji přečíst":
     bez toho čísla se nedá rozhodnout, jestli se má opravovat regulární
     výraz, nebo nechat být (§363). */
  const z = {};
  const zminujeMetry = (t) => /m\s*(?:2|²)/i.test(String(t || ''));
  U.nabidkyZOdpovedi({ Properties: [{ ...PRODEJ,
    Name: 'Otinoves - pozemek parc. č. st. 37',
    Description: 'Pozemek má zhruba 500 m2, přesná výměra v nabídce není uvedena.' }] },
    () => null, druhZPopisu, z, zminujeMetry);
  je('nepřečtená výměra, kde se o metrech mluví, se počítá zvlášť', z.bezVymeryAleMetryTam, 1);
  const z2 = {};
  U.nabidkyZOdpovedi({ Properties: [{ ...PRODEJ,
    Name: 'Otinoves - pozemek parc. č. st. 37',
    Description: 'Pozemek je zarostlý travním porostem.' }] },
    () => null, druhZPopisu, z2, zminujeMetry);
  pravda('a kde se o metrech nemluví, se nepočítá', !z2.bezVymeryAleMetryTam, JSON.stringify(z2));
}

/* ---- 4) KVALITA: CO SE ZAHAZUJE A POČÍTÁ ----------------------- */
{
  const z = {};
  U.nabidkyZOdpovedi({ Properties: [
    { ...PRODEJ, CategoryName: 'Stavby' },
    { ...PRODEJ, Price: '', NoPrice: true },
    { ...PRODEJ, Description: 'Pozemek bez udané výměry.', Name: 'pozemek p. č. 1 v k. ú. Nic' },
    { ...PRODEJ, DistrictName: '' },
    { ...PRODEJ, Name: 'Pozemek bez místa' },
    null,
  ] }, vymeraZPopisu, druhZPopisu, z);
  /* STAVBA SE UŽ BERE — od 5. 11. web nese všechny nemovitosti, ne jen
     pozemky. Dřív tady stálo „stavba se nebere" (`z.neniPozemek === 1`)
     a byl to správný zápis starého pravidla. Nová pravidla jsou dvě
     a obě se měří v oddílu 7: nemovitost se bere, movitá věc ne, a
     z budovy nikdy nesmí být pozemek. */
  je('stavba se nezahazuje jako „není pozemek"', z.neniPozemek, undefined);
  je('bez ceny se nebere', z.bezCeny, 1);
  je('bez výměry se nebere', z.bezVymery, 1);
  je('bez okresu se nebere', z.bezOkresu, 1);
  je('bez místa se nebere', z.bezMista, 1);
  je('a prázdný záznam nic neshodí', z.prazdnyZaznam, 1);
  je('prázdná odpověď nic nevrátí', U.nabidkyZOdpovedi({}, vymeraZPopisu, druhZPopisu, {}).nabidky.length, 0);
  je('a nic taky ne', U.nabidkyZOdpovedi(null, vymeraZPopisu, druhZPopisu, {}).nabidky.length, 0);
}

/* ---- 4b) KE KAŽDÉMU ZAHOZENÍ UKÁZKA, A POČET Z ČÍSELNÍKU -------
   „bezVymery 119" může znamenat, že výměra v popisu opravdu není, i že
   ji čteme špatně — a to je rozdíl mezi „data za to nemůžou" a „můžeme
   my" (§366). A `PropertyTotalCount` je počet VŠEHO (757 věcí všeho
   druhu), ne počet pozemků: kdo ho vypíše jako „v kategorii Pozemky",
   lže o řád. První běh naostro to udělal, tohle to hlídá. */
{
  const z = {};
  U.nabidkyZOdpovedi({ Properties: [PACHT] }, vymeraZPopisu, druhZPopisu, z);
  pravda('u pachtu je vidět, co to bylo za nabídku',
    /Pacht pozemku/.test((z.ukazky || {}).pacht || ''), JSON.stringify(z.ukazky));
  const z2 = {};
  U.nabidkyZOdpovedi({ Properties: [{ ...PRODEJ, Description: 'Pozemek bez udané výměry.' ,
    Name: 'pozemek p. č. 9 v k. ú. Nic' }] }, vymeraZPopisu, druhZPopisu, z2);
  pravda('a u chybějící výměry je vidět popis, ze kterého se čte',
    /bez udané výměry/.test((z2.ukazky || {}).bezVymery || ''), JSON.stringify(z2.ukazky));

  je('počet v kategorii se bere z číselníku',
    U.pocetVKategorii({ Categories: [{ p02Id: 10, FilteredCount: 399,
      Subcategories: [{ p02Id: 13, FilteredCount: 286 }] }] }), 286);
  je('a bez číselníku se nic netvrdí', U.pocetVKategorii({}), null);
  /* ---- VELIKOST STRANY JE ZMĚŘENÝ STROP, NE VOLBA ---------------
     Změřeno 5. 11. 2026 v Actions nad tímhle API: PageSize 100 vrátí
     100 prvků, PageSize 1000 vrátí 25 (server spadne na svou vlastní
     stranu a v odpovědi má `DefaultPageSize: 0`, takže se to z ní ani
     nepozná).

     Je to past obráceně, než člověk čeká: zvětšit stranu znamená
     dostat míň. Se stovkou zvednutou „aby se to stáhlo na jeden dotaz"
     by robot bral 25 na stranu, při stropu deseti stran by stáhl 250
     nabídek z 276 — a nenahlásil by nic.

     Zkouška proto drží tu mez, a ne jen tu konstantu: kdo stovku
     zvedne, spadne tady. */
  pravda('na stranu se nebere víc, než server naměřeně unese',
    U.NA_STRANU <= U.NA_STRANU_STROP && U.NA_STRANU_STROP === 100,
    `NA_STRANU ${U.NA_STRANU}, strop ${U.NA_STRANU_STROP}`);
  pravda('a dotaz tu velikost opravdu posílá',
    JSON.parse(U.dotaz(1)).PageSize === U.NA_STRANU,
    U.dotaz(1).slice(0, 120));
  /* A ŽE SE TA MEZ NEDÁ OBEJÍT PARAMETREM. `dotaz()` bere velikost
     strany jako argument — robot mu posílá NA_STRANU, ale kdyby mu
     někdo podal tisíc, poslalo by se to na server a vrátilo 25. */
  pravda('a kdo si vyžádá víc, dostane jen tolik, kolik je strop',
    JSON.parse(U.dotaz(1, 1000)).PageSize <= U.NA_STRANU_STROP,
    U.dotaz(1, 1000).slice(0, 120));
  /* A robot ten počet opravdu bere odtud, ne z PropertyTotalCount. */
  const kod = readFileSync(new URL('./fetch-opportunities.mjs', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
  const telo = (kod.match(/async function fetchUzsvm\(\)[\s\S]*?\n}/) || [''])[0];
  pravda('robot hlásí počet z číselníku, ne počet všeho',
    /UZ\.pocetVKategorii\(/.test(telo) && !/PropertyTotalCount/.test(telo),
    telo.slice(0, 200));
  /* A PROJDE VŠECHNY KATEGORIE NEMOVITOSTÍ, ne jen pozemky. Číselník
     se čte ze zdroje (`kategorieNemovitosti`), takže když úřad přidá
     kategorii, robot ji vezme sám. Zadrátovaný seznam id by to neumil
     a nikdo by si toho nevšiml. */
  pravda('a projde všechny kategorie nemovitostí, ne jen pozemky',
    /UZ\.kategorieNemovitosti\(/.test(telo), telo.slice(0, 200));
  pravda('a ukázky vypisuje',
    /zahozeno\.ukazky/.test(telo), 'v logu by nebylo vidět, co se zahodilo');
}

/* ---- 5) DOTAZ MÁ TVAR, KTERÝ API ČEKÁ -------------------------- */
{
  const d = JSON.parse(U.dotaz(2, 100));
  je('strana a velikost strany', [d.Page, d.PageSize], [2, 100]);
  je('kategorie Pozemky je 13 (změřeno z číselníku)', d.CategoryId, 13);
  pravda('ukončené nabídky se nechtějí', d.ShowEndedProperties === false);
  pravda('a tělo je platný JSON se všemi poli, která API posílá',
    typeof d.ListType === 'string' && 'Fulltext' in d && 'State' in d, U.dotaz(1, 1));
}

/* ---- 6) MÍSTO, KTERÉ MÍSTEM NENÍ ------------------------------
   TOHLE JSOU SKUTEČNÁ MÍSTA, KTERÁ SE 4. 11. DOSTALA NA WEB. Na kartě
   stálo „p. p. č. 1759/1, okres Tachov" a geokodér hledal v mapě číslo
   parcely. Devatenáct z 118 zapojených nabídek. Pravidlo z §365
   („číslo spisu není místo") se vztahovalo na část před pomlčkou —
   tyhle tvary pomlčku nemají, takže propadly dál. */
{
  const NEJSOU_MISTA = [
    '303/115 a 303/116',
    'p. p. č. 1759/1',
    'p. p. č. 2022/5',
    'p. p. č. 365/12',
    'pozemek p. č. 1529',
    'pozemek p. č. 1738',
    'pozemek p. č. 245',
    'pozemek p.p.č. 122/1',
    'pozemek parc.č. 874/1',
    'POZEMEK ST. P. Č. 8',
    'aukce č. EAS/ULT/130/2026',
    'aukce č. EAS/ULT/131/2026',
    'aukce č. EAS/ULT/113/2026',
    'EAS/ULT/125/2026',
    'EAS/ULT/115/2026',
    'EAS/ULT/126/2026',
    'EAS/ULT/128/2026',
  ];
  for (const n of NEJSOU_MISTA) {
    je(`„${n}" není místo`, U.mistoZNazvu(n), '');
  }
  /* A DVĚMA SE MÍSTO NAOPAK ZACHRÁNÍ: mají ho v názvu, jen za ním visí
     parcela nebo číslo spisu. */
  je('„Staňkovice u Žatce p.p.č. 715/15" → obec', U.mistoZNazvu('Staňkovice u Žatce p.p.č. 715/15'), 'Staňkovice u Žatce');
  je('„Slavče u Trhových Svinů EAS/CB/153/2026" → obec',
    U.mistoZNazvu('Slavče u Trhových Svinů EAS/CB/153/2026'), 'Slavče u Trhových Svinů');
  /* A TVARY, KTERÉ FUNGOVALY, FUNGOVAT NEPŘESTALY. */
  je('k. ú. zůstává', U.mistoZNazvu('pozemek p. č. 233/3 v k. ú. Bukovec'), 'Bukovec');
  je('místo před pomlčkou zůstává', U.mistoZNazvu('Otinoves - pozemek parc. č. st. 37'), 'Otinoves');
  je('a víceslovné taky',
    U.mistoZNazvu('Bakov nad Jizerou - pozemek pozemková parcela č. 553/7'), 'Bakov nad Jizerou');
  je('místo za čárkou zůstává', U.mistoZNazvu('Pacht pozemku p.č. 4862/16, Napajedla'), 'Napajedla');
  je('a číslo spisu před „k. ú." pořád nepřebije obec',
    U.mistoZNazvu('EA/BBV/66/2026 - k. ú. Sedlec u Mikulova'), 'Sedlec u Mikulova');
  je('kdežto číslo spisu s parcelou dál místo nedá',
    U.mistoZNazvu('EA/BBV/66/2026 - pozemek parc. č. 12/3'), '');
  /* Očištění samo o sobě: ať je vidět, že se nemaže text, jen označení. */
  je('očištění nechá jméno být', U.ocistiMisto('Horní Dunajovice'), 'Horní Dunajovice');
  je('a z pouhého označení nechá prázdno', U.ocistiMisto('parc. č. 12/3'), '');
}

/* ---- 3h) KDE JMÉNO OBCE KONČÍ A ZAČÍNÁ TECHNICKÝ POPIS ----
 *
 * Naměřeno 4. 11. na ZVEŘEJNĚNÝCH datech, ne na fixturách: pět míst,
 * do kterých zasáhl popis nabídky. Dvě z nich nejsou jako obec vůbec
 * nic — „O CELKOVÉ VÝMĚŘE M2" a „id. pozemku" — a stála na kartě,
 * v titulku stránky, v její adrese i v sitemapě.
 *
 * Řeže se PŘED čištěním čísel: po odstranění čísel vypadá „o výměře
 * m2" jako dvě nevinná slova a nepoznalo by se, že to byl popis.
 * A když popis začíná hned na začátku, žádné jméno před ním není.
 *
 * Kontrola jde v OBOU směrech: co se odříznout má, i co se odříznout
 * nesmí. Bez druhé poloviny by se to dalo „opravit" tak, že by se
 * zahodila každá obec — jmenovitě Podolí a Vysoká, které začínají
 * podobně jako „podíl" a „v k. ú.".
 */
{
  const PRIPADY = [
    ['Blšany o výměře m2', 'Blšany'],
    ['Mašovice u Meclova-id. podíl a', 'Mašovice u Meclova'],
    ['Valtice - pozemek parcela číslo', 'Valtice'],
    ['O CELKOVÉ VÝMĚŘE M2', ''],
    ['id. pozemku', ''],
    ['Sedlec u Mikulova', 'Sedlec u Mikulova'],
    ['Černá v Pošumaví', 'Černá v Pošumaví'],
    ['Otinoves', 'Otinoves'],
    ['Veselí nad Lužnicí', 'Veselí nad Lužnicí'],
    ['Podolí', 'Podolí'],
    ['Vysoká', 'Vysoká'],
  ];
  je('technický popis se od jména obce odřízne a obec zůstane',
    PRIPADY.filter(([v, o]) => U.ocistiMisto(v) !== o)
      .map(([v, o]) => `${v} → ${JSON.stringify(U.ocistiMisto(v))} místo ${JSON.stringify(o)}`), []);
}

/* ---- 3i) PĚT SLEPÝCH MÍST, KTERÁ NAŠEL SABOTÁŽNÍ STROJ ----
 *
 * Smyčka samorozvoje hlásila, že tahle zkouška chytá 2 z 8 sabotáží.
 * Nález byl pravdivý a všech pět zbylých míst v `cti-uzsvm.mjs` leželo
 * na HRANÁCH a v POJISTKÁCH — tedy přesně tam, kde se u čtečky cizích
 * dat vady dějí.
 */
{
  /* a) DVOUZNAKOVÉ JMÉNO OBCE JE JMÉNO. Mez „aspoň dva znaky" je proti
     zbytkům jako „a" nebo „č", ne proti Aši — a Aš je skutečné město
     se dvěma písmeny. S mezí „víc než dva" by zmizelo. */
  /* POZOR NA ZAMASKOVANOU SABOTÁŽ: s názvem „Aš - pozemek parc. č. 5"
     by tahle kontrola prošla i s rozbitou mezí, protože místo zachrání
     poslední záchranná větev (v názvu je označení parcely, které jde
     odříznout). Název proto žádné označení nést nesmí — jinak se měří
     jiná cesta, než o které kontrola mluví. */
  je('dvouznakové jméno obce se přečte (Aš)',
    U.mistoZNazvu('Aš - trvalý travní porost'), 'Aš');

  /* b) A HRANA Z DRUHÉ STRANY. Strop 60 znaků je pojistka proti tomu,
     aby se za obec vydala celá věta; jméno PŘESNĚ na stropu je ještě
     jméno. Delší se nebere a nesmí po něm zůstat kus popisu — proto se
     zvlášť hlídá, že ve jméně obce nikdy nestojí slovo „pozemek". */
  const NA_STROPU = 'Lhota'.padEnd(60, 'a');
  je('jméno přesně na stropu 60 znaků se ještě přečte',
    U.mistoZNazvu(NA_STROPU + ' - trvalý travní porost'), NA_STROPU);
  je('a o znak delší se za jméno obce nevydává',
    U.mistoZNazvu('Lhota'.padEnd(61, 'a') + ' - trvalý travní porost'), '');
  /* A ať po odmítnutém jménu nezůstane kus popisu: ve jméně obce
     nikdy nestojí slovo „pozemek". */
  const delsi = U.mistoZNazvu('Lhota'.padEnd(61, 'a') + ' - pozemek parc. č. 5');
  pravda('a v žádném jméně obce nezůstane slovo „pozemek"',
    !/pozem/i.test(delsi), JSON.stringify(delsi));

  /* c) ČÁRKA NA KONCI NÁZVU. Místo se u části zdrojů bere za poslední
     čárkou; prázdná část by se stala „posledním" a místo by vyšlo
     prázdné. */
  je('čárka na konci názvu místo nesebere',
    U.mistoZNazvu('Pacht pozemku p.č. 4862/16, Napajedla,'), 'Napajedla');

  /* d) PACHT V NÁZVU, NE V POPISU. Oddíl 3) výš měří pacht napsaný
     v popisu („předmětem aukce je pacht"), takže vada v kontrole NÁZVU
     se tam nepoznala. U pachtu je cena ROČNÍ NÁJEM — pustit ho na web
     jako prodej pokazí i cenovou referenci, ne jen jednu kartu. */
  pravda('pacht napsaný v NÁZVU se pozná (i když popis mlčí)',
    U.jeProdej({ Name: 'Pacht pozemku p.č. 2025, Racková',
      Description: 'Pozemek se nachází v intravilánu obce.',
      StatusName: 'Aukce vyhlášena' }) === false,
    'pacht by se pustil na web jako prodej');

  /* e) POJISTKA V ČÍSELNÍKU KATEGORIÍ. Počet pozemků se hledá
     v `Categories` i v podkategoriích; prázdná položka v tom seznamu
     nesmí celé čtení shodit. Výjimka se musí ukázat jako POJMENOVANÁ
     chyba, ne jako pád zkoušky — bez obálky níž by CI zčervenalo bez
     hlášky, podle které se pozná proč. */
  const pocet = (() => {
    try {
      return U.pocetVKategorii({ Categories: [null, { p02Id: 13, FilteredCount: 286 }] });
    } catch (e) { return 'SPADLO: ' + (e && e.message); }
  })();
  je('prázdná položka v číselníku kategorií čtení neshodí', pocet, 286);
}

/* ---- 7) VŠECHNY NEMOVITOSTI, ALE JEN NEMOVITOSTI -----------------
   ==================================================================
   Od 5. 11. nese web všechny nemovitosti. ÚZSVM je největší státní
   prodejce, takže je to první rozšířený zdroj — a jsou tu dvě pasti,
   které by se jinak nepoznaly:

     1. MOVITÉ VĚCI. Je jich v nabídce ÚZSVM skoro polovina (změřeno
        5. 11.: 348 ze 729 — automobily, stroje, nábytek). Kdyby se
        pustily dál, ležely by na webu o nemovitostech osobní auta.
     2. BUDOVA JAKO POZEMEK. Kategorie „Stavby" neříká, co to je, ale
        říká, že to NENÍ pozemek. Bez toho příznaku by u stavby vyšel
        pozemek a obvyklá cena za m² pozemku by u budovy byla číslo
        bez významu — a verdikt „levné" postavený na něm lež.

   Číselník se nečte ze zadrátovaného seznamu id, ale ze zdroje
   (`p02IsRealty`), aby robot vzal novou kategorii sám. */
{
  je('pozemky, jednotky a podíly zdroj pojmenuje jednoznačně',
    ['Pozemky', 'Jednotky', 'Družstevní podíly'].map(U.katZKategorie),
    ['pozemek', 'byt', 'byt']);
  je('u obecných kategorií se kat nehádá a rozhodne text',
    ['Stavby', 'Jiné objekty'].map(U.katZKategorie), ['', '']);
  je('a neznámá kategorie taky nic netvrdí', U.katZKategorie('Automobily'), '');
  je('nemovitost se pozná i u obecné kategorie',
    ['Pozemky', 'Stavby', 'Jiné objekty', 'Jednotky', 'Družstevní podíly']
      .map(U.jeKategorieNemovitosti), [true, true, true, true, true]);
  je('ale movitá věc ne',
    ['Movité věci', 'Automobily', ''].map(U.jeKategorieNemovitosti),
    [false, false, false]);
  je('pozemková je jedině kategorie Pozemky',
    ['Pozemky', 'Stavby', 'Jednotky'].map(U.jePozemkovaKategorie),
    [true, false, false]);

  /* Číselník v tom tvaru, v jakém ho zdroj opravdu posílá (změřeno). */
  const CISELNIK = { Categories: [
    { p02Id: 10, p02Name: 'Nemovité věci a družstevní byty', p02IsRealty: true,
      FilteredCount: 367, Subcategories: [
        { p02Id: 12, p02Name: 'Družstevní podíly', p02IsRealty: true, FilteredCount: 3, Subcategories: null },
        { p02Id: 63, p02Name: 'Jednotky', p02IsRealty: true, FilteredCount: 3, Subcategories: null },
        { p02Id: 55, p02Name: 'Jiné objekty', p02IsRealty: true, FilteredCount: 7, Subcategories: null },
        { p02Id: 13, p02Name: 'Pozemky', p02IsRealty: true, FilteredCount: 276, Subcategories: null },
        { p02Id: 11, p02Name: 'Stavby', p02IsRealty: true, FilteredCount: 78, Subcategories: null },
      ] },
    { p02Id: 1, p02Name: 'Movité věci', p02IsRealty: false, FilteredCount: 348, Subcategories: null },
  ] };
  const kat = U.kategorieNemovitosti(CISELNIK);
  je('z číselníku vyjdou právě listy nemovitostí',
    kat.map((k) => k.id).sort((a, b) => a - b), [11, 12, 13, 55, 63]);
  /* RODIČ V SEZNAMU BÝT NESMÍ: změřeno 5. 11., že `CategoryId: 10`
     nefiltruje vůbec a vrátí i automobily. */
  pravda('rodičovská kategorie se mezi ně nedostane',
    !kat.some((k) => k.id === 10), JSON.stringify(kat.map((k) => k.id)));
  pravda('movité věci taky ne',
    !kat.some((k) => k.id === 1), JSON.stringify(kat.map((k) => k.id)));
  je('a nese počty ze zdroje', (kat.find((k) => k.id === 13) || {}).pocet, 276);
  je('bez číselníku vyjde prázdno', U.kategorieNemovitosti({}).length, 0);
  je('a nic taky', U.kategorieNemovitosti(null).length, 0);

  /* A TEĎ NA NABÍDKÁCH. Stavba se vezme, ale musí nést příznak, že
     pozemek to není; pozemek nenese nic (je výchozí a v datech by to
     byly jen kilobajty navíc); jednotka má kat = byt; auto se zahodí
     a počítá se zvlášť, aby se v logu poznalo, co propadlo. */
  const z7 = {};
  const { nabidky } = U.nabidkyZOdpovedi({ Properties: [
    { ...PRODEJ },
    /* POZOR NA SLOVA, KTERÝMI SE POPISUJE BUDOVA. Tady nejdřív stálo
       „Budova o zastavěné ploše 240 m2" — a propadla, protože čtečka
       výměry „zastavěnou plochu" ČTE SCHVÁLNĚ NE: u pozemku je to past
       („na pozemku stojí chata o zastavěné ploše cca 25 m²" dřív dalo
       výměru pozemku 25). U budovy je přitom zastavěná plocha právě to
       správné číslo. Je to tedy pravidlo závislé na kategorii a patří
       do fáze, kde se předělává cenový model — ne do záplaty tady.
       Fixtura proto mluví tak, jak čtečka umí. */
    { ...PRODEJ, Id: 1, CategoryName: 'Stavby',
      Name: 'budova č. p. 12 v k. ú. Bukovec',
      Description: 'Budova o výměře 240 m2 se nachází v centru obce.' },
    { ...PRODEJ, Id: 2, CategoryName: 'Jednotky',
      Name: 'jednotka č. 12/3 v k. ú. Bukovec',
      Description: 'Jednotka o výměře 68 m2 v pátém nadzemním podlaží.' },
    { ...PRODEJ, Id: 3, CategoryName: 'Movité věci', Name: 'osobní automobil Škoda Octavia' },
  ] }, vymeraZPopisu, druhZPopisu, z7);
  je('movitá věc se zahodí a počítá se zvlášť', z7.movitaVec, 1);
  je('nemovitostí projdou tři', nabidky.length, 3);
  const pozemek = nabidky.find((n) => n._key === 'uzsvm-149475');
  const stavba = nabidky.find((n) => n._key === 'uzsvm-1');
  const jednotka = nabidky.find((n) => n._key === 'uzsvm-2');
  je('pozemek nenese kat (je výchozí)', pozemek && pozemek.kat, undefined);
  je('a nenese ani příznak „není pozemek"', pozemek && pozemek._neniPozemek, undefined);
  je('stavba kat nehádá', stavba && stavba.kat, undefined);
  je('ale příznak „není pozemek" nese', stavba && stavba._neniPozemek, true);
  je('jednotka je byt', jednotka && jednotka.kat, 'byt');
  je('a taky není pozemek', jednotka && jednotka._neniPozemek, true);
  /* ---- KATEGORIE Z VLASTNÍCH SLOV ZDROJE -------------------------
     ==================================================================
     Naměřeno naostro 5. 11.: první běh robota po zapojení kategorií
     přinesl 30 nepozemkových nabídek a VŠECHNY vyšly jako „jiná
     nemovitost". Nebyla to slabost pravidel — hádalo se z textu, ve
     kterém předmět prodeje vůbec nebyl. Robot skládá text z `place`,
     `druh` a `extra`, tedy z obce, druhu PARCELY a termínu aukce;
     jméno a popis nabídky („…, č.p. 442, rod. dům") má v ruce jedině
     tahle čtečka a do dat je nepředává.

     Rozpoznávání se proto předává sem jako šestý argument — stejně
     jako čtení výměry a druhu, aby si čtečka netahala prohlížečové
     moduly. Měří se obojí: že se bez něj chování nezmění (zpětná
     slučitelnost) a že s ním u obecné kategorie „Stavby" vyjde dům. */
  {
    const katFalesny = (t) => (/rod\. dum|rodinn\w* dom/i.test(String(t)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? 'dum' : null);
    const dum = { ...PRODEJ, Id: 9, CategoryName: 'Stavby',
      Name: 'budova c. p. 442 v k. ú. Bukovec',
      Description: 'Budova o výměře 240 m2, součástí je stavba: č.p. 442, rod. dum.' };
    const bez = U.nabidkyZOdpovedi({ Properties: [dum] }, vymeraZPopisu, druhZPopisu, {});
    je('bez rozpoznávání se nic nezmění (kategorie se nehádá)',
      bez.nabidky[0] && bez.nabidky[0].kat, undefined);
    je('a příznak „není pozemek" nese dál',
      bez.nabidky[0] && bez.nabidky[0]._neniPozemek, true);
    const s6 = U.nabidkyZOdpovedi({ Properties: [dum] }, vymeraZPopisu, druhZPopisu, {},
      undefined, katFalesny);
    je('s rozpoznáváním vyjde u „Stavby" dům', s6.nabidky[0] && s6.nabidky[0].kat, 'dum');
    /* A POZEMKOVÝ VÝSLEDEK SE ZAHAZUJE. Kdyby text u „Stavby" řekl
       „pozemek", je to druh parcely POD stavbou (§415), ne předmět
       prodeje — zapsat ho by znamenalo pustit stavbu do cenového
       modelu pozemků. */
    const vzdyPozemek = () => 'pozemek';
    const sp = U.nabidkyZOdpovedi({ Properties: [dum] }, vymeraZPopisu, druhZPopisu, {},
      undefined, vzdyPozemek);
    je('ale „pozemek" u stavby se nezapíše', sp.nabidky[0] && sp.nabidky[0].kat, undefined);
    je('a zůstane „není pozemek"', sp.nabidky[0] && sp.nabidky[0]._neniPozemek, true);
    /* A U POZEMKU SE ROZPOZNÁVÁNÍ NEPTÁ VŮBEC: číselník zdroje je
       jednoznačný a silnější než text. */
    const pozemkovy = U.nabidkyZOdpovedi({ Properties: [{ ...PRODEJ }] },
      vymeraZPopisu, druhZPopisu, {}, undefined, () => 'byt');
    je('u kategorie „Pozemky" text nic nepřepíše',
      pozemkovy.nabidky[0] && pozemkovy.nabidky[0].kat, undefined);
  }

  /* ROBOT MUSÍ TEN PŘÍZNAK OPRAVDU POUŽÍT. Bez toho by stavba, u které
     text nic neprozradí, skončila jako pozemek — a nikdo by to
     nepoznal, protože stránka se jen přegeneruje a vypadá normálně. */
  const celyKod = readFileSync(new URL('./fetch-opportunities.mjs', import.meta.url), 'utf8');
  pravda('robot z příznaku dělá „jinou nemovitost", ne pozemek',
    /_neniPozemek\)\s*o\.kat\s*=\s*'jine'/.test(celyKod.replace(/\s+/g, ' ')),
    'v robotovi chybí doplnění kategorie „jine" u budovy bez poznatelného textu');
}

console.log('ÚZSVM — nabídky majetku státu');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb.`);
if (chyb) console.error(`::error::ÚZSVM: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`);
process.exit(chyb ? 1 : 0);
