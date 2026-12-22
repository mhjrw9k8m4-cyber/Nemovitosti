/* KDYŽ ÚŘEDNÍ CENA V DATECH ZROVNA NENÍ
   ==================================================================
   Osm zkoušek si před vlastním měřením ověřuje, že v datech VŮBEC JSOU
   nabídky s úředně stanovenou cenou podle § 12 zákona o SPÚ — jinak by
   kontroly pod nimi hlídaly prázdno a zeleň by nic neznamenala. Je to
   správná opatrnost, jen postavená na špatné otázce.

   Naměřeno 22. 12. 2026: všech osm zčervenalo naráz, a žádný web nebyl
   rozbitý. Státní pozemkový úřad vyhlašuje PRODEJNÍ KAMPANĚ a mezi nimi
   neprodává nic; robot to v běhu napsal sám:

     „SPÚ: z 3 běžících kampaní není prodejní ani jedna (nejbližší začíná
      2027-03-12) — není to vada čtečky, prodávat zrovna není co."

   Zkouška, která za takového stavu křičí, měří svět, ne pravidlo — a kdo
   si na červenou barvu bez příčiny zvykne, přehlédne i tu s příčinou.

   JENŽE MLČET SE TAKY NESMÍ. „Nabídky nejsou" se nedá brát na slovo: přesně
   tak by vypadala i rozbitá čtečka. Proto se ptáme na obojí najednou:
     · vzorek je dost velký  → měří se na něm, jako dosud; NEBO
     · vzorek je PRÁZDNÝ (ne skoro prázdný) a zdroj sám hlásí, že nic
       nenabízí — robot zapisuje počty zdrojů po dnech do
       data/zdroje-historie.json a SPÚ v posledním dni chybí.
   Když zdroj nabídky hlásí a v datech nejsou, je to vada a zkouška
   zčervená jako dřív.
   ================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Kolik nabídek SPÚ zapsal robot naposledy. −1 = soubor se nedal přečíst. */
export function spuPosledniPocet() {
  try {
    const h = JSON.parse(fs.readFileSync(path.join(KOREN, 'data', 'zdroje-historie.json'), 'utf8'));
    const dny = Object.keys(h.dny || {}).sort();
    if (!dny.length) return -1;
    const posledni = h.dny[dny[dny.length - 1]] || {};
    const v = posledni['SPÚ'];
    if (v == null) return 0;
    if (typeof v === 'number') return v;
    return typeof v.p === 'number' ? v.p : 0;
  } catch (e) {
    return -1;
  }
}

/** Měří se na vzorku, nebo je jeho nepřítomnost doložená zdrojem? */
export function vzorekStaci(kolik, aspon) {
  if (kolik >= aspon) return true;
  return kolik === 0 && spuPosledniPocet() === 0;
}

/** Věta do popisu kontroly, ať je v logu vidět, co se právě měřilo. */
export function procNeni(kolik, aspon) {
  if (kolik >= aspon) return '';
  if (kolik === 0 && spuPosledniPocet() === 0) {
    return ' — SPÚ zrovna žádnou prodejní kampaň neběží, takže se měří jen připravenost pravidla';
  }
  return ` — zdroj hlásí ${spuPosledniPocet()} nabídek SPÚ, ale v datech jich s úřední cenou je ${kolik}`;
}
