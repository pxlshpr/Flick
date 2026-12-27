// Rough treatment: lines that break, wild fingers, going away and coming back. Never stuck, and never silent about it.
//   node test/rough.cjs [iphone,pixel] [words of the tests to run]
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { devices, open, wait, say, done, up, MADE } = require('./lib.cjs'),
  only = devices(process.argv[2]),
  some = process.argv.slice(3);
const FPS = 60; // of the clip called tall
/** The picture on the screen is the one that belongs to the second it says it is at. */
const right = async (d, slack = 0.12) => {
  const [n, f] = [await d.shows(), await d.facts()];
  return {
    ok: n != null && Math.abs(n / FPS - f.at) < slack,
    picture: n == null ? null : +(n / FPS).toFixed(2),
    at: +f.at.toFixed(2),
    state: f.state,
  };
};
const moves = async d => {
  const a = (await d.facts()).at;
  await wait(500);
  return (await d.facts()).at - a > 0.2;
};
/** Watches it, thirty times a second: was it ever standing still for longer than a blink without showing anything
 *  about it? */
const watch = d =>
  d.p.evaluate(() => {
    window.quiet = [];
    let last = -1,
      since = performance.now(),
      worst = 0;
    clearInterval(window.watching);
    window.watching = setInterval(() => {
      const f = v.facts(),
        t = performance.now(),
        video = v.shadowRoot.querySelector('video');
      const going = video && video.currentTime !== last;
      if (going) last = video.currentTime;
      const shows =
        f.says ||
        v.shadowRoot.querySelector('[data-busy]') ||
        ['pause', 'end', 'rest', 'drag', 'trouble'].includes(f.state);
      if (going || shows) {
        since = t;
        return;
      }
      worst = Math.max(worst, t - since);
      if (t - since > 450) quiet.push([f.state, Math.round(t - since), +f.at.toFixed(2)]);
      window.worst = Math.round(worst);
    }, 33);
  });
const never = async d => {
  const q = await d.p.evaluate(() => {
    const q = window.quiet;
    window.quiet = [];
    return q;
  });
  return q.length ? q.slice(-1)[0] : null;
};

const tests = {
  async 'a line that is cut, and mended'(d, as) {
    await d.tap('.big');
    await d.until(() => v.state === 'play');
    await wait(400);
    await d.line('cut');
    const stood = await d.until(() => v.state === 'wait', 20000);
    await wait(600);
    const f = await d.facts();
    say(as, stood != null && !!f.says, 'cut while it plays: it says so', [f.state, f.says]);
    await wait(6500);
    const g = await d.facts();
    say(as, /weak/i.test(g.says), 'and after a while that the line is weak', g.says);
    await d.line('mend');
    const back = await d.until(() => v.state === 'play', 12000);
    say(as, back != null && (await moves(d)), 'mended: it goes on by itself', { after: back });
    const r = await right(d);
    say(as, r.ok, 'with the right picture', r);
    say(as, !(await never(d)), 'and was never silent about it');
  },
  async 'a line that refuses, and one that hangs up'(d, as) {
    for (const how of ['refuse', 'lose']) {
      await d.p.evaluate(() => v.play(0));
      await d.until(() => v.state === 'play');
      await d.line(how);
      // to a part the <video> hasn't been given yet: on a busy computer more of it has come by now than one would think
      const to = await d.p.evaluate(() => {
        const s = v._store,
          b = v.shadowRoot.querySelector('video').buffered,
          has = t => [...Array(b.length)].some((_, i) => b.start(i) <= t + 1 && b.end(i) >= t);
        let to = 12;
        while (to < 18 && has(to)) to++;
        for (let n = to - 2; n < 20; n++) {
          s.here[n] = undefined;
          v._feed.fed.delete(n);
        }
        v.jump(to);
        return has(to) ? 'all of it was here already' : to;
      });
      await wait(900);
      const f = await d.facts();
      say(as, f.state === 'wait' && !!f.says, `${how}: it says what it is doing`, [f.state, f.says, to]);
      await wait(2500);
      await d.line('mend');
      const back = await d.until(() => v.state === 'play', 12000);
      await wait(200);
      const r = await right(d);
      say(as, back != null && r.ok, `${how}: after that it gets there`, { after: back, ...r });
      await d.p.evaluate(() => {
        v.stop();
        FlickVideo.line.stores.forEach(s => {
          s.here = [];
        });
      });
    }
  },
  async 'cut before anything came'(d, as) {
    await d.line('cut');
    await d.p.reload().catch(() => {});
    await d.p.waitForFunction(() => window.ready);
    await watch(d);
    await wait(300);
    await d.tap('.big');
    await wait(800);
    const f = await d.facts();
    say(as, f.state === 'wait' && !!f.says, 'a tap with no line at all: it says so', [f.state, f.says]);
    await wait(1500);
    await d.line('mend');
    const back = await d.until(() => v.state === 'play', 15000);
    say(as, back != null && (await moves(d)), 'and begins when the line is back', { after: back });
  },
  async 'a line that never comes back'(d, as) {
    await d.tap('.big');
    await d.until(() => v.state === 'play');
    await d.line('refuse');
    await d.p.evaluate(() => v.jump(15));
    const gone = await d.until(() => v.shadowRoot.querySelector('.says.can.on'), 40000);
    say(as, gone != null, 'it gives a button to try again in the end', { after: gone });
    await d.line('mend');
    await d.tap('.says button');
    const back = await d.until(() => v.state === 'play', 12000);
    await wait(150);
    const r = await right(d);
    say(as, back != null && r.ok, 'which works', { after: back, ...r });
  },
  async 'twenty wild taps and drags'(d, as) {
    await d.tap('.big');
    await wait(200);
    let seed = 7;
    const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      s = await d.spot('.film'),
      y = s.y + s.h / 2;
    for (let i = 0; i < 20; i++) {
      const what = any();
      if (what < 0.3) await d.tap(`.moment:nth-child(${1 + Math.floor(any() * 3)})`);
      else if (what < 0.5) await d.tap('.frame');
      else if (what < 0.6) await d.tap('.toggle');
      else {
        await d.p.mouse.move(s.x + s.w * any(), y);
        await d.p.mouse.down();
        for (let k = 0; k < 6; k++) await d.p.mouse.move(s.x + s.w * any(), y - any() * 200, { steps: 3 });
        await d.p.mouse.up();
      }
      await wait(any() * 300);
    }
    await d.p.evaluate(() => v.jump(7.5));
    const back = await d.until(() => v.state === 'play', 12000);
    await wait(200);
    const r = await right(d);
    say(as, back != null && r.ok && (await moves(d)), 'after all that it goes where it is told, and plays', {
      after: back,
      ...r,
    });
    say(as, !(await never(d)), 'and was never silent about it');
    await d.until(() => v.facts().here === 1, 30000);
    const f = await d.facts();
    say(as, f.here === 1, 'all of it is here in the end', f.here);
  },
  async 'letting go plays from there'(d, as) {
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 40000);
    const s = await d.spot('.film'),
      y = s.y + s.h / 2,
      off = [],
      seen = [];
    for (const share of [0.2, 0.8, 0.45, 0.95, 0.05]) {
      const x = Math.round(s.x + s.w * share),
        to = (x - s.x) / s.w; // whole dots: Safari's engine knows no others for a mouse
      await d.p.mouse.move(s.x + s.w * 0.5, y);
      await d.p.mouse.down();
      await d.p.mouse.move(x, y, { steps: 12 });
      await wait(350);
      const n = await d.shows();
      seen.push(+Math.abs(n / FPS - to * 20).toFixed(2));
      await d.p.mouse.up();
      await d.until(() => v.state === 'play', 3000);
      await wait(120);
      const f = await d.facts();
      off.push(+(f.at - to * 20).toFixed(2));
    }
    say(
      as,
      seen.every(x => x < 0.05),
      'the picture under the finger is the one of that place (seconds off)',
      seen,
    );
    say(
      as,
      off.every(x => x > -0.06 && x < 0.6),
      'and it plays on from there (seconds later)',
      off,
    );
    const n = (await d.notes()).filter(n => n.what === 'dragged');
    say(
      as,
      n.length === 5,
      'pictures shown in each drag, and ms for each',
      n.map(n => [n.pictures, n.each]),
    );
    // a slow one, as a hand does it: how many pictures a second?
    await d.p.mouse.move(s.x + 5, y);
    await d.p.mouse.down();
    const began = Date.now();
    for (let k = 0; k < 120; k++) {
      await d.p.mouse.move(s.x + 5 + (k * (s.w - 10)) / 120, y);
      await wait(Math.max(0, began + k * 16 - Date.now()));
    }
    const took = Date.now() - began;
    await d.p.mouse.up();
    await wait(50);
    const m = (await d.notes()).find(n => n.what === 'dragged'),
      rate = Math.round((m.pictures / took) * 1000);
    // a computer that can't even move the mouse in time (it should take 1.9 s) says nothing about the player
    say(as, took > 2700 && rate <= 20 ? null : rate > 20, 'a slow drag over all of it: pictures a second', {
      rate,
      each: m.each,
      took,
    });
  },
  async 'a phone that is slow to jump'(d, as) {
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 40000);
    const s = await d.spot('.film'),
      y = s.y + s.h / 2;
    await d.p.evaluate(() => {
      // every jump begins 160 ms late, and it is written down whether the soft picture is there
      const x = v.shadowRoot.querySelector('video'),
        real = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
      let t;
      Object.defineProperty(x, 'currentTime', {
        get() {
          return real.get.call(x);
        },
        set(to) {
          clearTimeout(t);
          t = setTimeout(() => real.set.call(x, to), 160);
        },
        configurable: true,
      });
      window.soft = [];
      const c = v.shadowRoot.querySelector('.frame > canvas');
      window.softly = setInterval(() => soft.push(c.classList.contains('on') ? 1 : 0), 20);
    });
    await d.p.mouse.move(s.x + 5, y);
    await d.p.mouse.down();
    await d.p.evaluate(() => {
      soft.length = 0;
    });
    const began = Date.now();
    for (let k = 0; k <= 60; k++) {
      await d.p.mouse.move(Math.round(s.x + 5 + (k * (s.w * 0.7)) / 60), y);
      await wait(Math.max(0, began + k * 20 - Date.now()));
    }
    const soft = await d.p.evaluate(() => soft.splice(0)),
      turns = soft.slice(1).filter((x, i) => x !== soft[i]).length;
    say(
      as,
      soft.reduce((a, b) => a + b, 0) / soft.length > 0.8 && turns < 4,
      'the soft pictures follow the finger, without a flicker',
      { share: +(soft.reduce((a, b) => a + b, 0) / soft.length).toFixed(2), turns },
    );
    await wait(700);
    const n = await d.shows(),
      f = await d.facts(),
      on = await d.p.evaluate(() => soft.at(-1));
    say(as, on === 0 && Math.abs(n / FPS - f.at) < 0.05, 'and the real one is there when it rests', {
      picture: +(n / FPS).toFixed(2),
      at: +f.at.toFixed(2),
    });
    await d.p.mouse.up();
  },
  async 'a computer that is so busy that every jump takes two seconds'(d, as) {
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 40000);
    await d.notes();
    await d.p.evaluate(() => {
      // and one that is told to go somewhere else meanwhile begins again. As a real one it says at once where it is
      // going
      const x = v.shadowRoot.querySelector('video'),
        P = HTMLMediaElement.prototype,
        real = Object.getOwnPropertyDescriptor(P, 'currentTime'),
        of = n => Object.getOwnPropertyDescriptor(P, n).get;
      let t,
        going = null;
      window.asked = 0;
      Object.defineProperty(x, 'currentTime', {
        get() {
          return going ?? real.get.call(x);
        },
        set(to) {
          asked++;
          going = to;
          P.pause.call(x);
          clearTimeout(t);
          t = setTimeout(() => {
            going = null;
            real.set.call(x, to);
            P.play.call(x);
          }, 2100);
        },
        configurable: true,
      });
      Object.defineProperty(x, 'seeking', {
        get() {
          return going != null || of('seeking').call(x);
        },
        configurable: true,
      });
      Object.defineProperty(x, 'readyState', {
        get() {
          return going != null ? 1 : of('readyState').call(x);
        },
        configurable: true,
      });
      x.play = () => (going != null ? Promise.resolve() : P.play.call(x));
    });
    await d.p.evaluate(() => v.jump(12));
    const back = await d.until(() => v.state === 'play' && v.facts().at > 12, 9000),
      n = await d.p.evaluate(() => asked);
    await wait(300);
    const r = await right(d);
    say(as, back != null && r.ok && n < 4, 'it gets there, instead of beginning again and again', {
      after: back,
      asked: n,
      ...r,
    });
    say(as, !(await never(d)), 'and was never silent about it');
  },
  async 'going away and coming back'(d, as) {
    const hide = on =>
      d.p.evaluate(on => {
        Object.defineProperty(document, 'hidden', { value: on, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, on);
    await d.tap('.big');
    await d.until(() => v.state === 'play');
    await wait(700);
    await hide(true);
    await wait(100);
    const a = await d.facts();
    say(as, a.paused, 'it stops while nobody is looking', a.state);
    await hide(false);
    await wait(300);
    const b = await d.facts();
    say(as, b.state === 'pause' && Math.abs(a.at - b.at) < 0.1, 'and waits where it was', [b.state, b.at]);
    await d.tap('.big');
    const back = await d.until(() => v.state === 'play', 5000);
    say(as, back != null && (await moves(d)), 'a tap, and it goes on', { after: back });
  },
  async 'a line that turns slow'(d, as) {
    // it was quick a moment ago: nothing may come beside the piece that is waited for, and nothing may set off that
    // stops again at once. (Clip tall has 0.95 Mbit/s.)
    await d.line('speed-40000');
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 20000);
    await d.p.evaluate(() => {
      v.stop();
      FlickVideo.line.stores.forEach(s => {
        s.here = [];
      });
    });
    await wait(2700);
    await d.line('speed-1500');
    await d.line('lumps-200');
    await d.notes();
    await d.p.evaluate(() => v.play(0));
    const t = await d.until(() => v.state === 'play', 9000);
    await wait(5000);
    const n = await d.notes(),
      stops = n.filter(x => x.e === 'state' && x.state === 'wait').length - 1;
    say(as, t != null && t < 1500 && stops <= 0, 'it begins in good time, and runs without a stop', {
      after: t,
      stops,
      at: (await d.facts()).at,
    });
  },
  async 'a line slower than the film'(d, as) {
    await d.line('speed-600');
    await d.line('lumps-150');
    await d.p.evaluate(() => {
      v.stop();
      FlickVideo.line.stores.forEach(s => {
        s.here = [];
      });
      window.said = [];
      setInterval(() => {
        const s = v.facts().says;
        if (s && s !== said[said.length - 1]) said.push(s);
      }, 60);
    });
    await wait(300);
    const t0 = Date.now(),
      runs = [];
    let on = null;
    await d.p.evaluate(() => v.play(0));
    while (Date.now() - t0 < 16000) {
      const f = await d.facts();
      if (f.state === 'play') {
        if (on === null) on = f.at;
        runs[runs.length - (runs.open ? 1 : 0)] = +(f.at - on).toFixed(2);
        runs.open = true;
      } else if (runs.open) {
        runs.open = false;
        on = null;
      }
      await wait(50);
    }
    const whole = runs.open ? runs.slice(0, -1) : runs;
    say(
      as,
      runs.length > 0 && runs.length <= 4 && whole.every(r => r > 1.2),
      'a few waits that are long enough, not a stop every half a second',
      runs,
    );
    const said = await d.p.evaluate(() => window.said),
      percent = said.map(s => +(/(\d+)%/.exec(s) || [])[1]).filter(x => x >= 0);
    say(
      as,
      percent.length > 4 && percent.some(p => p > 50),
      'and it says how far it is, all the while',
      said.slice(0, 12).join(' | '),
    );
  },
  async 'a quick line whose ends are told late'(d, as) {
    // the last byte of a piece is here a moment before the line says that this was all: nothing more may be waited
    // for, and nothing that has come may lie beside the <video>
    await d.p.evaluate(() => {
      const real = FlickVideo.line.fetch;
      FlickVideo.line.fetch = async (u, h) => {
        const r = await real(u.replace(/\/line-[^/]+/, ''), h);
        if (!/\.m4s/.test(u)) return r;
        const all = new Uint8Array(await r.arrayBuffer());
        let told = 0;
        return new Response(
          new ReadableStream(
            {
              async pull(c) {
                if (!told++) return c.enqueue(all);
                await new Promise(r => setTimeout(r, 12));
                c.close();
              },
            },
            { highWaterMark: 0 },
          ),
        );
      };
      const l = FlickVideo.line;
      [...l.running].forEach(j => l.drop(j));
      l.stores.forEach(s => {
        s.here = [];
      });
      Object.assign(l, { reply: 5, rate: 20000 }); // what was coming over the slow line is let go
    });
    await d.notes();
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 20000);
    const soon = await d.until(() => v.facts().fed.length === v.facts().pieces.length, 400);
    say(
      as,
      soon != null,
      'all that has come is with the <video>',
      soon ?? (await d.p.evaluate(() => `${v.facts().fed.length} of ${v.facts().pieces.length}`)),
    );
    await d.until(() => v.facts().at > 2.5, 9000);
    const n = (await d.notes()).filter(
      x => x.what === 'went on' || (x.e === 'state' && x.state === 'wait' && x.at > 0.2),
    );
    say(as, !n.length, 'and it plays its first seconds without a stop', n);
  },
  async 'the phone takes back what it was given'(d, as) {
    await d.tap('.big');
    await d.until(() => v.facts().here === 1, 40000);
    await d.p.evaluate(async () => {
      const f = v._feed,
        b = f.buffer;
      while (b.updating) await new Promise(r => setTimeout(r, 5));
      if (f.source.readyState === 'ended') {
        b.appendWindowEnd = Infinity;
      }
      b.remove(8, 20);
      await new Promise(r => b.addEventListener('updateend', r, { once: true }));
      f.check();
    });
    await d.p.evaluate(() => v.jump(12));
    const back = await d.until(() => v.state === 'play', 4000);
    await wait(200);
    const r = await right(d);
    say(as, back != null && r.ok, 'it hands it over again, from memory', { after: back, ...r });
  },
  async 'stopped, begun and taken away at any moment'(d, as) {
    for (let i = 0; i < 12; i++) {
      await d.p.evaluate(i => {
        v.play(i);
        if (i % 3 === 1) v.stop();
        if (i % 3 === 2) {
          const box = v.parentNode;
          v.remove();
          box.append(v);
        }
        if (i === 7) v.video = { ...v.video };
      }, i);
      await wait(37 * (i % 5));
    }
    await wait(300);
    await d.p.evaluate(() => v.play(4));
    const back = await d.until(() => v.state === 'play', 8000);
    await wait(200);
    const r = await right(d);
    say(as, back != null && r.ok, 'it still plays', { after: back, ...r });
  },
  async 'no copy in pieces, and no video at all'(d, as) {
    await d.p.evaluate(() => {
      v.video = { ...v.video, index: '/clips/none/index.json' };
    });
    await wait(300);
    await d.p.evaluate(() => v.play());
    const a = await d.until(() => v.state === 'play', 15000),
      f = await d.facts();
    say(as, a != null && f.kind === 'plain', 'without the index it plays the ordinary file', {
      after: a,
      kind: f.kind,
    });
    await d.p.evaluate(() => {
      const s = v.shadowRoot;
      v.jump(12);
    });
    const j = await d.until(() => v.state === 'play', 15000);
    await wait(200);
    const r = await right(d);
    say(as, j != null && r.ok, 'and jumps in it', { after: j, ...r });
    await d.p.evaluate(() => {
      v.video = { index: '/clips/none/index.json', width: 464, height: 832, seconds: 20 };
    });
    await wait(200);
    await d.p.evaluate(() => v.play());
    await wait(1500);
    const g = await d.facts();
    say(as, g.state === 'trouble' && !!g.says, 'with neither it says so', [g.state, g.says]);
  },
  async 'broken pieces'(d, as) {
    await d.p.evaluate(() => {
      const fetch = FlickVideo.line.fetch;
      FlickVideo.line.fetch = async (u, h) =>
        /-5\.m4s/.test(u)
          ? new Response(new Uint8Array(await (await fetch(u, h)).arrayBuffer()).map((x, i) => (i % 7 ? x : 0)))
          : fetch(u, h);
    });
    await d.p.evaluate(() => v.play(4.2));
    await wait(4000);
    const f = await d.facts();
    const m = await moves(d);
    say(as, m || f.state === 'end', 'a piece that is rubbish: it goes over to the ordinary file, or past it', {
      state: f.state,
      kind: f.kind,
      at: f.at,
    });
  },
  async 'a copy that was made again'(d, as) {
    // the browser has stored the pieces of the old one, and the new ones have the same names (as they had until 1.0)
    const from = path.join(MADE, 'uneven'),
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-kept-')),
      { server } = await up();
    fs.cpSync(from, dir, { recursive: true });
    server.place(`/kept/${path.basename(dir)}`, dir);
    const at = `/kept/${path.basename(dir)}/`;
    const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')),
      file = n => path.join(dir, index.pieces.name.replace('{n}', n)),
      old = d.p;
    try {
      const go = async p => {
        await p.goto(`http://127.0.0.1:${(await up()).port}/test/page.html`);
        await p.waitForFunction(() => window.ready);
        await p.evaluate(at => {
          v.src = at;
        }, at);
        await p.evaluate(() => v.play());
      };
      await go(d.p);
      await d.until(() => v.facts().here === 1);
      index.pieces.bytes = index.pieces.bytes.map((_, n) => {
        fs.appendFileSync(
          file(n),
          Buffer.concat([Buffer.from([0, 0, 0, 8 + n]), Buffer.from('free'), Buffer.alloc(n)]),
        );
        return fs.statSync(file(n)).size;
      });
      fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index));
      d.p = await d.p.context().newPage();
      await go(d.p);
      const t = await d.until(() => v.facts().at > 1 && v.facts().here === 1, 8000),
        f = await d.facts();
      say(
        as,
        t != null && f.kind === 'pieces',
        'pieces of the old one lie in the browser: it asks past them, and plays',
        { after: t, kind: f.kind, at: f.at },
      );
      await d.p.close();
      fs.writeFileSync(
        path.join(dir, 'index.json'),
        JSON.stringify({ ...index, pieces: { ...index.pieces, bytes: index.pieces.bytes.map(b => b + 5) } }),
      );
      d.p = await old.context().newPage();
      await go(d.p);
      const u = await d.until(() => v.facts().at > 1, 15000),
        g = await d.facts();
      say(
        as,
        u != null && g.kind === 'plain',
        'the index and the pieces do not belong together at all: it plays the ordinary file',
        { after: u, kind: g.kind },
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
};
const jobs = [];
for (const as of only)
  for (const [name, test] of Object.entries(tests)) {
    if (some.length && !some.every(w => name.includes(w))) continue;
    jobs.push(async () => {
      let d;
      try {
        d = await open(as, { line: '4000-250' });
        await watch(d);
        await wait(500);
        console.log(`      ${as.padEnd(8)} · ${name}`);
        await test(d, as);
        if (
          d.wrong.filter(
            w => !/404|503|Failed to load|connection|access control|Not Found|corrupt or truncated/i.test(w),
          ).length
        )
          say(as, false, `${name}: errors on the page`, d.wrong);
      } catch (e) {
        say(as, false, name, String(e.stack || e).slice(0, 400));
      } finally {
        d && (await d.close());
      }
    });
  }
// a few at a time, so that a busy computer isn't taken for a slow player
(async () => {
  const lanes = [...Array(+process.env.LANES || 4)].map(async () => {
    while (jobs.length) await jobs.shift()();
  });
  await Promise.all(lanes);
  done();
})();
