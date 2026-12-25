// Jeden příkaz, který spraví všechno odvozené.
//
// Spuštění:  node scripts/oprav.mjs
//
// Proč: část souborů v repozitáři nikdo nepíše ručně — počítají se z dat.
// Regionální stránky, čísla v úvodu, sitemap, razítka verzí u skriptů
// i sloučené SQL. Když se rozejdou se zdrojem, web tiše lže (úvod hlásil
// 1 954 pozemků, zatímco v datech jich bylo 1 958) nebo se návštěvníkům
// servíruje stará verze skriptu z mezipaměti.
//
// Dřív se to spravovalo třemi různými příkazy a člověk musel vědět, který
// z nich na kterou potíž. Tohle je pustí všechny ve správném pořadí:
// nejdřív se přegenerují stránky, teprve pak se razítkují verze (razítka
// se totiž počítají z obsahu, takže po generování).
//
// Nic tu nerozhoduje podle odhadu — každý krok je přepočet ze zdroje.
// Co přepočítat nejde (text, který napsal člověk), se tu neřeší.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const KROKY = [
  // Před regionálními: hrubé hranice okresů čte kontrola ve formuláři,
  // ne stránky — ale ať je hotová, než se razítkují verze.
  ['generate-okresy-hrube.mjs', 'proředěné hranice okresů pro kontrolu ve formuláři'],
  /* Které nabídky zlevnily — z archivu, pro mapu a výpis. Až za
     robotem a za archivem (scripts/archiv.mjs běží před oprav.mjs,
     viz .github/workflows/update-data.yml), ale PŘED regionálními
     stránkami: nove-pozemky.html z toho souboru čte počet zlevněných do
     dlaždice. Dokud zlevnění běželo až za nimi, nesla stránka číslo
     o jedno sestavení starší — 22. 12. hlásila 268, když modul
     spočítal 339, a chytila to až zkouška. */
  ['generate-zlevneni.mjs', 'které nabídky zlevnily (data/zlevneni.json)'],
  ['generate-region-pages.mjs', 'stránky krajů a okresů, čísla v úvodu, dražby, rozcestník, sitemap'],
  // Až PO regionálních: ty přepisují sitemap celou, tenhle krok se do ní dopisuje.
  /* PŘED generátorem stránek pozemků: ten čte pozemek.html jako
     předlohu, takže očištěný styl zdědí i všech ~2 000 stránek.
     Zdroj s komentáři je css/pozemek-vlozeny.css. */
  ['vloz-styl-pozemku.mjs', 'vložený styl stránky pozemku ze zdroje'],
  ['generate-parcel-pages.mjs', 'vlastní stránka pro každý pozemek (sdílení a vyhledávače)'],
  // Až PO stránkách pozemků: kanál na ně odkazuje, takže musí existovat.
  /* Řezy dat po okresech — vedle celku, pro toho, kdo chce jeden okres.
     Staví se z hotového data/opportunities.json, tedy až za robotem. */
  ['generate-data-rezy.mjs', 'řezy dat po okresech'],
  /* Tenký řez pro stránku „Na co mám?". Až ZA regionálními stránkami:
     bere z nich jméno okresní stránky, aby odkaz nevedl na 404. */
  ['generate-rozpocet.mjs', 'řez pro stránku „Na co mám?" (data/rozpocet.json)'],
  ['generate-rss.mjs', 'kanály s novými pozemky (celostátní a krajské)'],
  ['generate-data-stranka.mjs', 'stránka s popisem dat (data.html)'],
  /* Až ZA generátory (zapisují stránky s vlastní podobou lišty) a PŘED
     sazbou i razítkováním: vkládá text, který se má vysázet, a odkazy,
     které se razítkují. */
  /* Až ZA generátory (ty stránky přepisují celé) a PŘED sazbou: čísla
     se vkládají do textu a ta sazba je má vysázet jako každé jiné. */
  ['cisla-do-textu.mjs', 'počty nabídek, okresů a zdrojů do textu stránek'],
  ['sjednot-hlavicku.mjs', 'jedna lišta pro celý web'],
  ['sjednot-paticku.mjs', 'jedna patička pro celý web'],
  /* Až ZA lištou a patičkou (ty do stránek ikony vkládají) a PŘED
     minifikací: vkládá sadu ikon do stránek a přepisuje tři ikony
     nabídky ve stylopisu, který se pak očišťuje. */
  ['sjednot-ikony.mjs', 'sada ikon do každé stránky'],
  // Až po generátorech: česká sazba se dělá na HOTOVÉM textu, ať platí
  // stejně pro ručně psané stránky i pro 1 995 generovaných.
  ['sazba.mjs', 'nezlomitelné mezery (předložky, čísla s jednotkou)'],
  /* Až ZA sazbou (vkládá kód, ve kterém by nezlomitelná mezera byla
     chyba) a PŘED očištěním i razítkováním: odkaz na js/chyby.js se
     má přepsat na js/min/ a orazítkovat. */
  ['sjednot-hlasic-chyb.mjs', 'odchytávač chyb v hlavičce každé stránky'],
  /* Očištění PŘED razítkem: mění odkazy ve stránkách (styles.css →
     styles.min.css), takže razítko se musí počítat až z výsledku. */
  ['minifikace.mjs', 'očištěný stylopis pro prohlížeč'],
  /* Až PO minifikaci: zkrácený stylopis se staví ze zdroje, ale odkazy
     ve stránkách přepisuje z css/styles.min.css, který vyrobí krok výš. */
  ['rozdel-styly.mjs', 'zkrácený stylopis pro stránky bez mapy'],
  ['orazitkuj-verze.mjs', 'razítka ?v= u skriptů a stylů'],
  /* Až ZA razítkováním a za všemi generátory: hashe v CSP se počítají
     z hotového obsahu vložených skriptů, a razítka ?v= ten obsah
     mění (vložené skripty si samy dotahují další soubory). Kdyby
     tenhle krok běžel dřív, hlavička by hashem nesouhlasila a
     prohlížeč by vlastní skripty stránky zakázal. */
  ['csp.mjs', 'hlavička CSP s hashi vložených skriptů'],
  ['build-sql.mjs', 'sloučené supabase/00-vse.sql'],
  /* Až na konci: tabulka stavu v roadmapě počítá stránky, zkoušky
     i funkce v databázi, takže musí vidět hotový výsledek. */
  ['generate-roadmap-cisla.mjs', 'přepočítaná tabulka stavu v docs/roadmap.md'],
];

/* SESTAVENÍ ŘÍKÁ, CO HO STÁLO ČAS A PAMĚŤ (25. 12.).
   Do dneška vypisovalo jen jména kroků, takže „trvá to dlouho“ byla
   věta bez čísla a o paměti se vědělo jen to, že jednou došla.
   Teď má každý krok u sebe svůj čas a špičku paměti a na konci se
   seřadí podle času — v logu robota update-data to stojí u každého
   běhu, takže se zhoršení poznají dřív, než něco spadne.
   Měří to předsazený scripts/_merak.cjs (VmHWM z /proc), ne odhad. */
const MERENI = path.join(os.tmpdir(), `oprav-mereni-${process.pid}.tsv`);
/* STROP, NA KTERÝ SE KOUKÁ. Runner GitHubu dává Nodu kolem 4 GB
   a přesně na něj 29. 11. najel rozdel-styly.mjs. Tři gigabajty jsou
   varování s rezervou: ještě to běží, ale už je na čase to řešit. */
const MEZ_MB = 3000;
const casy = [];

let selhalo = 0;
for (const [skript, co] of KROKY) {
  process.stdout.write(`• ${co}\n`);
  const zacatek = Date.now();
  try {
    /* STROP HALDY, PROTOŽE JEDEN KROK SE DO VÝCHOZÍHO NEVEJDE (17. 12.).
       Naměřeno: `rozdel-styly.mjs` má na dnešním webu (15 226 stránek)
       špičku 4 191 MB. Runner GitHubu dává Nodu výchozí strop kolem
       4 GB, takže tam V8 umřel na haldě — v logu po něm zbylo jen
       „<--- Last few GCs --->". Od 29. 11. 2026 tím padal každý běh
       robota update-data a web osmnáct dní nedostal nová data.
       Šest gigabajtů je strop, ne spotřeba: runner má 7 GB.
       A UKAZUJE SE, ŽE SPOTŘEBA UŽ DÁVNO TAKOVÁ NENÍ. Od 25. 12. si
       sestavení měří špičku paměti každého kroku (scripts/_merak.cjs)
       a rozdel-styly.mjs má při 16 982 stránkách 258 MB — šestnáctinu
       toho, co tu stálo. Spravilo to 22. 12. průběžné slévání sítek
       (dřív se držela čtyři za každou stránku zvlášť), jen to tady
       nikdo nepřepsal. Strop zůstává jako levelná pojistka: nic nestojí
       a příští takový skluz zachytí varování o špičce o kus níž. */
    const vystup = execFileSync('node',
      ['--max-old-space-size=6144', '-r', path.join(KOREN, 'scripts', '_merak.cjs'),
        path.join(KOREN, 'scripts', skript)], {
        cwd: KOREN, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, OPRAV_MERENI: MERENI },
      });
    for (const r of vystup.split('\n')) if (r.trim()) console.log('    ' + r.trim());
  } catch (e) {
    selhalo++;
    /* CELÝ DŮVOD, NE JEN PRVNÍ ŘÁDEK (17. 12.).
       Stálo tu `.split('\n')[0]` nad `e.stderr || e.message` — a stálo
       to osmnáct dní dat. Robot update-data padal od 29. 11. každých
       šest hodin a v logu po něm zbylo jen
         „✕ cisla-do-textu.mjs spadl: Command failed: node …/cisla-do-textu.mjs"
       a „✕ rozdel-styly.mjs spadl: <--- Last few GCs --->".
       Ani jedno neřekne proč: ten první skript píše svůj důvod přes
       `console.log` na STDOUT, který se tady zahazoval celý, a druhému
       došla paměť, takže podstatné řádky („JavaScript heap out of
       memory") přišly až za tím prvním.
       Vypisuje se proto obojí a víc řádků. Strop je kvůli tomu, aby
       jeden ukecaný skript nezasypal log ostatních kroků; když se
       ořízne, je to vidět. */
    const duvod = [String(e.stdout || '').trim(), String(e.stderr || '').trim()]
      .filter(Boolean).join('\n') || String(e.message || '').trim();
    const radky = duvod.split('\n').filter((r) => r.trim());
    console.log(`    ✕ ${skript} spadl:`);
    for (const r of radky.slice(0, 40)) console.log('      ' + r.trim());
    if (radky.length > 40) console.log(`      … a dalších ${radky.length - 40} řádků`);
  }
  casy.push({ skript, co, s: (Date.now() - zacatek) / 1000 });
}

/* Špičky si kroky zapsaly samy; přiřadí se ke svým řádkům podle jména.
   Když soubor není (není /proc, nebo měřič mlčí), vypíšou se samy časy. */
const spicky = new Map();
try {
  for (const r of fs.readFileSync(MERENI, 'utf8').split('\n')) {
    const [jm, kb] = r.split('\t');
    if (!jm || !kb) continue;
    const mb = Math.round(Number(kb) / 1024);
    if (!(spicky.get(jm) >= mb)) spicky.set(jm, mb);
  }
  fs.unlinkSync(MERENI);
} catch (e) { /* bez měření se jen nevypíše špička */ }

const celkem = casy.reduce((a, b) => a + b.s, 0);
const nejdel = [...casy].sort((a, b) => b.s - a.s).slice(0, 5);
console.log(`\nTrvalo ${celkem.toFixed(0)} s. Nejdél z ${casy.length} kroků:`);
for (const k of nejdel) {
  const mb = spicky.get(k.skript);
  console.log(`    ${k.s.toFixed(1).padStart(6)} s  ${mb ? String(mb).padStart(5) + ' MB  ' : ''}${k.skript}`);
}
const hladovi = [...spicky.entries()].filter(([, mb]) => mb >= MEZ_MB)
  .sort((a, b) => b[1] - a[1]);
if (hladovi.length) {
  console.log(`\n⚠ Paměť u stropu runneru (4 GB) — ${hladovi.length} kroků přes ${MEZ_MB} MB:`);
  for (const [jm, mb] of hladovi) console.log(`    ${String(mb).padStart(5)} MB  ${jm}`);
  console.log('    Tohle padalo 29. 11. a web osmnáct dní nedostal data. Patří přepsat na proud.');
}

if (selhalo) {
  console.log(`\n${selhalo} z ${KROKY.length} kroků neproběhlo.`);
  process.exit(1);
}
console.log('\nHotovo. Co se změnilo, ukáže git status.');
process.exit(0);
