/* „Na co mám?" — z rozpočtu na místa, kde se za něj dá koupit.
 * ====================================================================
 * Web uměl odpovědět „kolik stojí pozemek tady". Tohle je otázka,
 * kterou má kupující první a která se nikde zadat nedala: mám milion,
 * kde za to něco koupím.
 *
 * NIC SE NEODHADUJE. Počítají se skutečné nabídky, které se do
 * rozpočtu vejdou — výsledek je tedy věta „v okrese Benešov je sedm
 * takových", ne model. Když se nevejde nic, řekne se to a připojí se
 * nejlevnější nabídka, která zadání jinak odpovídá: to je ta jediná
 * užitečná odpověď na „tolik peněz nestačí".
 *
 * Data: data/rozpocet.json — čtyři čísla na nabídku (okres, druh,
 * cena, výměra), 26 kB místo 633 kB celých dat. Co se do řezu
 * nedostane a proč, stojí v scripts/generate-rozpocet.mjs.
 */
(function () {
  'use strict';

  var MAX_OKRESU = 12;          // víc nikdo nečte, zbytek je za tlačítkem
  var vseOkresy = false;        // rozbaleno na požádání (tlačítko pod seznamem)
  var posledniZadani = null;    // ať se seznam sbalí jen při skutečné změně zadání
  var data = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

  /* Čeština má tři tvary. „2 nabídek" je ostuda, kterou tenhle web už
   * jednou opravoval jinde (js/min/mail-sklad u pošty). */
  function tvarNabidka(n) {
    if (n === 1) return 'nabídka';
    if (n >= 2 && n <= 4) return 'nabídky';
    return 'nabídek';
  }
  function tvarOkres(n) {
    if (n === 1) return 'okrese';
    return 'okresech';
  }

  /** Přečte zadání z formuláře. Prázdné pole znamená „neřeším". */
  function zadani() {
    function cislo(id) {
      var el = document.getElementById(id);
      if (!el) return null;
      var v = String(el.value || '').replace(/[\s ]/g, '').replace(',', '.');
      if (!v) return null;
      var n = Number(v);
      return isFinite(n) && n > 0 ? n : null;
    }
    var d = document.getElementById('rz-druh');
    return {
      rozpocet: cislo('rz-rozpocet'),
      odVymery: cislo('rz-od'),
      doVymery: cislo('rz-do'),
      druh: d && d.value !== '' ? Number(d.value) : null,
    };
  }

  /** Vybere nabídky, které zadání odpovídají. Čistá funkce kvůli zkoušce. */
  function vyber(rez, z) {
    var ven = [];
    if (!rez || !rez.n) return ven;
    for (var i = 0; i < rez.n.length; i++) {
      var r = rez.n[i];                       // [okres, druh, cena, výměra]
      if (z.druh != null && r[1] !== z.druh) continue;
      if (z.odVymery != null && r[3] < z.odVymery) continue;
      if (z.doVymery != null && r[3] > z.doVymery) continue;
      ven.push(r);
    }
    return ven;
  }

  /** Rozdělí vybrané na „vejde se do rozpočtu" a zbytek. */
  function podleRozpoctu(vybrane, rozpocet) {
    var do_ = [], nad = [];
    for (var i = 0; i < vybrane.length; i++) {
      (rozpocet == null || vybrane[i][2] <= rozpocet ? do_ : nad).push(vybrane[i]);
    }
    return { do: do_, nad: nad };
  }

  /** Sečte podle okresu a seřadí: nejdřív kde je z čeho vybírat. */
  function poOkresech(rez, radky) {
    var m = {};
    for (var i = 0; i < radky.length; i++) {
      var o = radky[i][0];
      if (!m[o]) m[o] = { o: o, pocet: 0, nejlevnejsi: Infinity };
      m[o].pocet++;
      if (radky[i][2] < m[o].nejlevnejsi) m[o].nejlevnejsi = radky[i][2];
    }
    var pole = [];
    for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k)) pole.push(m[k]);
    /* Při shodném počtu rozhoduje nejlevnější nabídka, a teprve pak
     * abeceda — jinak by se pořadí měnilo samo mezi dvěma načteními. */
    pole.sort(function (a, b) {
      return b.pocet - a.pocet || a.nejlevnejsi - b.nejlevnejsi
        || String(rez.okresy[a.o]).localeCompare(String(rez.okresy[b.o]), 'cs');
    });
    return pole;
  }

  function radekOkresu(rez, x) {
    var jmeno = esc(rez.okresy[x.o]);
    var soubor = rez.soubory && rez.soubory[x.o];
    var kde = soubor ? '<a class="rz-okres" href="' + esc(soubor) + '">' + jmeno + '</a>'
      : '<span class="rz-okres">' + jmeno + '</span>';
    return '<li class="rz-radek">' + kde
      + '<b class="rz-pocet">' + x.pocet + '</b>'
      + '<span class="rz-detail">od ' + fmt(x.nejlevnejsi) + '\u00a0Kč</span></li>';
  }

  function vykresli() {
    var cil = document.getElementById('rz-vysledek');
    if (!cil) return;
    posledniZadani = JSON.stringify(zadani());
    if (!data) { cil.innerHTML = '<p class="rz-pozn">Načítám nabídky…</p>'; return; }
    var z = zadani();
    if (z.rozpocet == null) {
      cil.innerHTML = '<p class="rz-pozn">Napište rozpočet a hned uvidíte, kde se za něj dá koupit.</p>';
      return;
    }
    if (z.odVymery != null && z.doVymery != null && z.odVymery > z.doVymery) {
      cil.innerHTML = '<p class="rz-pozn">Výměra „od" je větší než „do" — prohoďte je.</p>';
      return;
    }

    var vybrane = vyber(data, z);
    var del = podleRozpoctu(vybrane, z.rozpocet);

    if (!del.do.length) {
      /* ŽÁDNÁ ODPOVĚĎ NENÍ TAKY ODPOVĚĎ, ale sama o sobě k ničemu.
       * Užitečné je, o kolik to nestačí — tedy kolik stojí nejlevnější
       * nabídka, která zadání jinak odpovídá. */
      if (!vybrane.length) {
        cil.innerHTML = '<p class="rz-nic">Takový pozemek teď v nabídce není — ani dráž.'
          + ' Zkuste povolit větší rozsah výměry nebo jiný druh.</p>';
        return;
      }
      var nej = Infinity;
      for (var i = 0; i < vybrane.length; i++) if (vybrane[i][2] < nej) nej = vybrane[i][2];
      cil.innerHTML = '<p class="rz-nic">Do ' + fmt(z.rozpocet) + ' Kč se teď nevejde nic.'
        + ' Nejlevnější pozemek, který jinak odpovídá, stojí <b>' + fmt(nej) + ' Kč</b>'
        + ' — chybí vám ' + fmt(nej - z.rozpocet) + ' Kč.</p>';
      return;
    }

    var okresy = poOkresech(data, del.do);
    /* VŠECHNY SE DAJÍ DOOPRAVDY UKÁZAT (25. 12.).
       Stála tu věta „a dalších 14 okresů s menším počtem“ a žádná
       cesta k nim — přitom je ten zbytek dávno načtený v paměti,
       jen se neukazoval. Majitel zakroužkoval přesně takovou větu
       v hlídání („nejde vidět, musí to být viditelné“) a řekl, že to
       platí na celém webu. Tlačítko je .vic-btn, tedy téhož tvaru jako
       tam. Rozbalení si pamatuje jen do příští změny zadání: nový
       rozpočet je nová odpověď a začíná se zase dvanácti. */
    var vypsat = vseOkresy ? okresy : okresy.slice(0, MAX_OKRESU);
    var zbytek = okresy.length - vypsat.length;
    var html = '<p class="rz-shrnuti">Do <b>' + fmt(z.rozpocet) + ' Kč</b> se vejde <b>'
      + fmt(del.do.length) + ' ' + tvarNabidka(del.do.length) + '</b> v '
      + fmt(okresy.length) + ' ' + tvarOkres(okresy.length) + '.</p>'
      + '<ol class="rz-seznam">' + vypsat.map(function (x) { return radekOkresu(data, x); }).join('') + '</ol>';
    if (zbytek > 0) {
      html += '<p class="vic-pocet">a dalších ' + fmt(zbytek) + ' '
        + (zbytek === 1 ? 'okres' : tvarOkres(zbytek)) + ' s menším počtem.</p>'
        + '<p class="vic-akce"><button type="button" class="vic-btn" id="rz-vse">'
        + 'Zobrazit všechny okresy</button></p>';
    } else if (vseOkresy && okresy.length > MAX_OKRESU) {
      html += '<p class="vic-akce"><button type="button" class="vic-btn" id="rz-min">'
        + 'Ukázat jen prvních ' + MAX_OKRESU + '</button></p>';
    }
    cil.innerHTML = html;
    /* POSLUCHAČ SEDÍ NA OBALU, NE NA TLAČÍTKU — a stálo to hodinu.
       Tlačítko žije uvnitř #rz-vysledek, který se celý přepisuje; kliknutí
       na ně nejdřív odešle zaostření z pole s rozpočtem, to vyvolá
       'change', ten překreslí výsledek — a tlačítko, na kterém začal
       stisk, už v dokumentu není, takže se klik nikam nedonese.
       (Naměřeno: `element.click()` z konzole fungoval, prst ani myš ne.)
       Posluchač na obalu přežije každé překreslení. */
    if (!cil.dataset.vicZapojeno) {
      cil.dataset.vicZapojeno = '1';
      cil.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('#rz-vse, #rz-min') : null;
        if (!t) return;
        vseOkresy = t.id === 'rz-vse';
        vykresli();
      });
    }
  }

  function nacti() {
    var url = 'data/rozpocet.json';
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      data = j;
      naplnDruhy();
      vykresli();
    }).catch(function () {
      var cil = document.getElementById('rz-vysledek');
      /* Mlčet by znamenalo, že stránka vypadá jako „nic nenalezeno" —
       * a to je jiná věta než „nepodařilo se načíst". */
      if (cil) cil.innerHTML = '<p class="rz-pozn">Nabídky se nepodařilo načíst. Zkuste stránku obnovit.</p>';
    });
  }

  function naplnDruhy() {
    var sel = document.getElementById('rz-druh');
    if (!sel || !data || !data.druhy || sel.options.length > 1) return;
    for (var i = 0; i < data.druhy.length; i++) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = data.druhy[i];
      sel.appendChild(o);
    }
  }

  /* ROZPOČET SE ROVNÁ PŘI PSANÍ. „1500000" je sedm číslic v řadě
   * a nikdo v nich na první pohled nepozná milion a půl od patnácti
   * milionů — zrovna u pole, podle kterého se celá stránka počítá.
   * Mezery jsou nezlomitelné, stejně jako všude jinde na webu.
   * Kurzor zůstává tam, kde byl: počítá se podle POČTU ČÍSLIC před
   * ním, ne podle znaků, protože mezery se při přepisu posouvají. */
  function sjednotCislo(el) {
    var pred = el.value.slice(0, el.selectionStart == null ? el.value.length : el.selectionStart);
    var cislicPred = pred.replace(/\D/g, '').length;
    var cislice = el.value.replace(/\D/g, '');
    if (!cislice) { el.value = ''; return; }
    var novy = cislice.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    el.value = novy;
    var i = 0, vid = 0;
    while (i < novy.length && vid < cislicPred) { if (/\d/.test(novy[i])) vid++; i++; }
    try { el.setSelectionRange(i, i); } catch (e) { /* select tohle neumí, nevadí */ }
  }

  function start() {
    var rozp = document.getElementById('rz-rozpocet');
    if (rozp) rozp.addEventListener('input', function () { sjednotCislo(rozp); });
    var pole = ['rz-rozpocet', 'rz-od', 'rz-do', 'rz-druh'];
    for (var i = 0; i < pole.length; i++) {
      var el = document.getElementById(pole[i]);
      /* Změna zadání je nová otázka, takže se seznam zase sbalí na
         prvních dvanáct — jinak by rozbalení z jiného rozpočtu
         přetrvalávalo a odpověď by pokaždé začínala již šedesáti řádky. */
      if (el) {
        /* A SBALUJE SE JEN PŘI SKUTEČNÉ ZMĚNĚ. 'change' přijde i tehdy,
           když pole jen ztratí zaostření se stejnou hodnotou — a to by
           člověku sbalilo seznam pod rukama pokaždé, když se jinam
           podívá. Nový rozpočet je nová otázka, totéž číslo ne. */
        var znovu = function () {
          /* A KDYŽ SE NIC NEZMĚNILO, NEPŘEKRESLUJE SE VŪBEC. 'change'
             přijde i při pouhé ztrátě zaostření — například když člověk
             klepne na tlačítko „Zobrazit všechny okresy". Překreslení
             v tu chvíli vymění obsah #rz-vysledek mezi stiskem a puštěním,
             takže se klik už nemá na čem dokončit a tlačítko nejde
             stisknout (naměřeno: z konzole .click() fungoval, prst ne). */
          var ted = JSON.stringify(zadani());
          if (ted === posledniZadani) return;
          posledniZadani = ted;
          vseOkresy = false;
          vykresli();
        };
        el.addEventListener('input', znovu);
        el.addEventListener('change', znovu);
      }
    }
    nacti();
  }

  /* Ven kvůli zkoušce: výběr a sčítání jsou čisté funkce a dají se
   * přepočítat proti datům bez prohlížeče. Musí to stát PŘED startem —
   * v Node žádný `document` není a start() by spadl dřív, než by se
   * stačilo cokoli vyvézt. */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { vyber: vyber, podleRozpoctu: podleRozpoctu, poOkresech: poOkresech,
      tvarNabidka: tvarNabidka, tvarOkres: tvarOkres, MAX_OKRESU: MAX_OKRESU };
    return;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
