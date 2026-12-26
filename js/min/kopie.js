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

      btn.innerHTML = '<span>Kopírovat</span>';
      var popis = btn.querySelector('span');
      var casovac = 0;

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
