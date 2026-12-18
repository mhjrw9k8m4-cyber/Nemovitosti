// Test: čeština ve viditelném textu.
//
// Spuštění: node scripts/test-cestina.mjs   (bez prohlížeče, běží v sekundě)
//
// Proč: tohle je chyba, kterou nechytí žádný jiný test. Stránka se vykreslí,
// nic nespadne, jen je na ní napsaná hloupost — a čtenář si o webu udělá
// obrázek dřív, než stihne ocenit, že mapa funguje.
//
// Co se stalo: název webu se skloňuje (Parcelka → na Parcelce), jenže na
// sedmi místech zůstal v prvním pádě: „inzerátů na Parcelka". Pět z nich
// bylo v meta description — tedy přesně v tom řádku, který lidem ukáže
// Google ve výsledcích hledání, ještě než na web vůbec kliknou.
//
// Pravidlo je schválně úzké: podstatné jméno v prvním pádě hned za
// předložkou je vždycky chyba, ať je věta jakákoli. Žádné hádání, žádné
// plané poplachy. („na Parcelku" je čtvrtý pád a je správně — „přidat
// pozemek na Parcelku" — proto se hlídá jen tvar „Parcelka".)
import { readFileSync, readdirSync } from 'node:fs';
import { bezCiziho } from './cizi-text.mjs';
import { pricinaChyb } from './chyby-hlaska.mjs';

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const KOREN = new URL('..', import.meta.url);
const stranky = readdirSync(KOREN).filter((f) => f.endsWith('.html'));

/* Viditelný text + meta description. Skripty a styly ven — jsou to
   instrukce pro stroj, ne věty pro čtenáře. */
function text(html) {
  const popisky = [...html.matchAll(/<meta[^>]+name="description"[^>]+content="([^"]*)"/g)].map((m) => m[1]);
  const telo = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  return (popisky.join(' ') + ' ' + telo)
    .replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ');
}

/* Předložka + první pád = chyba. Vyjmenované předložky pojí se všemi
   ostatními pády, jen ne s prvním. */
const PREDLOZKA_A_PRVNI_PAD = /\b(na|o|v|ve|po|při|k|ke|s|se|z|ze|za|do|od|u|pro)\s+(Parcelka)\b/g;

const spatne = [];
for (const f of stranky) {
  const t = text(bezCiziho(readFileSync(new URL(f, KOREN), 'utf8')));
  for (const m of t.matchAll(PREDLOZKA_A_PRVNI_PAD)) spatne.push(`${f}: „${m[0]}"`);
}
pravda('název webu se za předložkou skloňuje (na Parcelce, ne „na Parcelka")',
  spatne.length === 0,
  spatne.slice(0, 6).join('; ') + (spatne.length > 6 ? ` … a dalších ${spatne.length - 6}` : ''));

/* ---- Číslo a tvar slova za ním -------------------------------------
   Čeština má u čísel tři tvary: 1 okres, 2 okresy, 5 okresů. Štítky
   u čísel se generovaly natvrdo v množném čísle, takže kraj Praha
   (jediný okres v republice, který je sám sobě krajem) hlásil
   „1 okresů" a okres s jednou dražbou „1 dražby". Nic nespadne,
   stránka se vykreslí — jen je na ní vidět, že ta čísla nikdo nečetl.

   Pravidlo je schválně úzké, aby neplašilo: kontrolují se jen tahle
   slova a jen v prvním pádě. Po předložkách, které si vynucují druhý
   pád („z 2 nabídek", „do 3 dnů"), se přeskakuje — tam je jiný tvar
   správně a hádat by se nemělo. */
const TVARY = [
  ['pozemek', 'pozemky', 'pozemků'],
  ['okres', 'okresy', 'okresů'],
  ['kraj', 'kraje', 'krajů'],
  ['dražba', 'dražby', 'dražeb'],
  ['exekuce', 'exekuce', 'exekucí'],
  ['nabídka', 'nabídky', 'nabídek'],
  ['obec', 'obce', 'obcí'],
  ['den', 'dny', 'dní'],
  ['hodina', 'hodiny', 'hodin'],
  ['fotka', 'fotky', 'fotek'],
];
function spravnyTvar(n, t) { return n === 1 ? t[0] : (n >= 2 && n <= 4 ? t[1] : t[2]); }
const SLOVA = new Map();
for (const t of TVARY) for (const tvar of t) SLOVA.set(tvar, t);
/* Druhý pád po předložce: „z 2 nabídek" je správně, „2 nabídek" ne. */
const DRUHY_PAD = /\b(z|ze|do|od|u|bez|kolem|podle|během|vedle|místo|víc než|více než|méně než)\s*$/i;
/* DESETINNÉ ČÍSLO SE PŘESKOČÍ. „Průměrně 7,1 fotky" je česky správně
   (po desetinném čísle stojí druhý pád jednotného čísla), jenže výraz
   si z něj ukousl poslední číslici a hlásil „1 fotky → má být 1 fotka".
   Pohled dozadu `(?<![\d,.])` tomu zabrání: číslo se bere jen celé,
   od svého začátku. */
const CISLO_A_SLOVO = new RegExp('(?<![\\d,.])(\\d[\\d \u00a0]*?)[ \u00a0](' + [...SLOVA.keys()].join('|') + ')(?![a-záčďéěíňóřšťúůýž])', 'gi');

/* Text se pro tuhle kontrolu NESMÍ slepit dohromady. Když se značky
   nahradí mezerou, sousedí spolu čísla a slova, která na stránce
   sousedit nemůžou: z „…61</b></div><div><h3>Pozemky v okrese…"
   vznikne „61 Pozemky" a test hlásí chybu, která na obrazovce není.
   (První verze na tohle naletěla a nahlásila 304 nesmyslů.)
   Proto se kouká zvlášť na dvě místa, kde číslo a slovo opravdu
   sousedí: uvnitř jedné věty a ve dvojici <b>číslo</b><span>slovo</span>,
   což jsou ty dlaždice se statistikami. */
const tvary = [];
function zkontroluj(f, cislo, slovo, ukazka) {
  const n = Number(String(cislo).replace(/[\s\u00a0]/g, ''));
  const klic = String(slovo).toLowerCase();
  if (!isFinite(n) || !SLOVA.has(klic)) return;
  const ma = spravnyTvar(n, SLOVA.get(klic));
  if (ma !== klic) tvary.push(`${f}: „${ukazka}" → má být „${n} ${ma}"`);
}
for (const f of stranky) {
  const html = bezCiziho(readFileSync(new URL(f, KOREN), 'utf8'))
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ');
  // 1) uvnitř jedné věty (jeden textový uzel, žádné přeskakování značek)
  for (const uzel of html.split(/<[^>]+>/)) {
    const t = uzel.replace(/&nbsp;/g, '\u00a0').replace(/&[a-z]+;/g, ' ');
    for (const m of t.matchAll(CISLO_A_SLOVO)) {
      const pred = t.slice(Math.max(0, m.index - 14), m.index);
      if (DRUHY_PAD.test(pred)) continue;
      zkontroluj(f, m[1], m[2], m[0].trim());
    }
  }
  // 2) dlaždice se statistikou: <b>61</b><span>pozemků</span>
  for (const m of html.matchAll(/<b>\s*([\d\s\u00a0&nbsp;]+?)\s*<\/b>\s*<span[^>]*>\s*([^<\s]+)\s*<\/span>/g)) {
    zkontroluj(f, m[1].replace(/&nbsp;/g, ' '), m[2], m[1].trim() + ' ' + m[2]);
  }
}
/* ---------- A TVAR SLOVA PŘED ČÍSLEM ----------
   Kontrola výš hlídá podstatné jméno ZA číslem. Jenže čeština skloňuje
   i to, co stojí PŘED ním, a tam se to dá snadno zapomenout: slovo se
   do šablony napíše jednou a napevno, zatímco podstatné jméno si projde
   funkcí.

   Takhle se to taky stalo. Na stránce vinic a sadů zbývaly dva pozemky
   a svítilo tam „Zbývajících 2 pozemky": podstatné jméno správně,
   přídavné natvrdo ve druhém pádě. Kontrola nad tím mlčela, protože
   „2 pozemky" je v pořádku.

   Tabulka je schválně krátká — jen slova, která se na webu před číslem
   opravdu objevují. Co v ní není, se nekontroluje; plané poplachy jsou
   horší než mezera. */
const PRIDAVNA = [
  ['zbývající', 'zbývající', 'zbývajících'],

  ['nalezený', 'nalezené', 'nalezených'],
  ['vypsaný', 'vypsané', 'vypsaných'],
  ['další', 'další', 'dalších'],
];
const PRED = new Map();
for (const t of PRIDAVNA) for (const tvar of t) PRED.set(tvar, t);
const pridavna = [];
for (const f of stranky) {
  const html = bezCiziho(readFileSync(new URL(f, KOREN), 'utf8'))
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ');
  for (const uzel of html.split(/<[^>]+>/)) {
    const t = uzel.replace(/&nbsp;/g, '\u00a0').replace(/&[a-z]+;/g, ' ');
    for (const m of t.matchAll(CISLO_A_SLOVO)) {
      const pred = t.slice(0, m.index).match(/([A-Za-zÁ-Žá-ž]+)[\s\u00a0]*$/);
      if (!pred) continue;
      const klic = pred[1].toLowerCase();
      if (!PRED.has(klic)) continue;
      const n = Number(String(m[1]).replace(/[\s\u00a0]/g, ''));
      if (!isFinite(n)) continue;
      const ma = spravnyTvar(n, PRED.get(klic));
      if (ma !== klic) pridavna.push(`${f}: „${pred[1]} ${m[0].trim()}" → má být „${ma} ${n}…"`);
    }
  }
}
/* PŘEDPOKLAD: kdyby se na webu žádné takové slovo nevyskytovalo,
   „nic není špatně" by byla pravda o ničem. Hledá se tedy i to, kolik
   dvojic vůbec prošlo rukama. */
let nalezenoDvojic = 0;
for (const f of stranky) {
  const html = bezCiziho(readFileSync(new URL(f, KOREN), 'utf8'));
  for (const t of PRED.keys()) {
    const re = new RegExp(t + '[\\s\\u00a0]+[0-9]', 'gi');
    nalezenoDvojic += (html.match(re) || []).length;
  }
}
pravda(`slova před číslem se na webu vyskytují (${nalezenoDvojic}×)`, nalezenoDvojic >= 3,
  'našlo se jen ' + nalezenoDvojic + ' — kontrola pod tím by neznamenala nic');
pravda('tvar slova před číslem sedí (Zbývající 2 pozemky, Zbývajících 5 pozemků)',
  pridavna.length === 0,
  [...new Set(pridavna)].slice(0, 6).join('; '));

pravda('tvar slova za číslem sedí (1 okres, 2 okresy, 5 okresů)', tvary.length === 0,
  [...new Set(tvary)].slice(0, 6).join('; ') + (tvary.length > 6 ? ` … a dalších ${tvary.length - 6}` : ''));

/* ---------- SAZBA: nezlomitelné mezery ----------
   Jednopísmenná předložka na konci řádku („…pak najdete v" a podstatné
   jméno o řádek níž) je chyba, kterou čtenář nepojmenuje, ale vidí ji.
   Naměřeno před opravou na vysázených řádcích: na telefonu 42 ze 664,
   tedy každý šestnáctý; na rádcovských stránkách skoro každý dvanáctý.
   Totéž platí pro číslo a jeho jednotku — „76 220" na konci řádku a „Kč"
   na dalším je ta nejviditelnější podoba, protože cena je to nejčtenější,
   co na webu je.

   Sází to krok sestavení (scripts/sazba.mjs). Kontrola se neptá na vzor
   znovu — to by byly dvě pravidla, která se dřív nebo později rozejdou —
   ale pustí TÝŽ nástroj a ptá se, jestli mu ještě něco zbývá. */
{
  const { osaz } = await import('./sazba.mjs');

  /* Nejdřív si ověř, že nástroj vůbec něco umí. Kdyby se osaz() rozbil
     a vracel vstup beze změny, projde níž všechno a kontrola mlčí. */
  const vzorek = '<p>Pozemky v okrese a cena 76 220 Kč.</p>';
  const osazeny = osaz(vzorek);
  pravda('sazeč umí osadit ukázku (jinak by kontrola mlčela)',
    (osazeny.match(/\u00a0/g) || []).length >= 3, JSON.stringify(osazeny));

  const neosazene = [];
  for (const f of stranky) {
    const html = readFileSync(f, 'utf8');
    if (osaz(html) !== html) neosazene.push(f.split('/').pop());
  }
  pravda('každá stránka je vysázená — žádná jednopísmenná předložka ani jednotka s obyčejnou mezerou',
    neosazene.length === 0,
    neosazene.slice(0, 6).join(', ') + (neosazene.length > 6 ? ` … a dalších ${neosazene.length - 6}` : '') +
    '  (spusťte node scripts/oprav.mjs)');
}

/* Kontrola samotné kontroly: bez ní by test mlčel i nad prázdnou složkou. */
pravda('a prošly se opravdu všechny stránky', stranky.length >= 50,
  `našel jsem jen ${stranky.length} stránek`);

console.log('\nČeština ve viditelném textu');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Čeština: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
