// Test: stránka „Co je na trhu nového" nesmí vydávat starou nabídku za novou.
//
// Spuštění: node scripts/test-nove-pozemky.mjs
//
// Je to past, na kterou tenhle web už jednou doplatil. První den, kdy
// robot obešel zdroje, dostalo `first_seen` naráz 1 637 nabídek z 1 998
// — ty na trhu byly dávno předtím. Kdyby se počítaly jako nové,
// slibovala by stránka osmnáctkrát víc novinek, než kolik jich je, a
// nedalo by se to poznat: čísla by byla spočítaná správně a byla by to
// nepravda. (Totéž se stalo u mediánu doby na trhu, viz
// scripts/archiv-statistiky.mjs.)
//
// Druhá polovina testu hlídá změny cen. Pravidla jsou v js/zlevneni.js
// a jsou tři: změna pod 3 % není zpráva, změna nad 50 % se neoznačuje
// za příležitost, ale posílá ověřit, a ZDRAŽENÍ SE NESCHOVÁVÁ. To
// poslední je jediná věc, kterou by web ve svůj prospěch zamlčel
// nejsnáz — proto se tu měří, že na stránce opravdu je.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { vMapeWebu, bezKoncovky } from './adresa-v-mape.mjs';

let ok = 0, chyb = 0;
const zpravy = [];
function pravda(popis, vyslo, proc) {
  if (vyslo) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${proc ? '\n      ' + proc : ''}`); }
}

const require_ = createRequire(import.meta.url);
/* SLOVO SE ODVOZUJE Z MNOŽINY, KTEROU TO ČÍSLO POČÍTÁ (§ 420).
   Stál tu vzorek s „pozem" napevno. Jak přišly první nepozemkové
   nabídky, začaly dotčené stránky správně hlásit „nemovitostí" — a
   vzorek pak sedl na JINOU dlaždici, takže kontrola porovnávala cizí
   číslo. Rozhodnutí se bere ze stejného modulu jako na webu. */
/* SLOVO SE TU ODVOZUJE ZNOVU, NE Z TÉŽE FUNKCE JAKO NA WEBU.

   Napsal jsem to nejdřív přes KATEGORIE.slovaPoctu() — tedy přes
   tutéž funkci, jakou se řídí generátor. Sabotáž to shodila hned:
   když slovaPoctu začne vracet „pozemků" vždycky, generátor i zkouška
   se shodnou na té samé lži a hlídač MLČÍ. Dvě pravdy, které se
   shodnou na nepravdě, nejsou kontrola.

   Pravidlo je proto vysloveno ZNOVU a z dat: jsou-li v té množině
   samé pozemky, musí stránka říkat „pozemků"; je-li mezi nimi cokoli
   jiného, musí říkat „nemovitostí". Je to druhá kopie dvou podmínek
   — a je tu schválně, ze stejného důvodu, z jakého si test-kam-dal
   přepočítává celý rozcestník. */
const kmenSlova = (nab) => ((nab || []).every((o) => !o || !o.kat || o.kat === 'pozemek') ? 'pozem' : 'nemovitost');
const U = (p) => new URL('../' + p, import.meta.url);
new Function(readFileSync(U('js/terminy.js'), 'utf8'))();
new Function(readFileSync(U('js/klic.js'), 'utf8'))();
const T = globalThis.PK_TERMINY, PKKlic = globalThis.PKKlic;
const PKZ = require_('../js/zlevneni.js');
const NOV = await import('./novinky-rez.mjs');
const PKH = require_('../js/hlidani-logika.js');
const data = JSON.parse(readFileSync(U('data/opportunities.json'), 'utf8'));
const all = PKH.bezDuplicit(data.opportunities);
const aktualni = all.filter((o) => !T.poTerminu(o));
const historie = JSON.parse(readFileSync(U('data/zlevneni.json'), 'utf8')).nabidky || {};

const SOUBOR = 'nove-pozemky.html';
if (!existsSync(U(SOUBOR))) {
  console.log(`  ✕ ${SOUBOR} neexistuje — generuje ho scripts/generate-region-pages.mjs`);
  process.exit(1);
}
/* Pevné mezery ze sazby pryč hned při čtení — viz scripts/sazba.mjs. */
const h = readFileSync(U(SOUBOR), 'utf8').replace(/ /g, ' ');
const cislo = (s) => Number(String(s).replace(/\s/g, ''));
const mez = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s');

// --- 1) První den evidence se bere z dat, ne z konstanty -------------
const prvniDen = all.map((o) => String(o.first_seen || '')).filter(Boolean).sort()[0];
const backlog = all.filter((o) => o.first_seen === prvniDen).length;
pravda('v datech je vidět nárůst prvního dne evidence', backlog > 100,
  `${prvniDen}: ${backlog} nabídek — tolik jich naskočilo naráz`);
const gen = readFileSync(U('scripts/generate-region-pages.mjs'), 'utf8');
pravda('stránku staví týž řez, jaký se tu zkouší', /import \* as NOV from '\.\/novinky-rez\.mjs'/.test(gen)
  && /NOV\.noveNabidky\(aktualni/.test(gen),
  'kdyby si generátor řez počítal sám, tenhle test by měřil něco jiného, než co je na stránce');

/* ===== PODSTRČENÝ VZOREK ===========================================
   Tady se dokazuje to hlavní, a dokázat se to na ostrých datech NEDÁ:
   první den evidence (19. 9. 2026) je starší než čtrnáctidenní okno,
   takže ho okno vyloučí samo. Smazal jsem tu podmínku z generátoru
   nadivoko a zkouška prošla zeleně — hlídala jen to, že ten řádek
   v kódu někde je.
   Vzorek je proto vymyšlený schválně tak, aby první den evidence ležel
   UVNITŘ okna. Když se podmínka vypustí, počet se ztrojnásobí. */
{
  const vz = [
    { first_seen: '2026-03-01', price: 1 }, { first_seen: '2026-03-01', price: 2 },
    { first_seen: '2026-03-01', price: 3 },
    { first_seen: '2026-03-04', price: 50 },
    { first_seen: '2026-03-05', price: 20 }, { first_seen: '2026-03-05', price: 10 },
    { first_seen: '2026-02-01', price: 9 },   // starší než evidence být nemůže, ale ať to nespadne
  ];
  const dnesIso = '2026-03-05';
  const prvni = NOV.prvniDenEvidence(vz);
  pravda('první den evidence se najde jako nejstarší záznam', prvni === '2026-02-01', prvni);
  /* Vzorek bez toho jednoho outlieru — ať je první den opravdu ten,
     na kterém naskočila dávka. */
  const vz2 = vz.filter((x) => x.first_seen !== '2026-02-01');
  const prvni2 = NOV.prvniDenEvidence(vz2);
  pravda('a leží UVNITŘ okna, takže se dá zkoušet',
    prvni2 === '2026-03-01' && prvni2 >= NOV.minusDni(dnesIso, 14), `${prvni2} vs. okno od ${NOV.minusDni(dnesIso, 14)}`);
  const n = NOV.noveNabidky(vz2, { dnesIso, dnu: 14 });
  pravda('dávka z prvního dne se mezi novinky NEPOČÍTÁ', n.length === 3,
    `vyšlo ${n.length}, čekáno 3 (ze šesti; tři jsou z prvního dne)`);
  pravda('a ani jedna vypsaná není z prvního dne',
    n.every((x) => x.first_seen > prvni2), n.map((x) => x.first_seen).join(', '));
  pravda('řadí se od nejnovějšího dne', n[0].first_seen === '2026-03-05');
  pravda('a v rámci dne od nejnižší ceny', n[0].price === 10 && n[1].price === 20,
    n.map((x) => x.price).join(', '));
  pravda('počet z prvního dne se spočítá správně', NOV.pocetZPrvnihoDne(vz2) === 3);
  pravda('kratší okno vyřízne starší dny',
    NOV.pocetNovych(vz2, { dnesIso, dnu: 1 }) === 2,
    'při okně jednoho dne mají zůstat jen dvě nabídky z 5. 3., ne i ta ze 4.');
  pravda('bez data „dnes" se nevrátí nic (místo celé evidence)',
    NOV.noveNabidky(vz2, { dnesIso: '', dnu: 14 }).length === 0,
    'rozbité datum nesmí znamenat „ukaž všechno"');
}

// --- 2) Čísla v hlavičce --------------------------------------------
const dnesIso = String(data.updated || '').slice(0, 10);
const minusDni = (iso, n) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - n * 86400000).toISOString().slice(0, 10);
};
/* OKNO JE VČETNĚ DNEŠNÍHO DNE — „posledních sedm dní" je sedm
   kalendářních dnů, tedy od `dnes − 6`. Napsané tu je to zvlášť,
   ne vypůjčené z modulu: kdyby si obě strany půjčovaly totéž
   `minusDni`, posun o den by prošel oběma a test by potvrdil chybu. */
/* NABÍDKA SE ZNAČKOU `prezn` NENÍ NOVÁ. Značku dává robot tomu, u čeho
   zdroj přes noc změnil TVAR dat: nic se nespárovalo, takže
   `first_seen` je dnešek, i když ta nabídka visí rok. Web je proto
   mezi nové nepočítá (scripts/novinky-rez.mjs) — jinak by jedna změna
   u zdroje poslala stovky falešných upozornění.
   Zkouška to dlouho nevěděla a byla NAIVNĚJŠÍ NEŽ PRODUKT. Naměřeno
   4. 11., když moje vlastní změna u ÚZSVM takovou noc vyrobila:
   stránka řekla 454 nových za 7 dní, zkouška přepočítala 573 a hlásila
   vadu webu. Vada byla ve zkoušce — a je to týž omyl jako dnes
   u test-ceny a test-shoda: hlídač, který neumí to, co umí web, hlásí
   jako chybu právě tu práci, kvůli které vznikl. */
const noveZa = (n) => aktualni.filter((o) => o.first_seen && !o.prezn && o.first_seen > prvniDen
  && o.first_seen >= minusDni(dnesIso, n - 1));
const n7 = noveZa(7).length, n14 = noveZa(14).length;
/* Číslo stojí v hlavičce JEDNOU. Do 26. 10. bylo dvakrát: ve větě
   („přišlo N pozemků") a hned pod ní v dlaždici. Věta i dlaždice
   zmizely, zůstala hlavička (.okr-cisla). */
pravda(`v hlavičce je ${n7} nových za 7 dní`,
  new RegExp('<b>' + mez(n7) + '\\s*</b>\\s*<span>nových za 7 dní').test(h),
  'hlavička: ' + ((/<div class="okr-cisla">([\s\S]*?)<\/div>\s*<\/div>/.exec(h) || [])[1] || '—').replace(/<[^>]*>/g, ' '));
pravda(`dlaždice uvádí ${n14} nových za 14 dní`,
  new RegExp('<b>' + mez(n14) + '\\s*</b>\\s*<span>nových za 14 dní').test(h));
/* A kontrola, že okno není o den delší, než stránka tvrdí. Na dnešních
   datech je v tom čtrnáct nabídek. */
const dnyVOkne = new Set(noveZa(7).map((o) => o.first_seen));
pravda('„posledních 7 dní" je sedm kalendářních dnů, ne osm',
  dnyVOkne.size <= 7 && [...dnyVOkne].every((d) => d >= minusDni(dnesIso, 6)),
  `dnů ve vzorku: ${dnyVOkne.size}, nejstarší ${[...dnyVOkne].sort()[0]}, mez ${minusDni(dnesIso, 6)}`);

// --- 3) PŘIZNÁNÍ, co „nové" znamená ---------------------------------
pravda('stránka přiznává, že „nové" je nové v evidenci',
  /Nové <b>v naší evidenci<\/b>/.test(h),
  'bez téhle věty je číslo v hlavičce nepravda');
/* `h` má nahoře pevné mezery sražené na obyčejné, takže se stejně musí
   srovnat i očekávání: PKZ.lidsky() od 22. 10. drží datum pohromadě
   („14.\u00a09.\u00a02026"), aby den nezůstal na konci řádku bez roku.
   Porovnávat jedno s druhým tak, jak jsou, by znamenalo porovnávat dva
   zápisy téhož data — past z oddílu 106. */
const bezPevnych = (t) => String(t).replace(/\s+/g, ' ');
pravda(`přiznání uvádí skutečný první den evidence (${bezPevnych(PKZ.lidsky(prvniDen))})`,
  h.includes('<b>' + bezPevnych(PKZ.lidsky(prvniDen)) + '</b>'));
pravda(`a skutečný počet nabídek z toho dne (${backlog})`,
  new RegExp('naráz ' + mez(backlog) + ' nabídek').test(h),
  'na stránce: ' + ((/naráz ([\d\s]+) nabídek/.exec(h) || [])[1] || '—'));
pravda('přiznání stojí NAD seznamem nově přidaných',
  h.indexOf('Nové <b>v naší evidenci</b>') < h.indexOf('<h2>Nově přidané</h2>'),
  'pod seznamem by si ho nikdo nepřečetl');

// --- 4) Nově přidané: dny v hlavičkách skupin -----------------------
/* POČET SKUPIN SE BERE Z DAT, NE Z PŘÁNÍ. Do 2. 11. tu stálo
   `dny.length > 1` a padalo to na datech, ne na webu: robot ten den
   přinesl 180 nabídek s týmž first_seen, takže se do stropu 60 řádků
   vešel JEDEN den — a jedna skupina je v tu chvíli správná odpověď.
   Měří se proto shoda: kolik různých dnů je mezi vypsanými nabídkami,
   tolik musí být hlaviček. Rozbité seskupení (hlavička u každého řádku,
   nebo žádná) tím padne pořád, zatímco obměna dat už ne. */
const dny = [...h.matchAll(/<h3 class="okr-kraj-h">(\d+\. \d+\. \d{4})<\/h3>/g)].map((m) => m[1]);
pravda('seznam nově přidaných má hlavičky dnů', dny.length >= 1, `hlaviček: ${dny.length}`);
{
  const STROP_NOVYCH = 60;   // scripts/generate-region-pages.mjs
  /* Řez se počítá TÝMŽ postupem jako v generátoru (NOV.noveNabidky nad
     aktuálními nabídkami, okno od prvního dne evidence) — jinak by se
     zkouška a stránka rozešly a měřilo by se něco jiného. */
  const vypsaneNove = NOV.noveNabidky(aktualni, {
    prvniDen: NOV.prvniDenEvidence(all),
    dnesIso: String(data.updated || '').slice(0, 10),
  });
  const ocekavano = new Set(vypsaneNove.slice(0, STROP_NOVYCH).map((o) => o.first_seen)).size;
  pravda('a je jich právě tolik, kolik je mezi nimi různých dnů',
    dny.length === ocekavano, `hlaviček ${dny.length}, různých dnů v datech ${ocekavano}`);
  pravda('a žádný den se v hlavičkách neopakuje',
    new Set(dny).size === dny.length, dny.join(' | '));
}
const naIso = (cz) => {
  const m = /^(\d+)\. (\d+)\. (\d{4})$/.exec(cz);
  return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
};
const dnyIso = dny.map(naIso);
pravda('dny jdou od nejnovějšího', dnyIso.every((d, i) => i === 0 || dnyIso[i - 1] >= d),
  dnyIso.join(' '));
pravda('ŽÁDNÝ vypsaný den není první den evidence',
  dnyIso.every((d) => d > prvniDen),
  `první den evidence je ${prvniDen}, na stránce: ${dnyIso.filter((d) => d <= prvniDen).join(', ')}`);
const okno = minusDni(dnesIso, 14);
pravda('žádný vypsaný den nepadá mimo čtrnáctidenní okno',
  dnyIso.every((d) => d >= okno && d <= dnesIso),
  `okno ${okno}–${dnesIso}, mimo: ${dnyIso.filter((d) => d < okno || d > dnesIso).join(', ')}`);
/* A naopak: dny, které na stránce jsou, musí v datech existovat —
   jinak by si stránka nadpisy vymýšlela. */
const dnyVDatech = new Set(aktualni.map((o) => o.first_seen));
pravda('každý vypsaný den má v datech nabídku', dnyIso.every((d) => dnyVDatech.has(d)),
  dnyIso.filter((d) => !dnyVDatech.has(d)).join(', '));

// --- 5) ZMĚNY CEN: přepočet z archivu -------------------------------
const zmeny = { dolu: [], nahoru: [], pod: [] };
for (const o of aktualni) {
  const hist = historie[PKKlic.klicPozemku(o)];
  const s = hist && hist.length > 1 ? Object.assign({}, o, { h: hist }) : o;
  const z = PKZ.zmena(s);
  if (!z) continue;
  (z.podezrela ? zmeny.pod : (z.dolu ? zmeny.dolu : zmeny.nahoru)).push(z);
}
pravda('archiv zná změny cen, je co měřit', zmeny.dolu.length >= 5,
  `zlevnilo ${zmeny.dolu.length}, zdražilo ${zmeny.nahoru.length}, k ověření ${zmeny.pod.length}`);
pravda(`dlaždice uvádí ${zmeny.dolu.length} zlevněných`,
  new RegExp('<b>' + mez(zmeny.dolu.length) + '\\s*</b>\\s*<span>zlevn').test(h),
  'na stránce: ' + ((/<b>([\d\s]+)<\/b>\s*<span>zlevn/.exec(h) || [])[1] || '—'));

/* Řádky změn: „předtím <b>199 000 Kč</b> (−46 %, 29. 9. 2026)". */
/* Oddíl = od svého nadpisu do nadpisu dalšího oddílu. Počítat
   uzavírací </div> bylo první, co mě napadlo, a bylo to špatně: vzorek
   přeběhl do dalšího oddílu a ve „Zlevněné" se tím našlo 45 řádků
   místo 40 — tedy i těch pět zdražených. Test tak hlásil chybu, která
   byla v něm, ne na stránce. */
function sekce(nadpis) {
  const re = new RegExp('<h2>' + nadpis.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    + '<\\/h2>([\\s\\S]*?)(?=<h2>|<\\/main>)');
  return (re.exec(h) || [])[1] || '';
}
const sZlevneno = sekce('Zlevněné');
const sZdrazeno = sekce('Zdražené');
const sOvereni = sekce('Cena se změnila skokem — ověřte ji');
const radky = (text) => [...text.matchAll(/(předtím|původně) <b>([\d\s]+) Kč<\/b> \(([−+])(\d+) %/g)]
  .map((m) => ({ slovo: m[1], drive: cislo(m[2]), smer: m[3], pct: +m[4] }));
const rZlev = radky(sZlevneno), rZdraz = radky(sZdrazeno), rOver = radky(sOvereni);

pravda('oddíl „Zlevněné" má řádky', rZlev.length > 0);
pravda(`vypsáno ${Math.min(zmeny.dolu.length, 40)} zlevněných`,
  rZlev.length === Math.min(zmeny.dolu.length, 40), `na stránce ${rZlev.length}`);
pravda('všechny řádky ve „Zlevněné" míří DOLŮ', rZlev.every((r) => r.smer === '−'),
  rZlev.filter((r) => r.smer !== '−').map((r) => r.drive).join(', '));
pravda(`žádné zlevnění není pod mezí ${PKZ.MEZ_PROCENT} %`,
  rZlev.every((r) => r.pct >= PKZ.MEZ_PROCENT),
  'pod mezí bývá zaokrouhlení u zdroje, ne sleva');
pravda(`a žádné není nad ${PKZ.MEZ_PODEZRELA} % (to má vlastní oddíl)`,
  rZlev.every((r) => r.pct < PKZ.MEZ_PODEZRELA),
  rZlev.filter((r) => r.pct >= PKZ.MEZ_PODEZRELA).map((r) => r.pct + ' %').join(', '));
/* DRAŽBA MEZI ZLEVNĚNÝMI NENÍ SLEVA PRODÁVAJÍCÍHO. Je-li mezi nimi
   aspoň jedna, musí to stránka říct — jinak o ní tvrdí, že někdo
   snížil cenu, a to u dražby nedělá prodávající. */
{
  const drazeb = (() => {
    let n = 0;
    for (const o of aktualni) {
      if (o.type !== 'drazba' && o.type !== 'exekuce') continue;
      const hist = historie[PKKlic.klicPozemku(o)];
      const x = hist && hist.length > 1 ? Object.assign({}, o, { h: hist }) : o;
      const z = PKZ.zmena(x);
      if (z && z.dolu && !z.podezrela) n++;
    }
    return n;
  })();
  if (drazeb) {
    pravda(`mezi zlevněnými je ${drazeb} dražba — a stránka to říká`,
      new RegExp('U <b>' + mez(drazeb) + '\\s*</b> z nich jde o <b>dražbu</b>').test(h)
      && /nikdo nic nezlevnil/.test(sZlevneno),
      'u dražby cenu nesnižuje prodávající, ale vypisuje se nižší vyvolávací cena');
    pravda('a nad seznamem nestojí, že cenu snížil prodávající',
      !/prodávající[^.]*snížil cenu/.test(sZlevneno));
  } else {
    pravda('mezi zlevněnými není dražba, výhrada tedy chybí právem',
      !/jde o <b>dražbu<\/b>/.test(sZlevneno));
  }
}

pravda('zlevnění jsou seřazená od nejnovějšího dne',
  /<h2>Zlevněné<\/h2>/.test(h) && (() => {
    const d = [...sZlevneno.matchAll(/%, (\d+\. \d+\. \d{4})\)/g)].map((m) => naIso(m[1]));
    return d.every((x, i) => i === 0 || d[i - 1] >= x);
  })());

// --- 6) ZDRAŽENÍ SE NESCHOVÁVÁ --------------------------------------
if (zmeny.nahoru.length) {
  pravda(`zdražení se neschovává (${zmeny.nahoru.length} v datech)`, rZdraz.length > 0,
    'kdyby stránka ukazovala jen zlevnění, vypadal by trh jako jednosměrka dolů');
  pravda(`vypsáno ${Math.min(zmeny.nahoru.length, 40)} zdražených`,
    rZdraz.length === Math.min(zmeny.nahoru.length, 40), `na stránce ${rZdraz.length}`);
  pravda('všechny řádky ve „Zdražené" míří NAHORU', rZdraz.every((r) => r.smer === '+'),
    rZdraz.filter((r) => r.smer !== '+').map((r) => r.pct + ' %').join(', '));
  pravda('a stránka u nich říká, proč tam jsou',
    /jako jednosměrka dolů/.test(sZdrazeno));
} else {
  pravda('v datech není žádné zdražení, oddíl tedy chybí právem', !rZdraz.length);
}

// --- 7) Skokové změny mají vlastní oddíl, ne „sleva" ----------------
if (zmeny.pod.length) {
  pravda(`skokové změny mají vlastní oddíl (${zmeny.pod.length})`, rOver.length === zmeny.pod.length,
    `na stránce ${rOver.length}`);
  pravda('a stránka u nich nemluví o příležitosti',
    /nenazýváme ho příležitostí/.test(sOvereni) && /ověřte cenu/.test(sOvereni));
  pravda('každá z nich je nad mezí podezřelosti',
    rOver.every((r) => r.pct >= PKZ.MEZ_PODEZRELA),
    rOver.map((r) => r.pct + ' %').join(', '));
} else {
  pravda('žádná skoková změna v datech není', !rOver.length);
}

// --- 8) Odkaz na mapu musí filtr opravdu zapnout --------------------
const main = readFileSync(U('js/main.js'), 'utf8');
if (/index\.html\?zlevnene=1#mapa/.test(h)) {
  pravda('mapa umí ?zlevnene=1 z adresy', /\[\?&\]zlevnene=1/.test(main)
    && /\(q\|druh\|maxc\|mina\|zlevnene\)=/.test(main),
    'odkaz by sliboval zapnutý filtr a mapa by ukázala všechno');
} else {
  pravda('bez odkazu na filtr se nic neslibuje', true);
}

// --- 9) Prolinkování a sitemap --------------------------------------
const sm = readFileSync(U('sitemap.xml'), 'utf8');
pravda('sitemap zná nove-pozemky.html', vMapeWebu(sm, SOUBOR));
pravda('a hlásí ji jako denně se měnící',
  /* Mezi <loc> a <changefreq> smí stát <lastmod> (přidané 14. 10.).
     Zkouška hlídá, že je stránka ohlášená jako denně se měnící, ne že
     ty dvě značky stojí hned za sebou. */
  new RegExp('/' + bezKoncovky(SOUBOR) + '</loc>(?:\\s*<lastmod>[^<]*</lastmod>)?\\s*<changefreq>daily').test(sm),
  'robot ji obchází čtyřikrát denně — weekly by znamenalo, že si pro novinky nikdo nepřijde');
for (const odkud of ['pozemky-podle-okresu.html', 'pozemky-do-500-tisic.html', 'pozemky-okres-kolin.html']) {
  if (!existsSync(U(odkud))) continue;
  pravda(`${odkud} na ni odkazuje`,
    readFileSync(U(odkud), 'utf8').includes(`href="${SOUBOR}"`));
}
/* ÚVODNÍ STRÁNKA ŘÍKÁ TOTÉŽ ČÍSLO. Dlaždice „Co je nového" nese počet
   za posledních sedm dní a doplňuje ho týž generátor. Kdyby se ty dvě
   cesty rozešly, slíbí úvod jiné číslo, než jaké pak člověk najde —
   a je to první věc, kterou na webu uvidí. */
{
  const uvod = readFileSync(U('index.html'), 'utf8').replace(/\u00a0/g, ' ');
  const m = new RegExp('data-novinky="7">([\\d\\s]+) ' + kmenSlova(noveZa(7))).exec(uvod);
  pravda('úvodní stránka má dlaždici „Co je nového"', !!m,
    'v index.html není span s data-novinky="7"');
  if (m) pravda(`a uvádí týž počet za 7 dní (${n7})`, cislo(m[1]) === n7,
    `úvod ${cislo(m[1])}, přepočítáno ${n7}`);
  pravda('a dlaždice na tu stránku opravdu vede',
    /href="nove-pozemky\.html"[^>]*>[\s\S]{0,120}Co je nového/.test(uvod));
}

pravda('stránka vede zpátky na hlídání i na regiony',
  h.includes('href="hlidani.html"') && h.includes('href="pozemky-podle-okresu.html"'));

/* ---- PŘEZNAČENÝ ZDROJ SE MEZI NOVINKY NEDOSTANE ----------------
   Když zdroj přes noc změní tvar dat, naskočí dnešek celému zdroji —
   ne proto, že je nový, ale proto, že se nespároval. Robot ty nabídky
   označí (`prezn`, viz fetch-opportunities.mjs) a tady se musí poznat,
   že jim řez novinek nevěří. Je to táž úvaha jako u prvního dne
   evidence, jen kterýkoli den a u jednoho zdroje. */
{
  const dnesIso = '2026-11-03';
  const vz = [
    { first_seen: '2026-10-01', price: 1, area: 1 },          // nejstarší = první den evidence
    { first_seen: '2026-11-03', price: 2, area: 1 },           // opravdu nová
    { first_seen: '2026-11-03', price: 3, area: 1, prezn: 1 }, // nespárovaná, věk neznámý
    { first_seen: '2026-11-02', price: 4, area: 1, prezn: 1 }, // dědí značku z minula
  ];
  const n = NOV.noveNabidky(vz, { dnesIso, dnu: 14 });
  pravda('nabídka s neznámým věkem se mezi novinky nedostane',
    n.length === 1 && n[0].price === 2,
    'novinek ' + n.length + ': ' + JSON.stringify(n.map((o) => o.price)));
  pravda('a nepočítá se ani do počtu novinek',
    NOV.pocetNovych(vz, { dnesIso, dnu: 14 }) === 1,
    'jinak by stránka tvrdila číslo, které si sama nadsadila');
  /* A BEZ ZNAČKY se obě počítají — jinak by kontrola výš mohla projít
     i tehdy, kdyby řez vyhazoval něco úplně jiného. */
  const bez = vz.map((o) => { const k = Object.assign({}, o); delete k.prezn; return k; });
  pravda('bez značky by novinky byly tři (kontrola výš tedy měří značku)',
    NOV.noveNabidky(bez, { dnesIso, dnu: 14 }).length === 3,
    JSON.stringify(NOV.noveNabidky(bez, { dnesIso, dnu: 14 }).map((o) => o.price)));
}

/* ---- DATUM V MAPĚ WEBU U NABÍDKY S NEZNÁMÝM VĚKEM --------------
   Mapa webu nese u každé adresy `lastmod` a to datum se bere z toho,
   kdy se nabídka objevila (naposledZmeneno v generate-parcel-pages).
   Nabídka ze dne, kdy zdroj změnil tvar dat (§356), má `first_seen`
   dnešek, i když visí rok. Změřeno: dnes má dnešní datum 20 stránek
   z 2 003; po jedné takové noci u Bezrealitek by ho mělo 1 629.
   A to je přesně ten „lastmod, který se u všech adres mění každý den"
   — lež, kterou se vyhledávač naučí přehlížet. Hlídá to i
   test-mapa-webu.mjs, ale ten čte HOTOVOU mapu, takže tuhle noc
   nasimulovat nedokáže. */
{
  const GPP = await import('./generate-parcel-pages.mjs');
  const DNES = new Date().toISOString().slice(0, 10);
  pravda('nabídka bez značky své datum do mapy webu dá',
    GPP.naposledZmeneno({ first_seen: DNES }) === DNES,
    'bez tohohle by se zkouška dala splnit tím, že datum nedá nikdo');
  pravda('nabídka se značkou dne už ne',
    GPP.naposledZmeneno({ first_seen: DNES, prezn: DNES }) === null,
    'first_seen je dnešek jen proto, že se nic nespárovalo');
  pravda('ani s dědičnou značkou `1`',
    GPP.naposledZmeneno({ first_seen: DNES, prezn: 1 }) === null,
    'dědičná značka je 1, ne den (prenesZnacku) — kontrola na den by ji propustila');

  /* HISTORIE CENY SE BRÁT MÁ. Je z archivu, a ten se v den přeznačení
     vůbec nezapočítá (§358) — takže co v něm je, je starší a pravdivé.
     Umlčet i ji by znamenalo zahodit datum, které VÍME.
     Čte se kód, protože historii bere z celého archivu podle klíče
     a podstrkovat se nedá. Kotva je na POŘADÍ: značka smí zhasnout
     jen řádek s `first_seen`, a `historieCeny(d)` se musí volat až po
     něm a bez podmínky. Kdyby někdo „zjednodušil" na `if (d.prezn)
     return null` hned na začátku, tahle kontrola spadne. */
  const kodGPP = readFileSync(new URL('./generate-parcel-pages.mjs', import.meta.url), 'utf8');
  const iF = kodGPP.indexOf('export function naposledZmeneno');
  const teloF = iF > 0
    ? kodGPP.slice(iF, kodGPP.indexOf('\n}', iF)).replace(/\/\*[\s\S]*?\*\//g, '')
    : '';
  const iPrezn = teloF.indexOf('prezn');
  const iHist = teloF.indexOf('historieCeny(d)');
  pravda('značka zhasne jen first_seen, historie ceny se bere dál',
    iPrezn > 0 && iHist > iPrezn && !/prezn[\s\S]{0,80}return null/.test(teloF),
    'archiv v ten den nic nezapsal, takže co v něm je, je starší a pravdivé');
}

console.log('Co je nového:');
console.log(zpravy.join('\n'));
console.log(`\n${ok} v pořádku, ${chyb} chyb.`);
process.exit(chyb ? 1 : 0);
