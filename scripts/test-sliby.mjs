// Test: platí, co web slibuje?
//
// Spuštění: node scripts/test-sliby.mjs
//   (potřebuje playwright-core; v sandboxu navíc PW_CHROMIUM=cesta/k/chrome
//    a PK_LEAFLET_DIR=cesta/k/leaflet/dist)
//
// Ostatní testy hlídají, jestli web funguje. Tenhle hlídá něco jiného:
// jestli mluví pravdu. Slib, který se rozejde se skutečností, nespadne —
// jen tiše lže, a to se pozná až tehdy, když na něj někdo spolehne.
//
// Každá kontrola sem patří jen tehdy, když je na webu napsaná jako slib
// člověku. Ne „co by bylo hezké", ale „co jsme slíbili".
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { hlasPad } from './zkouska-pad.mjs';
import { otevriPanel } from './rozbal-hledani.mjs';

const { BASE } = await import('./falesna-supabase-chat.mjs');
await new Promise((r) => setTimeout(r, 300));

const KOREN = new URL('..', import.meta.url).pathname;
let ok = 0, chyb = 0;
const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Sliby', zpravy);
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}
import { spuPosledniPocet } from './vzorek-urednich-cen.mjs';
const cti = (f) => readFileSync(path.join(KOREN, f), 'utf8');
const idx = cti('index.html');
/* TABULKA ZDROJŮ JE OD 27. 12. NA „ODKUD DATA BEREME" (data.html),
   ne na úvodní stránce — majitel ji z úvodu vyhodil, protože zabírala
   celou obrazovku telefonu. Kontroly nad ní zůstávají beze změny, jen
   čtou jiný soubor. */
const dat = cti('data.html');
const data = JSON.parse(cti('data/opportunities.json'));
const nabidky = data.opportunities || [];

/* ---- 1) „Z veřejných zdrojů: evidence dražeb, SPÚ, inzertní portály" ---- */
{
  const ma = (re) => nabidky.some((o) => re.test(String(o.extra || '')) );
  const drazby = nabidky.filter((o) => o.type === 'drazba' || o.type === 'exekuce').length;
  pravda('slibované zdroje opravdu dodávají data — evidence dražeb', drazby > 0, `dražeb a exekucí: ${drazby}`);
  /* SPÚ SMÍ BÝT NA NULE — AŤ TO STRÁNKA ŘEKNE. Úřad prodává podle § 12
     jen ve vyhlášených kampaních a 22. 12. žádná prodejní neběží
     (nejbližší začíná 2027-03-12) — doloženo týž hlídkou zdrojů, kterou
     čte scripts/vzorek-urednich-cen.mjs. Žádat za těch okolností aspoň
     jednu nabídku znamená žádat po webu, ať si ji vymyslí. Hlídá se
     proto to, co je doopravdy slib: buď zdroj dodává, nebo u něj na
     stránce stojí nula — a člověk nechodí marně. */
  const spuDodava = ma(/SPÚ|státní půd/i);
  const spuCip = /data-zdroj="SPÚ"[\s\S]{0,400}?data-pk-cislo="zdroj:SPÚ">([\d\s\u00a0]*)</.exec(dat);
  const spuNapsano = spuCip ? Number(String(spuCip[1]).replace(/[\s\u00a0]/g, '') || '0') : null;
  pravda('… Státní pozemkový úřad — dodává, nebo u něj stránka píše nulu',
    spuDodava || spuNapsano === 0,
    spuCip
      ? `v datech není nabídka od SPÚ a čip hlásí ${spuNapsano} — buď jedno, nebo druhé lže`
      : 'čip SPÚ se na úvodu nenašel, není tedy čím měřit');
  if (!spuDodava) {
    zpravy.push(`    · pozn.: SPÚ nemá v datech ani jednu nabídku; hlídka zdrojů hlásí `
      + `${spuPosledniPocet()} — úřad zrovna nemá vyhlášenou prodejní kampaň`);
  }
  pravda('… inzertní portály', ma(/Bezrealitky|Farmy/i),
    'v datech není jediný inzerát z portálu, přestože je web uvádí jako zdroj');

  /* „6 veřejných zdrojů" je v úvodu napsané natvrdo, kdežto seznam pod ním
     se vypisuje po jednom. Čísla se rozejdou tiše: přibude zdroj, číslo
     zůstane — a web tvrdí něco, co si sám pod tím vyvrací. */
  const cipu = (dat.match(/class="source-chip[^"]*" data-zdroj=/g) || []).length;
  /* ČÍSLO UŽ NENÍ NAPSANÉ RUKOU, A PŘESTO SE MŮŽE ROZEJÍT.
     Do 10. 11. stálo v úvodu „<b>5</b> <span>veřejných zdrojů" natvrdo
     a seznam pod ním měl taky pět čipů — jenže zdrojů bylo osm, takže
     obojí lhalo shodně a kontrola to nepoznala: porovnávala dvě čísla,
     z nichž ani jedno nepocházelo z dat.
     Teď počet doplňuje sestavení značkou data-pk-cislo="zdroje" z týchž
     dat jako mapu, takže se rozejít může UŽ JEN seznam pod ním: někdo
     přidá zdroj do robota a zapomene na řádek v panelu. Přesně to tahle
     kontrola hlídá dál, jen druhou stranu rovnice bere odjinud.
     Číslo se čte i s nedělitelnou mezerou tisíců („1 024"), kterou tam
     sazba dává; proto se před porovnáním odstraní. */
  const napsano = /data-pk-cislo="zdroje"[^>]*>([\d  ]+)</.exec(idx);
  if (napsano) napsano[1] = napsano[1].replace(/[\s ]/g, '');
  /* ČÍSLO V ÚVODU ŘÍKÁ „zdrojů NA JEDNÉ MAPĚ", TEDY TĚCH, KTERÉ
     DODÁVAJÍ. Sestavení ho počítá z dat (cisla-do-textu.mjs: počet
     různých `zdroj` v mapa.json), kdežto čipů je tolik, kolik zdrojů
     SLEDUJEME — a to nemusí být totéž: 22. 12. sedm dodávalo a osmý
     (SPÚ) měl nulu, protože úřad zrovna neprodává. Rovnost „číslo =
     počet čipů" by za těch okolností šla splnit jen tak, že by se
     uspaný zdroj ze seznamu smazal — a člověk by už nevěděl, že ho
     hlídáme. Porovnává se tedy s čipy, u kterých stránka píše nenulový
     počet, a zvlášť se hlídá, že žádný čip nezůstal bez čísla. */
  const cipyCisla = [...dat.matchAll(/class="source-chip[^"]*" data-zdroj="([^"]+)"[\s\S]{0,500}?data-pk-cislo="zdroj:[^"]*">([\d\s\u00a0]*)</g)]
    .map((m) => ({ zdroj: m[1], kolik: Number(String(m[2]).replace(/[\s\u00a0]/g, '') || '0') }));
  const dodavajici = cipyCisla.filter((c) => c.kolik > 0).length;
  pravda(`každý čip má u sebe počet (${cipyCisla.length} z ${cipu})`,
    cipyCisla.length === cipu,
    `${cipu - cipyCisla.length} čipů je bez čísla — pak není poznát, který zdroj zrovna nic nemá`);
  /* ÚVODNÍ ČÍSLO UŽ NA ÚVODNÍ STRÁNCE NENÍ. Stálo v pásu „Proč
     Parcelka" („7 zdrojů na jedné mapě") a ten pás majitel 23. 12.
     nechal odstranit celý. Porovnání se proto dělá jen tehdy, když
     číslo na stránce JE — kdyby se někam vrátilo, hlídá se dál, že
     sedí s čipy. Co zůstává bezpodmínečně: každý čip má u sebe svůj
     počet (kontrola nad tímhle) a aspoň jeden zdroj dodává, takže se
     neměří prázdno. */
  if (napsano) {
    pravda('počet zdrojů v úvodu sedí s čipy, které dodávají',
      Number(napsano[1]) === dodavajici,
      `napsáno ${napsano[1]}, čipů s nenulovým počtem ${dodavajici} (vypsaných zdrojů ${cipu})`);
  }
  pravda(`a aspoň jeden zdroj dodává (${dodavajici} z ${cipu})`,
    dodavajici > 0, 'žádný čip nemá nenulový počet — pak se měří prázdno');

  /* Počet sám o sobě nestačí: dal se nafouknout tím, co zdroj NENÍ. Mezi
     šesti zdroji stál katastr nemovitostí — jenže z něj nepřichází ani
     jedna nabídka, je to ÚŘEDNÍ OVĚŘENÍ toho, co jsme našli jinde.
     Zdroj je to, odkud data tečou; nástroj na ověření patří vedle, ne
     do počtu. */
  const rada = dat.slice(dat.indexOf('<ul class="zdr-tab">'));
  const seznamZdroju = rada.slice(0, rada.indexOf('</ul>') + 5);
  pravda('mezi zdroji nestojí nástroj na ověřování',
    !/katast/i.test(seznamZdroju),
    'katastr je vypsaný jako zdroj nabídek — z katastru ale žádná nabídka nepřichází');

  /* U každého zdroje svítí odznak „kolik naposledy přinesl". Ten odznak
     se k čipu páruje přes data-zdroj — a když klíč nesedí se jménem
     v datech, odznak buď zmizí, nebo (hůř) ukáže počet CIZÍHO zdroje.
     Přesně to se stalo, když se párovalo hádáním z názvu: „Centrální
     evidence veřejných dražeb" zůstala bez čísla a „Nucené dražby"
     ukazovaly její počet. Nic nespadlo, jen web lhal číslem. */
  const klice = [...dat.matchAll(/class="source-chip[^"]*" data-zdroj="([^"]+)"/g)].map((m) => m[1]);
  const vData = (data.sources || []).map((z) => z.nazev);
  pravda('každý vypsaný zdroj má klíč ke svému stavu', klice.length === cipu,
    `čipů ${cipu}, z toho s klíčem ${klice.length}`);
  const neznam = klice.filter((k) => vData.indexOf(k) === -1);
  pravda('a ten klíč v datech opravdu existuje', neznam.length === 0,
    `web se ptá na zdroje ${neznam.join(', ')}, data znají ${vData.join(', ')}`);

  /* JMÉNO ČIPU NESMÍ ZÚŽIT TO, CO ZDROJ OPRAVDU DODÁVÁ.
     U čipu zdroje „OK dražby" stálo „Nucené dražby (exekuce)". Naměřeno:
     ten zdroj dodává 81 nabídek, z toho 53 BĚŽNÝCH dražeb a 28 nucených
     — dvě třetiny tedy čip pojmenoval opačně. Kdo hledá dražbu a přečte
     si „nucené dražby (exekuce)", ten zdroj přeskočí.

     Hlídá se to jen u zdrojů, které se dají v datech poznat (jejich
     jméno stojí v poli `extra`). Zdroj, který se v datech nepodepisuje,
     tahle kontrola přeskočí — a je to tak napsané, aby se to nedalo
     splést s „prošlo to". */
  const cipText = {};
  for (const m of rada.matchAll(/data-zdroj="([^"]+)"[^>]*>(?:<[^>]*>)*([^<]*)/g)) cipText[m[1]] = m[2];
  let hlidano = 0;
  for (const [zdroj, popis] of Object.entries(cipText)) {
    const sve = nabidky.filter((o) => String(o.extra || '').indexOf(zdroj) !== -1);
    if (!sve.length) continue;                      // zdroj se v datech nepodepisuje
    hlidano++;
    const typy = new Set(sve.map((o) => o.type));
    const p = popis.toLowerCase();
    if (typy.has('drazba') && typy.has('exekuce')) {
      const bezna = sve.filter((o) => o.type === 'drazba').length;
      /* POZOR NA SLOVO, KTERÉ ZUŽUJE. Napoprvé tu stálo „jméno musí
         zmínit obojí" — a to původní „Nucené dražby (exekuce)" obě
         slova obsahuje, takže sabotáž prošla a kontrola byla slepá.
         Vadí přívlastek: „NUCENÉ dražby" běžné dražby vylučuje, i když
         se slovo „dražby" ve jméně vyskytuje. */
      pravda(`čip „${popis.trim()}" nezamlčuje běžné dražby (${bezna} z ${sve.length})`,
        /dražb/.test(p) && !/nucen[^\s]*[\s\u00a0]+dražb/.test(p),
        'zdroj dodává i běžné dražby, ale jméno čipu je zužuje na nucené');
    }
  }
  pravda(`u kolika zdrojů se to dalo změřit: ${hlidano}`, hlidano >= 1,
    'žádný zdroj se v datech nepodepisuje — kontrola jmen čipů neměří nic');
}

/* ---- 2) „Pokrýváme celou Českou republiku" ---- */
{
  const src = cti('js/main.js');
  const OKRES_KRAJ = Function('return {' + /var OKRES_KRAJ = \{([\s\S]*?)\n  \};/.exec(src)[1] + '}')();
  const kraje = new Set(nabidky.map((o) => OKRES_KRAJ[o.okres]).filter(Boolean));
  const vsechny = ['Praha','Středočeský','Jihočeský','Plzeňský','Karlovarský','Ústecký','Liberecký',
    'Královéhradecký','Pardubický','Vysočina','Jihomoravský','Olomoucký','Zlínský','Moravskoslezský'];
  const chybi = vsechny.filter((k) => !kraje.has(k));
  pravda('„celá ČR" znamená opravdu všech 14 krajů', chibiPrazdne(chybi), 'bez dat: ' + chybi.join(', '));
}
function chibiPrazdne(a) { return a.length === 0; }

/* ---- 3) „Neukazujeme osobní údaje vlastníků" ---- */
{
  const podezrela = new Set();
  for (const o of nabidky) for (const k of Object.keys(o)) {
    if (/jmeno|name|prijmeni|telefon|phone|email|mail|vlastnik|owner|rodne|ico/i.test(k)) podezrela.add(k);
  }
  pravda('veřejná data nenesou jméno ani kontakt na vlastníka',
    podezrela.size === 0, 'pole: ' + [...podezrela].join(', '));
}

/* ---- 4) „Robot prochází zdroje každých 6 hodin (4× denně)" ---- */
{
  const wf = cti('.github/workflows/update-data.yml');
  const cron = (/cron:\s*'([^']+)'/.exec(wf) || [])[1] || '';
  pravda('plán robota odpovídá tomu, co web slibuje', cron === '0 */6 * * *',
    `ve workflow stojí „${cron}", na webu „každých 6 hodin (4× za den)"`);
}

/* ---- 5) „U každé lokality vidíte, kdy proběhla poslední aktualizace" ---- */
{
  if (/kdy proběhla poslední aktualizace/.test(idx)) {
    const lokality = readdirSync(KOREN).filter((f) => /^pozemky-(okres-.+|.+-kraj)\.html$/.test(f));
    const bez = lokality.filter((f) => !/naposledy zkontrolovány/.test(cti(f)));
    pravda('každá krajská a okresní stránka říká, kdy se zdroje kontrolovaly',
      bez.length === 0, `${bez.length} z ${lokality.length} stránek to neříká`);
  }
}

/* ---- 6) „Slovníček vysvětluje každý pojem" ---- */
{
  const usek = idx.slice(idx.indexOf('id="slovnicek"'));
  const slovnik = usek.slice(0, usek.indexOf('</section>'));
  /* Úroveň nadpisu se tu nesmí hádat: pojmy byly h4, od 13. 10. jsou h3
     (osnova úvodní stránky skákala h2 → h4). Zkouška hledá HESLO, ne
     úroveň, takže bere h2 až h4 — jinak by při každém srovnání osnovy
     ohlásila, že slovníček pojmy nevysvětluje, a přitom vysvětluje. */
  const hesla = [...slovnik.matchAll(/<h([2-4])>([^<]+)<\/h\1>/g)].map((m) => m[2].toLowerCase());
  const zdroje = ['index.html', 'js/radce.js', 'js/main.js', 'js/pozemek.js'].map(cti).join(' ').toLowerCase();
  // Odborné výrazy, které web sám používá v textech pro lidi.
  const vyrazy = [
    ['spoluvlastnick', 'spoluvlastnický podíl'], ['věcné břemeno', 'věcné břemeno'],
    ['list vlastnictví', 'list vlastnictví'], ['vyvolávací cen', 'vyvolávací cena'],
    ['dražební jistot', 'dražební jistota'], ['dražební vyhlášk', 'dražební vyhláška'],
    ['příklep', 'příklep'], ['územní plán', 'územní plán'],
    ['orná půda', 'orná půda'], ['ostatní plocha', 'ostatní plocha'],
  ];
  const nevysvetlene = vyrazy
    .filter(([hledat]) => zdroje.includes(hledat))
    .filter(([, heslo]) => !hesla.some((h) => h.includes(heslo.slice(0, 8)) || heslo.includes(h.slice(0, 8))))
    .map(([, heslo]) => heslo);
  pravda('slovníček vysvětluje odborné výrazy, které web sám používá',
    nevysvetlene.length === 0,
    `nevysvětlené: ${nevysvetlene.join(', ')} — a přitom web slibuje „vysvětlíme každý pojem"`);
}

/* ---- 6b) Slovníček neslibuje data, která nemáme ---- */
/* „Insolvence" je ve slovníčku vysvětlená, ale mezi zdroji žádný
   insolvenční rejstřík není — a v datech není ani jedna nabídka
   z insolvence. Vysvětlený pojem se přitom čte jako nabídka („tohle tu
   najdete"), takže se u něj musí rovnou říct, proč ho tu nenajdete.
   Až se insolvenční rejstřík mezi zdroje přidá, tahle kontrola se sama
   vypne — hlídá totiž jen ten rozpor, ne konkrétní větu. */
{
  const zInsolvence = nabidky.filter((o) => /insolven/i.test(JSON.stringify(o))).length;
  const usek = idx.slice(idx.indexOf('id="slovnicek"'));
  const heslo = /<h([2-4])>Insolvence<\/h\1>\s*<p>([^<]*)<\/p>/.exec(usek.slice(0, usek.indexOf('</section>')));
  if (heslo && zInsolvence === 0) {
    pravda('slovníček přiznává, že insolvenční rejstřík neprocházíme',
      /neprochází|nesledujeme|mezi zdroji není/i.test(heslo[2]),   // [1] je číslo úrovně, text je [2]
      'insolvence je vysvětlená jako by to byl jeden z druhů nabídek, ale ani jedna taková v datech není a rejstřík mezi zdroji nestojí');
  }
}

/* ---- 6c) „Bez registrace" nesmí platit na to, co účet vyžaduje ---- */
/* Web zve „zdarma a bez registrace" a hned vedle má tlačítko „Přidat
   pozemek". Jenže formulář se neukáže, dokud není účet — kdo tedy slib
   vztáhl na celý web (a proč by ne, nikde nestála hranice), narazil na
   přihlašovací dveře, o kterých mu nikdo neřekl. Tohle nespadne a
   v logu se to neobjeví: prostě se otočí a odejde.
   Kontrola se váže na SKUTEČNOST, ne na text: platí, jen dokud
   pridat.html opravdu má přihlašovací bránu. Až se přidávání otevře
   i bez účtu, vypne se sama. */
{
  const pridat = cti('pridat.html');
  const brana = /id="auth-gate"/.test(pridat);
  if (brana) {
    /* a) Na stránce přidání se o účtu musí dozvědět dřív, než na bránu
          narazí — tedy ještě v úvodu, ne až v ní samotné. */
    /* Jen úvod stránky, ne hlavička: v navigaci stojí „Nepřihlášeno"
       a to by kontrolu splnilo, ať v úvodu stojí cokoli. A jen to, co je
       VIDĚT: komentář „Přihlášení (ochrana proti spamu)" v kódu splnil
       kontrolu taky, přestože ho člověk nikdy nespatří. Obojí se ukázalo
       sabotáží — věty o účtu se odebraly a test dál mlčel. */
    const odKud = pridat.indexOf('class="add-hero"');
    const uvod = pridat.slice(odKud, pridat.indexOf('id="auth-gate"'))
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ');
    pravda('stránka přidání řekne o účtu dřív, než na něj narazíte',
      /účet|účtu|přihlá|e-mail a heslo/i.test(uvod),
      'úvod slibuje pár minut a formulář, ale o nutném účtu mlčí až do chvíle, kdy se místo formuláře ukážou přihlašovací dveře');

    /* b) A hlavní stránka, ze které se na přidání chodí, to musí říct
          taky — právě tam vzniká dojem „bez registrace". */
    pravda('a hlavní stránka přiznává, kde účet potřeba je',
      /účet[^<]{0,120}(přidat|inzerát|nabídk)|(?:přidat|inzerát|nabídk)[^<]{0,120}účet/i.test(idx),
      'index.html třikrát opakuje „bez registrace" a nikde neřekne, že na vlastní inzerát účet potřeba je');
  }

  /* c) Nikde nesmí stát slib „bez registrace" ve větě, která zároveň
        mluví o přidání vlastní nabídky. */
  const stranky = readdirSync(KOREN).filter((f) => f.endsWith('.html') && !f.startsWith('pozemek-') && !f.startsWith('pozemky-'));
  const spatne = [];
  for (const soubor of stranky) {
    const text = cti(soubor).replace(/<[^>]+>/g, ' ');
    for (const veta of text.split(/[.!?]\s/)) {
      if (/bez registrace|bez přihlášení|žádná registrace/i.test(veta)
        && /(přid(at|ejte|ání)|vlož|inzerát)/i.test(veta)) spatne.push(`${soubor}: „${veta.trim().slice(0, 90)}"`);
    }
  }
  pravda('nikde se „bez registrace" neslibuje u přidávání nabídek',
    spatne.length === 0, spatne.slice(0, 3).join(' | '));
}

/* ---- 6d) Otázky v datech pro Google sedí s otázkami na stránce ---- */
/* Strukturovaná data se do vyhledávače dostanou dřív než člověk na
   stránku. Když se rozejdou, Google ukazuje odpověď, která na webu není
   — a nikdo to nevidí, protože se na stránce nic nezmění. */
{
  /* JEN OTÁZKY, NE KAŽDÉ „summary" NA STRÁNCE. Hledalo se tu
     `<summary>` kdekoli v index.html — a od přestavby nabídky
     (14. 10.) má výsuvný šuplík oddíly, a ty jsou taky
     `<details><summary>`. Zkouška pak za otázky vzala „Pozemky",
     „Příležitosti" a „Rádce", ohlásila 12 otázek proti 9 napsaným
     a tři „otázky, které chybí ve strukturovaných datech". Nic z toho
     nebyla pravda. Otázky se poznají podle své vlastní třídy. */
  const videt = [...idx.matchAll(/<details class="faq-item"[^>]*>\s*<summary>([^<]+)<\/summary>/g)]
    .map((m) => m[1].trim());
  const proStroj = [...idx.matchAll(/"@type":"Question","name":"((?:[^"\\]|\\.)*)"/g)]
    .map((m) => m[1].replace(/\\"/g, '"').trim());
  const chybi = proStroj.filter((q) => !videt.includes(q));
  const navic = videt.filter((q) => !proStroj.includes(q));
  pravda('otázky pro vyhledávač jsou i na stránce', chybi.length === 0,
    `jen ve strukturovaných datech: ${chybi.join(' | ')}`);
  pravda('a žádná na stránce nechybí ve strukturovaných datech', navic.length === 0,
    `jen na stránce: ${navic.join(' | ')}`);
  /* POČET OTÁZEK JE OD §315 V ROZBALOVACÍM ŘÁDKU, NE V PÁSCE.
     Oddíl častých dotazů se složil do <details class="dv"> (úkol #205),
     takže pásek `rail-mark` s `rm-n`/`rm-l` zmizel a počet stojí
     v <summary> jako `dv-n` + `dv-c`. Hledalo se tu pořád to staré
     a hlásilo „napsáno ?" — vada zkoušky, ne stránky; na stránce
     počet celou dobu je (naměřeno: „Na co se lidé ptají nejčastěji
     9 otázek" zavřené i otevřené). */
  const napsano = /<span class="dv-n[^"]*">(\d+)<\/span>\s*<span class="dv-c">otázek/.exec(idx);
  pravda('a počet u nadpisu sedí', !!napsano && Number(napsano[1]) === videt.length,
    `napsáno ${napsano ? napsano[1] : '?'}, otázek ${videt.length}`);
}

/* ---- 6e) U nabídky od majitele stojí varování před zálohou ---- */
/* Inzerát od majitele se veze na důvěře, kterou web staví jinde: všude
   odkazuje na katastr, dražební vyhlášky a úřední zdroje. Podvod
   „pošlete zálohu, pozemek je váš" přesně tuhle důvěru kupuje — opsat
   cizí parcelu z katastru a připsat vlastní telefon umí každý.
   Věta proto musí stát u KONTAKTU, ne v podmínkách.

   BÝVALY TU TŘI KONTROLY, teď je jedna. Varování se dřív skládalo na
   dvou místech — na stránce pozemku a v panelu nad mapou — a hlídalo se
   i to, že je na obou doslova stejné. Panel je pryč (nikdy se neotevřel),
   takže zbylo jedno místo a není co porovnávat. Kdyby varování někdy
   přibylo na druhou obrazovku, patří sem kontrola shody zpátky. */
{
  const poz = cti('js/pozemek.js');
  const vyber = (t, tr) => {
    const m = new RegExp('class="' + tr + '" role="note">([^<]+)<').exec(t);
    return m ? m[1] : '';
  };
  const naStrance = vyber(poz, 'pz-pozor');
  pravda('u nabídky od majitele stojí varování před zálohou', /zálohu/i.test(naStrance),
    naStrance.slice(0, 80));
  /* Slibovat ověřování, které neděláme, by bylo horší než mlčet. */
  pravda('a neslibuje se v něm ověřování, které neděláme',
    /neověřujeme|neověřuje/i.test(naStrance), naStrance.slice(0, 120));
}

/* ---- 6f) Slib o zveřejnění musí odpovídat databázi ---- */
/* Tahle kontrola se od začátku váže na SKUTEČNOST, ne na přání — a
   2. 11. se skutečnost obrátila (§328, na majitelův příkaz): create_listing
   už nic neodkládá, takže se obrací i slib. Dřív se hlídalo, že stránka
   nezamlčuje čekání; teď se hlídá, že neslibuje kontrolu, kterou nic
   nedělá. Pár drží v OBOU směrech: kdyby se čekání do databáze vrátilo,
   padne první kontrola a ukáže právě na tyhle texty. */
{
  const sql = cti('supabase/00-vse.sql');
  const bezKomentaru = sql.split('\n').map((r) => r.replace(/--.*$/, '')).join('\n');
  const odklada = /novy_stav := 'pending'/.test(bezKomentaru)
    || /kdy_verejne := now\(\) \+ interval/.test(bezKomentaru);
  pravda('databáze zveřejní inzerát hned (nic neodkládá)', !odklada,
    'create_listing zakládá řádek jako pending nebo mu odkládá public_at — pak ale musí stránka přidání říct, že se čeká');
  const pridat = cti('pridat.html').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');
  if (!odklada) {
    pravda('a stránka přidání to tak i říká („hned po odeslání")',
      /hned po odeslání/i.test(pridat),
      'inzerát jde na mapu hned, ale stránka to nikde neslibuje — prodávající to neví');
    pravda('a neslibuje kontrolu, kterou nikdo nedělá',
      !/(si\s+(napřed\s+)?projdeme|čeká\s+na\s+kontrolu)/i.test(pridat),
      'stránka slibuje ruční prohlédnutí, které v databázi nic nedělá');
  }
}

/* ---- 7) Placené se nenabízí, dokud se nedá zaplatit ---- */
{
  const pridat = cti('pridat.html');
  const blok = /<div class="add-boost"([^>]*)>/.exec(pridat);
  if (blok) {
    pravda('placené zvýraznění se nenabízí, dokud platba nefunguje',
      /\bhidden\b/.test(blok[1]),
      'formulář ukazuje cenovku u funkce, kterou nejde zaplatit');
  }
}

/* ================= v prohlížeči ================= */
const LEAFLET = process.env.PK_LEAFLET_DIR || '';
const kde = process.env.PW_CHROMIUM || '';
const prohlizec = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, kde ? { executablePath: kde } : {}));
const PRAZDNA = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Prohlížeč bez jediného přihlášení — přesně tak, jak web slibuje. */
async function host(inzeraty, prilezitosti) {
  const ctx = await prohlizec.newContext({ bypassCSP: true,  serviceWorkers: 'block', viewport: { width: 1280, height: 900 },
    locale: 'cs-CZ', permissions: [], reducedMotion: 'reduce' });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    if (LEAFLET && /unpkg\.com\/leaflet@/.test(r.request().url())) {
      const f = path.join(LEAFLET, path.basename(u.pathname));
      if (existsSync(f)) return r.fulfill({ status: 200,
        contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) });
    }
    if (r.request().resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PRAZDNA });
    return r.abort();
  });
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.PK_SUPABASE_URL='${BASE}';window.PK_SUPABASE_KEY='anon';` }));
  if (inzeraty) {
    await ctx.route('**/rest/v1/rpc/public_listings*', (r) => r.fulfill({ status: 200,
      contentType: 'application/json', body: JSON.stringify(inzeraty) }));
  }
  /* Druhý volitelný vstup: nabídky od ROBOTA (data/opportunities.json).
     Přes `inzeraty` se podstrčit nedají — ty jdou cestou pro inzeráty od
     lidí a dostanou type:'majitel'. Kategorie jako obecní záměr tedy jinak
     než tudy do stránky nepropadne. */
  if (prilezitosti) {
    await ctx.route('**/data/{opportunities,mapa}.json*', (r) => r.fulfill({ status: 200,
      contentType: 'application/json',
      body: JSON.stringify(Object.assign({}, data, { opportunities: prilezitosti })) }));
  }
  await ctx.route(`${BASE}/index.html`, async (r) => {
    const o = await r.fetch();
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8',
      body: (await o.text()).replace(/\s+integrity="[^"]*"/g, '') });
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4200);
  return { ctx, p };
}

/* ---- 8) „Zdarma a bez registrace: mapa, filtry, hledání, uložené" ---- */
{
  const { ctx, p } = await host(null);
  const prihlasen = await p.evaluate(() => {
    try { return !!JSON.parse(localStorage.getItem('pk_auth') || 'null'); } catch (e) { return false; }
  });
  pravda('nic z toho nevyžaduje přihlášení', prihlasen === false, 'v prohlížeči je uložené přihlášení');

  /* MAPA SE MĚŘÍ DŘÍV, NEŽ SE ROZEVROU VŠECHNY ROZBALOVAČKY.
     Kontroly níž potřebují otevřený panel filtrů, takže blok začínal
     tím, že otevřel každý <details> na stránce. Jenže otevřený panel
     filtrů si na širokém okně BERE MÍSTO MAPY — změřeno 22. 12. na
     1280×900: rám mapy 507 px, s otevřeným panelem 0 px, po zavření
     zase 507 a Leaflet si uvnitř drží 845×507 po celou dobu, takže se
     nic nerozbíjí. Zkouška tedy měřila mapu ve stavu, kdy je schovaná
     záměrně, a hlásila, že mapa bez účtu nejde prohlížet.
     Měří se proto na stránce tak, jak se načte; rozbaluje se až potom.
     (Knihovna mapy se navíc dotahuje, až když je mapa vidět — azBudeMapa()
     v js/main.js — takže se na dlaždice čeká, místo aby se četly hned.) */
  const mapa = await p.waitForFunction(() => {
    const m = document.getElementById('leaflet-map');
    return !!m && m.getBoundingClientRect().height > 200
      && document.querySelectorAll('#leaflet-map img.leaflet-tile').length > 0;
  }, null, { timeout: 20000 }).then(() => true).catch(() => false);
  pravda('mapa jde prohlížet bez účtu', mapa,
    'rám mapy je menší než 200 px, nebo se do dvaceti vteřin nenatáhla ani jedna dlaždice');

  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(600);

  /* Hledání. Měří se HLÁŠENÝ počet nalezených, ne počet karet: výpis
     ukazuje jen prvních osm, takže po zúžení z tisíců na desítky by jich
     bylo pořád osm a kontrola by mlčela i s rozbitým hledáním. */
  const pocet = () => p.evaluate(() => {
    const m = String((document.getElementById('mvt-count') || {}).textContent || '').match(/\d[\d\s\u00a0]*/);
    return m ? +m[0].replace(/[\s\u00a0]/g, '') : null;
  });
  const pred = await pocet();
  await p.fill('#map-search', 'Kolín');
  await p.waitForTimeout(1200);
  const po = await pocet();
  /* Hledá se v obci, okresu i čísle parcely — kdo drží v ruce výpis
     z katastru, má po ruce číslo parcely, ne název obce. „Kolín" proto
     správně vrátí i Zásmuky z okresu Kolín; kontrola tedy ověřuje shodu
     v celém řádku karty, ne jen v názvu obce. */
  const karty = await p.evaluate(() => [...document.querySelectorAll('.opp-item')]
    .map((e) => e.textContent.replace(/\s+/g, ' ').toLowerCase()));
  pravda('hledání bez účtu opravdu zúží výpis',
    po != null && pred != null && po > 0 && po < pred / 2,
    `před ${pred}, po hledání ${po}`);
  pravda('a každá vypsaná nabídka hledanému textu odpovídá',
    karty.length > 0 && karty.every((t) => t.includes('kolín')),
    've výpisu zůstalo: ' + karty.filter((t) => !t.includes('kolín')).slice(0, 3).join(' | '));
  await p.fill('#map-search', '');
  await p.waitForTimeout(900);

  /* ---- 9) „Můžu hledat jen pozemky do určité ceny" ---- */
  /* Políčko „cena do" sedí od 29. 10. ROVNOU V PANELU filtrů — majitel
     zrušil celoobrazovkové okno („nechápu, proč mě to hází na tuhle
     stránku. Prostě mi tam nevyskočí klávesnice na psaní, jen"). Jde se
     tedy touž cestou jako člověk: rozbalit filtry a psát. Do té doby se
     tu klepalo do `.mcs-btn`, který už v HTML není, a zkouška padala na
     třicetisekundový timeout. */
  await otevriPanel(p);
  await p.waitForTimeout(300);
  await p.fill('#map-cena', '300000');
  await p.waitForTimeout(1200);
  const ceny = await p.evaluate(() => [...document.querySelectorAll('.opp-item .opp-price')]
    .map((e) => +e.textContent.replace(/[^\d]/g, '')).filter((x) => x > 0));
  pravda('filtr „cena do" opravdu odfiltruje dražší',
    ceny.length > 0 && ceny.every((c) => c <= 300000),
    ceny.length ? `nejdražší ve výpisu: ${Math.max(...ceny)} Kč` : 'výpis je prázdný');
  await p.fill('#map-cena', '');
  await p.waitForTimeout(900);

  /* ---- 10) „Uložíte bez registrace a zůstane vám to" ---- */
  await p.evaluate(() => { const b = document.querySelector('.opp-item .opp-fav'); if (b) b.click(); });
  await p.waitForTimeout(600);
  const ulozeno = await p.evaluate(() => {
    try { return (JSON.parse(localStorage.getItem('pk_fav_v1') || '[]') || []).length; } catch (e) { return 0; }
  });
  pravda('uložení funguje bez registrace', ulozeno === 1, `uloženo ${ulozeno} položek`);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3600);
  const poObnoveni = await p.evaluate(() => {
    try { return (JSON.parse(localStorage.getItem('pk_fav_v1') || '[]') || []).length; } catch (e) { return 0; }
  });
  pravda('a uložené přežije obnovení stránky', poObnoveni === 1, `po obnovení ${poObnoveni}`);
  await ctx.close();
}

/* ---- 11) „Nabídka se po odeslání ihned objeví mezi ostatními" ---- */
{
  const inzerat = [{
    id: 'zk-1', place: 'Zkušební Lhota', okres: 'Kolín', druh: 'stavební pozemek',
    parcel: '99/9', area: 1234, price: 555000, lat: 50.03, lng: 15.21,
    features: ['Elektřina'], access: 'cesta', views: 0,
  }];
  const { ctx, p } = await host(inzerat);
  /* Znovu pozor na osm vypsaných karet: nová nabídka se mezi ně dostat
     nemusí a z prázdného výpisu by se nedalo usoudit nic. Počítá se
     proto podle čísel u kategorií a pak se nabídka vyhledá jménem. */
  const cipMajitel = await p.evaluate(() => {
    const b = document.querySelector('.filter-chip[data-type="majitel"] .chip-n');
    return b ? +b.textContent.replace(/[^\d]/g, '') : 0;
  });
  pravda('inzerát od majitele se opravdu dostane mezi ostatní na mapu', cipMajitel >= 1,
    `kategorie „Přímo od majitele" hlásí ${cipMajitel} nabídek`);

  await p.fill('#map-search', 'Zkušební Lhota');
  await p.waitForTimeout(1300);
  const v = await p.evaluate(() => {
    const karty = [...document.querySelectorAll('.opp-item')].map((e) => e.textContent.replace(/\s+/g, ' '));
    return { najdeSe: karty.some((t) => t.includes('Zkušební Lhota')),
      odznak: karty.some((t) => t.includes('Zkušební Lhota') && /majitel/i.test(t)),
      karty: karty.slice(0, 3) };
  });
  pravda('a dá se najít hledáním jako kterákoli jiná', v.najdeSe,
    've výpisu: ' + v.karty.join(' | '));
  pravda('a je u něj poznat, že je přímo od majitele', v.odznak,
    'web slibuje, že se ukáže jako „Přímo od majitele"');
  await ctx.close();
}

/* ---- 12) „Pět druhů příležitostí" — a dva z nich jsou prázdné ----

   Na úvodní stránce stojí pět kategorií a u každé svítí živý počet.
   Nula má přitom DVA různé důvody, které se zvenčí nedají rozeznat:

     · „zatím žádné" — zdroj máme, zeptali jsme se a nic nenašel.
       To je případ pozemků od majitelů: vkládají je lidé a zatím
       nikdo nevložil.
     · „zatím nesbíráme" — nebylo koho se zeptat. To je případ
       obecních záměrů: každá obec má svou úřední desku a ani jednu
       nemáme zapojenou.

   Dřív měly oba stavy stejný text „zatím žádné" a karta obecních
   záměrů k tomu slibovala „Z úřední desky" — tedy zdroj, do kterého
   se web nikdy nepodíval. Kdo si přečetl „zatím žádné", mohl si
   odvodit, že obce teď prostě nic neprodávají; a to je lež číslem.

   Hlídá se obojí: že karta bez zdroje to o sobě říká, a že to
   přestane říkat, jakmile data dorazí. */
{
  const bezZdroje = [...idx.matchAll(/<div class="status-card[^>]*data-bez-zdroje="([^"]+)"[\s\S]*?<\/ul><\/div>/g)];
  const kategorie = [...idx.matchAll(/<span class="status-n" data-type="([^"]+)"/g)].map((m) => m[1]);
  const pocet = {};
  for (const o of nabidky) pocet[o.type] = (pocet[o.type] || 0) + 1;

  /* Kategorie, která nemá ani jednu nabídku, musí být označená jako
     nesbíraná, nebo mít skutečný zdroj. Zdroj „lidé, kteří vloží
     inzerát" je skutečný, i když zatím nikdo nevložil — proto je
     výjimka jmenovitá a krátká. */
  const maZdrojIKdyzPrazdna = ['majitel'];
  const znackou = bezZdroje.map((m) => m[1]);
  const prazdneBezPriznani = kategorie.filter((t) => !pocet[t]
    && znackou.indexOf(t) === -1 && maZdrojIKdyzPrazdna.indexOf(t) === -1);
  pravda('každá prázdná kategorie na úvodní stránce přiznává, proč je prázdná',
    prazdneBezPriznani.length === 0,
    'bez přiznání: ' + prazdneBezPriznani.join(', '));

  /* A opačný směr: značka nesmí zůstat na kategorii, která už data má.
     Jinak by web zapíral vlastní nabídky. */
  const lzeOpacne = znackou.filter((t) => pocet[t]);
  pravda('a žádná kategorie se neoznačuje za nesbíranou, když už data má',
    lzeOpacne.length === 0,
    'označené, přesto s daty: ' + lzeOpacne.map((t) => t + ' (' + pocet[t] + ')').join(', '));

  /* Text karty musí být napsaný, ne jen označený atributem. */
  for (const m of bezZdroje) {
    pravda('karta „' + m[1] + '" má v textu napsané, že se nesbírá',
      /nesbíráme/.test(m[0]), 'v kartě to napsané není');
    /* Odrážka, která ZAČÍNÁ „Z úřední desky", je tvrzení o tom, odkud
       data bereme. Zmínka o úřední desce uvnitř věty („každá obec má
       svou úřední desku") je naopak vysvětlení, proč je nemáme, a tou
       se tahle kontrola nesmí nechat zmást. */
    pravda('a neslibuje zdroj, do kterého se web nedívá',
      !/<li>\s*Z[\s\u00a0]+úředn/i.test(m[0]),
      'karta pořád tvrdí, že data bere z úřední desky');
  }
}

/* ---- 12b) a ten rozdíl musí být vidět ve vykreslené stránce ---- */
{
  const { ctx, p } = await host(null);
  const stitky = await p.evaluate(() => {
    const out = {};
    document.querySelectorAll('.status-n[data-type]').forEach((el) => {
      out[el.getAttribute('data-type')] = el.textContent.trim();
    });
    return out;
  });
  pravda('obecní záměry se ve štítku hlásí jako nesbírané',
    stitky.obec === 'zatím nesbíráme', 'štítek říká „' + stitky.obec + '"');
  pravda('zatímco prázdná kategorie se zdrojem říká něco jiného',
    stitky.majitel === 'zatím žádné' && stitky.majitel !== stitky.obec,
    'u majitelů štítek říká „' + stitky.majitel + '"');
  pravda('a kategorie s daty hlásí počet',
    /teď na mapě/.test(stitky.sale || ''), 'u „na prodej" štítek říká „' + stitky.sale + '"');
  await ctx.close();
}

/* ---- 12c) až záměr obce jednou přijde, štítek ho spočítá ---- */
{
  const zamer = {
    id: 'zk-obec-1', place: 'Zkušební Obec', okres: 'Kolín', druh: 'stavební pozemek',
    type: 'obec', price: 400000, area: 800, lat: 50.02, lng: 15.20,
    extra: 'záměr obce — úřední deska', url: 'https://example.invalid/zamer',
  };
  const { ctx, p } = await host(null, nabidky.concat([zamer]));
  const stitek = await p.evaluate(() => {
    const el = document.querySelector('.status-n[data-type="obec"]');
    return el ? el.textContent.trim() : null;
  });
  pravda('se podstrčeným záměrem obce štítek ukáže počet, ne „nesbíráme"',
    /teď na mapě/.test(stitek || ''), 'štítek říká „' + stitek + '"');
  await ctx.close();
}

await prohlizec.close();
console.log('\nSliby webu proti skutečnosti');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb\n`);
if (chyb) {
  console.log('::error::Sliby: ' + chyb + ' kontrol neprošlo.' + pricinaChyb(zpravy));
  process.exit(1);
}
process.exit(0);
