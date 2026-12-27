// Parcelka — vlastní hezký rozbalovací seznam (místo ošklivého systémového na iPhonu).
// Panel se pozicuje vůči obrazovce (fixed), takže ho karta neořízne a jde s ním
// normálně scrollovat.
(function () {
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var opened = null, poradiPanelu = 0;
    /* ZNAČKA U ROZBALOVÁTKA. Který obrázek to bude, říká atribut
       data-ikona na <select> — rozhoduje tedy ten, kdo rozbalovátko do
       stránky staví, ne tenhle modul; ten jen obsluhuje. Kreslí se
       stejnou rukou jako ostatní ovladače nad výpisem (viewBox 24, tah
       i velikost dává .mcn-ic v css/styles.css).
       Proč vůbec: v řadě nad výpisem stojí čtyři políčka stejné
       velikosti a majitel webu chtěl, aby každé mělo svou značku.
       Řazení je mezi nimi a bez značky by bylo jediné holé. */
    /* Odkazy do sady (scripts/ikony.mjs), ne kresby — a celé, protože
       podle nich sestavení pozná, co má do stránky vložit. */
    /* A ŠIPKA NA KONCI. Rozbalovátka v panelu filtrů mají šipku
       z pozadí (.map-select, obrázek v adrese), jenže ta je malá
       a tmavě zelená — v řadě nad výpisem, kde ovladač bere celý
       řádek, musí stát u pravého kraje a mluvit tiše (--muted).
       Kreslí se proto stejnou rukou jako ostatní značky, a kdo ji
       chce, řekne si o ni atributem data-sipka na <select>. */
    /* REGISTR, NE SKLÁDÁNÍ JMÉNA. Ikona se bere podle jména ze sady
       (scripts/ikony.mjs), ale jen z tohohle seznamu — kdyby se
       `#i-` + cokoli skládalo rovnou z atributu, překlep by vyrobil
       <use> na neexistující symbol a ikona by mlčky zmizela.
       Rozšířeno 12. 11., když vzhled rozbalovače dostaly všechny
       ovladače na webu, ne jen řazení nad výpisem. */
    var IKONY = { razeni: '#i-razeni', 'sipka-dolu': '#i-sipka-dolu',
      okoli: '#i-okoli', vrstvy: '#i-vrstvy', cena: '#i-cena', druh: '#i-druh',
      kalendar: '#i-kalendar', obalka: '#i-obalka', prijezd: '#i-prijezd',
      vystraha: '#i-vystraha', vymera: '#i-vymera', dum: '#i-dum',
      mapa: '#i-mapa' };
    function close(vratFokus) {
      if (!opened) return;
      var btn = opened.btn;
      opened.panel.style.display = 'none';
      opened.root.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      opened = null;
      // Po zavření klávesou musí fokus skončit na tlačítku, jinak spadne na
      // začátek stránky a člověk neví, kde je.
      if (vratFokus) { try { btn.focus(); } catch (e) {} }
    }
    document.addEventListener('click', function (e) {
      if (opened && !opened.root.contains(e.target) && !opened.panel.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true); });
    /* Zavřít při rolování STRÁNKY ano — panel je připíchnutý na pevné
       souřadnice a s obsahem by se rozešel. Ale panel sám se roluje
       (má max-height a víc voleb, než se do ní vejde), a tenhle posluchač
       bral i jeho rolování: kdo chtěl dolistovat ke spodním volbám, tomu se
       seznam zavřel pod rukama. Změřeno u řazení — 419 px obsahu do 278 px
       okna, takže poslední čtyři volby nešly vybrat vůbec: ani rolováním,
       ani klávesou (tu rozbalovač neměl). Rolování uvnitř panelu se proto
       přeskakuje. */
    /* KDY ČLOVĚK NAPOSLEDY SÁHL NA ROLOVÁNÍ. Kolečko, prst, klávesa —
       nic jiného rolování z vlastní vůle nezačne. Programové rolování
       (scrollIntoView po klepnutí na odkaz) ani dojíždějící setrvačnost
       žádný takový vstup nemají, a právě v tom je rozdíl, na kterém tady
       všechno stojí. */
    var poslVstup = 0;
    ['wheel', 'touchmove', 'keydown'].forEach(function (u) {
      window.addEventListener(u, function () { poslVstup = Date.now(); }, { passive: true, capture: true });
    });
    window.addEventListener('scroll', function (e) {
      if (!opened) return;
      var t = e.target;
      if (t === opened.panel || (t && t.nodeType === 1 && opened.panel.contains(t))) return;
      /* Rolování, které už BĚŽELO, když se seznam otevřel, ho nesmí hned
         zavřít. Stránka má scroll-behavior:smooth a na telefonu dojíždí
         setrvačnost, takže kdo klepne na rozbalovač chvíli po klepnutí na
         odkaz nebo po švihnutí prstem, viděl, jak se seznam otevře a v tomtéž
         okamžiku zase zmizí — zvenčí to vypadá, že tlačítko nefunguje.
         Po tu dobu se panel jen posouvá za svým tlačítkem.

         ROZHODUJE VSTUP, NE HODINY. Stálo tu „400 ms od otevření" a byl to
         dohad — délku plynulého rolování si prohlížeč řídí podle vzdálenosti.
         Změřeno na úvodní stránce: události chodily ještě 355 až 426 ms po
         klepnutí, tedy přesně na hranici, takže se seznam zavíral asi
         v každém druhém případě. Ani „počkat, než události přestanou
         chodit" nestačilo: stačí jedno vynechané překreslení a mezera mezi
         dvěma událostmi tu lhůtu přeskočí.
         Vstup je na to jistý znak: rolování, které začalo DŘÍV než se
         seznam otevřel, člověk potvrdit nemohl — tak ho panel jen
         doprovází. Jakmile sáhne na kolečko nebo na obrazovku POTOM,
         zavírá se, a je jedno, jak dlouho už to jede. */
      if (poslVstup <= opened.kdy) { opened.presun(); return; }
      close();
    }, true);
    window.addEventListener('resize', function () { if (opened) close(); });

    /* KAŽDÝ ROZBALOVAČ NA STRÁNCE, NE JEN `.map-select` (12. 11.).
       Majitel: „všechny funkce, kde se dělá řazení nebo vyhledávání,
       ať vypadají jako původní řazení v menu." Výběr proto bere
       všechny <select> a vynechává jen ty, které vzhled mít nemají:
         [data-bez-cdd]  — vědomá výjimka zapsaná ve značce,
         [aria-hidden]   — pomocný prvek, který nese stav pro jiný
                           ovladač (třeba #ns-type v hlídání),
         [hidden], [multiple], [size>1] — prohlížeč je kreslí jinak
                           než rozbalovač a tlačítko by lhalo o tom,
                           co ovladač umí,
         .cdd-native     — už vylepšený (pojistka proti dvojímu běhu). */
    /* VYLEPŠIT SE MUSÍ DÁT I POZDĚJI. Formulář „Nové hlídání" si své
       rozbalovače skládá v JS až po startu, takže by je tenhle běh
       nezastihl a zůstaly by v podobě, jakou kreslí prohlížeč sám.
       Stránka proto po vykreslení zavolá window.cddVylepsi(). */
    window.cddVylepsi = vylepsiVse;
    vylepsiVse();
    function vylepsiVse() {
    Array.prototype.forEach.call(document.querySelectorAll('select'), function (sel) {
      if (sel.hasAttribute('data-bez-cdd')) return;
      if (sel.getAttribute('aria-hidden') === 'true') return;
      if (sel.hasAttribute('hidden') || sel.multiple || sel.size > 1) return;
      if (sel.classList.contains('cdd-native')) return;
      enhance(sel);
    });
    }

    /* NA TELEFONU PLACHTA PŘES CELOU OBRAZOVKU, NE VISÍCÍ SEZNAM.
       Majitel 26. 12.: „má se mi zobrazit jen to, na co kliknu."
       Naměřeno na 430×932: rozbalené „Řazení" viselo přes výpis
       od 416 do 696 px, poslední volba („Nejdřív končící dražba")
       byla uříznutá a kolem seznamu prosvítaly karty. Pod 640 px
       proto panel přepne na plachtu pod hlavičkou — tytéž volby,
       ale samy na obrazovce a celé. Polohu pak řídí CSS, takže se
       inline hodnoty musí smazat, jinak by zůstala stará. */
    var PRAH_PLACHTY = 640;
    function place(btn, panel) {
      if (window.innerWidth <= PRAH_PLACHTY) {
        panel.classList.add('cdd-plachta');
        panel.style.width = ''; panel.style.left = '';
        panel.style.top = ''; panel.style.bottom = ''; panel.style.maxHeight = '';
        return;
      }
      panel.classList.remove('cdd-plachta');
      var r = btn.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, MAXH = 280;
      panel.style.width = r.width + 'px';
      panel.style.left = Math.max(8, Math.min(r.left, vw - r.width - 8)) + 'px';
      var below = vh - r.bottom - 10, above = r.top - 10;
      if (below >= 170 || below >= above) {
        panel.style.top = (r.bottom + 6) + 'px'; panel.style.bottom = 'auto';
        panel.style.maxHeight = Math.min(MAXH, Math.max(120, below)) + 'px';
      } else {
        panel.style.bottom = (vh - r.top + 6) + 'px'; panel.style.top = 'auto';
        panel.style.maxHeight = Math.min(MAXH, Math.max(120, above)) + 'px';
      }
      /* A TEĎ SE PODÍVAT, JESTLI SE TO OPRAVDU VEŠLO. Výpočet výš bere
         místo pod tlačítkem, jenže `max-height` je jen strop: když má
         panel vlastní odsazení a rámeček, vyjde vyšší, než kolik se mu
         napsalo. Naměřeno 26. 12. na 1280×900 u řazení v panelu filtrů:
         panel sahal od 688 do 950, tedy 50 px pod spodní hranu okna,
         a poslední volba nebyla vidět. Proto se po postavení změří
         doopravdy a v případě přetečení se posune nahoru. */
      var vys = panel.getBoundingClientRect().height;
      var t = parseFloat(panel.style.top);
      if (!isNaN(t) && t + vys > vh - 8) {
        panel.style.top = Math.max(8, vh - 8 - vys) + 'px';
      }
      /* A totéž zespodu: když tlačítko leží pod spodní hranou okna
         (třeba v odrolovaném panelu filtrů), vyjde `bottom` záporně
         a panel se postaví mimo obrazovku — naměřeno bottom: -50 px. */
      var dol = parseFloat(panel.style.bottom);
      if (!isNaN(dol) && dol < 8) panel.style.bottom = '8px';
    }

    function enhance(sel) {
      var root = document.createElement('div'); root.className = 'cdd';
      sel.parentNode.insertBefore(root, sel);
      root.appendChild(sel);
      sel.classList.add('cdd-native'); sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');

      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'map-select cdd-btn';
      btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      /* JMÉNO TLAČÍTKA SKLÁDÁ JEHO OBSAH, NE `aria-label`.
         Do 11. 11. se sem kopíroval `aria-label` ze <select>u — a ten
         obsah tlačítka PŘEBIJE, takže vybraná hodnota se do
         přístupného jména nikdy nedostala: odečítač po výběru přečetl
         zase jen „Řazení příležitostí, tlačítko" a co je zvoleno,
         neřekl (WCAG 4.1.2). Jméno teď vzniká z toho, co je na
         tlačítku vidět: popisek („Řazení") a hodnota („Doporučené").
         KDE VIDITELNÝ POPISEK NENÍ, nese ho skrytý text — jinak by
         jméno bylo jen holá hodnota („libovolná"), což neřekne čeho.
         Text musí ZAČÍNAT tím, co je vidět (WCAG 2.5.3 Štítek
         v názvu), aby ovládání hlasem našlo, na co se ukazuje. */
      var popisAria = sel.getAttribute('aria-label') || '';
      var ikJm = sel.getAttribute('data-ikona');
      if (ikJm && IKONY[ikJm]) {
        var ik = document.createElement('span');
        ik.className = 'mcn-ic'; ik.setAttribute('aria-hidden', 'true');
        ik.innerHTML = '<svg class="ik" viewBox="0 0 24 24"><use href="' + IKONY[ikJm] + '"/></svg>';
        btn.appendChild(ik);
      }
      /* POPISEK PŘED HODNOTOU. „Řazení" říká, ČEHO se volba týká;
         samotné „Doporučené" na tlačítku nad výpisem nikdo nepřečte
         jako řazení — majitel 30. 10.: „kam jsi dal řazení,
         nebo-li kolonku doporučené, k čemu tam je?" V panelu filtrů
         popisek nese <label> vedle rozbalovátka, tam se nezadává. */
      var pop = sel.getAttribute('data-popisek');
      if (pop) {
        var pe = document.createElement('span');
        pe.className = 'cdd-k'; pe.textContent = pop; btn.appendChild(pe);
      } else if (popisAria) {
        var pes = document.createElement('span');
        pes.className = 'visually-hidden'; pes.textContent = popisAria + ' ';
        btn.appendChild(pes);
      }
      var lbl = document.createElement('span'); lbl.className = 'cdd-lbl'; btn.appendChild(lbl);
      var sipJm = sel.getAttribute('data-sipka');
      if (sipJm && IKONY[sipJm]) {
        var sip = document.createElement('span');
        sip.className = 'cdd-sip'; sip.setAttribute('aria-hidden', 'true');
        sip.innerHTML = '<svg class="ik" viewBox="0 0 24 24"><use href="' + IKONY[sipJm] + '"/></svg>';
        btn.appendChild(sip);
      }
      root.appendChild(btn);
      /* KLEPNUTÍ NA VIDITELNÝ POPISEK MÍŘÍ NA SKRYTÝ <select>.
         Rozbalovátko „Cena za m²" leží uvnitř <label>, takže klepnutí
         na jeho nápis zaměří první popisovatelný prvek — a to je
         původní <select>, který je po vylepšení 1×1 px a aria-hidden.
         Zaměření by tedy skončilo na něčem, co není vidět. Tenhle
         posluchač ho posune na tlačítko, které vidět je.
         `inert` by to vyřešilo elegantněji, ale Safari ho umí teprve
         od 15.5 a web drží podlahu 15.4 (scripts/test-safari.mjs). */
      sel.addEventListener('focus', function () {
        if (document.activeElement === sel) btn.focus();
      });

      /* PANEL JE OBAL, SEZNAM JE UVNITŘ. Do 26. 12. nesl role="listbox"
         sám panel, jenže plachta na telefonu má nahoře ještě řádek
         s nápisem a křížkem — a listbox smí obsahovat jen volby.
         Role proto sedí na vnitřním .cdd-list a hlavička je mimo ni. */
      var panel = document.createElement('div'); panel.className = 'cdd-panel';
      var seznam = document.createElement('div'); seznam.className = 'cdd-list';
      seznam.setAttribute('role', 'listbox');
      /* SEZNAM MUSÍ MÍT JMÉNO. `role="listbox"` bez jména se ohlásí
         jako „seznam" a není z čeho poznat, čeho se volby týkají. */
      if (pop || popisAria) seznam.setAttribute('aria-label', pop || popisAria);
      panel.id = 'cdd-panel-' + (++poradiPanelu);
      seznam.id = panel.id + '-list';
      btn.setAttribute('aria-controls', seznam.id);
      panel.style.display = 'none';
      document.body.appendChild(panel); // do body → karta ho neořízne

      /* HLAVIČKA PLACHTY. Když panel vyplní obrazovku, nemá kam
         klepnout ten, kdo si to rozmyslel — klepnutí vedle zavíralo
         seznam jen dokud vedle něco bylo. Plachta proto nese řádek
         s tím, co se vybírá, a křížek. Na širší obrazovce je skrytý
         (CSS), protože tam se zavírá klepnutím vedle jako dřív. */
      var hlava = document.createElement('div');
      hlava.className = 'cdd-hlava';
      var hlavaJmeno = document.createElement('span');
      hlavaJmeno.className = 'cdd-hlava-jmeno';
      hlavaJmeno.textContent = pop || popisAria || 'Vyberte';
      var hlavaX = document.createElement('button');
      hlavaX.type = 'button';
      hlavaX.className = 'cdd-hlava-x';
      hlavaX.setAttribute('aria-label', 'Zavřít');
      hlavaX.innerHTML = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true">'
        + '<use href="#i-zavrit"></use></svg>';
      hlavaX.addEventListener('click', function (e) { e.stopPropagation(); close(true); });
      hlava.appendChild(hlavaJmeno); hlava.appendChild(hlavaX);

      function buildOptions() {
        panel.innerHTML = '';
        seznam.innerHTML = '';
        panel.appendChild(hlava);
        panel.appendChild(seznam);
        Array.prototype.forEach.call(sel.options, function (o) {
          /* Dřív to byly <button>. role="option" na tlačítku přebije jeho
             vlastní roli, takže odečítač obrazovky ohlásil volbu, ale přišel
             o to, že se dá stisknout — a stisk stejně nikdo neobsluhoval.
             Teď je to div s role="option", fokus se po něm posouvá
             klávesami a Enter i mezerník volbu vyberou. */
          var it = document.createElement('div');
          it.className = 'cdd-opt'; it.setAttribute('role', 'option');
          it.tabIndex = -1;
          it.setAttribute('data-value', o.value); it.textContent = o.textContent;
          if (o.value === sel.value) { it.classList.add('sel'); it.setAttribute('aria-selected', 'true'); }
          it.addEventListener('click', function (e) { e.stopPropagation(); pick(o.value); });
          seznam.appendChild(it);
        });
      }
      function syncLabel() {
        var o = sel.options[sel.selectedIndex];
        lbl.textContent = o ? o.textContent : '';
        /* ZAPNUTO SE MUSÍ POZNAT (26. 12.). Majitel: „když mám zapnuté
           řazení, nejde vidět, že je zapnuté, člověk pak může být
           zmatený." Řazení i ostatní rozbalovátka vypadala pořád
           stejně, ať stála na výchozí volbě, nebo na osmé. Výchozí je
           ta, která má v HTML `selected`, a když ji nikdo neoznačil,
           tak první — stejně jako to vidí prohlížeč. */
        var vychozi = -1;
        for (var vi = 0; vi < sel.options.length; vi++) {
          if (sel.options[vi].defaultSelected) { vychozi = vi; break; }
        }
        if (vychozi < 0) vychozi = 0;
        btn.classList.toggle('cdd-jine', sel.selectedIndex !== vychozi);
        Array.prototype.forEach.call(seznam.children, function (it) {
          var on = it.getAttribute('data-value') === sel.value;
          it.classList.toggle('sel', on); it.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      }
      function pick(v) {
        if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        syncLabel(); close(); try { btn.focus(); } catch (e) {}
      }
      function volby() { return Array.prototype.slice.call(seznam.children); }
      function zamer(i) {
        var v = volby(); if (!v.length) return;
        if (i < 0) i = v.length - 1; else if (i >= v.length) i = 0;
        var it = v[i];
        /* preventScroll a dorolování ručně: kdyby fokus odroloval STRÁNKU,
           zavřel by si panel sám (rolování stránky ho zavírá, a správně —
           panel je připíchnutý na pevné souřadnice). Uvnitř panelu se tedy
           posouváme sami. */
        try { it.focus({ preventScroll: true }); } catch (e) { try { it.focus(); } catch (e2) {} }
        var horni = it.offsetTop - panel.clientTop;
        var dolni = horni + it.offsetHeight;
        if (horni < panel.scrollTop) panel.scrollTop = horni - 6;
        else if (dolni > panel.scrollTop + panel.clientHeight) panel.scrollTop = dolni - panel.clientHeight + 6;
      }
      /* Klávesy v rozbaleném seznamu. Bez nich se sem fokus nedostal vůbec:
         panel visí na konci <body>, takže tabulátorem byl až za celou
         stránkou, a šipky nic nedělaly. Kdo nepoužívá myš, neměl jak volbu
         vybrat. */
      panel.addEventListener('keydown', function (e) {
        var v = volby(), i = v.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); zamer(i + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); zamer(i - 1); }
        else if (e.key === 'Home') { e.preventDefault(); zamer(0); }
        else if (e.key === 'End') { e.preventDefault(); zamer(v.length - 1); }
        else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          if (i >= 0) pick(v[i].getAttribute('data-value'));
        } else if (e.key === 'Tab') { close(true); }
      });
      // Šipka na zavřeném tlačítku seznam rozbalí — tak se to u rozbalovačů čeká.
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        if (opened && opened.root === root) return;
        e.preventDefault(); otevri();
      });
      function otevri() {
        close(); buildOptions(); syncLabel();
        panel.style.display = 'flex'; place(btn, panel);
        root.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
        opened = { root: root, btn: btn, panel: panel, kdy: Date.now(),
          presun: function () { place(btn, panel); } };
        /* Fokus na vybranou volbu: odtud jdou šipky nahoru i dolů a odečítač
           obrazovky přečte, co je právě zvolené. Zároveň se tím panel
           odroluje tak, aby ta volba byla vidět. */
        var v = volby();
        var kde = 0;
        for (var i = 0; i < v.length; i++) if (v[i].getAttribute('data-value') === sel.value) { kde = i; break; }
        zamer(kde);
      }
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (opened && opened.root === root) { close(); return; }
        otevri();
      });

      try {
        var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
        if (desc && desc.get && desc.set) {
          Object.defineProperty(sel, 'value', {
            get: function () { return desc.get.call(sel); },
            set: function (v) { desc.set.call(sel, v); syncLabel(); },
            configurable: true
          });
        }
      } catch (e) {}
      try { new MutationObserver(function () { if (opened && opened.root === root) { buildOptions(); place(btn, panel); } syncLabel(); }).observe(sel, { childList: true }); } catch (e) {}
      sel.addEventListener('change', syncLabel);
      buildOptions(); syncLabel();
    }

  });
})();
