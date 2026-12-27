// The pages in examples/, opened and played in every engine.
//   node test/examples.cjs [iphone,pixel]
const { devices, phone, wait, say, done, up, patience } = require('./lib.cjs');
const only = devices(process.argv[2]);

const tests = {
  'one-line.html': async (p, as) => {
    await p.click('flick-video >> .big');
    await wait(1500);
    return p.evaluate(() => document.querySelector('flick-video').currentTime > 0.5);
  },
  'moments.html': async (p, as) => {
    await p.click('.link');
    await wait(2500);
    return p.evaluate(() => {
      const v = document.querySelector('flick-video');
      return v.state === 'play' && v.currentTime > 9 && document.querySelector('#now').textContent === 'Now: halfway';
    });
  },
  'swipe.html': async (p, as) => {
    await p.click('flick-video >> .big');
    await wait(800);
    await p.evaluate(() => document.querySelector('main').scrollBy({ left: innerWidth }));
    await p.waitForFunction(
      () => {
        const [a, b] = document.querySelectorAll('flick-video');
        return a.state === 'rest' && b.state === 'play' && b.currentTime > 0.5;
      },
      null,
      { timeout: 2500 * patience },
    );
    return true;
  },
};
(async () => {
  const { port } = await up();
  await Promise.all(
    only.map(async as => {
      for (const [page, test] of Object.entries(tests)) {
        const d = await phone(as);
        try {
          await d.p.goto(`http://127.0.0.1:${port}/examples/${page}`);
          await wait(1500);
          const ok = await test(d.p, as);
          say(as, ok && !d.wrong.length, `examples/${page}`, d.wrong);
        } catch (e) {
          say(as, false, `examples/${page}`, String(e).slice(0, 300));
        } finally {
          await d.close();
        }
      }
    }),
  );
  done();
})();
