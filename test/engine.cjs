// What each browser's engine does with the pieces: the things the player leans on. node test/engine.cjs MADE_DIR
// [webkit|chromium]
const { webkit, chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
(async () => {
  const { listen, place, shut } = await import('./serve.mjs');
  place('/', require('path').resolve(__dirname, '..'));
  place('/clips', process.argv[2]);
  const port = await listen(0),
    at = `http://127.0.0.1:${port}`;
  await Promise.all(
    [
      ['webkit', webkit],
      ['chromium', chromium],
    ]
      .filter(([n]) => !process.argv[3] || n === process.argv[3])
      .map(async ([name, kind]) => {
        const b = await kind.launch(
            name === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {},
          ),
          p = await b.newPage();
        p.on('pageerror', e => console.log(name, 'page:', String(e)));
        await p.goto(at + '/README.md').catch(() => {});
        await p.setContent('<body style="margin:0"><button>x</button>');
        await p.click('button');
        const got = await p
          .evaluate(async at => {
            const out = {},
              wait = ms => new Promise(r => setTimeout(r, ms));
            const once = (el, ev, most = 4000) =>
              new Promise(r => {
                const t = setTimeout(() => r(null), most),
                  f = () => {
                    clearTimeout(t);
                    r(performance.now());
                  };
                el.addEventListener(ev, f, { once: true });
              });
            const base = at + '/clips/tall/',
              X = await (await fetch(base + 'index.json')).json();
            const get = async n =>
              new Uint8Array(await (await fetch(base + X.pieces.name.replace('{n}', n))).arrayBuffer());
            const pieces = await Promise.all(X.pieces.at.map((_, n) => get(n))),
              open = Uint8Array.from(atob(X.open), c => c.charCodeAt(0));
            const MS = self.ManagedMediaSource || self.MediaSource;
            out.kind = MS.name;
            out.type = MS.isTypeSupported(X.type);
            const R = b => [...Array(b.length)].map((_, i) => [+b.start(i).toFixed(3), +b.end(i).toFixed(3)]);
            const begin = async (remote = true) => {
              const v = document.createElement('video');
              v.playsInline = true;
              v.muted = false;
              v.disableRemotePlayback = remote;
              v.width = 232;
              document.body.replaceChildren(v);
              const ms = new MS(),
                t0 = performance.now();
              v.src = URL.createObjectURL(ms);
              const t = await once(ms, 'sourceopen', 1500);
              if (!t) return { v, ms, opened: null };
              const sb = ms.addSourceBuffer(X.type);
              const add = async d => {
                sb.appendBuffer(d);
                await once(sb, 'updateend');
              };
              return { v, ms, sb, add, opened: Math.round(t - t0) };
            };
            out.openWithoutNoRemote = (await begin(false)).opened;
            let s = await begin();
            out.openTook = s.opened;
            await s.add(open);
            out.afterOpening = { state: s.v.readyState, duration: s.v.duration };
            // half a piece: are its pictures there already?
            const frame = v =>
              new Promise(r => {
                const t = setTimeout(() => r(null), 3000);
                v.requestVideoFrameCallback((n, m) => {
                  clearTimeout(t);
                  r({ at: +m.mediaTime.toFixed(3), now: performance.now() });
                });
              });
            const p0 = pieces[0],
              f0 = frame(s.v),
              t1 = performance.now();
            s.v.play().catch(e => {
              out.play = e.name;
            });
            for (const share of [0.25, 0.5, 0.75]) {
              await s.add(p0.slice(Math.floor((share - 0.25) * p0.length), Math.floor(share * p0.length)));
              out['part ' + share] = { buffered: R(s.v.buffered), state: s.v.readyState };
            }
            const f = await f0;
            out.firstFrame = f && { at: f.at, after: Math.round(f.now - t1) };
            await wait(300);
            out.playedOn = { at: +s.v.currentTime.toFixed(2), state: s.v.readyState, paused: s.v.paused };
            s.sb.abort();
            out.afterAbort = R(s.v.buffered);
            await s.add(p0);
            await s.add(pieces[1]);
            out.again = R(s.v.buffered);
            // a jump to a piece that is not here, handed over whole a moment later
            let t = performance.now();
            s.v.currentTime = 12.3;
            await wait(100);
            out.jumpWaiting = { seeking: s.v.seeking, state: s.v.readyState, at: s.v.currentTime };
            let done = once(s.v, 'seeked'),
              fr = frame(s.v),
              t2 = performance.now();
            await s.add(pieces[12]);
            const sk = await done;
            const ff = await fr;
            out.jump = {
              seeked: sk && Math.round(sk - t2),
              frame: ff && [ff.at, Math.round(ff.now - t2)],
              buffered: R(s.v.buffered),
            };
            await wait(400);
            out.jumpPlays = +s.v.currentTime.toFixed(2);
            // exactly to where a piece begins, with only that piece
            done = once(s.v, 'seeked');
            s.v.currentTime = X.pieces.at[7];
            await s.add(pieces[7]);
            out.exactly = { seeked: !!(await done), state: s.v.readyState, at: s.v.currentTime };
            // the end, with holes before it
            s.v.pause();
            await s.add(pieces[18]);
            await s.add(pieces[19]);
            s.ms.endOfStream();
            await wait(60);
            out.ended = { ms: s.ms.readyState, duration: s.v.duration, buffered: R(s.v.buffered) };
            await s.add(pieces[3]);
            out.reopened = { ms: s.ms.readyState, duration: s.v.duration };
            // seeks among what is here, one after another, paused: how long each takes until the picture is on the
            // screen
            for (let n = 0; n < 20; n++) await s.add(pieces[n]);
            const took = [],
              shown = [];
            s.v.pause();
            for (let i = 0; i < 40; i++) {
              const to = (i * 7.313 + 0.2) % 19.5,
                a = performance.now(),
                fr = frame(s.v),
                d = once(s.v, 'seeked');
              s.v.currentTime = to;
              const e = await d;
              took.push(e - a);
              const g = await Promise.race([fr, wait(400)]);
              shown.push(g ? g.now - a : 999);
            }
            const mid = xs => xs.sort((a, b) => a - b)[xs.length >> 1];
            out.seeks = {
              middle: Math.round(mid(took)),
              worst: Math.round(Math.max(...took)),
              frameMiddle: Math.round(mid(shown)),
              frameWorst: Math.round(Math.max(...shown)),
            };
            out.streaming = s.ms.streaming;
            out.srcObject = 'srcObject' in s.v;
            out.rangePreflight = await fetch('/counts').then(() => 'ok');
            return out;
          }, at)
          .catch(e => 'FAILED ' + e);
        console.log(name, b.version(), JSON.stringify(got, null, 1).replace(/\n\s+/g, ' '));
        await b.close();
      }),
  );
  shut();
})();
