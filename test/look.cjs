// Pictures of the player as each device shows it: node test/look.cjs OUT_DIR [iphone,pixel,computer]
const { open, wait, done } = require('./lib.cjs'),
  out = process.argv[2] || '/tmp/flick-look',
  only = (process.argv[3] || 'iphone,pixel,computer').split(',');
Promise.all(
  only.map(async as => {
    const d = await open(as, { line: '1500-250', out });
    try {
      await wait(900);
      await d.shot('1-rest');
      await d.tap('.big');
      await wait(160);
      await d.shot('2-tapped');
      await d.until(() => v.state === 'play');
      await wait(500);
      await d.shot('3-plays');
      console.log(as, JSON.stringify(await d.facts()));
      await d.tap('.moment:nth-child(3)');
      await wait(120);
      await d.shot('4-going');
      await wait(420);
      await d.shot('5-getting');
      console.log(as, JSON.stringify(await d.facts()));
      await d.until(() => v.state === 'play');
      await wait(1300);
      await d.shot('6-there');
      const s = await d.spot('.film'),
        y = s.y + s.h / 2;
      await d.p.mouse.move(s.x + s.w * 0.3, y);
      await d.p.mouse.down();
      await d.p.mouse.move(s.x + s.w * 0.47, y, { steps: 6 });
      await wait(250);
      await d.shot('7-drag');
      console.log(as, JSON.stringify(await d.facts()));
      await d.p.mouse.up();
      await wait(900);
      await d.tap('.frame');
      await wait(120);
      await d.shot('8-paused');
      await wait(700);
      await d.shot('9-still');
      console.log(as, JSON.stringify(await d.facts()));
      await d.until(() => v.facts().here === 1);
      await d.p.evaluate(() => v.play(19));
      await d.until(() => v.state === 'end');
      await wait(300);
      await d.shot('10-end');
      console.log(as, JSON.stringify(await d.facts()));
      console.log(as, JSON.stringify(await d.notes()));
      console.log(as, 'errors:', d.wrong);
    } catch (e) {
      console.log(as, 'FAILED', String(e).slice(0, 500), d.wrong);
    } finally {
      await d.close();
    }
  }),
).then(done);
