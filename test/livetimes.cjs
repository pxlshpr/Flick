// How quick a published demo page is from here, over the real internet: node test/livetimes.cjs ADDRESS
// [safari,chrome] [Mbit/s ms] (a slower line than this one, in Chrome's engine only)
const { webkit, chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  { wait, say, done } = require('./lib.cjs'),
  at = process.argv[2],
  who = (process.argv[3] || 'safari,chrome').split(','),
  rate = +process.argv[4] || 0,
  far = +process.argv[5] || 0;
Promise.all(
  who.map(async as => {
    const kind = as === 'safari' ? webkit : chromium,
      b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}),
      all = { opens: [], begins: [], jumps: [], filled: [] };
    try {
      for (const film of ['berry', 'sea', 'cafe', 'train']) {
        const c = await b.newContext({
            viewport: { width: 412, height: 915 },
            deviceScaleFactor: 2,
            isMobile: true,
            hasTouch: true,
          }),
          p = await c.newPage();
        if (rate) {
          const s = await c.newCDPSession(p);
          await s.send('Network.enable');
          await s.send('Network.emulateNetworkConditions', {
            offline: false,
            latency: far,
            downloadThroughput: rate * 125000,
            uploadThroughput: 125000,
          });
        }
        const t = Date.now(),
          n = ['berry', 'sea', 'cafe', 'train'].indexOf(film);
        await p.goto(`${at}?film=${film}&touches=off`);
        await p.waitForFunction(() => window.ready);
        await p.waitForFunction(
          n => {
            const i = els[n].shadowRoot.querySelector('.frame > img');
            return i && i.complete && i.naturalWidth;
          },
          n,
          { timeout: 20000 },
        );
        all.opens.push(Date.now() - t);
        await wait(rate ? 2500 : 1200);
        const go = (kind, to) =>
          p.evaluate(
            ([n, kind, to]) =>
              new Promise(r => {
                const v = els[n],
                  f = e => {
                    if (e.detail.what !== kind) return;
                    v.removeEventListener('flick-note', f);
                    r([Math.round(e.detail.took), !!e.detail.here]);
                  };
                v.addEventListener('flick-note', f);
                if (kind === 'began') v.play();
                else v.jump(to);
                setTimeout(() => r(null), 15000);
              }),
            [n, kind, to],
          );
        const long = await p.evaluate(n => els[n].seconds, n);
        all.begins.push(await go('began'));
        all.jumps.push(await go('jumped', long * 0.8));
        all.jumps.push(await go('jumped', long * 0.45));
        await wait(300);
        all.jumps.push(await go('jumped', 1.2));
        const u = Date.now();
        await p.waitForFunction(n => els[n].facts().here >= 1, n, { timeout: 60000 }).catch(() => {});
        all.filled.push(Date.now() - u);
        await c.close();
      }
      const show = x => (x ? x[0] + (x[1] ? '*' : '') : 'NEVER');
      say(
        as,
        all.begins.concat(all.jumps).every(Boolean),
        rate ? `on ${rate} Mbit/s, ${far} ms` : 'on the line as it is',
        JSON.stringify({
          'open to picture': all.opens,
          'tap to first picture': all.begins.map(show).join(' '),
          'jumps (* it was here)': all.jumps.map(show).join(' '),
          'then all here after': all.filled,
        }),
      );
    } catch (e) {
      say(as, false, String(e).slice(0, 400), JSON.stringify(all));
    } finally {
      await b.close();
    }
  }),
).then(done);
