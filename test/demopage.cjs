// The demo page while it is used, with pictures: node test/demopage.cjs ADDRESS OUT_DIR [iphone,pixel]. As it is in
// the repository it writes down how it went; packed for the internet it must write nothing, and ask nobody but its
// own address.
const { webkit, chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  { wait, say, done, darken, faults } = require('./lib.cjs');
const at = process.argv[2],
  out = process.argv[3] || '/tmp/flick-demo-look',
  only = (process.argv[4] || 'iphone,pixel').split(',');
const AS = { iphone: [webkit, 440, 956, 3], safari: [webkit, 402, 700, 3], pixel: [chromium, 412, 915, 2.6] };
require('fs').mkdirSync(out, { recursive: true });
Promise.all(
  only.map(async as => {
    const [kind, width, height, scale] = AS[as],
      b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}),
      c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
    await darken(c);
    const p = await c.newPage(),
      wrong = [];
    faults(p, wrong);
    const shot = n => p.screenshot({ path: `${out}/${as}-${n}.png` }),
      until = async (f, arg, most = 15000) => {
        const t = Date.now();
        try {
          await p.waitForFunction(f, arg, { timeout: most, polling: 30 });
          return Date.now() - t;
        } catch {
          return null;
        }
      };
    const spot = (i, q, n = 0) =>
        p.evaluate(
          ([i, q, n]) => {
            const r = els[i].shadowRoot.querySelectorAll(q)[n].getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, w: r.width };
          },
          [i, q, n],
        ),
      tap = async (i, q, n) => {
        const r = await spot(i, q, n);
        await p.touchscreen.tap(r.x, r.y);
      };
    const said = [];
    await p.route('**/log', r => {
      said.push(...JSON.parse(r.request().postData() || '[]'));
      r.fulfill({ status: 200, body: 'ok' });
    }); // what it would write down stays here
    const others = [];
    p.on('request', r => {
      const u = r.url();
      if (!u.startsWith(new URL(at).origin + '/') && !/^(blob|data):/.test(u)) others.push(u);
    });
    try {
      await p.goto(at);
      await p.waitForFunction(() => window.ready);
      await wait(420);
      await shot('0-coming');
      await wait(1500);
      await shot('1-rest');
      await tap(0, '.big');
      await wait(90);
      await shot('2-tapped');
      const t = await until(() => els[0].state === 'play');
      await wait(1400);
      await shot('3-plays');
      say(as, t != null, 'it plays', t);
      const s = await spot(0, '.film');
      await p.evaluate(
        ([x, y]) => {
          const f = document.createElement('i');
          f.className = 'finger';
          f.id = 'made-up';
          document.body.append(f);
          f.style.transform = `translate(${x}px, ${y}px)`;
        },
        [s.l + s.w * 0.72, s.y],
      );
      await p.mouse.move(s.l + s.w * 0.2, s.y);
      await p.mouse.down();
      await p.mouse.move(s.l + s.w * 0.72, s.y, { steps: 20 });
      await wait(500);
      await shot('4-drag');
      await p.mouse.up();
      await p.evaluate(() => document.querySelector('#made-up').remove());
      await wait(900);
      await p.evaluate(() => {
        const f = document.querySelector('#films');
        f.style.scrollSnapType = 'none';
        f.scrollLeft = f.clientWidth * 0.42;
      });
      await wait(350);
      await shot('5-between');
      await p.evaluate(() => {
        const f = document.querySelector('#films');
        f.scrollLeft = f.clientWidth;
        f.style.scrollSnapType = '';
      });
      const n = await until(() => els[1].state === 'play');
      await wait(1500);
      await shot('6-next');
      say(as, n != null, 'the next one plays by itself', n);
      await p.touchscreen.tap(width - 70, 40 + (as === 'iphone' ? 0 : 0));
      await wait(500);
      const slow = await p.evaluate(() => document.body.classList.contains('slow'));
      say(as, slow, 'the button makes the line slow');
      await shot('7-slow');
      await tap(1, '.big');
      const u = await until(() => els[1].state === 'play');
      await wait(700);
      await p.evaluate(() => {
        window.told = new Set();
        window.listens = setInterval(() => told.add(els[1].facts().says || ''), 30);
      });
      await tap(1, '.moment', 2);
      await wait(620);
      await shot('8-waits');
      const j = await until(() => els[1].state === 'play');
      const told = await p.evaluate(() => (clearInterval(listens), [...window.told].filter(Boolean)));
      await wait(500);
      await shot('9-there');
      say(as, u != null && j != null, 'and it plays and jumps on it', { begins: u, jumped: j });
      say(as, told.filter(x => /\d+\s?%/.test(x)).length > 1, 'and says how much of it has come', told.slice(0, 8));
      await wait(5000);
      const w = await p.evaluate(() => els[1].facts());
      say(as, w.state === 'play' || w.state === 'end', 'and goes on without a stop', [w.state, w.at]);
      say(as, !wrong.length, 'nothing went wrong', wrong);
      await wait(1700);
      const sm = said.filter(x => x.what === 'smooth');
      const home = await p.evaluate(() => !!document.querySelector('script[type=module]:not([src])'));
      if (home)
        say(
          as,
          sm.length > 2 && !!said[0].phone,
          'what it wrote down: pictures shown late, of how many',
          sm.map(x => `${x.late}/${x.pictures} ${x.state} ${x.pace}`).join(', '),
        );
      else say(as, !said.length, 'it writes nothing down', said.length);
      say(as, !others.length, 'it asks nobody but its own address', others.slice(0, 4));
    } catch (e) {
      say(as, false, String(e).slice(0, 500), wrong);
    } finally {
      await b.close();
    }
  }),
).then(done);
