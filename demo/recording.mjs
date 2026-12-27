// What `node test/compare.cjs FILM --record DIR` has written down, made ready for the page for developers: which seconds of
// the film came when, what was on the screen, and the screens themselves on two sheets of small pictures.
//   node demo/recording.mjs DIR        writes demo/recording/recording.json, own.jpg and flick.jpg
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [from] = process.argv.slice(2),
  out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'recording'),
  trace = JSON.parse(fs.readFileSync(path.join(from, 'trace.json'), 'utf8')),
  ffmpeg = process.env.FFMPEG || 'ffmpeg',
  LAST = 4800, // ms after the tap
  STEP = 80, // between two pictures of a screen
  [W, H] = [270, 480];
const r3 = x => +x.toFixed(3);

/* which second of the film a byte belongs to */
const packets = JSON.parse(
  execFileSync(
    process.env.FFPROBE || 'ffprobe',
    ['-v', 'error', '-of', 'json', '-select_streams', 'v', '-show_entries', 'packet=pts_time,pos,size,flags'].concat(
      path.join(from, 'ordinary.mp4'),
    ),
    { maxBuffer: 1e9 },
  ),
).packets;
const pos = packets.map(p => +p.pos),
  one = trace.seconds / packets.length,
  keys = packets.filter(p => p.flags.includes('K')).map(p => r3(+p.pts_time));
/** In the order in which they lie in the file, which is what the line carries. */
const ofFile = byte => {
  if (byte < pos[0]) return null;
  let i = pos.findIndex(p => p > byte) - 1;
  if (i < 0) i = pos.length - 1;
  return Math.min(trace.seconds, (i + Math.min(1, (byte - pos[i]) / +packets[i].size)) * one);
};
const { at, bytes } = trace.pieces,
  ofPiece = (n, byte) => at[n] + ((at[n + 1] ?? trace.seconds) - at[n]) * (byte / bytes[n]);

/** The corners of a line of points [ms, second]: whatever lies within `off` seconds of a straight stretch goes. */
const corners = (list, off) => {
  if (list.length < 3) return list;
  const [a, z] = [list[0], list[list.length - 1]];
  let worst = 0,
    at = 0;
  list.forEach(([ms, s], i) => {
    const d = Math.abs(a[1] + ((z[1] - a[1]) * (ms - a[0])) / (z[0] - a[0] || 1) - s);
    if (d > worst) [worst, at] = [d, i];
  });
  return worst <= off ? [a, z] : [...corners(list.slice(0, at + 1), off).slice(0, -1), ...corners(list.slice(at), off)];
};
const tidy = (list, off) => corners(list, off).map(([ms, s]) => [Math.round(ms), r3(s)]);

/** What came, as strokes: each a line of points [ms, second], one for every request. */
const strokes = (came, second) => {
  const all = [];
  for (const [ms, file, first, n] of came) {
    if (ms > LAST) break;
    const a = second(file, first),
      b = second(file, first + n);
    if (a == null) continue;
    const s = all.slice(-4).find(s => Math.abs(s[s.length - 1][1] - a) < 0.02 && ms - s[s.length - 1][0] < 330);
    if (s) s.push([ms, b]);
    else
      all.push([
        [ms - 8, a],
        [ms, b],
      ]);
  }
  return all.map(s => tidy(s, 0.12));
};
/** Where the film stood on the screen. */
const stood = pictures =>
  tidy(
    pictures.filter(([ms]) => ms > 0 && ms <= LAST),
    0.06,
  );

const told = {
  seconds: trace.seconds,
  to: trace.to,
  line: trace.line,
  engine: trace.engine,
  last: LAST,
  step: STEP,
  w: W,
  h: H,
};
for (const what of ['own', 'flick']) {
  const t = trace[what],
    dir = path.join(from, what),
    shots = fs
      .readdirSync(dir)
      .map(f => [+f.slice(0, -4), path.join(dir, f)])
      .sort((a, b) => a[0] - b[0]),
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-reel-')),
    crop = t.picture; // where the picture is on the screen
  const frames = [],
    show = [];
  let last = null;
  for (let ms = 0; ms <= LAST; ms += STEP) {
    // the last one that had been taken by then
    const shot = shots.filter(([at]) => at <= Math.max(ms, shots[0][0])).pop()[1];
    if (shot !== last) {
      const small = execFileSync(
        ffmpeg,
        ['-v', 'error', '-i', shot, '-vf', `crop=${crop.join(':')},scale=32:56,format=gray`, '-f', 'rawvideo', '-'],
        { maxBuffer: 1e8 },
      );
      const was = frames[frames.length - 1],
        off = was ? small.reduce((sum, x, i) => sum + Math.abs(x - was.small[i]), 0) / small.length : 99;
      if (off > 0.35) frames.push({ shot, small });
      last = shot;
    }
    show.push(frames.length - 1);
  }
  frames.forEach(({ shot }, i) =>
    fs.symlinkSync(path.resolve(shot), path.join(work, `${String(i).padStart(4, '0')}.jpg`)),
  );
  const across = Math.min(10, frames.length),
    down = Math.ceil(frames.length / across),
    sheet = path.join(out, `${what}.jpg`);
  execFileSync(
    ffmpeg,
    ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(work, '%04d.jpg')].concat(
      ['-vf', `crop=${crop.join(':')},scale=${W}:${H}:flags=lanczos,tile=${across}x${down}`, '-frames:v', '1'],
      ['-pix_fmt', 'yuvj420p', '-q:v', '7', sheet],
    ),
  );
  fs.rmSync(work, { recursive: true, force: true });
  told[what] = {
    ms: t.ms,
    first: Math.round(t.pictures.find(([ms]) => ms > 0)[0]),
    came: strokes(t.came, what === 'own' ? (_, b) => ofFile(b) : (f, b) => ofPiece(+/-(\d+)\.m4s$/.exec(f)[1], b)),
    stood: stood(t.pictures),
    keys: what === 'own' ? keys : trace.keys.map(r3),
    across,
    show,
  };
  console.log(
    `${what}: it moves after ${t.ms} ms; ${told[what].came.length} strokes, ${told[what].stood.length} points, ${frames.length} pictures, ${(fs.statSync(sheet).size / 1000).toFixed(0)} KB`,
  );
}
fs.writeFileSync(path.join(out, 'recording.json'), JSON.stringify(told));
