# Co jsi zadal a co z toho je hotové

Seznam, o který jsi psal 25. 12.: *„udělej si seznam toho, co jsme ti
napsali, a postupně plň, skáčeš z jednoho na druhé."* Jedna věc
najednou, odshora dolů. Co je hotové, zůstává v seznamu i s datem —
ať je vidět, co se kdy udělalo, a ať se to nedělá podruhé.

Kdo to čte: ty. Proto tu nejsou jména souborů ani kód, ale to, co je
na webu vidět.

## Teď se dělá

| # | Zadání | Stav |
|---|--------|------|
| 20 | **Tlačítka a části webu bez smyslu a směru** | dělá se: projel jsem 13 stránek robotem, který zmáčkne každé tlačítko a změří, jestli se po něm něco stalo — mrtvé tlačítko se nenašlo ani jedno. Co se našlo a opravilo: druhé tlačítko (rámeček s podtrženým nápisem, nižší než hlavní) má teď tutéž výšku i sazbu; adresa dat na stránce Data byla v rámečku, který vypadal jako políčko, ale nešlo z něj nic vzít — je z ní odkaz s tlačítkem „Kopírovat". Dál: na stránce Přidat nemovitost se tentýž údaj jmenoval třikrát pod sebou („Co prodáváte" jako nadpis, „Co prodáváte" jako jmenovka pole a „Kategorie" v samotném ovladači); na stránce Moje data se oddíl jmenoval stejně jako jeho jediná karta („Přihlášení") a jako jediný neměl popis; na Kontaktu odškrtávala zelená fajfka tři cesty jinam, mezi nimi „Závadný inzerát", jako by to bylo v pořádku. A archivní stránky: 10 771 ukončených nabídek mělo nahoře pruh „Tato nabídka už není aktuální" a o dvě obrazovky níž v shrnutí „· Na prodej" — na jedné stránce dvě tvrzení, z nichž jedno je nepravdivé. A nejhorší nález: 946 starých adres slibovalo „Pozemek je dál v nabídce, jen pod správným jménem obce" a odkaz vedl na stránku, která vítá nápisem „Tato nabídka už není aktuální" — rozcestí posílalo do slepé uličky. A z téhož soudku: archiv nabízí „Podobné pozemky ve stejném okrese" jako jedinou cestu dál — jenže seznam se skládal jednou a pak kameněl, takže ze 23 412 odkazů jich 16 263 vedlo na další archiv a na 3 736 stránkách byly mrtvé všechny tři. Dalších 4 007 archivů seznam nemělo vůbec. Teď má cestu ven všech 10 771 a všechny vedou na živou nabídku. Největší nález téhle třídy: na telefonu odkaz „Otevřít na mapě" mapu neotevřel — pohled se vybíral jen z paměti návštěvy, adresy si nikdo nevšímal. Týkalo se to každého odkazu s `#mapa`: 77 okresů ×2, 14 krajů ×2, rádci, archivy, 404 i nabídka. |
| 21 | **Víc si hrát s prostorem, barvami a umístěním** | dělá se: porovnání uložených pozemků je na telefonu karta místo tabulky, která ze tří čtvrtin ležela mimo okno; prázdné porovnání je deska s ikonou jako prázdné stavy v účtu; čísla o webu na stránce pro realitky jsou dlaždice, ne holý text. Dál: prázdné stavy v účtu na monitoru ležely jako dvě skoro prázdné desky 290 px vysoké a 720 široké — od 700 px se skládají do řádku (ikona vlevo, text vedle ní) a jsou o třetinu nižší; a rádcovský rozcestník je devět karet místo holého seznamu s vlasovkami. A nejmenší detail, který se dal sjednotit: značka u odrážky. Pro touž roli byl na webu pět receptů — tečka 6×6 ve světlé zeleni, tečka 6×6 ve značkové, tečka 7×7 a dvě různé pomlčky. Teď jedna tečka. Pak celoplošné měření jednotnosti: 26 stránek, 180 nadpisů. Pro touž velikost byla na webu tři různá prostrkání (H1 28 px se sázel třemi způsoby), 18 receptů nadpisu se srovnalo na 9 — a to jsou už jen velikosti, ne spory. Inline odkaz měl tři různé zeleně, teď jednu. Hlídá to nová zkouška test-prostrkani. |

## Čeká ve frontě

| # | Zadání | Pozn. |
|---|--------|-------|
| 15 | Kompozice celého webu do poslední tečky | průběžně, s každou stránkou |

*(Víc ve frontě není — jakmile napíšeš další, přibude sem.)*

## Hotové

| # | Zadání | Hotovo |
|---|--------|--------|
| 18 | **Neviditelné části webu zviditelnit** | ✓ 26. 12. — hlavní nález („a 23 dalších" bez cesty dál) opraven dřív; stavy po klepnutí na přihlášených stránkách prošly bez nálezu, hledal jsem je robotem, který zmáčkne každé tlačítko a porovná otisk stránky před a po. |
| 19 | **Mapa — druhé kolo (po tvojí stížnosti)** | ✓ 26. 12. — při pohledu na celou republiku mají tečky jeden tlumený tón místo čtyř barev (byla z toho kaše) a nad mapou stojí titulek s živým počtem. Po klepnutí na kraj se mapa na kraj opravdu přiblíží (dřív zůstala stát a Praha byla tečka uprostřed), vybraný kraj je zelený místo modrého, pod odznakem s počtem se už nekreslí jeho tečky (v Praze jich bylo 654 pod 13 odznaky) a zmizel odznak filtru „Praha ×", který sliboval filtr, co ve výpisu neplatil. Tlačítka mapy jsou na telefonu dole u palce. |
| 1 | Pryč s tmavým pásem „Proč Parcelka" | ✓ |
| 2 | Lišta stránkování podle předlohy | ✓ |
| 3 | Rádce sedí k typu nemovitosti | ✓ |
| 4 | Jedna bílá plocha na celém webu | ✓ |
| 5 | Oko u hesla ukazuje, co je zapnuté | ✓ |
| 6 | Grafický upgrade profilu a oznámení | ✓ |
| 7 | Zaplnit prázdné plochy webu | ✓ |
| 8 | Mapa graficky a přechod na ni | ✓ |
| 9 | „km od vás" jen tam, kde to dává smysl | ✓ |
| 10 | Cenovky na mapě podle předlohy | ✓ |
| 11 | Boční menu — ať nepůsobí navíc | ✓ |
| 12 | Účet (Zprávy, Hlídání, Profil) do stylu inzerátu | ✓ |
| 13 | Celý web do jazyka karty nabídky | ✓ |
| 14 | Jedna plocha bez švů mezi oddíly | ✓ |
| 16 | Designový průchod webu | ✓ |
| 17 | Horní lišta — tvarovanější, pevnější, hezčí | ✓ 25. 12. — lišta je deska s hranou a stínem, odkazy jsou pilulky, vybraný je na zelené ploše; na telefonu se po odrolování účet zúží na ikonu, aby se vešla lupa |
| 19 | Mapa podle předlohy | ✓ 25. 12. — mapa má na telefonu celou obrazovku, kraje jsou světlé odznaky s číslem, tečky při oddálení tišší, cenovky dřív; mapa u pozemku má přepínač podkladu na mapě a „Zvětšit mapu" s nápisem |
| — | Výkon: první nabídka je vidět za 0,8 s místo 1,4 | ✓ |
| — | Web mluví jedním hlasem (vykání, jeden název, chyba říká co dál) | ✓ |
| — | Otázka před smazáním říká, o kolik položek jde | ✓ |

## Co jsi napsal 26. 12. večer (a jak to stojí)

| # | Zadání (tvými slovy) | Stav |
|---|----------------------|------|
| 22 | „Tyto dvě políčka úplně smaž" — **Porovnat (N)** a **Stáhnout výběr** | ✓ obě pryč i s vrstvou pro stahování |
| 23 | „Když kliknu na Uložené, vidím tohle hovno a ne normální inzeráty" | ✓ panel „Odešlo z nabídky" je teď POD výpisem, živé uložené jsou hned vidět |
| 24 | „Koukni, jak je tam vše přes sebe" (ovládání mapy) | ✓ tři plovoucí tlačítka jsou jedna lišta u spodní hrany mapy; zámek i vysvětlivka Leafletu se nad ni posunuly |
| 25 | „Když rozkliknu mapu, nic jiného než mapa tam nemá být" | ✓ v pohledu na mapu zmizelo hledání, „Nabídky v okolí" i otvírač filtrů; mapa má 792 px z 932 místo 720 |
| 26 | „Chci, aby mapa vypadala takto" (předloha s cenovkami) | ✓ z části — cenovky se ukazují od přiblížení 11 místo 13 |
| 27 | „Pořád jsi nesjednotil design, je tam několik designů naráz“ | ✓ tlačítka: 26 receptů srazáno na čtyři (běžná 44 px 16/700, drobná 36 px 14/700, volba, pilulka na kartě), hlídá test-soustava-ovladacu — pokračuju poli a kartami |
| 28 | „Koukni, jak se vše překrývá, má se mi zobrazit jen to, na co kliknu" (filtry) | ✓ otevřené filtry zabírají na telefonu celou obrazovku pod hlavičkou, nic neprosvítá |
| 29 | „Proč jsi to změnil na text místo inzerátů, mají tam být inzeráty" (uložené) | ✓ uložené kreslí TÁŽ karta jako výpis — náhled, odznak, cena, Kč/m² |
| 30 | „Naše ikonky mi připadají moc laciné…“ | ✓ sedm ikon překresleno, aby držely i v 16 px (výměra, druh, oplocení, příjezd, kladívko, šance, okolí) |
| 31 | „Web má být čitelnější, hlavně na mapě zapracuj a věnuj se jí nejvíc" | — dělám: zatím ztišené shluky, když svítí ceny, a jedna lišta místo tří tlačítek |
| 32 | „Proč nejde jezdit na obě strany" (fotky na detailu pozemku) | ✓ galerie se cyklí, obě šipky jsou vidět pořád |
| 33 | „Víc si hraj s designem těch webů, najdi si prompt a předělej podle toho web" | — dělám |
| 34 | „Zbavíme se zbytečných věcí a necháme tam jen ty důleżité“ | — dělám: pryč je mrtvý vývoz (378 řádků v main.js, js/vyvoz.js, který už v repozitáři není, a dvě zkoušky) |
| 35 | „Víc si hraj s tou mapou, za mě to není hotové" | — dělám |
| 36 | „Ještě tě poprosím o předělání tohoto panelu" (boční menu) | ✓ |
| 37 | „Dáme pryč ty tvary a necháme tam jen barvy — zelená, oranžová, červená — a najdi lepší místo pro to" (legenda mapy) | ✓ |
| 38 | „Když mám zapnuté řazení, nejde vidět, že je zapnuté" | ✓ |
| 39 | „Pohraj si líp s tím rušením filtru" | — v řadě |
| 40 | „Zapracuj na přidávání inzerátů a kontrolách" | — v řadě |
| 41 | „Víc si hraj s těmi kompozicemi" | — v řadě |
| 42 | „Když člověk klikne na Uložené / Skryté, měly by se mu zobrazit přímo ty inzeráty, ne někde náhodně, kde byl předtím" | ✓ |
| 43 | „Ukazují se mi i inzeráty, co vypršely, ve skrytých a uložených — a nejdou zrušit, takže by se neměly zobrazovat" | ✓ |
| 44 | „S tou mapou si víc hraj, teď je to fakt špatné — ty shluky, ta průhlednost, jak jsou malé. Převezmi to z velkých zahraničních stránek" | ✓ |
| 45 | „Co byste měli vědět" ke každému inzerátu zvlášť — a hezké a čitelné, ne přehlcené malými písmeny | ✓ |
| 46 | „A ten graf udělat přehlednější" (vývoj ceny v okolí na detailu) | ✓ |
| 47 | „Celkově by to chtělo udělat větší text v inzerátech, a tučný a více stručný" | ✓ |
| 48 | „Zpět na nabídky" má pokrývat celý horní řádek — velké tlačítko, a udělat ho tak po celém webu | ✓ |
| 49 | Když přidám poznámku, má být jasně vidět a bít do očí — ne schovaná dole | ✓ |
| 50 | „Celou stránku hezky zaoblit, víc spojit a udělat živější" | — v řadě |
| 51 | „Z funkce Procházet po jednom by sis měl hodně pohrát a dát jí jiný level" | — v řadě |
| 52 | „To zelené Uloženo působí hnusně, dej tam jinou barvu" | ✓ |
| 53 | Horní ovládání výpisu (hledání, Seznam/Mapa, Okolí, Po jednom, Uložené, Skryté, Řazení) působí neprofesionálně — chce to změnu (vizuál, NE přeskládání) | ✓ |
| 54 | Chybí animace — třeba přidání do oblíbených v inzerátech; projít celý web a doplnit je všude, kde chybí | ✓ |
| 55 | Rozbor A1: nabídky na mapě ve špatném městě nebo okrese (13 doložených) — geokódování z adresy | — v řadě |
| 56 | Rozbor A2: cena za m² se tváří jako kupní cena (4 doložené) | — v řadě |
| 57 | Rozbor A3: družstevní byty dostávají „Výhodná cena" (22 z 30) | — v řadě |
| 58 | Rozbor A4: adresy pro Google vedou na přesměrování (.html proti cleanUrls) | — v řadě |
| 59 | Rozbor A5: výpadek jednoho skriptu schová všechny nabídky (6 z 27) | — v řadě |
| 60 | Rozbor B1: graf vývoje ceny ukazuje jiný druh nemovitosti (2 671 z 3 301) | ✓ řada se hledá podle skupiny nabídky; byty dostaly 30 vlastních řad, kde řada není, nekreslí se nic |
| 61 | Rozbor B2: byty a domy web popisuje jako pozemky | ✓ z části — karta, tipy i detail mluví o bytech, domech a garážích (jedno místo: PK_CENY.slovoNabidky) |
| 62 | Rozbor B3: ochrana Vercelu možná blokuje i běžné návštěvníky (k ověření majitelem) | — v řadě |
| 63 | Rozbor B4: projekt tvrdí GitHub Pages, web běží na Vercelu | — v řadě |
| 64 | Rozbor B5: chybí bezpečnostní hlavičky (vercel.json) | — v řadě |
| 65 | Rozbor B6: interní soubory (docs, scripts, CLAUDE.md) jsou veřejně na webu | — v řadě |
| 66 | Rozbor B7: Státní pozemkový úřad mylně označený „nedostupný" místo „teď nenabízí" | — v řadě |
| 67 | Rozbor C1–C9: drobnosti (cache, komentáře v HTML, VERZÁLKY v názvech obcí a další) | — v řadě |
| 68 | „Porovnat (3)" a „Stáhnout výběr" úplně smazat | hotovo 27. 12. |
| 69 | Klik na Uložené/Skryté ukáže rovnou inzeráty, ne hlášku | hotovo 27. 12. |
| 70 | Požádat o další přístupy na weby s designem a grafy | hotovo 27. 12. — přibylo 9 adres (Zillow, Redfin, Rightmove, Idealista, Funda, ImmoScout, Mapbox, Leaflet, MapLibre) |
| 71 | Požádat o další mechanické nástroje | hotovo 27. 12. — svgo (čištění ikon) a vlastní měřilka jednoty designu |
| 72 | Zkontrolovat, že celý web má JEDEN design (grafika, kompozice) | v řadě — měřilka zavedena, 51 → 47 podob |

## Co nově hlídá robot, aby se to nevrátilo

- **Nadpis nesmí mít dvě značky naráz.** Tvoje pravidlo „ikona, nebo
  vlasovka, nebo číslo" hlídal do 26. 12. jen komentář v kódu — a
  přesně proto se stalo, že třináct rádcovských stránek mělo nad
  každým oddílem vlasovku i číslo zároveň a dva měsíce si toho nikdo
  nevšiml. Teď to měří zkouška na 134 nadpisech ve 23 stránkách a
  web se bez ní nenasadí.

## Měřilka jednoty designu (27. 12.)

`node scripts/jednota-designu.mjs` projde hlavní stránky v prohlížeči
a spočítá, kolik RŮZNÝCH podob má na webu karta, tlačítko, nadpis
a velká plocha. Dokud jich jsou desítky, web vypadá jako několik
návrhů slepených dohromady — přesně to, co píšeš. První měření:
51 podob. Po prvním sjednocení 47.

Co se tím našlo a spravilo:
- **tři různé obrysy na tlačítku** (zelený 0,65, zelený 0,70,
  neutrální 0,55) — teď jeden,
- **„Zpět na nabídky" ve dvou velikostech** (52 px na jedné stránce,
  44 px s menším písmem na druhé) — teď všude velké přes celý řádek,
  nad nadpisem,
- **srdíčko a křížek na fotce různě vysoké** (38 a 32 px) — srovnáno,
- **tlačítko menu s výchozím písmem prohlížeče** (Arial 13,33 px) —
  dostalo písmo webu,
- **nadpis v bočním sloupci menší než běžný text** (14 px) — 16 px.

## Hotovo 27. prosince

- **Mapa je bílá, čistá a bez koleček.** Tohle se za jeden den
  přepsalo třikrát, pokaždé podle toho, co přišlo:
  1. tmavá kolečka s počtem → *„ty číslice nad tím tam nechci, je to
     hnus"* → pilulky se jménem kraje;
  2. pilulky se na telefonu překrývaly do hromady (čtrnáct jich
     potřebuje přes 37 000 px² z 78 000, které republika na displeji
     390 px zabírá) → *„nechci tam nápisy krajů, má to být čisté"* →
     přehled bez jakéhokoli odznaku;
  3. *„nechci to zelené, ať je to normálně bílé a nejsou tam žádné
     počty, nechci tam ty kruhy"* → bílé plochy krajů s tenkou šedou
     hranicí, zelená sytost podle počtu nabídek zrušena, odznaky
     shluků zrušeny i v přiblížení.

  Jak mapa vypadá teď: **přehled republiky** nemá podkladové dlaždice
  (OpenStreetMap si při tom přiblížení sám vypisuje „Ústecký kraj",
  „Liberecký kraj" a k tomu Lipsko, Vídeň a Bratislavu), je to plochá
  kresba — tvar země, hranice krajů, tečky nabídek. Republika sedí
  v rámci na pixel (zoomSnap 0). Praha má neviditelný terč 44 px,
  jinak by na telefonu nešla vybrat. **Po výběru kraje** se dlaždice
  vrátí a místo koleček s počty svítí **cenovky** — štítek s cenou
  podle předlohy, jejich šířka se měří přes plátno, aby se
  nepřekrývaly. Puls u dražeb končících do 14 dní svítí až po výběru
  kraje (nebo když si člověk zapne filtr „blížící se termín").
  Zkoušky: `test-shluky` přejmenovaný na `test-cenovky`, `test-mapa`
  přepsaný z odznaků na plochy krajů.
- **Procházení po jednom dostalo to, podle čeho se rozhoduje.**
  Karta nesla jen druh, místo, cenu a Kč/m² — odznaky „Dražba za
  1 měs.", „−46 % proti okolí", „Zlevněno o 10 %", „podíl" zůstávaly
  ve výpisu, ačkoli právě tady se rozhoduje nejrychleji, jedním
  mávnutím prstu. Teď je nese i tahle karta, týmiž slovy i barvami
  jako výpis. A z rohu snímku vede odkaz **Otevřít inzerát** do nového
  listu: dosud odsud nevedla žádná cesta — kdo narazil na pozemek,
  který ho zaujal, musel ho uložit, dojet dávku, najít ho mezi
  uloženými a teprve odtamtud otevřít.
- **Stránka nabídky, která nemá svou vlastní stránku, už nemá v
  nadpisu obec.** Nad dražbou bytu v Mostě stálo „tř. Budovatelů",
  ačkoli karta, ze které se kleplo, nese „Dražba bytu · 76 m²". Teď
  skládá nadpis touž cestou jako karta; obec se přesunula o řádek níž.
- **Oba žebříčky cen na stránce „Kolik stojí pozemek" vypadají
  stejně.** U druhů pozemku bylo číslo s jednotkou, pásek a rozpětí;
  u krajů holé „39" a „33–50" bez jednotky i bez pásku. Teď mají
  kraje totéž, a úvodní věta říká, co je z pásků vidět: mezi
  nejlevnějším a nejdražším krajem je rozdíl 1,4×, vedle 96× mezi
  stavební parcelou a lesem je to málo.
- **Skrytá karta odejde, nezmizí.** Mezi deseti kartami nebylo
  poznat, která z výpisu vypadla. Teď se scvrkne a vyblédne (0,2 s)
  a teprve pak se výpis překreslí; totéž při odebrání z uložených.
- **Mapa se už neotevírá sama.** Jakmile sis ji jednou otevřel,
  vracela se při každém načtení úvodu — i po šipce zpět.
- **Položka v nabídce** se jmenuje „Nabídky" a vede na výpis, ne
  na mapu („proč mám v menu hledat na mapě, když mapa není dávno
  hlavní").
- **Plachta „Řazení" se vysouvá** místo bliknutí: 16 px zdola za
  0,2 s s dojezdem.
- **Karty se při vykreslení nadechnou** (prvních osm, 10 px zdola,
  po 30 ms za sebou).
- **Štítky v kartě jsou čitelné**: 14/700 místo 13/600, „podíl"
  a „úřední cena" z nejsvětlejší šedi do tmavší.
- **Mezera mezi nabídkami** 28 → 40 px, ať se seznam neslije.
- **Zaoblení o stupeň výš** na celém webu: 6→8, 10→12, 14→18 px.
- **Tabulka osmi zdrojů** s počty je ze úvodu pryč, na stránce
  „Odkud data bereme" (data.html) zůstala celá.
- **Počty u krajů jsou pryč** a rozcestník se tím zkrátil ze 748
  na 396 px („tyhle počítadla dej pryč z celého webu").
- **Díra po grafu** na stránkách domů a bytů: 384 px prázdna hned
  pod „Co byste měli vědět" („a tohle ti připadá normální?").
  Příčina byla dvojí — rezerva výšky platila i tam, kde graf není,
  a generátor historie cen neuměl jiné nemovitosti než pozemky.
  Byty teď graf vývoje ceny dostaly (30 nových řad).

## Pravidla, která z tvých zpráv platí pořád

- **Nepředělávat, co jsi už schválil nebo sám vrátil zpátky.**
- **Do menu se nic nepřidává.**
- **Ikona, nebo vlasovka, nebo číslo — nikdy dvě naráz** u jednoho nadpisu.
- Když pošleš předlohu, jede se podle ní.
- Jméno „Parcelka" se schovává jako poslední.
- Hlavička výpisu na úvodní straně se nepřeskládává.
- Žádné verzálky.
