// The buttons under it: the one that was tapped is lit at once and all the way, no other one is on the way there, and
// it comes into view.
const { devices, open, wait, say, done } = require('./lib.cjs'),
  only = devices(process.argv[2]);
Promise.all(
  only.map(async as => {
    const d = await open(as, { line: '4000-250' });
    try {
      await d.p.evaluate(() => {
        v.moments = [
          { at: 1.2, label: 'waving' },
          { at: 4, label: 'hand by the face' },
          { at: 7.3, label: 'tongue out' },
          { at: 7.3, label: 'arms up' },
          { at: 9.2, label: 'pulling a face' },
          { at: 14, label: 'yawning' },
          { at: 16.5, label: 'the very last one' },
        ];
      });
      await d.tap('.big');
      await d.until(() => v.state === 'play');
      const at = i =>
        d.p.evaluate(i => {
          const c = v.shadowRoot.querySelectorAll('.moment')[i],
            b = c.parentNode,
            r = c.getBoundingClientRect(),
            o = b.getBoundingClientRect();
          return {
            on: c.classList.contains('on'),
            busy: c.classList.contains('busy'),
            seen: r.left >= o.left - 1 && r.right <= o.right + 1,
          };
        }, i);
      for (const i of [6, 4, 2, 0]) {
        await d.p.evaluate(i => {
          const b = v.shadowRoot.querySelector('.moments'),
            c = b.children[i];
          b.scrollLeft = i > 3 ? c.offsetLeft - 60 : c.offsetLeft - 200;
        }, i);
        await wait(120);
        await d.notes();
        await d.tap(`.moment:nth-child(${i + 1})`);
        await wait(60);
        const a = await at(i);
        say(
          as,
          a.on && (a.busy || (await d.p.evaluate(() => v.state === 'play'))),
          `button ${i + 1} answers at once`,
          a,
        );
        const t = await d.until(() => v.state === 'play', 8000);
        await wait(700);
        const b = await at(i);
        say(as, b.on && !b.busy && b.seen, '  stays lit through its run-up, and can be seen', { after: t, ...b });
        const other = (await d.notes()).filter(n => n.e === 'moment').map(n => n.moment.label);
        say(as, other.length === 1, '  and no other one was lit on the way', other);
      }
      say(as, !d.wrong.length, 'nothing went wrong', d.wrong);
    } catch (e) {
      say(as, false, String(e).slice(0, 300));
    } finally {
      await d.close();
    }
  }),
).then(done);
