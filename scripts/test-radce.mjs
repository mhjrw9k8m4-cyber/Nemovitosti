// Test rádce u pozemku (js/radce.js) — bez prohlížeče, na vymyšlených datech.
//
// Spuštění: node scripts/test-radce.mjs
//
// Rádce říká lidem, na co si dát pozor, než dají za pozemek statisíce.
// Proto se hlídá hlavně tohle:
//
//  · rady se řídí KONKRÉTNÍM pozemkem, ne jen druhem — dražba za tři dny
//    musí říct něco jiného než dražba za půl roku,
//  · prošlý termín se nepřipomíná (nic horšího než „zbývá −40 dní"),
//  · u podezřele levné nabídky se první otázka ptá na spoluvlastnický podíl,
//  · a hlavně: tmavá varianta (mapa) i světlá (stránka pozemku) počítají
//    obsah JEDNÍM voláním, takže si nemůžou protiřečit. Dřív to byly TŘI
//    samostatné kopie rad a přesně takhle se rozešel cenový verdikt.
import { readFileSync } from 'node:fs';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { vzorekStaci, procNeni } from './vzorek-urednich-cen.mjs';

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

// Oba soubory jsou prosté skripty, ne moduly — načteme je do globálu.
// Pořadí je důležité: rádce si bere druhGroup z cenového modelu.
new Function(readFileSync(new URL('../js/ceny.js', import.meta.url), 'utf8'))();
new Function(readFileSync(new URL('../js/radce.js', import.meta.url), 'utf8'))();
const { PK_CENY, PK_RADCE } = globalThis;
pravda('rádce se načetl', !!(PK_RADCE && PK_RADCE.rady), 'globální PK_RADCE chybí');

/** Datum posunuté o N dní od dneška, ve tvaru, v jakém ho mají data. */
function zaDni(n) {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const klice = (r) => r.radky.map((x) => x.klic);

// --- 1) Rady se řídí druhem pozemku ----------------------------------
const orna = { place: 'A', okres: 'Kolín', type: 'sale', druh: 'orná půda', area: 5000, price: 200000 };
const les = { place: 'B', okres: 'Kolín', type: 'sale', druh: 'lesní pozemek', area: 5000, price: 200000 };
const stavebni = { place: 'C', okres: 'Kolín', type: 'sale', druh: 'stavební pozemek', area: 800, price: 1600000 };
pravda('u orné půdy se mluví o vynětí ze ZPF', /ZPF|zemědělského půdního fondu/.test(PK_RADCE.rady(orna).radky[0].txt));
pravda('u lesa se mluví o lesním zákoně', /lesního zákona/.test(PK_RADCE.rady(les).radky[0].txt));
pravda('u stavebního pozemku se připomínají sítě a příjezd', /sítě a příjezd/.test(PK_RADCE.rady(stavebni).radky[0].txt));

// --- 2) Termín dražby: naléhavost podle toho, kolik zbývá ------------
const brzy = { ...orna, type: 'drazba', extra: 'dražba ' + zaDni(3) };
const pozdeji = { ...orna, type: 'drazba', extra: 'dražba ' + zaDni(23) };
const daleko = { ...orna, type: 'drazba', extra: 'dražba ' + zaDni(120) };
const prosle = { ...orna, type: 'drazba', extra: 'dražba ' + zaDni(-40) };
const rBrzy = PK_RADCE.rady(brzy), rPozd = PK_RADCE.rady(pozdeji);
pravda('dražba za tři dny varuje, že je málo času',
  /málo času/.test((rBrzy.radky.find((x) => x.klic === 'Kolik zbývá času') || {}).txt || ''),
  JSON.stringify(klice(rBrzy)));
pravda('a je to označené jako varování',
  (rBrzy.radky.find((x) => x.klic === 'Kolik zbývá času') || {}).lvl === 'warn');
pravda('dražba za 23 dní zmíní počet dní, ale nestraší',
  /23 dní/.test((rPozd.radky.find((x) => x.klic === 'Kolik zbývá času') || {}).txt || '') &&
  (rPozd.radky.find((x) => x.klic === 'Kolik zbývá času') || {}).lvl === 'mid');
pravda('dražba za čtyři měsíce řádek o čase nemá',
  !klice(PK_RADCE.rady(daleko)).includes('Kolik zbývá času'));
// Prošlý termín se zamlčet nedá — záznam tu zůstává kvůli historii, takže
// o něm musí být řeč. Jen to nesmí vyjít jako „do dražby zbývá −40 dní";
// to je ta nejtrapnější možná chyba a rovnou se podle ní pozná stroj.
const rProsle = PK_RADCE.rady(prosle);
const radekProsle = rProsle.radky.find((x) => x.klic === 'Kolik zbývá času') || {};
pravda('u prošlého termínu se řekne, že už minul',
  /už minul/.test(radekProsle.txt || ''), JSON.stringify(klice(rProsle)));
pravda('a je to označené jako varování, ne jako běžná informace',
  radekProsle.lvl === 'warn', `úroveň ${radekProsle.lvl}`);
pravda('s odkazem na dražebníka, ať si člověk ověří, jak dopadla',
  /dražebníka/.test(radekProsle.txt || ''));
pravda('nikde nevyjde záporný počet dní',
  !/[-−]\s?\d+\s*dn/.test(JSON.stringify(rProsle)),
  'rádce počítá i zpětně a napsal záporné číslo dní');

// --- 3) Výměra mluví jen tam, kde má co říct -------------------------
pravda('u malé parcely se řekne, že se hodí spíš k rozšíření sousedního',
  /rozšíření sousedního/.test((PK_RADCE.rady({ ...orna, area: 180 }).radky.find((x) => x.klic === 'Co znamená výměra') || {}).txt || ''));
pravda('u velké plochy se zmíní daň a pacht',
  /dan[íi] z nemovitých věcí|daní z nemovitých věcí/i.test((PK_RADCE.rady({ ...orna, area: 90000 }).radky.find((x) => x.klic === 'Co znamená výměra') || {}).txt || ''));
pravda('u běžné výměry se o ní nemluví vůbec',
  !klice(PK_RADCE.rady({ ...orna, area: 3000 })).includes('Co znamená výměra'),
  'rada o výměře se ukazuje i tam, kde není co říct');

// --- 4) Cena: rádce mluví TÝMŽ modelem jako cenový verdikt -----------
function pole(n, f) { return Array.from({ length: n }, (_, i) => f(i)); }
const BEZNE = pole(12, (i) => ({ place: 'S' + i, okres: 'Cheb', type: 'sale',
  druh: 'stavební pozemek', area: 1000, price: 2000000 }));
const PODIL = { place: 'Podíl', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek', area: 1000, price: 3000 };
const model = PK_CENY.postav([...BEZNE, PODIL]);
const rPodil = PK_RADCE.rady(PODIL, model);
pravda('u podezřele levné nabídky se mluví o spoluvlastnickém podílu',
  /spoluvlastnický podíl/.test((rPodil.radky.find((x) => x.klic === 'Co říká cena') || {}).txt || ''),
  JSON.stringify(klice(rPodil)));
pravda('a první otázka se ptá rovnou na to',
  /podíl/i.test(rPodil.otazky[0] || ''), JSON.stringify(rPodil.otazky));
pravda('u běžné nabídky se o podílu nemluví',
  !/podíl/i.test(JSON.stringify(PK_RADCE.rady(BEZNE[0], model))),
  'podíl se zmiňuje i tam, kde pro to není důvod');
pravda('bez cenového modelu se řádek o ceně prostě neukáže',
  !klice(PK_RADCE.rady(PODIL)).includes('Co říká cena'),
  'rádce si cenu domýšlí i bez modelu');

/* ÚŘEDNÍ CENA (§ 12): RÁDCE NESMÍ HÁDAT DŮVOD, KTERÝ WEB ZNÁ.
   U prodeje státní půdy stanoví cenu úřad, ne trh — cenový blok nad
   rádcem to říká naplno. Rádce ale tiskl dál „nejčastěji je v inzerátu
   výměra celé parcely, ale prodává se jen spoluvlastnický podíl…
   ověřte si to na listu vlastnictví" a u dvou nabídek rovnou „může to
   být příležitost". Změřeno na ostrých datech: 151 ze 204 stránek
   (74 %) tvrdilo o té ceně něco, co neplatí.
   Vzorek je schválně takový, že by BEZ té větve spadl do varování
   o pochybné ceně — jinak by kontrola neukázala, že nová větev stojí
   dřív než ty staré. */
const SPU = { place: 'Státní', okres: 'Cheb', type: 'sale', druh: 'stavební pozemek',
  area: 1000, price: 150000, extra: 'prodej státní půdy (SPÚ, § 12)' };
const modelSPU = PK_CENY.postav([...BEZNE, SPU]);
pravda('vzorek § 12 model opravdu pozná', !!PK_CENY.spravniCena(SPU),
  'spravniCena na něm nesedí — kontroly níž by neznamenaly nic');
const tSPU = (PK_RADCE.rady(SPU, modelSPU).radky.find((x) => x.klic === 'Co říká cena') || {}).txt || '';
pravda('u úřední ceny se řekne, že ji stanovil úřad podle § 12',
  /nestanovil trh, ale úřad/.test(tSPU) && /§ 12/.test(tSPU), tSPU.slice(0, 160));
pravda('a nehádá se u ní podíl, dražba ani chyba v inzerátu',
  !/spoluvlastnický podíl/.test(tSPU) && !/chyba v inzerátu/.test(tSPU)
  && !/list[uě] vlastnictví/i.test(tSPU), tSPU.slice(0, 160));
pravda('ani se nechválí jako příležitost', !/příležitost/.test(tSPU), tSPU.slice(0, 160));
pravda('a místo ceny se ověřuje kupující (oprávněná osoba)',
  /oprávněná osoba jste/.test(tSPU), tSPU.slice(0, 160));
/* A že se ta větev nerozlezla jinam: tatáž nabídka bez zmínky o SPÚ
   musí dostat starou radu. */
const tBezSPU = (PK_RADCE.rady({ ...SPU, extra: '' },
  PK_CENY.postav([...BEZNE, { ...SPU, extra: '' }])).radky
  .find((x) => x.klic === 'Co říká cena') || {}).txt || '';
pravda('bez zmínky o SPÚ zůstává rada o ceně beze změny',
  !/nestanovil trh, ale úřad/.test(tBezSPU) && /pod/.test(tBezSPU), tBezSPU.slice(0, 160));

// --- 5) Otázky se řídí druhem i kategorií ----------------------------
pravda('u zemědělské půdy se ptá na pacht', /pacht/i.test(PK_RADCE.rady(orna).otazky.join(' ')));
pravda('u stavebního pozemku na přípojky', /přípojky/i.test(PK_RADCE.rady(stavebni).otazky.join(' ')));
pravda('u dražby na dražební jistotu', /jistota/i.test(PK_RADCE.rady(brzy).otazky.join(' ')));
pravda('vždycky právě tři otázky', [orna, les, stavebni, brzy, PODIL]
  .every((d) => PK_RADCE.rady(d, model).otazky.length === 3));
pravda('a na přístup z veřejné cesty se ptá u každého',
  [orna, les, stavebni, brzy].every((d) => /přístup z veřejné/i.test(PK_RADCE.rady(d).otazky.join(' '))));

// --- 6) Obě podoby říkají totéž --------------------------------------
// Tmavá varianta je pro panel na mapě, světlá pro stránku pozemku.
// Kdyby se počítaly zvlášť, můžou se rozejít — a přesně to se u cenového
// verdiktu stalo.
for (const d of [orna, les, stavebni, brzy, PODIL]) {
  const t = PK_RADCE.html(d, model).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const s = PK_RADCE.htmlSvetla(d, model).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // Tmavá má navíc jen titulek rozbalovátka; zbytek textu musí sedět.
  if (!t.includes(s.slice(0, 400))) {
    pravda(`tmavá i světlá varianta říkají totéž (${d.place})`, false,
      `světlá: ${s.slice(0, 120)}…`);
    break;
  }
}
pravda('tmavá i světlá varianta říkají u všech pozemků totéž', chyb === 0 || zpravy[zpravy.length - 1].startsWith('  ✓'));

// --- 7) Rady nejsou nikde jinde v kódu -------------------------------
for (const f of ['../js/main.js', '../js/pozemek.js']) {
  const t = readFileSync(new URL(f, import.meta.url), 'utf8');
  pravda(`${f.replace('../', '')} nemá vlastní kopii rad`,
    !/function\s+(buildInfo|typeCaution)\s*\(/.test(t),
    'rady se zase kopírují — stačí změnit jednu a web si u téhož pozemku protiřečí');
}


/* --- Rady mají mluvit o TOMHLE pozemku, ne obecně -------------------
 * Stížnost: „tyhle texty by měly být víc konkrétní na daný pozemek a víc
 * přesné." Rádce měl přitom k dispozici víc, než používal.
 */
{
  const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const M = PK_CENY.postav(DATA);
  const text = (d) => PK_RADCE.rady(d, M).radky.map((x) => x.klic + ': ' + (x.txt || '')).join('\n');
  const blok = (d, klic) => (PK_RADCE.rady(d, M).radky.find((x) => x.klic === klic) || {}).txt || '';

  /* 1) SÍTĚ Z INZERÁTU. Robot je čte z popisu do pole `site` a má je
     1 211 z 1 966 nabídek (62 %) — rádce je ignoroval a i tam, kde
     inzerát elektřinu a vodu vypisuje, radil obecné „ověřte sítě". */
  const seSitemi = DATA.filter((d) => d.site && d.site.length);
  pravda(`v datech jsou sítě z inzerátů (${seSitemi.length})`, seSitemi.length >= 200);
  const bezZminky = seSitemi.filter((d) => !blok(d, 'Co uvádí inzerát'));
  pravda('u každé nabídky se sítěmi se o nich rádce zmíní', bezZminky.length === 0, 'zbylo: ' + bezZminky.length);
  const bezSiti = DATA.filter((d) => !d.site || !d.site.length);
  {
    const vymyslene = bezSiti.filter((d) => blok(d, 'Co uvádí inzerát'));
    pravda('a u ostatních si nic nevymýšlí', vymyslene.length === 0,
      'vymyšleno u: ' + vymyslene.slice(0, 3).map((d) => d.place).join(', '));
  }

  const sVodou = DATA.find((d) => (d.site || []).indexOf('voda') >= 0 && (d.site || []).indexOf('kanalizace') < 0);
  if (sVodou) {
    const t = blok(sVodou, 'Co uvádí inzerát');
    pravda('co inzerát uvádí, se jmenuje ve 4. pádě', /uvádí[^.]*vodu/.test(t), t.replace(/<[^>]+>/g, ''));
    pravda('a o čem nepíše, v 6. pádě', /O [^.]*kanalizaci[^.]*se nepíše/.test(t), t.replace(/<[^>]+>/g, ''));
    /* A hlavně: nikdy se netvrdí, že síť CHYBÍ — z mlčení inzerátu to
       nevyplývá a byla by to lež o cizím pozemku. */
    pravda('ale netvrdí se, že tam chybí', /neznamená to/.test(t), t.replace(/<[^>]+>/g, ''));
  }

  /* 2) DRUH PŘESNĚ. Skupina „Stavební / zastavěná" míchá 268 stavebních
     pozemků s devíti zastavěnými plochami, kde už něco stojí. */
  const stavebni = DATA.find((d) => /^stavební pozemek$/i.test(d.druh || ''));
  /* 27. 12.: hledá se zastavěná plocha, která je POZEMEK, ne stavba.
     Mezi zastavěnými plochami jsou i záznamy, které rádce rozpozná
     jako budovu (jeStavba) — ty dostávají jinou první otázku
     („V čím je to vlastnictví?"), takže blok „Dá se tu stavět?"
     u nich právem chybí. Zkouška na ně padla ve chvíli, kdy robot
     přinesl novou dávku dat a jedna taková se dostala na začátek
     seznamu. Měří se to, co měřit má: pozemek. */
  const zastavena = DATA.find((d) => /^zastavěná plocha/i.test(d.druh || '')
    && PK_RADCE.rady(d, M).radky.some((x) => x.klic === 'Dá se tu stavět?'));
  if (stavebni && zastavena) {
    const a = blok(stavebni, 'Dá se tu stavět?');
    const b = blok(zastavena, 'Dá se tu stavět?');
    pravda('stavební pozemek a zastavěná plocha nedostanou tutéž větu', a !== b);
    pravda('u zastavěné plochy se řekne, že tam něco stojí', /stojí/.test(b), b.replace(/<[^>]+>/g, ''));
  }
  /* PŘESNOST: územní plán neznáme, známe zápis v katastru. Dřív tu stálo
     „Územním plánem určeno k zástavbě" a tentýž odstavec to o dvě věty
     dál sám popíral. */
  if (stavebni) {
    const a = blok(stavebni, 'Dá se tu stavět?');
    pravda('a netvrdí se, co říká územní plán', !/Územním plánem\s+<b>určeno/.test(a),
      a.replace(/<[^>]+>/g, ''));
    pravda('u stavebního pozemku se pořád připomínají sítě a příjezd', /sítě a příjezd/.test(a));
  }

  /* 3) CENA S ČÍSLY. „O 40 % pod obvyklou" se nedá ověřit ani přepočítat;
     chybí v tom cena za metr, s čím se srovnává a z kolika nabídek. */
  const sOdhadem = DATA.filter((d) => { const o = M.odhad(d); return o && o.podleVelikosti && o.podOdhadem >= 25; });
  pravda(`nabídky s vyčísleným rozdílem existují (${sOdhadem.length})`, sOdhadem.length >= 10);
  /* U PODÍLU je věta jiná — říká, kolik metrů kupující dostane a za
     kolik, a o srovnání s okolím schválně nemluví (srovnat se nedá).
     Konkrétní čísla v ní ale být musí taky. Podíl s neznámým zlomkem
     je výjimka: cenu za metr z něj spočítat nejde a rádce to říká
     rovnou, místo aby si číslo vymyslel. */
  /* DRUHÁ VÝJIMKA JE ÚŘEDNÍ CENA (§ 12), a je ze stejného důvodu jako
     podíl: srovnávat se nedá, takže rádce o srovnání nemluví. Čísla
     o trhu u ní nechybí — tiskne je cenový blok NAD rádcem (medián
     Kč/m² i velikost vzorku), a rádce má říkat to, co na stránce jinde
     není. Výjimka musí být ČÁSTEČNÁ: kontrola níž hlídá, že těch
     nabídek je dost na to, aby se projevila, a zároveň že po jejich
     odečtení zůstane dost celých nabídek k měření. */
  const uredni = sOdhadem.filter((d) => PK_CENY.spravniCena(d));
  const cele = sOdhadem.filter((d) => !d.podil && !PK_CENY.spravniCena(d));
  const podily = sOdhadem.filter((d) => d.podil && PK_CENY.zaMetr(d) != null);
  pravda(`a je z čeho měřit (${cele.length} celých, ${podily.length} podílů)`,
    cele.length >= 10 && podily.length >= 5);
  pravda(`výjimka na § 12 něco vyjímá, a ne všechno (${uredni.length} z ${sOdhadem.length})`
    + procNeni(uredni.length, 10),
    (vzorekStaci(uredni.length, 10) && uredni.length < sOdhadem.length),
    `${uredni.length} z ${sOdhadem.length}`);
  pravda('a u úřední ceny rádce o srovnání s okolím nemluví',
    uredni.every((d) => /nestanovil trh, ale úřad/.test(blok(d, 'Co říká cena'))),
    uredni.filter((d) => !/nestanovil trh, ale úřad/.test(blok(d, 'Co říká cena')))
      .slice(0, 2).map((d) => d.place).join(', '));
  const bezCisel = cele.filter((d) => {
    const t = blok(d, 'Co říká cena');
    return !(/Kč\/m²/.test(t) && /srovnáno s[\s\u00a0]\d+/.test(t));
  });
  pravda('u vyčísleného rozdílu stojí i cena za metr a z kolika nabídek', bezCisel.length === 0,
    'bez čísel: ' + bezCisel.slice(0, 2).map((d) => d.place).join(', '));
  const podilBezCisel = podily.filter((d) => !/Kč\/m²/.test(blok(d, 'Co říká cena')));
  pravda('a u podílu stojí, kolik metrů a za kolik kupující dostane', podilBezCisel.length === 0,
    'bez čísel: ' + podilBezCisel.slice(0, 2).map((d) => d.place).join(', '))

  /* 3b) PROCENTO A KORUNY MUSÍ MLUVIT O TÉMŽE. U podílu se procento
     počítá z ceny CELÉ parcely, ale cena za metr z výměry PODÍLU. Když
     obojí stálo v jedné větě, věta si odporovala: „o 61 % pod obvyklou"
     a hned „50 Kč/m² proti obvyklým 42 Kč/m²", tedy nad. Ať se větve
     rádce přeuspořádají jakkoli, tohle se stát nesmí. */
  {
    /* [\s\u00a0], ne obyčejná mezera: jednotka se od 1. 11. sází
       nezlomitelnou (viz test-sazba, blok o skládání v prohlížeči),
       a KORUNY o pár řádků níž to tak měly odjakživa. */
    /* I MEZERA PO PŘEDLOŽCE JE OD 9. 11. NEZLOMITELNÁ: jednopísmenné
       „o" se jinak lámalo na konec řádku (viz test-sazba-dom). Vzor
       proto snese obojí na obou místech. */
    const PROC = /<b>o[\s\u00a0](\d+)[\s\u00a0]% (pod|nad)<\/b>/;
    /* Mezera před jednotkou je od zavedení české sazby nezlomitelná
       (scripts/sazba.mjs), ale vzor musí snést obojí — jinak by kontrola
       po změně formátu tiše přestala cokoli nacházet. */
    const KORUNY = /<b>([\d\u00a0]+)[\s\u00a0]Kč\/m²<\/b> proti obvyklým <b>([\d\u00a0]+)[\s\u00a0]Kč\/m²<\/b>/;
    const cislo = (x) => +x.replace(/\u00a0/g, '');
    let obojí = 0;
    const spor = [];
    for (const d of DATA) {
      const t = blok(d, 'Co říká cena');
      const p2 = PROC.exec(t), k2 = KORUNY.exec(t);
      if (!p2 || !k2) continue;
      obojí++;
      if ((p2[2] === 'pod') !== (cislo(k2[1]) < cislo(k2[2]))) spor.push(d);
    }
    pravda(`věty, kde stojí procento i koruny, existují (${obojí})`, obojí >= 50,
      'kontrola níž by neměla co ověřovat');
    pravda('a procento míří stejným směrem jako ty koruny', spor.length === 0,
      spor.slice(0, 2).map((d) => d.place + ': ' + blok(d, 'Co říká cena').replace(/<[^>]+>/g, '').slice(0, 130)).join(' | '));
  }

  /* 4) RADA O SPÚ PATŘÍ JEN SPÚ. Dostávalo ji všech 1 658 běžných
     inzerátů typu „na prodej"; nabídek státního pozemkového úřadu je 204. */
  const bezny = DATA.find((d) => d.type === 'sale' && !/SPÚ|státní půd/i.test(d.extra || ''));
  const spu = DATA.find((d) => /SPÚ|státní půd/i.test(d.extra || ''));
  if (bezny) pravda('běžnému inzerátu se neradí o pachtýřích SPÚ',
    !/pachtýř/i.test(blok(bezny, 'Na co si dát pozor')), blok(bezny, 'Na co si dát pozor').replace(/<[^>]+>/g, ''));
  if (spu) pravda('a nabídce SPÚ ano', /pachtýř/i.test(blok(spu, 'Na co si dát pozor')),
    blok(spu, 'Na co si dát pozor').replace(/<[^>]+>/g, ''));

  /* 4b) VÝMĚRA TÉHLE PARCELY. Blok „Dá se tu stavět?" měl osm různých
     textů na 1 966 pozemků a v žádném jediné číslo. U zemědělské půdy
     se přitom z výměry počítá odvod za vynětí — to je údaj, který o
     rozhodnutí něco mění, a rádce ho zná. */
  const zpf = DATA.filter((d) => /orná|travní|louka|vinice|ovocný sad/i.test(d.druh || '')
    && typeof d.area === 'number' && d.area > 0);
  pravda(`zemědělských pozemků s výměrou je z čeho měřit (${zpf.length})`, zpf.length >= 100);
  {
    const bezVymery = zpf.filter((d) => {
      const t = blok(d, 'Dá se tu stavět?');
      // výměra se píše s pevnou mezerou po tisících, proto \u00a0
      return t.indexOf(String(Math.round(d.area)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0m²') < 0;
    });
    pravda('u zemědělské půdy stojí v radě o stavbě výměra té parcely', bezVymery.length === 0,
      'bez výměry: ' + bezVymery.slice(0, 3).map((d) => d.place + ' ' + d.area).join(', '));
  }
  /* U lesa rozhoduje hranice jednoho hektaru — a rádce má říct, na které
     straně té hranice TENHLE les leží, ne jen že hranice existuje. */
  {
    const maly = DATA.find((d) => /lesní/i.test(d.druh || '') && d.area > 0 && d.area < 10000);
    const velky = DATA.find((d) => /lesní/i.test(d.druh || '') && d.area >= 10000);
    if (maly) pravda('u lesa pod hektar se řekne, že je pod hranicí',
      /pod hektar/.test(blok(maly, 'Dá se tu stavět?')),
      blok(maly, 'Dá se tu stavět?').replace(/<[^>]+>/g, ''));
    if (velky) pravda('a u lesa nad hektar, že je nad ní',
      /nad hranic/.test(blok(velky, 'Dá se tu stavět?')),
      blok(velky, 'Dá se tu stavět?').replace(/<[^>]+>/g, ''));
  }

  /* 4c) RÁDCE SI NESMÍ ODPOROVAT SÁM SE SEBOU. „Přístup z veřejné cesty
     — ten se z inzerátu pozná nejhůř a chybí nejčastěji" chodilo všem
     1 658 běžným inzerátům, i těm 1 080 (65 %), kde o pár řádků výš
     stálo „Inzerát zmiňuje příjezdovou cestu". */
  {
    /* JEN TAM, KDE SE PŘÍSTUP ŘEŠÍ. Věta o příjezdu z veřejné cesty
       patří parcele a stavbě, která na parcele stojí. U bytu a garáže
       se k jednotce chodí domem — tam by to byla rada o něčem jiném,
       než co se prodává (viz pristup() v js/radce.js). */
    const naParcele = (d) => {
      const k = (globalThis.PKKategorie && globalThis.PKKategorie.klic)
        ? globalThis.PKKategorie.klic(d.kat || '') : (d.kat || 'pozemek');
      return k !== 'byt' && k !== 'garaz';
    };
    const bezne = DATA.filter((d) => d.type === 'sale' && !/SPÚ|státní půd/i.test(d.extra || '') && naParcele(d));
    {
      const jednotky = DATA.filter((d) => d.type === 'sale' && !naParcele(d));
      const zbytecne = jednotky.filter((d) => /přístup z veřejné cesty/.test(blok(d, 'Na co si dát pozor')));
      pravda(`u bytů a garáží se o příjezdu z veřejné cesty nemluví (${jednotky.length} nabídek)`,
        zbytecne.length === 0, 'mluví u: ' + zbytecne.slice(0, 3).map((d) => d.place).join(', '));
    }
    const sCestou = bezne.filter((d) => (d.site || []).indexOf('cesta') >= 0);
    const bezCesty = bezne.filter((d) => (d.site || []).indexOf('cesta') < 0);
    pravda(`inzerátů, které příjezd samy uvádějí, je dost (${sCestou.length} z ${bezne.length})`,
      sCestou.length >= 100 && bezCesty.length >= 10);
    const protirecici = sCestou.filter((d) => /chybí nejčastěji/.test(blok(d, 'Na co si dát pozor')));
    pravda('kde inzerát příjezd uvádí, se netvrdí, že přístup nejčastěji chybí',
      protirecici.length === 0, 'protiřečí si u: ' + protirecici.slice(0, 3).map((d) => d.place).join(', '));
    const mlcici = sCestou.filter((d) => !/veřejné komunikac/.test(blok(d, 'Na co si dát pozor')));
    pravda('a místo toho se ptá, jestli je ta cesta veřejná', mlcici.length === 0,
      'mlčí u: ' + mlcici.slice(0, 3).map((d) => d.place).join(', '));
    const zapomenuti = bezCesty.filter((d) => !/přístup z veřejné cesty/.test(blok(d, 'Na co si dát pozor')));
    pravda('kde inzerát o příjezdu mlčí, se na přístup upozorní dál', zapomenuti.length === 0,
      'zapomenuto u: ' + zapomenuti.slice(0, 3).map((d) => d.place).join(', '));
  }

  /* 5) Nic z toho nesmí rádce položit. */
  let padlo = 0;
  for (const d of DATA) { try { text(d); } catch (e) { padlo++; } }
  pravda('rady se spočítají pro každou nabídku v datech', padlo === 0, 'zbylo: ' + padlo);
}

console.log('\nRádce u pozemku — rady podle skutečných údajů');
/* --- Energie nebo stromy na velkém poli -----------------------------
   Řádek smí vzniknout jen tam, kde ta úvaha stojí, a NESMÍ tvrdit výnos:
   sklon, orientaci ani zastínění neznáme, takže číslo „kolik by to
   vyrobilo" by si web vymyslel. */
{
  const velkeOrna = { ...orna, area: 72600 };
  const maleOrna = { ...orna, area: 5000 };
  const velkyLes = { ...les, area: 72600 };
  const velkeStavebni = { ...stavebni, area: 72600 };
  const KLIC = 'Energie nebo stromy?';
  const radek = (d) => PK_RADCE.rady(d, null).radky.find((x) => x.klic === KLIC);

  pravda('na velkém poli se o fotovoltaice mluví', !!radek(velkeOrna), 'řádek nevznikl');
  pravda('na malém poli ne (na 0,5 ha ta úvaha nestojí)', !radek(maleOrna), 'řádek vznikl');
  pravda('na lese ne (výstavba je prakticky vyloučená)', !radek(velkyLes), 'řádek vznikl');
  pravda('ani na stavebním pozemku', !radek(velkeStavebni), 'řádek vznikl');

  const t = radek(velkeOrna) ? radek(velkeOrna).txt : '';
  pravda('je v tom výměra TOHO pozemku', /7,26[\s\u00a0]ha/.test(t), t.slice(0, 120));
  pravda('jmenuje všechny tři rozhodující věci', /územní plán/.test(t) && /třídu ochrany/.test(t)
    && /kapacita pro připojení/.test(t), t.replace(/<[^>]+>/g, '').slice(0, 200));
  /* Tohle je ta hlavní: žádný výnos, žádné kWh, žádné „vydělá". */
  pravda('a NEtvrdí žádný výnos (kWh, MWh, Kč za rok)',
    !/kwh|mwh|kilowat|megawat|vydělá|výnos [0-9]|ročně [0-9]/i.test(t),
    t.replace(/<[^>]+>/g, ''));
}

// --- Rady sedí k TYPU NEMOVITOSTI -----------------------------------
// Rádce se narodil pro pozemky, ale v datech je dnes tisícovka bytů.
// Majitel poslal snímek bytu 27 m², kde web radil ověřit v územním
// plánu, „zda se na něm dá stavět", a srovnával cenu s pozemky téhož
// druhu. U bytu to není nepřesnost, to je nesmysl — a kdo ho přečte,
// přestane věřit i tomu, co je spočítané správně.
{
  // Kategorie se čte z PKKategorie; bez něj by rádce spadl zpátky na
  // pozemek, takže se načítá i ten modul (a druh, na kterém stojí).
  new Function(readFileSync(new URL('../js/druh.js', import.meta.url), 'utf8'))();
  new Function(readFileSync(new URL('../js/kategorie.js', import.meta.url), 'utf8'))();

  const text = (d) => PK_RADCE.rady(d, null).radky.map((x) => x.klic + ' ' + x.txt).join(' ');
  const otazky = (d) => PK_RADCE.rady(d, null).otazky.join(' ');

  const byt = { kat: 'byt', druh: 'byt', area: 27, price: 2496074, type: 'sale', okres: 'Praha', site: [] };
  const tb = text(byt);
  pravda('u bytu se nemluví o stavbě na pozemku',
    !/Dá se tu stavět|územním plánu|zastavitel/i.test(tb), tb.replace(/<[^>]+>/g, '').slice(0, 200));
  pravda('u bytu se nemluví o parcelách ani o rozšíření sousedního pozemku',
    !/parcel|sousedního pozemku|půdního fondu/i.test(tb), tb.replace(/<[^>]+>/g, '').slice(0, 200));
  pravda('u bytu se radí to, co se u bytu řeší (vlastnictví, SVJ, fond oprav)',
    /družstevn/i.test(tb) && /SVJ/.test(tb) && /fondu oprav/i.test(tb), tb.replace(/<[^>]+>/g, '').slice(0, 200));
  pravda('a výměra se bere jako podlahová plocha, ne jako parcela',
    /garsoniéra/i.test(tb) && /podlahové plochy/i.test(tb), tb.replace(/<[^>]+>/g, '').slice(0, 200));
  pravda('první otázka u bytu míří na vlastnictví', /vlastnictví/i.test(otazky(byt)), otazky(byt));

  const dum = { kat: 'dum', druh: 'dům', area: 180, price: 7500000, type: 'sale', okres: 'Brno-venkov', site: [] };
  const td = text(dum);
  pravda('u domu se řeší pozemek POD domem, ne územní plán',
    /pozemek pod ní|zahrada a příjezd/i.test(td) && !/Dá se tu stavět/.test(td), td.replace(/<[^>]+>/g, '').slice(0, 200));

  const garaz = { kat: 'garaz', druh: 'garáž', area: 18, price: 350000, type: 'sale', okres: 'Most', site: [] };
  pravda('u garáže se ptáme, komu patří pozemek pod ní',
    /pozemek pod garáží/i.test(otazky(garaz)), otazky(garaz));

  // A pozemek zůstal pozemkem: větev pro stavby se nesmí plést do toho,
  // co web uměl dřív.
  const orna = { kat: '', druh: 'orná půda', area: 5000, price: 250000, type: 'sale', okres: 'Znojmo', site: [] };
  pravda('pozemek dál dostává větu o územním plánu a vynětí',
    /Dá se tu stavět/.test(text(orna)), text(orna).replace(/<[^>]+>/g, '').slice(0, 160));

  // Cenová věta musí srovnávat s tím, co se prodává.
  const model = {
    neduveryhodna: () => false,
    odhad: () => ({ podleVelikosti: true, podOdhadem: 56, zaM2: 92000, vzorek: 231, uroven: 'okres', kde: 'Praha' }),
  };
  const cenaRadek = (d) => (PK_RADCE.rady(d, model).radky.find((x) => x.klic === 'Co říká cena') || {}).txt || '';
  pravda('cena bytu se srovnává s byty, ne s pozemky',
    /bytů/.test(cenaRadek(byt)) && !/pozemk/i.test(cenaRadek(byt)), cenaRadek(byt).replace(/<[^>]+>/g, ''));
  pravda('cena pozemku se dál srovnává s pozemky téhož druhu',
    /pozemků téhož druhu/.test(cenaRadek(orna)), cenaRadek(orna).replace(/<[^>]+>/g, ''));
}

console.log(zpravy.join('\n'));

console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Rádce: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
