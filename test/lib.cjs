// What the tests share: the server with its poor lines, and a page with the player as a phone or a computer has it.
// MADE is the folder with the made-up clips' copies (test/clips.sh, then make/flick.py). PLAYWRIGHT says where
// playwright-core is when it isn't installed here. DARK=/path/to/darkreader.js darkens the page from the first
// moment, as an extension on somebody's phone does.
const { webkit, chromium, firefox } = require(process.env.PLAYWRIGHT || 'playwright-core');
const path = require('path'),
  fs = require('fs');
const ROOT = path.resolve(__dirname, '..'),
  CLIPS = process.env.CLIPS || path.join(ROOT, 'test/clips'),
  MADE = process.env.MADE || path.join(ROOT, 'test/made');
const AS = {
  iphone: [webkit, 402, 874, 3, true],
  small: [webkit, 375, 667, 2, true],
  pixel: [chromium, 412, 915, 2.6, true],
  computer: [chromium, 1280, 800, 1, false],
  mac: [webkit, 1280, 800, 2, false],
  firefox: [firefox, 1280, 800, 1, false],
};
let port, server;
const darken = async c => {
  if (process.env.DARK)
    await c.addInitScript(
      `${fs.readFileSync(process.env.DARK, 'utf8').replaceAll('darkreader-lock', 'darkreader-none')};(() => { const go = () => { DarkReader.setFetchMethod(window.fetch); DarkReader.enable({ brightness: 100, contrast: 90, sepia: 10, immediateModify: true }); }; document.documentElement ? go() : new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); go(); } }).observe(document, { childList: true }); })()`,
    );
};
async function up() {
  if (port) return { port, server };
  server = await import('./serve.mjs');
  server.place('/', ROOT);
  server.place('/clips', MADE);
  server.place('/files', CLIPS);
  port = await server.listen(0);
  return { port, server };
}
/** Which devices to try: what was asked for, or AS, or a phone of each kind; only those whose engine is there
 *  (ENGINES=webkit,…). */
const has = as => !process.env.ENGINES || process.env.ENGINES.split(',').includes(AS[as][0].name());
const devices = given => (given || process.env.AS || 'iphone,pixel').split(',').filter(has);
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Every fault a page speaks of, kept in the list. The darkening extension's own inline script, refused where a page
 *  has a Content-Security-Policy, isn't one. */
const faults = (p, wrong) => {
  p.on('pageerror', e => wrong.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error' && !(process.env.DARK && /Content Security Policy/.test(m.text()))) wrong.push(m.text());
  });
};
let lines = 0;
/** One device with an empty page. */
async function phone(as, { out, reduced } = {}) {
  await up();
  const [kind, width, height, scale, mobile] = AS[as],
    b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {});
  const c = await b.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    ...(mobile && { isMobile: true, hasTouch: true }),
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await darken(c);
  const p = await c.newPage();
  const wrong = [];
  p.on('pageerror', e => wrong.push(String(e)));
  p.on('console', m => m.type() === 'error' && wrong.push(m.text()));
  const spot = async q =>
    d.p.evaluate(q => {
      const r = v.shadowRoot.querySelector(q).getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }, q);
  const d = {
    p,
    b,
    as,
    wrong,
    spot,
    mobile,
    facts: () => d.p.evaluate(() => v.facts()),
    notes: () => d.p.evaluate(() => notes.splice(0)),
    tap: async q => {
      const r = await spot(q),
        x = r.x + r.w / 2,
        y = r.y + r.h / 2;
      mobile ? await d.p.touchscreen.tap(x, y) : await d.p.mouse.click(x, y);
    },
    until: async (f, most = 15000, arg) => {
      const t = Date.now();
      try {
        await d.p.waitForFunction(f, arg, { timeout: most, polling: 30 });
        return Date.now() - t;
      } catch {
        return null;
      }
    },
    // which picture is on the screen, by the squares along its top; null when they can't be read
    shows: () =>
      d.p.evaluate(() => {
        const x = v.shadowRoot.querySelector('video');
        if (!x || x.readyState < 2) return null;
        const c = document.createElement('canvas'),
          g = c.getContext('2d', { willReadFrequently: true }),
          k = x.videoWidth > x.videoHeight ? 32 : (32 * x.videoWidth) / 464;
        c.width = x.videoWidth;
        c.height = Math.ceil(k);
        g.drawImage(x, 0, 0);
        let n = 0;
        for (let b = 0; b < 13; b++) if (g.getImageData((b + 0.5) * k, k / 2, 1, 1).data[0] > 128) n += 1 << b;
        return n;
      }),
    shot: n => out && (fs.mkdirSync(out, { recursive: true }), d.p.screenshot({ path: `${out}/${as}-${n}.png` })),
    close: () => b.close(),
  };
  return d;
}
/** One device with the test page open. how: { clip, line: '4000-250', query, out } */
async function open(as, { clip = 'tall', line, query = '', ...how } = {}) {
  const d = await phone(as, how),
    name = line && `line-${line}-${as}${++lines}`,
    at = `http://127.0.0.1:${port}`;
  await d.p.goto(`${at}/test/page.html?clip=${clip}${name ? `&line=${name}` : ''}${query}`);
  await d.p.waitForFunction(() => window.ready);
  return Object.assign(d, { name, line: async what => name && fetch(`${at}/${name}/!${what}`, { method: 'POST' }) });
}
const report = [];
/** How much longer everything may take: GitHub's virtual computers draw without a graphics card. */
const patience = process.env.CI ? 2.5 : 1;
const say = (as, ok, what, more = '') => {
  report.push(ok);
  console.log(
    `${ok === null ? '     ' : ok ? 'ok   ' : 'WRONG'} ${as.padEnd(8)} ${what} ${typeof more === 'string' ? more : JSON.stringify(more)}`,
  );
};
const done = () => {
  server && server.shut();
  const bad = report.filter(x => x === false).length;
  console.log(
    bad
      ? `${bad} wrong`
      : report.length
        ? `all ${report.filter(x => x).length} well`
        : 'nothing was tested: no test is called that',
  );
  process.exitCode = bad || !report.length ? 1 : 0;
};
module.exports = {
  patience,
  has,
  devices,
  open,
  phone,
  darken,
  faults,
  wait,
  say,
  done,
  up,
  AS,
  ROOT,
  CLIPS,
  MADE,
  get port() {
    return port;
  },
};
