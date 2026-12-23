(function (root) {
  'use strict';

  function maVymeru(d) { return typeof d.area === 'number' && d.area > 0; }

  function katKlic(d) {
    var k = (d && d.kat) ? String(d.kat) : '';
    if (root.PKKategorie && root.PKKategorie.klic) return root.PKKategorie.klic(k) || 'pozemek';
    return k || 'pozemek';
  }
  function jeStavba(d) { return katKlic(d) !== 'pozemek'; }

  var SLOVNIK = {
    pozemek:  { co: 'pozemek',  srov: 'podobně velkých pozemků téhož druhu', srovK: 'podobných pozemků',  celek: 'celé parcely',
                proc: 'přístup, břemena, tvar parcely', levne: 'pozemek <b>bez přístupu z veřejné cesty</b> nebo zatížený <b>věcným břemenem</b>' },
    byt:      { co: 'byt',      srov: 'podobně velkých bytů',                srovK: 'podobných bytů',     celek: 'celého bytu',
                proc: 'stav bytu, dluhy vůči SVJ, nájemník, nebo družstevní podíl místo vlastnictví', levne: 'byt <b>v družstevním vlastnictví</b>, <b>obsazený nájemníkem</b> nebo ve špatném stavu' },
    dum:      { co: 'dům',      srov: 'podobně velkých domů',                srovK: 'podobných domů',     celek: 'celé nemovitosti',
                proc: 'stav domu, přístup, co z pozemku k němu patří', levne: 'dům <b>před rekonstrukcí</b>, <b>bez přístupu</b> nebo stojící na cizím pozemku' },
    chata:    { co: 'chata',    srov: 'podobně velkých chat',                srovK: 'podobných chat',     celek: 'celé nemovitosti',
                proc: 'stav, přístup v zimě, voda a odpady', levne: 'chata <b>bez vody nebo elektřiny</b>, <b>hůř přístupná</b> nebo na cizím pozemku' },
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

  function stavbaBudovy(k, d) {
    var plocha = (maVymeru(d) ? '<b>' + m2(d.area) + '\u00a0m²</b> podlahové plochy. ' : '');
    switch (k) {
      case 'byt':
        return { klic: 'Co je to za byt', lvl: 'mid', txt: plocha
          + 'Nejdřív zjistěte, <b>v čím je vlastnictví</b>: osobní (byt je váš a zapsaný v katastru) '
          + 'nebo družstevní (kupujete podíl v družstvu a členská práva — hypotéku na to banky dávají hůř). '
          + 'U osobního vlastnictví si vyžádejte <b>zápis ze schůze SVJ</b>, výši <b>příspěvku do fondu oprav</b> '
          + 'a to, co společenství chystá: nová střecha nebo výtah umí přijít na desítky tisíc na byt.' };
      case 'dum':
        return { klic: 'Co je to za dům', lvl: 'mid', txt: plocha
          + 'U domu se kupují <b>dvě věci</b>: stavba a pozemek pod ní. Ověřte na listu vlastnictví, '
          + 'jestli k domu patří i <b>zahrada a příjezd</b>, nebo stojí na cizím pozemku — to je '
          + 'nejčastější nepříjemné překvapení. Pak se ptejte na <b>stáří a stav</b> střechy, rozvodů '
          + 'a topení a na <b>průkaz energetické náročnosti</b>; ten musí prodávající doložit.' };
      case 'chata':
        return { klic: 'Co je to za chatu', lvl: 'mid', txt: plocha
          + 'U rekreačního objektu rozhoduje, <b>jak je zapsaný</b>: stavba pro rodinnou rekreaci se '
          + 'nedá bez souhlasu úřadu užívat k trvalému bydlení a nejde v ní přihlásit trvalý pobyt. '
          + 'Ověřte si taky <b>přístup v zimě</b>, odkud je voda (studna, nebo řad) a jak se řeší '
          + 'odpad — u chat bývá jímka, ne kanalizace.' };
      case 'garaz':
        return { klic: 'Co je to za garáž', lvl: 'mid', txt: plocha
          + 'Zjistěte, jestli kupujete <b>samostatnou budovu</b> zapsanou v katastru, <b>jednotku</b> '
          + 'v hromadných garážích, nebo jen <b>podíl na společném prostoru</b> s právem stání — '
          + 'každá z těch tří věcí se jinak prodává i financuje. A ověřte, <b>komu patří pozemek</b> '
          + 'pod garáží: u řadových garáží bývá cizí a platí se za něj nájem.' };
      case 'areal':
      case 'komercni':
        return { klic: 'Co je to za objekt', lvl: 'mid', txt: plocha
          + 'U komerční nemovitosti rozhoduje <b>kolaudovaný účel užívání</b> — co se v ní smí dělat. '
          + 'Změna na jiný provoz jde přes stavební úřad a není samozřejmá. Vyžádejte si '
          + '<b>kolaudační rozhodnutí</b>, ptejte se na <b>běžící nájemní smlouvy</b> (kupujete je s objektem) '
          + 'a u starších provozů na <b>ekologickou zátěž</b>.' };
      case 'farma':
        return { klic: 'Co je to za usedlost', lvl: 'mid', txt: plocha
          + 'U statku se obvykle prodává <b>víc parcel a staveb najednou</b> — vyžádejte si list '
          + 'vlastnictví na všechny a porovnejte ho s tím, co ukazuje inzerát. Ptejte se, co z půdy '
          + 'je <b>propachtované</b> a do kdy, v jakém stavu jsou <b>hospodářské budovy</b> a jestli '
          + 'je na ně zavedená voda a elektřina.' };
      default:
        return { klic: 'Co se prodává', lvl: 'mid', txt: plocha
          + 'Ověřte si na <b>listu vlastnictví</b>, co přesně je předmětem prodeje — stavba, pozemek '
          + 'pod ní, nebo obojí — a jestli na tom neváznou zástavy a věcná břemena.' };
    }
  }

  function vymeraBudovy(k, d) {
    if (!maVymeru(d)) return null;
    var a = d.area;
    if (k === 'byt') {
      if (a < 30) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je garsoniéra. Dá se v ní bydlet samostatně, '
          + 'ale počítejte s tím, že na takhle malý byt <b>některé banky nedají hypotéku</b> (často '
          + 'chtějí aspoň 20–25 m²) a že se hůř prodává rodinám. Na pronájem je naopak nejžádanější.' };
      }
      if (a >= 100) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je velký byt. Zjistěte si, kolik dělají '
          + '<b>měsíční zálohy a příspěvek do fondu oprav</b> — počítají se z podlahové plochy, '
          + 'takže u takového bytu jdou do tisíců měsíčně, a k ceně se připočítávají napořád.' };
      }
      return null;
    }
    if (k === 'dum' || k === 'chata' || k === 'farma') {
      if (a >= 200) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je hodně domu. Vytápění a údržba se počítají '
          + 'z plochy, ne z ceny — zeptejte se rovnou na <b>roční náklady na topení</b> a na to, '
          + 'kdy se naposledy měnila střecha, okna a rozvody.' };
      }
      if (a < 60) {
        return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> je malá stavba. U takové plochy bývá otázka, '
          + 'jestli jde o <b>objekt k bydlení, nebo k rekreaci</b> — zápis v katastru rozhoduje o tom, '
          + 'co se s ní smí dělat a jestli na ni dostanete hypotéku.' };
      }
      return null;
    }
    if (k === 'garaz') {
      return { lvl: 'mid', txt: '<b>' + m2(a) + '\u00a0m²</b> plochy. U garáže si změřte, co se do ní '
        + 'vejde: <b>šířka vrat</b> a délka stání rozhodují víc než metry čtvereční — dnešní auta '
        + 'se do starých řadových garáží často nevejdou.' };
    }
    return null;
  }

  function pristup(d) {
    return ((d.site || []).indexOf('cesta') >= 0)
      ? 'A u <b>příjezdu</b>, který inzerát zmiňuje, si v katastrální mapě ověřte, jestli vede po '
        + '<b>veřejné komunikaci</b>, nebo přes cizí pozemek.'
      : 'A zjistěte si <b>přístup z veřejné cesty</b> — ten se z inzerátu pozná nejhůř a chybí nejčastěji.';
  }

  function pozorBudovy(k, d) {
    var zaklad = 'Cena v inzerátu je <b>nabídková</b>, ne odhad ani cena, za kterou se prodalo. '
      + 'Před koupí si na <b>listu vlastnictví</b> ověřte, kdo je vlastník a jestli na nemovitosti '
      + 'neváznou <b>zástavy, exekuce nebo věcná břemena</b> — list vlastnictví má přednost před tím, '
      + 'co stojí v inzerátu.';
    if (k === 'byt') {
      return zaklad + ' U bytu k tomu patří ještě dvě věci, které v katastru nejsou: '
        + '<b>dluhy předchozího majitele vůči SVJ</b> (přecházejí na vás) a jestli v bytě '
        + '<b>neběží nájemní smlouva</b> — tu koupí nerušíte.';
    }
    if (k === 'dum' || k === 'chata' || k === 'farma') {
      return zaklad + ' U stavby si navíc ověřte, že <b>sedí s katastrální mapou</b>: přístavby '
        + 'a zimní zahrady bývají nezapsané a dodatečné povolení je na vás. ' + pristup(d);
    }
    if (k === 'garaz') {
      return zaklad + ' U garáže se nejčastěji zapomíná na <b>pozemek pod ní</b>: bývá cizí '
        + '(obce nebo družstva) a platí se za něj nájem, který se po koupi může změnit.';
    }
    if (k === 'areal' || k === 'komercni') {
      return zaklad + ' U komerčního objektu se ptejte na <b>nájemní smlouvy</b> a jejich výpovědní '
        + 'lhůty, na <b>revize</b> (elektro, plyn, komíny) a u starších provozů na <b>ekologickou '
        + 'zátěž</b> — tu zdědí nový vlastník. ' + pristup(d);
    }

    return zaklad + ' ' + pristup(d);
  }

  function otazkyBudovy(k, d) {
    var out = [];
    if (k === 'byt') {
      out.push('Je byt v <b>osobním, nebo družstevním</b> vlastnictví? Pokud družstevní, kdy se dá převést?');
      out.push('Kolik se platí <b>měsíčně</b> (zálohy, fond oprav) a chystá SVJ větší opravu?');
    } else if (k === 'dum' || k === 'chata' || k === 'farma') {
      out.push('Patří k domu <b>všechny pozemky</b>, které jsou na fotkách — zahrada i příjezd?');
      out.push('Kdy se naposledy měnila <b>střecha, okna, rozvody a kotel</b>?');
    } else if (k === 'garaz') {
      out.push('Je garáž <b>zapsaná v katastru</b> jako samostatná stavba, nebo kupuji podíl?');
      out.push('Komu patří <b>pozemek pod garáží</b> a platí se za něj nájem?');
    } else {
      out.push('Na jaký <b>účel užívání</b> je objekt zkolaudovaný?');
      out.push('Běží v objektu <b>nájemní smlouvy</b> a za jakých podmínek se dají ukončit?');
    }
    if (d.type === 'drazba') {
      out.push('Kolik činí <b>dražební jistota</b>, do kdy musí být připsaná a je možná prohlídka?');
    } else if (d.type === 'exekuce') {
      out.push('V jaké fázi řízení nemovitost je a kdy se dá čekat <b>dražební vyhláška</b>?');
    } else if (d.type === 'obec') {
      out.push('Dokdy se podávají nabídky a podle čeho bude <b>zastupitelstvo</b> vybírat?');
    } else {
      out.push('Je nemovitost <b>volná</b>, nebo v ní někdo bydlí — a do kdy se vystěhuje?');
    }
    return out.slice(0, 3);
  }

  function m2(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function ha(n) {
    var h = n / 10000;
    return (h < 10 ? h.toFixed(2) : h.toFixed(1)).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  }

  function stavba(g, druh, d) {
    var dr = String(druh || '').toLowerCase();

    var a = (d && maVymeru(d)) ? d.area : 0;
    var zVymery = a ? ' Odvod za vynětí se počítá z\u00a0<b>výměry</b> — tady z\u00a0' + m2(a) + ' m².' : '';
    if (g === 'Stavební / zastavěná' && /zastav/.test(dr)) {
      return { lvl: 'mid', txt: 'V katastru vedeno jako <b>zastavěná plocha a nádvoří</b> — podle zápisu na pozemku <b>něco stojí</b> nebo stálo. Zjistěte, co to je, jestli je to v ceně a v jakém je stavu; u stavby se kupuje i to, co je pod ní.' };
    }
    switch (g) {
      case 'Stavební / zastavěná':
        return { lvl: 'ok', txt: 'V katastru vedeno jako <b>stavební pozemek</b>. Není to totéž co územní plán: ten teprve rozhoduje, <b>co a jak velké</b> se tu smí postavit. Ověřte si ho na stavebním úřadě obce — a k tomu, jestli jsou v dosahu <b>sítě a příjezd</b>. Ze zápisu v katastru se ani jedno nepozná.' };
      case 'Orná půda':
        return { lvl: 'warn', txt: '<b>Zemědělská půda.</b> Pro stavbu je nutná změna územního plánu a <b>vynětí ze zemědělského půdního fondu</b>, za které se platí odvod. Bývá to zdlouhavé a není na to nárok.' + zVymery };
      case 'Louka / travní porost':
        return { lvl: 'warn', txt: '<b>Zemědělská půda</b> (travní porost). Ke stavbě je potřeba změna územního plánu a vynětí ze ZPF. Bývá na ni <b>pacht</b> — zjistěte si, jestli je pozemek pronajatý a na jak dlouho.' + zVymery };
      case 'Zahrada':
        return { lvl: 'mid', txt: 'Zahrada bývá v zastavěném území, ale <b>ne vždy je stavební</b>. Ověřte si územní plán obce. U zahrad se taky častěji stává, že <b>nemají vlastní přístup z veřejné cesty</b>.' };
      case 'Lesní pozemek':
        return { lvl: 'warn', txt: '<b>Lesní pozemek</b> pod ochranou lesního zákona — výstavba je prakticky vyloučená a s lesem je spojená <b>povinnost hospodařit</b>. Rozdělení lesního pozemku pod jeden hektar navíc vyžaduje souhlas úřadu.'
          + (a ? (a < 10000
              ? ' Tenhle má <b>' + m2(a) + ' m²</b>, tedy pod hektar — na dělení by souhlas potřeba byl.'
              : ' Tenhle má <b>' + ha(a) + ' ha</b>, takže nad hranici jednoho hektaru.')
            : '') };
      case 'Vinice / sad':
        return { lvl: 'warn', txt: 'Zemědělská kultura (vinice nebo sad). Ke stavbě je potřeba změna využití a vynětí ze ZPF.' + zVymery };
      default:
        return { lvl: 'mid', txt: 'Ověřte v <b>územním plánu</b> obce, jak se pozemek smí využívat a zda se na něm dá stavět.' };
    }
  }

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
      t += 'O ' + vyjmenuj(neni.map(function (s) { return s.cem; })) + ' se nepíše — ' +
        '<b>neznamená to, že ' + (neni.length === 1 ? 'tam není' : 'tam nejsou') + '</b>, jen se to z nabídky nedozvíme. ';
    }

    var k = katKlic(d);
    if (k === 'byt' || k === 'garaz') {
      t += 'Přípojky jsou tu věcí <b>celého domu</b>, ne jednotky — ptejte se spíš na <b>stáří rozvodů</b> '
        + 'a na to, co všechno je v <b>měsíčních zálohách</b>.';
    } else {
      t += 'I u toho, co inzerát uvádí, se ptejte, jestli je přípojka <b>na pozemku</b>, nebo jen v ulici.';
    }
    return { lvl: je.length ? 'ok' : 'mid', txt: t };
  }

  function pozor(d) {
    switch (d.type) {
      case 'drazba':
        return 'Řiďte se <b>dražební vyhláškou</b>: je v ní termín, vyvolávací cena i <b>dražební jistota</b>, kterou je nutné složit předem. Financování a prohlídku si zajistěte dřív — u dražby se <b>neuplatňují práva z vadného plnění</b> jako u běžného prodeje.';
      case 'exekuce':
        return 'Pozemek je v exekuci nebo insolvenci, <b>zatím tedy není na prodej</b>. Je to signál, že se do dražby dostat může — aktuální stav ověřte v insolvenčním rejstříku nebo u exekutora.';
      case 'obec':
        return 'Obec zveřejňuje záměr na <b>úřední desce</b> a nabídku je potřeba podat <b>ve stanovené lhůtě</b>. O prodeji rozhoduje zastupitelstvo, takže to nebývá hned.';
      case 'majitel':
        return 'Jednáte <b>přímo s vlastníkem</b>. Ověřte si vlastnictví a případná omezení (zástavy, věcná břemena) na listu vlastnictví.';
      default:

        if (/SPÚ|státní půd/i.test(d.extra || '')) {
          return 'Nabídka <b>státního pozemkového úřadu</b>. Přednost mívají <b>dosavadní pachtýři</b> a nabídka běží ve <b>lhůtě</b> — konkrétní podmínky i termín uvádí vyhlášení na úřední desce SPÚ.';
        }

        var pristup = ((d.site || []).indexOf('cesta') >= 0)
          ? 'a u <b>příjezdu</b>, který inzerát zmiňuje, si v katastrální mapě ověřte, jestli vede po <b>veřejné komunikaci</b>, nebo přes cizí pozemek — z popisu se to nepozná.'
          : 'a zjistěte si <b>přístup z veřejné cesty</b> — ten se z inzerátu pozná nejhůř a chybí nejčastěji.';
        return 'Cena v inzerátu je <b>nabídková</b>, ne odhad ani cena obvyklá. Před koupí ověřte na <b>listu vlastnictví</b>, kdo je vlastník a jestli na pozemku nevázne <b>zástava nebo věcné břemeno</b>, ' + pristup;
    }
  }

  function vymera(d) {
    if (!maVymeru(d)) return null;
    var a = d.area;
    if (a < 300) {
      return { lvl: 'mid', txt: '<b>' + m2(a) + ' m²</b> je na samostatné využití málo. Takhle malé parcely se nejčastěji hodí k <b>rozšíření sousedního pozemku</b> — nebo jde o podíl či zbytkový díl po dělení.' };
    }
    if (a > 50000) {
      return { lvl: 'mid', txt: '<b>' + ha(a) + ' ha</b> (' + m2(a) + ' m²). Počítejte s <b>daní z nemovitých věcí</b> každý rok a s tím, že taková plocha sama neleží ladem — obvykle se <b>propachtuje</b> zemědělci. Zjistěte si, jestli na ní pacht už neběží a do kdy.' };
    }
    if (a > 10000) {
      return { lvl: 'mid', txt: '<b>' + ha(a) + ' ha</b> (' + m2(a) + ' m²) půdy. U takové výměry se vyplatí zjistit, jestli na pozemku <b>neběží pacht</b> — nájem zemědělské půdy se ukončuje s výpovědní dobou, ne ze dne na den.' };
    }
    return null;
  }

  function cena(d, model) {
    if (!model || !maVymeru(d) || !d.price) return null;

    var S = slova(d);

    if (model.spravniCena && model.spravniCena(d)) {
      return { lvl: 'mid', txt: 'Cenu tady <b>nestanovil trh, ale úřad</b>: '
        + 'Státní pozemkový úřad prodává podle <b>§ 12</b> oprávněné osobě. '
        + 'Rozdíl proti cenám podobných pozemků v okolí proto <b>není sleva</b> '
        + 'a ověřovat na něm není co. Ověřit je potřeba něco jiného: '
        + '<b>jestli oprávněná osoba jste</b> — za tuhle cenu se komukoli '
        + 'neprodává. Podmínky i postup stojí v nabídce Státního pozemkového úřadu.' };
    }
    if (model.neduveryhodna(d)) {
      return { lvl: 'warn', txt: 'Cena za m² je <b>hluboko pod</b> obvyklou u ' + S.srovK + ' v okolí. To bývá nejčastěji <b>spoluvlastnický podíl</b> (kupujete jen část, ne ' + S.celek + '), ' + S.levne + ' — nebo je to chyba v inzerátu. Ověřte si to dřív, než cokoli podepíšete.' };
    }
    var o = model.odhad(d);
    if (o && o.podleVelikosti) {
      var kde = (root.PK_CENY && root.PK_CENY.kdeText) ? root.PK_CENY.kdeText(o.uroven, o.kde) : '';

      var cis = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };

      var zm = (root.PK_CENY && root.PK_CENY.zaMetrVeSkupine) || (root.PK_CENY && root.PK_CENY.zaMetr);
      var muj = zm ? zm.call(root.PK_CENY, d) : null;
      var cisla = (muj && o.zaM2)
        ? ' Vychází to na <b>' + cis(muj) + ' Kč/m²</b> proti obvyklým <b>' + cis(o.zaM2) +
          ' Kč/m²</b> (srovnáno s\u00a0' + o.vzorek + ' ' +
          (o.vzorek === 1 ? 'nabídkou' : (o.vzorek >= 2 && o.vzorek <= 4 ? 'nabídkami' : 'nabídkami')) + ').'
        : '';

      if (o.podil) {
        var zl = (root.PK_CENY && root.PK_CENY.vymeraVCene) ? root.PK_CENY.vymeraVCene(d) : null;
        var zm = (root.PK_CENY && root.PK_CENY.zaMetr) ? root.PK_CENY.zaMetr(d) : null;
        var cis = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };
        return { lvl: 'mid', txt: 'Cena vychází <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou, ale ' +
          '<b>není to sleva</b>: prodává se <b>spoluvlastnický podíl</b>, zatímco výměra v inzerátu je ' +
          S.celek + '. ' +
          (zl && zm
            ? 'V ceně je zhruba <b>' + cis(zl) + ' m²</b>, tedy <b>' + cis(zm) + ' Kč/m²</b> z toho, co vám připadne. '
            : 'Kolik metrů vám připadne, se z inzerátu nedá spočítat. ') +
          'S podílem navíc nemůžete nakládat sám — potřebujete ostatní spoluvlastníky.' };
      }

      if (o.pochybna) {
        return { lvl: 'warn', txt: 'Cena je <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srov + ' ' + kde +
          '.' + cisla + ' Takový rozdíl už nebývá sleva: nejčastěji je v inzerátu výměra <b>' + S.celek + '</b>, ale prodává se jen <b>spoluvlastnický podíl</b>, ' +
          'nebo jde o dražbu s jinou výměrou, případně o chybu v ceně. <b>Ověřte si to na listu vlastnictví</b>, než něco podepíšete.' };
      }

      if (o.nejisty && o.podOdhadem >= 25) {
        return { lvl: 'mid', txt: 'Cena vychází <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srovK + ' ' + kde +
          '.' + cisla + ' Jenže ceny takových pozemků se tu mezi sebou liší <b>násobky</b>, takže je to jen hrubé vodítko, ne spolehlivý rozdíl. ' +
          'Srovnejte si konkrétní nabídky v okolí sami.' };
      }
      if (o.podOdhadem >= 25) {
        return { lvl: 'ok', txt: 'Cena je <b>o\u00a0' + o.podOdhadem + '\u00a0% pod</b> obvyklou cenou ' + S.srov + ' ' + kde + '.' + cisla + ' Může to být příležitost — ale stejně tak důvod ptát se <b>proč</b>: ' + S.proc + '.' };
      }
    }
    return null;
  }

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

      return { lvl: 'warn', txt: '<b>Termín dražby už minul</b> (' + (-n) + ' dní zpátky). Záznam tu zůstává kvůli historii — u dražebníka si ověřte, jestli se vydražilo, nebo bude další kolo.' };
    }
    if (n <= 7) {
      var kdy = n === 0 ? 'Dražba je dnes' : (n === 1 ? 'Dražba je zítra' : 'Do dražby zbývá ' + n + (n >= 2 && n <= 4 ? ' dny' : ' dní'));
      return { lvl: 'warn', txt: '<b>' + kdy + '.</b> Na prohlídku, ověření v katastru a složení dražební jistoty už je <b>málo času</b> — jistota musí být připsaná před zahájením, ne v den dražby.' };
    }
    if (n <= 30) {
      return { lvl: 'mid', txt: 'Do dražby zbývá <b>' + n + ' dní</b>. To akorát stačí na prohlídku, výpis z katastru a zajištění peněz — začněte tím, ne až týden předem.' };
    }
    return null;
  }

  function otazky(d, model) {
    var g = (root.PK_CENY && root.PK_CENY.druhGroup) ? root.PK_CENY.druhGroup(d.druh) : '';
    var out = [];
    if (model && maVymeru(d) && d.price && model.neduveryhodna(d)) {
      out.push('Prodáváte celou parcelu, nebo jen spoluvlastnický podíl? Jak velký?');
    }

    var ma = d.site || [];
    if (ma.indexOf('cesta') >= 0) {
      out.push('Inzerát zmiňuje příjezdovou cestu — je to <b>veřejná komunikace</b>, nebo se jezdí přes cizí pozemek?');
    } else {
      out.push('Má pozemek přístup z veřejné komunikace, nebo jen přes cizí pozemek?');
    }
    if (g === 'Orná půda' || g === 'Louka / travní porost' || g === 'Vinice / sad') {
      out.push('Je půda propachtovaná? Komu a do kdy nájem běží?');
    } else if (g === 'Stavební / zastavěná') {
      var uvedene = SITE_TVARY.filter(function (x) {
        return x.klic !== 'plyn' && ma.indexOf(x.klic) >= 0;
      }).map(function (x) { return x.co; });
      if (uvedene.length) {
        out.push('Inzerát uvádí ' + uvedene.join(', ') + ' — je přípojka <b>na pozemku</b>, nebo jen v ulici, a kolik by stálo ji dotáhnout?');
      } else {
        out.push('Jak daleko jsou přípojky — elektřina, voda, kanalizace — a je na ně kapacita?');
      }
    } else if (g === 'Lesní pozemek') {
      out.push('Je na les zpracovaný lesní hospodářský plán a jaké povinnosti z něj plynou?');
    } else {
      out.push('Je pozemek v územním plánu vedený jako zastavitelný?');
    }
    if (d.type === 'drazba') {
      out.push('Kolik činí dražební jistota, do kdy musí být připsaná a je možná prohlídka?');
    } else if (d.type === 'exekuce') {
      out.push('V jaké fázi řízení pozemek je a kdy se dá čekat dražební vyhláška?');
    } else if (d.type === 'obec') {
      out.push('Dokdy se podávají nabídky a podle čeho bude zastupitelstvo vybírat?');
    } else {

      var pc = (d.parcel && d.parcel !== '—') ? ' u parcely č. ' + d.parcel : '';
      out.push('Váznou na pozemku' + pc + ' věcná břemena, zástavy nebo jiná omezení?');
    }
    return out.slice(0, 3);
  }

  function energie(g, d) {
    if (!maVymeru(d) || d.area < 10000) return null;
    if (g !== 'Orná půda' && g !== 'Louka / travní porost' && g !== 'Vinice / sad') return null;
    return { lvl: 'mid', txt: 'U pole téhle velikosti (<b>' + ha(d.area) + '\u00a0ha</b>) se často ptá, '
      + 'jestli by tu šla <b>fotovoltaika</b> nebo <b>agrolesnictví</b>. Slunce tu není to podstatné — '
      + 'po Česku se liší jen asi o desetinu. Rozhodnou tři věci: co na pozemku dovoluje '
      + '<b>územní plán</b>, jakou má půda <b>třídu ochrany</b> (u I. a II. se vynětí ze ZPF povoluje '
      + 'jen výjimečně, viz vrstva BPEJ v mapě) a jestli je v místě <b>volná kapacita pro připojení '
      + 'do sítě</b> — to poslední bývá v praxi ta tvrdá podmínka. Zjistěte si to na stavebním úřadě '
      + 'obce a u distributora, než za pozemek zaplatíte.' };
  }

  function rady(d, model) {
    var g = (root.PK_CENY && root.PK_CENY.druhGroup) ? root.PK_CENY.druhGroup(d.druh) : '';
    var k = katKlic(d);
    var radky = [];

    if (jeStavba(d)) {
      radky.push(stavbaBudovy(k, d));
    } else {
      radky.push(Object.assign({ klic: 'Dá se tu stavět?' }, stavba(g, d.druh, d)));
    }
    var t = termin(d); if (t) radky.push(Object.assign({ klic: 'Kolik zbývá času' }, t));
    var c = cena(d, model); if (c) radky.push(Object.assign({ klic: 'Co říká cena' }, c));
    var v = jeStavba(d) ? vymeraBudovy(k, d) : vymera(d);
    if (v) radky.push(Object.assign({ klic: 'Co znamená výměra' }, v));

    if (!jeStavba(d)) {
      var en = energie(g, d); if (en) radky.push(Object.assign({ klic: 'Energie nebo stromy?' }, en));
    }
    var si = zInzeratu(d); if (si) radky.push(Object.assign({ klic: 'Co uvádí inzerát' }, si));
    radky.push({ klic: 'Na co si dát pozor', lvl: 'warn',
      txt: jeStavba(d) ? pozorBudovy(k, d) : pozor(d) });
    return { radky: radky, otazky: jeStavba(d) ? otazkyBudovy(k, d) : otazky(d, model) };
  }

  var IKONA = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-info"/></svg>';

  function html(d, model) {
    var r = rady(d, model);
    var radky = r.radky.map(function (x) {

      return '<div class="gtk-row"><span class="gtk-k">' + x.klic + '</span><span class="gtk-v">' + x.txt + '</span></div>';
    }).join('');
    var otaz = r.otazky.map(function (o) { return '<li>' + o + '</li>'; }).join('');

    return '<details class="md-gtk">' +
      '<summary>' + IKONA + '<span>Co byste měli vědět</span><span class="gtk-hint">' + r.radky.length + ' věcí k tomuhle pozemku</span></summary>' +
      '<div class="gtk-body">' +
        radky +
        '<div class="gtk-otazky"><span class="gtk-k">Na co se zeptat</span>' +
          '<ol class="gtk-ol">' + otaz + '</ol></div>' +
        '<p class="gtk-foot">Obecné informace, ne právní rada ke konkrétní parcele. Vždy ověřte na úřadě a v katastru.</p>' +
      '</div>' +
    '</details>';
  }

  function htmlSvetla(d, model) {
    var r = rady(d, model);
    var radky = r.radky.map(function (x) {

      return '<div class="g-row"><span class="g-k">' + x.klic + '</span><span class="g-v">' + x.txt + '</span></div>';
    }).join('');
    var otaz = r.otazky.map(function (o) { return '<li>' + o + '</li>'; }).join('');
    return '<div class="pz-gtk">' + radky +
      '<div class="g-otazky"><span class="g-k">Na co se zeptat</span>' +
        '<ol class="g-ol">' + otaz + '</ol></div>' +
      '<p class="g-foot">Obecné informace, ne právní rada ke konkrétní parcele. Vždy ověřte na úřadě a v katastru.</p>' +
      '</div>';
  }

  root.PK_RADCE = { rady: rady, html: html, htmlSvetla: htmlSvetla };
}(typeof window !== 'undefined' ? window : globalThis));
