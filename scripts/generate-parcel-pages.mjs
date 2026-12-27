// Stránka pro KAŽDÝ pozemek zvlášť — kvůli sdílení a vyhledávačům.
//
// Spuštění: node scripts/generate-parcel-pages.mjs
//   (jen Node, žádné závislosti — musí to zvládnout i robot, který běží
//    čtyřikrát denně na holém Node bez prohlížeče.)
//
// PROČ TO VZNIKLO: pozemek.html byla JEDNA stránka pro všech 1 900+
// nabídek a sdílená adresa se lišila jen v „?p=…". Facebook ani Google
// ale JavaScript nespustí, takže každý sdílený pozemek měl naprosto
// stejný nadpis, popis i obrázek: „Pozemek — Parcelka". Odkaz na
// konkrétní parcelu tím neřekl nic o tom, co za ním je.
//
// PROČ DO KOŘENE, A NE DO PODSLOŽKY: stránka se skládá z pozemek.html,
// která odkazuje na js/…, css/… relativně. V podsložce by se všechny ty
// cesty musely přepisovat — celá třída chyb zadarmo. Web už má sto
// kořenových stránek (pozemky-okres-*.html), tahle konvence sedí.
//
// PROČ OBRÁZEK OKRESU, A NE VLASTNÍ: náhledy se kreslí prohlížečem,
// kdežto tenhle generátor běží v robotovi bez něj. Vlastní obrázek pro
// každou nabídku by navíc znamenal desítky megabajtů, které zastarají
// dřív, než je někdo stihne nasdílet — data se mění každých šest hodin.
// Okresních náhledů je 91, jsou stálé a hotové.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as SROV from './srovnatelne.mjs';
import { createRequire } from 'node:module';
import { jsonVeStrance } from './json-do-stranky.mjs';
import { bezKomentaruVHtml } from './text.mjs';
import { presnostPodleDruhu } from './presnost-odhadu.mjs';
import { pocetnostVet, bezReklamy } from './text-inzeratu.mjs';
/* Historie ceny jedné nabídky — z archivu, ne z posledního běhu robota.
   `cena_drive` v datech má 21 nabídek z 2 004 (přepíše se při každém
   běhu), archiv ví o 129. Stránka pozemku je přitom jediné místo, kde
   má věta „cena šla dolů z 450 000 na 399 000" smysl: je to argument
   při smlouvání a nikde jinde se nedočte.
   Čte se LÍNĚ, až když se stránky opravdu staví: scripts/archiv.mjs
   běží před generátorem (viz .github/workflows/update-data.yml), takže
   při prvním dotazu je archiv už dnešní. */
/* Parcelní číslo z textu inzerátu — a hlavně PRAVIDLA, kdy se o něm
   mlčí. V datech ho má 273 nabídek z 1 948; z popisů se bezpečně doplní
   221. Nevkládá se do pole `parcel` (je v klíči pozemku, viz
   PKKlic.pkey), jde to vedle jako údaj „podle inzerátu". */
import { najdi as najdiParcelu, klicPopisu } from './parcely-z-textu.mjs';
import { historiePodleKlice } from './cenova-historie.mjs';
import { nactiArchiv } from './archiv-statistiky.mjs';
/* Jména krajů, druhové a rozpočtové stránky — jedna tabulka pro tenhle
   generátor i pro generátor regionálních stránek. */
import * as META from './regiony-meta.mjs';
import * as BLOKY from './bloky.mjs';
/* Čistič stylopisu — týž, jakým prochází css/styles.css. */
import { ocisti as ocistiCss } from './minifikace.mjs';
let _historie = null;
let _popisy = null;
/* Líně, až když se stránky staví: popisy mají 827 kB a při pouhém
   importu modulu by se načetly nadarmo. */
function parcelaZTextu(d) {
  if (d.parcel && d.parcel !== '—') return null;     // vlastní je lepší
  if (_popisy === null) {
    try { _popisy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'popisy.json'), 'utf8')); }
    catch (e) { _popisy = {}; }
  }
  const v = najdiParcelu(_popisy[klicPopisu(d, pkey)], d);
  return v.cislo || null;
}
/* KDY SE TAHLE STRÁNKA NAPOSLED ZMĚNILA — pro <lastmod> v mapě webu.
   Mapa webu měla 2 051 adres, u všech `changefreq` a u žádné `lastmod`.
   Google `changefreq` IGNORUJE (říká to v dokumentaci) a řídí se
   `lastmod` — takže vyhledávač neměl z čeho poznat, která z dvou tisíc
   stránek se dnes změnila. U webu, kde se data obnovují 4× denně,
   to je ta jediná informace, která tam patří.
   Datum se bere ze STEJNÉHO archivu jako historie ceny, ne z mtime
   souboru: každé sestavení přepíše všech 2 102 stránek, takže mtime je
   vždycky „dnes" u všech — a `lastmod`, který se u všech adres mění
   každý den, je lež, kterou se vyhledávač naučí přehlížet.
   Pravda o téhle stránce je: kdy se nabídka objevila (`first_seen`),
   a pokud se od té doby změnila cena, tak kdy se změnila naposled. */
export function naposledZmeneno(d) {
  const dny = [];
  /* NABÍDKA S NEZNÁMÝM VĚKEM SVÉ `first_seen` NEPROPŮJČÍ. Značku
     `prezn` dává robot tomu, u čeho zdroj přes noc změnil tvar dat
     (§356): nic se nespárovalo, takže `first_seen` je dnešek, i když
     ta nabídka visí rok. Změřeno: dnes má `lastmod` dnešní datum
     20 stránek z 2 003; po jedné takové noci u Bezrealitek by ho mělo
     1 629 — osmdesátinásobek, a právě ten „lastmod, který se u všech
     adres mění každý den", je podle komentáře výš lež, kterou se
     vyhledávač naučí přehlížet. Zbude historie ceny; když ani ta není,
     vrátí se null a adresa jde do mapy webu bez data. To je pravda:
     nevíme. */
  if (typeof d.first_seen === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d.first_seen)
      && !(d && d.prezn)) dny.push(d.first_seen.slice(0, 10));
  const h = historieCeny(d);
  if (h) for (const [den] of h) if (typeof den === 'string' && /^\d{4}-\d{2}-\d{2}/.test(den)) dny.push(den.slice(0, 10));
  if (!dny.length) return null;
  const nej = dny.sort()[dny.length - 1];
  /* Datum z budoucnosti je vždycky chyba v datech, ne zpráva pro
     vyhledávač — ten by ji pak nejspíš ignoroval u celé mapy webu. */
  const dnes = new Date().toISOString().slice(0, 10);
  return nej > dnes ? dnes : nej;
}
/* PŘESNOST MODELU SE VKLÁDÁ DO STRÁNKY, A CELÁ.
   Řez okresu ji veze taky, jenže stránka pozemku na něj nemusí dojít:
   když má nabídka živé inzeráty nebo řez chybí, sáhne se po plných
   datech — a ta ji nenesou. Změřeno 22. 10.: z osmnácti stránek s blokem
   odhadu šest větu o přesnosti nemělo právě proto.
   NEJDŘÍV JSEM VKLÁDAL JEN SKUPINU TÉ STRÁNKY (asi 45 B) a vyšlo to
   stejně špatně — 12 z 18. Důvod: stránka vykresluje odhad i u SROVNATELNÝCH
   pozemků, a ty bývají jiného druhu. Stránka o lesním pozemku tak
   ukazovala blok o orné půdě, pro kterou vloženou přesnost neměla.
   Vkládá se proto celá tabulka (asi 330 B), což je pořád o řád míň než
   jeden požadavek navíc. */
let PRESNOST_DRUHU = null;
function presnostVsechDruhu() {
  if (!PRESNOST_DRUHU) {
    const p = presnostPodleDruhu(nabidky(), CENY);
    PRESNOST_DRUHU = {};
    for (const g of Object.keys(p)) {
      if (!g) continue;
      const z = p[g];
      if (z.median == null) continue;
      PRESNOST_DRUHU[g] = { ch: Math.round(z.median), z: z.kolik, n: z.celkem };
    }
  }
  return Object.keys(PRESNOST_DRUHU).length ? PRESNOST_DRUHU : null;
}

function historieCeny(d) {
  if (_historie === null) {
    try { const a = nactiArchiv(); _historie = historiePodleKlice(a.uzavrene, a.stav); }
    catch (e) { _historie = new Map(); }
  }
  const h = _historie.get(_KLIC.klicArchivu(d));
  /* Jeden bod není historie — to je dnešní cena, a ta na stránce stojí
     velkým písmem o dva řádky výš. */
  if (!h || h.body.length < 2) return null;
  return h.body.map((b) => [b.d, b.c]);
}


const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* Klíč archivu — tentýž výpočet jako v prohlížeči (js/klic.js). Hrubý
   pkey by tu nestačil: sedí na dva různé pozemky naráz a stránka by
   ukázala cizí historii ceny. */
const _KLIC = createRequire(import.meta.url)(path.join(ROOT, 'js', 'klic.js')).PKKlic;
/* LETECKÝ NÁHLED SKLÁDÁ TÝŽ SOUBOR, KTERÝ HO KRESLÍ V PROHLÍŽEČI.
   js/snimek.js vznikl právě proto, že se snímek skládal na dvou
   místech a výpočty se rozcházely; třetí kopie tady by byla třetí
   rozcházení. Soubor je psaný pro prohlížeč (končí `})(window)`),
   takže se mu `window` nastaví na globální objekt — stejně to dělá
   scripts/generate-region-pages.mjs. */
globalThis.window = globalThis;
new Function(fs.readFileSync(path.join(ROOT, 'js', 'snimek.js'), 'utf8'))();
const SNIMEK = globalThis.PK_SNIMEK;
if (!SNIMEK || typeof SNIMEK.html !== 'function') {
  console.error('::error::js/snimek.js nedalo html() — stránky pozemků by zůstaly bez náhledu');
  process.exit(1);
}

/* BARVA ŠPENDLÍKU SE ČTE ZE STYLOPISU, NEOPISUJE SE.
   js/pozemek.js si ji bere z tokenu (`tokenBarva('--c-sale', …)`),
   takže napsat ji sem napevno by znamenalo dvě pravdy o jedné barvě —
   přesně to, kvůli čemu se dělal úklid v §56. Tady se tytéž tokeny
   vytáhnou z css/styles.css. */
const BARVY_TYPU = (() => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'styles.css'), 'utf8');
  const vezmi = (jm) => (new RegExp('--' + jm + ':\\s*(#[0-9A-Fa-f]{3,8})').exec(css) || [])[1];
  const m = { sale: vezmi('c-sale'), drazba: vezmi('c-drazba'), exekuce: vezmi('c-exekuce'),
    obec: vezmi('c-obec'), majitel: vezmi('c-majitel') };
  for (const k of Object.keys(m)) {
    if (!m[k]) { console.error(`::error::ve stylopisu chybí token --c-${k} — špendlík by neměl barvu`); process.exit(1); }
  }
  return m;
})();

/* Popisy od inzerentů. Soubor vzniká při sběru dat; než robot poprvé
   doběhne, prostě není — a generátor tím nesmí spadnout, jinak by se
   kvůli chybějícímu popisu nevygenerovaly stránky vůbec. */
const POPISY = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'popisy.json'), 'utf8')) || {}; }
  catch { return {}; }
})();
/* KOLIKRÁT KTERÁ VĚTA STOJÍ VE VŠECH POPISECH — počítá se jednou pro
   celé sestavení. Věta v padesáti a více nabídkách není popis TOHOHO
   pozemku, je to prodejní text inzerenta, a na stránku Parcelky
   nepatří: naměřeno 23. 10., že 979 z 2 233 stránek (44 %) vypisovalo
   „U nás nakupujete přímo od vlastníka…" — na naší stránce se „u nás"
   čte jako my. Proč měřením a ne seznamem zakázaných vět, co přesně
   z toho vypadne a co zůstane, stojí u bezReklamy
   v scripts/text-inzeratu.mjs. */
const POCTY_VET = pocetnostVet(Object.values(POPISY));
const WEB = 'https://www.parcelaka.cz';

/* ADRESA PRO VYHLEDÁVAČ BEZ „.html" — viz táž poznámka v
   scripts/generate-region-pages.mjs (rozbor, bod A4): server má
   cleanUrls, takže „/x.html" je přesměrování na „/x". */
const proVyhledavac = (f) => String(f || '').replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');


/* Adresy stránek i únik do HTML drží jedno místo pro celý web
   (scripts/text.mjs). Re-export `slug` tu zůstává: bere si ho odtud
   generátor kanálu novinek i zkoušky. */
export { slug } from './text.mjs';
import { slug, esc } from './text.mjs';
const fmt = (n) => new Intl.NumberFormat('cs-CZ').format(Math.round(n));

/** Týž klíč, jakým se pozemek hledá v datech na webu (js/main.js: pkey). */
export function pkey(d) {
  const la = typeof d.lat === 'number' ? d.lat.toFixed(3) : '';
  const ln = typeof d.lng === 'number' ? d.lng.toFixed(3) : '';
  return [d.place || '', d.parcel || '', d.okres || '', la, ln].join('|');
}
/* Otisk klíče. ZÁMĚRNĚ obyčejný djb2, ne sha1: tentýž výpočet musí zvládnout
   i prohlížeč, aby web uměl na vlastní stránky odkazovat. Kryptografie tu
   není k ničemu — jde jen o to rozlišit dva pozemky se stejným názvem.
   Samotné souřadnice nestačí: u pěti dvojic z 1 927 vyjdou po zaokrouhlení
   stejné a stránky by se přepsaly. */
export function otisk(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
/* OTISK MŮŽE MÍT I ČTYŘI ZNAKY — a celý web ho dlouho hledal vzorkem
   `[0-9a-z]{5,8}`. Base36 z čísla menšího než 36^4 (1 679 616, tedy zhruba
   každý 2 500. klíč) má čtyři znaky, takže taková stránka propadla sítem:
   úklid ukončených nabídek ji neviděl, do mapy webu se nedostala a v počtech
   chyběla. Naměřeno 22. 12. na ostrých datech: dvě stránky
   (pozemek-praha-praha-3qgd, pozemek-decin-jilove-ttbk), z toho jedna
   nabídky, která už z dat odešla a přesto se tvářila jako živá.
   Proto je vzorek všude `{4,8}`. Ručně psaná pozemek-od-obce.html se
   délkou už odlišit nedá („obce" jsou taky čtyři znaky), vyjímá se tedy
   jménem — a generátor navíc sáhá jen na soubory se značkou
   window.PK_POZEMEK, což je ta jistota, na které stojí. */
/** Název souboru: čitelný, a na konci otisk klíče kvůli jednoznačnosti. */
export function souborPro(d) {
  return `pozemek-${slug(d.okres)}-${slug(d.place)}-${otisk(pkey(d))}.html`;
}
/* DRUHÝ A DALŠÍ POZEMEK NA TÉMŽE KLÍČI.
   Klíč nese obec, parcelní číslo, okres a souřadnice na tři desetinná
   místa. Když parcelní číslo chybí (v datech je ho spousta jako „—“)
   a dvě nabídky v téže obci padnou po zaokrouhlení na stejných zhruba
   sto metrů, mají klíč shodný — a přitom to jsou různé pozemky.
   Naměřeno na 1 966 nabídkách: 32 takových skupin, v 21 z nich se
   nabídky liší cenou nebo výměrou. Nejkřiklavěji Lhota pod Libčany,
   7 527 800 Kč / 1 981 m² proti 5 723 300 Kč / 1 331 m².
   Do klíče se proto přidá výměra a cena — ale jen těm DALŠÍM v pořadí.
   První si drží dosavadní název souboru, takže žádná dnes existující
   adresa se nemění a nic z vyhledávačů nespadne na 404. */
export function souborProDalsi(d) {
  const rozliseni = pkey(d) + '|' + (d.area || 0) + '|' + (d.price || 0);
  return `pozemek-${slug(d.okres)}-${slug(d.place)}-${otisk(rozliseni)}.html`;
}

const TYP = { sale: 'Na prodej', drazba: 'Dražba', exekuce: 'Exekuce', obec: 'Od obce', majitel: 'Od majitele' };

/* Datum ve tvaru pro stroje („2026-10-13") mezi českými větami vypadá jako
   nedodělek a nikdo ho na první pohled nepřečte. Web to řeší v js/terminy.js
   (zdrojText); tady musí platit totéž, jinak by si stránka pozemku
   odporovala se sebou samou podle toho, jestli běží skript. */
/** Termín dražby jako ISO datum pro strojová data (2026-10-22).
 *
 * Čte ho tentýž modul jako odpočet ve výpisu (js/terminy.js), aby se
 * datum nedalo vyčíst dvěma způsoby. `auctionYMD` ale vrací slepený
 * tvar „20261022" — do `validThrough` patří ISO, jinak je to neplatná
 * hodnota. Napoprvé jsem tam ten slepený tvar poslal a vyšlo to na
 * 86 stránek; chytlo to až přečtení vygenerovaného souboru, ne jméno
 * té funkce.
 */
function terminISO(extra) {
  const y = TERM && TERM.auctionYMD ? TERM.auctionYMD(extra) : null;
  return /^\d{8}$/.test(String(y || '')) ? `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6, 8)}` : null;
}

export function lidskeDatum(t) {
  return String(t == null ? '' : t)
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, r, m, den) => `${+den}. ${+m}. ${r}`);
}

/* Titulek se musí vejít do výpisu vyhledávače — nad 65 znaků ho Google
   usekne uprostřed slova. Skládá se proto odstupňovaně: vezme se nejdelší
   podoba, která se vejde i se jménem webu. Ořezávat natvrdo by rozbilo
   slova; tohle vždycky utne na celém údaji. */
const MEZ_TITULKU = 65;
/* Datum dražby jsem sem zkusil přidat taky — a ZHORŠILO to věc, kterou
   mělo spravit. Shodných titulků bylo pět, po přidání deset: varianta
   s datem je delší, takže se pod mezí 65 znaků vybrala kratší podoba
   BEZ výměry, a tři dražby, které se lišily jen výměrou, dostaly tentýž
   titulek („Ostatní plocha — Libochovice, dražba 20. 10. 2026" ×3).
   Datum tedy zůstává jen v popisku, kde je místa 165 znaků a kde
   shodné popisky spadly ze dvou na jeden. */
/* PODÍL PATŘÍ DO NÁZVU, NE JEN DO TĚLA STRÁNKY.
 *
 * U 537 z 2 072 stránek (26 %) se neprodává pozemek, ale spoluvlastnický
 * podíl: cena je za zlomek, výměra je celé parcely. Tělo stránky to říká
 * jasně a strukturovaná data to mají ve výhradě u ceny — ale titulek,
 * nadpis a popisek mlčely. Ani jedna z těch 537 stránek neměla slovo
 * „podíl" v názvu.
 *
 * A je to zrovna ten nejhůř znějící případ: „Lesní pozemek 547 418 m²"
 * za 42 000 Kč. Půl milionu metrů za čtyřicet tisíc. Ve výsledcích
 * vyhledávače a ve sdíleném odkazu je vidět jen tohle — tedy přesně to
 * tvrzení, kterému se celý web jinde vyhýbá. V generátoru u toho navíc
 * stálo, že se „nabídka popíše jako podíl rovnou v názvu"; nepopisovala.
 *
 * Zlomek známe u 515 z 525 nabídek, takže se píše konkrétně. U zbylých
 * deseti aspoň to, že jde o podíl.
 */
function textPodilu(d) {
  if (!d || !d.podil) return '';
  return d.zlomek ? `podíl ${d.zlomek}` : 'spoluvlastnický podíl';
}
/* Tvar na začátek titulku. Když se druh i podíl nevejdou, ustupuje
   DRUH, ne podíl: „Podíl 1/2 — Mikulášovice, 120 000 Kč" říká o tom,
   co se prodává, víc než „Trvalý travní porost — Mikulášovice". */
function podilVelkym(d) {
  const t = textPodilu(d);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/* PRAHA: `place` NENÍ OBEC, JE TO ULICE.
   Změřeno 14. 10.: v okrese Praha je 23 nabídek a mezi jejich místy
   stojí „Ke Korunce", „Devonská", „Na Chvalce", „Borovská",
   „Ibišková", „Na Kindlovce". Titulek z toho skládal „Stavební pozemek
   778 m² — Ibišková, okres Praha", tedy TVRDIL OBEC, KTERÁ NEEXISTUJE.
   Není to dohad: zdrojové adresy inzerátů jsou tvaru
   „…/prodej-pozemku-ke-korunce-praha" — portál sám rozlišuje ulici
   a město, jen do pole obce posílá ulici.
   Pravidlo platí právě a jen pro okres Praha, protože tam je obec vždy
   Praha; jinde je `place` opravdu obec a nic se nemění. Čte se to pak
   „Praha, Devonská" — město, pak ulice — a žádné „okres Praha" se
   nepřidává, protože Praha už je v tom řádku.
   Data se NEMĚNÍ: `place` je v klíči pozemku i v názvu souboru
   (pozemek-praha-devonska-…), takže přepsat ho by znamenalo zahodit
   adresy, na které už vedou odkazy. Mění se jen to, co stránka říká. */
/* A TOTÉŽ SE DĚJE I MIMO PRAHU. Pravidlo nahoře je psané s větou
   „jinde je `place` opravdu obec" — změřeno 14. 10. a neplatí. Mimo
   okres Praha je v datech sedm nabídek, jejichž místo začíná
   předložkou, tedy je to ulice: „U Pískovny" (Jablonec nad Nisou),
   „Ke Trati" (Kladno), „Ve Višňovce" (Beroun), „V Hlubokém"
   a „K Rybníku" (Praha-západ), „Na Vrchách" a „V Dymáku"
   (Praha-východ).
   Obec u nich NEZNÁME — zdroj ji neposlal a dohledat ji ze sandboxu
   nejde. Dá se ale zařídit aspoň to, aby stránka nikdy netvrdila míň,
   než ví: u takového místa se okres z titulku NESMÍ vypustit. Dřív se
   vypouštěl, jakmile se dlouhý tvar nevešel do 65 znaků, a dvě stránky
   pak měly nadpis „Stavební pozemek 534 m² — V Hlubokém", což
   neukazuje nikam. Teď ustoupí radši výměra.
   Jméno „ulice" to tu nedostane: že to ulice JE, plyne z tvaru a ze
   zdrojové adresy, ale jistota to není — mohla by to být i část obce.
   Nepřidává se tedy slovo, jen se nezahazuje okres. */
const PREDLOZKY = new Set(['na', 'v', 've', 'u', 'pod', 'nad', 'za', 'před', 'při', 'k', 'ke', 'do', 'od']);
export function jeUlice(place) {
  /* Dvě podmínky, obě nutné: první slovo je předložka a druhé začíná
     velkým písmenem. Samotná předložka nestačí — „Ústí nad Orlicí"
     i „Újezd u Brna" jsou obce a předložku mají uprostřed, ne na
     začátku. (Takových je v datech 129, a žádná z nich sem nepatří.) */
  const t = String(place || '').trim();
  const m = /^(\S+)\s+(\S)/.exec(t);
  if (!m || !PREDLOZKY.has(m[1].toLowerCase())) return false;
  return m[2] !== m[2].toLowerCase() && m[2] === m[2].toUpperCase();
}

/* ULICE JE TŘETÍ ÚDAJ, NE NÁHRADA OBCE.
   Pravidlo nad tímhle odstavcem vzniklo, když zdroj posílal do pole pro
   obec ulici — proto se u okresu Praha skládalo „Praha, Devonská"
   z `place`. Od 8. 11. robot obec opravuje a ULICI UKLÁDÁ zvlášť
   (`ul`), takže se to dá říct rovnou a pravdivě. Důvod je změřený:
   bez ulice sdílí nadpis s jinou stránkou 574 z 3 417 stránek (17 %),
   protože „Prodej bytu 55 m² — Praha" je v datech šestnáctkrát.
   Pro vyhledávač je šestnáct stránek s týmž nadpisem jedna stránka.
   „Praha, okres Praha" se nepíše — okres Praha je Praha. */
export function mistoFraze(place, okres, ulice) {
  const ul = ulice && String(ulice).trim() && String(ulice) !== String(place)
    ? String(ulice).trim() : '';
  /* Stará cesta pro data, kde ulice ještě stojí v poli pro obec. */
  if (okres === 'Praha' && place && place !== 'Praha') {
    const f = `Praha, ${place}`;
    return { dlouhe: f, kratke: f };
  }
  /* Město, které je samo okresem (Praha, Brno-město, Plzeň-město): okres
     se za ulici nepřipisuje, protože by stálo „Praha, Devonská, okres
     Praha". Bez ulice se nemění NIC — „Benešov, okres Benešov" je
     správně a hlídá to scripts/test-misto-prahy.mjs. */
  if (ul) {
    return place === okres
      ? { dlouhe: `${place}, ${ul}`, kratke: `${place}, ${ul}` }
      : { dlouhe: `${place}, ${ul}, okres ${okres}`, kratke: `${place}, ${ul}` };
  }
  return { dlouhe: `${place}, okres ${okres}`, kratke: `${place}` };
}

/* NADPIS VEDE SLOVESEM. Majitel poslal 27. 10. jako předlohu detaily
   nabídek z reality.idnes a Sreality; nadpis tam začíná tím, co se
   s nemovitostí děje. Tahle stránka začínala druhem, takže z nadpisu
   nešlo poznat, jestli se prodává, draží, nebo jde o exekuci — a kdo
   ve vyhledávači píše „prodej pozemku Benešov", nenašel v titulku ani
   jedno ze svých slov.

   SLOVNÍK DRUHÉHO PÁDU TU NENÍ, A TO JE ZÁMĚR. Týž nadpis skládá ještě
   prohlížeč (js/main.js u karty ve výpisu), takže kdyby měla každá
   strana svou kopii, rozešly by se — karta „Vinice 3 476 m²" a stránka
   za ní „Prodej vinice 3 476 m²". Tabulka proto leží v js/cisteni.js,
   tedy v brance, kterou obě strany stejně používají na sazbu, a
   sestavení si ji odsud bere mostem níž. Je to tentýž postup, jakým si
   generátor regionů bere okres → kraj z js/ceny.js. */
const CISTENI = createRequire(import.meta.url)(path.join(ROOT, 'js', 'cisteni.js'));
export function hlavaTitulku(druh, typ) {
  return CISTENI.hlavaNabidky(druh, typ);
}

/* CO SE PRODÁVÁ — do titulku i do nadpisu stránky.
   U pozemku je to DRUH („Orná půda"), protože kupujícímu říká víc než
   slovo „pozemek"; u všeho ostatního jméno kategorie, protože `druh`
   je u domu nanejvýš druh pozemku pod ním a u bytu nemá smysl vůbec.
   Rozhodnutí je v js/kategorie.js, ne tady — týž nadpis skládá ještě
   prohlížeč (js/main.js u karty ve výpisu) a dvě kopie by se rozešly,
   přesně jako by se rozešel slovník druhého pádu o kus výš. */
const KATEGORIE = createRequire(import.meta.url)(path.join(ROOT, 'js', 'kategorie.js'));
export function coSeProdava(d) {
  return KATEGORIE.nadpisKategorie(d)
    || (d && d.druh ? d.druh.charAt(0).toUpperCase() + d.druh.slice(1) : 'Pozemek');
}

function slozTitulek(hlava, druh, vym, place, okres, podil, ulice) {
  const konec = ' | Parcelka';
  const M = mistoFraze(place, okres, ulice);
  /* Podíl ustupuje až jako předposlední — dřív se vzdá okres i výměra.
     Je to nejdůležitější údaj o tom, CO se prodává. */
  const p = podil ? ', ' + podil : '';
  /* Když se zlomek i výměra nevejdou, ustupuje ZLOMEK, ne výměra:
     „Orná půda 1 026 m², podíl — Strunkovice" pořád říká, že jde
     o podíl, a zároveň odliší dvě sousední nabídky, které se liší
     jenom tou výměrou (1 026 vs 1 017 m² ve Strunkovicích). Kdyby
     ustoupila výměra, měly by obě tentýž titulek. */
  const pk = podil ? ', podíl' : '';
  /* KRÁTKÝ TVAR (jen místo, bez okresu) U ULICE NE. „Stavební pozemek
     534 m² — V Hlubokém" neukazuje nikam; okres je tam jediné, co
     místo určuje, takže ustoupí radši výměra. Jinde krátký tvar
     zůstává — obec sama o sobě dává smysl. */
  const kratke = jeUlice(place) ? [] : [M.kratke];
  /* SLOVESO USTOUPÍ DŘÍV NEŽ OKRES A VÝMĚRA. Hlava „Prodej trvalého
     travního porostu" je o jedenáct znaků delší než „Trvalý travní
     porost" a do 65 znaků i se jménem webu se pak nevejde okres —
     naměřeno 27. 10.: z 32 benešovských stránek jmenovalo okres jen
     11 a dvě nabídky ve Strunkovicích dostaly týž titulek. Okres je
     přitom to, podle čeho lidé hledají, a shodný titulek je vada.
     Žebřík proto nabízí obě hlavy střídavě: nejdřív se slovesem,
     a když se nevejde, totéž bez něj. Sloveso se tím neztratí tam,
     kde na ně je místo, a nikde kvůli němu nezmizí údaj. */
  const sHlavou = (h) => [
    `${h}${vym ? ' ' + vym : ''}${p} — ${M.dlouhe}`,
    ...kratke.map((K) => `${h}${vym ? ' ' + vym : ''}${p} — ${K}`),
    ...(vym && pk ? [`${h} ${vym}${pk} — ${M.dlouhe}`,
      ...kratke.map((K) => `${h} ${vym}${pk} — ${K}`)] : []),
    `${h}${p} — ${M.dlouhe}`,
    ...kratke.map((K) => `${h}${p} — ${K}`),
    ...(podil ? [`${podil.charAt(0).toUpperCase() + podil.slice(1)} — ${M.dlouhe}`,
      ...kratke.map((K) => `${podil.charAt(0).toUpperCase() + podil.slice(1)} — ${K}`)] : []),
    ...kratke.map((K) => `${h} — ${K}`),
    /* U ulice jde „místo, okres" PŘED „druh — okres": kdyby ustoupilo
       jako poslední, zbyl by nadpis „Stavební pozemek — okres Jablonec
       nad Nisou" a ulice by zmizela úplně. Přesně to se stalo
       u U Pískovny, než tohle pořadí vzniklo. */
    ...(jeUlice(place) ? [`${M.dlouhe}`] : []),
    `${h} — okres ${okres}`,
    `${M.dlouhe}`,
  ];
  /* Střídavě: každá podoba nejdřív se slovesem, pak bez něj. Když je
     hlava táž (druh, pro který slovník druhého pádu nemá heslo),
     je druhý tvar shodný a prostě se přeskočí. */
  const sloveso = sHlavou(hlava), bez = sHlavou(druh);
  const varianty = [];
  for (let i = 0; i < sloveso.length; i++) {
    varianty.push(sloveso[i]);
    if (bez[i] !== sloveso[i]) varianty.push(bez[i]);
  }
  for (const v of varianty) if ((v + konec).length <= MEZ_TITULKU) return v;
  return varianty[varianty.length - 1].slice(0, MEZ_TITULKU - konec.length - 1) + '…';
}

/* Popisek má stejný problém jako titulek, jen o sto znaků dál: Google
   ho nad 165 znaků usekne. Dokud se skládal natvrdo, stačila dlouhá obec
   a dlouhý okres — „Rychnov u Jablonce nad Nisou, okres Jablonec nad
   Nisou" — a popisek měl 166 znaků. Jedna stránka z 1 995; napsat to
   odstupňovaně stojí pět řádků a platí to i pro obce, které v datech
   ještě nejsou.
   Zkracuje se ZÁVĚREČNÁ VĚTA, ne údaje: číslo a místo jsou to, kvůli
   čemu člověk z výsledků klikne. */
const MEZ_POPISU = 165;
function slozPopis(d, cena, zaM2, vym, navic) {
  /* TERMÍN DRAŽBY PATŘÍ DO POPISKU. Dva důvody, oba naměřené:
     · Je to jediná věc na téhle stránce s lhůtou — kdo ji přehlédne,
       přijde o pozemek. Ve výpisu vyhledávače dosud nebyla vůbec.
     · Tři stránky měly titulek i popisek SLOVO OD SLOVA stejný
       („Dražba · 1 078 500 Kč (1 500 Kč/m²) · 719 m² · Police nad
       Metují, okres Náchod."). Nebyla to chyba v datech: jsou to tři
       různé dražby na tomtéž místě, se stejnou výměrou i cenou, jen
       v jiný den (8. 10., 22. 10., 5. 11.). Pro vyhledávač to byly tři
       shodné stránky a dvě z nich mohl zahodit. Datum je rozliší
       a zároveň je to ta nejužitečnější věc, co tam může stát. */
  const termin = (/(\d{4})-(\d{2})-(\d{2})/.test(d.extra || '') && (d.type === 'drazba' || d.type === 'exekuce'))
    ? ' Termín ' + lidskeDatum((/(\d{4}-\d{2}-\d{2})/.exec(d.extra) || [])[1]) + '.'
    : '';
  /* Podíl i do popisku: bez něj zní „42 000 Kč · 547 418 m²" jako
     nabídka půl milionu metrů za čtyřicet tisíc. */
  const pod = textPodilu(d) ? ', ' + textPodilu(d) : '';
  const zaklad = `${TYP[d.type] || 'Nabídka'} · ${cena}${zaM2}${vym ? ' · ' + vym : ''}${pod}`
    + ` · ${mistoFraze(d.place, d.okres, d.ul).dlouhe}.${termin}${navic || ''}`;
  const varianty = [
    ' Poloha na mapě, srovnání s obvyklou cenou a odkaz do katastru.',
    ' Poloha na mapě a srovnání s obvyklou cenou.',
    ' Poloha na mapě a odkaz do katastru.',
    ' Poloha na mapě.',
    '',
  ];
  for (const v of varianty) if ((zaklad + v).length <= MEZ_POPISU) return zaklad + v;
  /* I samotné údaje přes mez: utne se na celém slově, ne uprostřed. */
  return zaklad.slice(0, MEZ_POPISU - 1).replace(/\s+\S*$/, '') + '…';
}

/* ROZLIŠENÍ SE DĚLÁ AŽ TAM, KDE SE TITULKY OPRAVDU SEJDOU.
 *
 * Pokus výš — přidat datum dražby do titulku VŠEM — věc zhoršil: shod
 * bylo pět, po přidání deset, protože delší varianta přelezla mez
 * 65 znaků, vybrala se kratší podoba bez výměry a tři dražby, které se
 * lišily právě výměrou, dostaly tentýž titulek.
 *
 * Plošně to tedy nejde. Jde to cíleně: nejdřív se složí titulky všem,
 * pak se najdou ty shodné a rozliší se JEN TY. Ostatní stránky zůstanou
 * beze změny, takže ta past nemá kde sklapnout. U rozlišovaných se smí
 * ustoupit i okresem — ten je ve stránce i v popisku, zatímco datum
 * dražby je jediná věc na téhle stránce se lhůtou.
 */
const ROZLISENI = new Map();

function datumDrazby(d) {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(d.extra || '');
  return (m && (d.type === 'drazba' || d.type === 'exekuce')) ? lidskeDatum(m[1]) : '';
}
function cisloParcely(d) {
  const x = (d.parcel == null) ? '' : String(d.parcel).trim();
  return (x && x !== '—' && x !== '-') ? x : '';
}

/* Popisek má týž problém a řeší se stejně cíleně. Druh ani parcelní
   číslo v něm nejsou — dvě nabídky, které se liší jen jimi, tedy dostanou
   popisek slovo od slova stejný. Naměřeno: jedna dvojice z 1 995, a jsou
   to dvě podoby TÉŽE dražby (okdrazby.cz/drazba/27754), kterou pravidlo
   pro duplicity nesloučí, protože se liší druhem.
   Sloučit je podle shodné URL jsem zkoušel a NEJDE to: jedno „URL"
   (farmy.cz/nabidka_detail bez identifikátoru) sdílí sedm nabídek ze
   sedmi různých obcí a jedna dražba kryje parcely ve dvou obcích —
   slučovat podle toho by pozemky ztrácelo. Zbývá je tedy rozlišit. */
const ROZLISENI_POPIS = new Map();

export function pripravRozliseniPopisu(polozky) {
  ROZLISENI_POPIS.clear();
  const podle = new Map();
  for (const d of polozky) {
    const t = textyPro(d).popis;
    if (!podle.has(t)) podle.set(t, []);
    podle.get(t).push(d);
  }
  for (const skupina of podle.values()) {
    if (skupina.length < 2) continue;
    for (const d of skupina) {
      const par = cisloParcely(d);
      const navic = par ? ` Parcela ${par}.` : (d.druh ? ` Druh: ${d.druh}.` : '');
      if (navic) ROZLISENI_POPIS.set(klicNabidky(d), navic);
    }
  }
  return ROZLISENI_POPIS;
}

export function pripravRozliseni(polozky) {
  ROZLISENI.clear();
  const podleTitulku = new Map();
  for (const d of polozky) {
    const druh = coSeProdava(d);
    const vym = d.area ? `${fmt(d.area)} m²` : '';
    const t = slozTitulek(hlavaTitulku(druh, d.type), druh, vym, d.place, d.okres, textPodilu(d), d.ul);
    if (!podleTitulku.has(t)) podleTitulku.set(t, []);
    podleTitulku.get(t).push({ d, druh, vym });
  }
  const konec = ' | Parcelka';
  for (const skupina of podleTitulku.values()) {
    if (skupina.length < 2) continue;
    /* ROZLIŠENÍ MUSÍ ROZLIŠIT, NE JEN PŘEPSAT.
       Varianta se vybírala jako první, která se vejde do meze — a to
       u skupiny, kde se nabídky liší jen tím údajem, který v první
       variantě NENÍ, vyrobí tutéž větu znovu. Naměřeno na datech
       z 30. 10.: tři dražby v Semilech bez výměry, týž druh i termín,
       dostaly všechny „Orná půda — Semily, dražba 8. 12. 2026".
       Tři stránky se shodným titulkem jsou přesně ta vada, kvůli které
       tohle rozlišení vzniklo. Co se v téhle skupině už použilo, se
       proto pamatuje a podruhé se nebere: žebřík jde dál — na číslo
       parcely a na cenu, a ty se u těch tří liší. */
    const uzPouzite = new Set();
    for (const { d, druh, vym } of skupina) {
      const pod = textPodilu(d) ? ', ' + textPodilu(d) : '';
      const dat = datumDrazby(d), par = cisloParcely(d);
      const cena = d.price ? `${fmt(d.price)} Kč` : '';
      /* Pořadí podle užitečnosti pro člověka ve výsledcích hledání:
         termín dražby > číslo parcely > cena. Uvnitř každého se ustupuje
         nejdřív okresem, pak výměrou. */
      const varianty = [];
      const pv = podilVelkym(d);
      if (dat) varianty.push(`${druh}${vym ? ' ' + vym : ''}${pod} — ${d.place}, dražba ${dat}`,
        `${druh}${pod} — ${d.place}, dražba ${dat}`,
        ...(pv ? [`${pv} — ${d.place}, dražba ${dat}`] : []),
        `${druh} — ${d.place}, dražba ${dat}`, `${d.place}, dražba ${dat}`);
      if (par) varianty.push(`${druh}${vym ? ' ' + vym : ''}${pod} — ${d.place}, parc. ${par}`,
        `${druh}${pod} — ${d.place}, parc. ${par}`,
        ...(pv ? [`${pv} — ${d.place}, parc. ${par}`] : []),
        `${druh} — ${d.place}, parc. ${par}`, `${d.place}, parc. ${par}`);
      if (cena) varianty.push(`${druh}${vym ? ' ' + vym : ''}${pod} — ${d.place}, ${cena}`,
        `${druh}${pod} — ${d.place}, ${cena}`,
        ...(pv ? [`${pv} — ${d.place}, ${cena}`] : []),
        `${druh} — ${d.place}, ${cena}`, `${d.place}, ${cena}`);
      for (const v of varianty) {
        if ((v + konec).length > MEZ_TITULKU || uzPouzite.has(v)) continue;
        ROZLISENI.set(klicNabidky(d), v);
        uzPouzite.add(v);
        break;
      }
      /* Když se nevejde (nebo nezbude) nic, zůstane původní titulek.
         Dvě stránky se shodným titulkem jsou menší zlo než titulek
         useknutý uprostřed data — a kontrola v testu to nahlásí. */
    }
  }
  return ROZLISENI;
}

export function textyPro(d) {
  const druh = coSeProdava(d);
  const vym = d.area ? `${fmt(d.area)} m²` : '';
  const titul = ROZLISENI.get(klicNabidky(d))
    || slozTitulek(hlavaTitulku(druh, d.type), druh, vym, d.place, d.okres, textPodilu(d), d.ul);
  /* NADPIS STRÁNKY SE OD TITULKU PRO VYHLEDÁVAČ ODDĚLIL — a je to
     rozdíl v omezeních, ne dvě pravdy o jedné věci.
     Titulek musí do 65 znaků i se jménem webu, jinak ho Google usekne
     uprostřed slova; proto se odstupňovaně zkracuje a sloveso v něm
     ustupuje dřív než okres a výměra. Naměřeno 27. 10.: slovesem
     začíná 1 003 titulků z 2 198, u zbytku by se za ně neveš­lo něco
     důležitějšího.
     Nadpis na stránce žádný takový strop nemá — čte ho člověk, ne
     výpis výsledků — takže vede slovesem vždycky, jak to má předloha
     („Prodej bytu 2+1 61 m²"). Místo za pomlčkou zůstává stejné: z něj
     dělá js/pozemek.js druhý řádek pod nadpisem. */
  const nadpis = `${hlavaTitulku(druh, d.type)}${vym ? ' ' + vym : ''}`
    + `${textPodilu(d) ? ', ' + textPodilu(d) : ''} — ${mistoFraze(d.place, d.okres, d.ul).dlouhe}`;
  const cena = d.price ? `${fmt(d.price)} Kč` : 'cena neuvedena';
  /* CENA ZA METR Z VÝMĚRY, KTERÁ KUPUJÍCÍMU PŘIPADNE. Titulek, popis pro
     vyhledávač i náhled v chatu se skládaly dělením celé výměry —
     zatímco tělo téže stránky (js/pozemek.js přes js/ceny.js) počítalo
     s podílem. U podílu 1/6 v Benešově stálo v popisu „28 000 Kč
     (6 Kč/m²)" a ve stránce 33 Kč/m²: jedna stránka, dvě různá čísla,
     a to menší z nich šlo do vyhledávače. U podílu s neznámým zlomkem
     se číslo neuvádí vůbec — stejně jako ho neuvádí stránka. */
  const zaM2Hodnota = (d.price && d.area) ? CENY.zaMetr(d) : null;
  const zaM2 = (zaM2Hodnota == null || !isFinite(zaM2Hodnota)) ? '' : ` (${fmt(zaM2Hodnota)} Kč/m²)`;
  const popis = slozPopis(d, cena, zaM2, vym, ROZLISENI_POPIS.get(klicNabidky(d)));
  return { titul, nadpis, popis, cena, zaM2, vym, druh };
}

/* SOUBOR se předává, nepočítá. Pozemky se shodným klíčem dostávají
   vlastní stránky (souborProDalsi), ale kanonická adresa se tu počítala
   vždycky ze souborPro — tedy z té první z dvojice. Těch 26 stránek pak
   o sobě tvrdilo „správná adresa je ta druhá", ačkoli je to jiný pozemek
   s jinou cenou a výměrou. Vyhledávač je podle toho zahodí a ukáže
   místo nich dvojče: pozemky, kterým jsem včera vlastní stránku
   udělal, by v hledání nebyly vidět. */
/* Z ŽIVÉ STRÁNKY UDĚLÁ UKONČENOU.
   Nepřepisuje se celá — bere se to, co na ní už je, a jen se k tomu
   přidá pruh, značka pro vyhledávače a datum. Tím zůstane zachované
   všechno, co o pozemku víme, včetně popisu od inzerenta a odkazu do
   katastru: ty po skončení dražby neztrácejí smysl, naopak. */
/* MAPOVÁ KNIHOVNA AŽ NA DOHLED — PŘEPIS ZAMRZLÝCH STRÁNEK.
   Stránka ukončené nabídky se nepřepisuje ze šablony: nabídka už
   v datech není, takže se k ní žádná pozdější úprava šablony sama
   nedostane. Když stránka pozemku přešla z <script src="…leaflet.js"
   defer> na dotahování teprve ve chvíli, kdy je mapa na dohled, šest
   zamrzlých stránek u toho zůstalo — a dál by každému, kdo na ně přijde
   z vyhledávače, poslalo 144 kB (36 kB přes drát) knihovny, kterou
   možná vůbec neuvidí.

   Jiné cesty k nim vedou: odkazy na skripty a styly přepisuje přes
   všechny stránky scripts/minifikace.mjs, takže js/min/ dostaly. Tahle
   změna ale není přepis cesty, je to změna způsobu načítání, a ta patří
   sem — k jedinému místu, které na zamrzlé stránky pozemků sahá.

   Idempotentní: stránka bez té značky se nemění, takže se dá pustit
   při každém běhu. */
const LEAFLET_ZNACKA = /<script src="vendor\/leaflet\/leaflet\.js[^"]*"[^>]*><\/script>\n?/;

/* ŘEZ DAT A PŘEDNAČÍTÁNÍ — PŘEPIS ZAMRZLÝCH STRÁNEK.
   Totéž co u mapové knihovny a ze stejného důvodu: stránka ukončené
   nabídky se nepřepisuje ze šablony, takže by jí přechod na malé soubory
   minul a dál by stahovala celých 639 kB (56,5 kB přes drát) místo
   13 kB. Okres se bere z klíče, který už ve stránce je
   (window.PK_POZEMEK.k = obec|parcela|okres|šířka|délka), takže se
   nemusí nikde dohledávat. Idempotentní: co už řez má, se nemění. */
export function migrujRezDat(h) {
  let out = h;
  const m = /<script>window\.PK_POZEMEK=(\{[^<]*?\});<\/script>/.exec(out);
  if (m && m[1].indexOf('"r"') < 0) {
    let ostrov = null;
    try { ostrov = JSON.parse(m[1]); } catch (e) { ostrov = null; }
    const okres = ostrov && typeof ostrov.k === 'string' ? String(ostrov.k).split('|')[2] : '';
    if (ostrov && okres) {
      ostrov.r = `data/okres/${slug(okres)}.json`;
      out = out.replace(m[0], `<script>window.PK_POZEMEK=${jsonVeStrance(ostrov)};</scr` + 'ipt>');
    }
  }
  /* Přednačítání velkého souboru: stahoval by se dál, jen by ho nikdo
     nečetl. Nahradí se tím, co stránka opravdu čte. */
  out = out.replace(/<link rel="preload" as="fetch" href="data\/opportunities\.json"[^>]*>/,
    '<link rel="preload" as="fetch" href="data/model.json" crossorigin>');
  return out;
}

export function migrujLeaflet(h) {
  if (!LEAFLET_ZNACKA.test(h)) return h;
  const adresa = (/<script src="(vendor\/leaflet\/leaflet\.js[^"]*)"/.exec(h) || [])[1]
    || 'vendor/leaflet/leaflet.js';
  let out = h.replace(LEAFLET_ZNACKA, '');
  if (!/<meta name="pk-leaflet"/.test(out)) {
    out = out.replace(/(<link rel="stylesheet" href="vendor\/leaflet\/leaflet\.css)/,
      `<meta name="pk-leaflet" data-src="${adresa}">\n  $1`);
  }
  return out;
}

/* ODLOŽENÉ MODULY SE NA UKONČENÉ STRÁNKY NEDOSTANOU SAMY.
 *
 * Když se v předloze vymění `<script src="…">` za
 * `<meta name="pk-odlozeny" data-klic="…" data-src="…">`, srovná
 * migrujSkripty níž seznam skriptů podle předlohy — takže ukončená
 * stránka o ten skript přijde. Metaznačku jí ale NEDOPLNÍ nikdo:
 * žádný krok v řetězu <meta> nesynchronizuje. Modul by se tedy na
 * 167 ukončených stránkách nenačetl nikdy a nikdo by se to nedozvěděl,
 * protože zbytek stránky vypadá v pořádku.
 *
 * Doplňuje se to tudy, stejnou cestou a ze stejného důvodu jako
 * migrujLeaflet výš. Idempotentní: co už ve stránce je, se nepřidává.
 * Vkládá se za metaznačku `pk-leaflet-css` (na stránce pozemku je
 * vždycky) a když tam není, tak před `</head>`. */
export function migrujOdlozene(sablona, h) {
  const zPredlohy = [...sablona.matchAll(/[ \t]*<meta name="pk-odlozeny"[^>]*>\n?/g)].map((m) => m[0]);
  if (!zPredlohy.length) return h;
  let out = h;
  /* NEJDŘÍV PRYČ SE ZNAČKOU <script>, A MUSÍ SE TO DĚLAT TUDY.
     migrujSkripty níž takový skript NEODEBERE: jakmile zmizí
     z předlohy, platí pro něj pravidlo o „cizím" skriptu, a ten
     zůstává, dokud soubor existuje na disku. Odložený modul na disku
     pochopitelně je, takže by si o něj ukončená stránka říkala
     značkou dál — a stáhla by ho, i když se o pár řádků výš dotahuje
     na vyžádání. Naměřeno na 246 ukončených stránkách. */
  for (const znacka of zPredlohy) {
    const soubor = (/data-src="(?:js\/(?:min\/)?)?([A-Za-z0-9_-]+\.js)/.exec(znacka) || [])[1];
    if (!soubor) continue;
    const vzor = new RegExp('[ \\t]*<script src="js/(?:min/)?'
      + soubor.replace('.', '\\.') + '(?:\\?v=[A-Za-z0-9]+)?"[^>]*></script>\\n?', 'g');
    out = out.replace(vzor, '');
  }
  /* A pak metaznačky, které ve stránce nejsou — celým blokem naráz, aby
     držely pořadí předlohy. Vkládá se za `pk-leaflet-css` (na stránce
     pozemku je vždycky), a když tam není, před `</head>`. */
  const chybi = zPredlohy.filter((znacka) => {
    const klic = (/data-klic="([^"]+)"/.exec(znacka) || [])[1];
    return klic && !new RegExp('<meta name="pk-odlozeny" data-klic="' + klic + '"').test(out);
  }).map((znacka) => znacka.replace(/^[ \t]*/, '  ').replace(/\n?$/, '\n')).join('');
  if (!chybi) return out;
  const zaCss = /([ \t]*<meta name="pk-leaflet-css"[^>]*>\n)/;
  return zaCss.test(out) ? out.replace(zaCss, '$1' + chybi) : out.replace('</head>', chybi + '</head>');
}

/* SKRIPTY NA UKONČENÝCH STRÁNKÁCH ZAOSTÁVALY ZA PŘEDLOHOU.
 *
 * Ukončená stránka se obsahově nepřepisuje (viz generuj()), takže se na
 * ni nedostal žádný skript, který se do pozemek.html přidal POZDĚJI —
 * ani přesun už vloženého skriptu na jiné místo.
 *
 * Naměřeno na čtyřech stránkách ukončených nabídek z 2 001:
 *   · chyběl js/min/videno.js (značení viděného),
 *   · chyběl js/min/poznamky.js (poznámky k pozemku),
 *   · chyběl js/min/rezim.js, tedy PŘEPÍNAČ TMAVÉHO REŽIMU. Skript
 *     v hlavičce režim z localStorage nastaví, takže stránka tmavá je,
 *     ale přepnout ji na ní nelze.
 *   · a js/min/hlidani-logika.js na nich stál ZA js/min/pozemek.js.
 *     Všechny mají defer, takže se spouštějí v pořadí dokumentu —
 *     pozemek.js tedy běžel dřív, než vzniklo window.PKHlidani, a
 *     odstranění duplicitních nabídek na těch stránkách nefungovalo.
 *
 * Proto se nedoplňuje, co chybí, ale rovná se celý seznam podle předlohy:
 * pořadí je součást správnosti. Na čtyřech stránkách z 2 001 by si toho
 * nikdo nestěžoval a každý, kdo na ně přijde, na to narazí.
 *
 * Verze v adrese se nehlídá, tu stejně přepíše scripts/orazitkuj-verze.mjs.
 * Idempotentní: druhý průchod vloží tentýž blok na totéž místo. */
/* ÚKLID PO TMAVÉM REŽIMU.
 * V hlavičce každé stránky stával vložený synchronní skript, který ještě
 * před vykreslením přečetl z localStorage uložený režim a nastavil
 * data-theme (a od jisté doby i barvu lišty prohlížeče). Tmavý režim je
 * pryč celý, takže ten úryvek nemá co dělat, a tahle funkce ho ze
 * stránek VYNDÁVÁ místo aby ho vkládala.
 *
 * Proč to tu zůstává a nezmizelo to taky: archivované stránky ukončených
 * nabídek se znovu negenerují, jen se jimi projde. Bez tohohle kroku by
 * jim ten mrtvý skript zůstal v hlavičce — nastavoval by atribut, na
 * který se už žádný styl neptá, a četl by klíč, který Moje data už
 * nevypisují. */
export function migrujPredvykresleni(sablona, h) {
  const ve = /<script>\/\* Vzhled se musí nastavit[\s\S]*?<\/script>\n?/.exec(h);
  return ve ? h.replace(ve[0], '') : h;
}

/* VLOŽENÝ STYL PATŘÍ NA KAŽDOU STRÁNKU, I NA UKONČENOU.
   Ukončená stránka se schválně nepřepisuje celá — obsah nabídky už
   neplatí a má zůstat, jak byl. Jenže vložený <style> není obsah, je to
   vzhled: když se v předloze změní, 167 ukončených stránek zůstane
   viset na starém rozvržení, dokud nezestárnou a nesmažou se. A hned
   to ohlásí scripts/test-vlozeny-styl.mjs, který porovnává KAŽDOU
   stránku pozemku s předlohou — naměřeno při změně míry obalu
   .pz-wrap: 167 stránek proti 1 934.
   Styl se tedy přepisuje i tudy, jako skripty a předvykreslení. */
/* OSTRŮVEK S DATY MUSÍ STÁT PŘED SKRIPTY.
   Stránka pozemku si nese ostrůvek `window.PK_POZEMEK={…,"r":"data/okres/
   blansko.json"}` a podle něj si js/pozemek.js vezme ŘEZ okresu místo
   celých dat. Jenže na ukončených stránkách se ostrůvek octl AŽ ZA
   blokem skriptů: migrujSkripty tehdy vkládal celý blok na místo
   prvního vyjmutého skriptu, a to bylo nad ostrůvkem. (Od 11. 11. se
   blok dělí na dvě skupiny ke kotvám </head> a </body> — první skript
   tedy stojí v hlavičce, tedy pořád nad ostrůvkem, pokud ho tahle
   migrace nepřesune.) Když skript běží a proměnná ještě neexistuje,
   sáhne po záloze: data/opportunities.json.
   Naměřeno: 639 kB místo 12 kB řezu, a to při každém otevření takové
   stránky. Ohlásila to scripts/test-data-stranky.mjs, jakmile se jí do
   vzorku dostala ukončená stránka.
   Pořadí se proto rovná i tudy: ostrůvek se přesune nad první skript
   z js/. */
/* KŘIVKA VÝVOJE CENY DO UŽ VZNIKLÝCH STRÁNEK.
 * Stránka ukončené nabídky se nepřegenerovává — jen se označí
 * a zmigruje. Nese tedy značkování ze dne, kdy vznikla, a sekce
 * grafu v něm není: naměřeno 29. 10. na vzorku 400 stránek, že ji
 * má 343 ze 344 živých a NULA z 56 ukončených.
 * Pozemek přitom nikam nezmizel a hladina cen v jeho okolí platí
 * dál. Sekce se proto doplní před rozcestník „Kam dál", kde ji má
 * i čerstvě vygenerovaná stránka.
 * IDEMPOTENTNÍ: co už tam je, se nepřidává. A bez okresu se nedělá
 * nic — bez něj nemá graf co hledat. */
export function migrujGrafCeny(h, okresKraj) {
  if (h.indexOf('data-graf-cen') >= 0) return h;
  /* OKRES SE ČTE ZE STRÁNKY, NE Z DAT. Nabídka v datech logicky není
     (proto je stránka ukončená), ale její statický článek okres nese:
     `<dt>Okres</dt><dd>…`. Bere se z něj i tehdy, když je obalený
     odkazem na okresní stránku. */
  const m = h.match(/<dt>Okres<\/dt><dd>(?:<a[^>]*>)?([^<]+)/);
  const okres = m ? m[1].trim() : '';
  /* SKUPINA ZE STRÁNKY (26. 12.). Nabídka v datech není, ale její
     článek druh nese („<dt>Druh</dt><dd>orná půda"). Bez něj se
     atribut nepíše a graf se zachová jako dřív — na ukončené stránce
     je to menší zlo než graf o něčem jiném. */
  const md = h.match(/<dt>Druh<\/dt><dd>(?:<a[^>]*>)?([^<]+)/);
  const skupina = (md && CENY && CENY.druhGroup) ? (CENY.druhGroup(md[1].trim()) || '') : '';
  const kraj = okres && okresKraj ? (okresKraj[okres] || '') : '';
  if (!okres) return h;
  /* DVĚ KOTVY, NE JEDNA. Rozcestník „Kam dál" nemá každá stránka:
     z 56 ukončených ho 11 postrádalo a ty by sekci nedostaly. Konec
     statického článku má naproti tomu každá — tam se sekce vloží,
     když rozcestník není. */
  let kam = h.indexOf('<h2>Kam dál</h2>');
  if (kam < 0) kam = h.indexOf('</article>');
  if (kam < 0) return h;
  const e = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const zalohy = (kraj ? `kraj|${kraj}|v kraji ${kraj};` : '') + 'cr||v celé ČR';
  const sekce = `<section class="pz-vyvoj" id="pz-vyvoj">`
    + `<h2 class="pz-sect-h">Vývoj ceny v okolí</h2>`
    + `<div class="pz-vyvoj-karta" data-graf-cen data-strucne data-uroven="okres"`
      + ` data-nazev="${e(okres)}" data-kde="v okrese ${e(okres)}"`
      + (skupina ? ` data-skupina="${e(skupina)}"` : '')
      + ` data-zalohy="${e(zalohy)}"></div>`
    + `<p class="pz-vyvoj-dal"><a href="cena-pozemku.html">Ceny pozemků v celé ČR</a></p>`
    + `</section>`;
  return h.slice(0, kam) + sekce + h.slice(kam);
}

/* TLAČÍTKO ZPĚT I NA UŽ VYROBENÝCH STRÁNKÁCH (1. 11.).
 * Stránky, které se nepřegenerovávají celé (ukončené a vyřazené
 * nabídky — naměřeno 416 z 2 458), se aktualizují těmihle migracemi,
 * ne přestavbou. Bez téhle by na nich zůstal starý tichý odkaz
 * „Zpět na seznam" šedým písmem, zatímco zbytek webu má tlačítko.
 * Majitel chtěl jedno tlačítko všude, ne na dvou třetinách.
 * Nápis byl do 9. 11. „Zpět na pozemky"; změnil se na „Zpět na
 * nabídky", protože 1 311 z 3 428 nabídek nejsou pozemky.
 * Idempotentní: co už je přepsané, se nepřepisuje podruhé. */
export function migrujZpet(h) {
  /* NEJDŘÍV SLOVO, POTOM TLAČÍTKO. Stránky nabídek se nepřegenerovávají,
     jen migrují, takže ty, které tlačítko dostaly 1. 11., v sobě nesou
     i tehdejší nápis. Přepíše se jim rovnou tady; je to idempotentní,
     protože po přepsání se v nich „Zpět na pozemky" už nevyskytuje. */
  h = h.replace('>Zpět na pozemky</a>', '>Zpět na nabídky</a>');
  if (/class="zpet-btn/.test(h)) return h;
  return h.replace(
    /<a class="pz-back" href="([^"]+)">[\s\S]*?<\/a>/,
    (_, kam) => '<a class="zpet-btn pz-back" href="' + kam + '">'
      + '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sipka-vlevo"/></svg>'
      + 'Zpět na nabídky</a>');
}

export function migrujOstrovNahoru(h) {
  const ostrov = /<script>window\.PK_POZEMEK=\{[^<]*?\};<\/script>\n?/.exec(h);
  if (!ostrov) return h;
  const prvni = /<script src="js\/(?:min\/)?[A-Za-z0-9_-]+\.js(?:\?v=[A-Za-z0-9]+)?"[^>]*><\/script>/.exec(h);
  if (!prvni || prvni.index > ostrov.index) return h;
  const bez = h.slice(0, ostrov.index) + h.slice(ostrov.index + ostrov[0].length);
  const kam = bez.indexOf(prvni[0]);
  if (kam < 0) return h;
  return bez.slice(0, kam) + ostrov[0] + bez.slice(kam);
}

export function migrujStyl(sablona, h) {
  const VZOR = /<style>[\s\S]*?<\/style>/;
  const zPredlohy = VZOR.exec(sablona);
  if (!zPredlohy) throw new Error('migrujStyl: v předloze není <style> — změnil se zápis?');
  if (!VZOR.test(h)) return h;
  /* Bez komentářů, stejně jako u živé stránky — jinak by ukončené
     stránky nesly 16 kB komentářů navíc a hned by to ohlásila
     kontrola „do hotových stránek se neposílají komentáře ze stylu". */
  const cisty = bezKomentaruVeStylu(zPredlohy[0]);
  return h.replace(VZOR, () => cisty);
}

export function migrujSkripty(sablona, h) {
  const VZOR = /<script src="(js\/(?:min\/)?([A-Za-z0-9_-]+)\.js)(?:\?v=[A-Za-z0-9]+)?"([^>]*)><\/script>\n?/g;
  /* DVĚ SKUPINY, NE JEDEN BLOK — A JE TO ZMĚŘENÁ OPRAVA.
     Do 11. 11. se celý seznam skriptů vkládal na místo PRVNÍHO
     vyjmutého skriptu. Na ukončené stránce je ten první `neosobni.js`
     v <head>, takže se tam přistěhovaly i ty, které v předloze stojí
     až na konci <body> — a čtrnáct z nich nemá `defer`, takže zastaví
     skládání stránky, dokud se nestáhnou. Naměřeno 11. 11. na všech
     13 314 stránkách nabídek: 9 322 ukončených a přestěhovaných jich
     má v hlavičce 14 (dohromady 130 508 výskytů), živých 3 992 nemá
     ani jeden. Čte je člověk, který přišel z „Uložené", ze sdíleného
     odkazu nebo z výsledku hledání — tedy 70 % stránek webu.
     Skupiny se proto dělí podle PŘEDLOHY: co v ní stojí před
     </head>, jde před </head>; zbytek před </body>, kde to předloha
     má. Kotvou je značka dokumentu, ne poloha starého skriptu, takže
     se blok nemá o co posunout (dřív to řešila dočasná značka
     <!--PK-SEM-SKRIPTY-->, viz zkouška v scripts/test-ukonceno.mjs
     o mrtvém skriptu před prvním skriptem předlohy). */
  const konecHlavy = sablona.indexOf('</head>');
  if (konecHlavy < 0) throw new Error('migrujSkripty: v předloze není </head> — změnil se zápis?');
  const zPredlohy = [...sablona.matchAll(VZOR)].map((m) => ({
    cela: m[0].replace(/\n$/, ''), jmeno: m[2], vHlave: m.index < konecHlavy }));
  if (!zPredlohy.length) throw new Error('migrujSkripty: v předloze nejsou žádné skripty js/ — změnil se zápis?');
  const znam = new Set(zPredlohy.map((x) => x.jmeno));

  /* Nejdřív se ze stránky vyjmou VŠECHNY skripty, které předloha zná;
     cizí (kdyby někdy nějaký byl) zůstanou na místě. Pak se obě
     skupiny vloží ke svým kotvám. Tím se opraví i pořadí, ne jen
     chybějící kusy. */
  let naslo = 0;
  const out = h.replace(VZOR, (cela, adr, jmeno) => {
    if (!znam.has(jmeno)) {
      /* CIZÍ SKRIPT ZŮSTÁVÁ — ALE JEN KDYŽ OPRAVDU EXISTUJE.
         „Cizí" tu znamenalo „plátno nezná předloha", a to sedělo, dokud
         šlo o skript přidaný ručně. Jenže týž popis sedí i na skript,
         který z předlohy ZMIZEL — ten už předloha také nezná, takže tu
         zůstával navěky. Naměřeno po odebrání kalkulačky návratnosti:
         94 ukončených stránek si dál říkalo o js/min/navratnost.js, který
         na disku není — tedy 94 stránek s jedním požadavkem, který skončí
         chybou 404. Rozhoduje tedy disk, ne předloha: co existuje,
         zůstává; co ne, jde pryč. */
      try { if (!fs.existsSync(path.join(ROOT, adr))) return ''; } catch (e) {}
      return cela;
    }
    naslo++;
    return '';
  });
  if (!naslo) throw new Error('migrujSkripty: ve stránce není ani jeden skript předlohy — nemám co vyměnit');
  /* Kotva se hledá v UŽ upraveném textu a vkládá se před ni, takže
     je jedno, co se před ní vyjmulo. </head> první, </body> poslední:
     to jsou ty, které uzavírají dokument. */
  const vloz = (text, kotva, skupina, odkud) => {
    if (!skupina.length) return text;
    const i = odkud === 'prvni' ? text.indexOf(kotva) : text.lastIndexOf(kotva);
    if (i < 0) throw new Error('migrujSkripty: ve stránce není ' + kotva + ' — nemám kam vložit skripty');
    return text.slice(0, i) + skupina.map((x) => x.cela).join('\n') + '\n' + text.slice(i);
  };
  return vloz(
    vloz(out, '</head>', zPredlohy.filter((x) => x.vHlave), 'prvni'),
    '</body>', zPredlohy.filter((x) => !x.vHlave), 'posledni');
}

const VETA_UKONCENO = 'Nabídka už není aktuální.';
/* STROJOVÁ DATA UKONČENÉ STRÁNKY MUSÍ ŘÍKAT TOTÉŽ JAKO PRUH V NÍ.
   Pruh nahoře říká „Tato nabídka už není aktuální", ale ve
   strukturovaných datech zůstávalo `availability: InStock`, tedy
   strojové tvrzení, že nabídka platí — a `description` začínala
   „Na prodej · 210 000 Kč". Naměřeno na 127 ukončených stránkách:
   u 7 to InStock tvrdilo, u jedné dražby nestálo nic, a zbylých 119
   nabídku v datech vůbec nemá (cena 0). Těch sedm je dnešní stav;
   roste to s každou skončenou nabídkou.
   OutOfStock, ne SoldOut: nabídka zmizela ze zdroje, což neznamená,
   že se prodala. `priceValidUntil` je ten den, kdy zmizela — po něm
   už o té ceně nic netvrdíme. */
/** Okres stránky — ze záznamu v ní, ne z názvu souboru.
 *
 * (26. 12. 2026) Název se skládá `pozemek-OKRES-OBEC-otisk.html`
 * a okres se z něj dosud četl nenasytným `([a-z0-9-]+?)`, tedy po
 * první pomlčku. U jednoslovných okresů to vyjde; u „Brno-město",
 * „Praha-západ", „Frýdek-Místek" nebo „Ústí nad Labem" ne — vyšlo
 * „brno", „praha", „frydek", „usti". Změřeno: na 5 099 z 16 857
 * stránek. Okres se pak v tabulce živých nabídek NENAŠEL, takže
 * archiv mlčky nenabídl ani jeden podobný pozemek; vypadalo to jako
 * rozhodnutí, a byla to vada v jednom regulárním výrazu.
 *
 * Klíč v záznamu stránky má tvar „obec|ulice|okres|lat|lng".
 */
export function okresStranky(h) {
  const k = (h.match(/"k":"([^"]*)"/) || [, ''])[1];
  const o = String(k).split('|')[2] || '';
  return o ? slug(o) : '';
}

/** Tři nejbližší z nabídnutých — aby „podobné" něco znamenalo.
 *
 * (26. 12. 2026) Seznam se dosud bral jako `kandidati.slice(0, 3)`,
 * tedy tři libovolné nabídky z okresu v pořadí, v jakém je robot
 * stáhl. Okres je velký kus země; tři náhodné pozemky z něj nejsou
 * „podobné" nijak, a nadpis to přitom slibuje. Řadí se proto podle
 * vzdálenosti od toho pozemku, co na stránce dosloužil — souřadnice
 * nese `ll` v jeho vlastním záznamu — a při shodné vzdálenosti podle
 * toho, jak blízko má výměrou. Bez souřadnic zůstává pořadí, jaké
 * přišlo.
 */
export function podobneNejblizsi(obsah, kandidati) {
  const vsichni = kandidati || [];
  if (vsichni.length <= 3) return vsichni.slice(0, 3);
  let ja = null;
  try { ja = JSON.parse((obsah.match(/window\.PK_POZEMEK=(\{[\s\S]*?\});<\/script>/) || [, 'null'])[1]); }
  catch (e) { ja = null; }
  const ll = ja && Array.isArray(ja.ll) ? ja.ll : null;
  if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return vsichni.slice(0, 3);
  const mojeV = Number(ja.v) > 0 ? Number(ja.v) : 0;
  /* Rovinná vzdálenost stačí: jde o pořadí v jednom okrese, ne o km.
     Stupeň zeměpisné délky je u nás asi 0,64 stupně šířky. */
  const dalka = (d) => {
    if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) return Infinity;
    const x = (d.lng - ll[1]) * 0.64, y = d.lat - ll[0];
    return x * x + y * y;
  };
  const rozdilV = (d) => {
    const v = Number(d.area);
    if (!mojeV || !(v > 0)) return 0;
    return Math.abs(Math.log(v / mojeV));
  };
  return vsichni.slice()
    .sort((a, b) => (dalka(a.d) - dalka(b.d)) || (rozdilV(a.d) - rozdilV(b.d)))
    .slice(0, 3);
}

/* PODOBNÉ POZEMKY NA ARCHIVU MUSÍ BÝT ŽIVÉ.
 *
 * (26. 12. 2026) Ukončená stránka nabízí „Podobné pozemky ve stejném
 * okrese" — jediná cesta dál, kterou archiv má. Seznam se ale skládá
 * jednou, v den ukončení, a pak zkamení. Změřeno: ze 23 412 takových
 * odkazů jich 16 263 (69 %) vedlo na stránku, která je sama archiv,
 * a na 3 736 stránkách byly MRTVÉ VŠECHNY TŘI — kdo na archiv přišel,
 * skákal z archivu do archivu.
 *
 * Seznam se proto při každém sestavení přepíše podle toho, co v tom
 * okrese právě teď žije. Když v okrese nežije nic, zmizí celý odstavec
 * i se seznamem: nabídnout tři slepé uličky je horší než nenabídnout
 * nic — dole zůstává odkaz na mapu.
 */
export function migrujPodobneZive(h, podobne, odkazyHtml) {
  const m = h.match(/<p>Podobné pozemky ve stejném okrese:<\/p><ul>[\s\S]*?<\/ul>/);
  if (!m) {
    /* SEZNAM, KTERÝ TAM NIKDY NEBYL. Dokud se okres četl z názvu
       souboru, u „Brno-město" a spol. vyšel špatně, živé nabídky se
       nenašly a archiv zůstal bez jediné cesty dál. Takových stránek
       je 4 007. Když teď v okrese nabídky jsou, seznam se doplní —
       před odkaz na mapu, který je v pruhu poslední.
       Rozcestí (pz-presun) se vynechává: to má vlastní cestu dál, na
       nástupnickou stránku. */
    if (!podobne || !podobne.length) return h;
    if (/class="pz-konec pz-presun/.test(h)) return h;
    const kotva = '<p><a href="index.html#mapa">';
    if (h.indexOf(kotva) < 0) return h;
    return h.replace(kotva,
      `<p>Podobné pozemky ve stejném okrese:</p><ul>${odkazyHtml}</ul>` + kotva);
  }
  if (!podobne || !podobne.length) return h.replace(m[0], '');
  const novy = `<p>Podobné pozemky ve stejném okrese:</p><ul>${odkazyHtml}</ul>`;
  return novy === m[0] ? h : h.replace(m[0], novy);
}

/* Je cílová stránka rozcestí ukončená? Čte se z disku a pamatuje se,
   protože na jednu novou adresu může mířit víc starých. */
function ukoncenost(koren) {
  const pamet = new Map();
  return function (soubor) {
    if (pamet.has(soubor)) return pamet.get(soubor);
    let je = false;
    try { je = /window\.PK_UKONCENO="\d{4}-\d{2}-\d{2}"/
      .test(fs.readFileSync(path.join(koren, soubor), 'utf8')); } catch (e) { je = false; }
    pamet.set(soubor, je);
    return je;
  };
}

/* ROZCESTÍ NESMÍ POSÍLAT NA NABÍDKU, KTERÁ UŽ TAKY SKONČILA.
 *
 * (26. 12. 2026) Stránka, které se opravilo jméno obce, nosí pruh
 * „Pozemek je dál v nabídce, jen pod správným jménem obce (X)".
 * Jenže cílová stránka mezitím sama skončila — a tak 946 z 1 040
 * takových rozcestí slibovalo nabídku, která na nové adrese vítá
 * nápisem „Tato nabídka už není aktuální". Věta je nepravdivá v tom
 * jediném, kvůli čemu tam je.
 *
 * Odkaz zůstává: vede na archiv téhož pozemku, což je pořád
 * užitečnější než nic. Mění se jen to, co pruh slibuje, a přibývá
 * jmenovka `pz-presun-konec`, podle které migrujUkoncenoShrnuti pozná,
 * že i shrnutí má říkat „Nabídka ukončena".
 *
 * Stav cíle se čte z disku (`jeUkoncena`), ne z tabulky: cíl mohl
 * skončit kterýmkoli dřívějším během. Když cíl skončí v TOMTÉŽ běhu,
 * opraví se rozcestí až příští sestavení — a to je v pořádku, protože
 * sestavení běží každých pár hodin.
 */
export function migrujPresunNaUkonceny(h, jeUkoncena) {
  if (typeof jeUkoncena !== 'function') return h;
  /* Bez uzavírací uvozovky: stránka, kterou dřívější běh už označil,
     má ve třídě navíc `pz-presun-konec` — a musí sem projít taky,
     jinak by se oprava zasekla na půl cesty (jmenovka ano, věta ne). */
  if (!/class="pz-konec pz-presun/.test(h)) return h;
  /* „pozemek" i „záznam": druhé slovo je to, které sem dopisuje tahle
     migrace. Stránku, kterou dřívější běh přejmenoval jen zpola, je
     potřeba poznat taky — jinak se oprava zasekne. */
  const m = h.match(/<a href="(pozemek-[^"]+\.html)">Otevřít (?:pozemek|záznam) na nové adrese<\/a>/);
  if (!m || !jeUkoncena(m[1])) return h;
  /* Věta se nehledá doslova: typografický průchod v ní nechává
     nezlomitelné mezery (U+00A0) — i uprostřed „v nabídce" a
     „v názvu" — takže doslovný řetězec nesedne. Kotví se proto jen na
     první tři slova a bere se po konec <span>. */
  const obec = (h.match(/<span>Pozemek je d[^<]{0,90}?obce \(([^)]*)\)/) || [, ''])[1];
  return h
    .replace('class="pz-konec pz-presun"', 'class="pz-konec pz-presun pz-presun-konec"')
    .replace(/<b>Tato stránka se přestěhovala\.<\/b>\s*<span>Pozemek je d[^<]*<\/span>/,
      '<b>Tato nabídka už není aktuální.</b> <span>Stránka se mezitím '
      + 'přestěhovala pod správné jméno obce' + (obec ? ' (' + obec + ')' : '')
      + ', ale ani tam už pozemek v nabídce není — zůstal z něj jen '
      + 'poslední známý záznam.</span>')
    .replace('>Otevřít pozemek na nové adrese<', '>Otevřít záznam na nové adrese<');
}

/* SHRNUTÍ UKONČENÉ STRÁNKY SI NESMÍ ODPOROVAT S PRUHEM NAD SEBOU.
 *
 * (26. 12. 2026) Pruh nahoře říká „Tato nabídka už není aktuální",
 * a o dvě obrazovky níž stálo v shrnutí „12 500 000 Kč · 774 m² ·
 * Na prodej" — na jedné stránce dvě tvrzení, z nichž jedno je
 * nepravdivé. Strojová data se na OutOfStock přepisují od začátku
 * (migrujUkoncenaData); tohle je totéž pro člověka.
 *
 * Mění se jen poslední údaj řádku. Cena a výměra zůstávají: jsou to
 * poslední známé hodnoty a stránka je archiv, ne nabídka.
 *
 * Je to MIGRACE, ne jen krok v ukoncenaStranka(): ukončených stránek
 * je dnes 10 771 a jejich obsah se znovu nesestavuje. Kdyby se to
 * opravilo jen při ukončování, všech 10 771 by si „Na prodej" neslo
 * až do smazání — stejná past, kvůli které sem patří
 * migrujUkoncenaData.
 *
 * Kotví se na <article class="pz-staticky"> a první <p><b>…</p> za
 * ním, aby se trefil právě ten jeden řádek. Běh podruhé nic nedělá:
 * „Nabídka ukončena" už mezi jmény typů není. */
export function migrujUkoncenoShrnuti(h) {
  if (!/window\.PK_UKONCENO="\d{4}-\d{2}-\d{2}"/.test(h)) return h;
  /* Rozcestí, které vede na ŽIVOU nabídku, není ukončené: pozemek se
     dál prodává, jen na jiné adrese. Rozcestí na ukončenou nabídku
     ano — to pozná migrujPresunNaUkonceny níž podle jmenovky, kterou
     na takovou stránku dá. */
  if (/class="pz-konec pz-presun"/.test(h)) return h;
  return h.replace(
    /(<article class="pz-staticky">[\s\S]*?<p><b>[\s\S]{0,160}?) · (?:Na prodej|Dražba|Exekuce|Od obce|Od majitele)(<\/p>)/,
    '$1 · Nabídka ukončena$2');
}

export function migrujUkoncenaData(h, den) {
  return h.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,
    (cele, zacatek, telo, konec) => {
      let data;
      try { data = JSON.parse(telo); } catch (e) { return cele; }
      let zmena = false;
      const projdi = (x) => {
        if (Array.isArray(x)) { x.forEach(projdi); return; }
        if (!x || typeof x !== 'object') return;
        if (x['@type'] === 'Offer') {
          if (x.availability !== 'https://schema.org/OutOfStock') {
            x.availability = 'https://schema.org/OutOfStock'; zmena = true;
          }
          if (den && x.priceValidUntil !== den) { x.priceValidUntil = den; zmena = true; }
        }
        if (x['@type'] === 'Place' && typeof x.description === 'string'
          && x.description.indexOf(VETA_UKONCENO) !== 0) {
          x.description = VETA_UKONCENO + ' ' + x.description; zmena = true;
        }
        for (const k of Object.keys(x)) projdi(x[k]);
      };
      projdi(data);
      return zmena ? zacatek + JSON.stringify(data) + konec : cele;
    });
}

/* CIZÍ REKLAMA I ZE STRÁNEK, KTERÉ SE UŽ NESTAVÍ Z DAT.
 *
 * Ukončená nabídka v datech není, takže její stránka se nestaví znovu —
 * bere se hotové HTML a jen se v něm přepne pár věcí. Popis v ní tedy
 * zůstal v té podobě, v jaké byl naposled vygenerovaný: po zavedení
 * úklidu reklamy jich 51 z 2 233 pořád vypisovalo „U nás nakupujete…".
 * Jsou to `noindex` stránky, ale servírují se.
 *
 * Patří to proto mezi PŘEPISY, KTERÉ MUSÍ NA KAŽDOU STRÁNKU — stejně
 * jako migrujUkoncenaData: stránky ukončené dřív, než se pravidlo
 * zavedlo, chodí jedinou cestou (větev „už ukončená" v uklid()),
 * a kdyby se úklid dělal jen při ukončování, zůstala by v nich reklama
 * až do smazání.
 *
 * Pozor na pevné mezery: česká sazba v oprav.mjs je do textu vložila
 * („U\u00a0nás"), takže se pro srovnání s popisy musí vrátit na
 * obyčejné. Sazba si je po úklidu doplní zpátky. */
export function migrujPopisBezReklamy(obsah) {
  let h = obsah.replace(/(<p id="pz-popis-text">)([\s\S]*?)(<\/p>)/, (cele, pred, text, za) => {
    const cisty = bezReklamy(text.replace(/\u00a0/g, ' '), POCTY_VET);
    return cisty ? pred + cisty + za : '';
  });
  /* A TÉŽ VE STARÉM OSTRŮVKU DAT. Popis se kdysi do stránky přikládal
     jako JSON (`pz-popis-data`) a js/pozemek.js ho odtud pořád umí
     přečíst. Dnešní generátor ho nepíše — ale 24 ukončených stránek ho
     v sobě má z doby, kdy se psal, a reklama tím prošla i po úklidu
     odstavce. Ostrůvek se nemaže: jsou v něm i parcelní údaje, které
     stránka jinde nemá. */
  h = h.replace(/(<script type="application\/json" id="pz-popis-data">)([\s\S]*?)(<\/script>)/,
    (cele, pred, telo, za) => {
      let text = null;
      try { text = JSON.parse(telo); } catch (e) { return cele; }
      if (typeof text !== 'string') return cele;
      const cisty = bezReklamy(text.replace(/\u00a0/g, ' '), POCTY_VET);
      return cisty ? pred + jsonVeStrance(cisty) + za : '';
    });
  return h;
}

/* STRÁNKA, JEJÍŽ POZEMEK SE JEN PŘESTĚHOVAL NA JINOU ADRESU.
 * ====================================================================
 * Jméno souboru nese obec (`pozemek-<okres>-<obec>-<otisk>.html`),
 * takže OPRAVA JMÉNA OBCE vyrobí novou adresu a stará vypadne z živých.
 * Dokud tohle místo neexistovalo, propadla do větve ukončených — a ta
 * by na ni napsala „Tato nabídka už není aktuální", což by u pozemku,
 * který je dál na prodej, byla lež. Stalo se to při opravě patnácti
 * míst, kde v poli pro obec stála ulice (opravUliceVObci v robotovi).
 *
 * Pozemek se pozná podle klíče BEZ OBCE: parcelní číslo, okres
 * a souřadnice zůstávají, mění se jen jméno obce. Když takový živý
 * pozemek existuje, stránka se přepíše na rozcestí k nové adrese.
 *
 * `rel=canonical` na novou adresu je tu to hlavní: na statickém webu
 * se přesměrovat (301) nedá, a canonical je jediný způsob, jak
 * vyhledávači říct „tenhle obsah je teď tam". `noindex` by to samo
 * nezvládlo — jen by stránku odstranilo, ne převedlo.
 *
 * Datum si stránka nese v sobě (PK_PRESUNUTO) a po DNI_ARCHIV dnech se
 * smaže, stejně jako ukončené — jinak by rozcestí zůstala navždy.
 */
export function prestehovanaStranka(obsah, novySoubor, noveMisto, den) {
  let h = obsah;
  h = migrujPopisBezReklamy(h);
  if (/<meta name="robots"/.test(h)) {
    h = h.replace(/(<meta name="robots" content=")[^"]*(">)/, '$1noindex,follow$2');
  } else {
    h = h.replace(/(<\/title>)/, '$1\n  <meta name="robots" content="noindex,follow">');
  }
  const novaAdresa = `https://www.parcelaka.cz/${esc(proVyhledavac(novySoubor))}`;
  const kan = `<link rel="canonical" href="${novaAdresa}">`;
  if (/<link rel="canonical"[^>]*>/.test(h)) h = h.replace(/<link rel="canonical"[^>]*>/, kan);
  else h = h.replace(/(<meta name="robots" content="[^"]*">)/, '$1\n  ' + kan);
  /* A TÉŽ og:url. Specifikace Open Graphu po og:url chce „the canonical
     URL", takže na přestěhované stránce patří na novou adresu — kdo
     starý odkaz nasdílí, dostane v náhledu tu platnou. Drží to i obě
     kontroly v scripts/test-sdileni.mjs: ta první („og:url ukazuje na
     stránku samu") má výjimku právě pro stránky, jejichž canonical
     míří jinam, a ta druhá chce, aby se og:url a canonical
     nerozcházely. Bez tohohle řádku by si odporovaly. */
  if (/<meta property="og:url" content="[^"]*">/.test(h)) {
    h = h.replace(/(<meta property="og:url" content=")[^"]*(">)/, '$1' + novaAdresa + '$2');
  }
  h = migrujRezDat(migrujLeaflet(h));
  if (!/window\.PK_PRESUNUTO=/.test(h)) {
    h = h.replace(/(<script>window\.PK_POZEMEK=)/,
      `<script>window.PK_PRESUNUTO=${JSON.stringify(den)};</scr` + `ipt>\n$1`);
  }
  /* Druhá třída `pz-presun` nemá v stylopisu nic — je to jmenovka pro
     zkoušky a pro čtení kódu. Pruh vypadá stejně jako u ukončené
     nabídky (`pz-konec` je rozvržení pruhu nahoře), ale NEŘÍKÁ totéž,
     a zkouška scripts/test-ukonceno.mjs si tyhle dva stavy nesmí
     splést: ukončená nabídka musí strojově hlásit OutOfStock,
     přestěhovaná naopak InStock, protože pozemek je dál v nabídce. */
  const pruh = `<div class="pz-konec pz-presun" role="status">`
    + `<b>Tato stránka se přestěhovala.</b> `
    + `<span>Pozemek je dál v nabídce, jen pod správným jménem obce `
    + `(${esc(noveMisto)}) — tahle adresa měla v názvu ulici.</span>`
    + `<p><a href="${esc(novySoubor)}">Otevřít pozemek na nové adrese</a></p>`
    + `<p><a href="index.html#mapa">Zpět na mapu všech nabídek</a></p>`
    + `</div>`;
  /* PRUH SE PŘEPISUJE, NE JEN DOPLŇUJE. U ukončené stránky stačí
     „když tam ještě není, přidej" — ta se víc nemění. Tady ne: pruh
     nese ADRESU, kam se pozemek přestěhoval, a jméno obce. Kdyby se
     jen doplňoval, stránka, která už jednou pruh dostala, by si ho
     nechala i poté, co se cíl změnil — a odkazovala by na adresu,
     která už neexistuje. Naměřeno: stránka z prvního běhu si nechala
     pruh bez jmenovky `pz-presun`, protože podmínka „pruh už tam je"
     nový text nepustila.
     Vnořené <div> pruh neobsahuje, takže první `</div>` je jeho. */
  h = h.replace(/<div class="pz-konec[^>]*>[\s\S]*?<\/div>/, '');
  h = h.replace(/(<div id="pz-detail">)/, `$1${pruh}`);
  return h;
}

/* ODKAZ NA OKRES, KTERÝ MEZITÍM ZANIKL.
 *
 * Okresní stránka vzniká až od tří nabídek (MIN_OKRES v
 * generate-region-pages.mjs). Klesne-li okres pod tu mez, jeho stránka
 * při nejbližším sestavení zmizí — a VYŘAZENÉ stránky pozemků po něm
 * na ni odkazují dál, protože se nepřegenerovávají, jen migrují.
 *
 * NAŠLO SE TO DATEM, ne změnou kódu: 28. 10. ráno vypršel termín jedné
 * dražbě na Mostecku, okres spadl ze tří nabídek na dvě a dvě vyřazené
 * stránky po něm zůstaly se šesti mrtvými odkazy (tři na stránku: ve
 * výpisu údajů, v rozcestníku „Kam dál" a v drobečkách pro vyhledávače).
 * Ohlásil to test-vnitrni-odkazy.
 *
 * Co se s nimi dělá, se liší podle toho, co ten odkaz nesl:
 *   · ve výpisu údajů zůstane jméno okresu, zmizí jen odkaz — údaj
 *     platí dál, jen už není kam jít;
 *   · v rozcestníku „Kam dál" odchází celá položka: rozcestník, který
 *     nikam nevede, je horší než o jednu položku kratší;
 *   · v drobečkách odejde ten stupeň a zbylé se přečíslují, jinak by
 *     posloupnost pozic měla díru a vyhledávač by ji zahodil celou.
 *
 * Živých stránek se to netýká: ty se generují znovu a podmínku mají
 * u sebe (maOkres ve stranka()).
 */
const _okresZije = new Map();
function okresniStrankaZije(soubor) {
  if (!_okresZije.has(soubor)) _okresZije.set(soubor, fs.existsSync(path.join(ROOT, soubor)));
  return _okresZije.get(soubor);
}
/* A TOTÉŽ PLATÍ PRO STRÁNKY DRUHŮ A ROZPOČTŮ.
   Zametalo se jen po okresních stránkách, jenže odejít může i stránka
   druhu: generate-region-pages ji smaže, když druh spadne pod čtyřicet
   nabídek (MIN_DRUH) — „přehled" o pěti řádcích přehled není. Živé stránky
   si pak odkaz samy nenabídnou (kamDal má jeSoubor), ale UKONČENÉ se
   nepřepisují, takže na nich odkaz zbyde viset.
   Změřeno 23. 12.: zahrad kleslo pod mez, stránka zmizela — a 334
   ukončených stránek na ni dál posílalo (ohlásil test-odkazy).
   Vzor je proto celá rodina přehledových stránek `pozemky-*.html`;
   kraje mezi ně patří též — kdyby někdy odešel kraj, platí totéž. */
export function migrujMrtvyOdkazOkresu(h) {
  const mrtve = new Set();
  for (const soubor of (h.match(/pozemky-[a-z0-9-]+\.html/g) || [])) {
    if (!okresniStrankaZije(soubor)) mrtve.add(soubor);
  }
  if (!mrtve.size) return h;
  for (const soubor of mrtve) {
    const vzor = soubor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    h = h.replace(new RegExp(`<li><a href="${vzor}">[^<]*</a>[^<]*</li>`, 'g'), '');
    h = h.replace(new RegExp(`<a href="${vzor}">([^<]*)</a>`, 'g'), '$1');
  }
  /* OSTRŮVEK S ROZCESTNÍKEM. Rozcestník „Kam dál" je na stránce DVAKRÁT:
     staticky pro vyhledávače a ještě jednou jako data v
     `#pz-kamdal-data`, ze kterých ho js/pozemek.js vykreslí pro
     člověka. Uklidit jen tu první podobu znamená, že čtenář uvidí
     dlaždici vedoucí na 404, zatímco ve zdroji stránky je čisto —
     a přesně to našla zkouška test-kam-dal („statická [kraj] vs
     ostrůvek [okres, kraj]"). */
  h = h.replace(/(<script type="application\/json" id="pz-kamdal-data">)([\s\S]*?)(<\/script>)/,
    (cele, zac, telo, kon) => {
      if (telo.indexOf('pozemky-') < 0) return cele;
      let pole;
      try { pole = JSON.parse(telo); } catch (e) { return cele; }
      if (!Array.isArray(pole)) return cele;
      const zbytek = pole.filter((x) => {
        const m = String((x && x.u) || '').match(/^pozemky-[a-z0-9-]+\.html$/);
        return !m || okresniStrankaZije(m[0]);
      });
      return zbytek.length === pole.length ? cele : zac + JSON.stringify(zbytek) + kon;
    });
  /* Drobečky jsou JSON, ne značkování — a tak se s nimi i zachází.
     Ruční zásah vzorem by z nich při prvním nečekaném tvaru udělal
     neplatný JSON, kterého by si nikdo nevšiml: stroje mlčí. */
  return h.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (cele, telo) => {
    if (telo.indexOf('pozemky-okres-') < 0) return cele;
    let j;
    try { j = JSON.parse(telo); } catch (e) { return cele; }
    let zmena = false;
    for (const o of (Array.isArray(j) ? j : [j])) {
      if (!o || o['@type'] !== 'BreadcrumbList' || !Array.isArray(o.itemListElement)) continue;
      const puvodne = o.itemListElement.length;
      o.itemListElement = o.itemListElement.filter((x) => {
        const m = String((x && x.item) || '').match(/pozemky-okres-[a-z0-9-]+\.html$/);
        return !m || okresniStrankaZije(m[0]);
      });
      if (o.itemListElement.length === puvodne) continue;
      o.itemListElement.forEach((x, i) => { x.position = i + 1; });
      zmena = true;
    }
    return zmena ? `<script type="application/ld+json">${JSON.stringify(j)}</script>` : cele;
  });
}

/** Položky seznamu „Podobné pozemky" — jedno místo pro obě cesty:
 *  pro stránku, která se ukončuje teď, i pro migraci, která seznam
 *  přepisuje při každém sestavení. Dvě kopie by se rozešly. */
export function odkazyPodobnych(podobne) {
  return (podobne || []).map(({ soubor, d }) =>
    `<li><a href="${esc(soubor)}">${esc(d.place)}${d.area ? ' — ' + fmt(d.area) + '\u00a0m²' : ''}</a></li>`).join('');
}

export function ukoncenaStranka(obsah, den, podobne) {
  let h = obsah;

  h = migrujPopisBezReklamy(h);

  // 1) Vyhledávačům: neindexovat, ale odkazy sledovat.
  if (/<meta name="robots"/.test(h)) {
    h = h.replace(/(<meta name="robots" content=")[^"]*(">)/, '$1noindex,follow$2');
  } else {
    h = h.replace(/(<\/title>)/, '$1\n  <meta name="robots" content="noindex,follow">');
  }

  h = migrujRezDat(migrujLeaflet(h));

  // 2) Datum do stránky, ať se podle něj dá po čase smazat bez evidence.
  if (!/window\.PK_UKONCENO=/.test(h)) {
    h = h.replace(/(<script>window\.PK_POZEMEK=)/,
      `<script>window.PK_UKONCENO=${JSON.stringify(den)};</scr` + `ipt>\n$1`);
  }

  // 3) Pruh na začátek obsahu + podobné pozemky v témže okrese.
  const odkazy = odkazyPodobnych(podobne);
  /* DATUM PRO LIDI, ne pro stroje. „2026-10-04" je zápis pro ukládání;
     na stránce má stát „4. 10. 2026". Web to pravidlo drží i jinde
     (zdrojText v js/pozemek.js), tak ať se tady nerozchází. */
  const cesky = (() => {
    const [r, m, d] = String(den).split('-');
    return `${Number(d)}. ${Number(m)}. ${r}`;
  })();
  const pruh = `<div class="pz-konec" role="status">`
    + `<b>Tato nabídka už není aktuální.</b> `
    + `<span>Zmizela ze zdroje ${esc(cesky)}. Stránku necháváme dostupnou, `
    + `aby uložené odkazy vedly někam, ale pozemek už takhle koupit nejde.</span>`
    + (odkazy ? `<p>Podobné pozemky ve stejném okrese:</p><ul>${odkazy}</ul>` : '')
    + `<p><a href="index.html#mapa">Zpět na mapu všech nabídek</a></p>`
    + `</div>`;
  if (!/class="pz-konec/.test(h)) {
    h = h.replace(/(<div id="pz-detail">)/, `$1${pruh}`);
  }

  return migrujUkoncenoShrnuti(migrujUkoncenaData(h, den));
}

/* KAM DÁL ZE STRÁNKY POZEMKU.
 *
 * Naměřeno na hotové stránce v prohlížeči: z vykresleného detailu
 * nevedl ANI JEDEN odkaz na okres, kraj ani druh pozemku. Okresní odkaz
 * ve stránce byl — ale jen ve statické části, kterou js/pozemek.js při
 * načtení přepíše celou, takže ho viděl pouze vyhledávač. Kdo přišel
 * z vyhledávače na jednu parcelu (a to je u 1 941 stránek ta hlavní
 * cesta dovnitř), měl na výběr mapu, obec v mapě a čtyři srovnatelné
 * pozemky. „Všechny pozemky v okrese" si musel najít sám.
 *
 * Odkazuje se JEN NA STRÁNKY, KTERÉ OPRAVDU EXISTUJÍ: okresní vzniká od
 * tří nabídek, krajská od patnácti, druhová od čtyřiceti a rozpočtová
 * taky od čtyřiceti — a všechny se každé sestavení smažou a vyrobí
 * znovu. Proto se tu nespoléhá na tabulku, ale na fs.existsSync:
 * generátor regionů běží před tímhle krokem (scripts/oprav.mjs).
 *
 * POČTY NABÍDEK TU SCHVÁLNĚ NEJSOU. Spočítat „35 nabídek v okrese" by
 * znamenalo druhé místo, které tohle číslo počítá — a okresní stránka
 * si ho počítá po svém (bez proběhlých dražeb). Dvě čísla o téže věci
 * se jednou rozejdou; podtitulek proto říká, co tam je, ne kolik.
 */
function jeSoubor(f) { return !!f && fs.existsSync(path.join(ROOT, f)); }
function velkePrvni(s) { return String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1); }

export function kamDal(d) {
  const ven = [];
  const ok = d.okres ? META.okresFile(d.okres) : '';
  if (jeSoubor(ok)) ven.push({ t: `Okres ${d.okres}`, u: ok, p: 'všechny pozemky v okrese' });

  const kraj = (CENY && CENY.OKRES_KRAJ) ? CENY.OKRES_KRAJ[d.okres] : null;
  const kf = kraj ? META.krajFile(kraj) : '';
  if (kraj && jeSoubor(kf)) {
    ven.push({ t: (META.KRAJ_META[kraj] || {}).disp || `${kraj} kraj`, u: kf, p: 'přehled celého kraje' });
  }

  const skupina = (CENY && CENY.druhGroup) ? CENY.druhGroup(d.druh) : '';
  const df = META.druhFile(skupina);
  const dm = META.DRUH_STRANKY.find((x) => x.soubor === df);
  /* A JEN U POZEMKU. Druhové stránky jsou stránky DRUHŮ POZEMKU
     („Stavební pozemky", „Orná půda"); u nepozemkové nabídky by to
     slibovalo „týž druh pozemku" u něčeho, co pozemek není — a vedlo na
     výpis, kde ta nabídka vůbec není. Naměřeno 5. 11.: stránka
     v Benešově nabízela „Stavební pozemky — týž druh pozemku po celé
     ČR" u nabídky vedené jako jiná nemovitost. */
  if (dm && jeSoubor(df) && KATEGORIE.jePozemkova(KATEGORIE.klic(d.kat))) {
    ven.push({ t: velkePrvni(dm.nom), u: df, p: 'týž druh pozemku po celé ČR' });
  }

  /* Rozpočet jen u prodeje. U dražby je cena vyvolávací, takže „pozemky
     do 500 tisíc" by slibovalo cenovou hladinu, kterou tahle nabídka
     nemá — vydražit se může za trojnásobek. */
  if (d.type === 'sale' && d.price > 0) {
    const r = META.ROZPOCTY.find((x) => d.price <= x.strop);
    if (r && jeSoubor(r.soubor)) {
      ven.push({ t: `Pozemky do ${r.kratce}`, u: r.soubor, p: 'podobná cenová hladina' });
    }
  }
  return ven;
}

/* VLOŽENÝ STYL BEZ KOMENTÁŘŮ.
 *
 * Stránka pozemku si nese vlastní <style> přímo v HTML, protože se
 * otevírá z výsledků hledání a nemá se čekat na druhý soubor. Předloha
 * pozemek.html je ale ZDROJ: komentáře v ní jsou to, podle čeho se styl
 * upravuje, a do stránek nepatří. Naměřeno 37,9 kB na stránku, z toho
 * 16,5 kB komentářů — napříč 2 071 stránkami 33 MB, a 7,2 kB přes drát
 * při každém otevření inzerátu.
 *
 * Čistí se TADY, při zápisu stránky, ne až v minifikaci: stránky
 * pozemků pouští i zkoušky (scripts/test-ukonceno.mjs staví zkušební
 * osiřelou stránku a generátor spustí), a kdyby úklid visel na pozdějším
 * kroku, nechaly by po sobě strom, který se neshoduje se sestavením.
 * Takhle platí, že co generátor zapíše, je hotové.
 *
 * Mění to jen komentáře, mezery a středník před závorkou — nic z toho
 * v CSS nic neznamená. Hlídá scripts/test-vlozeny-styl.mjs porovnáním
 * s předlohou znak po znaku.
 */
/* Nahradí CELÝ prvek, který začíná danou značkou — od ní až po její
   vlastní zavírací značku, spočítanou podle úrovní vnoření. Regulární
   výraz to neumí: nenasytný skončí u prvního `</div>`, hladový
   u posledního na stránce. */
/* PŘEBYTEČNÁ ZAVÍRACÍ ZNAČKA NA UŽ UKONČENÝCH STRÁNKÁCH.
 *
 * Statický blok se dřív vkládal nenasytným vzorem, který se zastavil na
 * prvním `</div>`, takže v HTML zůstala zavírací značka navíc (viz
 * nahradPrvek výš). Nově generované stránky už ji nemají, jenže ukončené
 * se znovu negenerují — ty chodí jen touhle cestou. Bez tohohle kroku by
 * si 221 stránek neplatné HTML neslo až do smazání.
 *
 * Opravuje se PŘESNÝ otisk té vady, ne „nějaký div navíc": `</article>`
 * uzavře statický výpis, první `</div>` prvek #pz-detail a druhý je ten
 * přebytečný. Ověřeno na všech 221: vzor je na stránce právě jednou
 * a po jeho opravě vyjdou úrovně na nulu u všech do jedné.
 */
function migrujPrebytecnyDiv(html) {
  const VZOR = '</article></div></div>';
  if (html.split(VZOR).length - 1 !== 1) return html;   // jiný tvar — nesaháme
  return html.replace(VZOR, '</article></div>');
}

function nahradPrvek(html, zacatek, cim) {
  const od = html.indexOf(zacatek);
  if (od < 0) return html;
  const znacka = /<div\b|<\/div>/g;
  znacka.lastIndex = od;
  let hloubka = 0, m;
  while ((m = znacka.exec(html)) !== null) {
    hloubka += m[0] === '</div>' ? -1 : 1;
    if (hloubka === 0) return html.slice(0, od) + cim + html.slice(m.index + m[0].length);
  }
  /* Nevyvážené HTML: radši se nesáhne na nic, než aby se uřízl zbytek
     stránky. Pozná se to na první zkoušce — stránka zůstane s hláškou
     „Načítám pozemek…". */
  return html;
}

/* OČIŠTĚNÝ STYL SE POČÍTÁ JEDNOU, NE DVA TISÍCEKRÁT (25. 12.).
   Všech 2 100 stránek pozemků vznikne z téže předlohy, takže ten
   vložený <style> je pořád tentýž řetězec — a minifikátor ho čistil
   znovu pro každou z nich. V profilu kroku to byla nejdražší položka
   vůbec: 6,3 s z 37. Paměť síť nic nestojí (jeden klíč na předlohu)
   a výsledek je totožný — ocisti() je čistá funkce řetězce. */
const cacheStylu = new Map();
function bezKomentaruVeStylu(html) {
  return html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,
    (cele, zacatek, telo, konec) => {
      let c = cacheStylu.get(telo);
      if (c === undefined) { c = ocistiCss(telo); cacheStylu.set(telo, c); }
      return zacatek + c + konec;
    });
}

/* NEPSAT, CO SE NEZMĚNILO. Data se obnovují čtyřikrát denně a většina
   stránek vyjde bajt na bajt stejně jako minule; přesto se všechny
   přepisovaly (5,6 s z 37 v profilu). Čtení je levnější než zápis,
   a navíc se tím nemění čas souboru u stránek, které zůstaly stejné. */
function zapisPokudJine(cesta, obsah) {
  try { if (fs.readFileSync(cesta, 'utf8') === obsah) return false; } catch (e) { /* není — napíše se */ }
  fs.writeFileSync(cesta, obsah);
  return true;
}


export function stranka(sablona, d, soubor = souborPro(d)) {
  const { titul, nadpis, popis, cena, zaM2, vym, druh } = textyPro(d);
  /* Adresa bez koncovky: server s cleanUrls by ji jinak presmeroval. */
  const url = `${WEB}/${proVyhledavac(soubor)}`;
  const og = `${WEB}/assets/og/okres-${slug(d.okres)}.png`;
  let h = sablona;

  // Hlava: každý pozemek má vlastní titulek, popis, adresu i náhled.
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(titul)} | Parcelka</title>`);
  h = h.replace(/(<meta name="description" content=")[^"]*(">)/, `$1${esc(popis)}$2`);
  h = h.replace(/(<link rel="canonical" href=")[^"]*(">)/, `$1${esc(url)}$2`);
  /* VZOR POZEMEK.HTML SE NEINDEXUJE, TAHLE STRÁNKA ANO.
     Vzor je prázdná skořápka: bez `?p=` v adrese je na ní jediná věta
     „Načítám pozemek…". Přitom měl `robots: index,follow`, takže web
     vyhledávačům nabízel k zaindexování stránku bez obsahu — a zároveň
     na ni z každé z 1 943 stránek pozemků míří odkaz „Otevřít na mapě".
     Vzor je proto nově `noindex,follow` (odkazy ven se sledovat mají)
     a tady se to pro hotovou stránku otočí zpátky: ty obsah mají a jsou
     to právě ony, co má vyhledávač v indexu mít.
     Hlídá to scripts/test-vyhledavac.mjs — a to z obou stran,
     protože obrátit tuhle dvojici naruby by potichu odindexovalo
     celý web. */
  if (/<meta name="robots"/.test(h)) {
    h = h.replace(/(<meta name="robots" content=")[^"]*(">)/, '$1index,follow$2');
  } else {
    h = h.replace(/(<\/title>)/, '$1\n  <meta name="robots" content="index,follow">');
  }
  h = h.replace(/(<meta property="og:type" content=")[^"]*(">)/, '$1article$2');
  h = h.replace(/(<meta property="og:title" content=")[^"]*(">)/, `$1${esc(titul)}$2`);
  h = h.replace(/(<meta property="og:description" content=")[^"]*(">)/, `$1${esc(popis)}$2`);
  h = h.replace(/(<meta property="og:image" content=")[^"]*(">)/, `$1${esc(og)}$2`);
  h = h.replace(/(<meta name="twitter:title" content=")[^"]*(">)/, `$1${esc(titul)}$2`);
  h = h.replace(/(<meta name="twitter:description" content=")[^"]*(">)/, `$1${esc(popis)}$2`);
  h = h.replace(/(<meta name="twitter:image" content=")[^"]*(">)/, `$1${esc(og)}$2`);
  if (!/<meta property="og:url"/.test(h)) {
    h = h.replace(/(<meta property="og:type"[^>]*>)/, `$1\n  <meta property="og:url" content="${esc(url)}">`);
  } else {
    h = h.replace(/(<meta property="og:url" content=")[^"]*(">)/, `$1${esc(url)}$2`);
  }

  // Strojově čitelný popis místa — kvůli vyhledávačům.
  /* jsonVeStrance, ne JSON.stringify: obsah <script> je surový text a končí
     prvním koncem skriptu, i kdyby stál uvnitř řetězce v JSONu. Názvy obcí
     sem přitom přicházejí z cizích webů. Viz scripts/json-do-stranky.mjs. */
  /* DROBEČKY. Stránky krajů a okresů je mají, stránky pozemků ne — a to je
     1 993 z 2 113 stránek webu, navíc ty nejhlubší. Vyhledávač pak
     ve výsledku ukáže holou adresu místo cesty „Pozemky › Okres Benešov ›
     …", takže z výsledku není poznat, kam vlastně vede.
     Cesta musí být SKUTEČNÁ, ne vymyšlená: okresní stránka vzniká jen tam,
     kde je dost nabídek, takže se ověřuje, že soubor opravdu existuje —
     generátor regionů běží před tímhle krokem (viz scripts/oprav.mjs).
     Když okresní stránka není, drobečky končí u rozcestníku. */
  const okresSoubor = `pozemky-okres-${slug(d.okres)}.html`;
  const maOkres = !!d.okres && fs.existsSync(path.join(ROOT, okresSoubor));
  const drobecky = [
    { '@type': 'ListItem', position: 1, name: 'Pozemky', item: `${WEB}/` },
    { '@type': 'ListItem', position: 2, name: 'Pozemky podle okresů', item: `${WEB}/pozemky-podle-okresu.html` },
  ];
  /* KRAJ DO CESTY. Hierarchie webu je Pozemky › kraj › okres › pozemek,
     ale drobečky krajský stupeň přeskakovaly — ve výsledku vyhledávače
     tedy z cesty nebylo poznat, ve které části země pozemek leží.
     Přidá se jen tam, kde krajská stránka opravdu vznikla (mez patnácti
     nabídek), aby cesta nevedla na nic. */
  const krajNazev = (CENY && CENY.OKRES_KRAJ) ? CENY.OKRES_KRAJ[d.okres] : null;
  const krajSoubor = krajNazev ? META.krajFile(krajNazev) : '';
  if (krajNazev && krajSoubor && fs.existsSync(path.join(ROOT, krajSoubor))) {
    drobecky.push({ '@type': 'ListItem', position: drobecky.length + 1,
      name: (META.KRAJ_META[krajNazev] || {}).disp || `${krajNazev} kraj`,
      item: `${WEB}/${krajSoubor}` });
  }
  if (maOkres) {
    drobecky.push({ '@type': 'ListItem', position: drobecky.length + 1, name: `Okres ${d.okres}`, item: `${WEB}/${okresSoubor}` });
  }
  drobecky.push({ '@type': 'ListItem', position: drobecky.length + 1, name: titul, item: url });

  /* CENA I PRO STROJE. Stránka cenu vypisuje, ale ve strukturovaných
     datech nebyla ani na jedné z 1 941 živých stránek — byl tam jen
     Place a drobečky. Vyhledávač tedy o ceně, měně ani o tom, jestli
     nabídka ještě platí, nevěděl nic.

     POCTIVÁ VÝHRADA: pro pozemky nemá Google vyhrazený bohatý výsledek,
     takže se nedá slíbit, že se cena ve výsledcích ukáže. Značkování je
     ale správné a stojí ~200 bajtů na stránku.

     PROČ Offer A NE Product: Product je zboží s názvem a výrobcem,
     pozemek není. Offer visí přímo na místě (Place.makesOffer), což je
     přesně to, co se tu tvrdí: tohle místo se nabízí za tolik.

     DRAŽBA SE NEVYDÁVÁ ZA PRODEJ. U dražby a exekuce je cena vyvolávací,
     ne požadovaná — kdyby se označila jako běžná nabídka, byl by web
     ve výsledcích nejlevnější na trhu a lhal by. Dostane proto jen
     odhad ceny (PriceSpecification) bez příslibu, že se za to prodá.

     CENA ZA PODÍL NENÍ CENA ZA POZEMEK. U spoluvlastnického podílu se
     platí za zlomek, ale výměra je celé parcely; nabídka se proto
     popíše jako podíl rovnou v názvu, ne jen číslem. */
  /* VÝHRADY SE SČÍTAJÍ, NEPŘEPISUJÍ SE. První verze je skládala přes
     Object.assign, každou jako vlastní „description" — takže u dražby,
     která je ZÁROVEŇ spoluvlastnický podíl, druhá poznámka tu první
     přepsala a ze stránky zmizelo, že jde o vyvolávací cenu. Takových
     je v datech většina dražeb. Našla to zkouška teprve ve chvíli, kdy
     přestala být slepá. */
  const jeProdej = d.type === 'sale';
  const vyhrady = [];
  if (!jeProdej) vyhrady.push('Vyvolávací cena ve veřejné dražbě, ne cena požadovaná prodávajícím.');
  /* Výhrada u ceny ve strukturovaných datech. I tady platí, že výměra
     znamená u podílů dvě různé věci — a vyhledávač si tu větu opisuje
     do výsledku, takže nepravda z ní vede dál než ze stránky samé. */
  if (d.podil) {
    vyhrady.push(d.vymera_podilu
      ? 'Cena je za spoluvlastnický podíl; uvedená výměra je ta podílová, celá parcela je větší.'
      : 'Cena je za spoluvlastnický podíl; uvedená výměra patří celé parcele.');
  }
  const nabidka = d.price > 0 ? Object.assign(
    {
      '@type': 'Offer', price: d.price, priceCurrency: 'CZK', url,
      itemOffered: { '@type': 'Place', name: titul },
    },
    /* AVAILABILITY JEN U PRODEJE, A JE TO ZÁMĚR. U dražby by „InStock"
       byla nepravda: pozemek si nekoupíte, musíte přihodit v termínu.
       Schema.org nemá hodnotu, která by dražbu popsala poctivě, a tak
       se raději neuvádí nic. (Psáno proto, že to vypadá jako
       opomenutí — sám jsem to tak napoprvé přečetl.) */
    jeProdej ? { availability: 'https://schema.org/InStock' } : {},
    /* DO KDY NABÍDKA PLATÍ. U dražby je to termín, a ten známe —
       stojí v `extra` a čte ho tentýž modul jako odpočet ve výpisu
       (js/terminy.js, auctionYMD). Bez něj zůstávala nabídka strojově
       platná navždy, i když dražba dávno proběhla. Změřeno 14. 10.:
       86 živých stránek s cenou a bez jediného údaje o platnosti. */
    (!jeProdej && terminISO(d.extra) ? { validThrough: terminISO(d.extra) } : {}),
    vyhrady.length ? { description: vyhrady.join(' ') } : {}
  ) : null;

  const misto = {
    '@context': 'https://schema.org', '@type': 'Place', name: titul, description: popis, url,
    address: { '@type': 'PostalAddress', addressLocality: d.place, addressRegion: d.okres, addressCountry: 'CZ' },
    geo: { '@type': 'GeoCoordinates', latitude: d.lat, longitude: d.lng },
  };
  /* Výměra strojově čitelně. Na stránce stojí „6 336 m²", ale jako text;
     QuantitativeValue z ní dělá číslo s jednotkou (MTK = metr čtvereční
     podle UN/CEFACT, což schema.org používá). */
  if (d.area > 0) {
    misto.additionalProperty = { '@type': 'QuantitativeValue', name: 'Výměra',
      value: d.area, unitCode: 'MTK' };
  }
  if (nabidka) misto.makesOffer = nabidka;

  const ld = jsonVeStrance([
    misto,
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: drobecky },
  ]);

  /* Obsah pro toho, kdo JavaScript nespustí (roboti vyhledávačů, náhledy
     v chatech). Skript ho po načtení nahradí plným detailem — proto to
     nesmí být prázdná skořápka ani přesměrování: za doorway stránky bez
     obsahu Google trestá, a po právu. */
  /* Text se skládá JEDNOU, v js/okruh.js: vepisuje se staticky do
     stránky (i pro vyhledávače a pro toho, kdo nemá JavaScript) a tentýž
     ho pak vypisuje js/pozemek.js z přiloženého kousku JSONu. Dvě
     skládání téhož textu by se rozešla. */
  const vzdalenosti = OKRUH.popisVzdalenosti(d);
  const vObec = vObciOdkaz(d);
  const blok = blokPro(d);
  const srov = srovnaniPro(d);
  const kamDalSem = kamDal(d);
  const popisInzerenta = bezReklamy(POPISY[klicNabidky(d)] || '', POCTY_VET) || undefined;
  /* NADPIS JE „CO", POD NÍM ŘÁDEK „KDE" — a musí to tak být i tady,
     ve statické podobě stránky. Titulek vzniká jako „Ostatní plocha
     6 336 m² — Benešov, okres Benešov"; js/pozemek.js ho od 26. 10.
     dělí na pomlčce (nadpis = co se prodává, tišší řádek = kde), jak
     to mají reality.idnes i Sreality. Kdyby se tu dělit nezačalo,
     viděl by robot a člověk bez JavaScriptu jiný nadpis než ostatní —
     přesně to chytla scripts/test-hlavicka-pozemku.mjs.
     <title> zůstává CELÝ: vyhledávač místo potřebuje. */
  /* STATICKÝ NADPIS SE DĚLÍ Z `nadpis`, NE Z `titul`. Oba texty jsou
     o téže nabídce, ale mají jiná omezení: titulek musí do 65 znaků
     i se jménem webu, a sloveso v něm proto ustupuje dřív než okres.
     Kdyby se statický nadpis dělil z něj, viděl by vyhledávač „Ostatní
     plocha 6 336 m²" a člověk ve vykreslené stránce „Prodej ostatní
     plochy 6 336 m²" — jedna stránka, dva nadpisy. Ostrůvek
     #pz-titul-data nese tentýž `nadpis`, takže servírovaná i vykreslená
     podoba jsou doslova totéž; hlídá to scripts/test-hlavicka-pozemku.mjs. */
  const tiPomlcka = nadpis.indexOf(' — ');
  const titulCo = tiPomlcka < 0 ? nadpis : nadpis.slice(0, tiPomlcka);
  const titulKde = tiPomlcka < 0 ? '' : nadpis.slice(tiPomlcka + 3);
  /* LETECKÝ NÁHLED UŽ V SERVÍROVANÉ PODOBĚ.
     Dosud ho stránka dostala až z JS, takže ho neviděl vyhledávač,
     neviděl ho nikdo bez JavaScriptu — a hlavně: #pz-detail byl při
     prvním vykreslení o těch 400 px nižší, než jaký bude, takže se
     všechno pod ním při výměně posunulo. Naměřeno 28. 10. na monitoru:
     1 007 px → 2 316 px, CLS 0,1228. Tohle je první ze dvou kusů, které
     se dají předsadit (druhý je místo pro mapu); zbytek je text, jehož
     výšku generátor dopředu nezná.
     Skládá to týž js/snimek.js, jakým ho kreslí prohlížeč, se stejnými
     rozměry — proto se při výměně nehne ani o pixel.
     ODZNAK TYPU SE TU NEKRESLÍ schválně: v js/pozemek.js má jiná slova
     („Obecní záměr" proti „Od obce") a dvě tabulky popisků v jednom
     repozitáři se rozejdou. Údaj se neztrácí, stojí o řádek níž
     v „· Na prodej". Na rozvržení odznak vliv nemá, leží přes snímek. */
  const nahled = (typeof d.lat === 'number' && typeof d.lng === 'number')
    ? `<div class="pz-media">`
      + SNIMEK.html(d, { sirka: 384, vyska: 256, barva: BARVY_TYPU[d.type] || BARVY_TYPU.sale, id: 'hero' })
      + `<span class="opp-mgrad"></span>`
      + SNIMEK.popis(d, KATEGORIE)
      + `</div>`
    : '';

  const krajGrafu = (CENY && CENY.OKRES_KRAJ) ? CENY.OKRES_KRAJ[d.okres] : null;
  const staticky =
    `<article class="pz-staticky">`
    + nahled
    + `<h1>${esc(titulCo)}</h1>`
    + (titulKde ? `<p class="pz-staticky-kde">${esc(titulKde)}</p>` : '')
    + `<p><b>${esc(cena)}</b>${esc(zaM2)}${vym ? ' · ' + esc(vym) : ''} · ${esc(TYP[d.type] || d.type)}</p>`
    + `<dl>`
    /* NÁLEPKA PODLE KATEGORIE. Naměřeno 5. 11. na ostrých datech: u 30
       nabídek stálo na stránce „Druh pozemku: Jiná nemovitost" — tedy
       nálepka, která si s hodnotou odporuje v jednom řádku. Druh
       pozemku je u budovy nanejvýš druh parcely POD ní, takže se tak
       nesmí jmenovat. Rozhodnutí je v js/kategorie.js, ne tady. */
    + `<dt>${KATEGORIE.jePozemkova(KATEGORIE.klic(d.kat)) ? 'Druh pozemku' : 'Typ nemovitosti'}</dt><dd>${esc(druh)}</dd>`
    + (vym ? `<dt>Výměra</dt><dd>${esc(vym)}</dd>` : '')
    + `<dt>Obec</dt><dd>${esc(d.place)}</dd>`
    /* ODKAZ JEN TAM, KDE STRÁNKA JE. `maOkres` o kus výš se tou
       otázkou zabývá kvůli drobečkům — tenhle řádek si ji nepoložil
       a odkazoval vždycky. Okresní stránka přitom vzniká až od tří
       nabídek (MIN_OKRES v generate-region-pages.mjs), takže okres,
       kterému nabídky klesnou na dvě, nechá za sebou mrtvé odkazy na
       všech svých stránkách pozemků.
       NAŠLO SE TO SAMO A DATEM: 28. 10. ráno vypršel termín jedné
       dražbě na Mostecku, okres spadl ze tří nabídek na dvě, jeho
       stránka při sestavení zanikla — a osm stránek pozemků na ni
       pořád odkazovalo. Ohlásil to test-vnitrni-odkazy. */
    + `<dt>Okres</dt><dd>${maOkres ? `<a href="${okresSoubor}">${esc(d.okres)}</a>` : esc(d.okres)}</dd>`
    + (d.parcel && d.parcel !== '—' ? `<dt>Parcela</dt><dd>č. ${esc(d.parcel)}</dd>` : '')
    /* PODÍL PATŘÍ I DO STATICKÉHO VÝPISU. Tělo stránky ho hlásí
       (js/pozemek.js: „inzerát mluví o spoluvlastnickém podílu"), ale
       v tom, co vidí vyhledávač a kdo nemá JavaScript, nestálo nic.
       DVĚ RŮZNÉ VĚTY, NE JEDNA. Dřív tu všem podílům stálo „cena je za
       podíl, výměra za celou parcelu" — a to u většiny z nich není
       pravda. Robot umí z textu inzerátu dokázat, že uložená výměra je
       už ta podílová (příznak `vymera_podilu`, viz
       scripts/parcely-z-textu.mjs), a v datech ho má 400 z 507 podílů.
       U těch 400 výměra odpovídá tomu, co kupující dostane — a tvrdit
       opak znamená poslat člověka přepočítávat číslo, které je správné.
       Příklad z dat: Žeraviny, LV 308 m², podíl 1/12, parcela 3 698 m²
       — 3 698 ÷ 12 = 308, tedy uložená výměra JE ta podílová. */
    + (d.podil ? `<dt>Vlastnictví</dt><dd>spoluvlastnický podíl${d.zlomek ? ' ' + esc(d.zlomek) : ''} — `
      + (d.vymera_podilu
        ? 'výměra je ta podílová, celá parcela je větší'
        : 'cena je za podíl, výměra za celou parcelu')
      + `</dd>` : '')
    + (d.extra ? `<dt>Stav / zdroj</dt><dd>${esc(lidskeDatum(d.extra))}</dd>` : '')
    /* JAK DALEKO JE TO DO MĚSTA. U pozemku na vsi je to první otázka
       a z názvu obce se nepozná — „Lovečkovice" samy o sobě neřeknou
       nic. Je to vzdušná čára, tak se to i píše. */
    + (vzdalenosti ? `<dt>Vzdušnou čarou</dt><dd>${esc(vzdalenosti)}</dd>` : '')
    + `</dl>`
    + `<p><a href="pozemek.html?p=${encodeURIComponent(pkey(d))}&amp;ll=${d.lat},${d.lng}&amp;v=${d.area || 0}&amp;c=${d.price || 0}">Otevřít na mapě</a></p>`
    /* POPIS OD INZERENTA DO STATICKÉ ČÁSTI. Změřeno 14. 10. v prohlížeči
       s vypnutým JavaScriptem: ze stránky pozemku zbylo 699 znaků
       z 3 101, tedy 23 %. Statický článek tu byl, ale nejdelší a jediný
       nezaměnitelný kus textu v něm chyběl — popis od inzerenta, který
       ležel jen v datovém ostrůvku pro skript. Pro vyhledávač je to
       přitom to jediné, čím se tahle stránka liší od dvou tisíc
       ostatních.
       Text je cizí, takže prochází esc() — holá lomená závorka ani
       uvozovka z inzerátu se do stránky nedostane. Ostrůvek se u živých
       stránek ruší, aby týž text nebyl v dokumentu dvakrát; archiv si
       ho drží dál a js/pozemek.js umí obojí. */
    + (popisInzerenta && String(popisInzerenta).trim().length >= 60
      ? `<h2>${esc(KATEGORIE.nadpisPopisu(d))}</h2><p id="pz-popis-text">${esc(String(popisInzerenta).trim())}</p>`
      : '')
    + (vObec ? `<p><a href="${esc(vObec.url)}">${esc(vObec.text)}</a></p>` : '')
    + (blok ? `<p>${esc(blok.text)}</p>` : '')
    /* SROVNÁNÍ I DO STATICKÉ ČÁSTI. Je to jediná část stránky, kterou
       nejde opsat odjinud, a zároveň proveže 2 053 stránek pozemků
       navzájem — dosud vedl z každé z nich jediný odkaz jinam (do
       okresu). Pro vyhledávač je to cesta dovnitř webu, pro člověka
       bez JavaScriptu plnohodnotný obsah. */
    + (srov ? `<h2>${srov.p ? 'Srovnatelné spoluvlastnické podíly v okolí'
      : 'Srovnatelné pozemky v okolí'}</h2><p>${esc(srov.v)}`
      /* Totéž u srovnání: „výměra je celá parcela" platí jen pro část
         podílů, a tady se navíc srovnávají nabídky z obou skupin, takže
         jedna věta za všechny by lhala vždycky aspoň polovině. Cena za
         metr je u obou skupin spočítaná tak, aby to byl metr, který
         kupující dostane (vymeraVCene v js/ceny.js) — a to je to, co
         o ní jde říct pravdivě. */
      + (srov.p ? ' Ceny jsou za metr, který kupujícímu připadne — u podílu to není celá parcela.' : '')
      + `</p><ul>`
      + srov.r.map((x) => `<li>${fmt(x.m)} Kč/m² — `
        + (x.ja ? `<b>tenhle pozemek</b>` : `<a href="${esc(x.s)}">${esc(x.o)}</a>`)
        + `, ${fmt(x.vym)} m²${x.km ? ', ' + x.km + ' km' : ''}</li>`).join('')
      + `</ul>` : '')
    /* Rozcestník i do statické části: pro vyhledávač je to cesta výš
       (okres, kraj, druh, rozpočet), pro člověka bez JavaScriptu táž
       čtyři místa jako v plném detailu. Skládá se z TÉŽE tabulky, kterou
       dostane prohlížeč v ostrůvku — dvě různé nabídky odkazů na jedné
       stránce by si odporovaly. */
    /* KŘIVKA VÝVOJE CENY I NA VYŘAZENÉ STRÁNCE.
       Naměřeno 29. 10. na vzorku 140 stránek pozemků: ze 116 živých
       nabídek mělo graf 114, kdežto ze 24 VYŘAZENÝCH ani jedna. Důvod
       nebyl v datech — vyřazená stránka si js/min/graf-cen.js stahuje
       stejně jako živá — ale v tom, že detail staví js/pozemek.js
       a vyřazená stránka ho nestaví: má statický článek odsud. Chybělo
       tedy jen místo, kam graf nakreslit.
       Pozemek nikam nezmizel a hladina cen v jeho okolí platí dál, tak
       ať ji ta stránka ukáže. Zápis je týž jako v pzVyvojHtml
       (js/pozemek.js), včetně záloh kraj → celá ČR; třídu „nakresleno"
       si od 29. 10. nasazuje kreslič sám, takže to funguje i tady. */
    + (d.okres
      ? `<section class="pz-vyvoj" id="pz-vyvoj">`
        + `<h2 class="pz-sect-h">Vývoj ceny v okolí</h2>`
        + `<div class="pz-vyvoj-karta" data-graf-cen data-strucne data-uroven="okres"`
          + ` data-nazev="${esc(d.okres)}" data-kde="v okrese ${esc(d.okres)}"`
          /* SKUPINA (26. 12.): graf musí být o témže druhu nemovitosti,
             jaký je na stránce — viz vyberRadu() v js/graf-cen.js. */
          + ((CENY && CENY.skupinaNabidky) ? ` data-skupina="${esc(CENY.skupinaNabidky(d) || '')}"` : '')
          + ` data-zalohy="${esc((krajGrafu ? `kraj|${krajGrafu}|v kraji ${krajGrafu};` : '') + 'cr||v celé ČR')}"></div>`
        + `<p class="pz-vyvoj-dal"><a href="cena-pozemku.html">Ceny pozemků v celé ČR</a></p>`
        + `</section>`
      : '')
    + (kamDalSem.length
      ? `<h2>Kam dál</h2><ul>`
        + kamDalSem.map((x) => `<li><a href="${esc(x.u)}">${esc(x.t)}</a>`
          + (x.p ? ` — ${esc(x.p)}` : '') + `</li>`).join('')
        + `</ul>`
      : '')
    + `</article>`;
  /* CELÝ PRVEK, NE JEN PO PRVNÍ ZAVÍRACÍ ZNAČKU.
     Stál tu nenasytný vzor `<div id="pz-detail">[\s\S]*?<\/div>` —
     a ten se zastaví na PRVNÍM `</div>`, tedy uprostřed. V předloze je
     uvnitř ještě jeden div („Načítám pozemek…"), takže se nahradilo
     `<div id="pz-detail"><div class="pz-loading">…</div>` a původní
     zavírací značka prvku zůstala navíc: každá z 2 140 stránek pozemků
     měla o jeden `</div>` víc, než otevřela. Prohlížeč to odpouští —
     DOM vyšel správně, ověřeno — ale platné HTML to není a nástroj,
     který na rozdíl od prohlížeče neodpouští, si na tom vyláme zuby.
     Hranice prvku se proto najde počítáním úrovní. */
  h = nahradPrvek(h, '<div id="pz-detail">', `<div id="pz-detail">${staticky}</div>`);

  /* Předání skriptu: která nabídka to je, bez tahání z adresy.

     KOTVA SE HLEDÁ V OBOU PODOBÁCH CESTY. Stránky odkazují na očištěné
     kopie v js/min/, ale dřív než se očištění zavedlo tu stálo jen
     js/pozemek.js — a replace(), který nic nenajde, MLČÍ. Výsledek:
     ostrůvek s window.PK_POZEMEK i strukturovaná data zmizely ze všech
     1 988 stránek pozemků a generátor hlásil úspěch. Chytily to až
     test-ukonceno a test-stranky-pozemku; proto se tu teď navíc
     ověřuje, že se kotva opravdu našla. */
  const kotvaPozemek = /(<script src="js\/(?:min\/)?pozemek\.js)/;
  if (!kotvaPozemek.test(h)) {
    throw new Error(`${soubor}: nenašla se kotva <script src="js/pozemek.js"> `
      + '— ostrůvek s daty pozemku a strukturovaná data by ve stránce chyběly');
  }
  h = h.replace(kotvaPozemek,
    `<script type="application/ld+json">${ld}</scr` + `ipt>\n`
    /* „v" a „c" (výměra a cena) jsou tu kvůli pozemkům, které sdílejí
       klíč: bez nich by stránka toho druhého z dvojice nedokázala ve
       stažených datech najít sám sebe a vzala by prostě první nález. */
    /* „r" je ŘEZ DAT, ze kterého si stránka vezme sebe. Celá data mají
       638 kB (56,5 kB přes drát) a stránka z nich potřebuje dvě věci:
       sebe — a ta je v řezu svého okresu (8,6 kB průměrně, 1,6 kB přes
       drát) — a celostátní cenový model, který leží zvlášť
       v data/model.json (38,7 kB, 11,5 kB přes drát). Dohromady tedy
       místo 56,5 kB asi 13 kB, a surově 42 kB místo 638 kB, což je
       hlavně míň práce pro parser v telefonu.
       Cesta stojí tady, protože okres zná generátor; stránka by si ho
       z vlastního HTML musela luštit. */
    + `<script>window.PK_POZEMEK=${jsonVeStrance(Object.assign({ k: pkey(d), ll: [d.lat, d.lng], v: d.area || 0, c: d.price || 0, r: `data/okres/${slug(d.okres)}.json` },
      /* OTISK ADRESY INZERÁTU = TOTOŽNOST, KTERÁ SE NEHÝBE.
         Klíč `k` nese souřadnice na tři desetinná místa, takže stačí,
         aby geokodér vrátil o sto metrů jinak, a nabídka má jiný klíč,
         jiné jméno souboru — a sestavení ji nepozná. NAMĚŘENO 11. 11.:
         8. 11. se takhle „ukončilo" 8 490 stránek a 5 754 z nich má
         dnes mezi živými nabídkami dvojníka se STEJNOU obcí, okresem,
         cenou i výměrou. Neodešly tedy z trhu, jen si změnily klíč.
         Adresa inzerátu je naproti tomu jednoznačná: ze 3 992 nabídek
         ji má 3 556 (89 %) a 3 555 z nich je jedinečných. Ukládá se
         jako otisk (táž funkce jako v názvech souborů), aby stránka
         nepřibrala osmdesát bajtů na dlouhou adresu.
         Co adresu nemá, jsou nabídky státu (SPÚ, ÚZSVM) — u těch
         párování podle klíče zůstává. */
      (typeof d.url === 'string' && d.url ? { u: otisk(d.url) } : {}), historieCeny(d) ? { h: historieCeny(d) } : {}, parcelaZTextu(d) ? { pc: parcelaZTextu(d) } : {}, presnostVsechDruhu() ? { ch: presnostVsechDruhu() } : {}))};</scr` + `ipt>\n$1`);
  /* POPIS OD INZERENTA, vepsaný rovnou do stránky. Leží v samostatném
     souboru (data/popisy.json), protože do opportunities.json, který čte
     úvodní stránka, nepatří — přidal by k němu zhruba megabajt. Sem se
     dostane jen ten jediný, který k téhle stránce patří: pár set bajtů.
     Text přichází z cizího inzerátu, takže jde do stránky přes
     jsonVeStrance a vykresluje ho js/pozemek.js přes textContent — do
     HTML se nikdy nevkládá jako značky. */
  if (vzdalenosti) {
    h = h.replace(/(<\/body>)/,
      `<script type="application/json" id="pz-okoli-data">${jsonVeStrance(vzdalenosti)}</scr` + `ipt>\n$1`);
  }
  if (vObec) {
    h = h.replace(/(<\/body>)/,
      `<script type="application/json" id="pz-obec-data">${jsonVeStrance(vObec)}</scr` + `ipt>\n$1`);
  }
  if (blok) {
    h = h.replace(/(<\/body>)/,
      `<script type="application/json" id="pz-blok-data">${jsonVeStrance(blok)}</scr` + `ipt>\n$1`);
  }
  /* Hotový seznam, ne data k dopočítání: pořadí skládá jedno místo
     (scripts/srovnatelne.mjs) a prohlížeč ho jen vypisuje. Názvy obcí
     chodí z cizích inzerátů, proto přes jsonVeStrance a v prohlížeči
     přes esc(). */
  if (srov) {
    h = h.replace(/(<\/body>)/,
      `<script type="application/json" id="pz-srovnani-data">${jsonVeStrance(srov)}</scr` + `ipt>\n$1`);
  }
  /* Hotový seznam odkazů, ne data k dopočítání: které regionální stránky
     dnes existují, ví jen generátor (soubory se každé sestavení mažou
     a vyrábějí znovu). Prohlížeč by to z vlastního HTML nezjistil
     a odkazoval by do prázdna. */
  /* NADPIS SE SKLÁDÁ JEDNOU.
     Stránka existuje ve dvou podobách: servírované (statická, pro
     vyhledávače a pro toho, kdo nemá JavaScript) a vykreslené, kterou
     js/pozemek.js postaví na její místo. Nadpisy se rozcházely —
     servírovaný nesl „Trvalý travní porost 4 889 m² — Bystřice",
     vykreslený jen „Bystřice". To druhé je jméno obce a sdílí ho víc
     nabídek: 1 269 z 1 941 stránek (65 %) mělo po vykreslení nadpis
     shodný s nějakou jinou, osmnáct se jich jmenovalo „Slatina".
     A protože vyhledávač stránku vykresluje, počítá se ten horší.
     Titul sem jde hotový, i s rozlišením shodných titulků
     (ROZLISENI) — prohlížeč by si ho z vlastního HTML neposkládal. */
  h = h.replace(/(<\/body>)/,
    `<script type="application/json" id="pz-titul-data">${jsonVeStrance(nadpis)}</scr` + `ipt>\n$1`);
  if (kamDalSem.length) {
    h = h.replace(/(<\/body>)/,
      `<script type="application/json" id="pz-kamdal-data">${jsonVeStrance(kamDalSem)}</scr` + `ipt>\n$1`);
  }
  return bezKomentaruVHtml(bezKomentaruVeStylu(h));
}

/* Pravidlo pro duplicity je jedno pro celý web (js/hlidani-logika.js).
   Ten soubor je obyčejný skript pro prohlížeč, ne modul — načte se
   stejně jako v scripts/generate-region-pages.mjs. */
const PKH = createRequire(import.meta.url)(path.join(ROOT, 'js', 'hlidani-logika.js'));
/* Vzdálenosti do měst počítá tentýž modul, jaký je v prohlížeči
   (js/okruh.js) — a tabulku okresních měst v něm hlídá proti
   data/okresy.json scripts/test-okruh.mjs. */
const OKRUH = createRequire(import.meta.url)(path.join(ROOT, 'js', 'okruh.js'));
/* Cenový model — tentýž, jaký počítá mapa i samotná stránka pozemku.
   Bez něj by titulek a popis stránky tvrdily jinou cenu za metr než její
   vlastní tělo; viz textyPro(). js/ceny.js je skript pro prohlížeč, ne
   modul, takže se spustí a zapíše se do globálu. */
new Function(fs.readFileSync(path.join(ROOT, 'js', 'ceny.js'), 'utf8'))();
const CENY = globalThis.PK_CENY;
if (!CENY || !CENY.zaMetr) {
  console.error('js/ceny.js se nenačetl — cena za metr by se počítala jinak než na stránce.');
  process.exit(1);
}

/* Termíny — tentýž modul jako mapa i stránka pozemku. Po termínu se
   dražba ve výpisu neukazuje, takže se nesmí počítat ani do slibu
   „v obci je ještě pět pozemků". */
createRequire(import.meta.url)(path.join(ROOT, 'js', 'terminy.js'));
const TERM = globalThis.PK_TERMINY;
function poTerminu(o) {
  const n = TERM && TERM.daysUntil ? TERM.daysUntil(o && o.extra) : null;
  return n != null && n < 0;
}

/* KOLIK DALŠÍCH POZEMKŮ JE V TÉŽE OBCI. Stránka pozemku byla slepá
   ulička: kdo na ni přijde z vyhledávače, neměl odkud se dozvědět, že ve
   stejné obci je v nabídce ještě pět dalších — a to je zrovna to, co
   kupující hledá (nekupuje se konkrétní parcela, kupuje se místo).
   Počítá se z TOHO, co mapa ukazuje: bez duplicit a bez nabídek po
   termínu, protože na to číslo se odkazuje a mapa po klepnutí musí
   ukázat totéž. Adresa je PŘESNÉ místo (?obec=&okres=), ne hledání
   textem — viz scripts/generate-region-pages.mjs, kde je to rozepsané. */
let V_OBCI = null;
export function vObci(d) {
  if (!V_OBCI) {
    V_OBCI = {};
    for (const o of nabidky()) {
      if (!o || !o.place || !o.okres || poTerminu(o)) continue;
      const k = o.place + '|' + o.okres;
      V_OBCI[k] = (V_OBCI[k] || 0) + 1;
    }
  }
  if (!d || !d.place || !d.okres) return 0;
  const n = V_OBCI[d.place + '|' + d.okres] || 0;
  /* Sám sebe do „dalších" nepočítá. Nabídka po termínu v indexu není,
     takže by se odečtením dostala na minus jednu. */
  return poTerminu(d) ? n : Math.max(0, n - 1);
}
/* Věta a adresa zvlášť, bez HTML: tentýž text vypisuje staticky
   generátor i js/pozemek.js, a do stránky nesmí přes ostrůvek s JSONem
   putovat značky — viz scripts/json-do-stranky.mjs. */
export function vObciOdkaz(d) {
  const n = vObci(d);
  if (!n) return null;
  const kde = (d.place === d.okres ? 'okrese ' : 'obci ') + d.place;
  const text = n === 1 ? `V ${kde} je v nabídce ještě jeden pozemek`
    : (n >= 2 && n <= 4 ? `V ${kde} jsou v nabídce ještě ${n} pozemky`
             : `V ${kde} je v nabídce ještě ${fmt(n)} pozemků`);
  return { text: text, url: 'index.html?obec=' + encodeURIComponent(d.place)
    + '&okres=' + encodeURIComponent(d.okres) };
}

/* ===== VÍC POZEMKŮ NA JEDNOM MÍSTĚ =================================
   Kdo kupuje půdu, nekupuje tvar parcely, ale výměru na jednom místě.
   Pět hektarů v jednom kuse je něco jiného než pět hektarů po okrese —
   a z výpisu se to nepozná, protože každá parcela je samostatná řádka.
   Pravidla shluku (do 300 m, tranzitivně, od tří nabídek) i to, co se
   schválně netvrdí, leží v scripts/bloky.mjs. Tady se z čísel skládá
   věta — a ta musí vzniknout JEN JEDNOU, proto se počítá pro všechny
   nabídky naráz a ne pro každou stránku zvlášť. */
let SOUSEDI = null;
export function blokPro(d) {
  if (!SOUSEDI) SOUSEDI = BLOKY.sousedi(nabidky().filter((o) => !poTerminu(o)));
  const ost = SOUSEDI.get(BLOKY.klic(d));
  const s = BLOKY.souhrn(d, ost);
  if (!s) return null;
  const dalsich = s.pocet - 1;
  const ha = s.vymera / 10000;
  const vymeraText = ha >= 1 ? `${ha.toFixed(ha >= 10 ? 1 : 2).replace('.', ',')} ha` : `${fmt(Math.round(s.vymera))} m²`;
  /* ČESKY: „prodávají se ještě 2 další pozemky", ale „prodává se ještě
     7 dalších pozemků" — od pěti výš jde podstatné jméno do 2. pádu
     množného čísla a sloveso zpátky do jednotného. Dvojka s jednotným
     slovesem („se prodává ještě 2 další pozemky") je ta chyba, které si
     čtenář všimne dřív než čehokoli jiného na stránce. */
  const kolik = dalsich >= 2 && dalsich <= 4 ? `prodávají ještě ${dalsich} další pozemky`
    : `prodává ještě ${fmt(dalsich)} dalších pozemků`;
  let text = `V okruhu ${s.mez} m se ${kolik} — dohromady ${vymeraText}`;
  if (s.cena !== null) text += ` za ${fmt(s.cena)} Kč`;
  text += '.';
  /* PODÍL SOUČET NAFUKUJE — ale jen ten, u kterého je v inzerátu výměra
     celé parcely (viz podiluCele v scripts/bloky.mjs). Dřív se to psalo
     u všech podílů, a tím u většiny z nich nepravdivě: u 400 z 507 je
     uložená výměra už ta podílová, takže součet odpovídá. Zmínka o podílu
     ve shluku zůstává u všech — je to podstatná vlastnost nabídky —, ale
     věta o nafouknutém součtu jen tam, kde platí. */
  if (s.podilu) {
    text += s.podilu === 1
      ? ' Jeden z nich je spoluvlastnický podíl.'
      : ` ${fmt(s.podilu)} z nich jsou spoluvlastnické podíly.`;
    if (s.podiluCele) {
      text += s.podiluCele === 1
        ? ' U jednoho z nich je výměra za celou parcelu, ne za to, co se prodává.'
        : ` U ${fmt(s.podiluCele)} z nich je výměra za celé parcely, ne za to, co se prodává.`;
    }
  }
  /* Netvrdí se, že parcely spolu SOUSEDÍ (na to by byly potřeba hranice
     z katastru) ani že se dají koupit najednou — prodejců může být víc. */
  return { text, pocet: s.pocet, vymera: s.vymera, cena: s.cena, podilu: s.podilu, mez: s.mez };
}

/* ===== SROVNATELNÉ POZEMKY =========================================
   Stránka uměla vynést verdikt („dražší než 98 % pozemků téhož druhu
   v kraji") a neukázala k němu jediný důkaz. Kdo si ho chtěl ověřit,
   musel odejít na mapu a hledat sám — a většina lidí si prostě vybere,
   jestli webu věřit, nebo ne. Tohle to otáčí: pod verdiktem stojí čtyři
   konkrétní nabídky, se kterými se tenhle pozemek porovnával, i s cenami
   a s odkazy. Pořadí ve větě si každý může v tom seznamu přepočítat.

   Pravidla výběru (týž druh, výměra ±3×, do 25 km) a hlavně jejich
   zdůvodnění leží v scripts/srovnatelne.mjs; hlídá je
   scripts/test-srovnatelne.mjs. Tenhle soubor jen dohledá, která
   nabídka má kterou stránku, a složí z toho text.

   MODEL SE STAVÍ Z TÝCHŽ DAT jako verdikt o kus výš, takže se nemůže
   stát, aby stránka tvrdila „dražší než 98 %" a pod tím vypsala čtyři
   dražší. A z porovnávaných nabídek vypadne všechno, čemu model sám
   nevěří: spoluvlastnické podíly (cena je za zlomek, výměra za celou
   parcelu) a ceny, u kterých stránka jinde hlásí „cena k ověření".
   Srovnávat se špatně načtenou cenou je horší než nesrovnávat. */
let SROVNANI = null;
let SROVNANI_MODEL = null;
export function pripravSrovnani(mapa) {
  const polozky = [];
  const MODEL = SROVNANI_MODEL || (SROVNANI_MODEL = CENY.postav(nabidky()));
  for (const { d, soubor } of mapa.values()) {
    if (!d || d.type !== 'sale' || poTerminu(d)) continue;
    if (!(d.price > 0 && d.area >= 100 && d.area <= 500000)) continue;
    if (!isFinite(d.lat) || !isFinite(d.lng)) continue;
    if (MODEL.neduveryhodna && MODEL.neduveryhodna(d)) continue;
    /* ÚŘEDNÍ CENA NENÍ DŮKAZ O TRHU — ani vedle sebe, ani o sobě.
       Státní pozemkový úřad prodává podle § 12 oprávněné osobě za cenu,
       kterou nestanovil trh. Z VŠECH srovnávacích přihrádek v js/ceny.js
       taková nabídka vypadává (viz spravniCena tam) a od 10. 10. nedostane
       ani percentil, ani odznak „výhodná cena". Seznam srovnatelných
       pozemků je ale taky přihrádka, jen vypsaná — a tam zůstávala.
       Změřeno na ostrých datech: ze 204 nabídek s úřední cenou jich 51
       projde sítem výš, 83 řádků ve 37 seznamech pak ukazovalo úřední cenu
       jako stav trhu a 20 stránek § 12 dostalo vlastní pořadí proti trhu.
       Nejhorší případ: pozemek za 36 Kč/m² byl „z čtyř nabídek nejdražší"
       proti ceně 31 Kč/m², kterou stanovil úřad. Za tolik se louka
       neprodává, to je cena pro oprávněnou osobu.
       Stojí to 31 stránek z 913, které o sekci přijdou (z nich 20 jsou
       ty § 12 samy), a okruh se neprotáhne ani o kilometr: medián
       zůstává 16 km, devadesátý percentil 24 km. */
    if (MODEL.spravniCena && MODEL.spravniCena(d)) continue;
    /* A TAKY TO, PŘED ČÍM WEB JINDE SÁM VARUJE. `neduveryhodna` je
       hrubé síto (cena pod padesátinou hladiny) a chytilo 3 nabídky
       z 1 817. Model má ale ještě druhé, přísnější: `pochybna` —
       „takový rozdíl bývá spoluvlastnický podíl nebo jiná výměra,
       ověřte si to". Tou je označených 140 nabídek, a ty se objevovaly
       v seznamu srovnatelných jako obyčejný důkaz o trhu.
       Vznikaly z toho stránky, které si odporovaly samy: odznak „−68 %
       proti okolí" a hned pod ním pět nabídek po 5–6 Kč/m² za ornou
       půdu, mezi nimiž byl ten pozemek nejdražší. Za tolik se pole
       neprodává; jsou to podíly a chyby ve výměře.
       Stojí to 99 stránek ze 1 125, které o srovnání přijdou (medián
       okruhu 14 → 15 km). To je poctivá cena: tvrdit něco cenou, které
       sám nevěřím, je horší než o tom mlčet. */
    const odh = MODEL.odhad && MODEL.odhad(d);
    if (odh && odh.pochybna) continue;
    const m2 = CENY.zaMetr(d);
    if (!(m2 > 0)) continue;
    /* PODÍL SE SROVNÁVÁ JEN S PODÍLEM, a dělá to tahle jediná hvězdička
       v klíči skupiny — tedy ne pravidlem, na které se dá zapomenout,
       ale tím, že do sebe ty dvě hromádky prostě nezapadnou.
       Nejdřív byly podíly z porovnávání vyhozené úplně. Jenže je jich
       497 z 1 814 nabídek k prodeji, tedy víc než čtvrtina webu, a byly
       to zrovna ty stránky, kde je člověk nejvíc ztracený: cena za metr
       vypadá sedmkrát levněji, než je trh.
       Porovnávat podíl s celou parcelou nejde (podíl se nedá oplotit
       ani samostatně prodat, a trh to ocení), porovnat ho s jiným
       podílem jde dobře. js/ceny.js u obou přepočítává cenu na metr,
       KTERÝ KUPUJÍCÍMU PŘIPADNE, takže se srovnává totéž. Pokrytí
       stránek tím vyskočilo z 855 na 1 131. */
    polozky.push({ id: soubor, soubor, d, pk: pkey(d),
      skupina: MODEL.druhGroup(d.druh) + (d.podil ? '|podíl' : ''),
      podil: !!d.podil, area: d.area, m2: Math.round(m2), lat: d.lat, lng: d.lng });
  }
  SROVNANI = new Map();
  for (const ja of polozky) {
    const s = SROV.srovnatelne(ja, polozky);
    if (!s) continue;
    /* Do stránky jde hotový seznam VČETNĚ tohohle pozemku na svém místě.
       Kdyby se vkládal až v prohlížeči, počítala by si pořadí dvě místa
       a to druhé by se jednou spletlo. */
    const radky = s.polozky.map((p) => ({ s: p.x.soubor, o: p.x.d.place,
      vym: p.x.area, m: p.x.m2, km: Math.max(1, Math.round(p.km)) }));
    radky.splice(s.poradi - 1, 0, { ja: 1, o: ja.d.place, vym: ja.area, m: ja.m2 });
    SROVNANI.set(klicNabidky(ja.d),
      Object.assign({ v: SROV.veta(s), r: radky }, ja.podil ? { p: 1 } : {}));
  }
  return SROVNANI;
}
export function srovnaniPro(d) {
  return (SROVNANI && SROVNANI.get(klicNabidky(d))) || null;
}

/* KTERÉ NABÍDCE PATŘÍ KTERÁ STRÁNKA — a proč to bydlí tady.
   Regionální stránky na tyhle stránky odkazují, takže potřebují tentýž
   výpočet. Kdyby si ho spočítaly podruhé, rozešel by se s tím, co se
   opravdu vygenerovalo, a odkazy by mířily na neexistující soubory —
   tedy na 404. Je to tentýž důvod, pro který skládání řádku od majitele
   skončilo v jedné funkci (js/cisteni.js). Rozhoduje o tom seskupení
   níž, ne jen název souboru, a proto to nejde vyjádřit čistou funkcí
   nad jednou nabídkou. */
export function klicNabidky(d) {
  return pkey(d) + '#' + (d.price || 0) + '|' + (d.area || 0);
}
export function mapaSouboru(D) {
  /* NEJDŘÍV SESKUPIT, POTOM ROZHODNOUT. Dřív se tu na druhý pozemek se
     stejným klíčem prostě zapomnělo („tentýž pozemek ze dvou zdrojů =
     jedna stránka“). Jenže skutečné duplicity zahodil už PKH.bezDuplicit
     o řádek výš — co projde až sem se shodným klíčem, jsou nabídky, které
     pravidlo pro duplicity za tentýž pozemek NEPOVAŽUJE. Naměřeno: 37
     nabídek tím přišlo o vlastní stránku a u 26 z nich se cena nebo
     výměra lišila od té, která stránku dostala. Odkaz na ně ukázal cizí
     pozemek: cizí cenu, cizí výměru. */
  const skupiny = new Map();
  for (const d of D) {
    if (!isFinite(d.lat) || !isFinite(d.lng) || !d.place || !d.okres) continue;
    const k = pkey(d);
    if (!skupiny.has(k)) skupiny.set(k, []);
    skupiny.get(k).push(d);
  }
  const ven = new Map();
  for (const cleny of skupiny.values()) {
    /* Shodná cena I výměra na jednom místě = pořád tentýž pozemek, jen
       podruhé. Takovým se dělá jedna stránka dál: dvě adresy pro jednu
       nabídku si ve vyhledávači konkurují (kvůli tomu tu to slučování
       vzniklo). Rozhoduje se tedy podle TOHO, ČÍM SE LIŠÍ, ne podle
       toho, že klíč je shodný. */
    const podleObsahu = new Map();
    for (const d of cleny) {
      const podpis = (d.price || 0) + '|' + (d.area || 0);
      if (!podleObsahu.has(podpis)) podleObsahu.set(podpis, d);
    }
    /* Pořadí musí být dané daty, ne pořadím v souboru — jinak by se
       dnešní adresa přestěhovala na jinou nabídku, jakmile robot data
       přeskládá. */
    const ruzne = [...podleObsahu.values()].sort((a, b) =>
      (a.area || 0) - (b.area || 0) || (a.price || 0) - (b.price || 0)
      || String(a.url || '').localeCompare(String(b.url || '')));
    ruzne.forEach((d, i) => {
      ven.set(klicNabidky(d), { d: d, soubor: i === 0 ? souborPro(d) : souborProDalsi(d) });
    });
  }
  return ven;
}

/* Nabídky, ze kterých se stránky dělají — tentýž vstup jako má generátor
   regionálních stránek, ať se mapování odkazů a skutečně vyrobené soubory
   nemůžou rozejít. */
export function nabidky() {
  const syrova = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'opportunities.json'), 'utf8')).opportunities || [];
  /* Duplicity odstraňuje TATÁŽ funkce jako mapa (js/main.js) i generátor
     regionálních stránek — js/hlidani-logika.js. Dřív si tenhle generátor
     vystačil s vlastním klíčem (pkey: obec, parcela, okres, souřadnice)
     a to nestačilo: tentýž pozemek ze dvou zdrojů mívá parcelní číslo
     jen u jednoho z nich a souřadnice o pár set metrů jinde. Dražba
     v Trubíně (okdrazby.cz/drazba/27823) tak dostala dvě vlastní
     stránky — dvě adresy pro jednu dražbu, obě v sitemap, obě si ve
     vyhledávači konkurovaly. Vlastní pravidlo je tu pořád, ale až jako
     druhé síto: rozlišuje stránky, nerozhoduje o duplicitách. */
  return PKH.bezDuplicit(syrova);
}

export function generuj() {
  /* HLAVIČKA CSP SE Z PŘEDLOHY NEDĚDÍ. Předloha má svoje vložené
     skripty, stránka pozemku k nim přidává datový blok window.PK_POZEMEK
     — hash předlohy tedy pro vygenerovanou stránku NEPLATÍ a prohlížeč
     by její vlastní skript zakázal. Naměřeno 23. 10.: po samostatném
     běhu tohohle generátoru mělo 1 930 stránek hlavičku o jeden hash
     kratší, vložený skript padl na script-src-elem a ze stránky zbylo
     157 uzlů místo 382. Hlavičku proto osazuje až scripts/csp.mjs jako
     poslední krok oprav.mjs; chybějící hlavička web jen nechrání,
     kdežto CHYBNÁ ho rozbije — a tohle smazání zajistí, že vznikne
     jedině ten první případ. */
  const sablona = fs.readFileSync(path.join(ROOT, 'pozemek.html'), 'utf8')
    .replace(/[ \t]*<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
  const hotove = [];
  /* Datum poslední změny jde VEDLE seznamu jmen, ne místo něj: `hotove`
     se níž používá jako `new Set(hotove)` k poznání, které stránky na
     disku už v datech nejsou. Když jsem tam dal objekty, nesedlo ani
     jedno jméno a generátor označil za ukončené všech 2 102 stránek —
     ohlásilo to šest zkoušek naráz. */
  const datumy = new Map();
  const mapa = mapaSouboru(nabidky());
  /* Rozlišení shodných titulků potřebuje vidět všechny stránky naráz,
     takže se spočítá dřív, než se začne psát. */
  const vsechny = [...mapa.values()].map((x) => x.d);
  pripravRozliseni(vsechny);
  pripravRozliseniPopisu(vsechny);
  /* Srovnání potřebuje vidět všechny stránky naráz (hledá se podle
     vzdálenosti, ne podle okresu), takže taky dřív, než se začne psát. */
  pripravSrovnani(mapa);
  /* DRAŽBA PO TERMÍNU UŽ NENÍ ŽIVÁ NABÍDKA.
     Výpisy ji schválně vynechávají — okresní stránky i strojové řezy
     (js/terminy.js, poTerminu) — ale do 15. 10. ji pořád nabízela
     sitemap.xml. Vznikla tím adresa, kterou vyhledávač zná, na kterou
     z webu nevede ANI JEDEN odkaz, a která nabízí termín v minulosti.
     Naměřeno na jednom dni: pozemek-brno-mesto-brno-xz2874.html,
     dražba ze 14. 10., den po termínu jediná osiřelá adresa z 1 931
     (našla to scripts/test-vyhledavac.mjs).
     Nepřepisuje se tedy jako živá, ale propadne o pár řádků níž do
     větve UKONČENÝCH: dostane pruh s datem, odkazy na podobné pozemky
     v okrese, `noindex,follow`, vypadne z mapy webu a po DNI_ARCHIV
     dnech se smaže. Je to táž úvaha, jakou si ta větev o sobě píše
     („dražba, která skončila, nemá hledajícímu co nabídnout"), jen
     spuštěná termínem místo zmizení ze zdroje.
     POZOR: rozlišení titulků a srovnání výš vidí i tyhle nabídky
     schválně — jména souborů se tím nesmějí po dražbě měnit. */
  for (const { d, soubor } of mapa.values()) {
    if (poTerminu(d)) continue;
    zapisPokudJine(path.join(ROOT, soubor), stranka(sablona, d, soubor));
    hotove.push(soubor);
    datumy.set(soubor, naposledZmeneno(d));
  }
  /* KONEC NABÍDKY NENÍ KONEC ADRESY.
     Tohle místo stránky zmizelých nabídek MAZALO. Znělo to rozumně —
     web nemá slibovat pozemky, které už nikde nejsou — jenže smazaná
     stránka neřekne nic: vrátí 404. A protože se data obnovují čtyřikrát
     denně a stránek je přes 1 990, znamenalo to nepřetržitý proud
     mrtvých adres. Každý výsledek ve vyhledávači a každý uložený odkaz
     na dražbu, která mezitím skončila, končil na chybové stránce.
     U webu, jehož hlavní aktivum je 2 109 zaindexovaných adres, je to
     ztráta, kterou nikdo neuvidí a každý na ni narazí.

     Stránka proto nezmizí, jen se přepíše na UKONČENOU: zůstane titulek,
     adresa i to, co o pozemku víme, přibude pruh s datem a odkazy na
     podobné pozemky v témže okrese.

     NEINDEXUJE SE. Dražba, která skončila, nemá hledajícímu co nabídnout
     a vyhledávač ji vyhodnotí jako zastaralý obsah. Dostane proto
     noindex a vypadne ze sitemap.xml — ale ZŮSTANE DOSTUPNÁ, takže kdo
     přijde s uloženým odkazem, dostane užitečnou stránku místo 404.
     „follow" zůstává, aby odkazy na živé pozemky dál měly váhu.

     A po DNI_ARCHIV dnech se teprve smaže doopravdy, aby web nerostl
     donekonečna. Datum si stránka nese v sobě, takže na to není potřeba
     žádná další evidence. */
  const DNI_ARCHIV = 90;
  const zive = new Set(hotove);
  const dnes = new Date().toISOString().slice(0, 10);
  /* Podobné pozemky se berou z toho, co právě teď žije, podle okresu
     v názvu souboru — ten ho nese jako první úsek za „pozemek-". */
  const podleOkresu = new Map();
  for (const { d, soubor } of mapa.values()) {
    const o = slug(d.okres);
    if (!podleOkresu.has(o)) podleOkresu.set(o, []);
    podleOkresu.get(o).push({ soubor, d });
  }
  /* Živé pozemky podle klíče BEZ OBCE — pro poznání přestěhovaných.
     Viz prestehovanaStranka(): když se opraví jméno obce, zbytek klíče
     (parcela, okres, souřadnice) zůstane. */
  const klicBezObce = (k) => String(k || '').split('|').slice(1).join('|');
  const ziveBezObce = new Map();
  const ziveObce = new Set();
  /* A TOTÉŽ PODLE OTISKU ADRESY INZERÁTU (viz ostrůvek výš). Tohle je
     párování podle totožnosti, ne podle podobnosti: adresa inzerátu se
     s posunem souřadnic ani s přepsanou obcí nemění. */
  const ziveDleAdresy = new Map();
  /* Stav cílových stránek rozcestí; čte se z disku, pamatuje se. */
  const JE_UKONCENA = ukoncenost(ROOT);
  for (const { d, soubor } of mapa.values()) {
    if (poTerminu(d)) continue;
    const bez = klicBezObce(pkey(d));
    if (bez.replace(/\|/g, '')) ziveBezObce.set(bez, { soubor, place: d.place });
    if (d.place) ziveObce.add(slug(d.place));
    if (typeof d.url === 'string' && d.url) ziveDleAdresy.set(otisk(d.url), { soubor, place: d.place });
  }
  let smazano = 0, ukonceno = 0, prepsano = 0, prestehovano = 0;
  const zmizele = [];
  for (const f of fs.readdirSync(ROOT)) {
    if (!/^pozemek-(?!od-obce\.html$).+-[0-9a-z]{4,8}\.html$/.test(f) || zive.has(f)) continue;
    /* Na název se nespoléhat. Ručně psané stránky se jmenují podobně
       (pozemek-od-obce.html) a sáhnout na cizí soubor kvůli shodě vzorku
       je chyba, která se pozná až tím, že ze stránky zbude 404. Mění se
       jen to, co tenhle generátor sám vyrobil — pozná se podle značky. */
    const cesta = path.join(ROOT, f);
    let obsah = '';
    try { obsah = fs.readFileSync(cesta, 'utf8'); } catch (e) { continue; }
    if (obsah.indexOf('window.PK_POZEMEK=') < 0) continue;

    const uz = /window\.PK_UKONCENO="(\d{4}-\d{2}-\d{2})"/.exec(obsah);
    if (uz) {
      const stari = (Date.parse(dnes) - Date.parse(uz[1])) / 86400000;
      if (stari >= DNI_ARCHIV) { fs.unlinkSync(cesta); smazano++; continue; }
      /* DO SEZNAMU ZMIZELÝCH. Kdo si pozemek uložil nebo si k němu něco
         napsal, má poznat, že z nabídky odešel — dosud mu z „Uložených"
         jen tiše vypadl a nešlo rozeznat „smazal jsem si ho sám" od
         „prodal se". Záznam se bere z ostrůvku stránky, který nese týž
         klíč, výměru i cenu, jaké má živá nabídka; stránka zůstává, takže
         se dá i otevřít. Viz docs/optimalizace.md §316. */
      zmizele.push(zaznamZmizele(obsah, f, uz[1]));
      /* Už ukončená a ještě ne stará: obsah se nepřepisuje. Jen přepisy,
         které se musí dostat na KAŽDOU stránku webu, projdou i tudy.
         migrujUkoncenaData patří mezi ně: stránky, které skončily DŘÍV,
         než se to pravidlo zavedlo, sem chodí jedinou cestou — kdyby se
         opravilo jen v ukoncenaStranka(), zůstalo by sedm stránek, které
         strojově tvrdí InStock, navždy. Datum se bere to zapsané, ne
         dnešek: cena přestala platit tehdy. */
      /* Úklid komentářů patří mezi přepisy, které musí na KAŽDOU stránku:
         ukončené stránky se jinak nepřepisují, takže by si 221 z nich
         komentáře z předlohy neslo až do smazání. */
      /* Podobné pozemky se přepisují podle toho, co v okrese právě
         teď žije — viz migrujPodobneZive. Okres nese název souboru
         jako první úsek za „pozemek-". */
      const okresUkoncene = okresStranky(obsah);
      const podobneZive = podobneNejblizsi(obsah, podleOkresu.get(okresUkoncene) || []);
      const migrovano = migrujPodobneZive(migrujUkoncenoShrnuti(migrujPresunNaUkonceny(migrujMrtvyOdkazOkresu(bezKomentaruVHtml(migrujPopisBezReklamy(migrujPrebytecnyDiv(migrujUkoncenaData(
        migrujGrafCeny(
          migrujZpet(migrujOstrovNahoru(migrujOdlozene(sablona, migrujStyl(sablona, migrujPredvykresleni(sablona, migrujSkripty(sablona, migrujRezDat(migrujLeaflet(obsah)))))))),
          (CENY && CENY.OKRES_KRAJ) || null), uz[1]))))), JE_UKONCENA)),
        podobneZive, odkazyPodobnych(podobneZive));
      if (migrovano !== obsah) { fs.writeFileSync(cesta, migrovano); prepsano++; }
      continue;
    }

    /* PŘESTĚHOVANÁ STRÁNKA — až TADY, za ukončenými, a s tvrdou
       podmínkou. Napoprvé tahle větev stála před ukončenými a hledala
       jen podle klíče bez obce — a vyrobila 37 rozcestí, i když se
       opravilo 16 míst. Zbytek byly KOLIZE: u dražeb je parcelní číslo
       často „—" a souřadnice na tři desetinná místa se potkají, takže
       dávno ukončená nabídka v Lovosicích „našla" jinou živou v témže
       okrese a tvrdila, že se přestěhovala. Odtud dvě podmínky:
         · stránka ještě není ukončená (větev výš už skončila `continue`),
         · jméno, které na stránce stojí jako obec, NENÍ obcí žádné živé
           nabídky. Opravuje se totiž ulice v poli pro obec — a „Lovosice"
           nebo „Kalovice" obec jsou, takže se jich tohle netýká.
       Když některá nedrží, propadne stránka do ukončených jako dřív. */
    const presun = /window\.PK_PRESUNUTO="(\d{4}-\d{2}-\d{2})"/.exec(obsah);
    const mujKlic = (/window\.PK_POZEMEK=\{"k":"((?:[^"\\]|\\.)*)"/.exec(obsah) || [])[1];
    const mojeObec = mujKlic ? mujKlic.replace(/\\"/g, '"').split('|')[0] : '';
    /* NEJDŘÍV PODLE ADRESY INZERÁTU, teprve pak podle klíče bez obce.
       Pořadí je záměr: otisk adresy je jednoznačný (3 555 jedinečných
       z 3 556), takže nepotřebuje žádnou z opatrných podmínek, které si
       vyžádala heuristika podle obce — a chytí i to, co ona nechytí:
       posunuté souřadnice, přepsané parcelní číslo, obojí naráz.
       Stránky vyrobené před 11. 11. otisk v ostrůvku nemají, takže
       propadnou na dosavadní cestu; nové ho nesou od prvního sestavení. */
    const mujOtiskAdresy = (/window\.PK_POZEMEK=\{(?:[^<]*?)"u":"([0-9a-z]{4,8})"/.exec(obsah) || [])[1];
    const dleAdresy = mujOtiskAdresy ? ziveDleAdresy.get(mujOtiskAdresy) : null;
    const jinde = dleAdresy || (mujKlic && mojeObec && !ziveObce.has(slug(mojeObec))
      ? ziveBezObce.get(klicBezObce(mujKlic.replace(/\\"/g, '"'))) : null);
    if (jinde && jinde.soubor !== f) {
      if (presun) {
        const stari = (Date.parse(dnes) - Date.parse(presun[1])) / 86400000;
        if (stari >= DNI_ARCHIV) { fs.unlinkSync(cesta); smazano++; continue; }
      }
      const novy = migrujPresunNaUkonceny(migrujMrtvyOdkazOkresu(bezKomentaruVHtml(prestehovanaStranka(
        migrujZpet(migrujOstrovNahoru(migrujStyl(sablona, migrujPredvykresleni(sablona, migrujSkripty(sablona, obsah))))),
        jinde.soubor, jinde.place, presun ? presun[1] : dnes))), JE_UKONCENA);
      if (novy !== obsah) { fs.writeFileSync(cesta, novy); prestehovano++; }
      continue;
    }

    /* Okres ze záznamu, ne z názvu souboru — viz okresStranky(). */
    const okres = okresStranky(obsah);
    const podobne = podobneNejblizsi(obsah, podleOkresu.get(okres) || []);
    /* PŘEPISY, KTERÉ PATŘÍ NA KAŽDOU STRÁNKU, MUSÍ PROJÍT I TUDY.
       Větev výš (už ukončená stránka) pouští migrujSkripty
       i migrujPredvykresleni, tahle je nepouštěla — a tím se strom
       po každém ukončení nabídky na jeden běh rozešel s tím, co
       generátory spočítají. Naměřeno 10. 10.: robot ukončil dvě
       nabídky (Domousnice, Žalany), poslal je s blokem skriptů
       v jiném pořadí a `scripts/test-oprav.mjs` to ohlásil až při
       příštím lidském commitu — úloha s daty zkoušky nepouští.
       Žádný skript nechyběl, jen byly přeskládané; na druhý běh si to
       větev výš srovnala sama. Je to tedy tiché, opakované rozcházení,
       ne rozbitá stránka. */
    fs.writeFileSync(cesta, bezKomentaruVHtml(ukoncenaStranka(
      migrujZpet(migrujOstrovNahoru(migrujStyl(sablona, migrujPredvykresleni(sablona, migrujSkripty(sablona, obsah))))), dnes, podobne)));
    /* DO SEZNAMU ZMIZELÝCH UŽ DNES, NE AŽ ZÍTRA. Záznam sbírala jen
       větev výš — ta pro stránky, které už ukončené BYLY. Nabídka,
       která odchází DNES, se tedy orazitkovala, ale do zmizele.json
       se dostala až příštím během. Pro člověka to znamená, že se
       v „Uložených" o odchodu dozvěděl o den později — a přesně na tom
       §316 stavěl: aby se poznalo „prodal se" od „smazal jsem si ho".
       Datum je dnešní, protože ten den nabídka odchází.
       Čte se z PRÁVĚ ZAPSANÉ stránky, ne z `obsah` před přepisem:
       záznam má nést to, co na stránce opravdu stojí. */
    try {
      zmizele.push(zaznamZmizele(fs.readFileSync(cesta, 'utf8'), f, dnes));
    } catch (e) { /* záznam navíc není důvod zastavit sestavení */ }
    ukonceno++;
  }
  /* SEZNAM ZMIZELÝCH do data/zmizele.json. Nese jen to, co se v „Uložených"
     ukazuje: klíč, výměru, cenu, den a soubor stránky. Řadí se od
     nejnovějšího, takže se v prohlížeči nemusí řadit nic.
     DELŠÍ HISTORII NEŽ 90 DNÍ TENHLE SOUBOR DÁT NEMŮŽE a nepředstírá to:
     stránky starší než DNI_ARCHIV se výš doopravdy mažou, takže po nich
     nezbývá ani záznam. Psát si vlastní archiv mimo stránky by znamenalo
     druhý zdroj pravdy o tomtéž. */
  zmizele.sort((a, b) => (b.kdy || '').localeCompare(a.kdy || ''));
  /* JEDEN KLÍČ = JEDEN ŘÁDEK. Nabídka, která se vrátila a odešla
     znovu, má v archivu dvě stránky, ale pro člověka je to týž
     pozemek: v „Uložených" by se mu ukázal dvakrát, s jedinou
     odlišností v datu (změřeno 2. 11. 2026: 4 klíče ze 496, u Měnína
     navíc s jinou cenou — 1 058 690 → 874 570 Kč). Klíč ty dvě
     nabídky rozlišit neumí (místo, parcela, okres, poloha i výměra
     jsou shodné), takže zbývá vybrat jednu: po setřídění výš je
     první ta s NEJNOVĚJŠÍM datem — a to je ta, která odpovídá na
     „kdy odešla". */
  const videne = new Set();
  const jedinecne = zmizele.filter((z) => {
    if (videne.has(z.klic)) return false;
    videne.add(z.klic); return true;
  });
  const dvojic = zmizele.length - jedinecne.length;
  if (dvojic) console.log(`Zmizelé: ${dvojic} záznamů se shodným klíčem sloučeno`
    + ` (nabídka se vrátila a odešla znovu); zůstává novější datum.`);
  fs.writeFileSync(path.join(ROOT, 'data', 'zmizele.json'),
    JSON.stringify({ updated: dnes, dni: DNI_ARCHIV, zmizele: jedinecne }) + '\n');
  return { hotove, datumy, smazano, ukonceno, prepsano, prestehovano, zmizelych: jedinecne.length };
}

/** Jeden záznam do seznamu zmizelých, přečtený z ostrůvku stránky. */
function zaznamZmizele(obsah, soubor, kdy) {
  let o = null;
  const m = /window\.PK_POZEMEK=(\{[\s\S]*?\});/.exec(obsah);
  if (m) { try { o = JSON.parse(m[1]); } catch (e) { o = null; } }
  /* Klíč se skládá TÝMŽ způsobem jako v prohlížeči (PKKlic.klicPozemku =
     pkey + „#v" + výměra). Kdyby se ty dva zápisy rozešly, seznam by
     nenašel ani jeden uložený pozemek a nikdo by si toho nevšiml —
     hlídá to scripts/test-zmizele.mjs. */
  const k = o && o.k ? String(o.k) : '';
  const v = o && isFinite(o.v) ? Number(o.v) : null;
  /* `pkey` se nevypisuje: je to `klic` před „#v" a 403 záznamů by jím
     narostlo o 18 kB. Prohlížeč si ho odřízne sám. */
  return { klic: v ? k + '#v' + v : k, vymera: v,
    cena: o && isFinite(o.c) ? Number(o.c) : null, kdy, soubor };
}

/* Mapa webu. Sitemap staví generátor regionálních stránek a přepisuje ji
   celou, takže se sem jen dopíše — tenhle krok běží po něm. Staré záznamy
   se přesto odstraňují: kdyby někdo pustil jen tenhle generátor dvakrát,
   nesmí se odkazy zdvojit. */
export function doMapyWebu(soubory) {
  const cesta = path.join(ROOT, 'sitemap.xml');
  if (!fs.existsSync(cesta)) return 0;
  let sm = fs.readFileSync(cesta, 'utf8');
  /* JEN STRÁNKY POZEMKŮ, ne všechno, co začíná na „pozemek-".
     Vzor „pozemek-cokoli" bral i rádce pozemek-od-obce.html („Jak koupit
     pozemek od obce"), který do mapy webu zapsal generátor krajů o krok
     dřív — a tenhle krok ho zase vyhodil. Stránka je přitom odkazovaná
     z pěti dalších a ve vyhledávači o ní nikdo neví. Vzor je teď týž,
     podle kterého se výš poznávají soubory ke smazání: jméno stránky
     pozemku končí otiskem klíče. */
  /* Vzor snese obě podoby adresy: starší sitemapy mají „.html",
     nové (od 26. 12.) čistou adresu. Bez toho by se staré záznamy
     neuklidily a mapa webu by rostla o dvojníky. */
  sm = sm.replace(/  <url>\s*<loc>https:\/\/www\.parcelaka\.cz\/pozemek-(?!od-obce(\.html)?<)[^<]*-[0-9a-z]{4,8}(\.html)?<\/loc>[\s\S]*?<\/url>\n/g, '');
  const bloky = soubory.map((z) => {
    /* Snese i prosté jméno souboru — kdyby tuhle funkci zavolal někdo
       jiný bez data, nesmí z toho být `<lastmod>undefined</lastmod>`. */
    const f = typeof z === 'string' ? z : z.soubor;
    const lm = typeof z === 'string' ? null : z.lastmod;
    return `  <url>\n    <loc>${WEB}/${proVyhledavac(f)}</loc>\n`
      + (lm ? `    <lastmod>${lm}</lastmod>\n` : '')
      + `    <changefreq>weekly</changefreq>\n    <priority>0.5</priority>\n  </url>\n`;
  }).join('');
  sm = sm.replace('</urlset>', bloky + '</urlset>');
  fs.writeFileSync(cesta, sm);
  return soubory.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { hotove, datumy, smazano, prepsano, prestehovano } = generuj();
  const vMape = doMapyWebu(hotove.map((f) => ({ soubor: f, lastmod: datumy.get(f) || null })));
  console.log(`Stránek pozemků: ${hotove.length}${smazano ? `, smazáno zrušených: ${smazano}` : ''}`
    + `, v mapě webu: ${vMape}`
    + (prepsano ? `, přepsáno ukončených: ${prepsano}` : '')
    + (prestehovano ? `, rozcestí na novou adresu: ${prestehovano}` : ''));
}
