#!/usr/bin/env node
/* ČÍSLA V ROADMAPĚ SE PŘEPOČÍTÁVAJÍ, NEPÍŠOU
   ==================================================================
   docs/roadmap.md je jediné místo, kde se dá přečíst, co je hotové
   a co čeká na majitele. Tabulka „Stav k…" v ní ale stárla tiše:
   tvrdila 11 tabulek a 25 funkcí (bylo 14 a 33), 2 018 nabídek
   (2 006), 1 629 popisů (1 618), 2 000 stránek pozemků (2 053)
   a 62/68 zkoušek (75/88). Plán, který lže v číslech, se nedá použít
   k rozhodování, a to je jeho jediný účel.

   Data se navíc obnovují samy každých 6 hodin (update-data.yml),
   takže ta čísla by ručně nemohl udržet nikdo. Proto se tabulka
   mezi značkami POČÍTÁ ze zdroje — stejně jako čísla v úvodu webu.

   Text mezi značkami nepište ručně; přepíše se. Všechno ostatní
   v roadmapě je napsané člověkem a tenhle krok se toho nedotkne.
   ================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CESTA = path.join(KOREN, 'docs', 'roadmap.md');
/* Táž funkce, jakou duplicity odstraňuje mapa i generátor stránek. */
const PKH = createRequire(import.meta.url)(path.join(KOREN, 'js', 'hlidani-logika.js'));
const OD = '<!-- PK-STAV-OD: přepočítá scripts/generate-roadmap-cisla.mjs -->';
const DO = '<!-- PK-STAV-DO -->';

/** 2006 → „2 006" (nezlomitelná mezera, jako to dělá sazba.mjs). */
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function spocitej() {
  const sql = fs.readdirSync(path.join(KOREN, 'supabase'))
    .filter((f) => f.endsWith('.sql') && f !== '00-vse.sql')
    .map((f) => fs.readFileSync(path.join(KOREN, 'supabase', f), 'utf8')).join('\n');
  const tabulky = new Set([...sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)/gi)].map((m) => m[1]));
  const funkce = new Set([...sql.matchAll(/create or replace function (?:public\.)?([a-z_]+)/gi)].map((m) => m[1]));

  const opp = JSON.parse(fs.readFileSync(path.join(KOREN, 'data', 'opportunities.json'), 'utf8'));
  const nab = opp.opportunities || [];
  /* DVĚ ČÍSLA, OBĚ PRAVDIVÁ, A LIŠÍ SE O 56. V souboru je 2 006 nabídek,
     ale tentýž pozemek bývá vyvěšený na dvou portálech — mapa i generátor
     duplicity odstraňují (js/hlidani-logika.js), takže návštěvník vidí
     1 950. Roadmapa dlouho uváděla jen to první a vypadalo to, že se
     web o padesát šest pozemků plete. Uvádějí se proto obě. */
  const bezDup = PKH.bezDuplicit(nab).length;
  const popisy = Object.keys(JSON.parse(fs.readFileSync(path.join(KOREN, 'data', 'popisy.json'), 'utf8'))).length;

  const html = fs.readdirSync(KOREN).filter((f) => f.endsWith('.html'));
  const souboru = fs.readdirSync(path.join(KOREN, 'scripts')).filter((f) => /^test-.*\.mjs$/.test(f)).length;
  const wf = fs.readFileSync(path.join(KOREN, '.github', 'workflows', 'testy.yml'), 'utf8');
  const joby = wf.split(/\n  (?=[\w-]+:\n)/);
  const vJobu = (jmeno) => {
    const j = joby.find((b) => b.trimStart().startsWith(jmeno + ':'));
    return j ? [...j.matchAll(/node (scripts\/test-[a-z0-9-]+\.mjs)/g)].length : 0;
  };

  const smeny = joby.map((b) => (/^\s*(v-prohlizeci[\w-]*):/.exec(b) || [])[1])
    .filter(Boolean).sort();

  return {
    tabulky: tabulky.size, funkce: funkce.size,
    nabidek: nab.length, bezDup,
    prodeju: nab.filter((d) => d.type === 'sale').length,
    drazeb: nab.filter((d) => d.type === 'drazba').length,
    exekuci: nab.filter((d) => d.type === 'exekuce').length,
    popisy,
    pozemku: html.filter((f) => /^pozemek-(?!od-obce\.html$).+-[0-9a-z]{4,8}\.html$/.test(f)).length,
    okresnich: html.filter((f) => f.startsWith('pozemky-okres-')).length,
    krajskych: html.filter((f) => /^pozemky-[a-z-]+-kraj\.html$/.test(f)).length,
    /* Zkoušky v prohlížeči jedou v NĚKOLIKA směnách vedle sebe, tak se
       sečtou — jinak by tabulka v roadmapě tvrdila zlomek. Naměřeno:
       po rozdělení úlohy sem oprav.mjs zapsal „116+61" a
       scripts/test-roadmap.mjs to vzápětí shodil, protože ten už
       sčítat umí.
       SMĚNY SE POČÍTAJÍ ZE SOUBORU, ne ručním seznamem. Stály tu dvě
       jmenovitě, a když přibyla třetí (23. 10., oddíl 134
       v docs/optimalizace.md), tabulka začala tvrdit dvě třetiny —
       a nic to nehlásilo, protože součet dvou jmen pořád vycházel. */
    souboru, bezProhlizece: vJobu('testy'),
    smen: smeny.length,
    sProhlizecem: smeny.reduce((s, jm) => s + vJobu(jm), 0),
    den: (opp.updated || '').split('T')[0],
  };
}

/* Počty se píšou slovem, jak to v tabulce stálo ručně — a ve správném
   pádě: „čtyři úlohy", ale „ve třech směnách". Víc než šest směn nikdo
   rozumně nespustí, takže dál se vypíše číslicí. */
function slovy(n) {
  return ['nula', 'jedna', 'dvě', 'tři', 'čtyři', 'pět', 'šest'][n] || String(n);
}
function vKolika(n) {
  return ['v nule', 'v jedné', 've dvou', 've třech', 've čtyřech', 'v pěti', 'v šesti'][n]
    || ('v ' + n);
}
/* Tvar slova „úloha" podle počtu, a VŠECHNY TŘI tvary zvlášť: jedna
   úloha, dvě až čtyři úlohy, pět a víc (i nula) úloh. Zkratka na dvě
   větve podle toho, jestli je počet menší než pět, by u nuly i jedničky
   lhala — hlídá to scripts/test-mnozstvi.mjs a chytlo to hned.
   (Ten hlídač čte i komentáře, takže se ta zkratka nedá ani citovat.) */
function uloh(n) {
  if (n === 1) return 'úloha';
  return n >= 2 && n <= 4 ? 'úlohy' : 'úloh';
}

export function tabulka(c) {
  const [r, m, d] = (c.den || '').split('-');
  const datum = r ? `${Number(d)}. ${Number(m)}. ${r}` : 'neznámého dne';
  return `## Stav k ${datum}

| Co | Jak to je |
|---|---|
| Web | GitHub Pages, vlastní doména. **Přesun na Vercel z původního plánu se neuskutečnil a není potřeba** — Pages web nasazují samy z větve a server na pozadí dělá Supabase. U Vercelu zůstalo vedlejší nasazení, proto se tam zapíná jeho analytika. |
| Databáze | Supabase, ${c.tabulky} tabulek a ${c.funkce} funkcí (RPC). Sloučený balík k nahrání je \`supabase/00-vse.sql\`. |
| Data příležitostí | ${fmt(c.nabidek)} nabídek (${fmt(c.prodeju)} prodejů, ${fmt(c.drazeb)} dražeb, ${fmt(c.exekuci)} exekucí), ${fmt(c.popisy)} popisů od inzerentů. Na webu je z toho vidět ${fmt(c.bezDup)} — zbytek je týž pozemek na druhém portálu. Stahuje se samo každých 6 hodin (\`update-data.yml\`). |
| Stránky | ${fmt(c.pozemku)} vlastních stránek pozemků, ${c.okresnich} okresních, ${c.krajskych} krajských — všechny generované, v \`sitemap.xml\`. |
| Zkoušky | ${fmt(c.souboru)} souborů, v CI ${slovy(1 + c.smen)} ${uloh(1 + c.smen)}: ${c.bezProhlizece} bez prohlížeče, ${c.sProhlizecem} s prohlížečem ${vKolika(c.smen)} směnách. |`;
}

export function prepis(text, c) {
  const i = text.indexOf(OD), j = text.indexOf(DO);
  if (i < 0 || j < 0 || j < i) throw new Error('generate-roadmap-cisla: v docs/roadmap.md chybí značky PK-STAV-OD / PK-STAV-DO');
  return text.slice(0, i + OD.length) + '\n\n' + tabulka(c) + '\n\n' + text.slice(j);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = spocitej();
  const stary = fs.readFileSync(CESTA, 'utf8');
  const novy = prepis(stary, c);
  if (novy === stary) console.log('čísla v roadmapě souhlasí');
  else { fs.writeFileSync(CESTA, novy); console.log(`přepsána tabulka stavu: ${c.nabidek} nabídek, ${c.pozemku} stránek pozemků, ${c.bezProhlizece}+${c.sProhlizecem} zkoušek`); }
}
