// The picture a shared link shows (1200 x 630), made from the demo page itself: node demo/card.cjs ADDRESS OUT.jpg
const { webkit } = require(process.env.PLAYWRIGHT || 'playwright-core'),
  fs = require('fs'),
  path = require('path');
const [at, out] = process.argv.slice(2),
  wait = ms => new Promise(r => setTimeout(r, ms));
let who = '';
(async () => {
  const b = await webkit.launch(),
    c = await b.newContext({
      viewport: { width: 440, height: 956 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    }),
    shots = {};
  await Promise.all(
    [
      ['cafe', async () => {}],
      [
        'berry',
        async (p, spot) => {
          await p.evaluate(() => els[at0].play());
          await p.waitForFunction(() => els[at0].facts().here === 1, null, { timeout: 30000 });
          const s = await spot('.film');
          await p.mouse.move(s.l + s.w * 0.3, s.y);
          await p.mouse.down();
          await p.mouse.move(s.l + s.w * 0.9, s.y, { steps: 16 });
          await wait(700);
          await p.evaluate(
            ([x, y]) => {
              const f = document.createElement('i');
              f.className = 'finger';
              document.body.append(f);
              f.style.transform = `translate(${x}px, ${y}px)`;
            },
            [s.l + s.w * 0.9, s.y],
          );
          await wait(400);
        },
      ],
      [
        'sea',
        async p => {
          await p.evaluate(() => els[at0].play());
          await p.waitForFunction(() => els[at0].facts().here === 1, null, { timeout: 30000 });
          await p.evaluate(() => els[at0].go('the big wave'));
          await wait(1500);
        },
      ],
    ].map(async ([film, act]) => {
      const p = await c.newPage();
      await p.route('**/log', r => r.fulfill({ status: 200, body: 'ok' }));
      await p.goto(`${at}?film=${film}&touches=on`);
      await p.waitForFunction(() => window.ready);
      await p.evaluate(film => {
        window.at0 = Math.round(document.querySelector('#films').scrollLeft / innerWidth);
      }, film);
      await p.waitForFunction(
        () => {
          const v = els[at0],
            i = v.shadowRoot.querySelector('.frame > img');
          return i.complete && i.naturalWidth && v._sheet;
        },
        null,
        { timeout: 20000 },
      );
      await wait(1900); // its picture and its strip are there, and it has come in
      const spot = q =>
        p.evaluate(q => {
          const r = els[at0].shadowRoot.querySelector(q).getBoundingClientRect();
          return { l: r.left, w: r.width, y: r.top + r.height / 2 };
        }, q);
      who ||= await p.evaluate(() => document.querySelector('footer p a').textContent);
      await act(p, spot);
      shots[film] = 'data:image/png;base64,' + (await p.screenshot()).toString('base64');
    }),
  );
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'icon-512.png')).toString('base64');
  const font = f =>
      `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'fonts', f)).toString('base64')})`,
    edge = /--edge: (url\([^)]+\))/.exec(fs.readFileSync(path.join(__dirname, 'developers.html'), 'utf8'))[1],
    logo = await fetch(new URL('/ship/ship.svg', at)).then(
      r => (r.ok ? r.text() : ''),
      () => '',
    ), // the site's own, if it is there
    p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><style>
    @font-face { font-family: Handjet; src: ${font('handjet.woff2')}; font-weight: 100 900 } @font-face { font-family: "Space Grotesk"; src: ${font('space-grotesk.woff2')}; font-weight: 300 700 }
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #8fd14f; color: #1f1235; font: 500 34px/1.25 "Space Grotesk"; position: relative }
    .low { position: absolute; inset: auto 0 0; height: 104px; background: #1f1235 } .low::before { content: ""; position: absolute; left: 0; right: 0; top: -47px; height: 48px; background: inherit; image-rendering: pixelated; -webkit-mask: ${edge} 0 100% / 32px 48px repeat-x }
    .words { position: absolute; left: 60px; top: 62px } .words > img { width: 104px; border-radius: 24px; display: block } h1, .by { font-family: Handjet; font-weight: 620; font-variation-settings: "ELSH" 2 } h1 { font-size: 190px; line-height: .8; margin: 34px 0 22px } p { margin: 0 }
    .by { position: absolute; left: 60px; bottom: 26px; display: flex; align-items: center; gap: 16px; color: #f3eeff; font-size: 36px } .by svg { width: 52px; height: 55px }
    .phones { position: absolute; right: -8px; top: 0; bottom: 0; width: 740px; perspective: 1500px }
    .phone { position: absolute; width: 268px; border-radius: 40px; overflow: hidden; box-shadow: 0 30px 60px rgb(31 18 53 / .45), 0 0 0 8px #1f1235 } .phone img { width: 100%; display: block }
  </style><div class="low"></div><div class="words"><img src="${icon}"><h1>Flick</h1><p>A player for<br>short videos</p></div><div class="by">${logo}<span>${who}</span></div>
  <div class="phones"><div class="phone" style="left:10px; top:96px; transform: rotateY(17deg) scale(.92)"><img src="${shots.cafe}"></div><div class="phone" style="right:22px; top:96px; transform: rotateY(-17deg) scale(.92)"><img src="${shots.sea}"></div><div class="phone" style="left:234px; top:28px"><img src="${shots.berry}"></div></div>`);
  await wait(500);
  await p.screenshot({ path: out, type: 'jpeg', quality: 86 });
  await b.close();
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB');
})().catch(e => {
  console.error(String(e.stack || e));
  process.exit(1);
});
