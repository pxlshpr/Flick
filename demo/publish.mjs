// Puts the demo page on the internet as plain files: the player and the page's script packed into one, the list of films in it, and nothing that belongs at home.
//
//   node demo/publish.mjs FILMS SITE https://the.address [--deploy]
//
// FILMS is DIR/made from films.py, with card.jpg in it (card.cjs makes that: the picture a shared link shows). SITE is a folder outside this repository; it keeps the
// link to its Vercel project (SITE/.vercel/project.json, made once with `vercel link --project NAME` in it). What is served is laid out in SITE/.vercel/output, and only
// that is sent. Before anything goes out it looks through all of it for words that must not be there; FILMS/../private-words.txt, if there is one, has more of them, a line each.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), [films, site, address, deploy] = process.argv.slice(2);
if (!films || !site || !/^https:\/\/[^/]+$/.test(address || '')) { console.error('publish.mjs FILMS SITE https://the.address [--deploy]'); process.exit(2); }
const out = path.join(site, '.vercel/output'), to = path.join(out, 'static'), put = (name, data) => { const f = path.join(to, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });

/* the page, without its notes; its script goes into a file of its own, together with the player */
const page = fs.readFileSync(path.join(here, 'index.html'), 'utf8'), list = JSON.parse(fs.readFileSync(path.join(films, 'list.json'), 'utf8'));
const [, script] = /<script type="module">([\s\S]*?)<\/script>/.exec(page), [, style] = /<style>([\s\S]*?)<\/style>/.exec(page);
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < i) throw new Error(`${a} … ${b} isn't there`); return s.slice(0, i) + s.slice(j + b.length); };
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`not there, or more than once: ${a}`); return s.replace(a, () => b); };
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-publish-')), pack = (name, more) => execFileSync('npx', ['--yes', 'esbuild@0.25', path.join(work, name), '--minify', '--legal-comments=none', '--log-level=warning', ...more]).toString();
fs.writeFileSync(path.join(work, 'page.js'), swap(swap(cut(script, '/* [home]', '/* [/home] */'), "'../flick.js'", JSON.stringify(path.join(here, '../flick.js'))), "await (await fetch('clips/list.json')).json()", JSON.stringify(list)));
fs.writeFileSync(path.join(work, 'page.css'), style);
const js = pack('page.js', ['--bundle', '--format=esm', '--target=es2021,safari15,chrome100']), css = pack('page.css', ['--target=safari15,chrome100']).trim(), mark = s => createHash('sha256').update(s).digest('hex').slice(0, 8), name = `page-${mark(js)}.js`;
fs.rmSync(work, { recursive: true, force: true });
const say = { title: 'Flick, a player for short videos', words: 'Starts at once, jumps at once. Drag the strip and the picture follows your finger.' };
const card = path.join(films, 'card.jpg'), cardName = fs.existsSync(card) && `card-${mark(fs.readFileSync(card))}.jpg`;
const head = `<link rel="canonical" href="${address}/"><meta property="og:type" content="website"><meta property="og:url" content="${address}/"><meta property="og:title" content="${say.title}"><meta property="og:description" content="${say.words}">${cardName ? `<meta property="og:image" content="${address}/${cardName}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Three phones with the player: a film at rest, a finger on its strip, a moment it jumped to"><meta name="twitter:card" content="summary_large_image">` : ''}<link rel="modulepreload" href="${name}">`;
let html = page.replace(/<!--[\s\S]*?-->\s*/g, '');
html = swap(html, /<style>[\s\S]*?<\/style>/.exec(html)[0], `<style>${css}</style>`);
html = swap(html, /<script type="module">[\s\S]*?<\/script>/.exec(html)[0], `<script type="module" src="${name}"></script>`);
html = swap(html, '<title>Flick</title>', `<title>${say.title}</title>`); html = swap(html, '<link rel="manifest"', `${head}\n<link rel="manifest"`);
put('index.html', html); put(name, js); put('404.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not here</title><style>body{margin:0;height:100dvh;display:grid;place-items:center;background:#0c0a0f;color:#f7f4fa;font:600 18px ui-rounded,system-ui,sans-serif}a{color:#ff6f91}</style><p>Nothing here. <a href="/">To the films</a></p>`);
for (const f of ['icon-180.png', 'icon-512.png', 'manifest.json']) put(f, fs.readFileSync(path.join(here, f)));
if (cardName) put(cardName, fs.readFileSync(card));
for (const f of list) for (const n of fs.readdirSync(path.join(films, f.name))) if (!n.startsWith('.')) put(`clips/${f.name}/${n}`, fs.readFileSync(path.join(films, f.name, n)));

/* how it is served: what never changes under its name may be kept for good; nothing on the page can reach anywhere else */
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
fs.writeFileSync(path.join(out, 'config.json'), JSON.stringify({ version: 3, routes: [
  { src: '/(.*)', headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Content-Security-Policy': policy, 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' }, continue: true },
  { src: '/(page-[0-9a-f]+\\.js|card-[0-9a-f]+\\.jpg|clips/.+\\.m4s)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
  { src: '/clips/.+\\.(jpg|mp4)', headers: { 'Cache-Control': 'public, max-age=86400' }, continue: true },
  { src: '/clips/.+\\.m4s', headers: { 'Content-Type': 'video/mp4' }, continue: true },
  { handle: 'filesystem' }, { src: '/(.*)', status: 404, dest: '/404.html' }] }, null, 1));

/* nothing private in it? every byte is looked through, pictures and films too */
const extra = path.join(films, '../private-words.txt'), never = [os.userInfo().username, os.hostname().replace(/\..*$/, ''), '/Users/', '/home/', '.ts.net', '@gmail', '"/log"', "'/log'", ...(fs.existsSync(extra) ? fs.readFileSync(extra, 'utf8').split('\n').map(x => x.trim()).filter(Boolean) : [])];
const all = fs.readdirSync(to, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)), found = [];
for (const f of all) { const text = fs.readFileSync(f).toString('latin1').toLowerCase(); for (const w of never) if (text.includes(w.toLowerCase())) found.push(`${path.relative(to, f)}: ${w}`); }
if (found.length) { console.error('NOT PUBLISHED, there is something private in it:\n' + found.join('\n')); process.exit(1); }
const size = f => fs.statSync(f).size, sum = re => all.filter(f => re.test(f)).reduce((n, f) => n + size(f), 0), kb = n => `${Math.round(n / 1024)} KB`;
console.log(`${all.length} files, ${kb(sum(/./))}. The page ${kb(sum(/index\.html$/))}, its script ${kb(sum(/page-.*\.js$/))}, the pieces of all films ${kb(sum(/\.m4s$/))}. Nothing private in it.`);
if (deploy === '--deploy') console.log(execFileSync('vercel', ['deploy', '--prebuilt', '--prod', '--yes'], { cwd: site, stdio: ['ignore', 'pipe', 'inherit'] }).toString());
