// Testy hlídání lokality (js/hlidani-logika.js).
//
// Spuštění: node scripts/test-hlidani.mjs
//
// Tahle logika rozhoduje, co je pro člověka „nový pozemek". Když se splete
// směrem dolů, hlídání mlčí a člověk o příležitost přijde. Když nahoru,
// odznak svítí naprázdno a za pár dní si ho nikdo nevšimne.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const H = createRequire(import.meta.url)(path.join(ROOT, 'js', 'hlidani-logika.js'));
/* Výpis nových pozemků staví seznam z týchž hlídání — a musí z nich
   vyjít stejná čísla jako tady. Proto se zkouší spolu. */
const F = createRequire(import.meta.url)(path.join(ROOT, 'js', 'nove-pozemky.js'));

let bezi = 0, spadlo = 0;
const vysledky = [];
function je(skupina, popis, vyslo, cekano) {
  bezi++;
  const a = JSON.stringify(vyslo), b = JSON.stringify(cekano);
  if (a !== b) { spadlo++; vysledky.push(`  ✕ ${skupina}: ${popis}\n      čekáno ${b}, vyšlo ${a}`); }
}

const P = (o) => Object.assign({ type: 'sale', okres: 'Kolín', place: 'Kolín', druh: 'stavební pozemek',
  parcel: '123/4', price: 500000, area: 800 }, o);

/* ---------------- shoda s hledáním ---------------- */
je('shoda', 'prázdné hledání bere vše', H.matches({}, P()), true);
je('shoda', 'okres sedí bez diakritiky', H.matches({ okres: 'kolin' }, P()), true);
je('shoda', 'okres sedí s diakritikou', H.matches({ okres: 'Kolín' }, P()), true);
je('shoda', 'jiný okres nesedí', H.matches({ okres: 'Tábor' }, P()), false);
// Lidé píšou do políčka „kde" i obec, ne jen okres — musí projít obojí.
je('shoda', 'hledá se i podle obce', H.matches({ okres: 'Zásmuky' }, P({ place: 'Zásmuky', okres: 'Kolín' })), true);
je('shoda', 'druh sedí', H.matches({ druh: 'stavební' }, P()), true);
je('shoda', 'jiný druh nesedí', H.matches({ druh: 'louka' }, P()), false);
je('shoda', 'typ sedí', H.matches({ ptype: 'sale' }, P()), true);
je('shoda', 'jiný typ nesedí', H.matches({ ptype: 'drazba' }, P()), false);

/* ---------------- místo: hotový název, ne kus slova ----------------
   Hlídané místo se porovnávalo podřetězcem kdekoli. Na skutečných datech
   to dělalo 141 falešných shod u sedmi okresů — a u hlídání to nejsou
   jen „výsledky navíc", podle toho chodí upozornění. */
je('místo', 'okres Jičín není Nový Jičín',
  H.matches({ okres: 'Jičín' }, P({ okres: 'Nový Jičín', place: 'Nový Jičín' })), false);
je('místo', 'okres Most není Mosty u Jablunkova',
  H.matches({ okres: 'Most' }, P({ okres: 'Frýdek-Místek', place: 'Mosty u Jablunkova' })), false);
je('místo', 'ani Dlouhý Most',
  H.matches({ okres: 'Most' }, P({ okres: 'Liberec', place: 'Dlouhý Most' })), false);
je('místo', 'ani Kněžmost (uprostřed slova)',
  H.matches({ okres: 'Most' }, P({ okres: 'Mladá Boleslav', place: 'Kněžmost' })), false);
je('místo', 'Teplice nejsou Teplice nad Metují',
  H.matches({ okres: 'Teplice' }, P({ okres: 'Náchod', place: 'Teplice nad Metují' })), false);
je('místo', 'Písek není Moravský Písek',
  H.matches({ okres: 'Písek' }, P({ okres: 'Hodonín', place: 'Moravský Písek' })), false);
// Ale co se trefit MÁ, se trefit musí.
je('místo', 'vlastní okres sedí dál',
  H.matches({ okres: 'Most' }, P({ okres: 'Most', place: 'Horní Jiřetín' })), true);
je('místo', 'vlastní obec sedí dál',
  H.matches({ okres: 'Most' }, P({ okres: 'Most', place: 'Most' })), true);
/* PRAHA NENÍ PRAHA-VÝCHOD. Dřív tu stálo, že „kdo hlídá Prahu, chce
   i okresy kolem ní", a okres se proto bral i jako předpona. Byl to
   odhad a v praxi neobstál: karta hlídání hlásila „Celkem sedí: 139
   pozemků", ale odkaz „Zobrazit na mapě" z téže karty jich ukázal 28.
   Zbylých 113 byly Praha-východ a Praha-západ — samostatné okresy, a
   ještě ve Středočeském kraji. Dvě různá čísla pro totéž hlídání se
   obhájit nedají.
   Pravidlo je teď stejné jako jinde na webu: hotový název okresu
   znamená právě ten okres. Kdo chce okolí, založí si na ně hlídání. */
je('místo', 'Praha není okres Praha-východ',
  H.matches({ okres: 'Praha' }, P({ okres: 'Praha-východ', place: 'Máslovice' })), false);
je('místo', 'ani Praha-západ', H.matches({ okres: 'Praha' }, P({ okres: 'Praha-západ', place: 'Bojanovice' })), false);
je('místo', 'ale Praha-východ napsaná celá sedí',
  H.matches({ okres: 'Praha-východ' }, P({ okres: 'Praha-východ', place: 'Máslovice' })), true);
je('místo', 'pomlčka jde napsat i mezerou',
  H.matches({ okres: 'praha vychod' }, P({ okres: 'Praha-východ', place: 'Máslovice' })), true);
/* Předpona se ale neruší úplně. „Plzeň", „Brno" ani „Ústí" žádný okres
   toho jména nejsou — pod tím jménem si nic jiného než všechny jejich
   okresy představit nelze, tak se berou všechny. Rozdíl proti Praze je
   přesně tenhle: Praha okresem JE. */
je('místo', 'Plzeň bere Plzeň-jih, protože okres Plzeň neexistuje',
  H.matches({ okres: 'Plzeň' }, P({ okres: 'Plzeň-jih', place: 'Blovice' })), true);
je('místo', 'Brno bere Brno-venkov', H.matches({ okres: 'Brno' }, P({ okres: 'Brno-venkov', place: 'Rosice' })), true);
je('místo', 'napsané „okres Kolín" se taky trefí',
  H.matches({ okres: 'okres Kolín' }, P()), true);

/* Druh: volba „sad" má najít „ovocný sad" — celé slovo uvnitř názvu.
   Kus slova stačit nesmí. */
je('místo', 'druh „sad" najde ovocný sad', H.matches({ druh: 'sad' }, P({ druh: 'ovocný sad' })), true);
je('místo', 'ale „sad" není „sady u lesa" jako kus slova',
  H.matches({ druh: 'ada' }, P({ druh: 'ovocný sad' })), false);

/* ---------------- cena a výměra ---------------- */
je('meze', 'pod maximem projde', H.matches({ max_price: 600000 }, P()), true);
je('meze', 'nad maximem neprojde', H.matches({ max_price: 400000 }, P()), false);
je('meze', 'přesně na maximu projde', H.matches({ max_price: 500000 }, P()), true);
je('meze', 'nad minimem výměry projde', H.matches({ min_area: 500 }, P()), true);
je('meze', 'pod minimem výměry neprojde', H.matches({ min_area: 1000 }, P()), false);
// Pozemek bez ceny nesmí projít cenovým filtrem — jinak by se do „do 300 tisíc"
// namíchaly dražby bez uvedené ceny a hlídání by hlásilo nesmysly.
je('meze', 'pozemek bez ceny neprojde cenovým filtrem',
  H.matches({ max_price: 600000 }, P({ price: 0 })), false);
je('meze', 'pozemek bez výměry neprojde filtrem výměry',
  H.matches({ min_area: 100 }, P({ area: 0 })), false);

/* ---------------- vybavení ---------------- */
je('vybavení', 'požadovaná elektřina chybí',
  H.matches({ features: ['Elektřina'] }, P({ features: ['Voda'] })), false);
je('vybavení', 'požadovaná elektřina je',
  H.matches({ features: ['Elektřina'] }, P({ features: ['Voda', 'Elektřina'] })), true);
je('vybavení', 'chce se dvojí, je jen jedno',
  H.matches({ features: ['Elektřina', 'Voda'] }, P({ features: ['Elektřina'] })), false);
je('vybavení', 'přístupová cesta se bere z pole access',
  H.matches({ features: ['Přístupová cesta'] }, P({ access: 'zpevněná cesta' })), true);
je('vybavení', 'bez cesty neprojde',
  H.matches({ features: ['Přístupová cesta'] }, P({ access: 'přes cizí pozemek' })), false);

/* Tohle je oprava mrtvého filtru. Pole `features` a `access` mají POUZE
   inzeráty vložené majitelem přes web — ze sbíraných nabídek ho nemá
   ani jedna z 1966. Zaškrtnutím „Elektřina" si tak člověk hlídání
   zúžil na hrstku vlastních inzerátů a nepřišlo mu NIKDY nic, aniž by
   se to kdekoli dozvěděl. Robot přitom tytéž údaje čte z popisu
   nabídky do pole `site` (elektřina u 169 nabídek, voda u 196, cesta
   u 1024). Hlídání je teď bere jako rovnocenný zdroj. */
je('vybavení', 'elektřina se uzná i z popisu nabídky (pole site)',
  H.matches({ features: ['Elektřina'] }, P({ site: ['elektrina'] })), true);
je('vybavení', 'voda taky', H.matches({ features: ['Voda'] }, P({ site: ['voda', 'cesta'] })), true);
je('vybavení', 'kanalizace taky', H.matches({ features: ['Kanalizace'] }, P({ site: ['kanalizace'] })), true);
je('vybavení', 'plyn taky', H.matches({ features: ['Plyn'] }, P({ site: ['plyn'] })), true);
je('vybavení', 'cesta z popisu se uzná i bez pole access',
  H.matches({ features: ['Přístupová cesta'] }, P({ site: ['cesta'] })), true);
je('vybavení', 'co v popisu není, neprojde',
  H.matches({ features: ['Elektřina'] }, P({ site: ['voda'] })), false);
je('vybavení', 'dvojí požadavek se dá složit z obou zdrojů',
  H.matches({ features: ['Elektřina', 'Voda'] }, P({ features: ['Elektřina'], site: ['voda'] })), true);
/* Vybavení, které se z popisu vyčíst nedá, musí zůstat přísné —
   jinak by „Oplocení" najednou procházelo komukoli. */
je('vybavení', 'oplocení se z popisu nevyrábí',
  H.matches({ features: ['Oplocení'] }, P({ site: ['elektrina', 'voda', 'cesta'] })), false);

/* ---------------- otisk ---------------- */
je('otisk', 'stejný pozemek má stejný otisk', H.keyOf(P()) === H.keyOf(P()), true);
je('otisk', 'změna ceny je jiný pozemek', H.keyOf(P()) === H.keyOf(P({ price: 600000 })), false);
je('otisk', 'diakritika otisk nemění', H.keyOf(P({ okres: 'Kolín' })), H.keyOf(P({ okres: 'kolin' })));
// Musí sedět s keyOf() v js/hlidani-logika.js, jinak by aplikace hlásila
// jako nové něco, co už člověk viděl (a naopak).
je('otisk', 'tvar otisku se nezměnil', H.keyOf(P()), 'sale|kolin|kolin|123/4|500000|800');

/* ---------------- počet nových ---------------- */
const DATA = [P(), P({ parcel: '9/1', price: 300000 }), P({ okres: 'Tábor', place: 'Tábor', parcel: '5/5' })];
je('nové', 'bez viděných jsou nové všechny, co sedí',
  H.novychProHledani({ okres: 'Kolín', seen_keys: [] }, DATA), 2);
je('nové', 'viděný se nepočítá',
  H.novychProHledani({ okres: 'Kolín', seen_keys: [H.keyOf(DATA[0])] }, DATA), 1);
je('nové', 'všechny viděné = nula',
  H.novychProHledani({ okres: 'Kolín', seen_keys: DATA.map(H.keyOf) }, DATA), 0);
je('nové', 'hledání mimo lokalitu nic nenajde',
  H.novychProHledani({ okres: 'Brno', seen_keys: [] }, DATA), 0);

// Jeden pozemek může sedět na dvě hledání. Na odznaku se smí objevit jednou,
// jinak by číslo rostlo s počtem hledání, ne s počtem pozemků.
const DVE = [{ okres: 'Kolín', seen_keys: [] }, { druh: 'stavební', seen_keys: [] }];
je('nové', 'pozemek ve dvou hledáních se počítá jednou', H.novychCelkem(DVE, DATA), 3);
je('nové', 'žádné hledání = nic na odznaku', H.novychCelkem([], DATA), 0);
je('nové', 'žádná data nespadnou', H.novychCelkem(DVE, []), 0);

/* ---------------- výsledek ---------------- */
/* ---------- Širší meze u hlídání ----------------------------------- */
/* Hlídání umělo jen „nejvýš tolik korun" a „aspoň tolik metrů". Na pozemky
   je to málo: kdo hledá stavební parcelu, potřebuje i horní hranici výměry
   (tisíc metrů ano, deset hektarů ne) a hlavně cenu za metr — podle té se
   pozemky srovnávají nejčastěji. */
{
  const pozemek = { type: 'sale', okres: 'Kolín', place: 'Velim', druh: 'orná půda',
    price: 200000, area: 5000 };   // 40 Kč/m²
  je('širší meze', 'bez mezí sedí všechno', H.matches({}, pozemek), true);
  je('širší meze', 'cena za m² pod mezí projde', H.matches({ max_perm2: 50 }, pozemek), true);
  je('širší meze', 'cena za m² nad mezí neprojde', H.matches({ max_perm2: 30 }, pozemek), false);
  je('širší meze', 'spodní hranice ceny odfiltruje levnější', H.matches({ min_price: 300000 }, pozemek), false);
  je('širší meze', 'a propustí dražší', H.matches({ min_price: 100000 }, pozemek), true);
  je('širší meze', 'horní hranice výměry odfiltruje větší', H.matches({ max_area: 1000 }, pozemek), false);
  je('širší meze', 'a propustí menší', H.matches({ max_area: 9000 }, pozemek), true);
  je('širší meze', 'meze se skládají dohromady',
    H.matches({ min_area: 1000, max_area: 9000, max_perm2: 45, min_price: 100000 }, pozemek), true);
  // Cena za metr se nedá spočítat bez obojího — takový pozemek nesmí projít.
  je('širší meze', 'bez výměry se cena za m² neurčí, takže neprojde',
    H.matches({ max_perm2: 50 }, { type: 'sale', price: 200000 }), false);
  // Staré hledání (bez nových polí) musí dál fungovat beze změny.
  je('širší meze', 'staré hledání zůstává platné',
    H.matches({ okres: 'Kolín', max_price: 300000, min_area: 1000 }, pozemek), true);
}

/* ---------- Duplicity se počítají na jednom místě ------------------- */
/* Mapa hlásila 1 940 pozemků a hlídání 1 953 — každá stránka si odstraňovala
   duplicity po svém. Teď to dělá jedna funkce. */
{
  const a = { place: 'Trubín', okres: 'Beroun', price: 1875000, area: 3000, druh: 'orná půda' };
  const b = { place: 'Trubín', okres: 'Beroun', price: 1875000, area: 3000, druh: 'orná půda' };
  const c = { place: 'Trubín', okres: 'Beroun', price: 1875000, area: 3100, druh: 'orná půda' };
  je('duplicity', 'týž pozemek dvakrát se započítá jednou', H.bezDuplicit([a, b]).length, 1);
  je('duplicity', 'jiná výměra je jiný pozemek', H.bezDuplicit([a, c]).length, 2);
  je('duplicity', 'prázdný seznam nevadí', H.bezDuplicit([]).length, 0);
  je('duplicity', 'nic k odstranění = beze změny', H.bezDuplicit([a, c, { place: 'X' }]).length, 3);

  /* Shoda ve všem ostatním ještě neznamená týž pozemek. V Polici nad Metují
     takhle zmizely TŘI dražby: čtyři sousední parcely (769/274, /276, /277,
     /278) měly stejnou výměru i vyvolávací cenu, ale každá svůj termín.
     Web z nich ukazoval jednu. */
  const zaklad = { place: 'Police nad Metují', okres: 'Náchod', price: 268000, area: 1149,
    druh: 'orná půda', type: 'drazba' };
  const p1 = Object.assign({}, zaklad, { parcel: '769/278', extra: 'dražba 2026-09-24' });
  const p2 = Object.assign({}, zaklad, { parcel: '769/277', extra: 'dražba 2026-10-15' });
  je('duplicity', 'jiná parcela i termín = jiná dražba', H.bezDuplicit([p1, p2]).length, 2);
  je('duplicity', 'jiná parcela, stejný termín = pořád jiný pozemek',
    H.bezDuplicit([p1, Object.assign({}, p2, { extra: p1.extra })]).length, 2);
  je('duplicity', 'stejná parcela, jiný termín = jiná dražba téhož pozemku',
    H.bezDuplicit([p1, Object.assign({}, p2, { parcel: p1.parcel })]).length, 2);
  je('duplicity', 'stejná parcela i termín = jeden záznam',
    H.bezDuplicit([p1, Object.assign({}, p1)]).length, 1);
  /* Když parcelní číslo jeden ze záznamů nezná (u inzerátů to je pravidlo),
     rozhoduje dál shoda v ostatním — tam je opakování ze dvou zdrojů
     pravděpodobnější než náhodná shoda ceny i výměry na metr. */
  je('duplicity', 'chybějící parcela nebrání spojení',
    H.bezDuplicit([Object.assign({}, zaklad, { parcel: '—' }), Object.assign({}, zaklad, { parcel: '769/278' })]).length, 1);

  /* TÝŽ POZEMEK ZE DVOU STRAN: vyhrává majitel.
     Prodávající, který má pozemek na Bezrealitkách, si ho sem přidá
     odkazem a formulář z něj čísla předvyplní — jeho záznam tedy vyjde
     shodně se sbíranou nabídkou. Sbíraná se do seznamu dostane dřív
     (majitelé se přidávají až za ni), takže by ta jeho tiše zmizela:
     člověk přidá inzerát, nic se nestane a nikde se nedozví proč.
     A i kdyby se nestalo tohle: záznam od majitele nese přímý kontakt
     bez provize a bez portálu mezi tím. */
  const sbirany = { place: 'Trubín', okres: 'Beroun', price: 1875000, area: 3000, druh: 'orná půda', type: 'sale' };
  const odMajitele = Object.assign({}, sbirany, { type: 'majitel', contact: '777111222' });
  const spojeno = H.bezDuplicit([sbirany, odMajitele]);
  je('duplicity', 'ze dvou stran zůstane jeden záznam', spojeno.length, 1);
  je('duplicity', 'a je to ten od majitele', spojeno[0].type, 'majitel');
  /* Pořadí nesmí rozhodovat: majitel vyhraje, ať přijde první nebo druhý. */
  je('duplicity', 'i když přijde první', H.bezDuplicit([odMajitele, sbirany])[0].type, 'majitel');
  /* A dva sbírané mezi sebou ať se chovají jako dřív. */
  je('duplicity', 'dvě sbírané nabídky se pořád slijí do jedné',
    H.bezDuplicit([sbirany, Object.assign({}, sbirany)]).length, 1);
}

/* Seznam okresů je v js/hlidani-logika.js vypsaný, protože modul nemá
   odkud ho vzít — a vypsaný seznam se umí rozejít s daty. Tohle je to
   jediné místo, kde se to pozná. */
{
  const zOkresu = Object.keys(
    JSON.parse(readFileSync(new URL('../data/okresy.json', import.meta.url), 'utf8')).okresy);
  const opp = JSON.parse(
    readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  /* Nejdřív přímo: vypsaný seznam se musí rovnat tomu v datech. Pouhé
     zkoušení chování na to nestačí — vypadne-li ze seznamu okres, který
     není předponou žádného jiného (třeba Praha-východ), nezmění se
     navenek vůbec nic a rozdíl by se projevil až tím, že by se do
     seznamu jednou přidal okres, který tam patřit nemá. */
  je('okresy', 'vypsaný seznam okresů se rovná tomu v datech',
    (H.OKRESY || []).slice().sort().join('|'), zOkresu.slice().sort().join('|'));

  /* A pak chováním: název, který je okresem, nesmí přitáhnout jiný. */
  const pritahuje = [];
  for (const a of zOkresu) {
    for (const b of zOkresu) {
      if (a === b) continue;
      if (H.matches({ okres: a }, P({ okres: b, place: b }))) pritahuje.push(a + ' → ' + b);
    }
  }
  je('okresy', 'hotový název okresu nepřitáhne jiný okres', pritahuje.length, 0,
    pritahuje.slice(0, 5).join(', '));

  /* A totéž na skutečných datech: kolik hlídání „Praha" napočítá musí
     souhlasit s tím, kolik je v datech pozemků v okrese Praha. */
  for (const jm of ['Praha', 'Brno-venkov', 'Most', 'Ústí nad Labem']) {
    const sedi = opp.filter((o) => H.matches({ okres: jm }, o)).length;
    const vdatech = opp.filter((o) => o.okres === jm).length;
    je('okresy', `hlídání „${jm}" napočítá tolik, kolik jich v okrese je`, sedi, vdatech);
  }
}

/* --- TATÁŽ NABÍDKA DVAKRÁT ------------------------------------------
 * Robot sbírá z víc zdrojů a tatáž nabídka bývá v datech dvakrát,
 * jednou z každého (dnes 13 dvojic z 1 972; liší se jen adresou).
 * Jako „2 nové" by to byla lež o jednom pozemku. novychCelkem() to
 * počítalo přes klíče odjakživa, novychProHledani() ne — dvě funkce
 * na totéž s jiným výsledkem.
 */
{
  const A = P({ parcel: '1' });
  const dvakrat = [A, Object.assign({}, A, { url: 'https://jiny-zdroj.cz/1' })];
  je('duplicity', 'tatáž nabídka ze dvou zdrojů je jedna nová',
    H.novychProHledani({ okres: 'Kolín', seen_keys: [] }, dvakrat), 1);
  je('duplicity', 'a odznak v menu ji počítá stejně',
    H.novychCelkem([{ okres: 'Kolín', seen_keys: [] }], dvakrat), 1);
  je('duplicity', 'dvě různé nabídky zůstanou dvě',
    H.novychProHledani({ okres: 'Kolín', seen_keys: [] }, [A, P({ parcel: '2' })]), 2);

  /* A totéž musí platit i pro CENTRUM UPOZORNĚNÍ. To si nové pozemky
     dlouho filtrovalo po svém a duplicitu neznalo: hlásilo 1 970 nových
     pozemků, zatímco stránka hlídání i mapa jich ukazovaly 1 957 — a to
     na tu stránku právě odkazoval odznak, na který se klikalo.
     Teď obojí čte z noveProHledani(), tak ať to tak zůstane. */
  const feedDvakrat = F.zeHlidani([{ id: 1, okres: 'Kolín', seen_keys: [] }], dvakrat);
  je('duplicity', 'centrum upozornění ji taky počítá jednou',
    feedDvakrat[0] ? feedDvakrat[0].pocet : -1, 1);
  je('duplicity', 'a nevypíše ji v seznamu dvakrát',
    feedDvakrat[0] ? feedDvakrat[0].polozky.length : -1, 1);
  je('duplicity', 'ani mezi klíči k označení za přečtené',
    feedDvakrat[0] ? new Set(feedDvakrat[0].vsechnyKlice).size : -1,
    feedDvakrat[0] ? feedDvakrat[0].vsechnyKlice.length : -2);

  /* Že se to opravdu čte z jednoho místa, ne že se pravidlo napsalo
     podruhé: na SKUTEČNÝCH datech musí obě čísla souhlasit. Kdyby se
     rozešla, je to zpátky ta chyba výš. */
  const skutecna = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const hlidaniCR = { id: 9, label: 'celá ČR', seen_keys: [] };
  const zFeedu = F.zeHlidani([hlidaniCR], skutecna);
  je('duplicity', `centrum a stránka hlídání hlásí na skutečných datech totéž`,
    zFeedu[0] ? zFeedu[0].pocet : -1, H.novychProHledani(hlidaniCR, skutecna));
  je('duplicity', 'a je to opravdu hodně pozemků (jinak zkouška nic neměří)',
    (zFeedu[0] ? zFeedu[0].pocet : 0) > 500, true);
}

/* --- CO SE OZNAČÍ JAKO VIDĚNÉ, MUSÍ VIDĚNÉ ZŮSTAT ------------------
 *
 * mark_search_seen dostane pole klíčů a celé seen_keys jím PŘEPÍŠE.
 * Posílaly se klíče jen NOVÝCH pozemků, takže se o zbytek přišlo —
 * a odznak se pak nikdy neusadil:
 *   1. návštěva  20 nových → označí → seen_keys 20
 *   2. znovu      0 nových                                  ✓
 *   3. robot přidá 3 → 3 nové → označí → seen_keys už jen 3
 *   4. znovu     20 „nových" — těch, co člověk dávno viděl   ✕
 *   5. znovu      3 „nové"  … a pak pořád dokola 20 / 3
 *
 * Proto se tu nezkouší jedno kolo, ale celý ten cyklus: kdyby se
 * posílaly zase jen nové, kolo 4 spadne.
 */
{
  const A = P({ parcel: 'a' }), B = P({ parcel: 'b' }), C = P({ parcel: 'c' });
  const hled = { id: 'h1', okres: 'Kolín', seen_keys: [] };
  // Přesně to, co dělá server: přepis polem, které pošle appka.
  const oznac = (data) => {
    const u = F.zeHlidani([hled], data)[0];
    const nove = u ? u.pocet : 0;
    if (u) hled.seen_keys = u.vsechnyKlice;
    return nove;
  };
  je('viděné', '1. návštěva: všechno je nové', oznac([A, B]), 2);
  je('viděné', '2. hned znovu: nic nového', oznac([A, B]), 0);
  je('viděné', '3. přibyl jeden: jeden nový', oznac([A, B, C]), 1);
  je('viděné', '4. a teď už nic — dřív se tu vrátily dva', oznac([A, B, C]), 0);
  je('viděné', '5. ani po dalším načtení', oznac([A, B, C]), 0);

  /* A ať je vidět, že se opravdu ukládají VŠECHNY klíče, ne jen nové:
     po označení musí seen_keys obsahovat i ty, které nové nebyly. */
  const hled2 = { id: 'h2', okres: 'Kolín', seen_keys: [H.keyOf(A)] };
  /* Čte se opatrně: když pravidlo o novinkách někdo rozbije tak, že
     nevrátí NIC, tenhle řádek dřív spadl na `undefined.pocet` — a pád
     v polovině souboru znamená, že se zbytek kontrol vůbec nespustí
     a o skutečné příčině se nedozvíme. Má hlásit, ne padat. */
  const u2 = F.zeHlidani([hled2], [A, B])[0] || null;
  je('viděné', 'nové je jen to nepřečtené', u2 ? u2.pocet : 'hlídání nic nevrátilo', 1);
  je('viděné', 'ale k označení se posílají klíče všech, co sedí',
    u2 && u2.vsechnyKlice ? u2.vsechnyKlice.length : 'hlídání nic nevrátilo', 2);
  je('viděné', 'a je mezi nimi i ten dávno viděný',
    !!(u2 && u2.vsechnyKlice && u2.vsechnyKlice.indexOf(H.keyOf(A)) >= 0), true);

  // Klíče se neduplikují, i když tentýž pozemek přijde ze dvou zdrojů.
  je('viděné', 'tatáž nabídka ze dvou zdrojů dá jeden klíč',
    H.kliceProHledani({ okres: 'Kolín', seen_keys: [] },
      [A, Object.assign({}, A, { url: 'https://jiny.cz/1' })]).length, 1);
  /* A co na hledání nesedí, se do seen_keys neplete. Pozor na obec:
     hledání „Kolín" sedí i na obec Kolín v jiném okrese (lidé píšou do
     políčka „kde" obec i okres), takže cizí záznam musí mít jiné obojí
     — na tomhle mi zkouška napoprvé spadla. */
  je('viděné', 'co na hledání nesedí, se do klíčů nedostane',
    H.kliceProHledani({ okres: 'Kolín', seen_keys: [] },
      [A, P({ parcel: 'z', okres: 'Nymburk', place: 'Poděbrady' })]).length, 1);
}

/* --- JEDEN POZEMEK NA DVĚ HLEDÁNÍ --------------------------------
 *
 * Pozemek může sedět na dvě uložená hledání. Dokud existovala
 * Upozornění, byl z toho spor dvou čísel: odznak ho počítal jednou,
 * hlavička centra sečetla obě upozornění a na dvou hledáních přes týž
 * okres vycházelo 56 proti 28. Upozornění jsou pryč i s odznakem, takže
 * žádný součet přes hledání už nikde nestojí — zbylo pravidlo, které
 * platit musí dál: v kartě KAŽDÉHO z těch hledání ten pozemek je.
 * Kdyby se odečítal „protože už byl vidět jinde", zmizel by člověku
 * z hledání, které si uložil právě na něj.
 */
{
  const A = P({ parcel: 'a' }), B = P({ parcel: 'b' });
  const data = [A, B];
  const dveStejne = [{ id: 'a', okres: 'Kolín', seen_keys: [] }, { id: 'b', okres: 'Kolín', seen_keys: [] }];
  const vypis = F.zeHlidani(dveStejne, data);
  je('součty', 'dvě hledání přes týž okres dají dvě karty', vypis.length, 2);
  je('součty', 'a v každé jsou oba pozemky',
    vypis.map((x) => x.pocet), [2, 2]);

  // Nepřekrývající se hledání vrací každé to svoje.
  const dveJine = [{ id: 'a', okres: 'Kolín', seen_keys: [] },
    { id: 'b', okres: 'Nymburk', seen_keys: [] }];
  const dataJine = [A, P({ parcel: 'n', okres: 'Nymburk', place: 'Poděbrady' })];
  je('součty', 'dvě různá hledání mají každé svůj jeden pozemek',
    F.zeHlidani(dveJine, dataJine).map((x) => x.pocet), [1, 1]);


  /* Nepřečtené zprávy se sem už nepletou. Sčítala je Upozornění, která
     míchala zprávy a pozemky do jednoho seznamu; ta jsou pryč a zprávy
     si počítá stránka Zprávy sama. Hlídání je o pozemcích. */
}

/* --- ZMĚNA CENY NENÍ NOVÝ POZEMEK ---------------------------------
 *
 * Klíč pozemku obsahuje cenu, takže když prodávající cenu upraví,
 * vznikne klíč, který uživatel nikdy neviděl — a pozemek se ohlásil
 * jako NOVÝ. Nebyla to pravda a zahazovalo to lepší zprávu: napříč
 * dvaceti verzemi dat se cena změnila 12× ze 37 085 pozorování a byly
 * to věci, které stojí za vědění (Loučovice 8 999 000 → 7 900 000 Kč).
 *
 * Cena se z klíče NEVYHAZUJE — tím bychom o ten signál přišli. Jen se
 * pozná, že jde o týž pozemek s jinou cenou.
 */
{
  const A = P({ parcel: 'a' });
  const hled = { okres: 'Kolín', seen_keys: [H.keyOf(A)] };
  const levnejsi = P({ parcel: 'a', price: 400000 });
  const drazsi = P({ parcel: 'a', price: 600000 });

  je('cena', 'zlevněný pozemek už není „nový"', H.novychProHledani(hled, [levnejsi]), 0);
  je('cena', 'ale je mezi změněnými', H.zmeneneProHledani(hled, [levnejsi]).length, 1);
  je('cena', 'a ví se, jaká byla stará cena',
    H.zmeneneProHledani(hled, [levnejsi])[0].staraCena, 500000);
  je('cena', 'zdražení se pozná stejně', H.zmeneneProHledani(hled, [drazsi]).length, 1);
  je('cena', 'beze změny ceny není co hlásit', H.zmeneneProHledani(hled, [A]).length, 0);
  je('cena', 'a opravdu nový pozemek změna není',
    H.zmeneneProHledani(hled, [P({ parcel: 'jiny' })]).length, 0);
  je('cena', 'ten je pořád nový', H.novychProHledani(hled, [P({ parcel: 'jiny' })]), 1);

  /* Rozebrání klíče na části stojí a padá s tím, že se v polích
     nevyskytuje svislítko a že klíč nedosáhne na 240 znaků, kde se
     zkracuje. Obojí se hlídá na SKUTEČNÝCH datech níž. */
  je('cena', 'klíč se dá rozebrat a cena je pátá část',
    JSON.stringify(H.bezCeny(H.keyOf(A))),
    JSON.stringify({ identita: 'sale|kolin|kolin|a|800', cena: '500000' }));
  je('cena', 'klíč jiného tvaru se nehádá', H.bezCeny('a|b|c'), null);
  je('cena', 'ani prázdný', H.bezCeny(''), null);

  /* --- BEZ PARCELNÍHO ČÍSLA SE DVĚ NABÍDKY ROZEZNAT NEDAJÍ ----------
     Identita „týž pozemek, jiná cena" se skládá z klíče bez ceny: typ,
     okres, obec, parcela, výměra. U inzerátů z Bezrealitek parcela není
     (3 263 nabídek z 3 868 má „—") a obec je jméno města, takže
     identita „sale|praha|praha|—|450" padne na každý pražský byt se
     450 m². V datech jsou dva: za 1 450 000 a za 35 000 000 Kč.

     Naměřeno 8. 11.: 124 takových identit a v nich 570 nabídek (15 %).
     Dělo se obojí naráz — nová nabídka se NEOHLÁSILA (brala se za
     starou se změněnou cenou) a místo toho se ohlásila ZMĚNA CENY,
     která se nestala: „z 35 000 000 na 1 450 000" u dvou různých bytů.
     To není nepřesnost, to je nepravda poslaná e-mailem.

     Bez parcely proto identita nevznikne a obě pravidla, která se o ni
     opírají, se neuplatní. Měří se obě strany: že se dvě různé nabídky
     bez parcely nesloučí, a že u nabídky S parcelou změna ceny dál
     funguje (jinak by se tím zabila lepší zpráva „zlevnilo z X na Y"). */
  const bezParc = { type: 'sale', okres: 'Praha', place: 'Praha', parcel: '—', area: 450 };
  je('cena', 'bez parcelního čísla identita nevznikne',
    H.bezCeny(H.keyOf({ ...bezParc, price: 1450000 })), null);
  {
    const drahy = { ...bezParc, price: 35000000 };
    const levny = { ...bezParc, price: 1450000 };
    const hledaniPH = { okres: 'Praha', druh: '', ptype: '', features: [],
      seen_keys: [H.keyOf(drahy)] };
    je('cena', 'a druhá nabídka téže výměry je NOVÁ, ne zlevnění',
      H.novychProHledani(hledaniPH, [levny]), 1);
    je('cena', 'a nehlásí se jako změna ceny',
      H.zmeneneProHledani(hledaniPH, [levny]).length, 0);
  }
  /* A S PARCELOU TO DÁL FUNGUJE — jinak by pravidlo zabilo zlevnění. */
  je('cena', 's parcelním číslem identita vznikne',
    H.bezCeny(H.keyOf({ ...bezParc, parcel: '123/4', price: 1450000 })).identita,
    'sale|praha|praha|123/4|450');

  // Hláška musí říct, co se stalo, a kolik to bylo.
  const u = F.zeHlidani([{ id: 'h', okres: 'Kolín', seen_keys: [H.keyOf(A)] }], [levnejsi]);
  je('cena', 'centrum ukáže jedno upozornění', u.length, 1);
  je('cena', 'a je o zlevnění, ne o novém pozemku', u[0].titulek, '1 pozemek zlevnil');
  /* Očekávání se skládá touž funkcí, která to píše — tisíce se oddělují
     nezlomitelnou mezerou (U+00A0), což je u českých čísel správně, ale
     v testu napsané obyčejnou mezerou to vypadá stejně a nesedí. */
  je('cena', 'se starou i novou cenou', u[0].polozky[0].popis,
    'Kolín · ' + F.cena(500000) + ' → ' + F.cena(400000));
  je('cena', 'u zdražení se to jmenuje jinak',
    F.zeHlidani([{ id: 'h', okres: 'Kolín', seen_keys: [H.keyOf(A)] }], [drazsi])[0].titulek,
    '1 pozemek zdražil');
  je('cena', 'a při obojím naráz se to nepřikrášluje',
    F.zeHlidani([{ id: 'h', okres: 'Kolín', seen_keys: [H.keyOf(A), H.keyOf(P({ parcel: 'b' }))] }],
      [levnejsi, P({ parcel: 'b', price: 900000 })])[0].titulek,
    '2 pozemky změnily cenu');

  /* Součet přes hledání a výpis v kartě si musí odpovídat — kdyby jeden
     z nich změnu ceny vynechal, tvrdil by web o témž hledání dvě různá
     čísla. (Součet dnes nikdo nevykresluje, viz novychCelkem
     v js/hlidani-logika.js; pravidlo ale platí dál.) */
  const smes = [P({ parcel: 'a', price: 400000 }), P({ parcel: 'c' })];
  const hled2 = { id: 'h', okres: 'Kolín', seen_keys: [H.keyOf(A)] };
  je('cena', 'součet počítá i změnu ceny', H.novychCelkem([hled2], smes), 2);
  je('cena', 'a výpis v kartě hlásí totéž',
    F.zeHlidani([hled2], smes).reduce((n, x) => n + x.pocet, 0), H.novychCelkem([hled2], smes));
}

/* Rozebrání klíče na SKUTEČNÝCH datech: kdyby se v nějakém poli objevilo
   svislítko nebo klíč přerostl 240 znaků (tam se zkracuje), přestala by
   se dát cena z klíče vyčíst a změny cen by se tiše hlásily jako nové.

   MĚŘÍ SE TVAR KLÍČE, NE NÁVRATOVÁ HODNOTA bezCeny(). Dřív se tu
   čekalo, že bezCeny() vrátí cenu u KAŽDÉ nabídky — a to je od 8. 11.
   jiné tvrzení: u nabídky bez parcelního čísla identita schválně
   nevzniká (3 276 z 3 883 nabídek), protože by nerozeznala dvě různé
   nemovitosti. Kontrola se proto ptá na to, co opravdu měla hlídat:
   že klíč má šest částí, že se v žádné neobjevilo svislítko a že se
   klíč neuřízl na 240 znacích. */
{
  const skutecna = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  let spatnych = 0, nejdelsi = 0, bezParcely = 0;
  for (const d of skutecna) {
    const k = H.keyOf(d);
    if (k.length > nejdelsi) nejdelsi = k.length;
    const casti = k.split('|');
    if (casti.length !== 6 || casti[4] !== String(d.price || '')) { spatnych++; continue; }
    const b = H.bezCeny(k);
    if (!b) { bezParcely++; continue; }
    if (b.cena !== String(d.price || '')) spatnych++;
  }
  je('cena', `klíč má šest částí a cena je pátá u všech ${skutecna.length} pozemků v datech`, spatnych, 0);
  /* A KOLIK Z NICH NEMÁ PARCELU, se vypisuje bez meze — je to vlastnost
     zdrojů (inzeráty parcelní číslo nenesou), ne vada. Kdyby to bylo
     všechno, pravidlo o změně ceny by zmrtvělo úplně, a to by se mělo
     poznat: proto se čeká, že aspoň u stovky nabídek identita vznikne. */
  /* MEZ JE VZOREK, NE PRAVIDLO. Žádala se stovka a 23. 12. jich bylo 59
     z 3 177: parcelní číslo nesou hlavně úřední zdroje a SPÚ je zrovna
     na nule (nemá vyhlášenou prodejní kampaň), inzeráty ho nenesou
     skoro nikdy. Je to tedy zpráva o zdrojích, ne vada webu. Hlídá se
     dál, že pravidlo o změně ceny nezmrtvělo úplně — jen mez stojí
     daleko od skutečnosti a přesný počet je v názvu kontroly. */
  je('cena', `a u nabídek s parcelou identita vzniká (${skutecna.length - bezParcely} z ${skutecna.length})`,
    skutecna.length - bezParcely > 20, true);
  je('cena', `a nejdelší klíč (${nejdelsi} znaků) nedosahuje na 240, kde se zkracuje`,
    nejdelsi < 240, true);
}

/* --- VŠICHNI SE MUSÍ DÍVAT DO TÝCHŽ ZDROJŮ -------------------------
 *
 * „Kolik nových pozemků mi sedí" odpovídala tři místa: odznak v nabídce,
 * stránka upozornění a stránka hlídání. Dívaly se každé jinam — odznak
 * jen do data/opportunities.json, stránka i na inzeráty od majitelů —
 * takže odznak mohl říkat „žádné nové" a stránka hned vedle „1 nový".
 * Upozornění se na přání majitele odebrala celá, takže ta místa zbyla
 * dvě: stránka hlídání (hlidani.html) a výpis nových pozemků v její
 * kartě (js/nove-pozemky.js). Rozejít se mohou pořád stejně snadno,
 * a tahle kontrola je u sebe drží dál.
 *
 * A druhá věc: řádek z živého inzerátu skládá PKCisteni.majitele() —
 * mapa i stránka pozemku ho tak berou, hlidani.html si ho skládal ručně
 * a chyběly mu `site`, souřadnice i _lid. Tři místa skládající tentýž
 * řádek se dřív nebo později rozejdou; kvůli tomu ta funkce vznikla.
 *
 * Hlídá se to na ZDROJI, protože jde o to, odkud se data berou — a to
 * z chování jedné funkce vyčíst nejde.
 */
{
  /* KOMENTÁŘE PRYČ. Napsal jsem k té opravě komentář, ve kterém stojí
     „PKCisteni.majitele()" — a kontrola níž na něm zeleně prošla i po
     sabotáži, která to volání z kódu odstranila. Zelená z vlastního
     komentáře je horší než žádná kontrola. (Totéž dělá
     scripts/test-staticka.mjs, ze stejného důvodu.) */
  const bezKomentaru = (t) => String(t)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  const hlid = bezKomentaru(readFileSync(new URL('../hlidani.html', import.meta.url), 'utf8'));
  /* Výpis nových pozemků v kartě hledání. Dřív to byla stránka
     upozornění (js/centrum.js, v repozitáři už není) a odznak
     v nabídce (js/upozorneni.js, taky není); obojí šlo pryč
     s Upozorněními a zbyl tenhle modul, který hlídání používá přímo. */
  const vypis = bezKomentaru(readFileSync(new URL('../js/nove-pozemky.js', import.meta.url), 'utf8'));
  /* Pojistka: kdyby se ta místa přejmenovala, kontroly níž by hlídaly
     prázdno a tvářily se spokojeně. */
  je('zdroje', 'stránka hlídání opravdu počítá nové pozemky (jinak se nic neměří)',
    /matches\(/.test(hlid), true);
  je('zdroje', 'a výpis v kartě je taky umí najít (jinak se nic neměří)',
    /noveProHledani\(/.test(vypis), true);
  /* Nové pozemky hledá JEDNA funkce v js/hlidani-logika.js. Právě tím,
     že si je každé místo filtrovalo po svém, se dřív rozcházela: centrum
     hlásilo 1 970 nových, hlídání i mapa 1 957 — a odznak vedl právě na
     to centrum. */
  je('zdroje', 'a bere je ze společné funkce, ne z vlastního filtru',
    /HL\.noveProHledani\(/.test(vypis), true);
  je('zdroje', 'stránka hlídání skládá živý inzerát sdílenou funkcí',
    /PKCisteni\.majitele\(/.test(hlid), true);
  /* A hlavně: NESKLÁDÁ si ho ručně. Tohle je ta chyba, která se vrací —
     ruční kopie vypadá nevinně a rozejde se tiše. */
  je('zdroje', 'a nesklada si ho ručně',
    /type:\s*'majitel',\s*place:/.test(hlid), false);
}

/* --- CENA ZA METR: DVĚ KOPIE TÉHOŽ VÝPOČTU -------------------------
   Hlídání potřebuje cenu za metr přepočtenou na spoluvlastnický podíl —
   bez toho pouštělo do uloženého hledání „do 20 Kč/m²" právě ty
   nejklamavější nabídky. Cenový model js/ceny.js se ale načítá na
   1 998 stránkách, kdežto hlídání na 2 111, takže ten výpočet je
   v obou souborech. Tahle kontrola je drží u sebe: porovnává je na
   VŠECH nabídkách a na hraničních případech. Kdyby se rozešly, začne
   web o téže nabídce tvrdit dvě různá čísla. */
{
  new Function(readFileSync(path.join(ROOT, 'js', 'ceny.js'), 'utf8'))();
  const CENY = globalThis.PK_CENY;
  je('cena za metr', 'cenový model se dá spustit i tady', !!(CENY && CENY.zaMetr), true);
  const D = JSON.parse(readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8')).opportunities;
  let podilu = 0, porovnano = 0;
  const rozdily = [];
  for (const d of D) {
    const a = H.zaMetr(d), b = CENY.zaMetr(d);
    if (d.podil) podilu++;
    porovnano++;
    if (a === b || (a != null && b != null && Math.abs(a - b) < 1e-9)) continue;
    rozdily.push(`${d.place}: hlídání ${a}, model ${b}`);
  }
  je('cena za metr', 'porovnalo se dost nabídek', porovnano > 1000, true);
  je('cena za metr', 'a jsou mezi nimi spoluvlastnické podíly', podilu > 300, true);
  je('cena za metr', 'hlídání počítá stejně jako cenový model (' + porovnano + ' nabídek)',
    rozdily.slice(0, 3), []);
  const pasti = [
    ['podíl bez zlomku', { price: 100000, area: 1000, podil: true }],
    ['rozbitý zlomek', { price: 100000, area: 1000, podil: true, zlomek: '5/0' }],
    ['zlomek větší než celek', { price: 100000, area: 1000, podil: true, zlomek: '7/3' }],
    ['nulová výměra', { price: 100000, area: 0 }],
    ['bez ceny', { price: 0, area: 1000 }],
    ['celý pozemek', { price: 100000, area: 1000 }],
    ['podíl 1/4', { price: 100000, area: 1000, podil: true, zlomek: '1/4' }],
  ];
  je('cena za metr', 'stejně i u hraničních případů',
    pasti.filter(([, d]) => H.zaMetr(d) !== CENY.zaMetr(d)).map(([t]) => t), []);
  je('cena za metr', 'podíl 1/4 zdraží metr na čtyřnásobek (jinak by se neměřilo nic)',
    Math.round(H.zaMetr(pasti[6][1])), 400);
  /* A že se ta mez v hlídání opravdu počítá z podílu: nabídka za
     100 Kč/m² po přepočtu nesmí projít filtrem „do 30 Kč/m²". */
  const podilDrahy = P({ price: 100000, area: 4000, podil: true, zlomek: '1/4' });
  je('cena za metr', 'podíl se do „do 30 Kč/m²" nedostane (surově by vyšel 25)',
    H.matches({ max_perm2: 30 }, podilDrahy), false);
  je('cena za metr', 'a celý pozemek za 25 Kč/m² ano',
    H.matches({ max_perm2: 30 }, P({ price: 100000, area: 4000 })), true);
}

/* --- JEN CELÉ POZEMKY ----------------------------------------------
 * Čtvrtina nabídek (530 z 2 018) je spoluvlastnický podíl: kupující
 * dostane zlomek parcely a nesmí si na ní sám nic postavit bez souhlasu
 * ostatních. Mapa umí podíly skrýt odjakživa, hlídání ne — komu přišlo
 * upozornění na „stavební pozemek do milionu", tomu chodily i podíly,
 * které si nikdy nekoupí. Tenhle filtr to srovnává.
 */
{
  const celek = P({ price: 500000, area: 800 });
  const podil = P({ price: 500000, area: 800, podil: true, zlomek: '1/4' });

  // Předpoklad: bez filtru projde obojí. Jinak by se níž neměřilo nic.
  je('jen celé', 'bez filtru projde celý pozemek', H.matches({}, celek), true);
  je('jen celé', 'bez filtru projde i podíl', H.matches({}, podil), true);

  je('jen celé', 's filtrem projde celý pozemek', H.matches({ jen_celek: true }, celek), true);
  je('jen celé', 's filtrem podíl neprojde', H.matches({ jen_celek: true }, podil), false);
  /* Neplatné zadání podílu (podil bez zlomku) je pořád podíl — filtr
     se nesmí nechat zmást tím, že velikost zlomku neznáme. */
  je('jen celé', 'podíl bez zlomku taky neprojde',
    H.matches({ jen_celek: true }, P({ price: 500000, area: 800, podil: true })), false);
  // jen_celek: false se musí chovat jako vypnutý filtr, ne jako zapnutý.
  je('jen celé', 'vypnutý filtr podíl pustí', H.matches({ jen_celek: false }, podil), true);

  /* A že na tom filtru v živých datech opravdu něco visí: kdyby podíly
     z dat zmizely, kontrola výš by prošla i bez jediného řádku logiky. */
  const data = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8'));
  const vse = data.opportunities || [];
  const podily = vse.filter((d) => d && d.podil).length;
  je('jen celé', 'v datech jsou podíly, které má co skrývat', podily > 100, true);
  je('jen celé', 'a zároveň to není všechno (filtr by nepustil nic)', podily < vse.length / 2, true);
}

/* --- NABÍZENÉ DRUHY MUSÍ POKRÝT VŠECHNO, CO JE V DATECH -------------
 * Výběr druhů v hlidani.html stál na ručním seznamu devíti hodnot.
 * Data ale chodí z divočiny: na „pozemek" (52 nabídek), „zemědělský
 * pozemek", „zastavěná plocha a nádvoří" a „vodní plocha" nesedělo ani
 * jedno z nich, takže se na ně hlídání nikdy nemohlo ozvat — a nedalo
 * se to poznat, protože mlčící hlídání vypadá jako hlídání, kterému
 * zatím nic nepřibylo. Stránka proto ruční seznam doplňuje o všechno
 * ostatní, co v datech je. Tahle kontrola hlídá, že ta logika platí.
 */
{
  const D = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const html = readFileSync(new URL('../hlidani.html', import.meta.url), 'utf8');
  const m = /var DRUHY = \[([^\]]*)\]/.exec(html);
  je('druhy k hlídání', 'v hlidani.html se našel ruční seznam druhů', !!m, true);
  const RUCNE = m ? m[1].split(',').map((x) => x.trim().replace(/^'|'$/g, '')).filter(Boolean) : [];
  je('druhy k hlídání', 'a není prázdný (jinak by se nemělo co doplňovat)', RUCNE.length >= 5, true);

  // Totéž doplnění, jaké dělá stránka: ruční seznam plus zbytek z dat.
  const pocet = {};
  D.forEach((d) => { if (d.druh) pocet[d.druh] = (pocet[d.druh] || 0) + 1; });
  const nabidka = RUCNE.slice();
  Object.keys(pocet).forEach((v) => {
    if (!nabidka.some((z) => H.druhSedi(z, v))) nabidka.push(v);
  });

  /* Pojistka proti bezzubosti: kdyby ruční seznam náhodou pokrýval
     všechno sám, doplňování by se nemělo na čem poznat. */
  const samotnyRucni = Object.keys(pocet).filter((v) => !RUCNE.some((z) => H.druhSedi(z, v)));
  je('druhy k hlídání', 'ruční seznam sám o sobě nepokrývá všechno (jinak tahle kontrola měří prázdno)',
    samotnyRucni.length > 0, true);

  const nepokryte = Object.keys(pocet).filter((v) => !nabidka.some((z) => H.druhSedi(z, v)));
  je('druhy k hlídání', 'po doplnění nezbyl druh, na který nesedí žádná volba', nepokryte, []);

  /* Že se u voleb opravdu píšou počty, se ověřuje v prohlížeči
     (scripts/test-hlidani-prohlizec.mjs) — tady by se to dalo jen
     hádat z podoby zdroje. */
}

/* --- CO SE Z HLEDÁNÍ OPRAVDU ULOŽILO -------------------------------
 * Hned po uložení se dnešní nabídky označí za „viděné". Ta množina se
 * musí počítat z kritérií, která v databázi doopravdy leží — ne z toho,
 * co člověk zadal. Když se to splete, síto na „viděné" je PŘÍSNĚJŠÍ než
 * to, kterým hlídání pak porovnává, a co odfiltruje navíc, přijde druhý
 * den jako nové. Chyba je přitom úplně tichá.
 */
{
  /* Na kontrolu sloupců zadání se všemi poli — ať je co zahazovat. */
  const K0 = { okres: 'Kolín', druh: 'orná', ptype: 'sale', max_price: 500000,
    min_area: 100, features: ['Přístupová cesta'],
    min_price: 1000, max_area: 9000, max_perm2: 50, jen_celek: true };
  /* Na měření nad ostrými daty schválně ŠIROKÁ: kdyby na nich nesedělo
     nic, kontroly níž by prošly na prázdné množině a neznamenaly by nic. */
  const K = { ptype: 'sale', min_area: 100, min_price: 1000,
    max_area: 1000000, max_perm2: 1000, jen_celek: true };

  je('uložené stupně', 'nejnovější stupeň nechá zadání být',
    H.kriteriaUlozena(K0, 'celek'), K0);
  je('uložené stupně', 'prostřední zahodí jen „jen celé nemovitosti"',
    Object.keys(H.kriteriaUlozena(K0, 'siroke')).sort(),
    Object.keys(K0).filter((x) => x !== 'jen_celek').sort());
  je('uložené stupně', 'a širší meze v něm zůstanou',
    H.kriteriaUlozena(K0, 'siroke').max_perm2, 50);
  je('uložené stupně', 'nejstarší zahodí i širší meze',
    Object.keys(H.kriteriaUlozena(K0, 'uzke')).sort(),
    ['druh', 'features', 'max_price', 'min_area', 'okres', 'ptype']);
  // Neznámý stupeň se nesmí tiše tvářit jako „všechno uloženo".
  let vybuchlo = false;
  try { H.kriteriaUlozena(K0, 'neznamy'); } catch (e) { vybuchlo = true; }
  je('uložené stupně', 'neznámý stupeň se ohlásí chybou, netváří se jako celek', vybuchlo, true);
  // Zadání se nesmí měnit pod rukama.
  je('uložené stupně', 'původní zadání zůstane nedotčené', K0.jen_celek, true);

  /* A TEĎ TA VLASTNOST, O KTEROU JDE, na ostrých datech: co uložené
     hledání najde, to musí být i mezi „viděnými". Jinak to přijde jako
     nové. Platí to pro každý stupeň ústupu. */
  const vse = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const sada = (kr) => new Set(vse.filter((d) => H.matches(kr, d)).map(H.keyOf));
  /* Samo „pokryje všechno, co zadání" by byla planá kontrola: zahodit
     kritérium množinu vždycky rozšíří, takže spadnout nemůže. Měří se
     proto to, co spadnout MŮŽE — že se po ústupu do viděných doopravdy
     přidá to, co zahozené kritérium drželo venku. U „jen celých
     pozemků" jsou to spoluvlastnické podíly. */
  const dleZadani = sada(K);
  for (const uroven of ['celek', 'siroke', 'uzke']) {
    const videne = sada(H.kriteriaUlozena(K, uroven));
    const chybi = [...dleZadani].filter((x) => !videne.has(x));
    je('uložené stupně', `na stupni „${uroven}" nechybí nic z toho, co najde zadání`, chybi.length, 0);
    if (uroven === 'celek') {
      je('uložené stupně', 'na nejnovějším stupni je to přesně zadání', videne.size, dleZadani.size);
    } else {
      je('uložené stupně', `na stupni „${uroven}" se viděných OPRAVDU přidá`,
        videne.size > dleZadani.size, true);
    }
  }
  /* A konkrétně: po ústupu musí být mezi viděnými i spoluvlastnický
     podíl — jinak přijde jako nový. */
  const poUstupu = sada(H.kriteriaUlozena(K, 'siroke'));
  const podilKlice = vse.filter((d) => d && d.podil && H.matches(H.kriteriaUlozena(K, 'siroke'), d)).map(H.keyOf);
  je('uložené stupně', 'po ústupu je mezi viděnými i podíl (jinak se ozve jako nový)',
    podilKlice.length > 0 && podilKlice.every((x) => poUstupu.has(x)), true);
  /* Předpoklad, bez kterého by kontrola výš měřila prázdno: ty stupně se
     na ostrých datech opravdu liší. */
  const nCelek = sada(H.kriteriaUlozena(K, 'celek')).size;
  const nUzke = sada(H.kriteriaUlozena(K, 'uzke')).size;
  je('uložené stupně', 'nejpřísnější stupeň na datech na něco sedí (jinak by se měřilo prázdno)',
    nCelek > 50, true);
  je('uložené stupně', 'a ústup množinu opravdu rozšíří', nUzke > nCelek, true);
}

/* ---------- TÁŽ DRAŽBA DVAKRÁT, POD JINOU OBCÍ I VÝMĚROU ------------
   Nahlášeno z webu a změřeno na ostrých datech: ze 166 vedených dražeb
   a exekucí bylo jen 120 skutečných. 45 jich tam leželo dvakrát —
   dvacet pod dvěma různými obcemi (okdrazby 28338 jako Úštěk i jako
   Kalovice, což je část Úštěku) a dvacet čtyři se dvěma různými
   výměrami, a tedy s nesmyslnou cenou za metr (dražba 28319 vyšla
   jednou na 25 Kč/m² a podruhé na 134 Kč/m²).

   Klíč shody (obec, okres, cena, výměra, druh) je na to krátký, protože
   se rozcházela právě obec a výměra. Obě ty nabídky ale mířily na TUTÁŽ
   stránku dražby — jen jedna přes „okdrazby.cz" a druhá přes
   „www.okdrazby.cz". */
{
  const u = 'https://www.okdrazby.cz/drazba/28338';
  const bezWww = 'https://okdrazby.cz/drazba/28338';

  const stary = { place: 'Úštěk', okres: 'Litoměřice', type: 'drazba', parcel: '849',
    druh: 'zahrada', area: 94, price: 9644, url: bezWww, first_seen: '2026-09-24' };
  const novy = { place: 'Kalovice', okres: 'Litoměřice', type: 'drazba', parcel: '—',
    druh: 'zahrada', area: 94, price: 9644, url: u, first_seen: '2026-09-30' };

  je('dražby', 'táž dražba pod dvěma obcemi je jedna dražba',
    H.bezDuplicit([stary, novy]).length, 1);
  je('dražby', 'a nezáleží na pořadí',
    H.bezDuplicit([novy, stary]).length, 1);
  je('dražby', 'při shodné výměře zůstane ŽIVÝ záznam (ten novější)',
    H.bezDuplicit([stary, novy])[0].url, u);
  /* Starší záznam zná parcelní číslo, novější ne — při shodné výměře se
     tedy přebírá, ať se o pozemku neví MÍŇ než předtím. */
  je('dražby', 'a převezme parcelní číslo z toho druhého',
    H.bezDuplicit([stary, novy])[0].parcel, '849');

  /* Rozdílná výměra: starší popisuje jednu parcelu, novější celou
     dražbu — a vyvolávací cena platí pro celou dražbu. Správná je proto
     ta větší; s menší vycházela cena za metr pětkrát vyšší. */
  const jednaParcela = { ...stary, area: 1053, parcel: '770/3' };
  const celaDrazba = { ...novy, area: 5602 };
  je('dražby', 'při rozdílné výměře zůstane ta větší (cena platí za celou dražbu)',
    H.bezDuplicit([jednaParcela, celaDrazba])[0].area, 5602);
  /* A parcelní číslo se v tom případě NEPŘEBÍRÁ: patřilo jedné parcele
     z několika a u výměry celé dražby by tvrdilo něco, co neplatí. */
  je('dražby', 'a parcelní číslo jedné parcely se k celé dražbě nepřilepí',
    H.bezDuplicit([jednaParcela, celaDrazba])[0].parcel, '—');

  /* Srovnává se protokol, „www." i lomítko na konci. */
  const varianty = [
    { ...novy, url: 'https://www.okdrazby.cz/drazba/28338' },
    { ...novy, url: 'http://okdrazby.cz/drazba/28338' },
    { ...novy, url: 'https://OKDRAZBY.cz/drazba/28338/' },
  ];
  je('dražby', 'protokol, www i lomítko na konci jsou táž adresa',
    H.bezDuplicit(varianty).length, 1);

  /* ALE DOTAZ ZA OTAZNÍKEM SE NESMÍ ZAHODIT: u některých zdrojů je
     v něm identita nabídky, takže by se jeho odstraněním slily různé
     nabídky do jedné. */
  je('dražby', 'různý dotaz v adrese jsou různé nabídky',
    H.bezDuplicit([
      { ...novy, url: 'https://e.cz/d?id=1' },
      { ...novy, place: 'Jinde', url: 'https://e.cz/d?id=2' },
    ]).length, 2);

  /* Nabídky bez adresy se podle adresy srovnávat nedají — musí projít
     dál na klíč shody, ne zmizet. */
  je('dražby', 'nabídky bez adresy nezmizí',
    H.bezDuplicit([{ place: 'A', okres: 'B', price: 1, area: 2, druh: 'x' },
      { place: 'C', okres: 'D', price: 3, area: 4, druh: 'y' }]).length, 2);
}

/* ---------- A totéž na OSTRÝCH datech ------------------------------- */
{
  const DATA = JSON.parse(readFileSync(new URL('../data/opportunities.json', import.meta.url), 'utf8')).opportunities;
  const ciste = H.bezDuplicit(DATA);
  const norm = (x) => String(x && x.url || '').replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();

  const sAdresou = DATA.filter((x) => x.url).length;
  je('dražby', 'na ostrých datech je co měřit', sAdresou > 1000, true);

  const videno = {};
  let zbylo = 0;
  for (const x of ciste) {
    const k = norm(x);
    if (!k) continue;
    if (videno[k]) zbylo++;
    videno[k] = 1;
  }
  je('dražby', 'po očištění nevede na jednu adresu víc nabídek', zbylo, 0);

  /* Bez důkazu, že odstraňovač vůbec něco dělá, by nula výš platila
     i tehdy, kdyby funkce byla prázdná. Dřív se ten důkaz bral ze
     SUROVÝCH DAT — a to byla sázka na náhodu: 29. 10. po noční
     aktualizaci robota klesl počet duplicitních adres ze 14 na NULU
     (dražeb ubylo z 51 na 20) a zkouška spadla, ačkoli se na webu nic
     nezměnilo. Vzorek se proto staví, ne hledá; počet duplicit v ostrých
     datech se vypisuje jako údaj, ne jako podmínka. */
  const dvojice = [
    { place: 'A', okres: 'B', price: 1, area: 2, druh: 'x', url: 'https://e.cz/n/1' },
    { place: 'A', okres: 'B', price: 1, area: 2, druh: 'x', url: 'http://www.e.cz/n/1/' },
  ];
  je('dražby', 'odstraňovač duplicit opravdu odstraňuje (táž adresa dvakrát)',
    H.bezDuplicit(dvojice).length, 1);

  const videno2 = {};
  let predtim = 0;
  for (const x of DATA) {
    const k = norm(x);
    if (!k) continue;
    if (videno2[k]) predtim++;
    videno2[k] = 1;
  }
  console.log(`      (v ostrých datech je dnes ${predtim} duplicitních adres z ${DATA.length} nabídek)`);
}

/* ---- JAK HLÍDÁNÍ MLUVÍ, KDYŽ SE ULOŽÍ JEN PŮLKA ZADÁNÍ ----

   Databáze nemusí umět všechna políčka (migrace `hlidani-anon-uzce.sql`
   čeká na nasazení), takže formulář ukládá postupně na méně a méně
   sloupců a co se nepropsalo, vypíše. To je správně — ale ta hláška
   dlouho zněla takhle:

     „Hlídání uloženo, ale cena od / výměra do / cena za m² se zatím
      neuložily — databáze je ještě neumí."

   Dvě věci na tom byly špatně. „Databáze je ještě neumí" je NAŠE potíž,
   ne jeho, a zní to, jako by se web přiznával k rozestavěnosti.
   A políčka se jmenovala jinak než na obrazovce, oddělená lomítky jako
   výpis z kódu.

   Hláška se nikde nezkoušela, takže mohla zestárnout bez povšimnutí.
   Teď se hlídá: že existuje, že neobviňuje databázi, že řekne, co platí,
   a že políčka jmenuje tak, jak jsou popsaná ve formuláři. */
{
  const hl = readFileSync(new URL('../hlidani.html', import.meta.url), 'utf8');
  /* Komentáře ven — ten starý text je v nich schválně citovaný jako
     vysvětlení, a kontrola by na něj jinak sedla. */
  const kod = hl.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  je('hláška', 'hláška o částečném uložení existuje',
    /Hlídání jsme uložili, ale/.test(kod), true);
  je('hláška', 'a neobviňuje databázi', /databáze je ještě neumí/.test(kod), false);
  je('hláška', 'a říká, co z zadání platí dál',
    /Ostatní podmínky platí/.test(kod), true);
  /* NÁPIS POLÍČKA SE 9. 11. ZMĚNIL na „jen celé nemovitosti". Web tehdy
     vedl 3 428 nabídek a 1 311 z nich nebyl pozemek (913 bytů, 245 domů,
     52 chat, 52 garáží), takže zaškrtávátko o spoluvlastnických podílech
     mluvilo o pozemcích i u bytu. Kontrola se ptá na totéž co dřív —
     jmenuje hláška políčko tak, jak je popsané ve formuláři? — jen se
     ten nápis mezitím změnil. */
  for (const policko of ['„cenu od"', '„výměru do"', '„nejvýš za metr"',
    'volbu „jen celé nemovitosti"', '„okruh" kolem vašeho místa']) {
    je('hláška', `jmenuje políčko ${policko} lidsky`, kod.indexOf(policko) !== -1, true);
  }
  /* A JMÉNO POLÍČKA MUSÍ DO VĚTY ZAPADNOUT. Jednou tu stálo „okolí
     vašeho místa — hlídá se celý okres", takže na obrazovce vyšlo
     „ale okolí vašeho místa — hlídá se celý okres zatím hlídat
     neumíme". Co se hlídá MÍSTO okruhu, patří do vlastní věty. */
  je('hláška', 'a co se hlídá místo okruhu, stojí ve vlastní větě',
    /Místo okruhu hlídáme celý okres\./.test(kod), true);
  je('hláška', 'a žádné jméno políčka neveze pomlčku s vysvětlením',
    /nepropsano\.push\('[^']*—/.test(kod), false);
  /* A ty názvy musí odpovídat tomu, co je u políčka napsané. */
  /* Popisek toho pole se 29. 10. zkrátil na „Nejvýš za metr (Kč/m²)",
     protože jednotka se přestěhovala z políčka do popisku — stejně,
     jako to má hledání na úvodu. Hláška se zkrátila s ním; tahle
     kontrola je přesně proto, aby se ty dvě věci nerozešly. */
  for (const [vKod, vFormulari] of [['„cenu od"', 'Cena od'], ['„výměru do"', 'Výměra do'],
    ['„nejvýš za metr"', 'Nejvýš za metr']]) {
    je('hláška', `${vKod} se na obrazovce jmenuje „${vFormulari}"`,
      hl.indexOf(vFormulari) !== -1, true);
  }
}

/* ---------------- proč nesedí nic ----------------
 *
 * Uložené hledání, kterému neodpovídá ani jeden pozemek, dosud řeklo
 * „Celkem sedí: 0 pozemků" a slíbilo, že až nějaký přibude, vypíše ho.
 * To je pravda, ale k ničemu: člověk nepozná, jestli čeká na vzácnou
 * nabídku, nebo si uložil něco, co nemůže vyjít nikdy — a hlídání, po
 * kterém nikdy nic nepřijde, si lidé vyloží jako rozbitý web.
 *
 * Odpověď se nehádá, měří se: každé kritérium se zkusí vypustit zvlášť.
 * Rada ale musí být PRAVDIVÁ, a to je celé jádro téhle zkoušky —
 * poslat člověka uvolnit cenu u hledání, kde by to nepomohlo, je horší
 * než mlčet.
 */
{
  const VZOREK = [
    P({ price: 500000, area: 800, druh: 'stavební pozemek' }),
    P({ price: 700000, area: 1200, druh: 'stavební pozemek' }),
    P({ price: 300000, area: 4000, druh: 'orná půda' }),
    /* Pozor na `place`: P() ho má ve výchozím stavu „Kolín" a mistoSedi()
       se dívá na obec i okres, takže by tahle nabídka bez vlastní obce
       spadla do hledání na Kolín — a zkouška by měřila něco jiného, než
       si myslí. (Napoprvé přesně tohle udělala.) */
    P({ okres: 'Tábor', place: 'Tábor', price: 100000, area: 900, druh: 'zahrada' }),
  ];
  je('nesedí', 'když něco sedí, nevysvětluje se nic',
    H.procNicNesedi({ okres: 'Kolín' }, VZOREK), null);
  const cena = H.procNicNesedi({ okres: 'Kolín', max_price: 100000 }, VZOREK);
  je('nesedí', 'za prázdný výsledek může nejvyšší cena', cena && cena.kriterium, 'max_price');
  je('nesedí', 'a řekne se, kolik by bez ní sedělo', cena && cena.kolik, 3);
  const vymera = H.procNicNesedi({ okres: 'Kolín', min_area: 9000 }, VZOREK);
  je('nesedí', 'jindy může za prázdno nejmenší výměra', vymera && vymera.kriterium, 'min_area');
  /* Vypustit se smí jen to, co uvolnit JDE. „V okrese Kolín nic není,
     ale v Táboře ano" není rada, je to popis toho, že hledání má smysl;
     a kdo hledá dražby, nechce slyšet, ať se podívá na prodeje.
     Hlídá se to na SEZNAMU, ne na výsledku: hromádka se předem zužuje
     právě místem a typem, takže ani kdyby v seznamu byly, nemohly by
     vyjít — a zkouška by prošla nad vadou, kterou má chytat. Seznam je
     to jediné místo, kde je ta vada vidět. */
  je('nesedí', 'místo se mezi uvolnitelné podmínky nepočítá',
    Object.prototype.hasOwnProperty.call(H.JMENA_KRITERII, 'okres'), false);
  je('nesedí', 'ani typ nabídky',
    Object.prototype.hasOwnProperty.call(H.JMENA_KRITERII, 'ptype'), false);
  /* Když nepomůže žádné jediné kritérium, může za to jejich KOMBINACE
     — a polovičatá rada („zkuste cenu") by poslala člověka měnit něco,
     co samo o sobě nestačí. */
  const dve = H.procNicNesedi({ okres: 'Kolín', max_price: 100000, min_area: 9000 }, VZOREK);
  je('nesedí', 'dvě nemožné podmínky naráz se nesvedou na jednu',
    dve && dve.kriterium, null);
  /* A vybírá se to, co pomůže NEJVÍC: rada má vést k největšímu nálezu,
     ne k prvnímu, na který se narazí. Tahle dvojice to musí umět
     rozlišit — zadání je schválně takové, že uvolnění ceny dá DVA
     nálezy a uvolnění druhu JEDEN. (Napoprvé tu stálo zadání, kde byl
     možný jen jeden kandidát, takže se o výběru neměřilo nic.) */
  const vic = H.procNicNesedi({ okres: 'Kolín', max_price: 400000, druh: 'stavební pozemek' }, VZOREK);
  je('nesedí', 'ze dvou možných se vybere ta s větším nálezem',
    vic && vic.kriterium, 'max_price');
  je('nesedí', '  a sedí u ní počet', vic && vic.kolik, 2);
  /* Pojistka proti radě, která je rovnou lež: v okrese, kde není vůbec
     nic, nemá cenu uvolňovat cenu. */
  je('nesedí', 'v prázdném okrese se neradí uvolnit cenu',
    (H.procNicNesedi({ okres: 'Zlín', max_price: 1 }, VZOREK) || {}).kriterium, null);
  je('nesedí', 'bez dat se nevysvětluje nic', H.procNicNesedi({ okres: 'Kolín' }, []), null);
  /* Jména se čtou jedinou větou („uvolnit NEJVYŠŠÍ CENU"), takže musí
     být ve 4. pádu. Kdyby se někdo vrátil k 1. pádu, věta se rozsype
     a nikdo si toho při čtení kódu nevšimne. */
  je('nesedí', 'jméno kritéria je ve 4. pádu', H.JMENA_KRITERII.max_price, 'nejvyšší cenu');

  /* A STRÁNKA TO MUSÍ OPRAVDU POUŽÍT. Výpočet, který nikdo nezavolá,
     je mrtvý kód, co prochází zkouškami — tahle past tu už sklapla
     u jiného výpočtu. Čte se ZDROJ BEZ KOMENTÁŘŮ, aby se zkouška
     nechytla vlastního vysvětlení. */
  const hlKod = readFileSync(new URL('../hlidani.html', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  je('nesedí', 'stránka hlídání se na vysvětlení opravdu ptá',
    /procNicNesedi\(/.test(hlKod), true);
  je('nesedí', 'a vypíše z něj jméno podmínky i počet',
    /proc\.jmeno[\s\S]{0,200}proc\.kolik/.test(hlKod), true);
}

/* ---- NABÍDKA S NEZNÁMÝM VĚKEM NENÍ NOVÁ -------------------------
   §356: zdroj přes noc změní TVAR dat. Otisk keyOf() je mimo jiné
   z obce a parcelního čísla, takže se přemalováním změní — a celý
   zdroj by vyšel jako „nový". Změřeno na skutečných datech: jedno
   hlídání na okres Hodonín dostane 112 „nových" ze 117. A protože se
   zapisují jen klíče, které ve zprávě opravdu stály (3 u telefonu,
   8 u e-mailu), přišlo by to samé ještě 38, resp. 14 dní v řadě.

   Zkouší se OBA směry. Utišit přemalovaný zdroj je snadné; nesmí se
   tím ale utišit běžný provoz, a to je ta polovina, kterou by ledabylá
   oprava rozbila bez varování. */
{
  const stare = P({ parcel: 'A' });
  const vcera = [H.keyOf(stare)];
  const noveCisto = P({ parcel: 'B', price: 600000 });

  je('věk', 'nabídka bez značky se ohlásí jako nová',
    H.novychProHledani({ okres: 'Kolín', seen_keys: vcera }, [stare, noveCisto]), 1);
  je('věk', 'se značkou dne se neohlásí',
    H.novychProHledani({ okres: 'Kolín', seen_keys: vcera },
      [stare, { ...noveCisto, prezn: '2026-11-03' }]), 0);
  /* Dědičná značka je `1`, ne den (prenesZnacku ve
     fetch-opportunities.mjs). Kontrola na den by ji propustila. */
  je('věk', 'ani s dědičnou značkou `1`',
    H.novychProHledani({ okres: 'Kolín', seen_keys: vcera },
      [stare, { ...noveCisto, prezn: 1 }]), 0);

  /* SMÍŠENÝ DEN: jeden zdroj přemalovaný, druhý přinesl opravdovou
     novinku. Utišit se musí jen ten první — jinak by se §356 u jednoho
     zdroje stal výpadkem upozornění u všech. */
  const smiseny = [stare, { ...P({ parcel: 'C', price: 700000 }), prezn: '2026-11-03' }, noveCisto];
  je('věk', 'smíšený den: ohlásí se jen ta bez značky',
    H.novychProHledani({ okres: 'Kolín', seen_keys: vcera }, smiseny), 1);
  je('věk', 'a je to opravdu ta bez značky',
    H.noveProHledani({ okres: 'Kolín', seen_keys: vcera }, smiseny).map((d) => d.parcel), ['B']);

  /* A ŽE TO PLATÍ PRO VŠECHNA TŘI MÍSTA, která ten seznam čtou:
     rozesílač do telefonu, rozesílač e-mailem a pás v prohlížeči.
     Pravidlo je proto v noveProHledani(), ne v nich — pás se zkouší
     naostro, u rozesílačů se čte kód (volají databázi). */
  const zFeedu = F.zeHlidani([{ id: 7, okres: 'Kolín', seen_keys: vcera }], smiseny);
  je('věk', 'pás v prohlížeči ji taky nepočítá',
    zFeedu[0] ? zFeedu[0].pocet : -1, 1);
  for (const soubor of ['send-push.mjs', 'send-alerts.mjs']) {
    const kod = readFileSync(new URL('../scripts/' + soubor, import.meta.url), 'utf8');
    je('věk', `${soubor} bere nové z noveProHledani, nepočítá si je sám`,
      /PKH\.noveProHledani\(/.test(kod) && !/\.filter\([^)]*first_seen/.test(kod), true);
  }
  /* A samo pravidlo ať v logice zůstane. Kdyby ho někdo vyhodil, horní
     kontroly spadnou — tahle je tu proto, aby se nedalo „opravit" tím,
     že se značka přepíše na jiné jméno a kontroly se přepíšou s ní. */
  const logika = readFileSync(new URL('../js/hlidani-logika.js', import.meta.url), 'utf8');
  const iN = logika.indexOf('function noveProHledani');
  const teloN = iN > 0 ? logika.slice(iN, iN + 1800).replace(/\/\*[\s\S]*?\*\//g, '') : '';
  je('věk', 'pravidlo o značce je v noveProHledani, ne jen v komentáři',
    /d\.prezn/.test(teloN), true);
}

/* ---- A TŘI V PRAVIDLECH HLÍDÁNÍ (js/hlidani-logika.js) ----------
 *
 * Tentýž stroj, druhý modul — a ten posílá e-maily skutečným lidem,
 * takže jeho tiché vady nejdou vzít zpátky.
 */
{
  /* 1) MEZ NEUVĚŘITELNÉ CENY JE DVOJČE. Totéž pravidlo stojí
        doslovně v js/ceny.js, protože rozesílání běží v Node, kde se
        prohlížečový modul nenačte. Posunutá konstanta v JEDNÉ kopii
        znamená, že web a mail tvrdí o téže nabídce jiné číslo —
        a hlídač, který obě kopie prožene celými daty
        (scripts/test-strop-ceny.mjs), to zjistí jen tam, kde taková
        nabídka v datech JE. Proto se mez pину i tady, na obou
        stranách hranice. */
  je('pravidla', 'mez neuvěřitelné ceny je i tady 30 000 Kč/m²',
    H.zaMetr({ area: 1, price: 30000 }), 30000);
  je('pravidla', 'a o korunu výš mlčí', H.zaMetr({ area: 1, price: 30001 }), null);

  /* 2) DO KLÍČE SE NEPŘILEPÍ NIC, CO NA OBJEKTU NENÍ VLASTNÍ.
        `kriteriaUlozena` odstraňuje sloupce, které databáze ještě nemá
        (starší stupeň migrace), a chodí přes `for…in` s pojistkou
        `hasOwnProperty`. Bez té pojistky proleze do uložených kritérií
        i dědičná vlastnost — a hlídání by se ptalo na sloupec, který
        v tabulce není. */
  {
    const predek = { podstrceny_sloupec: 'nepatří sem' };
    const k = Object.create(predek);
    k.okres = 'Kolín';
    k.stred_lat = 50; k.stred_lng = 15; k.okruh_km = 10;
    const out = H.kriteriaUlozena(k, 'bezOkruhu');
    je('pravidla', 'dědičná vlastnost se do uložených kritérií nedostane',
      Object.prototype.hasOwnProperty.call(out, 'podstrceny_sloupec'), false);
    je('pravidla', 'a vlastní zůstane', out.okres, 'Kolín');
    /* `join` z undefined dělá prázdný řetězec, takže se tu neptáme na
       hodnoty, ale na to, co klíč opravdu NESE — jinak by kontrola
       prošla i tam, kde sloupce zůstaly prázdné místo pryč. */
    je('pravidla', 'a sloupce toho stupně vypadnou',
      ['stred_lat', 'stred_lng', 'okruh_km']
        .filter((x) => Object.prototype.hasOwnProperty.call(out, x)).join(','), '');
  }

  /* 3) MODUL SE MUSÍ NAČÍST I V PROHLÍŽEČI — týž UMD obal jako
        u js/nove-pozemky.js a týž následek: po záměně `&&` za `||` se
        v prohlížeči sáhne na `module.exports` a stránka hlídání
        spadne ještě předtím, než cokoli vykreslí. */
  {
    const src = readFileSync(path.join(ROOT, 'js', 'hlidani-logika.js'), 'utf8');
    try {
      const self = { PKOkruh: undefined };
      new Function('self', 'module', 'require', src)(self, undefined, undefined);
      je('pravidla', 'v prohlížeči (bez module) se pravidla zavěsí na self',
        typeof self.PKHlidani === 'object' && typeof self.PKHlidani.matches === 'function',
        true);
    } catch (e) {
      je('pravidla', 'v prohlížeči (bez module) se pravidla načtou bez chyby',
        'spadlo: ' + String((e && e.message) || e), 'bez chyby');
    }
  }
}

/* ---- TŘI SLEPÁ MÍSTA, KTERÁ UKÁZAL SABOTÁŽNÍ STROJ --------------
 *
 * Sabotáž 4. 11. nad js/nove-pozemky.js (modul, který z čísel dělá
 * věty na kartě hlídání): zahozený `filter(Boolean)`, `&&` za `||`
 * a posunutá konstanta prošly bez povšimnutí. Všechny tři jsou věcné.
 */
{
  const HLED = { id: 9, label: 'Zkouška', okres: 'Kolín', seen_keys: [] };
  const pozemek = (i, navic) => Object.assign({
    place: 'Obec ' + i, okres: 'Kolín', type: 'sale', druh: 'Zahrada',
    area: 1000, price: 500000, first_seen: '2026-11-04', url: 'u' + i,
  }, navic || {});

  /* 1) ŘÁDEK BEZ CENY NESMÍ NÉST PRÁZDNÉ ODDĚLOVAČE. Popis se skládá
        z obce, výměry a ceny a `filter(Boolean)` z něj vyhodí to, co
        chybí. Bez něj vznikne „Obec ·  · " — dvě tečky a nic za nimi.
        U dražeb bez ceny a u podílů bez známého zlomku se to stane. */
  {
    /* Změřeno, ne odhadnuto: `vymera(0)` vrací prázdno, kdežto
       `cena(0)` vrací „cena neuvedena" — chybějící cenu tedy web
       přiznává slovy a chybějící výměru mlčením. Prázdný kus proto
       z řádku musí vypadnout, jinak v něm zůstane „· ·". */
    const u = F.zeHlidani([HLED], [pozemek(1, { price: 0, area: 0 })])[0];
    const popis = u && u.polozky && u.polozky[0] ? u.polozky[0].popis : '(nic)';
    /* ČEKANÝ TEXT SE SKLÁDÁ Z TÝCHŽ FUNKCÍ, které ho skládá web.
       Napsaný literál „1 000 m²" tu padá na nezlomitelné mezeře: na
       pohled je shodný, ve bajtech ne. Týž omyl stál dnes jeden pád
       v test-okoli-jinde (§381), takže se tu rovnou bere `F.vymera`
       a `F.cena` — a kontrola tím navíc měří to, co měřit má: že se ty
       tři kusy spojí tečkou a prázdný vypadne. */
    je('nové pozemky', 'řádek bez výměry nenese prázdný oddělovač',
      popis, ['Obec 1', F.cena(0)].join(' · '));
    je('nové pozemky', 'a tedy v něm není „· ·"', /·\s+·/.test(popis), false);
    const uCena = F.zeHlidani([HLED], [pozemek(2, { price: 0 })])[0];
    const p2 = uCena && uCena.polozky[0] ? uCena.polozky[0].popis : '(nic)';
    je('nové pozemky', 'a s výměrou a bez ceny jsou všechny tři kusy',
      p2, ['Obec 2', F.vymera(1000), F.cena(0)].join(' · '));
  }

  /* 1b) MEZ MNOŽNÉHO ČÍSLA JE 2–4, VČETNĚ ČTYŘKY. Čeština má tři
        tvary a titulek karty je skládá z počtu: „1 nový pozemek",
        „2–4 nové pozemky", „5 a víc nových pozemků". Posunutá mez
        (`n <= 4` na `n < 4`) udělá ze čtyřky „4 nových pozemků" —
        a je to právě ta sabotáž, kterou stroj 4. 11. označil za
        chycenou, přestože chycená nebyla (zkouška tehdy padala na
        jiné kontrole, takže vypadala jako chytající; viz pojistka
        v scripts/sabotuj.mjs). Hlídají se proto VŠECHNY tři tvary
        i obě hranice. */
  je('nové pozemky', 'jeden je „nový pozemek"', F.cislovka(1, ['nový pozemek', 'nové pozemky', 'nových pozemků']), '1 nový pozemek');
  je('nové pozemky', 'dva jsou „nové pozemky"', F.mnozne(2, ['a', 'b', 'c']), 'b');
  je('nové pozemky', 'a čtyři taky (hranice)', F.mnozne(4, ['a', 'b', 'c']), 'b');
  je('nové pozemky', 'pět už je „nových pozemků"', F.mnozne(5, ['a', 'b', 'c']), 'c');
  je('nové pozemky', 'a nula taky (druhá hranice)', F.mnozne(0, ['a', 'b', 'c']), 'c');

  /* 2) UKÁZKA JE PĚT A ZBYTEK SE DOPOČÍTÁ. Posunutá konstanta by tiše
        přidala nebo ubrala řádek v kartě hlídání a číslo „a další N"
        by přestalo sedět se součtem. Hlídá se obojí naráz. */
  {
    const sedm = Array.from({ length: 7 }, (_, i) => pozemek(100 + i));
    const u = F.zeHlidani([HLED], sedm)[0];
    je('nové pozemky', 'vypíše se nejvýš pět pozemků', u.polozky.length, 5);
    je('nové pozemky', 'a zbytek se dopočítá („a další 2")', u.dalsich, 2);
    je('nové pozemky', 'a součet sedí: vypsané + další = počet',
      u.polozky.length + u.dalsich, u.pocet);
    je('nové pozemky', 'mez je vyvezená, aby se dala změřit', F.UKAZKA, 5);
  }

  /* 3) MODUL SE MUSÍ NAČÍST I V PROHLÍŽEČI, kde `module` neexistuje.
        Obal je UMD: `typeof module === 'object' && module.exports`.
        Po záměně `&&` za `||` je ta podmínka v prohlížeči splněná
        (typeof je 'undefined', ale druhá strana se vyhodnotí) a sáhne
        se na `module.exports` — ReferenceError, celá karta hlídání se
        rozsype. V Node to projde, takže běžná zkouška o tom nic neví;
        proto se sem soubor načítá RUČNĚ do prostředí bez `module`. */
  {
    const src = readFileSync(path.join(ROOT, 'js', 'nove-pozemky.js'), 'utf8');
    let chyba = '';
    try {
      const self = { PKHlidani: H, PK_TERMINY: undefined };
      new Function('self', 'module', 'require', src)(self, undefined, undefined);
      je('nové pozemky', 'v prohlížeči (bez module) se modul zavěsí na self',
        typeof self.PKFeed === 'object' && typeof self.PKFeed.zeHlidani === 'function',
        true);
    } catch (e) {
      chyba = String((e && e.message) || e);
      je('nové pozemky', 'v prohlížeči (bez module) se modul načte bez chyby',
        'spadlo: ' + chyba, 'bez chyby');
    }
  }
}

console.log(`\nHlídání lokality: ${bezi} testů`);
if (spadlo) {
  console.log(vysledky.join('\n'));
  console.error(`\n${spadlo} z ${bezi} NEPROŠLO.`);
  process.exit(1);
}
console.log('Všechny prošly.\n');
