// The two makers, make/flick.mjs and make/flick.py, make the same: every file they write for the test's clips is
// compared, byte for byte (index.json by what it says). With several threads the encoder itself makes a file a little
// different every time, so here it works with one.
//   node test/same.mjs [CLIPS]
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url)),
  clips = process.argv[2] || process.env.CLIPS || path.join(here, 'clips'),
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-same-')),
  python = process.env.PYTHON || 'python3',
  maker = path.join(here, '../make/flick.py');

// both makers take the first ffmpeg on the PATH: this one
const real = execFileSync('which', ['ffmpeg']).toString().trim();
fs.mkdirSync(path.join(work, 'bin'));
fs.writeFileSync(path.join(work, 'bin/ffmpeg'), `#!/bin/bash\nexec "${real}" "\${@:1:$#-1}" -threads 1 "\${@: -1}"\n`, {
  mode: 0o755,
});
process.env.PATH = `${path.join(work, 'bin')}:${process.env.PATH}`;
const { check, make } = await import('../make/flick.mjs');

let wrong = 0;
const say = (ok, what) => {
  wrong += !ok;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`);
};
const compare = (name, a, b) => {
  const [x, y] = [a, b].map(d => fs.readdirSync(d).sort()),
    index = d => JSON.stringify(JSON.parse(fs.readFileSync(path.join(d, 'index.json'), 'utf8'))),
    other = x.filter(
      f =>
        y.includes(f) &&
        f !== 'index.json' &&
        !fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))),
    );
  const bad = [];
  if (x.join() !== y.join()) bad.push(`other files: ${x.length} and ${y.length}`);
  if (other.length)
    bad.push(`not the same: ${other.slice(0, 5)}${other.length > 5 ? ` and ${other.length - 5} more` : ''}`);
  if (index(a) !== index(b)) bad.push('the index says something else');
  say(!bad.length, `${name}, ${x.length} files${bad.length ? ': ' + bad.join('; ') : ''}`);
};
const both = async (file, name, flags, options) => {
  const py = path.join(work, 'py', name),
    js = path.join(work, 'js', name);
  await Promise.all([
    promisify(execFile)(python, [maker, file, '--out', path.join(work, 'py'), '--name', name, ...flags]),
    make(file, js, options),
  ]);
  compare(name, py, js);
  const bad = await check(js);
  if (bad.length) say(false, `${name}: ${bad.join('; ')}`);
};
try {
  const one = path.join(clips, 'uneven.mp4'),
    jobs = fs
      .readdirSync(clips)
      .filter(f => f.endsWith('.mp4'))
      .sort((a, b) => fs.statSync(path.join(clips, b)).size - fs.statSync(path.join(clips, a)).size)
      .map(f => () => {
        // the long one in small: it is the cutting that is compared, and one thread takes its time
        const small = f === 'long.mp4';
        return both(path.join(clips, f), f.slice(0, -4), small ? ['--side', '160'] : [], small ? { side: 160 } : {});
      });
  jobs.push(() =>
    both(
      one,
      'with-other-settings',
      ['--side', '320', '--crf', '31', '--keys', '0.25', '--strip', '7', '--no-plain', '--no-first'],
      { side: 320, crf: 31, keys: 0.25, strip: 7, plain: false, first: false },
    ),
  );
  // a few at a time
  await Promise.all(
    Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 3)) }, async () => {
      while (jobs.length) await jobs.shift()();
    }),
  );
  const js = path.join(work, 'js'),
    again = await make(one, path.join(js, 'uneven'));
  say(!again.new, 'nothing is made twice');
  const said = await make(path.join(clips, 'nothing.mp4'), path.join(js, 'nothing')).then(
    () => '',
    e => e.message,
  );
  say(
    /no such file/.test(said) && !fs.readdirSync(js).some(f => f.startsWith('.')),
    `a video that is not there: "${said}"`,
  );
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(wrong ? `${wrong} wrong` : 'all well');
process.exit(wrong ? 1 : 0);
