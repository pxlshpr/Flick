#!/usr/bin/env node
/**
 * flick: makes the playing copy of short videos, for the Flick player.
 *
 *   npx github:pxlshpr/Flick film.mp4              makes film/, with index.json and what it names
 *   npx github:pxlshpr/Flick films/ --out public   every video in films/, each in a folder of its own in public/.
 *                                                  Only what is new, or has changed, is made
 *   npx github:pxlshpr/Flick check public          looks again at what was made: every piece there, whole, and sound
 *                                                  and picture still together
 *
 * From a script:
 *
 *   import { make } from 'flick-video/make';
 *   const index = await make('film.mp4', 'public/film');
 *
 * Needs ffmpeg and ffprobe, and nothing else. docs/FORMAT.md says what the files are.
 * make/flick.py is the same maker in Python. test/same.mjs compares what the two make, byte for byte.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createReadStream, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HELP = `flick: makes a video ready for the Flick player

  flick VIDEO...  [--out DIR]     a folder for each video, named after the file
  flick FOLDER    [--out DIR]     every video in FOLDER; only what is new, or has changed, is made
  flick check DIR...              looks again at what was made

  --out DIR        where the folders go (default: here)
  --name NAME      call the folder something else (one video only)
  --side 720       no larger than this on its shorter side
  --crf 25         how close to the original (lower is closer, and larger)
  --keys 0.5       seconds between whole pictures: 0.25 follows a finger more smoothly in a large video, and is larger
  --strip 0        how many little pictures the strip has (0: as many as suit its length)
  --no-plain       leave out plain.mp4, the ordinary file for browsers that cannot take pieces
  --no-first       leave out first.jpg, the picture it opens with
  --again          make it even when nothing has changed
  --gentle         in the background, giving way to everything else on this machine
  --json           say what was made as lines of JSON

What it makes, for each video:

  index.json       what the player reads: size, length, where each piece starts and how large it is
  NAME-0.m4s ...   the video itself, in pieces of about a second. Another copy has another NAME: store them for good
  strip.jpg        the little pictures of the strip
  first.jpg        the first picture, full size
  plain.mp4        the ordinary file
`;

const FORMAT = 1; // goes up only when a player made for the old one could not play the new one
const HOW = 'a'; // goes up when the same video should be made again
const PIECE = 1; // seconds in a piece, about
const KEYS = 0.5; // seconds between whole pictures: what makes it follow a finger
// A piece is written in parts this long: Chrome shows nothing of a part until all of it is there, and a whole second is
// too long for that
const PART = 0.25;
const VIDEOS = ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp'];
// A little picture: high enough for a strip of 60 points on a phone with three dots to a point, and never more dots
// than this
const STRIP_H = 180;
const STRIP_SIZE = 26000;

/** Something about this video that whoever asked should read. */
export class Trouble extends Error {}

/** Whole numbers the way Python rounds them (a half goes to the even one), so that both makers write the same bytes. */
const round = x => {
  const down = Math.floor(x),
    rest = x - down;
  return rest < 0.5 ? down : rest > 0.5 ? down + 1 : down % 2 ? down + 1 : down;
};
/** To the thousandth, the same way. */
const milli = x => {
  const twice = x * 2000;
  return Number.isInteger(twice) && twice % 2 ? round(x * 1000) / 1000 : +x.toFixed(3);
};

/* ---------- ffmpeg ---------- */

const tools = new Map();
async function tool(name) {
  if (tools.has(name)) return tools.get(name);
  const exe = process.platform === 'win32' ? name + '.exe' : name,
    folders = [...(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'];
  let got =
    process.env['FLICK_' + name.toUpperCase()] || folders.map(d => path.join(d, exe)).find(f => fs.existsSync(f));
  if (!got) {
    // a project may have one of the packages that bring it along
    const there = await import(name + '-static').catch(() => null);
    got = there && (there.default?.path || there.default);
  }
  if (!got)
    throw new Trouble(
      `${name} is needed, and isn't here. On a Mac: brew install ffmpeg. On Linux: apt install ffmpeg. On Windows: winget install ffmpeg`,
    );
  tools.set(name, got);
  return got;
}

/** Runs a program, and gives back what it wrote. */
async function run(name, args, { gentle = false, stderr = false } = {}) {
  let cmd = [await tool(name), ...args];
  if (gentle && process.platform !== 'win32') cmd = ['nice', '-n', '15', ...cmd];
  if (gentle && process.platform === 'darwin') cmd = ['taskpolicy', '-c', 'utility', ...cmd];
  return new Promise((done, fail) => {
    const p = spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] }),
      out = [],
      err = [];
    p.stdout.on('data', d => out.push(d));
    p.stderr.on('data', d => err.push(d));
    p.on('error', e => fail(new Trouble(String(e.message))));
    p.on('close', code => {
      const said = Buffer.concat(err).toString('utf8').split(/\s+/).join(' ').trim();
      if (stderr) done(said);
      else if (code) fail(new Trouble(said.slice(-400) || `${name} ended with ${code}`));
      else done(Buffer.concat(out));
    });
  });
}
const probe = async (...args) => JSON.parse(await run('ffprobe', ['-v', 'error', '-of', 'json', ...args]));

let filters = null;
async function hasFilter(name) {
  filters ||= new Set(
    (await run('ffmpeg', ['-hide_banner', '-filters']))
      .toString()
      .split('\n')
      .map(l => l.trim().split(/\s+/)[1]),
  );
  return filters.has(name);
}

/* ---------- what the video is ---------- */

const ratio = s => {
  const [a, b] = String(s || '')
    .replace(':', '/')
    .split('/')
    .map(Number);
  return b ? a / b || 0 : 0;
};

async function look(src) {
  const { streams } = await probe('-show_streams', '-show_format', src),
    v = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic),
    a = streams.find(s => s.codec_type === 'audio' && s.sample_rate && s.sample_rate !== '0');
  if (!v) throw new Trouble('there is no video in it');
  const mark = (v.side_data_list || []).find(d => 'rotation' in d),
    turned = (((mark ? round(Number(mark.rotation)) : 0) % 360) + 360) % 360,
    dots = ratio(v.sample_aspect_ratio || '1:1') || 1;
  let w = v.width * dots,
    h = v.height;
  if (turned === 90 || turned === 270) [w, h] = [h, w];
  return { v, a, w, h, fps: ratio(v.avg_frame_rate), hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer) };
}

/** The sound can go in as it is: ordinary AAC that begins with the picture and has no holes. Otherwise it is made
 *  again. */
async function soundIsFine(src, { v, a }) {
  if (a.codec_name !== 'aac' || a.profile !== 'LC' || ![1, 2].includes(+a.channels || 0)) return false;
  if ((+a.bit_rate || 0) > 200000) return false;
  const rows = await run('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    String(a.index),
    '-show_entries',
    'packet=pts_time',
    '-of',
    'csv=p=0',
    src,
  ]);
  const times = rows
    .toString()
    .split(/\s+/)
    .map(r => r.replace(/,+$/, ''))
    .filter(r => r && r !== 'N/A')
    .map(Number);
  if (!times.length) return false;
  const one = 1024 / a.sample_rate,
    first = times.find(t => t + one > 0) ?? times[0],
    begins = +v.start_time || 0;
  return first - begins < one + 0.005 && times.every((t, i) => !i || Math.abs(t - times[i - 1] - one) < 0.02);
}

/* ---------- one pass through ffmpeg: a clean copy, with whole pictures where the pieces will begin ---------- */

async function copy(src, about, out, { side, crf, keys, gentle }) {
  const scale = Math.min(1, side / Math.min(about.w, about.h)),
    [w, h] = [about.w, about.h].map(x => Math.max(2, round((x * scale) / 2) * 2)),
    zscale = about.hdr && (await hasFilter('zscale')),
    pictures = [];
  // an iPhone's bright video, brought to what every browser shows
  if (zscale)
    pictures.push('zscale=t=linear:npl=203,format=gbrpf32le,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv');
  else if (about.hdr)
    pictures.push(
      'format=p010le,hwupload,scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le',
    );
  if (about.fps > 61) pictures.push('fps=60');
  pictures.push(`scale=${w}:${h}:flags=lanczos`, 'setsar=1', 'format=yuv420p');
  // a busy second may not become too heavy for a slow connection
  const rate = Math.min(w, h) <= 480 ? 1600 : Math.min(w, h) <= 720 ? 2600 : 4500;
  const args = ['-v', 'error', '-nostdin', '-y'];
  if (about.hdr && !zscale) args.push('-init_hw_device', 'videotoolbox');
  args.push('-i', src, '-map', `0:${about.v.index}`);
  if (about.a) args.push('-map', `0:${about.a.index}`);
  args.push('-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1');
  args.push('-vf', pictures.join(','), '-fps_mode', 'passthrough');
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-maxrate', `${rate}k`, '-bufsize', `${rate}k`);
  args.push('-profile:v', 'high', '-bf', '0', '-force_key_frames', `expr:gte(t,n_forced*${keys})`);
  args.push('-x264-params', 'scenecut=0:keyint=infinite:open-gop=0');
  args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709');
  args.push('-video_track_timescale', '90000');
  if (gentle) args.push('-threads', '2');
  if (about.a) {
    const one = +about.a.channels === 1,
      hz = +about.a.sample_rate;
    if (await soundIsFine(src, about)) args.push('-c:a', 'copy');
    else
      args.push(
        '-af',
        'aresample=async=1:first_pts=0',
        '-c:a',
        'aac',
        '-b:a',
        one ? '80k' : '128k',
        '-ac',
        one ? '1' : '2',
        '-ar',
        String([44100, 48000].includes(hz) ? hz : 48000),
      );
  }
  args.push('-movflags', '+faststart', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact');
  await run('ffmpeg', [...args, '-f', 'mp4', out], { gentle });
}

/* ---------- reading an ordinary MP4 ---------- */

/** Each box between a and b: its kind, where what is in it starts, and where it ends. */
function* boxes(d, a = 0, b = d.length) {
  while (a + 8 <= b) {
    let n = d.readUInt32BE(a),
      head = 8;
    const kind = d.toString('latin1', a + 4, a + 8);
    if (n === 1) [n, head] = [Number(d.readBigUInt64BE(a + 8)), 16];
    else if (n === 0) n = b - a;
    if (n < head) throw new Trouble('the copy came out broken');
    yield [kind, a + head, a + n];
    a += n;
  }
}
/** The box at the end of a path of kinds, as [start, end], or null. */
function inside(d, [a, b], ...kinds) {
  for (const want of kinds) {
    const got = [...boxes(d, a, b)].find(([kind]) => kind === want);
    if (!got) return null;
    [, a, b] = got;
  }
  return [a, b];
}

/** Every track of an MP4: what it is, and its samples as { at, long, size, where, whole }, at and long in the track's
 *  own ticks. */
function tracks(file) {
  const d = fs.readFileSync(file),
    u32 = (p, i = 0) => d.readUInt32BE(p + 4 * i),
    moov = inside(d, [0, d.length], 'moov'),
    [mvhd] = inside(d, moov, 'mvhd'),
    clock = u32(mvhd + (d[mvhd] ? 20 : 12));
  return [...boxes(d, ...moov)]
    .filter(([kind]) => kind === 'trak')
    .map(([, ta, tb]) => {
      const trak = [ta, tb],
        [hdlr] = inside(d, trak, 'mdia', 'hdlr'),
        what = d.toString('latin1', hdlr + 8, hdlr + 12),
        [mdhd] = inside(d, trak, 'mdia', 'mdhd'),
        scale = u32(mdhd + (d[mdhd] ? 20 : 12)),
        t = Object.fromEntries(
          [...boxes(d, ...inside(d, trak, 'mdia', 'minf', 'stbl'))].map(([kind, a, b]) => [kind, [a, b]]),
        );
      const samples = [];
      let p = t.stts[0] + 4,
        at = 0;
      for (let i = 0; i < u32(p); i++) {
        const [many, long] = [u32(p + 4 + 8 * i), u32(p + 8 + 8 * i)];
        for (let k = 0; k < many; k++, at += long) samples.push({ at, long });
      }
      if (t.ctts && what === 'vide') {
        p = t.ctts[0] + 4;
        for (let i = 0; i < u32(p); i++)
          if (d.readInt32BE(p + 8 + 8 * i)) throw new Trouble('the copy has its pictures out of order');
      }
      p = t.stsz[0] + 4;
      const same = u32(p),
        many = u32(p, 1);
      if (many !== samples.length) throw new Trouble('the copy came out broken');
      samples.forEach((s, i) => (s.size = same || u32(p + 8, i)));
      const wide = !!t.co64;
      p = (t.co64 || t.stco)[0] + 4;
      const chunks = Array.from({ length: u32(p) }, (_, i) =>
        wide ? Number(d.readBigUInt64BE(p + 4 + 8 * i)) : u32(p + 4, i),
      );
      p = t.stsc[0] + 4;
      const runs = Array.from({ length: u32(p) }, (_, i) => [u32(p + 4 + 12 * i), u32(p + 8 + 12 * i)]);
      let r = 0,
        s = 0;
      chunks.forEach((start, c) => {
        while (r + 1 < runs.length && runs[r + 1][0] <= c + 1) r++;
        for (let k = 0; k < runs[r][1] && s < many; k++, s++) {
          samples[s].where = start;
          start += samples[s].size;
        }
      });
      if (s !== many) throw new Trouble('the copy came out broken');
      let keys = null;
      if (t.stss) {
        p = t.stss[0] + 4;
        keys = new Set(Array.from({ length: u32(p) }, (_, i) => u32(p + 4, i) - 1));
      }
      samples.forEach((x, i) => (x.whole = !keys || keys.has(i)));
      // an edit list says what is to be skipped, or waited for, at the beginning
      let shift = 0;
      const elst = inside(d, trak, 'edts', 'elst');
      if (elst) {
        [p] = elst;
        for (let i = 0; i < u32(p + 4); i++) {
          const [span, begins] = d[p]
            ? [Number(d.readBigUInt64BE(p + 8 + 20 * i)), Number(d.readBigInt64BE(p + 16 + 20 * i))]
            : [u32(p + 8 + 12 * i), d.readInt32BE(p + 12 + 12 * i)];
          if (begins !== -1) {
            shift -= begins / scale;
            break;
          }
          shift += span / clock;
        }
      }
      return { what, scale, stsd: d.subarray(t.stsd[0] - 8, t.stsd[1]), shift, data: d, samples };
    });
}

/** How a browser wants the codec named: avc1.64001f, mp4a.40.2. */
function codec(stsd) {
  let i = stsd.indexOf('avcC', 0, 'latin1');
  if (i > 0) return 'avc1.' + stsd.toString('hex', i + 5, i + 8);
  i = stsd.indexOf('esds', 0, 'latin1');
  if (i <= 0) throw new Trouble('a kind of sound or picture the player does not know');
  // the decoder's own words: a length of one to four bytes, then the kind of AAC
  for (let j = stsd.indexOf(5, i + 12); j > 0; j = stsd.indexOf(5, j + 1)) {
    let k = j + 1;
    while (stsd[k] & 0x80) k++;
    if (stsd[k] < 2 || stsd[k] > 64) continue;
    let kind = stsd[k + 1] >> 3;
    if (kind === 31) kind = 32 + (((stsd[k + 1] & 7) << 3) | (stsd[k + 2] >> 5));
    if ([2, 5, 29].includes(kind)) return `mp4a.40.${kind}`;
  }
  return 'mp4a.40.2';
}

/* ---------- writing the pieces ---------- */

const u32 = (...xs) => {
  const b = Buffer.alloc(4 * xs.length);
  xs.forEach((x, i) => b.writeUInt32BE(x >>> 0, 4 * i));
  return b;
};
const u16 = (...xs) => {
  const b = Buffer.alloc(2 * xs.length);
  xs.forEach((x, i) => b.writeUInt16BE(x, 2 * i));
  return b;
};
const u64 = x => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(x));
  return b;
};
const none = n => Buffer.alloc(n);
const box = (kind, ...parts) => {
  const size = parts.reduce((n, p) => n + p.length, 8);
  return Buffer.concat([u32(size), Buffer.from(kind, 'latin1'), ...parts], size);
};
const full = (kind, version, flags, ...parts) => box(kind, u32((version << 24) | flags), ...parts);
const UNITY = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** What a browser needs before any piece: the sizes and the codecs, and no pictures yet. */
function opening(ts, w, h, seconds) {
  const traks = [],
    trexs = [];
  for (const t of ts) {
    const video = t.what === 'vide';
    const tkhd = full(
      'tkhd',
      0,
      7,
      u32(0, 0, t.id, 0, 0),
      none(8),
      u16(0, 0, video ? 0 : 0x100, 0),
      UNITY,
      u32(video ? w << 16 : 0, video ? h << 16 : 0),
    );
    const stbl = box(
      'stbl',
      t.stsd,
      full('stts', 0, 0, none(4)),
      full('stsc', 0, 0, none(4)),
      full('stsz', 0, 0, none(8)),
      full('stco', 0, 0, none(4)),
    );
    const mdia = box(
      'mdia',
      full('mdhd', 0, 0, u32(0, 0, t.scale, 0), u16(0x55c4, 0)),
      full('hdlr', 0, 0, none(4), Buffer.from(t.what), none(12), Buffer.from('flick\0')),
      box(
        'minf',
        video ? full('vmhd', 0, 1, none(8)) : full('smhd', 0, 0, none(4)),
        box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        stbl,
      ),
    );
    traks.push(box('trak', tkhd, mdia));
    trexs.push(full('trex', 0, 0, u32(t.id, 1, 0, 0, 0)));
  }
  const mvhd = full(
    'mvhd',
    0,
    0,
    u32(0, 0, 1000, 0),
    u32(0x10000),
    u16(0x100),
    none(10),
    UNITY,
    none(24),
    u32(ts.length + 1),
  );
  const mvex = box('mvex', full('mehd', 0, 0, u32(round(seconds * 1000))), ...trexs);
  return Buffer.concat([box('ftyp', Buffer.from('iso6\0\0\0\0iso6iso5mp41')), box('moov', mvhd, mvex, ...traks)]);
}

/** One part of a piece. runs: { t: track, start: in its own ticks, samples: [{ long, size, where, whole }] }. The
 *  sound's bytes go first: then what has arrived of the pictures can be shown at once, before the rest is here. */
function part(number, runs) {
  const moof = at => {
    const trafs = runs.map(({ t, start, samples }) => {
      const video = t.what === 'vide',
        rows = samples.map(s => (video ? u32(s.long, s.size, s.whole ? 0x02000000 : 0x01010000) : u32(s.long, s.size)));
      return box(
        'traf',
        full('tfhd', 0, 0x20020, u32(t.id, video ? 0x01010000 : 0x02000000)),
        full('tfdt', 1, 0, u64(start)),
        full('trun', 0, video ? 0x701 : 0x301, u32(samples.length, at.get(t) || 0), ...rows),
      );
    });
    return box('moof', full('mfhd', 0, 0, u32(number + 1)), ...trafs);
  };
  const at = new Map();
  let size = moof(at).length + 8;
  for (const { t, samples } of runs) {
    at.set(t, size);
    size += samples.reduce((n, s) => n + s.size, 0);
  }
  const bytes = runs.flatMap(({ t, samples }) => samples.map(s => t.data.subarray(s.where, s.where + s.size)));
  return Buffer.concat([moof(at), box('mdat', ...bytes)]);
}

/** The clean copy, cut into pieces in the folder out. Gives what the index says about them. */
function cut(file, out) {
  // named after what is in them: whoever stores a piece can keep it for good
  const named = createHash('sha256').update(HOW).update(fs.readFileSync(file)).digest('hex').slice(0, 10);
  const ts = tracks(file),
    video = ts.find(t => t.what === 'vide'),
    sound = ts.find(t => t.what === 'soun' && t.samples.length),
    i = video.stsd.indexOf('avc1', 0, 'latin1'),
    [w, h] = [video.stsd.readUInt16BE(i + 28), video.stsd.readUInt16BE(i + 30)];
  video.id = 1;
  // every sample's own place on the one clock everything goes by: whole ticks, the first picture at 0
  const vs = video.samples,
    rate = video.scale,
    ticks = s => round((s.at / rate + video.shift) * rate),
    times = vs.map(s => Math.max(0, ticks(s)));
  times[0] = 0; // a picture that comes a little after the sound is shown from the start
  if (ticks(vs[0]) < 0) throw new Trouble('the copy begins before its own beginning');
  const ends = [...times.slice(1), times.at(-1) + Math.max(vs.at(-1).long, Math.floor(rate / 60))];
  if (times.some((t, n) => n && t <= times[n - 1]))
    throw new Trouble('two pictures of the copy are at the same moment');
  let heard = [];
  if (sound) {
    sound.id = 2;
    const r = sound.scale;
    // what was before the beginning was only there to warm up the decoder
    heard = sound.samples.map(s => ({ ...s, at: round((s.at / r + sound.shift) * r) })).filter(s => s.at > -8);
    if (heard.length && heard[0].at < 0) heard.forEach(s => (s.at = Math.max(0, s.at)));
    const last = heard.length ? (heard.at(-1).at + heard.at(-1).long) / r : 0;
    // the last picture stays while the sound goes on
    if (last > ends.at(-1) / rate) ends[ends.length - 1] = round(last * rate);
  }
  const keys = vs.flatMap((s, n) => (s.whole ? [n] : []));
  if (keys[0] !== 0) throw new Trouble('the copy does not begin with a whole picture');
  const starts = [0];
  for (const k of keys) if (times[k] - times[starts.at(-1)] >= (PIECE - 0.06) * rate) starts.push(k);
  // not a crumb of its own at the very end
  if (starts.length > 1 && ends.at(-1) - times[starts.at(-1)] < 0.3 * rate) starts.pop();
  const seconds = ends.at(-1) / rate,
    head = opening(heard.length ? [sound, video] : [video], w, h, seconds);
  const sizes = starts.map((a, n) => {
    const b = starts[n + 1] ?? vs.length,
      parts = [a];
    for (let k = a; k < b; k++)
      if (times[k] - times[parts.at(-1)] >= (PART - 0.004) * rate && ends[b - 1] - times[k] >= 0.06 * rate)
        parts.push(k);
    const data = Buffer.concat(
      parts.map((c, k) => {
        const d = parts[k + 1] ?? b,
          pictures = vs.slice(c, d).map((s, m) => ({ ...s, long: ends[c + m] - times[c + m] })),
          runs = [{ t: video, start: times[c], samples: pictures }];
        if (heard.length) {
          // each bit of sound goes with the part it ends in, so every piece can be heard from its first moment
          const lo = c ? (times[c] / rate) * sound.scale : -1,
            hi = d < vs.length ? (times[d] / rate) * sound.scale : Infinity,
            mine = heard.filter(s => lo < s.at + s.long && s.at + s.long <= hi);
          if (mine.length) {
            const samples = mine.map((s, m) => ({ ...s, long: (mine[m + 1]?.at ?? s.at + s.long) - s.at }));
            runs.unshift({ t: sound, start: mine[0].at, samples });
          }
        }
        return part(n * 100 + k, runs);
      }),
    );
    fs.writeFileSync(path.join(out, `${named}-${n}.m4s`), data);
    return data.length;
  });
  const kinds = [codec(video.stsd), ...(heard.length ? [codec(sound.stsd)] : [])],
    place = n => milli(times[n] / rate);
  return {
    w,
    h,
    seconds: milli(seconds),
    type: `video/mp4; codecs="${kinds.join(', ')}"`,
    open: head.toString('base64'),
    pieces: { name: named + '-{n}.m4s', at: starts.map(place), bytes: sizes },
    keys: keys.map(place),
  };
}

/* ---------- the strip and the first picture ---------- */

async function pictures(file, out, index, { strip, first, gentle }) {
  const { w, h, seconds: s } = index,
    n = strip || Math.max(10, Math.min(24, round(s))),
    high = Math.floor(Math.min(STRIP_H, h, Math.floor(((STRIP_SIZE * h) / w) ** 0.5)) / 2) * 2,
    wide = Math.max(2, round((w * high) / h / 2) * 2),
    across = Math.max(1, Math.min(n, Math.floor(4000 / wide))),
    down = Math.ceil(n / across),
    clean = ['-huffman', 'optimal', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact'],
    ffmpeg = (...args) => run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', file, ...args], { gentle });
  if (first) {
    await ffmpeg('-frames:v', '1', '-q:v', '4', ...clean, path.join(out, 'first.jpg'));
    index.first = 'first.jpg';
  }
  // the picture in the middle of each stretch; the last one is given again where the video ends before the sheet is
  // full
  const sheet =
    `select='gte(t,(selected_n+0.5)*${(s / n).toFixed(5)})',scale=${wide}:${high}:flags=area,` +
    `tpad=stop_mode=clone:stop=${n},trim=end_frame=${n},tile=${across}x${down}`;
  await ffmpeg(
    '-an',
    '-vf',
    sheet,
    '-fps_mode',
    'passthrough',
    '-frames:v',
    '1',
    '-q:v',
    '5',
    ...clean,
    path.join(out, 'strip.jpg'),
  );
  index.strip = { src: 'strip.jpg', n, across, w: wide, h: high };
}

/* ---------- one video ---------- */

/** What the video and the settings are, in ten letters: made again only when either has changed. */
async function keyOf(src, how) {
  const said = Object.entries(how)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `"${k}": ${JSON.stringify(v)}`);
  const hash = createHash('sha256').update(`[${FORMAT}, "${HOW}", {${said.join(', ')}}]`);
  for await (const bytes of createReadStream(src)) hash.update(bytes);
  return hash.digest('hex').slice(0, 10);
}

/** The index of a made video, or null. */
export function made(out) {
  try {
    return JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8'));
  } catch {
    return null;
  }
}

const piece = (index, n) => index.pieces.name.replace('{n}', n);
/** Is every file there that the index speaks of, as large as it says? */
function whole(out, index) {
  const size = f => fs.statSync(path.join(out, f), { throwIfNoEntry: false })?.size;
  return (
    index.pieces.bytes.every((bytes, n) => size(piece(index, n)) === bytes) &&
    [index.plain, index.first, index.strip?.src].every(f => !f || size(f))
  );
}

/** The playing copy of one video, in the folder out. Does nothing when it is there already. Gives back what is in its
 *  index.json; `new` says whether it was made now. Throws Trouble, in words, when it can't. */
export async function make(src, out, options = {}) {
  const {
    side = 720,
    crf = 25,
    keys = KEYS,
    strip = 0,
    plain = true,
    first = true,
    again = false,
    gentle = false,
  } = options;
  if (!fs.statSync(src, { throwIfNoEntry: false })?.isFile()) throw new Trouble('there is no such file');
  const key = await keyOf(src, { side, crf, plain, first, strip, ...(keys !== KEYS && { keys }) }),
    was = made(out);
  if (was && !again && was.key === key && whole(out, was)) return { ...was, new: false };
  const above = path.dirname(path.resolve(out));
  fs.mkdirSync(above, { recursive: true });
  // written aside and put in place whole: nobody ever finds half of it
  const work = fs.mkdtempSync(path.join(above, '.flick-'));
  try {
    const about = await look(src),
      clean = path.join(work, 'plain.mp4');
    await copy(src, about, clean, { side, crf, keys, gentle });
    const index = { flick: FORMAT, key, ...cut(clean, work) };
    await pictures(clean, work, index, { strip, first, gentle });
    if (plain) index.plain = 'plain.mp4';
    else fs.rmSync(clean);
    fs.writeFileSync(path.join(work, 'index.json'), JSON.stringify(index));
    fs.chmodSync(work, 0o755);
    let old = null;
    if (fs.existsSync(out)) {
      // whoever is watching the old one still finds its pieces until the new one is in place
      old = fs.mkdtempSync(path.join(above, '.flick-old-'));
      fs.renameSync(out, path.join(old, 'was'));
    }
    fs.renameSync(work, out);
    if (old) fs.rmSync(old, { recursive: true, force: true });
    return { ...index, new: true };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** What is wrong with a made video, in words; an empty list when all is well. Every picture and every bit of sound is
 *  read back from the pieces. */
export async function check(out) {
  const index = made(out),
    wrong = [];
  if (!index) return ['there is no index'];
  if (!whole(out, index)) return ['a file is missing, or cut short'];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-check-')),
    file = path.join(work, 'all.mp4');
  let packets, said;
  try {
    const all = index.pieces.bytes.map((_, n) => fs.readFileSync(path.join(out, piece(index, n))));
    fs.writeFileSync(file, Buffer.concat([Buffer.from(index.open, 'base64'), ...all]));
    ({ packets } = await probe('-show_entries', 'packet=codec_type,pts_time,dts_time,duration_time,flags', file));
    const decode = ['-v', 'warning', '-nostdin', '-i', file, '-fps_mode', 'passthrough', '-enc_time_base:v', '1:90000'];
    said = await run('ffmpeg', [...decode, '-f', 'null', '-'], { stderr: true });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  if (said) wrong.push('ffmpeg said: ' + said.slice(0, 200));
  const of = kind => packets.filter(x => x.codec_type === kind),
    v = of('video').map(x => ({ at: +x.pts_time, long: +x.duration_time || 0, whole: x.flags.includes('K') })),
    a = of('audio').map(x => ({ at: +x.pts_time, long: +x.duration_time || 0 })),
    gaps = list => list.slice(1).map((y, i) => y.at - list[i].at - list[i].long);
  if (of('video').some(x => +x.pts_time !== +x.dts_time)) wrong.push('pictures out of order');
  if (v[0].at !== 0) wrong.push(`the first picture is at ${v[0].at}`);
  let hole = Math.max(0, ...gaps(v));
  if (hole > 0.002) wrong.push(`a hole of ${hole.toFixed(3)} s between pictures`);
  if (a.length) {
    hole = Math.max(0, ...gaps(a).map(Math.abs));
    if (hole > 0.03) wrong.push(`a hole of ${hole.toFixed(3)} s in the sound`);
    if (a[0].at > 0.05) wrong.push(`the sound begins at ${a[0].at}`);
  }
  for (const t of index.pieces.at)
    if (!v.some(x => x.whole && Math.abs(x.at - t) <= 0.002))
      wrong.push(`the piece at ${t} does not begin with a whole picture`);
  if (index.plain) {
    const plain = await probe('-show_entries', 'packet=codec_type,pts_time', path.join(out, index.plain));
    for (const [kind, mine] of [
      ['video', v],
      ['audio', a],
    ]) {
      const his = plain.packets
        .filter(x => x.codec_type === kind)
        .map(x => +x.pts_time)
        .filter(t => kind === 'video' || t > -0.0002);
      const off = Math.max(0, ...mine.slice(1).map((x, i) => Math.abs(his[i + 1] - x.at)));
      if (his.length !== mine.length) wrong.push(`${mine.length} of ${his.length} bits of ${kind}`);
      else if (off > 0.002) wrong.push(`the ${kind} has moved by up to ${off.toFixed(3)} s`);
    }
  }
  return wrong;
}

/* ---------- from the command line ---------- */

const say = words => process.stdout.write(words + '\n');

async function main(args) {
  if (args[0] === 'check') {
    let bad = 0;
    for (const d of args.slice(1)) {
      const all = made(d)
        ? [d]
        : fs
            .readdirSync(d)
            .sort()
            .map(x => path.join(d, x))
            .filter(made);
      for (const out of all) {
        const wrong = await check(out);
        bad += wrong.length ? 1 : 0;
        say(`${path.basename(path.resolve(out))}: ${wrong.join('; ') || 'all well'}`);
      }
    }
    return bad ? 1 : 0;
  }
  const text = { type: 'string' },
    flag = { type: 'boolean' };
  const { values: o, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: 'string', default: '.' },
      name: text,
      side: text,
      crf: text,
      strip: text,
      keys: text,
      'no-plain': flag,
      'no-first': flag,
      again: flag,
      gentle: flag,
      json: flag,
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (o.help || !positionals.length) {
    say(HELP);
    return o.help ? 0 : 2;
  }
  const videos = positionals.flatMap(w =>
    fs.statSync(w, { throwIfNoEntry: false })?.isDirectory()
      ? fs
          .readdirSync(w)
          .filter(f => VIDEOS.includes(path.extname(f).toLowerCase()) && !f.startsWith('.'))
          .sort()
          .map(f => path.join(w, f))
      : [w],
  );
  if (!videos.length) throw new Trouble('there is no video in there');
  if (o.name && videos.length !== 1) throw new Trouble('--name is for one video');
  const names = videos.map(f => o.name || path.basename(f, path.extname(f))),
    twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) throw new Trouble('two videos would go in the same folder: ' + [...new Set(twice)].join(', '));
  const number = (name, otherwise) => {
    const x = o[name] === undefined ? otherwise : Number(o[name]);
    if (!(x >= 0)) throw new Trouble(`--${name} wants a number`);
    return x;
  };
  const how = {
    side: number('side', 720),
    crf: number('crf', 25),
    strip: number('strip', 0),
    keys: number('keys', KEYS),
    plain: !o['no-plain'],
    first: !o['no-first'],
    again: o.again,
    gentle: o.gentle,
  };
  let failed = 0;
  const ready = [];
  for (const [i, file] of videos.entries()) {
    const name = names[i],
      out = path.join(o.out, name),
      count = { done: i + 1, of: videos.length };
    try {
      const got = await make(file, out, how),
        bytes = got.pieces.bytes.reduce((a, b) => a + b, 0),
        { seconds, w, h } = got,
        pieces = got.pieces.at.length;
      ready.push(out);
      if (o.json) say(JSON.stringify({ name, new: got.new, seconds, w, h, pieces, bytes, ...count }));
      else
        say(
          `${name}: ${got.new ? 'made' : 'there already'}, ${seconds.toFixed(1)} s, ${w}x${h}, ${pieces} pieces, ` +
            `${(bytes / 1e6).toFixed(1)} MB (${((bytes * 8) / 1e6 / seconds).toFixed(2)} Mbit/s)`,
        );
    } catch (e) {
      failed++;
      if (o.json) say(JSON.stringify({ name, error: e.message, ...count }));
      else say(`${name}: NOT MADE. ${e.message}`);
      if (!(e instanceof Trouble) && process.env.DEBUG) console.error(e);
    }
  }
  if (ready.length && !o.json) {
    // what is in public/ or static/ is asked for without it
    const at = path.relative('.', ready[0]).split(path.sep).join('/'),
      address = at.replace(/^(?:.*\/)?(?:public|static|www)\//, '/') + '/';
    say(`
On the page:

  <script type="module" src="https://cdn.jsdelivr.net/gh/pxlshpr/Flick@1/flick.min.js"></script>
  <flick-video src="${address}"></flick-video>
`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).then(
    code => (process.exitCode = code),
    e => {
      console.error(e.message);
      process.exitCode = 1;
    },
  );
