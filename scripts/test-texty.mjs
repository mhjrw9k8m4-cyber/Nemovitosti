/* JAZYK WEBU — co se na webu píše, ne jak vypadá.
   =====================================================================
   Sazbu (nezlomitelné mezery, uvozovky) hlídá test-sazba.mjs. Tahle
   zkouška je o něčem jiném: o slovech. Tři pravidla, každé podložené
   nálezem z 25. 12., kdy se to psalo:

   1. CELÝ WEB VYKÁ. Stránka hlídání tykala na třech místech („Nahoře si
      vytvoř první — a dáme ti vědět, jakmile přibude pozemek, který ti
      sedí") včetně popisku pro vyhledávače, zbytek webu vykal. Pro
      čtenáře je to jeden web; dvě oslovení na jednom webu znamenají, že
      si jedna z těch stránek s ním tyká omylem.

   2. JEDNA VĚC = JEDEN NÁZEV. Uložené pozemky se na webu jmenují
      „uložené pozemky" (69 výskytů), na stránce Můj inzerát se ale
      tatáž věc jmenovala „uložené nabídky" (2 výskyty) — nadpis oddílu
      i prázdný stav. Kdo hledá v profilu, co si uložil, musí poznat, že
      je to totéž.

   3. CHYBOVÁ HLÁŠKA ŘEKNE, CO DÁL. „Vrstvy se nepodařilo načíst.",
      „Připojení selhalo." — oznámení bez cesty ven. Vzor je co se
      stalo + proč + co s tím: „Nepovedlo se uložit — paměť prohlížeče
      je plná. Uvolněte ji v Moje data."

   CO SE MĚŘÍ: viditelný text všech vyrobených stránek (značky,
   skripty a styly pryč, cizí citace z inzerátů vynechány — na ty
   pravidla neplatí, píše je někdo jiný) a textové řetězce ve zdrojích
   js/*.js s odečtenými komentáři. Komentáře se měřit nesmí: jsou psané
   pro toho, kdo kód čte, a běžně v nich stojí „zkus" nebo „vyber" jako
   jméno funkce. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { bezCiziho, pocetCizich } from './cizi-text.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, chyb = 0; const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const viditelny = (s) => s
  .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, '\0');
const bezKomentaru = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:"'\\])\/\/[^\n]*/g, '$1 ');

/* Tvary druhé osoby jednotného čísla, které se na webu mohou objevit.
   Záměrně bez „zkus": tak se tu jmenuje pět funkcí v kódu. */
const TYKANI = /(?<![\wÀ-ž])(ti sedí|dáme ti|ulož si|vytvoř(?!te)|klepni(?!te)|napiš(?!te)|tvůj|tvoje|tvého|tvých|máš|chceš|uvidíš|najdeš|můžeš|podívej(?!te))(?![\wÀ-ž])/gi;

const stranky = readdirSync(ROOT).filter((f) => f.endsWith('.html'));
const skripty = readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));

/* ---- 1. vykání ---- */
const tyka = [];
for (const f of stranky) {
  const t = viditelny(bezCiziho(readFileSync(path.join(ROOT, f), 'utf8')));
  for (const m of t.matchAll(TYKANI)) {
    tyka.push(`${f}: …${t.slice(Math.max(0, m.index - 40), m.index + 45).replace(/\0/g, '|').replace(/\s+/g, ' ').trim()}…`);
  }
}
/* Texty v kódu: jen řetězce, ne celý soubor. */
const texty = [];   // { soubor, text }
const kdeJe = (f) => (/\.html$/.test(f) ? f : 'js/' + f);
const retezce = (kod, kde) => {
  for (const lit of kod.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) {
    const txt = (lit[1] ?? lit[2] ?? '').trim();
    if (txt) texty.push({ soubor: kde, text: txt });
  }
};
for (const f of skripty) retezce(bezKomentaru(readFileSync(path.join(ROOT, 'js', f), 'utf8')), f);
/* A SKRIPTY PŘÍMO VE STRÁNKÁCH. Tam bydlí půlka textů účtu: prázdný
   stav hlídání, hlášky zpráv, profil. Čištění značek je ze stránky
   zahodí (skript není viditelný text), takže by se neměřily vůbec —
   a právě v jednom z nich se tykání 25. 12. našlo.
   Jen stránky psané rukou: vyrobené stránky pozemků (16 845 kusů)
   mají skript z jedné šablony, takže by se tatáž věta měřila
   šestnáctitisíckrát. */
const rucni = stranky.filter((f) => !/^pozemek-/.test(f));
for (const f of rucni) {
  const html = readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    retezce(bezKomentaru(m[1]), f);
  }
}
for (const { soubor, text } of texty) {
  for (const m of text.matchAll(TYKANI)) tyka.push(`${kdeJe(soubor)}: „${text.slice(0, 90)}" → ${m[0]}`);
}

/* ---- 2. jeden název pro jednu věc ----
   Tabulka dvojic: co se na webu říká, a co se říkat nemá, protože už
   má jméno jinde. Přibývá sem každá vada, která se najde — levnější je
   to než hádat se o ní podruhé.
     · uložené pozemky: tak se jmenují v menu, v profilu i ve výpisu
       (69 výskytů), na stránce Můj inzerát se ale týmž slovům říkalo
       „uložené nabídky" (2 výskyty).
     · účet se VYTVÁŘÍ: tlačítko „Vytvořit účet" stojí na webu
       sedmkrát, pracovní hláška k němu ale na dvou stránkách hlásila
       „Zakládám účet…". Hláška má navazovat na to, co člověk zmáčkl. */
const SLOVNIK = [
  { spravne: /[Uu]ložené pozemky/g, spatne: /[Uu]ložen[éýáou]{1,2} nabídk[yuy]/g,
    popis: 'uložené pozemky se jmenují „uložené pozemky", ne nabídky' },
  { spravne: /[VvZ]ytvo[řr]it účet|[Vv]ytvářím účet/g, spatne: /[Zz]aklád[aá]m účet|[Zz]aložit účet/g,
    popis: 'účet se vytváří („Vytvořit účet"), ne zakládá' },
];
const slovnikNalez = SLOVNIK.map(() => ({ spravne: 0, spatne: [] }));
for (const f of stranky) {
  const t = viditelny(bezCiziho(readFileSync(path.join(ROOT, f), 'utf8')));
  SLOVNIK.forEach((pravidlo, i) => {
    slovnikNalez[i].spravne += (t.match(pravidlo.spravne) || []).length;
    for (const m of t.matchAll(pravidlo.spatne)) {
      slovnikNalez[i].spatne.push(`${f}: …${t.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\0/g, '|').replace(/\s+/g, ' ').trim()}…`);
    }
  });
}
/* A v textech v kódu taky — hlášky k tlačítkům bydlí tam. */
for (const { soubor, text } of texty) {
  SLOVNIK.forEach((pravidlo, i) => {
    slovnikNalez[i].spravne += (text.match(pravidlo.spravne) || []).length;
    for (const m of text.matchAll(pravidlo.spatne)) {
      slovnikNalez[i].spatne.push(`${kdeJe(soubor)}: „${text.slice(0, 80)}" → ${m[0]}`);
    }
  });
}

/* ---- 3. chybová hláška s cestou ven ----
   Měří se jen HOTOVÉ věty: text, který končí tečkou a má aspoň čtyři
   slova. Útržky slepované z kousků („<b>Mapu se nepodařilo načíst.</b>"
   + návod v dalším kousku) by jinak padaly plané. */
const SELHANI = /nepoda[řr]ilo|nepovedlo|se nezdařil|selhal/i;
const CESTA = /zkus|znovu|obnov|napište|uvolněte|zkontrolujte|opravte|upravte|místo toho|vyberte|klepněte|zadejte|prosím|přihlas|později|za chvíli|—|–/i;
const bezCesty = [];
for (const { soubor, text } of texty) {
  if (!SELHANI.test(text) || !/\.$/.test(text)) continue;
  if (text.split(/\s+/).length < 4) continue;
  if (/<\/?[a-z]/i.test(text)) continue;      // útržek se značkou = skládá se dál
  if (!CESTA.test(text)) bezCesty.push(`${kdeJe(soubor)}: „${text.slice(0, 110)}"`);
}

/* ---- předpoklady, ať se neměří prázdno ---- */
let ciziCitaci = 0;
for (const f of stranky) ciziCitaci += pocetCizich(readFileSync(path.join(ROOT, f), 'utf8'));
pravda(`cizí citace, které se neměří, na webu jsou (${ciziCitaci})`, ciziCitaci >= 500,
  `nalezeno jen ${ciziCitaci} — vynechávka je mrtvá, nebo popisy ze stránek zmizely`);
pravda(`stránek je z čeho brát (${stranky.length})`, stranky.length >= 2000,
  'našlo se jen ' + stranky.length);
pravda(`a textů v kódu taky (${texty.length} řetězců v ${skripty.length} souborech a ${rucni.length} stránkách)`,
  texty.length >= 2000, 'našlo se jen ' + texty.length + ' — čištění komentářů nebo hledání je rozbité');
pravda(`hlášek o selhání je co kontrolovat (${texty.filter((x) => SELHANI.test(x.text)).length})`,
  texty.filter((x) => SELHANI.test(x.text)).length >= 10, 'skoro žádná se nenašla');

/* ---- vlastní pravidla ---- */
pravda('celý web vyká — nikde se nepřepne na tykání', tyka.length === 0,
  tyka.slice(0, 8).join('\n      ') + (tyka.length > 8 ? `\n      … a dalších ${tyka.length - 8}` : ''));
SLOVNIK.forEach((pravidlo, i) => {
  const n = slovnikNalez[i];
  pravda(`${pravidlo.popis} (správně ${n.spravne}×)`, n.spatne.length === 0,
    n.spatne.slice(0, 6).join('\n      '));
});
pravda('každá hotová věta o selhání říká, co dál', bezCesty.length === 0,
  bezCesty.slice(0, 8).join('\n      ') + (bezCesty.length > 8 ? `\n      … a dalších ${bezCesty.length - 8}` : ''));

console.log('\nJazyk webu');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Jazyk webu: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
