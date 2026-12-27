// The page for developers, as somebody reads it: node test/devpage.cjs ADDRESS [OUT_DIR] [iphone,pixel,firefox,desk]
// The recording runs with the scrolling, the player plays and says how long it took, the tabs change, the buttons copy,
// nothing is wider than the screen, and it is all there with calm motion too.
const { webkit, chromium, firefox } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  { wait, say, done, darken, faults } = require('./lib.cjs');
const at = process.argv[2],
  out = process.argv[3],
  only = (process.argv[4] || 'iphone,pixel,desk').split(',');
const AS = {
  iphone: [webkit, 402, 760, 3],
  pixel: [chromium, 412, 780, 2.6],
  firefox: [firefox, 412, 780, 2],
  desk: [webkit, 1280, 800, 1],
};
if (out) require('fs').mkdirSync(out, { recursive: true });

const check = (as, what, ok, ...more) => say(as, ok === true, what, ...more);

Promise.all(
  only.map(async as => {
    const [kind, width, height, scale] = AS[as],
      touch = as !== 'desk' && kind !== firefox,
      b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}),
      open = async more => {
        const c = await b.newContext({
          viewport: { width, height },
          deviceScaleFactor: scale,
          ...(touch ? { isMobile: true, hasTouch: true } : {}),
          ...more,
        });
        await darken(c);
        const p = await c.newPage(),
          wrong = [];
        faults(p, wrong);
        await p.goto(at);
        await p.waitForFunction(() => document.querySelector('.tabs button') && customElements.get('flick-video'));
        return { c, p, wrong };
      };
    const { c, p, wrong } = await open(),
      shot = n => out && p.screenshot({ path: `${out}/${as}-${n}.png` });
    await wait(600);
    await shot('top');
    check(
      as,
      'nothing is wider than the screen',
      ...(await p.evaluate(() => [
        document.documentElement.scrollWidth <= innerWidth,
        document.documentElement.scrollWidth,
      ])),
    );
    check(
      as,
      'its font is there',
      await p.evaluate(() => document.fonts.load('800 40px Recursive').then(f => f.length > 0)),
    );

    /* the player, in it */
    const press = async q => {
      await p.evaluate(
        q => document.querySelector('#try').shadowRoot.querySelector(q).scrollIntoView({ block: 'center' }),
        q,
      );
      await wait(150);
      const r = await p.evaluate(q => {
        const r = document.querySelector('#try').shadowRoot.querySelector(q).getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      }, q);
      if (touch) await p.touchscreen.tap(...r);
      else await p.mouse.click(...r);
    };
    const told = () => p.evaluate(() => document.querySelector('#told').textContent);
    await press('.big');
    await wait(1200);
    check(
      as,
      'the player plays, and says how long it took',
      /connection it took 0\.\d\d s/.test(await told()),
      await told(),
    );
    await press('.moment');
    await wait(1500);
    check(as, 'and so for a jump', /That part .* 0\.\d\d s/.test(await told()), await told());
    await p.evaluate(() => document.querySelector('#try').pause());

    /* the recording: scrolled to a time, it shows that time */
    const to = ms =>
        p.evaluate(async ms => {
          for (let k = 0; k < 4; k++) {
            const t = document.querySelector('.sheet.own').getBoundingClientRect().top;
            scrollBy(0, t + ms * 0.26 - innerHeight * 0.9);
            await new Promise(r => setTimeout(r, 200));
          }
          const words = [...document.querySelectorAll('.state')].map(e => e.textContent),
            grey = [...document.querySelectorAll('canvas.screen')].map(c => {
              const d = c.getContext('2d').getImageData(135, 200, 1, 1).data;
              return Math.round((d[0] + d[1] + d[2]) / 3);
            });
          return {
            words,
            grey,
            clock: document.querySelector('#clock').textContent,
            top: Math.round(document.querySelector('.machines').getBoundingClientRect().top),
          };
        }, ms),
      early = await to(500);
    await shot('recording-0.5');
    check(
      as,
      'half a second after the tap: one is black, the other shows the place',
      early.clock === '0.50 s' && early.words[0] === 'Black' && early.grey[0] < 12 && early.grey[1] > 60,
      early,
    );
    const mid = await to(2000);
    await shot('recording-2');
    check(
      as,
      'after two seconds: one is black still, the other moves',
      mid.words[0] === 'Black' && /^It moves/.test(mid.words[1]) && mid.grey[0] < 12 && mid.top === 0,
      mid,
    );
    const late = await to(4000);
    await shot('recording-4');
    check(
      as,
      'after four seconds both move',
      late.words.every(w => /^It moves/.test(w)) && late.grey.every(g => g > 60),
      late,
    );
    const back = await to(1000);
    check(
      as,
      'and it runs backwards too',
      back.clock === '1.00 s' && back.words[0] === 'Black' && back.grey[0] < 12,
      back,
    );

    /* the tabs, and copying */
    const tabs = await p.evaluate(() => {
      const all = [...document.querySelectorAll('.tabs button')];
      return all.map(
        b => (
          b.click(),
          [b.textContent, document.querySelector('#panel code').textContent.length, b.getAttribute('aria-selected')]
        ),
      );
    });
    check(
      as,
      'every tab has its code',
      tabs.length === 5 && tabs.every(([, n, on]) => n > 60 && on === 'true'),
      tabs.map(t => t[0]),
    );
    await p.evaluate(() => {
      window.copied = [];
      const keep = async t => void copied.push(t);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: keep }, configurable: true });
      document.querySelectorAll('.copy').forEach(b => b.click());
    });
    const copied = await p.evaluate(() => copied);
    check(
      as,
      'the buttons copy what is beside them',
      copied.length === 4 &&
        /^<script type="module"/.test(copied[0]) &&
        /^npx /.test(copied[1]) &&
        /llms\.txt/.test(copied[3]),
      copied.map(t => t.slice(0, 40)),
    );
    check(as, 'nothing went wrong', !wrong.length, wrong.slice(0, 4));
    await c.close();

    /* somebody who wants no motion sees all of it at once */
    const still = await open({ reducedMotion: 'reduce' }),
      whole = await still.p.evaluate(() => [
        getComputedStyle(document.querySelector('.runner')).display,
        getComputedStyle(document.querySelector('.machines')).position,
        document.querySelectorAll('.sheet line').length > 20,
      ]);
    check(as, 'with calm motion the whole recording is there', whole.join() === 'none,relative,true', whole);
    await b.close();
  }),
).then(() => done());
