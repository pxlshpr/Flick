// Puts the demo and the page for developers into a website, as a folder of plain files: the player and each page's
// script packed into one, the list of films in it, llms.txt beside them, and nothing that belongs at home.
//
//   node demo/publish.mjs FILMS SITE https://the.address/flick
//
// FILMS is DIR/made from films.py, with card.jpg in it (card.cjs makes that: the picture a shared link shows). SITE
// is the website's folder. The page takes the place of the folder in it that the address names (SITE/flick); nothing
// else there is touched. Sending the site out is the site's own business, and so is how it serves this (see the
// README). First it looks through all of it for words that must not be there, and leaves SITE alone if it finds one;
// FILMS/../private-words.txt, if there is one, has more of them, a line each.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)),
  [films, site, address] = process.argv.slice(2),
  [, host, folder] = /^https:\/\/([^/]+)\/([a-z0-9-]+)$/.exec(address || '') || [];
if (!films || !folder || !['index.html', 'package.json'].some(f => fs.existsSync(path.join(site || '', f)))) {
  console.error(
    'publish.mjs FILMS SITE https://the.address/folder   (SITE is the folder of a website, or of what makes one)',
  );
  process.exit(2);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'flick-publish-')),
  to = path.join(work, 'out'),
  put = (name, data) => {
    const f = path.join(to, name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, data);
  };

/* the page, without its notes; its script goes into a file of its own, together with the player */
const page = fs.readFileSync(path.join(here, 'index.html'), 'utf8'),
  list = JSON.parse(fs.readFileSync(path.join(films, 'list.json'), 'utf8'));
const [, script] = /<script type="module">([\s\S]*?)<\/script>/.exec(page),
  [, style] = /<style>([\s\S]*?)<\/style>/.exec(page);
const cut = (s, a, b) => {
  const i = s.indexOf(a),
    j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error(`${a} … ${b} isn't there`);
  return s.slice(0, i) + s.slice(j + b.length);
};
const swap = (s, a, b) => {
  if (s.split(a).length !== 2) throw new Error(`not there, or more than once: ${a}`);
  return s.replace(a, () => b);
};
const pack = (name, more) =>
  execFileSync('npx', [
    '--yes',
    'esbuild@0.25',
    path.join(work, name),
    '--minify',
    '--legal-comments=none',
    '--log-level=warning',
    ...more,
  ]).toString();
fs.writeFileSync(
  path.join(work, 'page.js'),
  swap(
    swap(cut(script, '/* [home]', '/* [/home] */'), "'../flick.js'", JSON.stringify(path.join(here, '../flick.js'))),
    "await (await fetch('clips/list.json')).json()",
    JSON.stringify(list),
  ),
);
fs.writeFileSync(path.join(work, 'page.css'), style);
const js = pack('page.js', ['--bundle', '--format=esm', '--target=es2021,safari15,chrome100']),
  css = pack('page.css', ['--target=safari15,chrome100']).trim(),
  mark = s => createHash('sha256').update(s).digest('hex').slice(0, 8),
  name = `page-${mark(js)}.js`;
const say = {
  title: 'Flick, a player for short videos',
  words: `Starts at once, jumps at once. Drag the strip and the picture follows your finger. By ${/<footer>.*?<a [^>]*>([^<]+)<\/a>/.exec(page)[1]}.`,
};
const card = path.join(films, 'card.jpg'),
  cardName = fs.existsSync(card) && `card-${mark(fs.readFileSync(card))}.jpg`;
const head = `<base href="/${folder}/"><link rel="canonical" href="${address}"><meta property="og:type" content="website"><meta property="og:url" content="${address}"><meta property="og:title" content="${say.title}"><meta property="og:description" content="${say.words}">${cardName ? `<meta property="og:image" content="${address}/${cardName}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Three phones with the player: a film at rest, a finger on its strip, a moment it jumped to"><meta name="twitter:card" content="summary_large_image">` : ''}<link rel="modulepreload" href="${name}">`;
let html = page.replace(/<!--[\s\S]*?-->\s*/g, '');
html = swap(html, /<style>[\s\S]*?<\/style>/.exec(html)[0], `<style>${css}</style>`);
html = swap(
  html,
  /<script type="module">[\s\S]*?<\/script>/.exec(html)[0],
  `<script type="module" src="${name}"></script>`,
);
html = swap(html, '<title>Flick</title>', `<title>${say.title}</title>`);
html = swap(html, '<link rel="manifest"', `${head}\n<link rel="manifest"`);
put('index.html', html);
put(name, js);
for (const f of ['icon-180.png', 'icon-512.png', 'manifest.json']) put(f, fs.readFileSync(path.join(here, f)));
if (cardName) put(cardName, fs.readFileSync(card));

/* the page for developers, at .../developers: its script packed the same way, its font and its recording beside it */
{
  const source = fs.readFileSync(path.join(here, 'developers.html'), 'utf8');
  fs.writeFileSync(
    path.join(work, 'developers.js'),
    fs
      .readFileSync(path.join(here, 'developers.js'), 'utf8')
      .replace("'../flick.js'", JSON.stringify(path.join(here, '../flick.js')))
      .replace("'./recording/recording.json'", JSON.stringify(path.join(here, 'recording/recording.json'))),
  );
  fs.writeFileSync(path.join(work, 'developers.css'), /<style>([\s\S]*?)<\/style>/.exec(source)[1]);
  const js = pack('developers.js', ['--bundle', '--format=esm', '--target=es2021,safari15,chrome100']),
    css = pack('developers.css', ['--target=safari15,chrome100']).trim(),
    name = `page-${mark(js)}.js`,
    meta = (k, v) => `<meta property="og:${k}" content="${v}">`,
    [, words] = /<meta name="description" content="([^"]+)">/.exec(source);
  let html = source.replace(/<!--[\s\S]*?-->\s*/g, '');
  html = swap(html, /<style>[\s\S]*?<\/style>/.exec(html)[0], `<style>${css}</style>`);
  html = swap(html, '<script type="module" src="developers.js">', `<script type="module" src="${name}">`);
  html = swap(
    html,
    '<link rel="icon"',
    `<base href="/${folder}/"><link rel="canonical" href="${address}/developers">${meta('type', 'website')}${meta('url', `${address}/developers`)}${meta('title', 'Flick for developers')}${meta('description', words)}${cardName ? `${meta('image', `${address}/${cardName}`)}${meta('image:width', 1200)}${meta('image:height', 630)}<meta name="twitter:card" content="summary_large_image">` : ''}<link rel="modulepreload" href="${name}">\n<link rel="icon"`,
  );
  put('developers/index.html', html);
  put(name, js);
  for (const f of ['handjet.woff2', 'space-grotesk.woff2', 'jetbrains-mono.woff2', 'OFL.txt']
    .map(f => `fonts/${f}`)
    .concat('recording/own.jpg', 'recording/flick.jpg'))
    put(f, fs.readFileSync(path.join(here, f)));
  put('llms.txt', fs.readFileSync(path.join(here, '../llms.txt')));
}
for (const f of list)
  for (const n of fs.readdirSync(path.join(films, f.name)))
    if (!n.startsWith('.')) put(`clips/${f.name}/${n}`, fs.readFileSync(path.join(films, f.name, n)));

/* nothing private in it? every byte is looked through, pictures and films too; the page's own address may be there */
const extra = path.join(films, '../private-words.txt'),
  never = [
    os.userInfo().username,
    os.hostname().replace(/\..*$/, ''),
    '/Users/',
    '/home/',
    '.ts.net',
    '@gmail',
    '"/log"',
    "'/log'",
    ...(fs.existsSync(extra)
      ? fs
          .readFileSync(extra, 'utf8')
          .split('\n')
          .map(x => x.trim())
          .filter(Boolean)
      : []),
  ];
const repo = /github\.com\/([\w-]+\/[\w-]+)/ // the repository's own address may be there as well
  .exec(fs.readFileSync(path.join(here, '../package.json'), 'utf8'))[1]
  .toLowerCase();
const called = host.replace(/\..*$/, ''), // and the site's own name, in the corner that leads home
  mine = [host, repo, `>${called}<`, `"${called}, home"`];
const all = fs
    .readdirSync(to, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile())
    .map(e => path.join(e.parentPath, e.name)),
  found = [];
for (const f of all) {
  const text = mine.reduce((t, x) => t.replaceAll(x, ''), fs.readFileSync(f).toString('latin1').toLowerCase());
  for (const w of never) if (text.includes(w.toLowerCase())) found.push(`${path.relative(to, f)}: ${w}`);
}
if (found.length) {
  console.error('NOT DONE, there is something private in it:\n' + found.join('\n'));
  fs.rmSync(work, { recursive: true, force: true });
  process.exit(1);
}
const size = f => fs.statSync(f).size,
  sum = re => all.filter(f => re.test(f)).reduce((n, f) => n + size(f), 0),
  kb = n => `${Math.round(n / 1024)} KB`;
console.log(
  `${all.length} files, ${kb(sum(/./))}. The page ${kb(sum(/index\.html$/))}, its script ${kb(sum(/page-.*\.js$/))}, the pieces of all films ${kb(sum(/\.m4s$/))}. Nothing private in it.`,
);
const place = path.join(site, folder);
if (fs.existsSync(place) && !fs.existsSync(path.join(place, 'clips'))) {
  console.error(`NOT DONE: ${place} is something else`);
  process.exit(1);
}
fs.rmSync(place, { recursive: true, force: true });
fs.cpSync(to, place, { recursive: true });
fs.rmSync(work, { recursive: true, force: true });
console.log(`It is in ${place}`);
