/* Test: rychlý výběr v prohlížeči (celá cesta).
 *
 * Spuštění: node scripts/test-rychly-prohlizec.mjs
 *
 * Logiku balíčku hlídá scripts/test-rychlovyber.mjs. Tady jde o to, co
 * se dá rozbít až v zapojení — a co by škodilo tiše:
 *
 *   · ROZHODNUTÍ SE MUSÍ OPRAVDU ULOŽIT. Karta se posune tak jako tak;
 *     kdyby se zápis nepovedl, vypadalo by to, že vše funguje, a člověk
 *     by o svoje uložené pozemky přišel.
 *   · „ZPĚT" NESMÍ LHÁT. Vrátit kartu a nechat pozemek skrytý by bylo
 *     horší než žádné zpět — člověk by si myslel, že to vzal zpátky.
 *   · JDE TO I BEZ PRSTU. Kdo ovládá web klávesnicí, musí mít cestu.
 */
import { chromium } from 'playwright-core';
import { pricinaChyb } from './chyby-hlaska.mjs';
import { naSeznam } from './zkouska-pohled.mjs';
import { hlasPad } from './zkouska-pad.mjs';
const { BASE } = await import('./falesna-supabase-chat.mjs');

let ok = 0, chyb = 0; const zpravy = [];
/* A KDYŽ TO SPADNE, AŤ TO TAKY NĚCO ŘEKNE — viz scripts/zkouska-pad.mjs.
   Bez tohohle se při výjimce (chybějící prvek, timeout klepnutí) zahodí
   všechny kontroly, které do té chvíle prošly, a v CI zbyde jen stopa. */
hlasPad('Rychlý výběr', zpravy);
function pravda(popis, podm, detail) {
  if (podm) { ok++; zpravy.push('  ✓ ' + popis); }
  else { chyb++; zpravy.push(`  ✕ ${popis}${detail ? '\n      ' + detail : ''}`); }
}

const prohlizec = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await prohlizec.newContext({ bypassCSP: true,  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
const p = await ctx.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForSelector('.opp-item', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(3500);
/* Pohled se žádá jménem: rychlý výběr se pouští z nářadí VÝPISU, a ten je
   v mapovém pohledu skrytý. Výchozí pohled se za dva dny obrátil dvakrát,
   tak se na něj zkouška nespoléhá. */await naSeznam(p);

const stav = () => p.evaluate(() => {
  const cti = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  return {
    otevreno: !(document.getElementById('rv-vrstva') || {}).hidden,
    karta: (document.querySelector('.rv-misto') || { textContent: '' }).textContent.trim(),
    zbyva: ((document.getElementById('rv-zbyva') || { textContent: '' }).textContent || '').replace(/\s+/g, ' '),
    stalo: (document.getElementById('rv-stalo') || { textContent: '' }).textContent,
    zpetVyp: !!(document.getElementById('rv-zpet') || {}).disabled,
    ulozene: cti('pk_fav_v1').length, skryte: cti('pk_skryte_v1').length,
  };
});

pravda('na telefonu je tlačítko rychlého výběru vidět', await p.isVisible('#mc-rychly'));

/* --- A JMENUJE SE PODLE TOHO, CO DĚLÁ ------------------------------
   Stálo na něm jen „Rychlý výběr" — jméno funkce, které může znamenat
   uložený filtr nebo přednastavené hledání. Chvíli to proto byl pruh
   přes celou šířku se dvěma řádky textu („Dvacet karet přes celou
   obrazovku. Doprava uložit, doleva schovat."), jenže ten stál
   uprostřed výpisu mezi nabídkami a majitel webu ho chtěl pryč.
   Teď je to zase pilulka v řádku ovládání nad výpisem — a nese to, co
   je na tom podstatné: SLOVESO. „Procházet po jednom" říká, co se
   stane, na rozdíl od „Rychlý výběr".
   Co znamená doprava a doleva, ukáže úvodní okénko hned po otevření;
   kontroluje to oddíl hned pod tímhle, a to je to místo, kde na tom
   doopravdy záleží — dřív, než člověk první nabídku odsvihne. */
{
  const t = await p.evaluate(() => {
    const e = document.getElementById('mc-rychly');
    return e ? e.innerText.replace(/\s+/g, ' ').trim() : '';
  });
  pravda('a stojí na něm, co se stane, ne jméno funkce',
    /proch[áa]zet/i.test(t) && /po jednom/i.test(t), `na tlačítku stojí „${t}"`);
}
await p.click('#mc-rychly');
await p.waitForTimeout(800);

/* --- VYSVĚTLOVÁNÍ JE NA TLAČÍTKÁCH, NE V OKÉNKU PŘED FUNKCÍ -------
   Do 18. 12. 2026 se napoprvé ukázalo okénko „Pozemky po jednom" se
   třemi řádky o tom, co dělá doprava a doleva — a kartu i tlačítka
   na tu dobu schovalo. Majitel: „odstraň přebytečné rádce a texty,
   co jen otravují." Odešlo celé, protože totéž stojí na třech
   tlačítkách pod kartou („Uložit", „Tenhle ne", „Zpět") a jedna věta
   pod nimi dodává to jediné, co z tlačítek vidět není: že totéž jde
   prstem. Tahle kontrola hlídá, že se okénko nevrátí zadními vrátky
   a že to, co říkalo, je pořád někde napsané. */
{
  const u = await p.evaluate(() => ({
    uvod: !!document.getElementById('rv-uvod'),
    otaznik: !!document.getElementById('rv-jak'),
    karta: !!document.querySelector('.rv-karta'),
    tlacitka: Array.from(document.querySelectorAll('.rv-akce .rv-btn'))
      .map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim()).join(' | '),
    napoveda: (document.querySelector('.rv-napoveda') || { innerText: '' })
      .innerText.replace(/\s+/g, ' ').trim(),
  }));
  pravda('před funkcí nestojí žádné okénko s vysvětlením', !u.uvod && !u.otaznik,
    `rv-uvod ${u.uvod}, rv-jak ${u.otaznik}`);
  pravda('karta je rovnou tady', u.karta, 'karta nepřišla');
  pravda('a co se stane, stojí na tlačítkách',
    /Uložit/.test(u.tlacitka) && /Tenhle ne/.test(u.tlacitka) && /Zpět/.test(u.tlacitka),
    u.tlacitka);
  pravda('a směr tahu je napsaný pod nimi',
    /[Dd]oprava/.test(u.napoveda) && /[Dd]oleva/.test(u.napoveda), u.napoveda);
}

const s0 = await stav();
pravda('otevře se vrstva s kartou', s0.otevreno && s0.karta.length > 0, JSON.stringify(s0));
pravda('a na začátku není co vracet', s0.zpetVyp === true);
pravda('nic uloženého ani skrytého zatím není', s0.ulozene === 0 && s0.skryte === 0,
  `uložené ${s0.ulozene}, skryté ${s0.skryte}`);

/* --- uložení se musí opravdu zapsat ------------------------------- */
await p.click('#rv-ano'); await p.waitForTimeout(500);
const s1 = await stav();
pravda('„Uložit" pozemek OPRAVDU uloží (ne jen posune kartu)', s1.ulozene === 1, `uložené ${s1.ulozene}`);
pravda('a posune se na jinou nabídku', s1.karta !== s0.karta, `${s0.karta} → ${s1.karta}`);
pravda('a řekne, co se stalo', /Uloženo/.test(s1.stalo), `hláška „${s1.stalo}"`);

/* --- skrytí taky ---------------------------------------------------- */
await p.click('#rv-ne'); await p.waitForTimeout(500);
const s2 = await stav();
pravda('„Tenhle ne" pozemek opravdu skryje', s2.skryte === 1, `skryté ${s2.skryte}`);

/* --- A TO HLAVNÍ: zpět nesmí lhát --------------------------------- */
await p.click('#rv-zpet'); await p.waitForTimeout(500);
const s3 = await stav();
pravda('„Zpět" skrytí OPRAVDU odvolá (ne jen vrátí kartu)', s3.skryte === 0, `skryté ${s3.skryte}`);
pravda('a vrátí se na tu kartu, ať se dá rozhodnout jinak', s3.karta === s1.karta,
  `čekáno ${s1.karta}, je ${s3.karta}`);
pravda('a uložený pozemek z předchozího kroku zůstal', s3.ulozene === 1, `uložené ${s3.ulozene}`);

/* --- klávesnice ---------------------------------------------------- */
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
const s4 = await stav();
pravda('šipkou doprava jde uložit i bez prstu', s4.ulozene === 2, `uložené ${s4.ulozene}`);
await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(500);
pravda('a šipkou doleva skrýt', (await stav()).skryte === 1);
await p.keyboard.press('Escape'); await p.waitForTimeout(600);
pravda('Escape vrstvu zavře', (await stav()).otevreno === false);

/* --- VIDĚT, ŽE SE NĚCO STALO --------------------------------------
   Stížnost od člověka, který web používá: „chtělo by to animaci, když
   klikám, že si ho ukládám — nikde to nevidím." Odezva byla jediný
   řádek písmem 14 px pod kartou a karta se tiše vyměnila za jinou.
   Třídy se sledují přes MutationObserver, ne čtením po kliknutí:
   animace trvá 300 ms a na pomalém stroji by se stihla uklidit dřív,
   než by se test stačil zeptat. Kontrola by pak padala náhodně. */
await p.click('#mc-rychly'); await p.waitForTimeout(900);
await p.evaluate(() => {
  window.__tridy = [];
  const zapis = (el) => new MutationObserver(() => window.__tridy.push(String(el.className)))
    .observe(el, { attributes: true, attributeFilter: ['class'] });
  document.querySelectorAll('#rv-karta, #rv-ano').forEach(zapis);
});
await p.click('#rv-ano'); await p.waitForTimeout(600);
const videt = await p.evaluate(() => window.__tridy || []);
pravda('karta při uložení odletí doprava (vidět, že rozhodnutí zabralo)',
  videt.some((t) => /odlet-vpravo/.test(t)), JSON.stringify(videt));
pravda('a na kartě se při tom ukáže razítko „Uloženo"',
  videt.some((t) => /chystam-ano/.test(t)), JSON.stringify(videt));
pravda('a srdíčko na tlačítku poskočí', videt.some((t) => /zabralo/.test(t)), JSON.stringify(videt));
/* ZNAČKA ULOŽENÉHO JE ZÁLOŽKA, NE SRDCE. Do 29. 10. tahle kontrola
   hledala v textu znak ♥ — jenže to byl znak z PÍSMA, a web mezitím
   kreslí značky vlastní sadou (§219). Srdce navíc nebylo nikde jinde
   na webu: uložené se všude značí záložkou. Měří se proto obojí:
   že je vidět ČÍSLO a že u něj stojí ta správná ikona ze sady. */
const bilance = await p.evaluate(() => ({
  text: (document.getElementById('rv-bilance') || {}).textContent || '',
  zalozka: !!document.querySelector('#rv-bilance .rvb-ano use[href="#i-zalozka"]'),
}));
pravda('a v hlavičce je vidět, kolik toho člověk uložil',
  /\d/.test(bilance.text) && bilance.zalozka,
  `v hlavičce stojí „${bilance.text}", ikona záložky: ${bilance.zalozka}`);

/* --- DÁVKA MÁ KONEC NA DOHLED -------------------------------------
   Napoprvé se sypal celý výpis: v hlavičce stálo „Zbývá 1 955" a konec
   byl po dvou tisících rozhodnutích, tedy nikdy. Teď se nabízí dvacet
   karet a je vidět, kolikátá je na řadě. */
/* MEZERY SE SJEDNOTÍ UŽ PŘI ČTENÍ — a tahle zkouška je důkaz, proč.
   Hlavička říká „Karta 3 z 20" a česká sazba do ní správně vloží
   nezlomitelnou mezeru („z\u00a020"). Vzor `/z (\d+)/` s obyčejnou
   mezerou pak nenašel nic, `davka` vyšla NULA, smyčka níž stiskla
   jednu šipku místo jedenadvaceti, dávka nikdy neskončila a zkouška
   spadla až na kliku do tlačítka, které se nikdy neobjevilo —
   `page.click: Timeout 30000ms exceeded`. Z jednoho vzoru kaskáda,
   která vypadala jako rozbitý web. Byl v pořádku. */
const hlavicka = await p.evaluate(() => ((document.getElementById('rv-zbyva') || {}).textContent || '').replace(/\s+/g, ' ') || '');
pravda('hlavička říká, kolikátá karta z dávky je na řadě (ne „zbývá 1 955")',
  /^Karta \d+ z \d+$/.test(hlavicka.trim()) && !/1\s*9\d\d/.test(hlavicka),
  `v hlavičce stojí „${hlavicka}"`);
const davka = Number((hlavicka.match(/z (\d+)/) || [])[1] || 0);
pravda('a dávka je tak velká, aby se dala dojet (nejvýš 30 karet)',
  davka > 0 && davka <= 30, `dávka ${davka}`);
{
  const n = await p.evaluate(() => (document.querySelector('.rv-napoveda') || {}).textContent || '');
  pravda('pod tlačítky stojí, co se s pozemkem stane', /schov/i.test(n),
    `nápověda o skrytí z výpisu tam není: „${n.trim()}"`);
  /* A ROVNOU KTERÝM SMĚREM. Stálo tu jen „Posuňte kartu prstem" —
     takže se člověk musel odvážit zatáhnout, aby zjistil, co se stane,
     a tah je přitom nevratnější než klepnutí na tlačítko. */
  pravda('a kterým směrem se co děje', /doprava/i.test(n) && /doleva/i.test(n),
    `v nápovědě stojí „${n.trim()}"`);
}

// Dojet dávku do konce — konec musí opravdu přijít a nabídnout další.
for (let i = 0; i < davka + 1; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(90); }
await p.waitForTimeout(600);
const konec = await p.evaluate(() => ({
  text: (document.querySelector('.rv-konec') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(),
  dalsi: !!document.getElementById('rv-dalsi'),
  hlavicka: ((document.getElementById('rv-zbyva') || {}).textContent || '').replace(/\s+/g, ' '),
}));
pravda('dávka opravdu skončí', /Dávka hotová/.test(konec.text), JSON.stringify(konec));
pravda('a konec řekne, kde uložené pozemky najdu', /Uložené/.test(konec.text), konec.text.slice(0, 160));
pravda('a nabídne další dávku, ne nekonečné sypání karet', konec.dalsi, konec.text.slice(0, 160));
await p.click('#rv-dalsi'); await p.waitForTimeout(700);
const po = await p.evaluate(() => ({
  hlavicka: ((document.getElementById('rv-zbyva') || {}).textContent || '').replace(/\s+/g, ' '),
  karta: (document.querySelector('.rv-misto') || { textContent: '' }).textContent.trim(),
}));
pravda('„Projít dalších" naloží novou dávku', /^Karta 1 z/.test((po.hlavicka || '').trim()) && po.karta.length > 0,
  JSON.stringify(po));

/* --- rozhodnuté se nevrací ----------------------------------------
   Logiku hlídá scripts/test-rychlovyber.mjs; tady jde o zapojení —
   že se do balíčku opravdu předají obě sady (uložené i skryté). */
const nevraci = await p.evaluate(() => {
  const cti = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  const rozhodnute = cti('pk_fav_v1').concat(cti('pk_skryte_v1'));
  /* Porovnává se KLÍČ pozemku z data-pk, ne jméno obce: obcí s víc
     pozemky jsou v datech stovky, takže shoda jména by nic neznamenala. */
  const k = (document.getElementById('rv-karta') || { dataset: {} }).dataset.pk || '';
  return { rozhodnutych: rozhodnute.length, nabizi: k,
    maKlic: !!k, kolize: rozhodnute.filter((x) => x === k).length };
});
pravda('rozhodnutých je dost na to, aby kontrola něco znamenala',
  nevraci.rozhodnutych >= 5, `rozhodnuto ${nevraci.rozhodnutych}`);
pravda('nabízená karta nese klíč pozemku (jinak není co porovnávat)', nevraci.maKlic,
  'karta nemá data-pk');
pravda('a nabízená karta není ani jeden z nich', nevraci.kolize === 0,
  `nabízí „${nevraci.nabizi}", a ten je mezi rozhodnutými`);

/* --- POZNÁMKA ROVNOU PŘI TŘÍDĚNÍ --------------------------------
   Přání: „zde by taky měla být možnost přidat poznámku." Při třídění po
   jedné kartě je právě ta chvíle, kdy člověk ví, proč si pozemek nechává
   — a dosud to neměl kam napsat; musel ho uložit, dojet dávku, najít ho
   ve výpisu a otevřít.
   Měří se tři věci: že se poznámka uloží pod klíč TÉ karty (tedy je to
   táž poznámka, jakou ukazuje výpis i stránka pozemku, ne druhá vedle
   ní), že psaní nehne kartou, a že se při přechodu na další kartu
   nepřenese do cizí nabídky. */
{
  /* KLÍČ SE SKLÁDÁ Z OBOJÍHO: z pkey té karty (data-pk) a z výměry, kterou
     karta ukazuje v řádku čísel. Prosté data-pk je HRUBÝ klíč — pod jedním
     leží až pět různých pozemků — a poznámky se ukládají pod složený klíč
     (window.PKKlic.klicPozemku), stejně jako to skládá scripts/test-poznamky.mjs.
     Dokud se tu čekal hrubý klíč, zkouška hlásila vadu, která v aplikaci
     není. */
  const prectiKartu = () => p.evaluate(() => {
    const k = (document.getElementById('rv-karta') || { dataset: {} }).dataset.pk || '';
    let v = 0;
    /* Výměra stojí od 24. 12. za názvem nabídky („· 1 104 m²"),
       jako na kartě ve výpisu; dřív to byla pilulka .rv-cislo. */
    for (const el of document.querySelectorAll('#rv-karta .rv-figures')) {
      const t = (el.textContent || '').replace(/[\s\u00a0\u00b7]/g, '');
      const m = t.match(/^(\d+)m²$/);
      if (m) { v = Number(m[1]); break; }
    }
    /* Druh se čte z data-druh, ne z nadpisu: do klíče jde syrový
       `druh` z dat („byt"), kdežto nadpis karty tiskne složené jméno
       nabídky („Dražba bytu"). */
    const dr = ((document.getElementById('rv-karta') || { dataset: {} }).dataset.druh || '').trim();
    return { pk: k, vymera: v, druh: dr };
  });
  /* DOLISTUJEME KE KARTĚ S VÝMĚROU, MÍSTO ABYCHOM BRALI PRVNÍ.
     Tahle část skládá klíč z toho, co karta UKAZUJE, aby neopisovala
     implementaci. U pozemku BEZ výměry to ale nejde: klíč je pak
     pkey + „#v0" + otisk druhu (js/klic.js), a otisk na obrazovce
     nikde není. Dokud se brala prostě první karta, záleželo to na
     tom, kterou nabídku zrovna vynese denní zamíchání „Doporučených"
     — 19. 10. vyšla Hrabová s výměrou 0 a zkouška spadla na tom, že
     sama neumí poskládat klíč, ne na vadě v aplikaci.
     Hledá se proto mezi prvními deseti karta s výměrou. Když by žádná
     taková nebyla, řekne se to rovnou — mlčky měřit dál by znamenalo
     prohlásit za ověřené něco, co ověřené není. */
  /* POČKAT, AŽ KARTA DOLETÍ — a ne na hodinky.
     Rozhodnutí přilepí kartě „odlet-vpravo/vlevo" a další kartu vykreslí
     až o 300 ms později (js/main.js, rvRozhodni). Dokud se tu čekalo
     260 ms, čtení i klepnutí padlo doprostřed toho okna: políčko poznámky
     se otevřelo na kartě, kterou překreslení zahodilo, napsaný text se
     ztratil a šipka zase posouvala karty. Přesně tím spadl v CI běh 553
     (tři kontroly níž), zatímco tady to procházelo — smyčka se obvykle
     vůbec neotočí. Čeká se proto na STAV balíčku: karta je na místě a
     nikam neletí. */
  const dolet = () => p.waitForFunction(() => {
    const k = document.getElementById('rv-karta');
    return !!k && !/odlet-|chystam-/.test(k.className);
  }, null, { timeout: 15000 });
  await dolet();
  let karta = await prectiKartu();
  for (let i = 0; i < 10 && !(karta.vymera > 0); i++) {
    await p.keyboard.press('ArrowRight');
    await dolet();
    karta = await prectiKartu();
  }
  /* HRUBÝ klíč slouží jen k poznání, že je to táž karta; poznámka se
     ukládá pod složený. */
  const pkHrube = karta.pk;
  /* DRUH JE OD 22. 12. SOUČÁSTÍ KLÍČE I U NABÍDEK S VÝMĚROU (js/klic.js:
     dva byty a komerční objekt 40 m² na jedněch souřadnicích se jinak
     slily v jeden a uložit jeden znamenalo označit všechny tři). Pravidlo
     „pkey + výměra + druh" je tu napísané, čte se z toho, co karta UKAZUJE
     — jen SAMOTNÝ OTISK se počítá funkcí ze stránky, protože hash na
     obrazovce nikde není a přepsání sha-čehosi do zkoušky by nehlídalo nic. */
  const klic = karta.pk ? await p.evaluate(([pk, v, dr]) => pk + '#v' + v
    + (dr ? 'd' + window.PKKlic.otisk(String(dr).trim().toLowerCase()) : ''),
  [karta.pk, karta.vymera, karta.druh]) : '';
  /* PŘEDPOKLAD: kdyby karta výměru neukazovala, složil by se klíč „#v0"
     a kontrola níž by prošla na náhodě. */
  pravda('karta ukazuje výměru, ze které se klíč skládá', karta.vymera > 0,
    `karta ${karta.pk}, výměra ${karta.vymera}`);
  /* ROZHODOVACÍ ÚDAJE A CESTA K INZERÁTU (27. 12. 2026).
     Karta procházení nesla jen druh, místo a cenu; odznaky, podle
     kterých se rozhoduje („Dražba za 1 měs.", „−46 % proti okolí",
     „Zlevněno o 10 %"), zůstávaly ve výpisu. Zkouška neměří, že je
     odznak na KAŽDÉ kartě — u nabídky bez termínu, bez historie ceny
     a bez spolehlivého odhadu tam po právu žádný není. Měří, že se
     kreslí vůbec: projde se šest karet a aspoň jedna musí nějaký nést.
     ŠEST ROZHODNUTÍ SE PAK VRÁTÍ ZPĚT. „Tenhle ne" schovává nabídku
     z výpisu doopravdy a napořád — kdyby to tu zůstalo, měřily by
     další kontroly jinou dávku, než jakou vidí člověk. Tlačítko
     „Zpět" je od toho, že obojí jde vrátit; zkouška ho tím zároveň
     prověří. */
  const faktaDavka = await p.evaluate(async () => {
    let s_fakta = 0, s_karet = 0, s_odkazu = 0, prvni = '', prvniPk = '';
    const dej = () => document.querySelector('.rv-karta');
    prvniPk = (dej() || {}).dataset ? dej().dataset.pk : '';
    for (let i = 0; i < 6; i++) {
      const k = dej();
      if (!k) break;
      s_karet++;
      const f = k.querySelector('.rv-fakta');
      if (f) { s_fakta++; if (!prvni) prvni = f.textContent.trim(); }
      const a = k.querySelector('a.rv-otevrit');
      if (a && /pozemek\.html\?p=/.test(a.getAttribute('href') || '')
        && a.getAttribute('target') === '_blank') s_odkazu++;
      const ne = document.getElementById('rv-ne');
      if (!ne) break;
      ne.click();
      await new Promise((r) => setTimeout(r, 220));
    }
    for (let i = 0; i < s_karet; i++) {
      const z = document.getElementById('rv-zpet');
      if (!z || z.disabled) break;
      z.click();
      await new Promise((r) => setTimeout(r, 220));
    }
    const zpatky = (dej() || {}).dataset ? dej().dataset.pk : '';
    return { s_fakta, s_karet, s_odkazu, prvni, vraceno: zpatky === prvniPk };
  });
  pravda('karty procházení nesou odznaky, podle kterých se rozhoduje',
    faktaDavka.s_fakta > 0,
    `ze ${faktaDavka.s_karet} karet nemá odznak žádná`);
  pravda('a z každé karty vede cesta na celý inzerát (nový list)',
    faktaDavka.s_karet > 0 && faktaDavka.s_odkazu === faktaDavka.s_karet,
    `odkaz má ${faktaDavka.s_odkazu} ze ${faktaDavka.s_karet} karet`);
  pravda('„Zpět" vrátí dávku do původního stavu (nic nezůstane schované)',
    faktaDavka.vraceno === true, JSON.stringify(faktaDavka));
  const start = await p.evaluate(() => ({
    vyzva: !!document.getElementById('rv-pozn-vyzva'),
    skryte: (document.getElementById('rv-pozn') || {}).hidden,
  }));
  pravda('na kartě je nabídka „Přidat poznámku"', start.vyzva === true, JSON.stringify(start));
  pravda('a políčko je do klepnutí schované (karta má zůstat čitelná)',
    start.skryte === true, JSON.stringify(start));
  if (start.vyzva) {
    await p.evaluate(() => document.getElementById('rv-pozn-vyzva').click());
    /* POLÍČKO MUSÍ BÝT OPRAVDU VIDĚT. Do skrytého textarea
       playwrightovské p.type klidně „napíše" — klávesy spadnou do stránky
       a nikam se nezapíšou, takže by se dál měřilo nic. Proto se na
       otevření čeká a zároveň se o něm mlčí jen tak dlouho, dokud se
       nedočká: když se nedočká, je to vypsaná chyba, ne tiché čekání. */
    const otevreno = await p.waitForFunction(() => {
      const t = document.getElementById('rv-pozn');
      return !!t && t.hidden === false;
    }, null, { timeout: 10000 }).then(() => true).catch(() => false);
    pravda('klepnutí na „Přidat poznámku" políčko opravdu otevře', otevreno,
      'políčko zůstalo schované');
    /* KURZOR SE MĚŘÍ TEĎ, PŘED PSANÍM. p.type si políčko zaměří sám, takže
       po něm by kontrola měřila playwright, ne web — a to si zkouška už
       jednou nechala projít (sabotáž, která aplikaci zaměření vzala, jí
       proklouzla). Kdo klepl na „Přidat poznámku", má mít kurzor rovnou
       v políčku; druhé klepnutí navíc je vada. */
    const kurzorHned = await p.evaluate(() => (document.activeElement || {}).id || '');
    pravda('a rovnou v něm stojí kurzor (psát jde bez druhého klepnutí)',
      kurzorHned === 'rv-pozn', `zaměřeno „${kurzorHned}"`);
    await p.type('#rv-pozn', 'U lesa, zavolat.');
    /* Zápis je odložený o 600 ms (js/main.js). Čeká se na jeho VÝSLEDEK,
       ne na uplynulou dobu; když nepřijde, řekne to kontrola níž. */
    await p.waitForFunction((k) => {
      let m = {};
      try { m = JSON.parse(localStorage.getItem('pk_poznamky_v1') || '{}'); } catch (e) {}
      return !!(m[k] && /U lesa/.test(m[k].text || ''));
    }, klic, { timeout: 10000 }).catch(() => {});
    const ulozeno = await p.evaluate((k) => {
      let m = {};
      try { m = JSON.parse(localStorage.getItem('pk_poznamky_v1') || '{}'); } catch (e) {}
      const t = document.getElementById('rv-pozn-ulozit');
      return { stav: (document.getElementById('rv-pozn-stav') || {}).textContent,
        tlacitko: t ? (t.textContent || '').trim() : null, zhasle: t ? t.disabled : null,
        podKlicem: !!(m[k] && /U lesa/.test(m[k].text || '')), klice: Object.keys(m) };
    }, klic);
    /* HLÁSÍ TO TLAČÍTKO, NE ŘÁDEK VEDLE. Do 18. 12. stálo „uloženo"
       ve stavovém řádku a tlačítko neexistovalo; teď je tlačítko
       a říká „Uloženo" samo, takže řádek vedle opakuje jen to, co
       tlačítko neřekne (že pozemek přibyl mezi uložené). Kdyby se
       měřil dál jen ten řádek, prošlo by i rozhraní, kde o uložení
       nikde nestojí ani slovo. */
    pravda('poznámka se uloží a řekne to tlačítkem',
      /Uloženo/i.test(ulozeno.tlacitko || '') && ulozeno.zhasle === true,
      `tlačítko „${ulozeno.tlacitko}", zhaslé ${ulozeno.zhasle}`);
    pravda('a uloží se pod klíč TÉ karty', ulozeno.podKlicem === true,
      `karta ${klic}, uloženo pod ${JSON.stringify(ulozeno.klice)}`);
    /* Šipky jinak kartu rozhodují — uprostřed psaní by pozemek odletěl.
       Kurzor se sem nestaví znovu: psaní ho v políčku nechalo. Dřív tu
       bylo p.focus('#rv-pozn') — a to je past: skryté políčko zaměří
       „úspěšně", kurzor zůstane ve stránce a šipka pak kartou pohne
       právem. Kde kurzor stojí, se proto měří a je to součást kontroly:
       bez něj by neznamenala nic. */
    const kdeKurzor = await p.evaluate(() => (document.activeElement || {}).id || '');
    await p.keyboard.press('ArrowRight');
    /* Bez čekání: rozhodnutí přilepí kartě třídu „odlet-" ještě v obsluze
       klávesy, takže hned po stisku je vidět i rozhodnutí, které se teprve
       chystá překreslit. Čekat na hodinky by znamenalo měřit pozdě. */
    const poSipce = await p.evaluate(() => {
      const k = document.getElementById('rv-karta') || { dataset: {}, className: '' };
      return { pk: k.dataset.pk || '', leti: /odlet-/.test(k.className || '') };
    });
    pravda('šipka uprostřed psaní kartou nehne',
      kdeKurzor === 'rv-pozn' && poSipce.pk === pkHrube && !poSipce.leti,
      `kurzor „${kdeKurzor}", před ${pkHrube}, po ${poSipce.pk}`
      + (poSipce.leti ? ' (a karta odlétá)' : ''));
    await p.evaluate(() => document.getElementById('rv-ne').click());
    await p.waitForFunction((pk) => {
      const k = document.getElementById('rv-karta');
      return !!k && !/odlet-|chystam-/.test(k.className) && (k.dataset.pk || '') !== pk;
    }, pkHrube, { timeout: 15000 }).catch(() => {});
    const dalsi = await p.evaluate(() => ({
      karta: (document.getElementById('rv-karta') || { dataset: {} }).dataset.pk || '',
      hodnota: (document.getElementById('rv-pozn') || { value: null }).value,
    }));
    pravda('a na další kartě je políčko prázdné (poznámka se nepřenese)',
      dalsi.karta !== pkHrube && !dalsi.hodnota, JSON.stringify(dalsi));
  }
}

/* Druhé otevření: dřív se tu měřilo, že se úvodní okénko neukáže
   podruhé. Okénko není, tak se měří to, co zůstalo — že se vrstva
   otevře znovu a karta v ní je. */
{
  await p.click('#rv-zavrit');
  await p.waitForTimeout(400);
  await p.click('#mc-rychly');
  await p.waitForTimeout(700);
  pravda('podruhé se vrstva otevře rovnou u karty',
    await p.evaluate(() => !document.getElementById('rv-vrstva').hidden
      && !!document.querySelector('.rv-karta')), 'karta nepřišla');
}

await ctx.close(); await prohlizec.close();
console.log(`\nRychlý výběr v prohlížeči: ${ok + chyb} kontrol`);
console.log(zpravy.join('\n'));
if (chyb) { console.error(`\n::error::Rychlý výběr: ${chyb} kontrol neprošlo.${pricinaChyb(zpravy)}`); process.exit(1); }
console.log(`\n${ok} v pořádku, 0 chyb\n`);
process.exit(0);
