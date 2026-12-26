/* Zkopírovat adresu jedním klepnutím.
 *
 * Proč to tu je: na data.html stála adresa souboru v rámečku, který
 * vypadal jako políčko, ale nedalo se do něj klepnout ani z něj nic
 * vzít — na telefonu zbývalo označovat text prstem po písmenech.
 * Rámeček tedy sliboval ovládání, které tam nebylo: přesně ten druh
 * nedodělaného tlačítka, na který si majitel stěžoval.
 *
 * Teď je adresa odkaz (dá se otevřít i poslat) a vedle ní stojí
 * tlačítko, které ji dá do schránky. Bez JavaScriptu zůstává odkaz
 * odkazem a tlačítko se vůbec nevykreslí — proto se staví tady
 * a ne ve značkách stránky.
 *
 * Záložní cesta přes skryté <textarea> je tu z téhož důvodu jako
 * u vývozu v js/main.js: navigator.clipboard běží jen na https nebo
 * localhost a na jiném původu by hlavní cesta tiše selhala.
 */
(function () {
  'use strict';
  var mista = document.querySelectorAll('[data-pk-kopie]');
  if (!mista.length) return;

  function zalozni(text, hotovo, nepovedlo) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed; top:-9999px; left:0; opacity:0;';
    document.body.appendChild(ta);
    var uspech = false;
    try { ta.select(); ta.setSelectionRange(0, text.length); uspech = document.execCommand('copy'); } catch (e) { uspech = false; }
    document.body.removeChild(ta);
    (uspech ? hotovo : nepovedlo)();
  }

  for (var i = 0; i < mista.length; i++) {
    (function (obal) {
      var zdroj = obal.querySelector('code, a');
      if (!zdroj) return;
      var text = (zdroj.getAttribute('href') || zdroj.textContent || '').trim();
      if (!text) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dt-kopie';
      /* Bez ikony schválně: sadu ikon na stránce skládá generátor
         z toho, co stojí ve ZNAČKÁCH, a tenhle nápis staví skript —
         odkaz na <use href="#i-kopirovat"> by na data.html ukázal
         do prázdna. Nápis sám říká dost. */
      btn.innerHTML = '<span>Kopírovat</span>';
      var popis = btn.querySelector('span');
      var casovac = 0;
      /* JMÉNO PRO ČTEČKU ZAČÍNÁ TÍM, CO JE VIDĚT (26. 12.).
         Bylo tu „Zkopírovat adresu …", kdežto na tlačítku stálo
         „Kopírovat" — a to je WCAG 2.5.3: kdo ovládá web hlasem,
         řekne, co vidí („klikni Kopírovat"), a počítač takové
         tlačítko nenajde, protože jeho jméno tím slovem nezačíná.
         Našla to zkouška přístupnosti, ne já. Stejný důvod platí
         pro stavy: když se nápis změní na „Zkopírováno", musí se
         s ním změnit i jméno, jinak se rozejdou znovu. */
      var pojmenuj = function (co) {
        btn.setAttribute('aria-label', co + ' — adresa ' + text);
      };
      pojmenuj('Kopírovat');
      var rekni = function (co) {
        popis.textContent = co;
        pojmenuj(co);
        btn.classList.toggle('je-hotovo', co === 'Zkopírováno');
        clearTimeout(casovac);
        casovac = setTimeout(function () {
          popis.textContent = 'Kopírovat';
          pojmenuj('Kopírovat');
          btn.classList.remove('je-hotovo');
        }, 2200);
      };
      btn.addEventListener('click', function () {
        var hotovo = function () { rekni('Zkopírováno'); };
        var ne = function () { rekni('Nepovedlo se'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(hotovo, function () { zalozni(text, hotovo, ne); });
        } else {
          zalozni(text, hotovo, ne);
        }
      });
      obal.appendChild(btn);
    }(mista[i]));
  }
}());
