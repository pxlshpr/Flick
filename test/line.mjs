// What is fetched, in which order, on lines of every kind: no browser, and in made-up time, so it takes a second and
// says the same every time.
//
//   node test/line.mjs [path/to/flick.js] [--table]          --table shows every line's figures; another flick.js can be given to compare with
//
// A film of 20 seconds is begun (or jumped in) on a line that behaves in a certain way, and is "played" as a phone
// plays it: it begins when something is there, stands still when nothing more is, and goes on when a little has come.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* ----- made-up time ----- */
let time = 0,
  count = 0,
  timers = [];
const breathe = setImmediate,
  settle = async () => {
    for (let i = 0; i < 4; i++) await new Promise(r => breathe(r));
  };
Object.defineProperty(globalThis, 'performance', { value: { now: () => time }, configurable: true });
const later = (f, ms, every) => {
    timers.push({ at: time + Math.max(0, +ms || 0), n: ++count, f, every });
    return count;
  },
  forget = n => {
    timers = timers.filter(t => t.n !== n);
  };
globalThis.setTimeout = (f, ms) => later(f, ms);
globalThis.setInterval = (f, ms) => later(f, ms, Math.max(1, ms));
globalThis.clearTimeout = globalThis.clearInterval = forget;
async function pass(until) {
  for (;;) {
    await settle();
    timers.sort((a, b) => a.at - b.at || a.n - b.n);
    const t = timers[0];
    if (!t || t.at > until) break;
    timers.shift();
    time = Math.max(time, t.at);
    if (t.every) timers.push({ ...t, at: time + t.every });
    t.f();
  }
  time = until;
}

globalThis.document = { baseURI: 'http://x/' };

/* ----- a line: everything on it shares the one pipe evenly, and it may come in lumps ----- */
class Pipe {
  constructor({ kbit, reply, lumps = 0 }) {
    Object.assign(this, {
      kbit: typeof kbit === 'function' ? kbit : () => kbit,
      reply,
      lumps,
      going: [],
      asked: [],
      born: time,
      turn: 0,
    });
    this.beat = setInterval(() => this.move(), 5);
  }
  fetch(url, { signal }) {
    const n = +/(\d+)\.m4s/.exec(url)[1],
      g = { n, left: SIZE(n), from: time + this.reply, ready: 0, wake: null, over: false };
    this.going.push(g);
    this.asked.push({ n, at: time - this.born });
    return new Promise((yes, no) => {
      const gone = () => {
        g.over = true;
        this.going = this.going.filter(x => x !== g);
        const e = signal.reason || new Error('aborted');
        no(e);
        if (g.wake) g.wake.no(e);
      };
      signal.addEventListener('abort', gone, { once: true });
      g.answer = () => {
        g.answer = null;
        yes({
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: () =>
                new Promise((yes, no) => {
                  g.wake = { yes, no };
                  this.hand(g);
                }),
            }),
          },
        });
      };
    });
  }
  move() {
    let room = (this.kbit(time - this.born) / 8) * 5;
    const on = this.going.filter(g => time >= g.from);
    while (room > 0 && on.some(g => g.left > 0)) {
      const g = on[this.turn++ % on.length];
      if (g.left > 0) {
        const n = Math.min(1400, g.left, Math.ceil(room));
        g.left -= n;
        g.ready += n;
        room -= n;
      }
    }
    if (!this.lumps || Math.floor((time - this.born) / this.lumps) !== Math.floor((time - this.born - 5) / this.lumps))
      for (const g of on) {
        if (g.answer && g.ready) g.answer();
        this.hand(g);
      }
  }
  hand(g) {
    if (!g.wake || (!g.ready && g.left) || g.over) return;
    const { yes } = g.wake;
    g.wake = null;
    if (g.ready) {
      const value = new Uint8Array(g.ready);
      g.ready = 0;
      yes({ done: false, value });
    } else {
      g.over = true;
      this.going = this.going.filter(x => x !== g);
      yes({ done: true });
    }
  }
  shut() {
    clearInterval(this.beat);
  }
}

/* ----- the film ----- */
const PIECES = 20,
  KBIT = 1900,
  SIZE = n => Math.round((KBIT / 8) * 1000 * [1.35, 0.8, 1, 0.9, 1.1, 0.85][n % 6]); // no two pieces weigh the same
const INDEX = {
  flick: 1,
  seconds: PIECES,
  type: 'video/mp4',
  open: '',
  pieces: {
    name: '{n}.m4s',
    at: Array.from({ length: PIECES }, (_, n) => n),
    bytes: Array.from({ length: PIECES }, (_, n) => SIZE(n)),
  },
};

let fresh = 0;
/** One go: thinks is what the player believed of the line before; to is the second it is sent to (0: a start); ahead
 *  is how many pieces were fetched before. */
async function go(file, { thinks, to = 0, most = 30000, ahead: ahead0 = 0, ...how }) {
  const { FlickVideo } = await import(`${pathToFileURL(path.resolve(file)).href}?${++fresh}`),
    { line, Store } = FlickVideo,
    pipe = new Pipe(how),
    t0 = time;
  line.fetch = (u, h) => pipe.fetch(u, h);
  if (thinks)
    Object.assign(line, thinks, thinks.sure ? { last: time - thinks.ago, lately: [[60, 60 * thinks.rate]] } : {});
  const s = Store.of({ index: { ...INDEX, key: 'film' + fresh }, base: 'http://x/' });
  line.front = s;
  s.focus = s.piece(to);
  for (let n = 0; n < ahead0; n++) s.here[s.focus + n] = new Uint8Array(SIZE(s.focus + n));
  line.sync(true);
  const got = { began: null, whole: null, lead: null, stops: 0, stood: 0, beside: 0 };
  let at = to,
    on = false,
    dry = 0;
  const has = () => {
    let n = s.piece(at);
    while (n < PIECES && s.here[n]) n++;
    return Math.min(PIECES, n + (n < PIECES && n <= s.piece(at) + 1 ? s.had(n) : 0)) - at;
  }; // seconds in hand
  while (time - t0 < most && at < PIECES - 0.02) {
    await pass(time + 10);
    s.focus = s.piece(at);
    const ahead = has();
    if (got.whole === null) {
      if (s.here[s.piece(to)]) got.whole = time - t0;
      else got.beside = Math.max(got.beside, pipe.going.filter(g => g.n !== s.piece(to)).length);
    }
    if (!on) {
      if (
        (ahead > (got.began === null ? 0.06 : 0.3) || at + ahead > PIECES - 0.05) &&
        !(s.lacks && s.lacks(at, got.stops ? 2 : ahead0 ? 0.6 : 1.2, at > 0.2 ? 0.3 : 0).lack > 0)
      ) {
        on = true;
        if (got.began === null) got.began = time - t0;
        else got.stood += time - dry;
      }
    } else if (ahead <= 0.02) {
      on = false;
      dry = time;
      got.stops++;
    }
    if (on) at += Math.min(0.01, ahead);
    if (got.lead === null && s.at.every((x, n) => x < to || x >= to + 8 || s.here[n])) got.lead = time - t0;
    if (at - to > (how.watch || 8)) break;
  }
  pipe.shut();
  for (const j of [...line.running]) line.drop(j);
  clearInterval(line.pulse);
  clearTimeout(line.timer);
  await settle();
  timers = [];
  return {
    began: got.began,
    whole: got.whole,
    lead: got.lead,
    stops: got.stops,
    stood: Math.round(got.stood),
    beside: got.beside,
    asked: pipe.asked.length,
  };
}

const FAST = { rate: 5000, reply: 60 },
  SLOW = { rate: 80, reply: 400 };
const waves = (a, b, ms) => t => (Math.floor(t / ms) % 2 ? b : a);
/** Between a fifth of it and twice as much, another one every 300 ms. */
const any = about => {
  let seed = 11;
  const r = Array.from({ length: 400 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  return t => about * (0.2 + 1.8 * r[Math.floor(t / 300) % 400]);
};
/* want: it begins within, its first piece is whole within, eight seconds of it are here within (ms), and at most so
   many stops, that long all together */
const lines = {
  'steady, 4 Mbit/s': { want: [360, 960, 4300, 0, 0], kbit: 4000, reply: 250 },
  'steady, 4 Mbit/s, a jump': {
    want: [400, 730, 4300, 0, 0],
    kbit: 4000,
    reply: 250,
    to: 11,
    thinks: { rate: 480, reply: 255 },
  },
  'quick, 50 Mbit/s': { want: [80, 130, 500, 0, 0], kbit: 50000, reply: 60 },
  'quick, but thought slow': { want: [80, 130, 500, 0, 0], kbit: 50000, reply: 60, thinks: SLOW },
  'turned slow, 3 Mbit/s': { want: [360, 1200, 6000, 0, 0], kbit: 3000, reply: 250, thinks: FAST },
  'turned slow, 3 Mbit/s, in lumps': {
    want: [700, 1300, 6500, 0, 0],
    kbit: 3000,
    reply: 250,
    lumps: 200,
    thinks: FAST,
  },
  'turned slow, 2.2 Mbit/s, in lumps': {
    want: [1100, 1600, 8800, 1, 400],
    kbit: 2200,
    reply: 300,
    lumps: 250,
    thinks: FAST,
  },
  'turned slow, 2.2 Mbit/s, in lumps, a jump': {
    want: [900, 1350, 8800, 1, 600],
    kbit: 2200,
    reply: 300,
    lumps: 250,
    to: 11,
    thinks: FAST,
  },
  'its first second fetched ahead': { want: [30, 30, 4000, 0, 0], kbit: 4000, reply: 250, ahead: 1 },
  'its first second fetched ahead, turned slow': {
    want: [30, 30, 8800, 2, 900],
    kbit: 2200,
    reply: 300,
    ahead: 1,
    thinks: { ...FAST, sure: true, ago: 9000 },
  },
  'turned slow while nobody looked, 3 Mbit/s': {
    want: [360, 1200, 6000, 0, 0],
    kbit: 3000,
    reply: 250,
    thinks: { ...FAST, sure: true, ago: 9000 },
  },
  'turned slow this very moment, 3 Mbit/s': {
    want: [400, 1500, 6000, 1, 400],
    kbit: 3000,
    reply: 250,
    thinks: { ...FAST, sure: true, ago: 300 },
  },
  'turns slow while it plays, 20 to 2.8 Mbit/s': {
    want: [200, 300, 6500, 1, 500],
    kbit: t => (t < 420 ? 20000 : 2800),
    reply: 120,
    lumps: 40,
  },
  'slower than the film, 1.2 Mbit/s': {
    want: [3300, 2700, 14500, 1, 3500],
    kbit: 1200,
    reply: 300,
    lumps: 150,
    thinks: FAST,
  },
  'up and down, 8 and 1 Mbit/s': { want: [320, 620, 3800, 0, 0], kbit: waves(8000, 1000, 1500), reply: 200 },
  'down and up, 1 and 8 Mbit/s': {
    want: [1700, 1800, 5300, 0, 0],
    kbit: waves(1000, 8000, 1500),
    reply: 200,
    thinks: FAST,
  },
  'as fast as the film, 2 Mbit/s': { want: [800, 1700, 8400, 0, 0], kbit: 2000, reply: 250 },
  'a weak one, 0.6 Mbit/s': { want: [6000, 5000, 28000, 3, 20000], kbit: 600, reply: 500, lumps: 100, most: 60000 },
  'never the same, about 3 Mbit/s': {
    want: [500, 1500, 7000, 1, 400],
    kbit: any(3000),
    reply: 280,
    lumps: 60,
    thinks: FAST,
  },
  'never the same, about 3 Mbit/s, a jump': {
    want: [500, 1050, 6500, 0, 0],
    kbit: any(3000),
    reply: 280,
    lumps: 60,
    to: 11,
    thinks: FAST,
  },
  'never the same, about 6 Mbit/s': { want: [420, 840, 3600, 0, 0], kbit: any(6000), reply: 200, lumps: 40 },
  'nothing for 3 seconds in between': {
    want: [280, 740, 6100, 1, 1000],
    kbit: t => (t > 1200 && t < 4200 ? 0 : 6000),
    reply: 150,
  },
};
const args = process.argv.slice(2),
  files = args.filter(a => !a.startsWith('--'));
if (!files.length) files.push(path.join(import.meta.dirname, '../flick.js'));
const all = [];
for (const [name, how] of Object.entries(lines)) {
  const r = [];
  for (const f of files) r.push(await go(f, how));
  all.push([name, how.want, r]);
}
if (args.includes('--table') || files.length > 1)
  for (const [name, , r] of all)
    console.log(
      name.padEnd(44),
      r
        .map(
          x =>
            `begins ${String(x.began).padStart(4)}, first piece ${String(x.whole).padStart(4)}, eight ${String(x.lead).padStart(5)}, stops ${String(x.stops).padStart(2)} ${String(x.stood).padStart(5)} ms`,
        )
        .join('  |  '),
    );
else {
  let bad = 0;
  for (const [name, want, [x]] of all) {
    const got = [x.began, x.whole, x.lead, x.stops, x.stood],
      over = got.some((g, i) => g === null || g > want[i]);
    bad += over;
    console.log(
      `${over ? 'WRONG' : 'ok   '} ${name.padEnd(44)} begins, first piece, eight of them, stops, standing: ${got.join(', ')}${over ? '   at most ' + want.join(', ') : ''}`,
    );
  }
  console.log(bad ? `${bad} wrong` : `all ${all.length} well`);
  process.exitCode = bad ? 1 : 0;
}
