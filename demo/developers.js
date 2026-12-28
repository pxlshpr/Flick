// The script of the page for developers: the recording that runs as you scroll, the figure of the key frames, what the
// player at the top has measured, the tabs, and the buttons that copy.
import '../flick.js';
import rec from './recording/recording.json' with { type: 'json' };

const $ = (s, el = document) => el.querySelector(s),
  $$ = (s, el = document) => [...el.querySelectorAll(s)],
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  add = (parent, tag, how = {}, style = {}) => {
    const e = parent.appendChild(document.createElement(tag));
    Object.assign(e, how);
    Object.assign(e.style, style);
    return e;
  };

/* ----- the recording ----- */
const DOWN = 260, // px of paper for a second
  WHAT = ['own', 'flick'],
  across = s => `${((s / rec.seconds) * 100).toFixed(2)}%`,
  down = ms => ((ms * DOWN) / 1000).toFixed(1),
  need = Math.max(...rec.own.keys.filter(k => k <= rec.to)), // the key frame the ordinary player has to begin at
  recorder = $('#recorder'),
  SAY = {
    own: [
      [0, 'Black'],
      [rec.own.first, 'A picture that stands still'],
      [rec.own.ms, `It moves, after ${(rec.own.ms / 1000).toFixed(1)} s`],
    ],
    flick: [
      [0, 'A soft picture, while second 12 is on its way'],
      [rec.flick.ms, `It moves, after ${(rec.flick.ms / 1000).toFixed(2)} s`],
    ],
  };
/** Where a line of points [ms, second] is at this time, or null when it isn't there. */
const where = (points, ms) => {
  const i = points.findIndex(p => p[0] >= ms);
  if (i < 0 || (!i && points[0][0] > ms)) return null;
  const [b, a = b] = [points[i], points[i - 1]];
  return a[1] + ((b[1] - a[1]) * (ms - a[0])) / (b[0] - a[0] || 1);
};
/** The line again, with a corner where it passes this second. */
const cutAt = (points, second) =>
  points.flatMap((p, i) => {
    const a = points[i - 1];
    return a && a[1] < second && p[1] > second
      ? [[a[0] + ((p[0] - a[0]) * (second - a[1])) / (p[1] - a[1]), second], p]
      : [p];
  });

for (const what of WHAT) {
  const svg = $(`.sheet.${what} svg`),
    line = (kind, [ms0, s0], [ms1, s1]) => {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      for (const [k, v] of Object.entries({
        x1: across(s0),
        y1: down(ms0),
        x2: across(s1),
        y2: down(ms1),
        class: kind,
      }))
        l.setAttribute(k, v);
      svg.append(l);
    },
    each = (points, kind) => points.forEach((p, i) => i && line(kind(points[i - 1], p), points[i - 1], p)),
    came = rec[what].came.map(points => (what === 'own' ? cutAt(points, need) : points)),
    idle = (a, b) => what === 'own' && b[1] <= need + 0.01;
  line('to', [0, rec.to], [rec.last, rec.to]);
  /* what nobody was waiting for is two thin lines: a wide one with another over it would be filled in where a phone
     darkens the page */
  came.forEach(points => {
    each(points, (a, b) => (idle(a, b) ? 'waste' : 'came'));
    points.forEach((p, i) => i && idle(points[i - 1], p) && line('waste r', points[i - 1], p));
  });
  each(rec[what].stood, () => 'stood');
}
for (let ms = 500; ms < rec.last; ms += 500)
  add($('.sheet.own'), 'span', { className: 'time', textContent: `${ms / 1000} s` }, { top: `${down(ms)}px` });

/* the screens, and the strips over the paper: clear where that second has come */
const machine = Object.fromEntries(
  WHAT.map(what => {
    const el = $(`.machine.${what}`);
    return [
      what,
      { say: $('.state', el), screen: $('.screen', el), axis: $('.axis', el), sheet: new Image(), shown: -1 },
    ];
  }),
);
const strip = Object.assign(new Image(), { n: 22, w: 102, h: 180 });
let time = -1;

function screen(what, ms) {
  const { screen, sheet } = machine[what],
    { show, across: n } = rec[what],
    i = show[clamp(Math.floor(ms / rec.step), 0, show.length - 1)];
  if (!sheet.naturalWidth || machine[what].shown === i) return;
  machine[what].shown = i;
  screen
    .getContext('2d')
    .drawImage(sheet, (i % n) * rec.w, Math.floor(i / n) * rec.h, rec.w, rec.h, 0, 0, rec.w, rec.h);
}
function axis(what, ms) {
  const c = machine[what].axis,
    g = c.getContext('2d'),
    { width: W, height: H } = c;
  if (!strip.naturalWidth || !W) return;
  const n = Math.max(4, Math.round(W / (H * 0.62))),
    w = W / n,
    high = Math.min(strip.h, (strip.w * H) / w), // as much of each little picture as fits
    x = s => (s / rec.seconds) * W;
  const draw = () => {
    for (let i = 0; i < n; i++) {
      const from = Math.floor(((i + 0.5) / n) * strip.n) * strip.w;
      g.drawImage(strip, from, (strip.h - high) * 0.62, strip.w, high, i * w, 0, w + 0.5, H);
    }
  };
  g.clearRect(0, 0, W, H);
  g.globalAlpha = 0.28;
  draw();
  g.globalAlpha = 1;
  g.save();
  g.beginPath();
  for (const points of rec[what].came) {
    if (points[0][0] > ms) continue;
    const to = where(points, ms) ?? points[points.length - 1][1];
    g.rect(x(points[0][1]), 0, x(to) - x(points[0][1]), H);
  }
  g.clip();
  draw();
  g.restore();
  g.fillStyle = '#fff';
  g.fillRect(x(rec.to) - H / 40, 0, H / 20, H);
}
/** Everything as it was this long after the tap. */
function at(ms) {
  ms = clamp(ms, 0, rec.last);
  if (ms === time) return;
  time = ms;
  for (const what of WHAT) {
    const { say } = machine[what],
      [from, words] = SAY[what].filter(([from]) => from <= ms).pop();
    if (say.textContent !== words) {
      say.textContent = words;
      say.classList.toggle('on', from === rec[what].ms);
    }
    screen(what, ms);
    axis(what, ms);
  }
  $('#clock').textContent = `${(ms / 1000).toFixed(2)} s`;
  for (const what of WHAT) {
    const spots = rec[what].came.map(p => [where(p, ms), false]).filter(([s]) => s !== null),
      stood = where(rec[what].stood, ms),
      pens = machine[what].pens;
    if (stood !== null) spots.push([stood, true]);
    pens.forEach((pen, i) => {
      pen.hidden = !spots[i];
      if (spots[i]) [pen.style.left, pen.className] = [across(spots[i][0]), spots[i][1] ? 'ink' : ''];
    });
  }
}
for (const what of WHAT) machine[what].pens = [0, 1, 2, 3].map(() => add($(`.now .${what}`), 'i', { hidden: true }));

const calm = matchMedia('(prefers-reduced-motion: reduce)'),
  runs = () => !calm.matches && CSS.supports('overflow', 'clip'), // without that the blank paper would hide what follows
  sheet = $('.sheet.own'),
  now = $('.now');
const follow = () => at(((now.getBoundingClientRect().top - sheet.getBoundingClientRect().top) / DOWN) * 1000);
let asked = 0;
const soon = () => {
  if (!asked && recorder.classList.contains('live'))
    asked = requestAnimationFrame(() => {
      asked = 0;
      follow();
    });
};
const fit = () => {
  const thick = Math.min(3, devicePixelRatio || 1);
  for (const what of WHAT) {
    const { axis: c } = machine[what],
      w = Math.round(c.clientWidth * thick);
    if (c.width !== w) [c.width, c.height] = [w, Math.round(c.clientHeight * thick)];
  }
  recorder.classList.toggle('live', runs());
  time = -1;
  if (!runs()) at(rec.flick.ms + 20);
  else follow();
};
/* its pictures are 480 KB: they come when somebody gets near */
new IntersectionObserver(
  (seen, watch) => {
    if (!seen.some(s => s.isIntersecting)) return;
    watch.disconnect();
    for (const [img, src] of [
      [strip, 'clips/sea/strip.jpg'],
      [machine.own.sheet, 'recording/own.jpg'],
      [machine.flick.sheet, 'recording/flick.jpg'],
    ]) {
      img.onload = () => {
        time = -1;
        fit();
      };
      img.src = src;
    }
  },
  { rootMargin: '1200px 0px' },
).observe(recorder);
addEventListener('scroll', soon, { passive: true });
addEventListener('resize', fit);
calm.addEventListener('change', fit);
fit();

/* ----- where the key frames are ----- */
const per = s => ({ left: across(s) });
{
  const a = $('#ordinary'),
    b = $('#pieces');
  add(a, 'u', {}, { ...per(need), width: across(rec.to - need) });
  rec.own.keys.forEach(k => add(a, 'i', {}, per(k)));
  const n = Math.floor(rec.to);
  add(b, 'u', {}, { ...per(n), width: across(1) });
  rec.flick.keys.forEach(k => add(b, 'i', {}, per(k)));
  for (let s = 1; s < rec.seconds; s++) add(b, 's', {}, per(s));
  for (const f of [a, b]) add(f, 'em', {}, per(rec.to));
}

/* ----- what the player at the top has measured ----- */
const told = $('#told'),
  took = ms => `${(ms / 1000).toFixed(2)} s`;
let began = '';
$('#try').addEventListener('flick-note', ({ detail: d }) => {
  if (d.what !== 'began' && d.what !== 'jumped') return;
  const b = (told.textContent = '') || document.createElement('b');
  b.textContent = took(d.took);
  if (d.what === 'began') began = took(d.took);
  told.append(
    d.what === 'began'
      ? 'On your connection it took '
      : d.here
        ? 'That part was here already: '
        : 'That part had to be fetched: ',
    b,
    d.what === 'began'
      ? ' from the tap until it moved. Now try a button under the strip.'
      : ` from the tap until it moved. The start took ${began}.`,
  );
});

/* ----- the tabs ----- */
const CODE = {
  HTML: `<!-- in the page -->
<script type="module" src="https://cdn.jsdelivr.net/gh/pxlshpr/Flick@1/flick.min.js"></script>

<flick-video src="film/" moments="0:14 the candles | 0:21 a kiss"></flick-video>`,
  'React and Next.js': `// npm install github:pxlshpr/Flick
import { Flick } from 'flick-video/react';

<Flick src="/film/" moments={[{ at: 14, label: 'the candles' }]} onEnded={next} />`,
  Vue: `<!-- npm install github:pxlshpr/Flick
     vite.config.js: vue({ template: { compilerOptions: { isCustomElement: tag => tag === 'flick-video' } } }) -->
<script setup>
import 'flick-video';
</script>

<template>
  <flick-video src="/film/" moments="0:14 the candles | 0:21 a kiss" @ended="next" />
</template>`,
  Svelte: `<!-- npm install github:pxlshpr/Flick -->
<script>
  import 'flick-video';
</script>

<flick-video src="/film/" moments="0:14 the candles | 0:21 a kiss" onended={next}></flick-video>`,
  JavaScript: `import 'flick-video'; // npm install github:pxlshpr/Flick

const film = document.querySelector('flick-video');
film.play(14);              // from 0:14; call it inside a tap, and it has sound
film.pause();
film.addEventListener('ended', () => next.ahead());   // fetch the start of another one`,
};
const tabs = $('.tabs'),
  panel = $('#panel');
const pick = (name, focus) => {
  $$('button', tabs).forEach(b => {
    const on = b.textContent === name;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  $('code', panel).textContent = CODE[name];
  $('pre', panel).scrollLeft = 0;
  panel.setAttribute('aria-label', name);
};
const names = Object.keys(CODE);
for (const name of names) {
  const b = add(tabs, 'button', { type: 'button', textContent: name, onclick: () => pick(name) });
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-controls', 'panel');
}
tabs.addEventListener('keydown', e => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const i = names.indexOf(document.activeElement.textContent);
  pick(names[(i + step + names.length) % names.length], true);
});
pick(names[0]);

/* ----- the buttons that copy ----- */
for (const b of $$('.copy')) {
  const words = b.textContent;
  b.addEventListener('click', async () => {
    const what = (b.closest('.codebox') ? $('code', b.closest('.codebox')) : $('#prompt')).textContent;
    let well = true;
    try {
      await navigator.clipboard.writeText(what);
    } catch {
      const t = add(document.body, 'textarea', { value: what }, { position: 'fixed', opacity: 0, top: 0 });
      t.select();
      well = document.execCommand('copy');
      t.remove();
    }
    b.textContent = well ? 'Copied' : 'Select it and copy';
    setTimeout(() => (b.textContent = words), 1800);
  });
}

/* ----- an extension that darkens every page: when plain white is no longer white, the page takes its own dark colours ----- */
const night = matchMedia('(prefers-color-scheme: dark)'),
  white = add(document.body, 'i', { className: 'white' }),
  look = () => {
    const [r = 255, g = 255, b = 255] = (getComputedStyle(white).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    document.documentElement.classList.toggle('dark', night.matches || r + g + b < 384);
  };
look();
night.addEventListener('change', look);
for (const ms of [100, 500, 1500, 4000]) setTimeout(look, ms);
