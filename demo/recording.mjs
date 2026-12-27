// What `node test/compare.cjs FILM --record DIR` has written down, made ready for the page for developers: which seconds of
// the film came when, what was on the screen, and the screens themselves on two sheets of small pictures.
//   node demo/recording.mjs DIR        writes demo/recording/recording.json, own.webp and flick.webp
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

/** What came, as strokes: [from ms, to ms, from second, to second]. */
const strokes = (came, second) => {
  const all = [];
  for (const [ms, file, first, n] of came) {
    if (ms > LAST) break;
    const a = second(file, first),
      b = second(file, first + n);
    if (a == null) continue;
    const s = all.slice(-4).find(s => Math.abs(s[3] - a) < 0.02 && ms - s[1] < 330);
    if (s) [s[1], s[3]] = [ms, b];
    else all.push([ms - 8, ms, a, b]);
  }
  return all.map(s => [Math.round(s[0]), Math.round(s[1]), r3(s[2]), r3(s[3])]);
};
/** Where the film stood on the screen: the ends of every straight stretch. */
const stood = pictures => {
  const list = pictures.filter(([ms]) => ms > 0 && ms <= LAST),
    kept = [];
  list.forEach((p, i) => {
    const a = kept[kept.length - 1],
      c = list[i + 1];
    if (!a || !c) return kept.push(p);
    const straight = a[1] + ((c[1] - a[1]) * (p[0] - a[0])) / (c[0] - a[0]);
    if (Math.abs(straight - p[1]) > 0.06) kept.push(p);
  });
  return kept.map(([ms, s]) => [ms, r3(s)]);
};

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
    sheet = path.join(out, `${what}.webp`);
  execFileSync(
    ffmpeg,
    ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(work, '%04d.jpg')].concat(
      ['-vf', `crop=${crop.join(':')},scale=${W}:${H}:flags=lanczos,tile=${across}x${down}`, '-frames:v', '1'],
      ['-c:v', 'libwebp', '-quality', '62', '-compression_level', '6', sheet],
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
