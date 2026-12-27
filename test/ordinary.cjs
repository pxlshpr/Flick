// An ordinary video file and one line of HTML: the strip, the first picture and the length are found in the file
// itself. Then the names a <video> has, moments in words, players that begin by themselves, and what happens when the
// address is wrong.
//   node test/ordinary.cjs [iphone,pixel,mac] [words of the tests to run]
const http = require('http'),
  fs = require('fs'),
  os = require('os'),
  path = require('path');
const { devices, phone, wait, say, done, up, CLIPS, MADE } = require('./lib.cjs');
const only = devices(process.argv[2]),
  some = process.argv.slice(3);
const FPS = 60; // of the clip called tall

/** Which picture is it? Read from the squares along the top of a canvas, `cut` of them to the side of the sheet. */
const reads = p =>
  p.evaluate(() => {
    const v = document.querySelector('flick-video'),
      s = v._scout,
      g = s.sheet.getContext('2d', { willReadFrequently: true }),
      { w, n, have } = s.strip,
      k = (w / 464) * 32;
    return [...Array(n)].map((_, i) => {
      if (!have[i]) return null;
      let x = 0;
      for (let b = 0; b < 11; b++) if (g.getImageData(i * w + (b + 0.5) * k, k / 2, 1, 1).data[0] > 128) x += 1 << b;
      return x;
    });
  });

const tests = {
  async 'one line'(d, as) {
    await d.page('<flick-video src="/files/tall.mp4"></flick-video>');
    const known = await d.until(() => v.duration > 0, 8000),
      whole = await d.until(
        () => v._scout.strip && v._scout.strip.have.filter(Boolean).length === v._scout.strip.n,
        20000,
      );
    const f = await d.p.evaluate(() => {
      const r = v.shadowRoot.querySelector('.frame').getBoundingClientRect(),
        c = v.shadowRoot.querySelector('.frame > canvas');
      return {
        state: v.state,
        seconds: +v.duration.toFixed(1),
        shape: +(r.width / r.height).toFixed(3),
        first: c.className,
        wide: c.width,
      };
    });
    say(
      as,
      known != null && f.state === 'rest' && Math.abs(f.seconds - 20) < 0.1 && Math.abs(f.shape - 464 / 832) < 0.01,
      'it finds out how long it is, and its shape',
      { after: known, ...f },
    );
    say(
      as,
      /on/.test(f.first) && /sharp/.test(f.first) && f.wide === 464,
      'it rests with the first picture of the file',
      f.first,
    );
    const seen = await reads(d.p),
      off = seen.map((n, i) => (n == null ? 99 : Math.abs(n / FPS - ((i + 0.5) / seen.length) * 20)));
    say(
      as,
      whole != null && Math.max(...off) < 0.06,
      'the strip has the right picture in every place (most seconds off)',
      { after: whole, most: +Math.max(...off).toFixed(3), of: seen.length },
    );
    await d.shot('one-line');
    await d.tap('.big');
    const t = await d.until(() => v.state === 'play', 8000);
    await wait(400);
    const g = await d.facts();
    say(as, t != null && g.kind === 'plain' && g.at > 0.1 && !g.muted, 'a tap, and it plays, with sound', {
      after: t,
      at: g.at,
    });
    await d.p.evaluate(() => v.jump(12));
    const j = await d.until(() => v.state === 'play' && v.currentTime > 12, 8000),
      n = await d.shows(),
      h = await d.facts();
    say(as, j != null && Math.abs(n / FPS - h.at) < 0.15, 'it jumps, to the right picture', {
      after: j,
      picture: +(n / FPS).toFixed(2),
      at: +h.at.toFixed(2),
    });
  },
  async 'from another site, which says nothing about sharing'(d, as) {
    await d.page(`<flick-video src="${d.elsewhere}/tall.mp4"></flick-video>`);
    const whole = await d.until(
        () => v._scout.strip && v._scout.strip.have.filter(Boolean).length === v._scout.strip.n,
        20000,
      ),
      drawn = await d.p.evaluate(() => {
        try {
          v.shadowRoot.querySelector('.film canvas').getContext('2d').getImageData(0, 0, 1, 1);
          return 'readable';
        } catch (e) {
          return e.name;
        }
      });
    say(as, whole != null && drawn === 'SecurityError', 'it has its strip (which the page can show, and not read)', {
      after: whole,
      drawn,
    });
    await d.tap('.big');
    const t = await d.until(() => v.state === 'play', 8000);
    say(as, t != null, 'and it plays', { after: t });
    // that was this test, trying to read it
    d.wrong.splice(0, d.wrong.length, ...d.wrong.filter(w => !/tainted/.test(w)));
  },
  async 'nothing before the tap'(d, as) {
    const asked = [];
    d.p.on('request', r => /tall\.mp4/.test(r.url()) && asked.push(r.url()));
    await d.page('<flick-video src="/files/tall.mp4" preload="none" width="464" height="832"></flick-video>');
    await wait(1200);
    say(as, !asked.length, 'preload="none": the file is left alone', asked.length);
    await d.tap('.big');
    await d.until(() => v.state === 'play', 8000);
    await wait(2600);
    const s = await d.p.evaluate(() => v._scout.strip && v._scout.strip.have.filter(Boolean).length);
    say(as, s >= 2, 'the strip fills as it plays', s);
  },
  async 'a folder'(d, as) {
    await d.page(
      '<flick-video src="/clips/tall/" moments="0:03 one arm up | 0:09.4-0:11 smiling\n0:14 yawning, at last"></flick-video>',
    );
    await d.until(() => v.duration > 0, 8000);
    const m = await d.p.evaluate(() => v.moments.map(m => [m.at, m.to, m.label]));
    say(
      as,
      JSON.stringify(m) ===
        JSON.stringify(
          [
            [3, null, 'one arm up'],
            [9.4, 11, 'smiling'],
            [14, null, 'yawning, at last'],
          ].map(x => x.map(y => y ?? null)),
        ) || JSON.stringify(m) === '[[3,null,"one arm up"],[9.4,11,"smiling"],[14,null,"yawning, at last"]]',
      'moments in words',
      m,
    );
    await d.tap('.moment:nth-child(2)');
    const t = await d.until(() => v.state === 'play', 8000),
      f = await d.facts();
    say(
      as,
      t != null && f.kind === 'pieces' && f.at >= 8.3 && f.moment === 'smiling',
      'the address of a folder is enough, and a button goes to its moment',
      { after: t, kind: f.kind, at: f.at },
    );
  },
  async 'the names a video has'(d, as) {
    // these events don't go up to the page, but on their way down everything passes it
    await d.page(
      `<script>window.heard = []; for (const e of ['loadedmetadata', 'play', 'playing', 'pause', 'waiting', 'seeked', 'ended', 'volumechange', 'timeupdate']) document.addEventListener(e, () => heard.at(-1) !== e && heard.push(e), true);</script><flick-video src="/clips/tall/" poster="/clips/tall/first.jpg"></flick-video>`,
    );
    const r = await d.p.evaluate(async () => {
      const until = f =>
        new Promise(r => {
          const i = setInterval(() => f() && (clearInterval(i), r()), 20);
          setTimeout(() => {
            clearInterval(i);
            r();
          }, 9000);
        });
      await until(() => v.duration > 0);
      const rest = {
        paused: v.paused,
        ended: v.ended,
        duration: v.duration,
        src: v.getAttribute('src') === v.src,
        poster: v.poster,
      };
      v.currentTime = 5;
      const placed = { at: v.currentTime, state: v.state };
      v.muted = true;
      const p = v.play(),
        promise = p instanceof Promise;
      await p;
      const began = { at: v.currentTime, state: v.state, muted: v.muted };
      v.pause();
      const paused = { paused: v.paused, state: v.state };
      v.currentTime = 8;
      await until(() => Math.abs(v.currentTime - 8) < 0.05 && !v.facts().aim);
      const moved = { at: v.currentTime, state: v.state };
      v.currentTime = 19.2;
      v.loop = false;
      await v.play();
      await until(() => v.ended);
      return { rest, placed, promise, began, paused, moved, end: { ended: v.ended, paused: v.paused }, heard };
    });
    say(
      as,
      r.rest.paused &&
        !r.rest.ended &&
        Math.abs(r.rest.duration - 20) < 0.1 &&
        r.rest.src &&
        /first/.test(r.rest.poster),
      'paused, ended, duration, src, poster',
      r.rest,
    );
    say(
      as,
      r.placed.at === 5 &&
        r.placed.state === 'rest' &&
        r.promise &&
        r.began.at >= 4.9 &&
        r.began.at < 6 &&
        r.began.state === 'play' &&
        r.began.muted,
      'currentTime says where it begins; play() gives a promise that is kept when it plays',
      [r.placed, r.began],
    );
    say(
      as,
      r.paused.paused && Math.abs(r.moved.at - 8) < 0.06 && r.moved.state === 'pause',
      'pause(), and currentTime moves it without setting it going',
      [r.paused, r.moved],
    );
    say(as, r.end.ended && r.end.paused, 'ended', r.end);
    say(
      as,
      ['loadedmetadata', 'play', 'playing', 'pause', 'seeked', 'timeupdate', 'ended'].every(e => r.heard.includes(e)) &&
        r.heard.indexOf('play') < r.heard.indexOf('playing'),
      'and its events',
      r.heard.filter(e => e !== 'timeupdate').join(' '),
    );
  },
  async 'begins by itself'(d, as) {
    await d.page(
      '<div style="height:100vh;box-sizing:border-box;padding:20px"><flick-video fill autoplay loop src="/clips/tall/"></flick-video></div><div style="height:100vh;box-sizing:border-box;padding:20px"><flick-video fill autoplay src="/clips/uneven/"></flick-video></div>',
    );
    const both = () =>
      d.p.evaluate(() =>
        [...document.querySelectorAll('flick-video')].map(v => [
          v.state,
          v.muted,
          v.shadowRoot.querySelector('.ear').hidden,
        ]),
      );
    await d.until(() => v.state === 'play', 9000);
    await wait(300);
    const a = await both();
    say(
      as,
      a[0][0] === 'play' && a[0][1] === true && a[0][2] === false && a[1][0] === 'rest',
      'the one in view plays, silently, with a button for its sound',
      a,
    );
    await d.shot('by-itself');
    await d.p.evaluate(() => scrollTo(0, innerHeight));
    await wait(400);
    await d.until(() => document.querySelectorAll('flick-video')[1].state === 'play', 9000);
    await wait(200);
    const b = await both();
    say(as, b[0][0] === 'pause' && b[1][0] === 'play', 'further down the next one does, and the first one rests', b);
    await d.p.evaluate(() => scrollTo(0, 0));
    await wait(400);
    await d.until(() => v.state === 'play', 9000);
    await wait(200);
    const c = await both();
    say(as, c[0][0] === 'play' && c[1][0] === 'pause', 'and back', c);
    await d.tap('.ear');
    await wait(300);
    const e = await both();
    say(as, e[0][1] === false && e[0][2] === true && e[0][0] === 'play', 'a tap gives it its sound', e);
    await d.p.evaluate(() => scrollTo(0, innerHeight));
    await wait(400);
    await d.until(() => document.querySelectorAll('flick-video')[1].state === 'play', 9000);
    await wait(200);
    const g = await both();
    say(as, g[1][0] === 'play' && g[1][1] === false, 'and the next one has it too', g);
    await d.p.evaluate(() => document.querySelectorAll('flick-video')[1].pause());
    await d.p.evaluate(() => scrollTo(0, 0));
    await wait(300);
    await d.p.evaluate(() => v.pause());
    await wait(100);
    await d.p.evaluate(() => scrollTo(0, 200));
    await wait(500);
    const h = await both();
    say(as, h[0][0] === 'pause', 'one that somebody paused stays so', h);
  },
  async 'a wrong address'(d, as) {
    const said = [];
    d.p.on('console', m => said.push([m.type(), m.text()]));
    d.wrong.allow = true;
    for (const [what, src] of [
      ['a file', '/files/nothing.mp4'],
      ['a folder', '/clips/nothing/'],
    ]) {
      said.length = 0;
      await d.page(`<flick-video src="${src}" width="9" height="16"></flick-video>`);
      await wait(500);
      await d.tap('.big');
      const t = await d.until(() => v.state === 'trouble', 8000),
        f = await d.facts();
      say(
        as,
        t != null &&
          /isn.t coming/.test(f.says) &&
          said.some(([k, x]) => k === 'warning' && /^Flick can't play .*nothing/.test(x)),
        `${what} that isn't there: it says so, and the console says why`,
        said.filter(x => x[0] === 'warning').map(x => x[1].slice(0, 150)),
      );
    }
  },
  async 'given the same again'(d, as) {
    await d.page('<flick-video></flick-video>');
    const r = await d.p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)),
        give = () => ({ index: '/clips/tall/index.json', moments: [{ at: 3, label: 'a' }] });
      v.video = give();
      await v.play();
      await wait(400);
      const chip = v.shadowRoot.querySelector('.moment');
      v.video = give();
      v.moments = [{ at: 3, label: 'a' }];
      await wait(100);
      const on = [v.state, v.shadowRoot.querySelector('.moment') === chip];
      v.moments = '0:05 b';
      const other = [v.state, v.moments[0].label];
      v.setAttribute('src', '/clips/wide/');
      await wait(50);
      return { on, other, then: [v.state, v.video.src, v.moments[0].label] };
    });
    say(
      as,
      r.on[0] === 'play' && r.on[1],
      'the same video, or the same moments, once more: it plays on, and nothing is drawn again',
      r.on,
    );
    say(
      as,
      r.other.join() === 'play,b' && r.then.join() === 'rest,/clips/wide/,b',
      'other moments go in while it plays; another video ends the first',
      [r.other, r.then],
    );
  },
  async 'always as large as fits'(d, as) {
    for (const [what, more] of [
      ['tall', ''],
      ['tall', ' moments="0:03 one"'],
      ['wide', ''],
    ]) {
      await d.page(`<h2>Above</h2><flick-video src="/clips/${what}/"${more}></flick-video><p>Below</p>`);
      await d.until(() => v._sheet, 8000);
      const r = await d.p.evaluate(() => {
        const b = q => v.shadowRoot.querySelector(q).getBoundingClientRect(),
          f = b('.frame'),
          s = b('.strip'),
          m = b('.moments');
        return {
          all: Math.round(Math.max(s.bottom, m.bottom) - f.top),
          window: innerHeight,
          shape: +(f.width / f.height).toFixed(2),
          wide: Math.round(f.width),
        };
      });
      say(
        as,
        r.all <= r.window && Math.abs(r.shape - (what === 'tall' ? 0.56 : 1.77)) < 0.02,
        `${what}${more && ', with moments'}: picture and strip fit the window together`,
        r,
      );
    }
  },
  async 'a dark page'(d, as) {
    await d.page('<style>:root { color-scheme: dark }</style><flick-video src="/clips/tall/"></flick-video>');
    const c = await d.p.evaluate(() => {
      const g = q => getComputedStyle(v.shadowRoot.querySelector(q));
      return [g('.toggle').backgroundColor, g('.toggle').color];
    });
    await d.until(() => v._sheet, 8000);
    await wait(200);
    await d.shot('dark');
    say(as, /rgb\(33, 32, 37\)/.test(c[0]) && /rgb\(244, 243, 246\)/.test(c[1]), 'gets a dark player', c);
  },
};

(async () => {
  const { port, server } = await up(),
    at = `http://127.0.0.1:${port}`,
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-pages-'));
  let pages = 0;
  server.place('/t', work);
  // another site: it hands out the file, in ranges, and not a word about who may read it
  const other = http.createServer((q, a) => {
    const f = path.join(CLIPS, path.basename(q.url)),
      size = fs.statSync(f).size,
      [, x, y] = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '') || [, 0, ''];
    const to = y ? +y : size - 1;
    a.writeHead(q.headers.range ? 206 : 200, {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Length': to - x + 1,
      ...(q.headers.range && { 'Content-Range': `bytes ${x}-${to}/${size}` }),
    });
    fs.createReadStream(f, { start: +x, end: to })
      .on('error', () => {})
      .pipe(a);
  });
  await new Promise(r => other.listen(0, '127.0.0.1', r));
  const elsewhere = `http://127.0.0.1:${other.address().port}`;
  await Promise.all(
    only.map(async as => {
      for (const [name, test] of Object.entries(tests)) {
        if (some.length && !some.every(w => name.includes(w))) continue;
        const d = await phone(as, { out: process.env.OUT });
        d.elsewhere = elsewhere;
        d.page = async html => {
          const file = `${as}-${++pages}.html`;
          fs.writeFileSync(
            path.join(work, file),
            `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><script type="module" src="/flick.js"></script>${html}`,
          );
          await d.p.goto(`${at}/t/${file}`);
          await d.p.waitForFunction(() => customElements.get('flick-video'));
          await d.p.evaluate(() => {
            window.v = document.querySelector('flick-video');
          });
        };
        try {
          await test(d, as);
          if (!d.wrong.allow) say(as, !d.wrong.length, `${name}: nothing went wrong on the page`, d.wrong.slice(0, 3));
        } catch (e) {
          say(as, false, name, String(e.stack || e).slice(0, 300));
        }
        await d.close();
      }
    }),
  );
  other.close();
  fs.rmSync(work, { recursive: true, force: true });
  done();
})();
