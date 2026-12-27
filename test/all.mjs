// Everything: ten made-up films, their copies, and the player in the engines of Safari and Chrome. Ends with an error
// when anything is wrong.
//   node test/all.mjs            all of it, 3 minutes
//   node test/all.mjs quick      without the slow half
//   node test/all.mjs ci         as GitHub runs it: nothing that measures times. AS=firefox and ENGINES=firefox choose
//                                the device and the engine
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)),
  mode = process.argv[2] || 'all',
  clips = process.env.CLIPS || path.join(here, 'clips'),
  made = process.env.MADE || path.join(here, 'made'),
  python = process.env.PYTHON || 'python3',
  wrong = [];

const ci = mode === 'ci',
  again = []; // what failed on GitHub

const run = (name, cmd, ...args) =>
  new Promise(done => {
    const began = Date.now(),
      p = spawn(cmd, args, { env: { ...process.env, CLIPS: clips, MADE: made } });
    let out = '';
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (out += d));
    p.on('close', code => {
      if (code) wrong.push(name);
      if (code) again.push([name, cmd, ...args]);
      const lines = out.trim().split('\n'),
        bad = lines.filter(l => /WRONG|Error|NOT MADE/.test(l));
      console.log(`${code ? 'WRONG' : 'ok   '} ${name}, ${((Date.now() - began) / 1000).toFixed(0)} s`);
      if (code) console.log((bad.length ? bad : lines.slice(-12)).join('\n'));
      done();
    });
  });
const test =
    (name, file, ...args) =>
    () =>
      run(name, 'node', path.join(here, file), ...args),
  slow = mode !== 'quick',
  react = v => () =>
    run(`React ${v}, from the packed package`, 'env', `REACT=${v}`, 'bash', path.join(here, 'react.sh'));
/** Side by side, but not on GitHub's small computers. */
const all = async jobs => {
  if (!ci) return Promise.all(jobs.map(job => job && job()));
  for (const job of jobs) if (job) await job();
};

await all([
  test('everything is written down', 'docs.mjs'),
  test('what is fetched when, on made-up connections', 'line.mjs'),
  () => run('ten made-up films', 'bash', path.join(here, 'clips.sh'), clips),
]);
const maker = path.join(here, '../make/flick.mjs');
await run('their copies', 'node', maker, clips, '--out', made);
await run('sound and picture together in every copy', 'node', maker, 'check', made);

const both = slow && fs.existsSync(clips) && !spawnSync(python, ['--version']).error;
await all([
  test('an ordinary file', 'ordinary.cjs'),
  test('moments', 'moments.cjs'),
  test('where it begins', 'begins.cjs'),
  test('the examples', 'examples.cjs'),
]);
if (slow) {
  // the looks are looked at in Safari's engine and in Chrome's only
  await all([
    test('rough treatment', 'rough.cjs'),
    process.env.AS !== 'firefox' && test('boxes, keyboard, calm motion, a row', 'looks.cjs'),
  ]);
  await all([both && test('both makers make the same', 'same.mjs'), react(19)]);
  await react(18)();
}
if (mode === 'all') await test('how long things take', 'times.cjs')(); // alone, so that nothing else makes it look slow

/* GitHub's virtual computers draw without a graphics card and stop for a moment now and then. What failed there runs
   again by itself, twice at most: a real fault fails every time. */
if (ci)
  for (let round = 1; round < 3 && again.length; round++) {
    console.log(`\nonce more: ${again.map(([name]) => name).join(', ')}`);
    wrong.length = 0;
    for (const job of again.splice(0)) await run(...job);
  }

console.log(wrong.length ? `\nWRONG: ${wrong.join(', ')}` : '\nall well');
process.exit(wrong.length ? 1 : 0);
