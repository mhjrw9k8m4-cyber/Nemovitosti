#!/usr/bin/env node
/* OČIŠTĚNÍ STYLOPISU PRO PROHLÍŽEČ
   ==================================================================
   Naměřeno: css/styles.css má 381,5 kB a 165,5 kB z toho (43 %) jsou
   KOMENTÁŘE. Ty komentáře jsou v tomhle repozitáři to nejcennější, co
   v souborech je — vysvětlují, proč pravidlo vypadá, jak vypadá, a čím
   se to kdysi pokazilo. Jen je nemá smysl posílat do prohlížeče: stylopis
   BLOKUJE VYKRESLENÍ, takže každý návštěvník každé stránky čeká na
   165 kB vysvětlení, které nikdy neuvidí.

   Přes drát to dělá 115,7 kB (gzip) proti 36,9 kB po očištění, tedy
   o 68 % méně — a to na KAŽDÉ stránce webu, protože stylopis je jeden.

   Proto se vedle zdroje staví očištěná kopie css/styles.min.css a
   stránky odkazují na ni. Zdroj zůstává tím, co člověk otevírá
   a upravuje; že se ty dva nerozejdou, hlídá scripts/test-minifikace.mjs
   a stejně tak krok --kontrola níž.

   CO SE DĚLÁ A CO NE. Odstraňují se komentáře a zbytečné mezery. Nic
   víc: žádné přepisování barev na kratší tvar, žádné slučování
   pravidel, žádné přeskládání. Čím méně se v očištěné kopii změní, tím
   menší je šance, že se bude chovat jinak než zdroj — a tohle není
   místo na chytrost, tohle je místo na nudu.

   POZOR NA TEXTY V UVOZOVKÁCH. V content:"…" i v url(…) může stát
   cokoli, včetně /* a složených závorek. Proto se nejde regulárním
   výrazem přes celý soubor, ale po znacích se stavem „jsem v textu".
   ================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sazText, sazPredVyrazem, sazPoVyrazu } from './sazba.mjs';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ZDROJ = path.join(KOREN, 'css', 'styles.css');
const CIL = path.join(KOREN, 'css', 'styles.min.css');
const CIL_REL = 'css/styles.min.css';
const JS_MIN = path.join(KOREN, 'js', 'min');

/** Očistí stylopis: komentáře pryč, mezery na minimum. Nic jiného. */
export function ocisti(css) {
  let out = '';
  let i = 0;
  const n = css.length;
  while (i < n) {
    const c = css[i];
    /* Komentář — jen mimo text. */
    if (c === '/' && css[i + 1] === '*') {
      const konec = css.indexOf('*/', i + 2);
      i = konec < 0 ? n : konec + 2;
      /* Místo komentáře zůstane mezera: `a/* x *\/b` nesmí splynout
         na `ab`. Nadbytečné mezery se stejně smáznou níž. */
      out += ' ';
      continue;
    }
    /* Text v uvozovkách opisujeme ZNAK ZA ZNAKEM, včetně mezer. */
    if (c === '"' || c === "'") {
      const uvoz = c;
      out += c; i++;
      while (i < n) {
        if (css[i] === '\\') { out += css[i] + (css[i + 1] || ''); i += 2; continue; }
        out += css[i];
        if (css[i] === uvoz) { i++; break; }
        i++;
      }
      continue;
    }
    /* url(…) — opisuje se celé, až po PÁROVOU závorku.
       NAPOPRVÉ SE TU SKOČILO NA PRVNÍ „)" A TO ROZBILO ZBYTEK SOUBORU.
       V stylopisu je vložený SVG jako data URI a v něm stojí
       filter='url(%23z)' — tedy závorka uvnitř závorky. Parser za ní
       pokračoval uprostřed obrázku, narazil na apostrof u height='160',
       přepnul se do „jsem v textu" a od té chvíle přepisoval komentáře
       beze změny. V očištěném souboru pak zůstalo 174 komentářů
       a nikdo by si toho nevšiml: stránka se vykreslila správně.
       Proto se závorky počítají. */
    if ((c === 'u' || c === 'U') && /^url\(/i.test(css.slice(i, i + 4))) {
      let j = i + 4, hloubka = 1;
      while (j < n && hloubka > 0) {
        if (css[j] === '(') hloubka++;
        else if (css[j] === ')') hloubka--;
        j++;
      }
      out += css.slice(i, j); i = j; continue;
    }
    out += c; i++;
  }
  return out
    .replace(/\s+/g, ' ')
    /* Mezery okolo znaků, kde v CSS nic neznamenají. Kolem „+" a „~"
       se nesahá: jsou to i selektory (a + b), i znaménka v calc(). */
    .replace(/\s*([{};,])\s*/g, '$1')
    /* DVOJTEČKA ZVLÁŠŤ, A JEN ZPRAVA. Mezera PŘED dvojtečkou je
       v selektoru dědičný kombinátor: `.acx-copy :is(h2,h3)` znamená
       „h2 nebo h3 UVNITŘ .acx-copy". Když se smazala, vzniklo z toho
       `.acx-copy:is(h2,h3)`, tedy „prvek, který je zároveň .acx-copy
       a h2" — a to neodpovídá ničemu. Naměřené důsledky (§218):
       nadpis „Najděte konkrétní pozemek" na cena-pozemku.html se
       sázel výchozí velikostí prohlížeče (18,72 px, mimo stupnici)
       a vyloučení mapy z lehkých přechodů bylo v minifikovaném
       stylopisu mrtvé. V deklaraci (`color: red`) je mezera vpravo,
       a ta se maže dál. */
    .replace(/:\s+/g, ':')
    .replace(/\s*>\s*/g, '>')
    .replace(/;}/g, '}')
    /* Zlom řádku za každým pravidlem. Prohlížeči je to jedno a po
       zabalení (gzip) to nic nestojí, ale soubor na jediném řádku
       o 252 806 znacích se nedá přečíst ani porovnat v gitu — a tohle
       je artefakt, do kterého se někdy bude muset podívat člověk. */
    .replace(/}/g, '}\n')
    .trim();
}

/* ---------------- SKRIPTY ----------------------------------------
   V js/*.js je 980,8 kB a 397,2 kB z toho (40 %) jsou komentáře. Úvodní
   stránka si načítá 759 kB skriptů; i když jsou odložené (defer), musí
   se stáhnout, rozparsovat a spustit.

   JAK SE TO LIŠÍ OD STYLOPISU. U CSS šlo zahodit i mezery. U JavaScriptu
   NE: jazyk dopisuje středníky na konec řádku sám (ASI), takže slepit
   dva řádky k sobě může změnit význam, aniž by to kdekoli spadlo.
   Řádky proto zůstávají; odstraňují se KOMENTÁŘE a nic jiného. Je to
   méně, ale je to bezpečné — a komentářů je tu tolik, že to stačí.

   NEJTĚŽŠÍ ČÁST NENÍ KOMENTÁŘ, ALE LOMÍTKO. V js/ je 3 319 lomítek a
   skript nemůže vědět, jestli je to dělení (a / b), nebo začátek
   regulárního výrazu (/a+/). Rozhoduje se podle posledního významného
   znaku: po jménu, číslu, „)", „]" je to dělení, jinak regulární výraz.
   Chyba v tom rozhodnutí by vedla k tomu, že se část kódu vezme za
   text — tedy přesně to, co se mi stalo u CSS s url(%23z). Proto se
   výsledek POROVNÁVÁ: scripts/test-minifikace.mjs rozebere zdroj i
   očištěnou kopii na posloupnost tokenů a ty se musí rovnat.

   Šablonové literály přes víc řádků by byly další past (řádek v nich
   smí začínat „//" a není to komentář). Naměřeno: v js/ není ani jeden
   takový. Kopírují se přesto celé, včetně vnořených ${…}. */

/* Lomítko je buď dělení, nebo začátek regulárního výrazu. Rozhoduje
   předchozí token: po hodnotě (`a`, `)`, `]`, číslu) je to dělení, jinak
   vzor. Jen „předchozí znak" nestačí — `return /^a/` končí na `n`, tedy
   na znaku hodnoty, a vzor by se přečetl jako dělení. V js/ takové
   místo je (pridat.js: `return /^image\/(…)$/i`) a jeho zpětné lomítko
   pak spustí hledání vzoru o pár znaků dál. Dneska to vyjde náhodou;
   stačil by apostrof uvnitř vzoru a zbytek souboru by se přečetl jako
   text. Proto se kontroluje i ocásek rozepsaného kódu. */
const KLICOVA = /(?:^|[^A-Za-z0-9_$])(?:return|typeof|instanceof|case|in|of|new|delete|void|throw|do|else|yield|await)$/;

function regexMozny(predchozi, kod = '') {
  if (!predchozi) return true;
  if (!/[A-Za-z0-9_$)\]]/.test(predchozi)) return true;
  return KLICOVA.test(kod.replace(/\s+$/, ''));
}

/** Rozebere JavaScript na kusy. Komentáře vrací zvlášť, ať se dají zahodit. */
export function kusyJs(src) {
  const kusy = [];
  let i = 0; const n = src.length;
  let predchozi = '';
  let text = '';
  const uloz = () => { if (text) { kusy.push({ druh: 'kod', text }); text = ''; } };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      uloz();
      const k = src.indexOf('*/', i + 2);
      const konec = k < 0 ? n : k + 2;
      kusy.push({ druh: 'blok', text: src.slice(i, konec) });
      i = konec; continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      uloz();
      let k = src.indexOf('\n', i);
      if (k < 0) k = n;
      kusy.push({ druh: 'radek', text: src.slice(i, k) });
      i = k; continue;
    }
    if (c === '"' || c === "'") {
      uloz();
      let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === c) { j++; break; }
        j++;
      }
      kusy.push({ druh: 'text', text: src.slice(i, j) });
      predchozi = '"'; i = j; continue;
    }
    if (c === '`') {
      uloz();
      let j = i + 1, hloubka = 0;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (hloubka === 0 && src[j] === '`') { j++; break; }
        if (src[j] === '$' && src[j + 1] === '{') { hloubka++; j += 2; continue; }
        if (hloubka > 0 && src[j] === '{') { hloubka++; j++; continue; }
        if (hloubka > 0 && src[j] === '}') { hloubka--; j++; continue; }
        j++;
      }
      kusy.push({ druh: 'sablona', text: src.slice(i, j) });
      predchozi = '`'; i = j; continue;
    }
    if (c === '/' && regexMozny(predchozi, text)) {
      /* ULOŽIT ROZEPSANÝ KÓD DŘÍV, NEŽ SE PŘIDÁ VZOR. Napoprvé tu
         uloz() chybělo, takže se rozepsaný kus kódu uložil TEPRVE po
         vzorku — a výstup měl regulární výraz přesunutý před argument:
         z `String(x).replace(/^#/, '')` vzniklo `String(x)/^#/.replace(, '')`.
         Chytla to kontrola tokenů a node --check; samo by to tiše
         rozbilo 49 z 51 souborů. */
      let j = i + 1, vHranatych = false, ok = false;
      while (j < n) {
        const z = src[j];
        if (z === '\\') { j += 2; continue; }
        if (z === '\n') break;                 // regulární výraz řádek nepřekročí
        if (z === '[') vHranatych = true;
        else if (z === ']') vHranatych = false;
        else if (z === '/' && !vHranatych) { j++; ok = true; break; }
        j++;
      }
      if (ok) {
        while (j < n && /[a-z]/.test(src[j])) j++;   // příznaky (gimsuy)
        uloz();
        kusy.push({ druh: 'vzor', text: src.slice(i, j) });
        predchozi = '/'; i = j; continue;
      }
    }
    text += c;
    if (!/\s/.test(c)) predchozi = c;
    i++;
  }
  uloz();
  return kusy;
}

/* ČESKÁ SAZBA I V TEXTU, KTERÝ SE SKLÁDÁ V PROHLÍŽEČI.
   Krok sazba.mjs osadí nezlomitelné mezery do HTML. Jenže věty jako
   „Obvyklá cena v okolí do 25 km" nebo „Cena vychází o 80 % pod
   obvyklou" nevznikají na serveru — skládá je js/ceny.js a
   js/pozemek.js z vlastních řetězců, a do HTML se nikdy nedostanou.
   Změřeno 14. 10. na 18 stránkách pozemků: po osazení datových
   ostrůvků zbylo 69 zlomů na špatném místě z 5 049 řádků, a všechny
   byly z těchhle řetězců.

   Sází se do KOPIE pro prohlížeč (js/min/*.js), ne do zdroje. Ne že
   by ve zdroji nezlomitelná mezera nebyla — je jich tam devadesát,
   napsaných rukou u cen a oddělovače tisíců. Právě proto: je to
   neviditelný znak, u kterého se při čtení ani hledání nepozná, že
   tam je, a devadesát ručních výskytů je zrovna ta míra, při které
   se na jednadevadesátý zapomene. Kopii nikdo needituje, a jedno
   pravidlo platí pro celý soubor.

   Co se sází: obsah řetězců a literální části šablon. Nic jiného:
   kód, vzory a komentáře rozebere kusyJs() zvlášť, a uvnitř `${…}`
   se nesahá na nic — to je výraz, ne text.
   Podmínka diakritiky je pojistka proti strukturnímu řetězci: název
   třídy ani adresa ji nemá, česká věta ano. Ověřeno na všech
   387 změnách: ani jedna nepadla do class, id, href, src ani data-*. */
const DIAKRITIKA = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;

/* JAK SE POZNÁ VĚTA OD DAT. Zkoušel jsem to nejdřív jen na diakritiku
   — bezpečné, ale vynechalo to i „v okrese", „v prodeji" nebo
   „v exekuci". Zkoušel jsem taky pravidlo bez podmínky: změnilo by
   navíc 24 úseků a tři z nich by ROZBILO — `viewBox="0 0 384 240"`,
   dvě SVG cesty („M0 120H") a seznam výplňových slov našeptávače.
   Platí tedy: diakritika, NEBO aspoň dvě slova a žádná číslice.
   Číslice vyřadí všechnu kreslicí geometrii (viewBox i cesty ji mají
   vždycky) a zbyla po tom jediná výjimka níž. */
function jeVeta(t) {
  if (t.indexOf(' ') === -1) return false;
  if (DIAKRITIKA.test(t)) return true;
  return !/\d/.test(t) && t.trim().split(/\s+/).length >= 2;
}

/* VÝJIMKA, KTEROU PRAVIDLO SAMO POZNAT NEMŮŽE. Seznam výplňových slov
   našeptávače je česká věta bez číslic — jen se nečte, ale dělí:
   `.split(' ')` na literální mezeru. Nezlomitelná mezera by z „v" a
   „ve" udělala jedno slovo a našeptávač by je přestal zahazovat.
   Že výjimka není mrtvá, hlídá test-minifikace. */
/* A CELÝ SOUBOR, KTERÝ NEMLUVÍ NA STRÁNKU. js/vyvoz.js neskládá věty
   pro člověka na obrazovce — skládá OBSAH SOUBORU, který se stáhne
   a otevře v Excelu. Jeho řetězce jsou názvy sloupců, a ty vypadají
   jako česká věta („Sítě a cesta", „V nabídce od", „Dní v nabídce"),
   takže je sazba vzala a vložila do nich nezlomitelnou mezeru.
   Navenek to nebylo vidět vůbec: v hlavičce stálo „Sítě a cesta",
   jen s jiným znakem mezi „a" a „cesta". Kdo si na ten sloupec
   napsal vyhledávací vzorec, dostal #N/A a neměl šanci přijít proč.
   Nalezeno vlastní zkouškou, která četla názvy ze staženého souboru.
   Že ten soubor sazbu nechce, říkala už zkouška sazby (JS_VYJIMKY
   v test-sazba.mjs) — sestavení to jen nevědělo. */
/* A DOTAZ.JS Z TÉHOŽ DŮVODU (25. 12.). Jeho řetězce nejsou věty ke
   čtení, ale TVARY, proti kterým se poměřuje, co člověk napsal do
   políčka: 'k vystavbe domu', 'zastavena plocha a nadvori', 'na
   stavbu rodinneho domu'. Sazba v nich jednopísmenné slovo spojila
   nezlomitelnou mezerou, jenže člověk píše obyčejnou — a shoda se
   dělá přes indexOf, takže se od té chvíle nedala trefit vůbec.
   Změřeno: pět tvarů ze slovníku bylo mrtvých („k výstavbě domu",
   „k výstavbě", „zastavěná plocha a nádvoří" a dva další); napsat je
   do hledání nevrátilo nic, zatímco „stavební" fungovalo. Navenek
   přitom nic rozbitého vidět nebylo. Nezlomitelné mezery, které do
   výpisů patří, jsou v tomhle souboru napsané rukou (např. „do 5 km"),
   takže se vynecháním sazby nic neztratí. */
export const BEZ_SAZBY_SOUBORY = new Set(['vyvoz.js', 'dotaz.js']);

export const BEZ_SAZBY = [
  'a i s se v ve na do od ze z k ke u o po pro pri za nad pod mezi kolem okoli',
];

/* Na okrajích (u sčítání a kolem `${…}`) podmínka „věta" neplatí —
   úsek „ v " žádná podmínka za větu neuzná. Zbývá tedy jediná
   pojistka: ZÁPORNÁ. Jednopísmenné slovo na konci úseku se nespojí,
   když v úseku stojí znak ze stavby kódu nebo selektoru. Dnes takový
   řetězec v js/ není ani jeden (změřeno), ale `"[data-x] a " + y` by
   se bez tohohle tiše rozbil, a ticho je u téhle vady to nejhorší.
   Prózu to nestojí nic: HTML úseky nesou diakritiku nebo dvě slova,
   takže je vezme hlavní pravidlo. */
const STAVBA = /[[\]{}<>#~=]/;

function sazCast(t) {
  if (!jeVeta(t) || BEZ_SAZBY.indexOf(t) >= 0) return t;
  return sazText(t);
}

/* Šablona: literální úseky ano, `${výraz}` ne. Hloubka závorek se
   počítá stejně jako v kusyJs(), ať se obojí chová shodně. */
function sazSablonu(telo) {
  let out = '', i = 0, poVyrazu = false;
  while (i < telo.length) {
    const d = telo.indexOf('${', i);
    const cast = telo.slice(i, d === -1 ? telo.length : d);
    let hotovo = sazCast(cast);
    /* Okraje: za vloženým výrazem může stát jednotka, před ním
       jednopísmenná předložka. Jednotka se sází vždy — je to uzavřený
       seznam znaků, ne dohad o tom, co je věta. */
    if (poVyrazu) hotovo = sazPoVyrazu(hotovo);
    if (d !== -1 && !STAVBA.test(cast)) hotovo = sazPredVyrazem(hotovo);
    out += hotovo;
    if (d === -1) break;
    let j = d + 2, hloubka = 1;
    while (j < telo.length && hloubka > 0) {
      const z = telo[j];
      if (z === '\\') { j += 2; continue; }
      if (z === '{') hloubka++;
      else if (z === '}') hloubka--;
      j++;
    }
    out += telo.slice(d, j);
    i = j;
    poVyrazu = true;
  }
  return out;
}

function sazKus(k, predchozi, dalsi) {
  /* Krajní znaky jsou uvozovky nebo zpětné apostrofy a musí z textu
     pryč: vzor na předložku se chytá začátku úseku, a kdyby před „v"
     stála uvozovka, nechytil by se. */
  const q = k.text[0];
  if (k.text.length < 3 || k.text[k.text.length - 1] !== q) return k.text;
  let telo = k.text.slice(1, -1);
  telo = k.druh === 'sablona' ? sazSablonu(telo) : sazCast(telo);
  /* OKRAJE U SČÍTÁNÍ ŘETĚZCŮ. „'Obvyklá cena v okolí do ' + R + ' km'"
     je totéž co šablona, jen psané plusy: jednotka stojí ve vlastním
     řetězci a žádná číslice před ní není. Měřeno v prohlížeči: právě
     tahle věta lámala „25 / km", a titulek grafu na cena-pozemku.html
     lámal „v / celé ČR" — skládá se jako `… + ' v ' + kde`, a úsek
     „ v " není věta ani podle nejvolnější podmínky.
     Na okrajích proto podmínka „věta" NEPLATÍ: oba vzory jsou
     uzavřené (jednotka ze seznamu, jednopísmenné slovo na konci).
     Změřeno: u sčítání to přidá deset míst a všech deset je výstupní
     věta („… z " + počet, „O " + výčet), v šablonách nula. Žádný
     selektor, adresa ani kreslicí údaj mezi nimi není. */
  if (/\+\s*$/.test(predchozi && predchozi.druh === 'kod' ? predchozi.text : '')) telo = sazPoVyrazu(telo);
  if (/^\s*\+/.test(dalsi && dalsi.druh === 'kod' ? dalsi.text : '') && !STAVBA.test(telo)) telo = sazPredVyrazem(telo);
  return q + telo + q;
}

export function ocistiJs(src, jmeno) {
  let out = '';
  const sazet = !BEZ_SAZBY_SOUBORY.has(jmeno || '');
  const kusy = kusyJs(src);
  for (let poradi = 0; poradi < kusy.length; poradi++) {
    const k = kusy[poradi];
    if (k.druh === 'blok') {
      /* Blokový komentář uprostřed řádku nesmí slepit kód: `a/* x *\/b`.
         Na vlastním řádku se ale nahradit mezerou nemá — zůstal by
         prázdný řádek navíc. Rozliší se podle toho, co po něm jde. */
      out += k.text.includes('\n') ? '\n' : ' ';
    } else if (k.druh === 'radek') {
      /* Konec řádku se NEMAŽE: bez něj by se další řádek slepil
         s tímhle a ASI by dopsala středník jinam. */
    } else if (k.druh === 'text' || k.druh === 'sablona') {
      out += sazet ? sazKus(k, kusy[poradi - 1], kusy[poradi + 1]) : k.text;
    } else {
      out += k.text;
    }
  }
  return out
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\s*\n/, '');
}

/* Odkazy ve stránkách. Mění se jen to, co existuje — stránky, které
   stylopis schválně nenačítají (diagnostika, 404), zůstanou být. */
function prepisOdkazy(kontrolaJen) {
  const stranky = fs.readdirSync(KOREN).filter((f) => f.endsWith('.html'));
  const VZOR = /((?:href|src)=")css\/styles\.css((?:\?v=[A-Za-z0-9]+)?")/g;
  /* U skriptů se mění jen adresář: js/auth.js → js/min/auth.js. Jméno
     zůstává: testy podstrkují js/config.js vzorkem na JMÉNO souboru,
     ne na celou cestu, a hlavně se podle jména hledá chyba.
     Skupina jména nesmí obsahovat tečku, takže už přepsaný odkaz
     (js/min/auth.js) se nechytne znovu — přepis je opakovatelný. */
  const VZOR_JS = /((?:href|src)=")js\/([A-Za-z0-9_-]+)\.js((?:\?v=[A-Za-z0-9]+)?")/g;
  const jeMin = (jmeno) => fs.existsSync(path.join(JS_MIN, jmeno + '.js'));
  let zmeneno = 0;
  const nezmenene = [];
  for (const f of stranky) {
    const cesta = path.join(KOREN, f);
    const s = fs.readFileSync(cesta, 'utf8');
    const novy = s
      .replace(VZOR, `$1${CIL_REL}$2`)
      .replace(VZOR_JS, (celek, pre, jmeno, post) =>
        (jeMin(jmeno) ? `${pre}js/min/${jmeno}.js${post}` : celek));
    if (novy === s) continue;
    if (kontrolaJen) { nezmenene.push(f); continue; }
    fs.writeFileSync(cesta, novy);
    zmeneno++;
  }
  return { zmeneno, nezmenene };
}

/* Očištěné kopie skriptů. Zdroje v js/ se nemění — jen se vedle nich
   do js/min/ staví kopie bez komentářů, na kterou odkazují stránky.
   Naměřeno: js/ má 982 kB, z toho 412 kB komentářů; přes drát (brotli)
   329 kB proti 162 kB, tedy o 51 % méně. Domovská stránka sama tahá
   deset z těch souborů. */
/* KTERÉ MODULY SI STRÁNKY OPRAVDU BEROU.
 *
 * Ne všechno v js/ je pro prohlížeč. js/druh.js používá stahovač dat
 * a js/opakovana-kontrola.js kontrola inzerátů — oba běží v Node, na
 * žádné stránce nejsou. A js/mereni-hlavicky.js si úvodní stránka
 * natahuje jen s „?mereni" v adrese, a to v NEMINIFIKOVANÉ podobě,
 * protože je to měřidlo pro ladění na telefonu.
 *
 * Očištěné kopie těch tří se přesto vyráběly a publikovaly: 10,9 kB
 * souborů, které si nikdo nestáhne, a práce navíc při každém sestavení.
 * Horší než zbytečnost je ale past — kdo takovou kopii uvidí, může ji
 * omylem zapojit do stránky a dostane měřidlo pro ladění.
 *
 * Hledá se OBOJÍ zápis: čerstvě vygenerovaná stránka odkazuje do js/
 * a po přepisu odkazů do js/min/. Kdyby se hledal jen
 * jeden, při jednom ze dvou stavů by vyšlo, že modul nikdo nepoužívá,
 * a jeho kopie by se smazala uprostřed sestavení. */
function pouzivaneStrankami() {
  const pouzite = new Set();
  for (const f of fs.readdirSync(KOREN)) {
    if (!f.endsWith('.html')) continue;
    const h = fs.readFileSync(path.join(KOREN, f), 'utf8');
    const vzor = /(?:src|href)="js\/(?:min\/)?([A-Za-z0-9_-]+)\.js/g;
    let m;
    while ((m = vzor.exec(h))) pouzite.add(m[1] + '.js');
  }
  return pouzite;
}

function minifikujJs(kontrolaJen) {
  const pouzite = pouzivaneStrankami();
  const vsechny = fs.readdirSync(path.join(KOREN, 'js'))
    .filter((f) => f.endsWith('.js') && !f.endsWith('.min.js')).sort();
  const zdroje = vsechny.filter((f) => pouzite.has(f));
  const chyby = [];
  let pred = 0, po = 0, zapsano = 0;
  if (!kontrolaJen) fs.mkdirSync(JS_MIN, { recursive: true });
  for (const f of zdroje) {
    const src = fs.readFileSync(path.join(KOREN, 'js', f), 'utf8');
    const out = ocistiJs(src, f);
    pred += Buffer.byteLength(src); po += Buffer.byteLength(out);
    const cil = path.join(JS_MIN, f);
    const stare = fs.existsSync(cil) ? fs.readFileSync(cil, 'utf8') : null;
    if (stare === out) continue;
    if (kontrolaJen) { chyby.push(`js/min/${f} neodpovídá js/${f}`); continue; }
    fs.writeFileSync(cil, out);
    zapsano++;
  }
  /* Kopie bez zdroje NEBO bez stránky, která by si ji vzala. V obojím
     případě je to soubor, který se publikuje a nikdo ho nestáhne. */
  const zbytecne = fs.existsSync(JS_MIN)
    ? fs.readdirSync(JS_MIN).filter((f) => f.endsWith('.js') && !zdroje.includes(f))
    : [];
  for (const f of zbytecne) {
    if (kontrolaJen) {
      chyby.push(vsechny.includes(f)
        ? `js/min/${f} si nebere žádná stránka`
        : `js/min/${f} nemá zdroj v js/`);
    } else fs.unlinkSync(path.join(JS_MIN, f));
  }
  return { chyby, pred, po, zapsano, kolik: zdroje.length, mimo: vsechny.length - zdroje.length };
}

export function spust(kontrolaJen = false) {
  const zdroj = fs.readFileSync(ZDROJ, 'utf8');
  const mini = ocisti(zdroj);
  const stare = fs.existsSync(CIL) ? fs.readFileSync(CIL, 'utf8') : null;

  if (kontrolaJen) {
    const js = minifikujJs(true);
    const { nezmenene } = prepisOdkazy(true);
    const chyby = [...js.chyby];
    if (stare !== mini) chyby.push('css/styles.min.css neodpovídá css/styles.css');
    if (nezmenene.length) {
      chyby.push(`${nezmenene.length} stránek odkazuje na neočištěný zdroj: `
        + nezmenene.slice(0, 3).join(', '));
    }
    return { chyby, ubylo: 0 };
  }

  if (stare !== mini) fs.writeFileSync(CIL, mini);
  const js = minifikujJs(false);
  const { zmeneno } = prepisOdkazy(false);
  const ubylo = zdroj.length - mini.length;
  console.log(`Očištěný stylopis: ${(zdroj.length / 1024).toFixed(1)} kB → `
    + `${(mini.length / 1024).toFixed(1)} kB (o ${(ubylo / 1024).toFixed(1)} kB méně, `
    + `${Math.round(ubylo * 100 / zdroj.length)} %)`
    + (zmeneno ? `, přesměrováno ${zmeneno} stránek` : ''));
  console.log(`Očištěné skripty: ${js.kolik} souborů, ${(js.pred / 1024).toFixed(1)} kB → `
    + `${(js.po / 1024).toFixed(1)} kB (o ${Math.round((js.pred - js.po) * 100 / js.pred)} % méně)`
    + (js.zapsano ? `, přepsáno ${js.zapsano}` : ''));
  return { chyby: [], ubylo };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chyby } = spust(process.argv.includes('--kontrola'));
  if (chyby.length) { for (const c of chyby) console.error('::error::' + c); process.exit(1); }
}
