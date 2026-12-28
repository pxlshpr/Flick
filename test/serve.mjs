// The server behind the tests and the page to try it on. Node only, nothing to install.
//
//   node test/serve.mjs --port 8536 --host 127.0.0.1 --at /=. --at /clips=/path/to/made --log /path/to/log.jsonl
//
// Any address can be asked for over a poor line by putting the line in front of it:
// /line-4000-250/clips/tall/index.json comes at 4000 kbit/s with a quarter of a second before each answer, everything
// on that line sharing the one pipe, as on a real one. /line-4000-250-NAME/… is a line of its own (one for each phone
// or test). A line can be cut and mended: POST /line-4000-250-NAME/!cut (nothing answers and nothing more arrives),
// !mend, !refuse (answers 503), !lose (hangs up). It can change while it is used, too: !speed-1500 (kbit/s from now
// on), !lumps-200 (whatever comes, comes in lumps, so many ms apart; !lumps-0 is smooth again).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2),
  said = {},
  roots = [];
for (let i = 0; i < args.length; i += 2)
  args[i] === '--at' ? roots.push(args[i + 1].split('=')) : (said[args[i].slice(2)] = args[i + 1]);
roots.sort((a, b) => b[0].length - a[0].length);
const KINDS = {
  webmanifest: 'application/manifest+json',
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  cjs: 'text/javascript',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  m4s: 'video/mp4',
  woff2: 'font/woff2',
  md: 'text/plain; charset=utf-8',
  ts: 'text/plain; charset=utf-8',
};
const lines = new Map();
const wait = ms => new Promise(r => setTimeout(r, ms));

class Line {
  // one pipe: what is sent on it takes turns, a kilobyte or so at a time
  constructor(kbit, ms) {
    this.rate = kbit * 125;
    this.ms = ms;
    this.free = 0;
    this.lumps = 0;
    this.state = 'mend';
    this.waiting = [];
  }
  async room(bytes, after = performance.now()) {
    // Resolves when these bytes would have arrived at the other end, with that time: what follows them starts from
    // there. From when this computer got round to it, a busy one would make every line slower than its name.
    while (this.state === 'cut') {
      await new Promise(r => this.waiting.push(r));
      after = performance.now();
    }
    const now = performance.now(),
      there = (this.free = Math.max(after, now - 200, this.free) + (bytes / this.rate) * 1000);
    if (there - now > 2) await wait(there - now);
    return there;
  }
  set(state) {
    const [, what, n] = /^(speed|lumps)-(\d+)$/.exec(state) || [];
    if (what) {
      if (what === 'speed') {
        this.rate = n * 125;
        this.free = Math.min(this.free, performance.now());
      } else this.lumps = +n;
      return;
    }
    this.state = state;
    if (state !== 'cut') this.waiting.splice(0).forEach(r => r());
  }
}
const lineOf = name => {
  if (!lines.has(name)) {
    const [, kbit, ms] = name.split('-');
    lines.set(name, new Line(+kbit || 4000, +ms || 0));
  }
  return lines.get(name);
};

let watched = null; // every bit that is sent, and when: test/compare.cjs draws it
export const watch = on => {
  const was = watched;
  watched = on ? [] : null;
  return was;
};
export const counts = {}; // how often each address was asked for: the tests look at this
const server = http.createServer(async (q, a) => {
  let url = decodeURIComponent(new URL(q.url, 'http://x').pathname),
    line = null,
    gone = false;
  const over = new Promise(r =>
    a.on('close', () => {
      gone = true;
      r();
    }),
  );
  a.on('error', () => {});
  q.on('error', () => {});
  // as a real host would have it: a piece may be stored for good. Everywhere else nothing is, so that a test measures
  // the line
  const kept = /^\/kept\/.*\.m4s$/.test(url) ? 'public, max-age=31536000, immutable' : 'no-store';
  const heads = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': kept, 'Timing-Allow-Origin': '*' };
  const say = (code, words = '', more = {}) => {
    a.writeHead(code, { ...heads, 'Content-Type': 'text/plain', ...more });
    a.end(words);
  };
  if (q.method === 'OPTIONS')
    return say(204, '', { 'Access-Control-Allow-Headers': 'Range, Content-Type', 'Access-Control-Max-Age': '86400' });
  const m = /^\/(line-\d+-\d+(?:-[\w.]+)?)(\/.*)$/.exec(url);
  if (m) {
    line = lineOf(m[1]);
    url = m[2];
    if (url.startsWith('/!') && q.method === 'POST') {
      line.set(url.slice(2));
      return say(200, 'ok');
    }
  }
  if (url === '/log' && q.method === 'POST' && said.log) {
    // what a phone says about how it went, a line of JSON each
    let body = '';
    for await (const c of q) {
      body += c;
      if (body.length > 2e5) return q.destroy();
    }
    const when = new Date().toISOString(),
      from = q.socket.remoteAddress;
    try {
      fs.appendFileSync(
        said.log,
        []
          .concat(JSON.parse(body))
          .map(x => JSON.stringify({ when, from, ...x }) + '\n')
          .join(''),
      );
    } catch {
      return say(400);
    }
    return say(200, 'ok');
  }
  if (url === '/counts') return say(200, JSON.stringify(counts));
  if (q.method !== 'GET' && q.method !== 'HEAD') return say(405);
  const root = roots.find(([at]) => url === at || url.startsWith(at === '/' ? '/' : at + '/'));
  if (!root) return say(404);
  let file =
    url === root[0]
      ? path.resolve(root[1])
      : // --at can name one file as well
        path.join(path.resolve(root[1]), path.normalize('/' + url.slice(root[0].length)));
  let stat;
  try {
    stat = fs.statSync(file);
    if (stat.isDirectory() && !url.endsWith('/')) return say(301, '', { Location: (m ? '/' + m[1] : '') + url + '/' });
    if (stat.isDirectory()) {
      file = path.join(file, 'index.html');
      stat = fs.statSync(file);
    }
  } catch {
    return say(404, 'not here');
  }
  if (/\/\.[^/]/.test(file.slice(path.resolve(root[1]).length))) return say(404);
  counts[url] = (counts[url] || 0) + 1;
  if (line) {
    await wait(line.ms);
    if (line.state === 'cut') await line.room(0);
    if (line.state === 'refuse') return say(503, 'not now');
    if (line.state === 'lose' || gone) return q.socket.destroy();
  }
  let from = 0,
    to = stat.size - 1,
    code = 200;
  const r = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
  if (r && (r[1] || r[2])) {
    [from, to] = r[1] ? [+r[1], Math.min(to, r[2] ? +r[2] : to)] : [Math.max(0, stat.size - r[2]), to];
    if (from > to) return say(416);
    code = 206;
    heads['Content-Range'] = `bytes ${from}-${to}/${stat.size}`;
  }
  a.writeHead(code, {
    ...heads,
    'Accept-Ranges': 'bytes',
    'Content-Type': KINDS[path.extname(file).slice(1)] || 'application/octet-stream',
    'Content-Length': to - from + 1,
  });
  if (q.method === 'HEAD' || from > to) return a.end();
  const held = [];
  let due = null, // what has come over a line that hands things over in lumps
    there; // when the last of it had arrived
  const body = fs.createReadStream(file, { start: from, end: to, highWaterMark: line ? 4096 : 65536 });
  try {
    for await (const part of body) {
      if (gone) break;
      if (line) {
        there = await line.room(part.length, there);
        if (line.state === 'lose') return q.socket.destroy();
      }
      if (watched) {
        watched.push({ at: performance.timeOrigin + performance.now(), url, from, bytes: part.length });
        from += part.length;
      }
      if (line && line.lumps) {
        held.push(part);
        due ||= wait(line.lumps - (performance.now() % line.lumps)).then(() => {
          due = null;
          for (const p of held.splice(0)) a.write(p);
        });
        continue;
      }
      if (!a.write(part)) await Promise.race([over, new Promise(r => a.once('drain', r))]);
    }
  } catch {
    q.socket.destroy();
  }
  if (due) await due;
  a.end();
});
server.keepAliveTimeout = 60000;
export const listen = (port = +said.port || 8536, host = said.host || '127.0.0.1') =>
  new Promise(r => server.listen(port, host, () => r(server.address().port)));
export const place = (at, dir) => {
  roots.push([at, dir]);
  roots.sort((a, b) => b[0].length - a[0].length);
};
export const shut = () => {
  server.closeAllConnections();
  server.close();
};
if (import.meta.url === 'file://' + fs.realpathSync(process.argv[1])) console.log('on', await listen());
