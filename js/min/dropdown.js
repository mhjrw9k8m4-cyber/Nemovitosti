(function () {
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var opened = null, poradiPanelu = 0;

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

      if (vratFokus) { try { btn.focus(); } catch (e) {} }
    }
    document.addEventListener('click', function (e) {
      if (opened && !opened.root.contains(e.target) && !opened.panel.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true); });

    var poslVstup = 0;
    ['wheel', 'touchmove', 'keydown'].forEach(function (u) {
      window.addEventListener(u, function () { poslVstup = Date.now(); }, { passive: true, capture: true });
    });
    window.addEventListener('scroll', function (e) {
      if (!opened) return;
      var t = e.target;
      if (t === opened.panel || (t && t.nodeType === 1 && opened.panel.contains(t))) return;

      if (poslVstup <= opened.kdy) { opened.presun(); return; }
      close();
    }, true);
    window.addEventListener('resize', function () { if (opened) close(); });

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

      var vys = panel.getBoundingClientRect().height;
      var t = parseFloat(panel.style.top);
      if (!isNaN(t) && t + vys > vh - 8) {
        panel.style.top = Math.max(8, vh - 8 - vys) + 'px';
      }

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

      var popisAria = sel.getAttribute('aria-label') || '';
      var ikJm = sel.getAttribute('data-ikona');
      if (ikJm && IKONY[ikJm]) {
        var ik = document.createElement('span');
        ik.className = 'mcn-ic'; ik.setAttribute('aria-hidden', 'true');
        ik.innerHTML = '<svg class="ik" viewBox="0 0 24 24"><use href="' + IKONY[ikJm] + '"/></svg>';
        btn.appendChild(ik);
      }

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

      sel.addEventListener('focus', function () {
        if (document.activeElement === sel) btn.focus();
      });

      var panel = document.createElement('div'); panel.className = 'cdd-panel';
      var seznam = document.createElement('div'); seznam.className = 'cdd-list';
      seznam.setAttribute('role', 'listbox');

      if (pop || popisAria) seznam.setAttribute('aria-label', pop || popisAria);
      panel.id = 'cdd-panel-' + (++poradiPanelu);
      seznam.id = panel.id + '-list';
      btn.setAttribute('aria-controls', seznam.id);
      panel.style.display = 'none';
      document.body.appendChild(panel);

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

        try { it.focus({ preventScroll: true }); } catch (e) { try { it.focus(); } catch (e2) {} }
        var horni = it.offsetTop - panel.clientTop;
        var dolni = horni + it.offsetHeight;
        if (horni < panel.scrollTop) panel.scrollTop = horni - 6;
        else if (dolni > panel.scrollTop + panel.clientHeight) panel.scrollTop = dolni - panel.clientHeight + 6;
      }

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
