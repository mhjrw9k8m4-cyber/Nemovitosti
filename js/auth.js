// Parcelka — jednoduché přihlašování přes Supabase Auth (e-mail + heslo).
// Používá se na pridat.html a muj-inzerat.html. Session se ukládá v prohlížeči.
(function () {
  var URL = (window.PK_SUPABASE_URL || '');
  var KEY = (window.PK_SUPABASE_KEY || '');
  var LSKEY = 'pk_auth';

  // Stabilní ID tohoto zařízení/prohlížeče — vygeneruje se jednou a pamatuje se.
  // Slouží k rozpoznání zařízení (pomoc proti zneužití) a přežije i odhlášení.
  function deviceId() {
    try {
      var d = localStorage.getItem('pk_device');
      if (!d) {
        d = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
            : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
        localStorage.setItem('pk_device', d);
      }
      return d;
    } catch (e) { return ''; }
  }

  function getSession() { try { return JSON.parse(localStorage.getItem(LSKEY) || 'null'); } catch (e) { return null; } }
  /* K session se ukládá i ABSOLUTNÍ čas vypršení. Bez něj se nedalo poznat,
     jestli přihlášení ještě platí, a token se proto obnovoval při každém
     načtení stránky — viz platiJeste() a keepAlive() níž. */
  /* VRACÍ, JESTLI SE SESSION OPRAVDU ULOŽILA. Dřív se chyba spolkla
     a přihlášení skončilo nejhorším možným způsobem: server heslo
     přijal, login() řekl ok a panel se pak překreslil jako odhlášený —
     bez jediného slova proč. Přihlášení žije JEN ve schránce
     prohlížeče (loggedIn() ji čte při každém dotazu), takže zápis,
     který neprojde, znamená, že se člověk nepřihlásil. */
  function setSession(s) {
    try {
      if (s) {
        if (!s.expires_at && s.expires_in) s.expires_at = Math.floor(Date.now() / 1000) + Number(s.expires_in);
        localStorage.setItem(LSKEY, JSON.stringify(s));
      } else localStorage.removeItem(LSKEY);
      return true;
    } catch (e) { return false; }
  }
  /* Jedna věta pro obě cesty (přihlášení i registrace). „Zakázaná" je
     tam schválně: v anonymním okně nebo se zakázanými soubory třetích
     stran se schránka nedá použít vůbec. */
  var NEULOZENO = { msg: 'Přihlášení se nepovedlo uložit — plná nebo zakázaná paměť prohlížeče.' };
  /** Platí přihlášení ještě aspoň `rezerva` sekund? Bez známého času platnosti
      raději řekneme, že ne — obnovit navíc je menší zlo než vypadnout. */
  function platiJeste(rezerva) {
    var s = getSession();
    if (!s || !s.access_token) return false;
    if (!s.expires_at) return false;
    return (Number(s.expires_at) - Math.floor(Date.now() / 1000)) > (rezerva || 0);
  }
  function loggedIn() { var s = getSession(); return !!(s && s.access_token); }
  /* „JE KAM UKLÁDAT?" — jedna odpověď pro celý web. Poznámky i uložené
     pozemky se tím řídí a každý modul si to dřív rozhodoval sám
     (`ready && loggedIn()`); v den, kdy se změní, co „přihlášený"
     znamená, by se obě kopie rozešly a nic by to neřeklo. */
  function prihlasen() { try { return !!(URL && KEY) && loggedIn(); } catch (e) { return false; } }
  function email() { var s = getSession(); return (s && s.user && s.user.email) || ''; }
  function uid() { var s = getSession(); return (s && s.user && s.user.id) || ''; }
  function token() { var s = getSession(); return (s && s.access_token) || ''; }

  /* JE ADRESA POTVRZENÁ?
     Tohle není kosmetika. create_listing (supabase/listings-prvni-kontrola.sql)
     zakládání inzerátu NEPOTVRZENÉ adrese odmítne — a web to člověku
     dosud řekl až ve chvíli, kdy měl vyplněný celý formulář, nahrané
     fotky a zmáčkl Odeslat. Kdo potvrzovací e-mail nedostal (spadl do
     spamu, nedošel), narazil na konci dlouhé práce a nevěděl proč.
     Vrací se tři různé věci, a ten rozdíl je důležitý:
       true   — adresa potvrzená, zakládání projde
       false  — potvrzená NENÍ, a to se má říct DOPŘEDU
       null   — nevíme (odhlášený, nebo uložená session ta pole nemá);
                pak se nemá tvrdit ani jedno. Hádat „asi je v pořádku"
                by vadu schovalo, hádat „asi není" by leklo lidi,
                kterým nic není. */
  function potvrzeny() {
    var s = getSession();
    var u = s && s.user;
    if (!u) return null;
    if (u.email_confirmed_at || u.confirmed_at) return true;
    if (!('email_confirmed_at' in u) && !('confirmed_at' in u)) return null;
    return false;
  }

  /* Poslat potvrzovací e-mail znovu. Supabase na to má vlastní koncový
     bod; posílá se na adresu z přihlášení, takže si tím nikdo nemůže
     nechat poslat potvrzení na cizí schránku. */
  function poslatPotvrzeniZnovu() {
    var mail = email();
    if (!URL || !KEY || !mail) return Promise.resolve({ ok: false, duvod: 'neprihlasen' });
    return fetch(URL + '/auth/v1/resend', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'signup', email: mail }),
    }).then(function (r) {
      return r.text().then(function (t) {
        if (r.ok) return { ok: true };
        /* Strop na počet odeslání je normální stav, ne porucha — a člověk
           potřebuje vědět, že má počkat, ne klikat dál. */
        if (/rate limit|over_email_send_rate|too many/i.test(t)) return { ok: false, duvod: 'strop' };
        return { ok: false, duvod: 'chyba', stav: r.status };
      });
    }).catch(function () { return { ok: false, duvod: 'sit' }; });
  }

  function headers(useUser) {
    var h = { 'apikey': KEY, 'Content-Type': 'application/json' };
    var s = getSession();
    h['Authorization'] = 'Bearer ' + ((useUser && s && s.access_token) ? s.access_token : KEY);
    return h;
  }

  function signup(mail, pw) {
    return fetch(URL + '/auth/v1/signup', {
      method: 'POST', headers: { 'apikey': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: mail, password: pw })
    }).then(function (r) {
      return r.json().then(function (j) {
        // Když je „Confirm email" vypnuté, přijde rovnou session → přihlásíme.
        var sess = (r.ok && j.access_token) ? j
          : ((r.ok && j.session && j.session.access_token) ? j.session : null);
        if (sess && !setSession(sess)) return { ok: false, data: NEULOZENO, session: false };
        return { ok: r.ok, data: j, session: loggedIn() };
      });
    }).catch(function () { return { ok: false, data: { msg: 'Připojení selhalo. Zkontrolujte prosím síť a zkuste to znovu.' } }; });
  }

  function login(mail, pw) {
    return fetch(URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { 'apikey': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: mail, password: pw })
    }).then(function (r) {
      return r.json().then(function (j) {
        if (r.ok && j.access_token && !setSession(j)) return { ok: false, data: NEULOZENO };
        return { ok: r.ok && !!j.access_token, data: j };
      });
    }).catch(function () { return { ok: false, data: { msg: 'Připojení selhalo. Zkontrolujte prosím síť a zkuste to znovu.' } }; });
  }

  /* ODHLÁŠENÍ MUSÍ PLATIT I NA SERVERU. Dřív tu stálo jen
     `setSession(null)`, tedy „smaž schránku prohlížeče" — a obnovovací
     token zůstal na Supabase PLATNÝ. Kdo jeho kopii má (záloha
     prohlížeče, synchronizovaný profil, sdílený počítač), mohl si
     přihlášení obnovovat dál; „Odhlásit se" je přitom právě ten úkon,
     kterým člověk říká, že má přístup skončit.
     scope=local SCHVÁLNĚ: výchozí chování Supabase je `global`, tedy
     odhlásit i telefon a druhý počítač. To by bylo překvapení —
     odhlašuje se tohle zařízení.
     LOKÁLNĚ SE ODHLAŠUJE VŽDYCKY, i bez signálu: odpověď serveru nemá
     co držet úkon, který člověk právě udělal. Vrací se ale, jestli to
     server potvrdil, aby to stránka mohla PŘIZNAT (muj-inzerat.html
     a js/pridat.js) místo tiché polopravdy. */
  /* CO PO ODHLÁŠENÍ NESMÍ ZŮSTAT V PROHLÍŽEČI.
     Dvě věci z účtu se v prohlížeči drží jako MEZIPAMĚŤ, aby je šlo
     číst okamžitě a bez sítě: uložené pozemky (js/ulozene-ucet.js)
     a soukromé poznámky (js/poznamky.js). Odhlášení je dosud nechávalo
     být, takže na sdíleném počítači si po „Odhlásit se" další člověk
     otevřel kteroukoli stránku pozemku a číst cizí poznámky — a do
     těch se píšou věty o lidech („majitel vypadal divně").
     SMAŽE SE JEN TO, CO ÚČET ZNÁ. Poznámka si vede příznak `nahrano`
     a u uložených pozemků je na to celý klíč `pk_fav_nahrano_v1`.
     Co se na účet nikdy nedostalo, bylo by odhlášením nevratně pryč —
     to zůstává, a stránka o tom řekne. Co na účtu je, se smaže: tam to
     neztratíme, a tady to nemá co dělat.
     Když se hodnota nedá přečíst, maže se celá. Lepší zahodit
     mezipaměť, než ji nechat ležet pro dalšího člověka.
     SEZNAM KLÍČŮ JE I V js/ulozene.js (stránka „Moje data", příznak
     `zUctu`). Shodu obou kopií hlídá scripts/test-sliby-data.mjs —
     bez toho by se rozešly v den, kdy přibude třetí taková věc. */
  function ctiJson(klic) {
    try { return JSON.parse(localStorage.getItem(klic) || 'null'); } catch (e) { return undefined; }
  }
  function uklidMistniKopie() {
    var zbylo = { poznamek: 0, ulozenych: 0 };
    /* Poznámky: { klíč: { text, kdy, nahrano } } */
    var pozn = ctiJson('pk_poznamky_v1');
    try {
      if (pozn === undefined) localStorage.removeItem('pk_poznamky_v1');
      else if (pozn && typeof pozn === 'object') {
        var zustat = {};
        Object.keys(pozn).forEach(function (k) {
          var z = pozn[k];
          if (z && z.nahrano !== true && z.text) { zustat[k] = z; zbylo.poznamek++; }
        });
        if (zbylo.poznamek) localStorage.setItem('pk_poznamky_v1', JSON.stringify(zustat));
        else localStorage.removeItem('pk_poznamky_v1');
      }
    } catch (e) { try { localStorage.removeItem('pk_poznamky_v1'); } catch (e2) {} }
    /* Uložené pozemky: pole klíčů + mapa toho, co z nich zná účet. */
    var fav = ctiJson('pk_fav_v1');
    var zna = ctiJson('pk_fav_nahrano_v1');
    try {
      if (fav === undefined) localStorage.removeItem('pk_fav_v1');
      else if (Array.isArray(fav)) {
        var m = (zna && typeof zna === 'object') ? zna : {};
        var zbyl = fav.filter(function (k) { return !m[k]; });
        zbylo.ulozenych = zbyl.length;
        if (zbyl.length) localStorage.setItem('pk_fav_v1', JSON.stringify(zbyl));
        else localStorage.removeItem('pk_fav_v1');
      }
      localStorage.removeItem('pk_fav_nahrano_v1');   // popisuje jen to, co ví účet
    } catch (e) {}
    return zbylo;
  }

  function logout() {
    var s = getSession();
    var t = s && s.access_token;
    setSession(null);                       // tady a hned, bez ohledu na síť
    var zbylo = uklidMistniKopie();         // mezipaměť z účtu pryč
    if (!t) return Promise.resolve({ server: true, zbylo: zbylo });   // nebylo co rušit
    if (!URL || !KEY) return Promise.resolve({ server: false, zbylo: zbylo });
    try {
      return fetch(URL + '/auth/v1/logout?scope=local', {
        method: 'POST',
        headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + t },
        keepalive: true
      }).then(function (r) { return { server: !!r.ok, zbylo: zbylo }; },
        function () { return { server: false, zbylo: zbylo }; });
    } catch (e) { return Promise.resolve({ server: false, zbylo: zbylo }); }
  }

  // Zapomenuté heslo — pošle na e-mail odkaz pro nastavení nového hesla.
  // redirect_to říká Supabase, kam odkaz z e-mailu vede zpět (náš web).
  function recover(mail) {
    var redir = '';
    try { redir = location.origin + '/muj-inzerat.html'; } catch (e) {}
    var ep = URL + '/auth/v1/recover' + (redir ? ('?redirect_to=' + encodeURIComponent(redir)) : '');
    return fetch(ep, {
      method: 'POST', headers: { 'apikey': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: mail, redirect_to: redir || undefined })
    }).then(function (r) { return { ok: r.ok }; }).catch(function () { return { ok: false }; });
  }
  // Nastavení nového hesla po kliknutí na odkaz z e-mailu.
  // Odkaz z Supabase přijde s tokenem v adrese (#access_token=…&type=recovery).
  function recoveryToken() {
    try {
      var h = (location.hash || '').replace(/^#/, '');
      if (h.indexOf('type=recovery') === -1) return '';
      var m = /access_token=([^&]+)/.exec(h);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }
  function setPassword(newPw, accessToken) {
    return fetch(URL + '/auth/v1/user', {
      method: 'PUT',
      headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPw })
    }).then(function (r) {
      return r.json().then(function (j) {
        if (r.ok) { setSession({ access_token: accessToken, user: j }); }
        return { ok: r.ok, data: j };
      });
    }).catch(function () { return { ok: false }; });
  }

  /* Obnovení přihlášení. Tady byly dvě chyby, kvůli kterým web lidi
     vyhazoval:

     1) Obnovovací token je JEDNORÁZOVÝ — po použití ho server vymění za nový.
        keepAlive() ho přitom pálil při KAŽDÉM načtení stránky, a to na pěti
        různých stránkách. Kdo prošel z „Moje inzeráty" do „Zprávy", spustil
        dvě obnovení hned za sebou; to druhé použilo token, který už byl
        spotřebovaný, server ho odmítl — a přihlášení bylo pryč. Totéž stačilo
        vyrobit dvěma otevřenými kartami.
        Teď se obnovuje, jen když platnost opravdu dochází.

     2) Jakákoli neúspěšná odpověď session SMAZALA. Jenže 503 od serveru,
        429 „moc požadavků" nebo výpadek sítě v tunelu neznamenají, že
        přihlášení neplatí — znamenají „zkus to za chvíli". Session se teď
        maže jedině tehdy, když server výslovně řekne, že token neplatí. */
  var probihaObnova = null;
  /* 3) DVĚ STRÁNKY NARÁZ. `probihaObnova` hlídá jen jednu stránku, jenže
        web je vícestránkový: každé klepnutí na odkaz je nové načtení
        a nová proměnná. Kdo klepne ve chvíli, kdy první stránka zrovna
        obnovuje, pošle druhou obnovu se STARÝM tokenem — a Supabase
        token při obnově otáčí, takže starý tím okamžitě neplatí.
        Odpověď „invalid" se pak brala jako „tenhle účet neplatí"
        a session se smazala. Odtud „web mě pořád odhlašuje".
        Před smazáním se proto podíváme, jestli v localStorage nestojí
        JINÝ refresh_token: pak ho mezitím obnovil někdo jiný a naše
        chyba je opozdilec, ne neplatné přihlášení.

        JEDNO PŘEČTENÍ NA TO NESTAČÍ a bylo to měřitelné. Obě stránky
        dostanou odpověď v tutéž chvíli, takže opozdilec čte úložiště
        přesně ve chvíli, kdy do něj vítěz zapisuje — a vidí ještě starou
        hodnotu. Změřeno: 39 ze 40 přečtení těsně po zápisu z druhé
        stránky vrátilo STAROU hodnotu. Pak se smaže token, který platí,
        a to smazání jde do úložiště až po tom zápisu.
        Čeká se proto, až se nový token objeví — nejvýš POCKANI_MS,
        s dotazem každých 50 ms. Když se neobjeví, token je opravdu
        pryč (vítěz třeba zavřel okno, než odpověď došla) a odhlášení
        je správné; jen přijde o sekundu později. Opačná chyba —
        odhlásit člověka, který je přihlášený — je mnohem horší.
        Nerozlišuje se to podle textu chybové hlášky ze serveru: ta se
        může kdykoli změnit a čekání ji nepotřebuje. */
  var POCKANI_MS = 1000;
  /** Objevil se v úložišti jiný refresh_token, než jaký jsme poslali?
      Čeká se na to do `doKdy`; vrací true, když ano. */
  function nekdoObnovilJinde(poslanyToken, doKdy) {
    var s = getSession();
    if (s && s.refresh_token && s.refresh_token !== poslanyToken) return Promise.resolve(true);
    if (Date.now() >= doKdy) return Promise.resolve(false);
    return new Promise(function (hotovo) {
      setTimeout(function () { nekdoObnovilJinde(poslanyToken, doKdy).then(hotovo); }, 50);
    });
  }
  function refresh(vynutit) {
    var s = getSession();
    if (!s || !s.refresh_token) return Promise.resolve(false);
    if (!vynutit && platiJeste(300)) return Promise.resolve(true);   // ještě 5 minut platí
    if (probihaObnova) return probihaObnova;                          // ať neběží dvě naráz
    var poslanyToken = s.refresh_token;
    probihaObnova = fetch(URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { 'apikey': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: poslanyToken })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j.access_token) { setSession(j); return true; }
        // Odhlásit jen při výslovném „tenhle token neplatí".
        var duvod = String((j && (j.error_code || j.error || j.msg || j.message)) || '').toLowerCase();
        var opravduNeplati = (r.status === 400 || r.status === 401) &&
          /invalid|expired|revoked|not\s*found|already\s*used/.test(duvod);
        if (opravduNeplati) {
          /* Obnovilo se přihlášení mezitím jinde? Pak se držíme toho
             nového. Smazat ho kvůli odpovědi na starý token by
             odhlásilo člověka, který je přihlášený. */
          return nekdoObnovilJinde(poslanyToken, Date.now() + POCKANI_MS).then(function (jinde) {
            if (jinde) return true;
            setSession(null);
            return false;
          });
        }
        return false;
      });
    }).catch(function () { return false; })      // výpadek sítě session nemaže
      .then(function (v) { probihaObnova = null; return v; });
    return probihaObnova;
  }
  // Udrž přihlášení naživu i po zavření prohlížeče: pokud máme uložený účet,
  // tiše obnovíme token — ale jen když je to potřeba. Session je v localStorage,
  // takže účet se pamatuje.
  function keepAlive() {
    var s = getSession();
    if (!s || !s.access_token) return Promise.resolve(false);
    if (!s.refresh_token) return Promise.resolve(true);
    if (platiJeste(300)) return Promise.resolve(true);
    return refresh().then(function (ok) { return ok || loggedIn(); });
  }
  function parse(r) {
    if (!r.ok) return r.json().then(function (j) { return { ok: false, error: j, status: r.status }; }).catch(function () { return { ok: false, status: r.status }; });
    return r.json().then(function (j) { return { ok: true, data: j }; }).catch(function () { return { ok: true, data: null }; });
  }
  // Volání Supabase funkce jako přihlášený uživatel (nebo veřejně).
  // Když vyprší přihlášení (401), samo se obnoví a zkusí to znovu.
  function rpc(fn, args, asUser) {
    var u = asUser !== false;
    return fetch(URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: headers(u), body: JSON.stringify(args || {}) })
      .then(function (r) {
        if (r.status === 401 && u) {
          // Tady platnost opravdu došla, i kdyby hodiny tvrdily něco jiného.
          return refresh(true).then(function (ok) {
            if (!ok) return { ok: false, expired: true };
            return fetch(URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: headers(true), body: JSON.stringify(args || {}) }).then(parse);
          });
        }
        return parse(r);
      }).catch(function () { return { ok: false }; });
  }

  deviceId();   // zajistí, že si zařízení hned zapamatujeme

  window.PKAuth = {
    ready: !!(URL && KEY),
    getSession: getSession, loggedIn: loggedIn, prihlasen: prihlasen, email: email, uid: uid, token: token, deviceId: deviceId,
    signup: signup, login: login, logout: logout, rpc: rpc, keepAlive: keepAlive, platiJeste: platiJeste,
    recover: recover, recoveryToken: recoveryToken, setPassword: setPassword,
    potvrzeny: potvrzeny, poslatPotvrzeniZnovu: poslatPotvrzeniZnovu
  };
})();
