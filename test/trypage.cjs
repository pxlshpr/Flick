// Goes through the page to try it on as a thumb would: node test/trypage.cjs ADDRESS [iphone,pixel] [OUT_DIR]
const { webkit, chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  { AS, wait, say, done } = require('./lib.cjs');
const at = process.argv[2],
  only = (process.argv[3] || 'iphone,pixel').split(','),
  out = process.argv[4];
if (out) require('fs').mkdirSync(out, { recursive: true });
Promise.all(
  only.map(async as => {
    const [kind, width, height, scale, mobile] = AS[as],
      b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}),
      c = await b.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        isMobile: mobile,
        hasTouch: mobile,
      }),
      p = await c.newPage(),
      wrong = [];
    p.on('pageerror', e => wrong.push(String(e)));
    p.on('console', m => m.type() === 'error' && wrong.push(m.text()));
    const shot = n => out && p.screenshot({ path: `${out}/${as}-${n}.png` }),
      here = f => p.evaluate(f),
      until = async (f, arg, most = 20000) => {
        const t = Date.now();
        try {
          await p.waitForFunction(f, arg, { timeout: most, polling: 40 });
          return Date.now() - t;
        } catch {
          return null;
        }
      };
    const tap = async (i, q) => {
      const r = await p.evaluate(
        ([i, q]) => {
          const r = els[i].shadowRoot.querySelector(q).getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        },
        [i, q],
      );
      mobile ? await p.touchscreen.tap(r.x, r.y) : await p.mouse.click(r.x, r.y);
    };
    await p.route('**/log', r => r.fulfill({ status: 200, body: 'ok' })); // the log is for the real phone
    try {
      await p.goto(at);
      await p.waitForFunction(() => window.els && els.length);
      await wait(1200);
      await shot('0-rest');
      const many = await here(() => els.length);
      await tap(0, '.big');
      await until(() => els[0].state === 'play');
      await wait(700);
      await shot('0-plays');
      for (let i = 0; i < many; i++) {
        if (i) {
          await p.evaluate(i => {
            const s = document.querySelector('#slides');
            s.scrollTo({ left: i * s.clientWidth, behavior: 'smooth' });
          }, i);
        }
        const t = await until(i => els[i].state === 'play', i),
          f = await p.evaluate(i => els[i].facts(), i),
          took = await here(() => document.querySelector('#took').textContent);
        say(as, t != null && !f.muted, `${i + 1} plays${i ? ' by itself' : ''}`, {
          took,
          kind: f.kind,
          seconds: f.seconds,
        });
        await wait(500);
        await shot(`${i}-on`);
        const chips = await p.evaluate(i => els[i].moments.length, i);
        if (chips) {
          await p.evaluate(i => {
            const box = els[i].shadowRoot.querySelector('.moments');
            box.scrollLeft = box.scrollWidth;
          }, i);
          await tap(i, '.moment:last-child');
          await wait(200);
          await shot(`${i}-going`);
          const j = await until(i => els[i].state === 'play', i);
          const g = await p.evaluate(
            i => ({
              at: els[i].at,
              want: els[i].moments.at(-1).at,
              lit: els[i].facts().moment,
              took: document.querySelector('#took').textContent,
            }),
            i,
          );
          say(as, j != null && Math.abs(g.at - Math.max(0, g.want - 1)) < 1.2, '  its last moment', g);
          await wait(300);
          await shot(`${i}-there`);
        }
      }
      say(as, !wrong.length, 'nothing went wrong on the page', wrong);
    } catch (e) {
      say(as, false, String(e).slice(0, 400), wrong);
    } finally {
      await b.close();
    }
  }),
).then(done);
