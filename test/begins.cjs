// Where it begins: `start` as a second, as a moment, as an attribute; what is fetched for it, what is lit, and that
// stop() goes back to it.
const { devices, open, wait, say, done } = require('./lib.cjs'),
  only = devices(process.argv[2]);
const lit = d =>
  d.p.evaluate(() => {
    const row = v.shadowRoot.querySelector('.moments').getBoundingClientRect(),
      c = [...v.shadowRoot.querySelectorAll('.moment.on')],
      r = c[0] && c[0].getBoundingClientRect();
    return {
      lit: c.map(x => x.firstElementChild.textContent),
      said: v.shadowRoot.querySelectorAll('.moment[aria-current]').length,
      seen: !!r && r.left >= row.left - 1 && r.right <= row.right + 1,
    };
  });
const head = d =>
  d.p.evaluate(() => {
    const f = v.shadowRoot.querySelector('.film').getBoundingClientRect(),
      h = v.shadowRoot.querySelector('.head').getBoundingClientRect();
    return +(((h.left + h.width / 2 - f.left) / f.width) * v.seconds).toFixed(1);
  });
const told = async d => (await d.notes()).filter(n => n.e === 'moment').map(n => n.moment.label);
Promise.all(
  only.map(async as => {
    let d;
    try {
      d = await open(as, { line: '4000-250', query: '&start=smiling' });
      await d.until(() => v.facts().pieces && v.facts().pieces[8] === 1, 8000);
      await wait(300);
      const a = await d.facts(),
        l = await lit(d),
        h = await head(d);
      say(
        as,
        a.state === 'rest' && Math.abs(a.at - 8.4) < 0.01 && Math.abs(h - 8.4) < 0.15,
        'a moment to begin with: it rests there, a second before it',
        { at: a.at, head: h },
      );
      say(
        as,
        a.pieces.filter(Boolean).length === 1,
        '  that piece is fetched ahead, and no other',
        a.pieces.map((x, i) => x && i).filter(Boolean),
      );
      say(as, l.lit.join() === 'smiling' && l.seen, '  its button is lit and can be seen', l);
      say(as, !(await told(d)).length, '  and nobody is told it is there yet');
      await d.tap('.big');
      await wait(40);
      const b = await lit(d),
        t = await d.until(() => v.state === 'play', 6000);
      await wait(150);
      const f = await d.facts(),
        n = await d.shows();
      say(
        as,
        b.lit.join() === 'smiling' && t != null && f.at > 8.3 && f.at < 9.6 && Math.abs(n / 60 - f.at) < 0.12,
        'the big button plays from there',
        { after: t, at: f.at, picture: n / 60 },
      );
      const m = await told(d);
      say(as, m.join() === 'smiling', '  and now it is told, once', m);
      await d.p.evaluate(() => v.go('yawning'));
      await d.until(() => v.state === 'play', 6000);
      await d.notes();
      await d.p.evaluate(() => v.stop());
      await wait(60);
      const heard = (await d.notes()).filter(n => n.e === 'state').map(n => n.state),
        shown = await d.p.evaluate(() => v.dataset.state);
      say(as, heard.join() === 'rest' && shown === 'rest', 'stop(): the page is told that it rests', { heard, shown });
      const s = await d.facts(),
        k = await lit(d);
      say(
        as,
        s.state === 'rest' && Math.abs(s.at - 8.4) < 0.01 && k.lit.join() === 'smiling' && k.said === 1,
        '  it is back there, the other button out',
        { at: s.at, ...k },
      );
      await d.p.evaluate(() => {
        v.video = { ...v.video, start: undefined };
        v.play(14);
      });
      await d.until(() => v.state === 'play', 6000);
      await wait(900);
      const y = await lit(d);
      await d.p.evaluate(() => v.stop());
      await wait(60);
      const z = await lit(d),
        g = await d.facts();
      say(
        as,
        y.lit.join() === 'yawning' && !z.lit.length && !z.said && g.at === 0,
        'without one: stop() leaves nothing lit, and it is back at the beginning',
        { before: y.lit, after: z.lit, at: g.at },
      );
      // another video while this one has lost the <video> to a neighbour and stands on its last picture
      await d.p.evaluate(async () => {
        v.play(3);
      });
      await d.until(() => v.state === 'play', 6000);
      await d.p.evaluate(() => {
        const w = document.createElement('flick-video');
        w.video = { ...v.video };
        document.querySelector('#box').append(w);
        window.o = w;
        w.play(1);
      });
      await d.until(() => o.state === 'play' && v.state === 'pause', 6000);
      await d.notes();
      await d.p.evaluate(() => {
        v.video = { ...v.video, start: 'smiling' };
      });
      await wait(60);
      const lost = await d.facts(),
        kk = await lit(d);
      say(
        as,
        lost.state === 'rest' && Math.abs(lost.at - 8.4) < 0.01 && kk.lit.join() === 'smiling',
        'given another one while it stood on its last picture: that one rests where it begins',
        { state: lost.state, at: lost.at, ...kk },
      );
      await d.p.evaluate(() => {
        o.remove();
      });
      // the page's own list, not the player's copies of it; and the moments coming after the video
      await d.p.evaluate(() => {
        window.mine = [
          { at: 5, label: 'mine' },
          { at: 12, label: 'and this' },
        ];
        v.video = { ...v.video, moments: undefined, start: 'and this' };
        v.moments = mine;
      });
      await wait(80);
      const c = await d.facts(),
        e = await lit(d);
      say(
        as,
        Math.abs(c.at - 11) < 0.01 && e.lit.join() === 'and this',
        'moments that come later: it begins at the one that was meant',
        { at: c.at, ...e },
      );
      await d.p.evaluate(() => v.go(mine[0]));
      await wait(60);
      const x = await lit(d);
      say(as, x.lit.join() === 'mine', "a moment out of the page's own list lights its button", x);
      await d.p.evaluate(() => {
        v.stop();
        FlickVideo.line.stores.forEach(s => {
          s.here = [];
        });
        FlickVideo.ahead({ index: v.video.index, moments: mine, start: mine[1] }, 2);
      });
      await d.until(() => [...FlickVideo.line.stores.values()].some(s => s.here[11] && s.here[12]), 8000);
      const q = await d.p.evaluate(() =>
        [...FlickVideo.line.stores.values()].filter(s => s.index).map(s => Object.keys(s.here).filter(n => s.here[n])),
      );
      say(
        as,
        JSON.stringify(q) === '[["11","12"]]',
        'and for one that has no player yet its own beginning is fetched',
        q,
      );
      await d.p.evaluate(() => {
        const w = document.createElement('flick-video');
        w.setAttribute('src', v.video.index);
        w.setAttribute('start', '6.5');
        w.setAttribute('preload', 'none');
        document.querySelector('#box').append(w);
        window.w = w;
      });
      await wait(300);
      const w = await d.p.evaluate(() => w.facts().at);
      say(as, w === 6.5, 'as an attribute', w);
      say(as, !d.wrong.length, 'nothing went wrong', d.wrong);
    } catch (e) {
      say(as, false, String(e.stack || e).slice(0, 400));
    } finally {
      d && (await d.close());
    }
  }),
).then(done);
