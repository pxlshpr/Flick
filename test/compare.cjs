// The same film twice, on the same slow line: as an ordinary MP4 in the browser's own player, and as a folder in Flick.
// How long from the tap until the picture moves?
//   node test/compare.cjs FILM.mp4 [--lines 4000-250,8000-120] [--engines chromium,webkit] [--record DIR --moment 12.9]
//
//   start     somebody looks at the page for two seconds, and taps play
//   moment    the first tap is on a moment somewhere in the film
//   jump      it has begun to play, and is sent on. Told apart: that part of the film was there already, or it was not
//
// The ordinary one is what ffmpeg makes when nobody tells it otherwise, at the same size and quality, with +faststart.
// --record keeps one first tap on a moment in detail: which byte of the film came when, and pictures of the screen.
const { webkit, chromium, firefox } = require(process.env.PLAYWRIGHT || 'playwright-core');
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { execFileSync } = require('child_process');
const { up, wait, ROOT } = require('./lib.cjs');

const args = process.argv.slice(2),
  film = args.find((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--')),
  opt = (name, otherwise) => (args.includes('--' + name) ? args[args.indexOf('--' + name) + 1] : otherwise),
  lines = opt('lines', '4000-250,8000-120').split(','),
  engines = opt('engines', 'chromium,webkit').split(','),
  record = opt('record'),
  KIND = { webkit, chromium, firefox };
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

const page = (
  what,
  name,
  moments,
) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0; background: #0c0a0f } .box { height: 100dvh; padding: 10px 0 20px; box-sizing: border-box; display: grid; place-items: center } video.own { width: 100%; max-height: 100%; background: #000 }
flick-video { --flick-ground: #211d28; --flick-ink: #f7f4fa; --flick-soft: #aaa3b5; --flick-line: rgb(255 255 255 / .16); --flick-empty: #1b1821; --flick-accent: #ff8a70; --flick-on-accent: #3b0d04; --flick-gutter: 14px }</style>
<div class="box">${
  what === 'own'
    ? `<video class="own" src="ordinary.mp4" poster="flick/first.jpg" preload="metadata" playsinline controls></video>`
    : `<flick-video fill src="flick/" moments='${JSON.stringify(moments)}' run-up="0"></flick-video><script type="module" src="/flick.js"></script>`
}</div>`;

/** In the page: which picture is on the screen, and since when. */
const eyes = () => {
  window.film = () =>
    document.querySelector('video.own') || document.querySelector('flick-video').shadowRoot.querySelector('video');
  window.shown = [];
  const look = () => {
    const v = film();
    if (v && !v.watched) {
      v.watched = true;
      const next = (_, m) => {
        shown.push([performance.timeOrigin + performance.now(), m.mediaTime]);
        v.requestVideoFrameCallback(next);
      };
      v.requestVideoFrameCallback(next);
    }
  };
  setInterval(look, 4);
};
const epoch = p => p.evaluate(() => performance.timeOrigin + performance.now());

(async () => {
  const { port, server } = await up(),
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-compare-')),
    { make } = await import('../make/flick.mjs');
  try {
    const got = await make(film, path.join(work, 'flick')),
      seconds = got.seconds;
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-nostdin', '-y', '-i', film, '-vf', `scale=${got.w}:${got.h},format=yuv420p`, '-c:v', 'libx264']
        .concat(['-preset', 'slow', '-crf', '25', '-c:a', 'aac', '-movflags', '+faststart'])
        .concat(path.join(work, 'ordinary.mp4')),
    );
    const places = record
        ? [+opt('moment', seconds * 0.6)]
        : [0.2, 0.35, 0.5, 0.65, 0.8].map(x => +(x * seconds).toFixed(2)),
      moments = places.map(at => ({ at, label: opt('label', 'there') }));
    for (const what of ['own', 'flick']) fs.writeFileSync(path.join(work, what + '.html'), page(what, '', moments));
    server.place('/compare', work);
    const size = ['ordinary.mp4', 'flick/plain.mp4'].map(f => (fs.statSync(path.join(work, f)).size / 1e6).toFixed(2));
    console.log(
      `${seconds.toFixed(1)} s, ${got.w}x${got.h}; the ordinary file ${size[0]} MB, the pieces ${size[1]} MB`,
    );

    let n = 0;
    /** One visit. how: start, moment or jump; to: where to. */
    const visit = async (engine, line, what, how, to = 0) => {
      const b = await KIND[engine].launch(engine === 'chromium' ? { args: ['--mute-audio'] } : {}),
        c = await b.newContext({
          viewport: { width: 402, height: 780 },
          deviceScaleFactor: 2,
          ...(engine !== 'firefox' && { isMobile: true, hasTouch: true }),
        }),
        p = await c.newPage(),
        name = `line-${line}-c${++n}`;
      /** When the picture at `to` is on the screen and moves: the second picture from there on. */
      const moves = async (since, to) => {
        await p.waitForFunction(
          ([since, to]) => shown.filter(([t, m]) => t > since && m >= to - 0.05 && m < to + 3).length > 1,
          [since, to],
          { timeout: 40000, polling: 16 },
        );
        return p.evaluate(
          ([since, to]) => shown.filter(([t, m]) => t > since && m >= to - 0.05 && m < to + 3)[1][0],
          [since, to],
        );
      };
      const go = to =>
        p.evaluate(to => {
          const f = document.querySelector('flick-video'),
            v = film();
          if (f) return void (to ? f.jump(to) : f.play());
          if (to) v.currentTime = to;
          v.play();
        }, to);
      try {
        await p.addInitScript(eyes);
        await p.goto(`http://127.0.0.1:${port}/${name}/compare/${what}.html`);
        await wait(2000);
        const reel = record && (await filmed(p, c, engine));
        if (record) server.watch(true);
        let t = await epoch(p);
        await go(how === 'jump' ? 0 : to);
        let there = await moves(t, how === 'jump' ? 0 : to);
        if (how !== 'jump') {
          if (!record) return { ms: there - t };
          await wait(Math.max(1500, 5000 - (there - t)));
          await reel.keep(what, t);
          const picture = await p.evaluate(() => {
            const f = document.querySelector('flick-video'),
              e = f ? f.shadowRoot.querySelector('.frame') : film(),
              r = e.getBoundingClientRect(),
              wide = Math.min(r.width, (r.height * film().videoWidth) / film().videoHeight);
            return [wide, r.height, r.left + (r.width - wide) / 2, r.top].map(x => 2 * Math.round(x / 2));
          });
          const came = server.watch(false).filter(x => /m4s|ordinary/.test(x.url)),
            pictures = await p.evaluate(() => shown);
          return {
            ms: there - t,
            picture,
            came: came.map(x => ({ ...x, at: x.at - t })),
            pictures: pictures.map(([at, m]) => [at - t, m]),
          };
        }
        await wait(300);
        const had = await p.evaluate(to => {
          const b = film().buffered;
          return [...Array(b.length)].some((_, i) => b.start(i) <= to && b.end(i) >= to + 0.3);
        }, to);
        t = await epoch(p);
        await go(to);
        there = await moves(t, to);
        return { ms: there - t, had };
      } finally {
        await b.close();
      }
    };
    /** Pictures of the screen, each with its time. Chrome gives them by itself; the others are asked again and again. */
    const filmed = async (p, c, engine) => {
      const list = [];
      let on = true,
        stop = () => {};
      if (engine === 'chromium') {
        const cdp = await c.newCDPSession(p);
        cdp.on('Page.screencastFrame', f => {
          list.push([f.metadata.timestamp * 1000, Buffer.from(f.data, 'base64')]);
          cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
        });
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 402, maxHeight: 780 });
        stop = () => cdp.send('Page.stopScreencast');
      } else {
        const going = (async () => {
          while (on) {
            const t = Date.now(),
              shot = await p.screenshot({ type: 'jpeg', quality: 90, scale: 'css' }).catch(() => null);
            if (shot) list.push([(t + Date.now()) / 2, shot]);
            await wait(20);
          }
        })();
        stop = () => {
          on = false;
          return going;
        };
      }
      return {
        keep: async (what, t) => {
          await stop();
          const dir = path.join(record, what);
          fs.rmSync(dir, { recursive: true, force: true });
          fs.mkdirSync(dir, { recursive: true });
          for (const [at, shot] of list)
            if (at > t - 300)
              fs.writeFileSync(path.join(dir, `${String(Math.round(at - t)).padStart(6, '0')}.jpg`), shot);
        },
      };
    };

    if (record) {
      fs.mkdirSync(record, { recursive: true });
      const out = {
        engine: engines[0],
        line: lines[0],
        seconds,
        to: places[0],
        keys: got.keys,
        pieces: { at: got.pieces.at, bytes: got.pieces.bytes },
      };
      for (const what of ['own', 'flick']) {
        const r = await visit(engines[0], lines[0], what, 'moment', places[0]);
        out[what] = {
          ms: Math.round(r.ms),
          picture: r.picture,
          came: r.came.map(x => [Math.round(x.at), x.url.split('/').pop(), x.from, x.bytes]),
          pictures: r.pictures.map(([t, m]) => [Math.round(t), +m.toFixed(3)]),
        };
        console.log(
          `${what}: ${out[what].ms} ms, ${out[what].came.length} bits came, ${out[what].pictures.length} pictures`,
        );
      }
      fs.copyFileSync(path.join(work, 'ordinary.mp4'), path.join(record, 'ordinary.mp4'));
      fs.writeFileSync(path.join(record, 'trace.json'), JSON.stringify(out));
      return;
    }

    // a few visits at a time, each on a line of its own
    const jobs = [],
      table = {};
    for (const engine of engines)
      for (const line of lines)
        for (const what of ['own', 'flick']) {
          const row = (table[`${engine} ${line} ${what}`] = { start: [], moment: [], here: [], not: [] });
          for (let i = 0; i < 3; i++)
            jobs.push(async () => row.start.push((await visit(engine, line, what, 'start')).ms));
          for (const to of places) {
            jobs.push(async () => row.moment.push((await visit(engine, line, what, 'moment', to)).ms));
            jobs.push(async () => {
              const { ms, had } = await visit(engine, line, what, 'jump', to);
              row[had ? 'here' : 'not'].push(ms);
            });
          }
        }
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        while (jobs.length)
          await jobs
            .shift()()
            .catch(e => console.log('a visit went wrong:', String(e.message).split('\n')[0]));
      }),
    );
    const s1 = x => (x / 1000).toFixed(2),
      say = list =>
        list.length
          ? `${s1(median(list))} (${s1(Math.min(...list))} to ${s1(Math.max(...list))}, ${list.length})`
          : '-';
    console.log('seconds until it moves: the middle one (from, to, how many)');
    console.log(
      `${''.padEnd(26)}${['start', 'first tap on a moment', 'jump, it was there', 'jump, it was not'].map(x => x.padEnd(27)).join('')}`,
    );
    for (const [name, row] of Object.entries(table))
      console.log(name.padEnd(26) + ['start', 'moment', 'here', 'not'].map(k => say(row[k]).padEnd(27)).join(''));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
    server.shut();
  }
})();
