/* ADRESA V MAPĚ WEBU — JEDNO MÍSTO PRO CELÝ PROJEKT.
   ------------------------------------------------------------------
   Web běží na Vercelu s `cleanUrls: true`, takže stránka `kontakt.html`
   se podává na adrese `/kontakt` a `/kontakt.html` na ni jen
   přesměruje. Do mapy webu (sitemap.xml), do `<link rel="canonical">`
   a do `og:url` proto patří adresa BEZ koncovky — jinak vyhledávač
   dostane na každou stránku dvě adresy a jednu z nich zahodí jako
   přesměrování (bod A4 z rozboru webu, 26. 12. 2026).
   Kontroly se ale na mapu webu ptají jménem souboru, a takových míst
   je v projektu víc. Tenhle modul je pro ně: `bezKoncovky` převede
   jméno souboru na adresu a `vMapeWebu` odpoví, jestli ji mapa zná.
   Porovnává se až po `<`, aby `/les` nesedlo na `/lesni-pozemky`. */

/** `kontakt.html` → `kontakt`, `index.html` → `` (kořen webu). */
export function bezKoncovky(soubor) {
  return String(soubor || '')
    .replace(/(^|\/)index\.html$/, '$1')
    .replace(/\.html$/, '');
}

/** Zná mapa webu tuhle stránku? Jméno souboru i holá adresa projdou. */
export function vMapeWebu(mapa, soubor) {
  return String(mapa || '').indexOf('/' + bezKoncovky(soubor) + '<') >= 0;
}

/* A OPAČNĚ: Z ADRESY ZPÁTKY NA SOUBOR.
   Kontroly porovnávají, co je v mapě webu, s tím, co leží na disku
   a kam vedou odkazy — a to jsou jména souborů. Adresa `/kontakt`
   se podává ze souboru `kontakt.html`, kořen z `index.html`.
   Bez tohohle převodu hlásily kontroly po přechodu na čisté adresy
   (bod A4) každou stránku jako „chybí v mapě webu". */
export function naSoubor(adresa) {
  const a = String(adresa || '').replace(/^\//, '');
  if (!a) return 'index.html';
  if (a.endsWith('/')) return a + 'index.html';
  if (a.endsWith('.html')) return a;
  return a + '.html';
}
