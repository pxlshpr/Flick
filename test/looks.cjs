// Boxes of every shape, the keyboard, calm motion, a row of players: node test/looks.cjs [words of the tests to run]
const { has, open, wait, say, done } = require('./lib.cjs'),
  some = process.argv.slice(2);
const rects = d =>
  d.p.evaluate(() => {
    const r = e => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map(x => Math.round(x * 10) / 10);
      },
      s = v.shadowRoot;
    return {
      host: r(v),
      frame: r(s.querySelector('.frame')),
      bar: r(s.querySelector('.bar')),
      moments: r(s.querySelector('.moments')),
    };
  });
const tests = {
  async boxes() {
    for (const [as, clip, shape, css] of [
      ['iphone', 'tall', 464 / 832, ''],
      ['small', 'tall', 464 / 832, ''],
      ['iphone', 'wide', 848 / 480, ''],
      ['computer', 'tall', 464 / 832, ''],
      ['computer', 'wide', 848 / 480, ''],
      ['computer', 'big', 1080 / 1920, 'display:flex; flex-direction:row; height:420px'],
      ['iphone', 'turned', 9 / 16, 'display:grid; height:300px'],
    ].filter(([as]) => has(as))) {
      const d = await open(as, { clip, line: '4000-120' });
      try {
        await d.p.evaluate(css => {
          const b = document.querySelector('#box');
          if (css) b.style.cssText = css;
          v.moments = [2, 3, 4, 5, 6].map((at, i) => ({ at, label: 'a moment of some length ' + i }));
        }, css);
        await d.until(() => v.facts().pieces);
        await wait(300);
        const a = await rects(d);
        await d.tap('.big');
        await d.until(() => v.state === 'play');
        await wait(200);
        const b = await rects(d),
          [x, y, w, h] = a.host,
          f = a.frame,
          name = `${clip}${css ? ' in ' + css.split(';')[0].slice(8) : ''}`;
        say(as, Math.abs(f[2] / f[3] - shape) < 0.02, `${name}: the picture has the video's shape`, {
          frame: f,
          ratio: +(f[2] / f[3]).toFixed(3),
        });
        say(
          as,
          JSON.stringify(a) === JSON.stringify(b),
          '  and nothing moves when it starts',
          JSON.stringify(a) === JSON.stringify(b) ? '' : { a, b },
        );
        const box = await d.p.evaluate(() => {
          const r = document.querySelector('#box').getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        });
        say(
          as,
          [f, a.bar, a.moments].every(
            r => r[0] >= box[0] - 1 && r[0] + r[2] <= box[2] + 1 && r[1] + r[3] <= box[3] + 1,
          ) && f[1] + f[3] <= a.bar[1],
          '  all of it is in the box, one under the other',
          { box, bar: a.bar, moments: a.moments },
        );
      } finally {
        await d.close();
      }
    }
  },
  async "the page's own names"() {
    // a page that calls its colours --ink and --gutter as well, and hands them over on the player itself
    const names = ['ground', 'ink', 'soft', 'line', 'accent', 'on', 'h', 'wide', 'gutter', 'gap', 'round', 'r', 'w'],
      theirs = {
        ground: 'rgb(1, 2, 3)',
        ink: 'rgb(200, 10, 20)',
        accent: 'rgb(9, 8, 7)',
        gutter: '31px',
        h: '44px',
        wide: '300px',
        gap: '7px',
        round: '9px',
      };
    for (const as of ['iphone', 'pixel'].filter(has)) {
      const d = await open(as, {});
      try {
        await d.until(() => v.facts().pieces);
        await d.p.evaluate(
          ([names, theirs]) => {
            const s = document.createElement('style'),
              mine = { on: 'on-accent', h: 'strip-height', wide: 'strip-width', round: 'radius' };
            s.textContent = `:root { ${names.map(n => `--${n}: ${theirs[n] || '5px'}`).join('; ')} } flick-video { ${Object.keys(
              theirs,
            )
              .map(n => `--flick-${mine[n] || n}: var(--${n})`)
              .join('; ')} }`;
            document.head.append(s);
          },
          [names, theirs],
        );
        await wait(200);
        const a = await d.p.evaluate(() => {
          const s = v.shadowRoot,
            c = q => getComputedStyle(s.querySelector(q)),
            r = q => s.querySelector(q).getBoundingClientRect();
          return {
            ground: c('.toggle').backgroundColor,
            ink: c('.toggle').color,
            mark: c('.mark').color,
            radius: c('.frame').borderRadius,
            bar: [r('.bar').width, r('.bar').height],
            strip: r('.strip').width,
            moments: r('.moments').width,
            shape: r('.frame').width / r('.frame').height,
          };
        });
        say(
          as,
          a.ground === theirs.ground &&
            a.ink === theirs.ink &&
            a.mark === theirs.accent &&
            a.radius === '9px' &&
            a.bar[0] === 300 &&
            a.bar[1] === 44 &&
            a.strip > 200 &&
            a.moments === 362 &&
            Math.abs(a.shape - 464 / 832) < 0.01,
          'what the page hands over arrives, whatever it calls it',
          a,
        );
      } finally {
        await d.close();
      }
    }
  },
  async 'long words'() {
    for (const as of ['iphone', 'small', 'pixel'].filter(has)) {
      const d = await open(as, { out: process.env.OUT });
      try {
        await d.until(() => v.facts().pieces);
        for (const [gone, retry, most] of [
          ["The Mac at home isn't answering.", 'Try again', 2],
          [
            'The video could not be fetched from the computer at home, which may be asleep or switched off.',
            'Have another go',
            6,
          ],
          ['Gone.', 'Try', 1],
        ]) {
          await d.p.evaluate(
            ([gone, retry]) => {
              v.words = { gone, retry };
              v._feed = null;
              v._bad = 'gone';
              v._paint();
            },
            [gone, retry],
          );
          await wait(260);
          const a = await d.p.evaluate(() => {
            const s = v.shadowRoot,
              r = e => e.getBoundingClientRect(),
              b = r(s.querySelector('.says')),
              w = r(s.querySelector('.says span')),
              k = r(s.querySelector('.says button')),
              f = r(s.querySelector('.frame'));
            return {
              bubble: Math.round(b.width),
              of: Math.round(f.width),
              lines: Math.round(w.height / 18),
              holds:
                k.right <= b.right + 0.5 &&
                k.left >= b.left &&
                w.left >= b.left &&
                w.right <= b.right &&
                (k.left >= w.right || k.top >= w.bottom) &&
                k.top >= b.top - 0.5 &&
                k.bottom <= b.bottom + 0.5,
              middle: Math.abs((b.left + b.right) / 2 - (f.left + f.right) / 2) < 1,
              inside: b.left >= f.left && b.right <= f.right,
            };
          });
          say(
            as,
            a.holds && a.middle && a.inside && a.lines <= most,
            `“${gone.slice(0, 24)}…” and its button stand in the bubble`,
            a,
          );
          await d.shot(`says-${gone.length}`);
        }
      } finally {
        await d.close();
      }
    }
  },
  async keyboard() {
    for (const as of ['computer', 'mac'].filter(has)) {
      const d = await open(as, {}),
        key = k => d.p.keyboard.press(k),
        focus = () =>
          d.p.evaluate(() => {
            const a = v.shadowRoot.activeElement;
            return a ? a.className.split(' ')[0] : null;
          });
      try {
        await wait(400);
        await d.p.evaluate(() => v.shadowRoot.querySelector('.big').focus());
        await key('Enter');
        const t = await d.until(() => v.state === 'play', 5000);
        say(as, t != null, 'Enter on the big button plays');
        await d.until(() => v.facts().here === 1, 9000);
        await d.p.evaluate(() => v.shadowRoot.querySelector('.strip').focus());
        await key(' ');
        await wait(150);
        const a = await d.facts();
        say(as, a.paused, 'space on the strip pauses', a.state);
        const at = async () => (await d.facts()).at,
          p = await at();
        await key('ArrowRight');
        await key('ArrowRight');
        await wait(300);
        const q = await at();
        await key('ArrowLeft');
        await wait(300);
        const r = await at();
        say(
          as,
          Math.abs(q - p - 2) < 0.1 && Math.abs(q - r - 1) < 0.1 && (await d.facts()).paused,
          'arrows go a second on or back, and it stays still',
          [p, q, r],
        );
        await key('Shift+ArrowRight');
        await wait(250);
        const s = await at();
        say(as, Math.abs(s - r - 0.1) < 0.05, 'with shift a tenth of one', [r, s]);
        await key('Home');
        await wait(250);
        say(as, (await at()) < 0.1, 'Home goes to the beginning');
        const aria = await d.p.evaluate(() => {
          const s = v.shadowRoot.querySelector('.strip');
          return [
            s.getAttribute('role'),
            s.getAttribute('aria-label'),
            s.getAttribute('aria-valuemax'),
            s.getAttribute('aria-valuetext'),
          ];
        });
        say(
          as,
          aria[0] === 'slider' && aria[2] === '20' && /0:00 of 0:20/.test(aria[3]),
          'and a screen reader hears where it is',
          aria,
        );
        const order = [await focus()];
        if (as === 'computer') {
          await key('Tab');
          order.push(await focus());
          await key('Tab');
          order.push(await d.p.evaluate(() => v.shadowRoot.activeElement && v.shadowRoot.activeElement.textContent));
          await key('Enter');
          await wait(400);
          const f = await d.facts();
          say(
            as,
            order[1] === 'moment' && f.state === 'play' && /smiling/.test(order[2]) && f.at > 8 && f.at < 9.6,
            'Tab goes on to the moments, Enter goes to one',
            { order, at: f.at },
          );
        }
      } finally {
        await d.close();
      }
    }
  },
  async calm() {
    for (const as of ['iphone', 'pixel'].filter(has)) {
      const d = await open(as, { line: '400-400', reduced: true });
      try {
        await wait(900);
        await d.tap('.big');
        await d.until(() => v.state === 'play');
        await d.p.evaluate(() => v.jump(15));
        await wait(700);
        const f = await d.facts(),
          n = await d.p.evaluate(
            () =>
              (v.shadowRoot.getAnimations ? v.shadowRoot.getAnimations() : []).filter(a => a.playState === 'running')
                .length,
          );
        say(
          as,
          n === 0 && /Getting/.test(f.says),
          'with less motion asked for nothing moves, and it still says what it does',
          { moving: n, says: f.says },
        );
      } finally {
        await d.close();
      }
    }
  },
  async 'a row'() {
    for (const as of ['iphone', 'pixel'].filter(has)) {
      const d = await open(as, { line: '4000-250' });
      try {
        await d.p.evaluate(() => {
          const w = document.createElement('flick-video');
          w.setAttribute('fill', '');
          w.style.height = '60vh';
          w.video = { index: v.video.index.replace('/tall/', '/wide/'), moments: [{ at: 3, label: 'there' }] };
          document.querySelector('#box').after(w);
          window.w = w;
          document.body.style.overflow = 'auto';
        });
        await wait(500);
        await d.tap('.big');
        await d.until(() => v.state === 'play');
        await d.p.evaluate(() => w.ahead(2));
        await d.until(() => w.facts().pieces && w.facts().pieces[1] === 1, 12000);
        await d.p.evaluate(() => w.play());
        const t = await d.until(() => w.state === 'play', 6000);
        const [a, b, n] = await d.p.evaluate(() => [
          v.facts(),
          w.facts(),
          [v, w].map(x => x.shadowRoot.querySelectorAll('video').length),
        ]);
        say(
          as,
          t != null && !b.muted && n[0] === 0 && n[1] === 1 && a.kind === null,
          'the next one begins by itself, with sound, and the one before lets go',
          { after: t, videos: n },
        );
        const still = await d.p.evaluate(() => v.shadowRoot.querySelector('canvas').classList.contains('sharp'));
        say(as, still, 'and the one before keeps its last picture');
        const at = a.at;
        await d.p.evaluate(() => v.play());
        await d.until(() => v.state === 'play', 5000);
        await wait(150);
        const c = await d.facts();
        say(as, c.at >= at - 0.1 && c.at < at + 1, 'and goes on from there when it is asked to', [at, c.at]);
      } finally {
        await d.close();
      }
    }
  },
};
const jobs = Object.entries(tests).filter(([n]) => !some.length || some.some(w => n.includes(w)));
Promise.all(jobs.map(([n, t]) => t().catch(e => say('?', false, n, String(e.stack || e).slice(0, 400))))).then(done);
