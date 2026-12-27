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
      who ||= await p.evaluate(() => document.querySelector('footer a').textContent);
      await act(p, spot);
      shots[film] = 'data:image/png;base64,' + (await p.screenshot()).toString('base64');
    }),
  );
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'icon-512.png')).toString('base64');
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><style>
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #0c0a0f; color: #f7f4fa; font: 700 30px/1.25 ui-rounded, "SF Pro Rounded", system-ui; position: relative }
    .glow { position: absolute; inset: -120px; display: flex; filter: blur(80px) saturate(1.5) brightness(.55) } .glow img { flex: 1; min-width: 0; object-fit: cover; height: 100% }
    .words { position: absolute; left: 64px; top: 170px; width: 420px } .words img { width: 84px; border-radius: 20px; display: block; margin-bottom: 22px } h1 { font-size: 78px; line-height: 1; margin: 0 0 16px; letter-spacing: -.02em } p { margin: 0; font-weight: 600; font-size: 29px; color: #e6e0ec } p + p { margin-top: 22px; font-size: 23px; color: #c9c1d3 }
    .phones { position: absolute; right: -8px; top: 0; bottom: 0; width: 740px; perspective: 1500px }
    .phone { position: absolute; width: 268px; border-radius: 40px; overflow: hidden; box-shadow: 0 40px 90px rgb(0 0 0 / .6), 0 0 0 7px #17131c, 0 0 0 8.500px #4a4452 } .phone img { width: 100%; display: block }
  </style><div class="glow"><img src="${shots.sea}"><img src="${shots.berry}"><img src="${shots.cafe}"></div>
  <div class="words"><img src="${icon}"><h1>Flick</h1><p>A player for<br>short videos</p><p>by ${who}</p></div>
  <div class="phones"><div class="phone" style="left:10px; top:96px; transform: rotateY(17deg) scale(.92)"><img src="${shots.cafe}"></div><div class="phone" style="right:22px; top:96px; transform: rotateY(-17deg) scale(.92)"><img src="${shots.sea}"></div><div class="phone" style="left:234px; top:28px"><img src="${shots.berry}"></div></div>`);
  await wait(500);
  await p.screenshot({ path: out, type: 'jpeg', quality: 86 });
  await b.close();
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB');
})().catch(e => {
  console.error(String(e.stack || e));
  process.exit(1);
});
