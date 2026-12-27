// Is everything written down? Every attribute, property, method, event, CSS variable, part and option that is there
// has to be in the reference (and most of it in the types), and nothing may be in the docs that isn't there. No
// browser needed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  read = f => fs.readFileSync(path.join(root, f), 'utf8');
const code = read('flick.js'),
  types = read('flick.d.ts'),
  reference = read('docs/REFERENCE.md'),
  short = read('llms.txt'),
  react = read('react.d.ts'),
  maker = read('make/flick.mjs');
const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map(m => m[1]))];
let wrong = 0;
const say = (ok, what) => {
  wrong += !ok;
  if (!ok) console.log('WRONG', what);
};
const { FlickVideo, words } = await import('../flick.js');

const attributes = [...FlickVideo.observedAttributes, 'autoplay', 'loop', 'fill', 'preload', 'run-up'].filter(
  a => a !== 'first',
);
for (const a of attributes) {
  say(reference.includes('`' + a + '`'), `the attribute ${a} isn't in the reference`);
  say(new RegExp(`^\\s*'?${a}'?\\?:`, 'm').test(types), `the attribute ${a} isn't in the types`);
}
const own = Object.getOwnPropertyDescriptors(FlickVideo.prototype);
for (const [name, d] of Object.entries(own)) {
  if (
    name.startsWith('_') ||
    /^(constructor|connectedCallback|disconnectedCallback|attributeChangedCallback)$/.test(name)
  )
    continue;
  say(reference.includes('`' + name) || (name === 'at' && reference.includes('at')), `${name} isn't in the reference`);
  say(new RegExp(`\\b${name}\\b`).test(types), `${name} isn't in the types`);
  say(!!d, name);
}
for (const e of all(code, /'(flick-(?:state|here|moment|end|note))'/g)) {
  for (const [f, text] of Object.entries({ reference, types, 'llms.txt': short }))
    say(text.includes(e), `the event ${e} isn't in ${f}`);
}
for (const v of all(code, /var\((--flick-[a-z-]+)/g))
  for (const [f, text] of Object.entries({ reference, 'llms.txt': short }))
    say(text.includes('`' + v + '`'), `${v} isn't in ${f}`);
for (const v of all(reference + short + read('README.md'), /(--flick-[a-z-]+)/g))
  say(code.includes(v), `${v} is written down, and isn't in the code`);
const parts = all(code, /part="([a-z]+)"/g).concat(all(code, /setAttribute\('part', '([a-z]+)'\)/g));
for (const p of parts) say(reference.includes('`' + p + '`'), `the part ${p} isn't in the reference`);
for (const w of Object.keys(words)) {
  say(reference.includes('`' + w), `the word ${w} isn't in the reference`);
  say(types.includes(w), `the word ${w} isn't in the types`);
}
for (const o of all(maker, /^ {2}(--[a-z-]+)/gm)) say(reference.includes(o), `the option ${o} isn't in the reference`);
for (const h of all(read('react.js'), /^\s+(on[A-Z]\w+):/gm)) say(react.includes(h), `${h} isn't in react.d.ts`);

// one version everywhere, and no link in the docs to a file that isn't there
const { version } = JSON.parse(read('package.json'));
say(code.startsWith(`/*! Flick ${version},`), `flick.js doesn't say it is ${version}`);
say(read('CHANGELOG.md').includes(`## ${version}`), `the changelog has nothing about ${version}`);
for (const f of [
  'README.md',
  'CONTRIBUTING.md',
  'AGENTS.md',
  'examples/README.md',
  ...fs
    .readdirSync(path.join(root, 'docs'))
    .filter(f => f.endsWith('.md'))
    .map(f => 'docs/' + f),
])
  for (const to of all(read(f), /\]\((?!https?:|#|mailto:)([^)#\s]+)[^)]*\)/g))
    say(fs.existsSync(path.join(root, path.dirname(f), to)), `${f} leads to ${to}, which isn't there`);
for (const to of all(short, /blob\/main\/([^)#\s]+)/g))
  say(fs.existsSync(path.join(root, to)), `llms.txt leads to ${to}, which isn't there`);

console.log(
  wrong
    ? `${wrong} wrong`
    : `all well: ${attributes.length} attributes, ${parts.length} parts, ${Object.keys(words).length} words`,
);
process.exit(wrong ? 1 : 0);
