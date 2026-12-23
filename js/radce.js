/* Rádce u konkrétního pozemku — „Co byste měli vědět".
 *
 * Jedno místo pro mapu (js/main.js) i stránku pozemku (js/pozemek.js).
 * Do téhle chvíle měl každý soubor vlastní kopii a stačila by jedna změna,
 * aby si obě půlky webu u téhož pozemku protiřečily. Přesně to se stalo
 * u cenového srovnání (viz js/ceny.js) a nechci to zopakovat.
 *
 * Co rádce dělá: z údajů, které o pozemku VÍME — druh, výměra, cena za m²,
 * kategorie, termín dražby — poskládá konkrétní rady. Nic se nevymýšlí
 * a nic se neodhaduje mimo to, co je v datech.
 *
 * Co rádce NENÍ: právní rada ke konkrétní parcele. Pravidla jsou obecná
 * a u každé parcely můžou platit výjimky, proto pod tím vždycky stojí
 * výzva ověřit si to na úřadě a v katastru.
 *
 * Používá se přes globální PK_RADCE (žádné moduly — web je prosté skripty).
 */
(function (root) {
  'use strict';

  function maVymeru(d) { return typeof d.area === 'number' && d.area > 0; }

  /* ====== CO SE VLASTNĚ PRODÁVÁ =====================================
     Celý rádce byl psaný pro POZEMKY, protože web začínal u parcel.
     Jenže v datech je dnes 1 033 bytů, 269 domů, 45 garáží, 43
     komerčních objektů a 35 chat — a všem se radilo totéž co poli za
     vsí. Majitel poslal snímek bytu 27 m² v Praze, kde stálo „DÁ SE TU
     STAVĚT? Ověřte v územním plánu, zda se na něm dá stavět",
     „o 56 % pod obvyklou cenou podobně velkých POZEMKŮ téhož druhu"
     a „27 m² je na samostatné využití málo, takhle malé PARCELY se
     hodí k rozšíření sousedního pozemku". U bytu to není nepřesné,
     to je nesmysl — a kdo ho přečte, přestane věřit i tomu, co web
     spočítal správně.
     Rozcestník je jediný: PKKategorie.klic(d.kat). Když kategorie
     chybí (starší nabídky bez ní), zůstává pozemek, tedy to, co web
     ukazoval dosud. */
  function katKlic(d) {
    var k = (d && d.kat) ? String(d.kat) : '';
    if (root.PKKategorie && root.PKKategorie.klic) return root.PKKategorie.klic(k) || 'pozemek';
    return k || 'pozemek';
  }
  function jeStavba(d) { return katKlic(d) !== 'pozemek'; }

  /* Jak se o té věci mluví. Dvě podoby srovnání (dlouhá do první věty,
     krátká do opakování) a jméno celku pro případ podílu. */
  var SLOVNIK = {
    pozemek:  { co: 'pozemek',  srov: 'podobně velkých pozemků téhož druhu', srovK: 'podobných pozemků',  celek: 'celé parcely',
                proc: 'přístup, břemena, tvar parcely', levne: 'pozemek <b>bez přístupu z veřejné cesty</b> nebo zatížený <b>věcným břemenem</b>' },
    byt:      { co: 'byt',      srov: 'podobně velkých bytů',                srovK: 'podobných bytů',     celek: 'celého bytu',
                proc: 'stav bytu, dluhy vůči SVJ, nájemník, nebo družstevní podíl místo vlastnictví', levne: 'byt <b>v družstevním vlastnictví</b>, <b>obsazený nájemníkem</b> nebo ve špatném stavu' },
    dum:      { co: 'dům',      srov: 'podobně velkých domů',                srovK: 'podobných domů',     celek: 'celé nemovitosti',
                proc: 'stav domu, přístup, co z pozemku k němu patří', levne: 'dům <b>před rekonstrukcí</b>, <b>bez přístupu</b> nebo stojící na cizím pozemku' },
    chata:    { co: 'chata',    srov: 'podobně velkých chat',                srovK: 'podobných chat',     celek: 'celé nemovitosti',
                proc: 'stav, přístup v zimě, voda a odpady', levne: 'chata <b>bez vody nebo elektřiny</b>, <b>hůř přístupná</b> nebo na cizím pozemku' },
    garaz:    { co: 'garáž',    srov: 'podobně velkých garáží',              srovK: 'podobných garáží',   celek: 'celé garáže',
                proc: 'stav, pozemek pod garáží, jestli je to vůbec samostatná stavba', levne: '<b>podíl</b> místo samostatné stavby nebo garáž na <b>cizím pozemku</b>' },
    farma:    { co: 'statek',   srov: 'podobných usedlostí',                 srovK: 'podobných usedlostí', celek: 'celé nemovitosti',
                proc: 'stav budov, co je propachtované, přístup', levne: 'usedlost <b>před rekonstrukcí</b> nebo s <b>propachtovanou půdou</b>' },
    areal:    { co: 'areál',    srov: 'podobně velkých areálů',              srovK: 'podobných areálů',   celek: 'celého areálu',
                proc: 'účel užívání, stav, ekologická zátěž', levne: 'areál s <b>ekologickou zátěží</b> nebo <b>bez kolaudace</b> na zamýšlený provoz' },
    komercni: { co: 'objekt',   srov: 'podobně velkých objektů',             srovK: 'podobných objektů',  celek: 'celé nemovitosti',
                proc: 'účel užívání, běžící nájmy, stav', levne: 'objekt <b>bez kolaudace</b> na zamýšlený provoz nebo s <b>dlouhým nájmem</b> za nízké nájemné' },
    jine:     { co: 'nemovitost', srov: 'podobných nemovitostí',             srovK: 'podobných nemovitostí', celek: 'celé nemovitosti',
                proc: 'stav, přístup, omezení na listu vlastnictví', levne: '<b>spoluvlastnický podíl</b> nebo omezení zapsané na listu vlastnictví' },
  };
  function slova(d) { return SLOVNIK[katKlic(d)] || SLOVNIK.pozemek; }

  /* --- První řádek u stavby: co to vlastně je ------------------------
     U pozemku odpovídá na „dá se tu stavět?". U stavby je první otázka
     jiná a pro každý druh jiná: u bytu v čím je vlastnictví, u domu co
     drží pozemek pod ním, u garáže jestli je to vůbec samostatná věc.
     Nic se nehádá: mluví se o tom, co si má člověk ověřit, ne o tom,
     co o té konkrétní nemovitosti nevíme. */
  function stavbaBudovy(k, d) {
    var plocha = (maVymeru(d) ? '<b>' + m2(d.area) + '\u00a0m²</b> podlahové plochy. ' : '');
    switch (k) {
      case 'byt':
        return { klic: 'Co je to za byt', lvl: 'mid', txt: plocha
          + 'Nejdřív zjistěte, <b>v čím je vlastnictví</b>: osobní (byt je váš a zapsaný v katastru) '
          + 'nebo družstevní (kupujete podíl v družstvu a členská práva — hypotéku na to banky dávají hůř). '
          + 'U osobního vlastnictví si vyžádejte <b>zápis ze schůze SVJ</b>, výši <b>příspěvku do fondu oprav</b> '
          + 'a to, co společenství chystá: nová střecha nebo výtah umí přijít na desítky tisíc na byt.' };
      case 'dum':
        return { klic: 'Co je to za dům', lvl: 'mid', txt: plocha
          + 'U domu se kupují <b>dvě věci</b>: stavba a pozemek pod ní. Ověřte na listu vlastnictví, '
          + 'jestli k domu patří i <b>zahrada a příjezd</b>, nebo stojí na cizím pozemku — to je '
          + 'nejčastější nepříjemné překvapení. Pak se ptejte na <b>stáří a stav</b> střechy, rozvodů '
          + 'a topení a na <b>průkaz energetické náročnosti</b>; ten musí prodávající doložit.' };
      case 'chata':
        return { klic: 'Co je to za chatu', lvl: 'mid', txt: plocha
          + 'U rekreačního objektu rozhoduje, <b>jak je zapsaný</b>: stavba pro rodinnou rekreaci se '
          + 'nedá bez souhlasu úřadu užívat k trvalému bydlení a nejde v ní přihlásit trvalý pobyt. '
          + 'Ověřte si taky <b>přístup v zimě</b>, odkud je voda (studna, nebo řad) a jak se řeší '
          + 'odpad — u chat bývá jímka, ne kanalizace.' };
      case 'garaz':
        return { klic: 'Co je to za garáž', lvl: 'mid', txt: plocha
          + 'Zjistěte, jestli kupujete <b>samostatnou budovu</b> zapsanou v katastru, <b>jednotku</b> '
          + 'v hromadných garážích, nebo jen <b>podíl na společném prostoru</b> s právem stání — '
          + 'každá z těch tří věcí se jinak prodává i financuje. A ověřte, <b>komu patří pozemek</b> '
          + 'pod garáží: u řadových garáží bývá cizí a platí se za něj nájem.' };
      case 'areal':
      case 'komercni':
        return { klic: 'Co je to za objekt', lvl: 'mid', txt: plocha
          + 'U komerční nemovitosti rozhoduje <b>kolaudovaný účel užívání</b> — co se v ní smí dělat. '
          + 'Změna na jiný provoz jde přes stavební úřad a není samozřejmá. Vyžádejte si '
          + '<b>kolaudační rozhodnutí</b>, ptejte se na <b>běžící nájemní smlouvy</b> (kupujete je s objektem) '
          + 'a u starších provozů na <b>ekologickou zátěž</b>.' };
      case 'farma':
        return { klic: 'Co je to za usedlost', lvl: 'mid', txt: plocha
          + 'U statku se obvykle prodává <b>víc parcel a staveb najednou</b> — vyžádejte si list '
          + 'vlastnictví na všechny a porovnejte ho s tím, co ukazuje inzerát. Ptejte se, co z půdy '
          + 'je <b>propachtované</b> a do kdy, v jakém stavu jsou <b>hospodářské budovy</b> a jestli '
          + 'je na ně zavedená voda a elektřina.' };
      default:
        return { klic: 'Co se prodává', lvl: 'mid', txt: plocha
          + 'Ověřte si na <b>listu vlastnictví</b>, co přesně je předmětem prodeje — stavba, pozemek '
          + 'pod ní, nebo obojí — a jestli na tom neváznou zástavy a věcná břemena.' };
    }
  }

  /* --- Co znamená výměra u stavby ------------------------------------
     Podlahová plocha, ne parcela. Hranice jsou běžné české zvyklosti:
     garsoniéra do 30 m², velký byt od 100 m², velký dům od 200 m². */
  function vymeraBudovy(k, d) {
    if (!maVymeru(d)) return null;
    var a = d.area;
    if (k === 'byt') {
      if (a < 30) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je garsoniéra. Dá se v ní bydlet samostatně, '
          + 'ale počítejte s tím, že na takhle malý byt <b>některé banky nedají hypotéku</b> (často '
          + 'chtějí aspoň 20–25 m²) a že se hůř prodává rodinám. Na pronájem je naopak nejžádanější.' };
      }
      if (a >= 100) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je velký byt. Zjistěte si, kolik dělají '
          + '<b>měsíční zálohy a příspěvek do fondu oprav</b> — počítají se z podlahové plochy, '
          + 'takže u takového bytu jdou do tisíců měsíčně, a k ceně se připočítávají napořád.' };
      }
      return null;
    }
    if (k === 'dum' || k === 'chata' || k === 'farma') {
      if (a >= 200) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je hodně domu. Vytápění a údržba se počítají '
          + 'z plochy, ne z ceny — zeptejte se rovnou na <b>roční náklady na topení</b> a na to, '
          + 'kdy se naposledy měnila střecha, okna a rozvody.' };
      }
      if (a < 60) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je malá stavba. U takové plochy bývá otázka, '
          + 'jestli jde o <b>objekt k bydlení, nebo k rekreaci</b> — zápis v katastru rozhoduje o tom, '
          + 'co se s ní smí dělat a jestli na ni dostanete hypotéku.' };
      }
      return null;
    }
    if (k === 'garaz') {
      return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> plochy. U garáže si změřte, co se do ní '
        + 'vejde: <b>šířka vrat</b> a délka stání rozhodují víc než metry čtvereční — dnešní auta '
        + 'se do starých řadových garáží často nevejdou.' };
    }
    return null;
  }

  /* Přístup řeší parcela i dům na parcele, a musí se o něm mluvit
     STEJNĚ: když inzerát příjezd sám uvádí, ptáme se, čí ta cesta je;
     když mlčí, upozorní se, že přístup chybí nejčastěji. (Na to, aby
     si web na dvou třetinách nabídek neodporoval, dohlíží
     scripts/test-radce.mjs.) U bytu a garáže věta nedává smysl —
     tam se k jednotce chodí přes dům, ne přes pole. */
  function pristup(d) {
    return ((d.site || []).indexOf('cesta') >= 0)
      ? 'A u <b>příjezdu</b>, který inzerát zmiňuje, si v katastrální mapě ověřte, jestli vede po '
        + '<b>veřejné komunikaci</b>, nebo přes cizí pozemek.'
      : 'A zjistěte si <b>přístup z veřejné cesty</b> — ten se z inzerátu pozná nejhůř a chybí nejčastěji.';
  }

  /* --- Na co si dát pozor u stavby ----------------------------------- */
  function pozorBudovy(k, d) {
    var zaklad = 'Cena v inzerátu je <b>nabídková</b>, ne odhad ani cena, za kterou se prodalo. '
      + 'Před koupí si na <b>listu vlastnictví</b> ověřte, kdo je vlastník a jestli na nemovitosti '
      + 'neváznou <b>zástavy, exekuce nebo věcná břemena</b> — list vlastnictví má přednost před tím, '
      + 'co stojí v inzerátu.';
    if (k === 'byt') {
      return zaklad + ' U bytu k tomu patří ještě dvě věci, které v katastru nejsou: '
        + '<b>dluhy předchozího majitele vůči SVJ</b> (přecházejí na vás) a jestli v bytě '
        + '<b>neběží nájemní smlouva</b> — tu koupí nerušíte.';
    }
    if (k === 'dum' || k === 'chata' || k === 'farma') {
      return zaklad + ' U stavby si navíc ověřte, že <b>sedí s katastrální mapou</b>: přístavby '
        + 'a zimní zahrady bývají nezapsané a dodatečné povolení je na vás. ' + pristup(d);
    }
    if (k === 'garaz') {
      return zaklad + ' U garáže se nejčastěji zapomíná na <b>pozemek pod ní</b>: bývá cizí '
        + '(obce nebo družstva) a platí se za něj nájem, který se po koupi může změnit.';
    }
    if (k === 'areal' || k === 'komercni') {
      return zaklad + ' U komerčního objektu se ptejte na <b>nájemní smlouvy</b> a jejich výpovědní '
        + 'lhůty, na <b>revize</b> (elektro, plyn, komíny) a u starších provozů na <b>ekologickou '
        + 'zátěž</b> — tu zdědí nový vlastník. ' + pristup(d);
    }
    /* Zbytek (kategorie „jiné") je většinou stavba na parcele, nebo se
       neví — přístup tedy patří do rady stejně jako u domu. */
    return zaklad + ' ' + pristup(d);
  }

  /* --- Tři otázky u stavby -------------------------------------------- */
  function otazkyBudovy(k, d) {
    var out = [];
    if (k === 'byt') {
      out.push('Je byt v <b>osobním, nebo družstevním</b> vlastnictví? Pokud družstevní, kdy se dá převést?');
      out.push('Kolik se platí <b>měsíčně</b> (zálohy, fond oprav) a chystá SVJ větší opravu?');
    } else if (k === 'dum' || k === 'chata' || k === 'farma') {
      out.push('Patří k domu <b>všechny pozemky</b>, které jsou na fotkách — zahrada i příjezd?');
      out.push('Kdy se naposledy měnila <b>střecha, okna, rozvody a kotel</b>?');
    } else if (k === 'garaz') {
      out.push('Je garáž <b>zapsaná v katastru</b> jako samostatná stavba, nebo kupuji podíl?');
      out.push('Komu patří <b>pozemek pod garáží</b> a platí se za něj nájem?');
    } else {
      out.push('Na jaký <b>účel užívání</b> je objekt zkolaudovaný?');
      out.push('Běží v objektu <b>nájemní smlouvy</b> a za jakých podmínek se dají ukončit?');
    }
    if (d.type === 'drazba') {
      out.push('Kolik činí <b>dražební jistota</b>, do kdy musí být připsaná a je možná prohlídka?');
    } else if (d.type === 'exekuce') {
      out.push('V jaké fázi řízení nemovitost je a kdy se dá čekat <b>dražební vyhláška</b>?');
    } else if (d.type === 'obec') {
      out.push('Dokdy se podávají nabídky a podle čeho bude <b>zastupitelstvo</b> vybírat?');
    } else {
      out.push('Je nemovitost <b>volná</b>, nebo v ní někdo bydlí — a do kdy se vystěhuje?');
    }
    return out.slice(0, 3);
  }


  /* --- Dá se tu stavět? -------------------------------------------
     Bere se SKUTEČNÝ druh z katastru, ne jen skupina: ve skupině
     „Stavební / zastavěná" je 268 stavebních pozemků, ale taky devět
     zastavěných ploch a nádvoří, kde už něco stojí. Dostávaly tutéž
     větu.
     A hlavně: dřív tu stálo „Územním plánem určeno k zástavbě" —
     jenže územní plán neznáme, známe zápis v katastru. Tentýž odstavec
     to o dvě věty dál sám popíral („samotný zápis v katastru o tom nic
     neříká"). Tvrdit něco, co nevíme, je horší než mlčet. */
  /* Výměra se v textech psala slovem („přes hektar"), takže blok o
     výměře neobsahoval výměru. Tyhle dva pomocníky ji vypíšou tak, jak
     se čísla píšou všude jinde na webu: s pevnou mezerou po tisících
     a s desetinnou čárkou. */
  function m2(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function ha(n) {
    var h = n / 10000;
    return (h < 10 ? h.toFixed(2) : h.toFixed(1)).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  }

  function stavba(g, druh, d) {
    var dr = String(druh || '').toLowerCase();
    /* Konkrétní čísla TÉHLE parcely. Osm textů na 1 966 pozemků a v
       žádném jediné číslo — kdo se dívá na jednu parcelu, čte obecné
       poučení, ne radu k ní. Přidávají se jen tam, kde to o rozhodnutí
       něco mění: u zemědělské půdy se z výměry počítá odvod za vynětí,
       u lesa se od hektaru mění pravidlo pro dělení. */
    var a = (d && maVymeru(d)) ? d.area : 0;
    var zVymery = a ? ' Odvod za vynětí se počítá z\u00a0<b>výměry</b> — tady z\u00a0' + m2(a) + ' m².' : '';
    if (g === 'Stavební / zastavěná' && /zastav/.test(dr)) {
      return { lvl: 'mid', txt: 'V katastru vedeno jako <b>zastavěná plocha a nádvoří</b> — podle zápisu na pozemku <b>něco stojí</b> nebo stálo. Zjistěte, co to je, jestli je to v ceně a v jakém je stavu; u stavby se kupuje i to, co je pod ní.' };
    }
    switch (g) {
      case 'Stavební / zastavěná':
        return { lvl: 'ok', txt: 'V katastru vedeno jako <b>stavební pozemek</b>. Není to totéž co územní plán: ten teprve rozhoduje, <b>co a jak velké</b> se tu smí postavit. Ověřte si ho na stavebním úřadě obce — a k tomu, jestli jsou v dosahu <b>sítě a příjezd</b>. Ze zápisu v katastru se ani jedno nepozná.' };
      case 'Orná půda':
        return { lvl: 'warn', txt: '<b>Zemědělská půda.</b> Pro stavbu je nutná změna územního plánu a <b>vynětí ze zemědělského půdního fondu</b>, za které se platí odvod. Bývá to zdlouhavé a není na to nárok.' + zVymery };
      case 'Louka / travní porost':
        return { lvl: 'warn', txt: '<b>Zemědělská půda</b> (travní porost). Ke stavbě je potřeba změna územního plánu a vynětí ze ZPF. Bývá na ni <b>pacht</b> — zjistěte si, jestli je pozemek pronajatý a na jak dlouho.' + zVymery };
      case 'Zahrada':
        return { lvl: 'mid', txt: 'Zahrada bývá v zastavěném území, ale <b>ne vždy je stavební</b>. Ověřte si územní plán obce. U zahrad se taky častěji stává, že <b>nemají vlastní přístup z veřejné cesty</b>.' };
      case 'Lesní pozemek':
        return { lvl: 'warn', txt: '<b>Lesní pozemek</b> pod ochranou lesního zákona — výstavba je prakticky vyloučená a s lesem je spojená <b>povinnost hospodařit</b>. Rozdělení lesního pozemku pod jeden hektar navíc vyžaduje souhlas úřadu.'
          + (a ? (a < 10000
              ? ' Tenhle má <b>' + m2(a) + ' m²</b>, tedy pod hektar — na dělení by souhlas potřeba byl.'
              : ' Tenhle má <b>' + ha(a) + ' ha</b>, takže nad hranici jednoho hektaru.')
            : '') };
      case 'Vinice / sad':
        return { lvl: 'warn', txt: 'Zemědělská kultura (vinice nebo sad). Ke stavbě je potřeba změna využití a vynětí ze ZPF.' + zVymery };
      default:
        return { lvl: 'mid', txt: 'Ověřte v <b>územním plánu</b> obce, jak se pozemek smí využívat a zda se na něm dá stavět.' };
    }
  }

  /* --- Co o TOMHLE pozemku říká inzerát ----------------------------
     Robot čte z popisu nabídky sítě a příjezd (js/vybaveni.js) a ukládá
     je do pole `site`. Má to 1 211 z 1 966 nabídek, tedy 62 % — a rádce
     to celou dobu nepoužíval: i tam, kde inzerát elektřinu a vodu
     uvádí, radil obecné „ověřte, jestli jsou v dosahu sítě".
     Říká se obojí: co v popisu JE, a co v něm NENÍ. To druhé je stejně
     důležité a snadno se z toho udělá lež — proto se nikdy netvrdí, že
     síť chybí, jen že se o ní nepíše. */
  /* Pády se z názvu odvodit nedají, tak jsou vypsané. Bez toho z toho
     vyleze „Inzerát uvádí elektřina, voda" a „O kanalizace se nepíše" —
     tedy přesně ta strojová čeština, kterou si tenhle web hlídá jinde
     testem. Čtvrtý pád pro „uvádí ⟨co⟩", šestý pro „o ⟨čem⟩". */
  var SITE_TVARY = [
    { klic: 'elektrina', co: 'elektřinu', cem: 'elektřině' },
    { klic: 'voda', co: 'vodu', cem: 'vodě' },
    { klic: 'kanalizace', co: 'kanalizaci', cem: 'kanalizaci' },
    { klic: 'plyn', co: 'plyn', cem: 'plynu' },
  ];
  function vyjmenuj(pole) {
    if (!pole.length) return '';
    if (pole.length === 1) return '<b>' + pole[0] + '</b>';
    return pole.slice(0, -1).map(function (x) { return '<b>' + x + '</b>'; }).join(', ') +
      ' a <b>' + pole[pole.length - 1] + '</b>';
  }
  function zInzeratu(d) {
    var ma = d.site || [];
    if (!ma.length) return null;
    var je = SITE_TVARY.filter(function (s) { return ma.indexOf(s.klic) >= 0; });
    var neni = SITE_TVARY.filter(function (s) { return ma.indexOf(s.klic) < 0; });
    var cesta = ma.indexOf('cesta') >= 0;
    var t = '';
    if (je.length) t += 'Inzerát uvádí ' + vyjmenuj(je.map(function (s) { return s.co; })) + '. ';
    if (cesta) t += (je.length ? 'Zmiňuje i <b>příjezdovou cestu</b>. ' : 'Inzerát zmiňuje <b>příjezdovou cestu</b>. ');
    if (neni.length) {
      t += 'O ' + vyjmenuj(neni.map(function (s) { return s.cem; })) + ' se nepíše — ' +
        '<b>neznamená to, že ' + (neni.length === 1 ? 'tam není' : 'tam nejsou') + '</b>, jen se to z nabídky nedozvíme. ';
    }
    /* KONEC VĚTY PODLE TOHO, CO SE PRODÁVÁ. „Je přípojka na pozemku,
       nebo jen v ulici?" je otázka k parcele. U bytu jsou přípojky
       věcí celého domu a kupující o nich nerozhoduje — tam je
       podstatné něco jiného. */
    var k = katKlic(d);
    if (k === 'byt' || k === 'garaz') {
      t += 'Přípojky jsou tu věcí <b>celého domu</b>, ne jednotky — ptejte se spíš na <b>stáří rozvodů</b> '
        + 'a na to, co všechno je v <b>měsíčních zálohách</b>.';
    } else {
      t += 'I u toho, co inzerát uvádí, se ptejte, jestli je přípojka <b>na pozemku</b>, nebo jen v ulici.';
    }
    return { lvl: je.length ? 'ok' : 'mid', txt: t };
  }

  /* --- Na co pozor podle kategorie --------------------------------- */
  function pozor(d) {
    switch (d.type) {
      case 'drazba':
        return 'Řiďte se <b>dražební vyhláškou</b>: je v ní termín, vyvolávací cena i <b>dražební jistota</b>, kterou je nutné složit předem. Financování a prohlídku si zajistěte dřív — u dražby se <b>neuplatňují práva z vadného plnění</b> jako u běžného prodeje.';
      case 'exekuce':
        return 'Pozemek je v exekuci nebo insolvenci, <b>zatím tedy není na prodej</b>. Je to signál, že se do dražby dostat může — aktuální stav ověřte v insolvenčním rejstříku nebo u exekutora.';
      case 'obec':
        return 'Obec zveřejňuje záměr na <b>úřední desce</b> a nabídku je potřeba podat <b>ve stanovené lhůtě</b>. O prodeji rozhoduje zastupitelstvo, takže to nebývá hned.';
      case 'majitel':
        return 'Jednáte <b>přímo s vlastníkem</b>. Ověřte si vlastnictví a případná omezení (zástavy, věcná břemena) na listu vlastnictví.';
      default:
        /* Rada o pachtýřích patří JEN nabídkám státního pozemkového
           úřadu. Dostávaly ji všechny běžné prodeje: 1 658 z 1 862
           nabídek typu „na prodej" je obyčejný inzerát a o SPÚ se jich
           týká 204. Radit člověku u inzerátu z Bezrealitek, že „mívají
           přednost dosavadní pachtýři", je matoucí — a působí to, jako
           by si web nepřečetl, co vlastně ukazuje. */
        if (/SPÚ|státní půd/i.test(d.extra || '')) {
          return 'Nabídka <b>státního pozemkového úřadu</b>. Přednost mívají <b>dosavadní pachtýři</b> a nabídka běží ve <b>lhůtě</b> — konkrétní podmínky i termín uvádí vyhlášení na úřední desce SPÚ.';
        }
        /* Věta „přístup z veřejné cesty se z inzerátu pozná nejhůř a
           chybí nejčastěji" chodila všem 1 658 běžným inzerátům — i těm
           1 080 (65 %), kde inzerát příjezd sám uvádí a kde to o kus výš
           stojí v „Co uvádí inzerát". Web si tím na dvou třetinách
           nabídek odporoval. Ověřovat je pořád co: z popisu se nepozná,
           jestli cesta patří obci, nebo sousedovi. Stejně to rozlišují
           i otázky na prodávajícího o pár řádků níž. */
        var pristup = ((d.site || []).indexOf('cesta') >= 0)
          ? 'a u <b>příjezdu</b>, který inzerát zmiňuje, si v katastrální mapě ověřte, jestli vede po <b>veřejné komunikaci</b>, nebo přes cizí pozemek — z popisu se to nepozná.'
          : 'a zjistěte si <b>přístup z veřejné cesty</b> — ten se z inzerátu pozná nejhůř a chybí nejčastěji.';
        return 'Cena v inzerátu je <b>nabídková</b>, ne odhad ani cena obvyklá. Před koupí ověřte na <b>listu vlastnictví</b>, kdo je vlastník a jestli na pozemku nevázne <b>zástava nebo věcné břemeno</b>, ' + pristup;
    }
  }

  /* --- Co znamená výměra ------------------------------------------- */
  function vymera(d) {
    if (!maVymeru(d)) return null;
    var a = d.area;
    if (a < 300) {
      return { lvl: 'mid', txt: '<b>' + m2(a) + ' m²</b> je na samostatné využití málo. Takhle malé parcely se nejčastěji hodí k <b>rozšíření sousedního pozemku</b> — nebo jde o podíl či zbytkový díl po dělení.' };
    }
    if (a > 50000) {
      return { lvl: 'mid', txt: '<b>' + ha(a) + ' ha</b> (' + m2(a) + ' m²). Počítejte s <b>daní z nemovitých věcí</b> každý rok a s tím, že taková plocha sama neleží ladem — obvykle se <b>propachtuje</b> zemědělci. Zjistěte si, jestli na ní pacht už neběží a do kdy.' };
    }
    if (a > 10000) {
      return { lvl: 'mid', txt: '<b>' + ha(a) + ' ha</b> (' + m2(a) + ' m²) půdy. U takové výměry se vyplatí zjistit, jestli na pozemku <b>neběží pacht</b> — nájem zemědělské půdy se ukončuje s výpovědní dobou, ne ze dne na den.' };
    }
    return null;
  }

  /* --- Co znamená cena. Bere se ze společného cenového modelu, aby
         rádce a cenový verdikt nikdy neříkaly každý něco jiného. ------ */
  function cena(d, model) {
    if (!model || !maVymeru(d) || !d.price) return null;
    /* S ČÍM SE TO SROVNÁVÁ, ŘÍKÁ KATEGORIE. Věta „o 56 % pod obvyklou
       cenou podobně velkých pozemků téhož druhu" stála i u bytu v
       Praze. Model srovnává nabídku s jejími vrstevníky (viz
       zaMetrVeSkupine v js/ceny.js) — a tak se to má i říkat. */
    var S = slova(d);
    /* ÚŘEDNÍ CENA SE NEVYSVĚTLUJE HÁDÁNÍM — a stojí to tady PRVNÍ.
       U prodeje státní půdy podle § 12 stanoví cenu Státní pozemkový
       úřad, ne trh. Cenový blok nad rádcem to od 10. 10. říká naplno
       („Se trhem to nesrovnáváme") a komentář u něj dodává, že staré
       vysvětlení bylo nepravdivé: „ověřovat tu není co". Rádce ho ale
       tiskl dál a stránka si tím odporovala sama se sebou.
       Změřeno na ostrých datech, 204 nabídek s úřední cenou:
         136  „Takový rozdíl už nebývá sleva: nejčastěji je v inzerátu
              výměra celé parcely, ale prodává se jen spoluvlastnický
              podíl… Ověřte si to na listu vlastnictví" — tři hádané
              důvody, a web přitom ten pravý zná;
          11  „Cena za m² je hluboko pod obvyklou… To bývá nejčastěji
              spoluvlastnický podíl… nebo je to chyba v inzerátu";
           2  „Může to být příležitost" — pochvala ceny, kterou stanovil
              úřad (tedy přesně to, co se odznaku na kartě odebralo);
           2  „o 50 % pod obvyklou";
          53  bez cenové rady (odhad nevznikl).
       Dohromady 151 ze 204 stránek (74 %) tvrdilo o ceně něco, co
       neplatí. Teď dostanou všechny totéž vysvětlení, a protože tahle
       větev nepotřebuje odhad, dostane ho i těch 53, které dřív mlčely.
       Co se tu říká navíc proti bloku nad rádcem: že se na té ceně
       neověřuje cena, ale KUPUJÍCÍ. To je jediná použitelná rada, která
       na stránce nikde jinde není. */
    if (model.spravniCena && model.spravniCena(d)) {
      return { lvl: 'mid', txt: 'Cenu tady <b>nestanovil trh, ale úřad</b>: '
        + 'Státní pozemkový úřad prodává podle <b>§ 12</b> oprávněné osobě. '
        + 'Rozdíl proti cenám podobných pozemků v okolí proto <b>není sleva</b> '
        + 'a ověřovat na něm není co. Ověřit je potřeba něco jiného: '
        + '<b>jestli oprávněná osoba jste</b> — za tuhle cenu se komukoli '
        + 'neprodává. Podmínky i postup stojí v nabídce Státního pozemkového úřadu.' };
    }
    if (model.neduveryhodna(d)) {
      return { lvl: 'warn', txt: 'Cena za m² je <b>hluboko pod</b> obvyklou u ' + S.srovK + ' v okolí. To bývá nejčastěji <b>spoluvlastnický podíl</b> (kupujete jen část, ne ' + S.celek + '), ' + S.levne + ' — nebo je to chyba v inzerátu. Ověřte si to dřív, než cokoli podepíšete.' };
    }
    var o = model.odhad(d);
    if (o && o.podleVelikosti) {
      var kde = (root.PK_CENY && root.PK_CENY.kdeText) ? root.PK_CENY.kdeText(o.uroven, o.kde) : '';
      /* KONKRÉTNÍ ČÍSLA, NE JEN PROCENTO. „O 40 % pod obvyklou" je
         tvrzení, které se nedá přepočítat ani ověřit — chybí v něm, kolik
         ten pozemek stojí za metr, s čím se srovnává a z kolika nabídek
         to číslo vzniklo. Model to všechno vrací (zaM2, vzorek), jen se
         to zahazovalo. U podílu se bere cena za metr PODÍLOVÉ výměry,
         stejně jako všude jinde na webu. */
      var cis = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };
      /* Číslo do VĚTY, ne ke srovnání — proto zaMetrVeSkupine, ne
         zaMetr: ten zůstává pozemkový, protože se jím nabídky srovnávají
         mezi sebou (řazení, mapa, hlídání „do N Kč/m²"). Bez tohohle
         rozdělení věta u bytů a garáží žádná čísla neměla. Viz
         zaMetrVeSkupine v js/ceny.js. */
      var zm = (root.PK_CENY && root.PK_CENY.zaMetrVeSkupine) || (root.PK_CENY && root.PK_CENY.zaMetr);
      var muj = zm ? zm.call(root.PK_CENY, d) : null;
      var cisla = (muj && o.zaM2)
        ? ' Vychází to na <b>' + cis(muj) + ' Kč/m²</b> proti obvyklým <b>' + cis(o.zaM2) +
          ' Kč/m²</b> (srovnáno s\u00a0' + o.vzorek + ' ' +
          (o.vzorek === 1 ? 'nabídkou' : (o.vzorek >= 2 && o.vzorek <= 4 ? 'nabídkami' : 'nabídkami')) + ').'
        : '';
      /* PODÍL SE ŘEŠÍ DŘÍV NEŽ „POCHYBNÁ CENA". U podílu se procento
         počítá z ceny CELÉ parcely, ale cena za metr z výměry PODÍLU —
         dvě různé základny. Ve větvi o pochybné ceně stály obě čísla
         vedle sebe a věta si odporovala: „o 61 % pod obvyklou" a hned
         „50 Kč/m² proti obvyklým 42 Kč/m²", tedy nad. Ta větev navíc
         HÁDALA („nejčastěji je v inzerátu výměra celé parcely, ale
         prodává se jen podíl") něco, co u těchhle nabídek víme jistě.
         Když to víme, řekneme to — a s čísly, která se k sobě hodí. */
      /* U ZNÁMÉHO PODÍLU SE O PŘÍLEŽITOSTI NEMLUVÍ.
         Odhad se počítá z výměry CELÉ parcely, ale kupující dostane jen
         zlomek — sleva proti odhadu tedy vzniká z podstaty věci, ne tím,
         že by byla nabídka výhodná. Změřeno: ze 186 nabídek, kterým rádce
         říkal „může to být příležitost", jich 66 (35 %) byly podíly,
         mezi nimi podíl 9/792 z parcely o 3 224 m².
         Místo pochvaly se řekne, co se doopravdy kupuje — to je údaj,
         který na téhle stránce nikde jinde v jedné větě není.

         Stojí to PŘED větví o nejistém odhadu schválně: jinak by podíl
         s nejistým odhadem spadl tam a o podílu by se nedozvěděl nikdo.
         (Na tu díru upozornil hlídač v scripts/test-ceny.mjs.) */
      if (o.podil) {
        var zl = (root.PK_CENY && root.PK_CENY.vymeraVCene) ? root.PK_CENY.vymeraVCene(d) : null;
        var zm = (root.PK_CENY && root.PK_CENY.zaMetr) ? root.PK_CENY.zaMetr(d) : null;
        var cis = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };
        return { lvl: 'mid', txt: 'Cena vychází <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou, ale ' +
          '<b>není to sleva</b>: prodává se <b>spoluvlastnický podíl</b>, zatímco výměra v inzerátu je ' +
          S.celek + '. ' +
          (zl && zm
            ? 'V ceně je zhruba <b>' + cis(zl) + ' m²</b>, tedy <b>' + cis(zm) + ' Kč/m²</b> z toho, co vám připadne. '
            : 'Kolik metrů vám připadne, se z inzerátu nedá spočítat. ') +
          'S podílem navíc nemůžete nakládat sám — potřebujete ostatní spoluvlastníky.' };
      }
      /* Sleva přes hranici uvěřitelnosti není příležitost. Rádce to musí
         říct dřív, než si to člověk přečte jako trhák — a hlavně musí říct
         totéž, co odznak na kartě. */
      if (o.pochybna) {
        return { lvl: 'warn', txt: 'Cena je <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srov + ' ' + kde +
          '.' + cisla + ' Takový rozdíl už nebývá sleva: nejčastěji je v inzerátu výměra <b>' + S.celek + '</b>, ale prodává se jen <b>spoluvlastnický podíl</b>, ' +
          'nebo jde o dražbu s jinou výměrou, případně o chybu v ceně. <b>Ověřte si to na listu vlastnictví</b>, než něco podepíšete.' };
      }
      /* Odhad stojí na cenách, které se mezi sebou liší násobky. Rádce
         nesmí mluvit o příležitosti tam, kde by z jiné poloviny dat vyšlo
         výrazně jiné číslo — řekne rovnou, že je to hrubé vodítko. */
      if (o.nejisty && o.podOdhadem >= 25) {
        return { lvl: 'mid', txt: 'Cena vychází <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srovK + ' ' + kde +
          '.' + cisla + ' Jenže ceny takových pozemků se tu mezi sebou liší <b>násobky</b>, takže je to jen hrubé vodítko, ne spolehlivý rozdíl. ' +
          'Srovnejte si konkrétní nabídky v okolí sami.' };
      }
      if (o.podOdhadem >= 25) {
        return { lvl: 'ok', txt: 'Cena je <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srov + ' ' + kde + '.' + cisla + ' Může to být příležitost — ale stejně tak důvod ptát se <b>proč</b>: ' + S.proc + '.' };
      }
    }
    return null;
  }

  /* --- Kolik zbývá do dražby --------------------------------------- */
  function dnyDo(text) {
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(text || '');
    if (!m) return null;
    var cil = new Date(+m[1], +m[2] - 1, +m[3]); cil.setHours(0, 0, 0, 0);
    var dnes = new Date(); dnes.setHours(0, 0, 0, 0);
    return Math.round((cil - dnes) / 86400000);
  }
  function termin(d) {
    if (d.type !== 'drazba' && d.type !== 'exekuce') return null;
    var n = dnyDo(d.extra);
    if (n == null) return null;
    if (n < 0) {
      // Prošlý termín se nesmí vydávat za budoucí („zbývá −40 dní"), ale
      // ani zamlčet: kdo na takovou dražbu narazí, potřebuje vědět, že už
      // je po ní, ne aby si myslel, že stihne přihodit.
      return { lvl: 'warn', txt: '<b>Termín dražby už minul</b> (' + (-n) + ' dní zpátky). Záznam tu zůstává kvůli historii — u dražebníka si ověřte, jestli se vydražilo, nebo bude další kolo.' };
    }
    if (n <= 7) {
      var kdy = n === 0 ? 'Dražba je dnes' : (n === 1 ? 'Dražba je zítra' : 'Do dražby zbývá ' + n + (n >= 2 && n <= 4 ? ' dny' : ' dní'));
      return { lvl: 'warn', txt: '<b>' + kdy + '.</b> Na prohlídku, ověření v katastru a složení dražební jistoty už je <b>málo času</b> — jistota musí být připsaná před zahájením, ne v den dražby.' };
    }
    if (n <= 30) {
      return { lvl: 'mid', txt: 'Do dražby zbývá <b>' + n + ' dní</b>. To akorát stačí na prohlídku, výpis z katastru a zajištění peněz — začněte tím, ne až týden předem.' };
    }
    return null;
  }

  /* --- Tři otázky, které stojí za to položit -------------------------
     Konkrétní věta, se kterou se dá zvednout telefon, je užitečnější než
     odstavec teorie. Otázky se skládají podle druhu, kategorie a toho,
     co na pozemku vyšlo divně. */
  function otazky(d, model) {
    var g = (root.PK_CENY && root.PK_CENY.druhGroup) ? root.PK_CENY.druhGroup(d.druh) : '';
    var out = [];
    if (model && maVymeru(d) && d.price && model.neduveryhodna(d)) {
      out.push('Prodáváte celou parcelu, nebo jen spoluvlastnický podíl? Jak velký?');
    }
    /* Neptat se na to, co inzerát už říká. Otázka „jak daleko jsou
       přípojky" u nabídky, která elektřinu i vodu vypisuje, vypadá, jako
       by si web vlastní stránku nepřečetl — a hlavně zabere místo
       otázce, která by posunula dál. */
    var ma = d.site || [];
    if (ma.indexOf('cesta') >= 0) {
      out.push('Inzerát zmiňuje příjezdovou cestu — je to <b>veřejná komunikace</b>, nebo se jezdí přes cizí pozemek?');
    } else {
      out.push('Má pozemek přístup z veřejné komunikace, nebo jen přes cizí pozemek?');
    }
    if (g === 'Orná půda' || g === 'Louka / travní porost' || g === 'Vinice / sad') {
      out.push('Je půda propachtovaná? Komu a do kdy nájem běží?');
    } else if (g === 'Stavební / zastavěná') {
      var uvedene = SITE_TVARY.filter(function (x) {
        return x.klic !== 'plyn' && ma.indexOf(x.klic) >= 0;
      }).map(function (x) { return x.co; });
      if (uvedene.length) {
        out.push('Inzerát uvádí ' + uvedene.join(', ') + ' — je přípojka <b>na pozemku</b>, nebo jen v ulici, a kolik by stálo ji dotáhnout?');
      } else {
        out.push('Jak daleko jsou přípojky — elektřina, voda, kanalizace — a je na ně kapacita?');
      }
    } else if (g === 'Lesní pozemek') {
      out.push('Je na les zpracovaný lesní hospodářský plán a jaké povinnosti z něj plynou?');
    } else {
      out.push('Je pozemek v územním plánu vedený jako zastavitelný?');
    }
    if (d.type === 'drazba') {
      out.push('Kolik činí dražební jistota, do kdy musí být připsaná a je možná prohlídka?');
    } else if (d.type === 'exekuce') {
      out.push('V jaké fázi řízení pozemek je a kdy se dá čekat dražební vyhláška?');
    } else if (d.type === 'obec') {
      out.push('Dokdy se podávají nabídky a podle čeho bude zastupitelstvo vybírat?');
    } else {
      /* S číslem parcely je z otázky věta, se kterou se dá rovnou zvednout
         telefon nebo nahlédnout do katastru. Zná ho 285 nabídek. */
      var pc = (d.parcel && d.parcel !== '—') ? ' u parcely č. ' + d.parcel : '';
      out.push('Váznou na pozemku' + pc + ' věcná břemena, zástavy nebo jiná omezení?');
    }
    return out.slice(0, 3);
  }

  /* --- Energie a stromy na zemědělské půdě ---------------------------
     Na velkém poli je první otázka po ceně obvykle „nedala by se tu
     postavit fotovoltaika?". Na webu k tomu nestálo nic.

     CO SE TADY NEŘÍKÁ: kolik by to vyrobilo. Slunečního svitu je po
     Česku skoro stejně — mezi nejslabším a nejsilnějším místem je
     rozdíl kolem desetiny — takže z výnosu se o KONKRÉTNÍM pozemku
     nedozvíte nic, co by rozhodlo. Číslo „kolik by to vyrobilo" by
     navíc předstíralo, že známe sklon, orientaci a zastínění; neznáme
     ani jedno.

     ROZHODUJÍ TŘI JINÉ VĚCI, a všechny tři se dají zjistit dopředu:
     co na pozemku dovoluje územní plán, jakou má půda třídu ochrany
     (u I. a II. se vynětí ze ZPF povoluje jen výjimečně — to je na
     dobrém poli konec úvah) a jestli je v místě volná kapacita pro
     připojení do sítě. Ta poslední bývá v praxi ta, na které to
     spadne, a nikdo ji nezmiňuje.

     Agrolesnictví a agrovoltaika (stromy či panely nad hospodařením)
     mají vlastní podmínky i podpory, které se po letech mění — proto
     se tu neslibují, jen se na ně ukáže. Platí pravidlo celého rádce:
     co nevíme, netvrdíme.

     Jen od hektaru: na dvou tisících metrů tahle úvaha nestojí. Na
     ostrých datech se to týká 319 pozemků z 2 018. */
  function energie(g, d) {
    if (!maVymeru(d) || d.area < 10000) return null;
    if (g !== 'Orná půda' && g !== 'Louka / travní porost' && g !== 'Vinice / sad') return null;
    return { lvl: 'mid', txt: 'U pole téhle velikosti (<b>' + ha(d.area) + '\u00a0ha</b>) se často ptá, '
      + 'jestli by tu šla <b>fotovoltaika</b> nebo <b>agrolesnictví</b>. Slunce tu není to podstatné — '
      + 'po Česku se liší jen asi o desetinu. Rozhodnou tři věci: co na pozemku dovoluje '
      + '<b>územní plán</b>, jakou má půda <b>třídu ochrany</b> (u I. a II. se vynětí ze ZPF povoluje '
      + 'jen výjimečně, viz vrstva BPEJ v mapě) a jestli je v místě <b>volná kapacita pro připojení '
      + 'do sítě</b> — to poslední bývá v praxi ta tvrdá podmínka. Zjistěte si to na stavebním úřadě '
      + 'obce a u distributora, než za pozemek zaplatíte.' };
  }

  /* --- Poskládání ---------------------------------------------------- */
  function rady(d, model) {
    var g = (root.PK_CENY && root.PK_CENY.druhGroup) ? root.PK_CENY.druhGroup(d.druh) : '';
    var k = katKlic(d);
    var radky = [];
    /* STAVBA MÁ JINOU PRVNÍ OTÁZKU NEŽ POZEMEK. U parcely „dá se tu
       stavět?", u bytu „v čím je to vlastnictví?". Zbytek řádků je
       společný — termín dražby, cena, výměra — a každý z nich se uvnitř
       ptá, s čím má co do činění (viz slova(d) a vymeraBudovy). */
    if (jeStavba(d)) {
      radky.push(stavbaBudovy(k, d));
    } else {
      radky.push(Object.assign({ klic: 'Dá se tu stavět?' }, stavba(g, d.druh, d)));
    }
    var t = termin(d); if (t) radky.push(Object.assign({ klic: 'Kolik zbývá času' }, t));
    var c = cena(d, model); if (c) radky.push(Object.assign({ klic: 'Co říká cena' }, c));
    var v = jeStavba(d) ? vymeraBudovy(k, d) : vymera(d);
    if (v) radky.push(Object.assign({ klic: 'Co znamená výměra' }, v));
    /* Fotovoltaika a agrolesnictví jsou otázky velkého POLE, ne bytu.
       Co inzerát uvádí, se naopak hodí u všeho — jen konec té věty se
       liší podle toho, jestli se přípojka řeší na parcele, nebo je
       věcí celého domu (viz zInzeratu). */
    if (!jeStavba(d)) {
      var en = energie(g, d); if (en) radky.push(Object.assign({ klic: 'Energie nebo stromy?' }, en));
    }
    var si = zInzeratu(d); if (si) radky.push(Object.assign({ klic: 'Co uvádí inzerát' }, si));
    radky.push({ klic: 'Na co si dát pozor', lvl: 'warn',
      txt: jeStavba(d) ? pozorBudovy(k, d) : pozor(d) });
    return { radky: radky, otazky: jeStavba(d) ? otazkyBudovy(k, d) : otazky(d, model) };
  }

  var IKONA = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-info"/></svg>';

  /** Celý blok jako HTML. Text se nikde nebere od uživatele, takže se
   *  záměrně neescapuje — rady jsou napsané tady v souboru. */
  function html(d, model) {
    var r = rady(d, model);
    var radky = r.radky.map(function (x) {
      /* ÚROVEŇ SE NEPÍŠE DO TŘÍDY. Stálo tu `gtk-' + x.lvl`, tedy
         gtk-ok / gtk-mid / gtk-warn — a na žádnou z nich není ve
         stylopisu pravidlo, stejně jako na g-* ve světlé podobě níž.
         Vážnost se tedy počítá a nikde se neukazuje; jméno třídy jen
         slibovalo pravidlo, které není. Kdyby se vážnost měla ukázat,
         `rady()` ji vrací dál v `x.lvl` a dopsat ji je na jeden řádek. */
      return '<div class="gtk-row"><span class="gtk-k">' + x.klic + '</span><span class="gtk-v">' + x.txt + '</span></div>';
    }).join('');
    var otaz = r.otazky.map(function (o) { return '<li>' + o + '</li>'; }).join('');
    /* Zavřený i tady. „Rozkliknout pozemek" znamená kartu na mapě stejně
       jako celou stránku pozemku, a na obou má platit totéž: nejdřív cena,
       výměra a místo, rady až na klepnutí. Dřív se tenhle blok otevíral
       rovnou a na stránce pozemku byl dokonce bez obalu. */
    return '<details class="md-gtk">' +
      '<summary>' + IKONA + '<span>Co byste měli vědět</span><span class="gtk-hint">' + r.radky.length + ' věcí k tomuhle pozemku</span></summary>' +
      '<div class="gtk-body">' +
        radky +
        '<div class="gtk-otazky"><span class="gtk-k">Na co se zeptat</span>' +
          '<ol class="gtk-ol">' + otaz + '</ol></div>' +
        '<p class="gtk-foot">Obecné informace, ne právní rada ke konkrétní parcele. Vždy ověřte na úřadě a v katastru.</p>' +
      '</div>' +
    '</details>';
  }

  /** Světlá varianta pro stránku pozemku. Tentýž obsah, jiné třídy —
   *  stránka pozemku je na bílém papíře, ne v tmavém panelu. Obsah se
   *  počítá jedním voláním rady(), takže se obě verze nemůžou rozejít. */
  function htmlSvetla(d, model) {
    var r = rady(d, model);
    var radky = r.radky.map(function (x) {
      /* Viz poznámka u tmavé podoby výš: úroveň se do třídy nepíše. */
      return '<div class="g-row"><span class="g-k">' + x.klic + '</span><span class="g-v">' + x.txt + '</span></div>';
    }).join('');
    var otaz = r.otazky.map(function (o) { return '<li>' + o + '</li>'; }).join('');
    return '<div class="pz-gtk">' + radky +
      '<div class="g-otazky"><span class="g-k">Na co se zeptat</span>' +
        '<ol class="g-ol">' + otaz + '</ol></div>' +
      '<p class="g-foot">Obecné informace, ne právní rada ke konkrétní parcele. Vždy ověřte na úřadě a v katastru.</p>' +
      '</div>';
  }

  root.PK_RADCE = { rady: rady, html: html, htmlSvetla: htmlSvetla };
}(typeof window !== 'undefined' ? window : globalThis));
