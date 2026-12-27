/* KOLIK DESIGNŮ MÁ WEB? NÁSTROJ, KTERÝ TO SPOČÍTÁ.
   ==================================================================
   Majitel to říká pořád dokola: „porad je na webu nekolik disignu
   naraz". Dosud se to dalo jen tvrdit — tahle měřilka to spočítá.
   Projde hlavní stránky v telefonu i na stole, a u každého prvku,
   který vypadá jako KARTA, TLAČÍTKO nebo NADPIS, si zapíše tvar:
   zaoblení, rámeček, plochu, stín, výšku, velikost a řez písma.
   Pak hodnoty setřídí: čím víc různých tvarů jedné věci, tím víc
   designů na webu je. Vypíše každou podobu s počtem a s tím, kde
   stojí, aby bylo co opravovat — ne jen co vytknout.

   Spuštění:  node scripts/jednota-designu.mjs
              node scripts/jednota-designu.mjs --sirka 1280
   Potřebuje běžící server: PW_CHROMIUM a statický server na PK_PORT
   pouští tenhle skript sám.
   ================================================================== */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { PORT, BASE } from './port-zkousky.mjs';

const KOREN = new URL('..', import.meta.url).pathname;
const SIRKA = Number((process.argv.find((a) => a.startsWith('--sirka=')) || '').split('=')[1]) || 390;

/* Stránky, na kterých se web ukazuje nejčastěji. Stránka pozemku se
   dohledá, protože její adresa se mění s daty. */
const STRANKY = ['index.html', 'mapa.html', 'ceny-pozemku.html', 'ucet.html', 'zpravy.html',
  'hlidani.html', 'pridat.html', 'ulozene.html', 'kontakt.html', 'data.html',
  'pozemky-podle-okresu.html', 'nove-pozemky.html'];

const TYPY = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.xml': 'application/xml' };

function server() {
  return createServer(async (req, res) => {
    let cesta = decodeURIComponent((req.url || '/').split('?')[0]);
    if (cesta.endsWith('/')) cesta += 'index.html';
    let soubor = join(KOREN, normalize(cesta).replace(/^(\.\.[/\\])+/, ''));
    if (!existsSync(soubor) && existsSync(soubor + '.html')) soubor += '.html';
    try {
      const telo = await readFile(soubor);
      res.writeHead(200, { 'content-type': TYPY[extname(soubor)] || 'application/octet-stream' });
      res.end(telo);
    } catch { res.writeHead(404); res.end('nenalezeno'); }
  }).listen(PORT);
}

/* Co se v prohlížeči měří. Běží uvnitř stránky. */
const MERENI = () => {
  const vysledek = { karty: [], tlacitka: [], nadpisy: [], plochy: [] };
  const viditelny = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 8 && r.height > 8 && getComputedStyle(el).visibility !== 'hidden';
  };
  const kde = (el) => {
    const t = (el.className || '').toString().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (t ? '.' + t : '');
  };
  for (const el of document.querySelectorAll('body *')) {
    if (!viditelny(el)) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const zaobleni = s.borderRadius;
    const ramecek = s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor;
    const maRamecek = parseFloat(s.borderTopWidth) > 0;
    const maStin = s.boxShadow && s.boxShadow !== 'none';
    const plocha = s.backgroundColor;
    const jeKarta = (maRamecek || maStin || (plocha !== 'rgba(0, 0, 0, 0)' && plocha !== 'transparent'))
      && parseFloat(zaobleni) >= 4 && r.width >= 120 && r.height >= 48;
    if (jeKarta) {
      vysledek.karty.push({ tvar: [zaobleni, maRamecek ? ramecek : 'bez rámečku',
        plocha, maStin ? s.boxShadow.slice(0, 48) : 'bez stínu'].join(' | '), kde: kde(el) });
    }
    const jeTlacitko = el.tagName === 'BUTTON'
      || (el.tagName === 'A' && /btn|tlacitko|button/.test((el.className || '').toString()))
      || el.getAttribute('role') === 'button';
    if (jeTlacitko) {
      vysledek.tlacitka.push({ tvar: [Math.round(r.height) + 'px vysoké', zaobleni,
        s.fontSize + '/' + s.fontWeight, plocha, maRamecek ? ramecek : 'bez rámečku'].join(' | '),
        kde: kde(el) });
    }
    if (/^H[1-4]$/.test(el.tagName)) {
      vysledek.nadpisy.push({ tvar: [el.tagName, s.fontSize, s.fontWeight, s.letterSpacing,
        s.color].join(' | '), kde: kde(el) });
    }
    if (plocha !== 'rgba(0, 0, 0, 0)' && plocha !== 'transparent' && r.width > 240 && r.height > 80) {
      vysledek.plochy.push({ tvar: plocha, kde: kde(el) });
    }
  }
  return vysledek;
};

const srv = server();
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: SIRKA, height: 900 }, deviceScaleFactor: 1 });
const sber = { karty: new Map(), tlacitka: new Map(), nadpisy: new Map(), plochy: new Map() };
const pridej = (mapa, zaznam, stranka) => {
  const z = mapa.get(zaznam.tvar) || { pocet: 0, kde: new Set(), stranky: new Set() };
  z.pocet++; z.kde.add(zaznam.kde); z.stranky.add(stranka);
  mapa.set(zaznam.tvar, z);
};

const seznam = STRANKY.filter((f) => existsSync(join(KOREN, f)));
for (const f of seznam) {
  await page.goto(`${BASE}/${f}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const v = await page.evaluate(MERENI);
  for (const klic of Object.keys(sber)) for (const z of v[klic]) pridej(sber[klic], z, f);
}
await browser.close();
srv.close();

const NAZVY = { karty: 'KARTY A PANELY', tlacitka: 'TLAČÍTKA', nadpisy: 'NADPISY', plochy: 'VELKÉ PLOCHY' };
console.log(`\nJEDNOTA DESIGNU — ${seznam.length} stránek, šířka ${SIRKA} px\n`);
let celkem = 0;
for (const klic of ['karty', 'tlacitka', 'nadpisy', 'plochy']) {
  const radky = [...sber[klic].entries()].sort((a, b) => b[1].pocet - a[1].pocet);
  celkem += radky.length;
  console.log(`${NAZVY[klic]}: ${radky.length} různých podob (${radky.reduce((s, r) => s + r[1].pocet, 0)} prvků)`);
  for (const [tvar, z] of radky.slice(0, 12)) {
    console.log(`  ${String(z.pocet).padStart(4)}×  ${tvar}`);
    console.log(`        ${[...z.kde].slice(0, 4).join(', ')} — ${[...z.stranky].slice(0, 3).join(', ')}`);
  }
  if (radky.length > 12) console.log(`  …a dalších ${radky.length - 12} podob`);
  console.log('');
}
console.log(`Celkem ${celkem} různých podob. Čím míň, tím jednotnější web.\n`);
