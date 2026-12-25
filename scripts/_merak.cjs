/* MĚŘIČ KROKU SESTAVENÍ. Předsazuje si ho scripts/oprav.mjs přes
   `node -r`, takže běží v KAŽDÉM kroku sestavení a nic o něm nevědí.
   Při ukončení zapíše jeden řádek do souboru, jehož cestu dostal
   v OPRAV_MERENI: jméno skriptu a jeho ŠPIČKU paměti.

   PROČ ŠPIČKA, A NE SPOTŘEBA NA KONCI. 29. 11. 2026 padal robot
   update-data každých šest hodin na „Reached heap limit" a web
   osmnáct dní nedostal nová data. V logu po tom kroku zbylo
   „<--- Last few GCs --->" a nic, z čeho by se dalo předem poznat,
   že se krok blíží ke stropu haldy — paměť na konci běhu totiž
   o špičce neříká nic (sběrač ji mezitím uklidí). VmHWM z /proc je
   nejvyšší hodnota, jakou proces za celý běh dosáhl, a čte se až
   při ukončení, takže měření nic nestojí.

   Mimo Linux /proc/self/status není a měřič tiše mlčí: sestavení
   na tom nestojí, jen se neukáže špička. */
try {
  var soubor = process.env.OPRAV_MERENI;
  if (soubor) {
    process.on('exit', function () {
      try {
        var fs = require('node:fs');
        var st = fs.readFileSync('/proc/self/status', 'utf8');
        var m = st.match(/VmHWM:\s+(\d+) kB/);
        if (!m) return;
        var jmeno = require('node:path').basename(process.argv[1] || '?');
        fs.appendFileSync(soubor, jmeno + '\t' + m[1] + '\n');
      } catch (e) { /* měření nesmí shodit sestavení */ }
    });
  }
} catch (e) { /* ani tohle */ }
