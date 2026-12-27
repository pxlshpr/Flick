// The demo page on a computer: arrows, keys, a click on one that stands beside: node test/demowide.cjs ADDRESS OUT_DIR
const { webkit, chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  { wait, say, done, darken, faults } = require('./lib.cjs'),
  at = process.argv[2],
  out = process.argv[3] || '/tmp/flick-demo-wide';
require('fs').mkdirSync(out, { recursive: true });
Promise.all(
  [
    ['mac', webkit, 1440, 900, 2],
    ['chrome', chromium, 1920, 1080, 1],
    ['small', chromium, 1024, 700, 1],
    ['lying', webkit, 844, 390, 3, true],
    ['pad', webkit, 820, 1180, 2, true],
  ].map(async ([as, kind, width, height, scale, touch = false]) => {
    const b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}),
      c = await b.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        hasTouch: touch,
        isMobile: touch,
      });
    await darken(c);
    const p = await c.newPage(),
      wrong = [];
    faults(p, wrong);
    await p.route('**/log', r => r.fulfill({ status: 200, body: 'ok' }));
    const shot = n => p.screenshot({ path: `${out}/${as}-${n}.png` }),
      until = async (f, arg, most = 9000) => {
        const t = Date.now();
        try {
          await p.waitForFunction(f, arg, { timeout: most, polling: 30 });
          return Date.now() - t;
        } catch {
          return null;
        }
      };
    const how = () =>
      p.evaluate(() => ({
        playing: els.map((v, i) => (v.state === 'play' ? i : -1)).filter(i => i >= 0),
        middle: els
          .map((v, i) => {
            const r = v.getBoundingClientRect();
            return [i, Math.abs(r.left + r.width / 2 - innerWidth / 2)];
          })
          .sort((a, b) => a[1] - b[1])[0],
        fits: document.documentElement.scrollHeight <= innerHeight,
        picture: (r => [Math.round(r.width), Math.round(r.height)])(
          els[0].shadowRoot.querySelector('.frame').getBoundingClientRect(),
        ),
      }));
    try {
      await p.goto(at);
      await p.waitForFunction(() => window.ready);
      await wait(1900);
      await shot('rest');
      const a = await how();
      say(
        as,
        a.middle[0] === 0 && a.middle[1] < 2 && a.fits && a.picture[1] > 120,
        'the first film stands in the middle, and it all fits',
        a,
      );
      if (!touch) {
        await p.keyboard.press(' ');
        const t = await until(() => els[0].state === 'play');
        say(as, t != null, 'space plays it', t);
        await wait(700);
        await shot('plays');
        await p.click('#on');
        await until(() => els[1].state === 'play');
        await wait(900);
        const c1 = await how();
        say(
          as,
          c1.playing.join() === '1' && c1.middle[0] === 1 && c1.middle[1] < 2,
          'the arrow brings the next one, and it plays',
          c1,
        );
        await p.keyboard.press('ArrowRight');
        await p.keyboard.press('ArrowRight');
        await until(() => els[3].state === 'play');
        await wait(1100);
        const d = await how(),
          e = await p.evaluate(() => document.querySelector('#on').disabled);
        say(
          as,
          d.playing.join() === '3' && d.middle[0] === 3 && e,
          'two keys in a row go two on, to the last one, and the arrow ends there',
          d,
        );
        await shot('last');
        const beside = await p.evaluate(() => {
          const r = els[2].shadowRoot.querySelector('.frame').getBoundingClientRect();
          return [r.left + r.width * 0.5, r.top + r.height * 0.5];
        });
        await p.mouse.click(...beside);
        await until(() => els[2].state === 'play');
        await wait(1000);
        const f = await how();
        say(
          as,
          f.playing.join() === '2' && f.middle[0] === 2 && f.middle[1] < 2,
          'a click on the one beside brings that one',
          f,
        );
        await shot('beside');
        await p.evaluate(() => {
          const s = els[2].shadowRoot.querySelector('.strip');
          s.focus();
        });
        const x = await p.evaluate(() => els[2].at);
        await p.keyboard.press('ArrowRight');
        await wait(400);
        const g = await how(),
          y = await p.evaluate(() => els[2].at);
        say(as, g.middle[0] === 2 && y > x + 0.5, 'on the strip the keys move the film, not the page', [x, y]);
      } else {
        await p.evaluate(() => els[0].play());
        await until(() => els[0].state === 'play');
        await wait(600);
        await shot('plays');
      }
      say(as, !wrong.length, 'nothing went wrong', wrong);
    } catch (e) {
      say(as, false, String(e).slice(0, 400), wrong);
    } finally {
      await b.close();
    }
  }),
).then(done);
