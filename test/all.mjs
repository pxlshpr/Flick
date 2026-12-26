// Everything: made-up clips, their copies, a look at the copies, and the player in Safari's engine and Chrome's. Ends with an error when anything is wrong.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), clips = process.env.CLIPS || path.join(here, 'clips'), made = process.env.MADE || path.join(here, 'made'), wrong = [];
const run = (name, cmd, args) => new Promise(done => {
  const began = Date.now(); let out = '';
  const p = spawn(cmd, args, { env: { ...process.env, MADE: made } }); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', code => { if (code) wrong.push(name); const bad = out.split('\n').filter(l => /WRONG|Error|NOT MADE/.test(l)); console.log(`${code ? 'WRONG' : 'ok   '} ${name}, ${((Date.now() - began) / 1000).toFixed(0)} s${code ? `\n${(bad.length ? bad : out.split('\n').slice(-12)).join('\n')}` : ''}`); done(); });
});
const py = process.env.PYTHON || 'python3', maker = path.join(here, '../make/flick.py'), t = f => path.join(here, f);
await run('what is fetched when, on made-up lines', 'node', [t('line.mjs')]);
await run('made-up clips', 'bash', [t('clips.sh'), clips]);
await run('their copies', py, [maker, clips, '--out', made]);
await run('sound and picture together in every copy', py, [maker, 'check', made]);
await Promise.all([run('rough treatment, iPhone', 'node', [t('rough.cjs'), 'iphone']), run('rough treatment, Pixel', 'node', [t('rough.cjs'), 'pixel']), run('moments', 'node', [t('moments.cjs')]), run('where it begins', 'node', [t('begins.cjs')])]);
await run('boxes, keyboard, calm motion, a row of players', 'node', [t('looks.cjs')]);
await run('how long things take', 'node', [t('times.cjs')]);            // alone, so nothing else makes it look slow
console.log(wrong.length ? `\nWRONG: ${wrong.join(', ')}` : '\nall well'); process.exit(wrong.length ? 1 : 0);
