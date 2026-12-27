// Does a page play? node test/plays.cjs ADDRESS... [--engines webkit,chromium]
// Opens every address as somebody would, taps the first player, and tells after how long the film moved, whether a
// jump works, and what the browser complained about.
const pw = require(process.env.PLAYWRIGHT || 'playwright-core');
const { say, done, faults } = require('./lib.cjs');
const args = process.argv.slice(2),
  k = args.indexOf('--engines'),
  engines = (k < 0 ? 'webkit,chromium' : args.splice(k, 2)[1]).split(',');

(async () => {
  for (const engine of engines) {
    const b = await pw[engine].launch(engine === 'chromium' ? { args: ['--mute-audio'] } : {});
    await Promise.all(
      args.map(async at => {
        const c = await b.newContext({ viewport: { width: 402, height: 780 }, hasTouch: engine !== 'firefox' }),
          p = await c.newPage(),
          wrong = [];
        faults(p, wrong);
        await p.goto(at);
        await p.waitForSelector('flick-video');
        await p.waitForFunction(() => document.querySelector('flick-video').shadowRoot);
        await p.waitForTimeout(1200);
        const film = p.locator('flick-video').first(),
          now = () => film.evaluate(f => f.currentTime);
        const t = Date.now();
        await film.locator('.big').click();
        const moved = await p
          .waitForFunction(() => document.querySelector('flick-video').currentTime > 0.12, null, {
            timeout: 9000,
            polling: 20,
          })
          .then(
            () => Date.now() - t,
            () => null,
          );
        await p.waitForTimeout(700);
        const before = await now();
        await film.evaluate(f => f.play(f.duration * 0.6));
        await p.waitForTimeout(1500);
        const [after, seconds] = await film.evaluate(f => [f.currentTime, f.duration]);
        say(
          engine,
          moved !== null && after > seconds * 0.6 && !wrong.length,
          at.replace(/^https?:\/\/[^/]+/, '') || '/',
          {
            moved,
            before: +before.toFixed(2),
            after: +after.toFixed(2),
            seconds: +(+seconds).toFixed(2),
            ...(wrong.length ? { wrong: wrong.slice(0, 3) } : {}),
          },
        );
        await c.close();
      }),
    );
    await b.close();
  }
  done();
})();
