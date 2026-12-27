// How long things take on a line like a phone's on the other side of the world: node test/times.cjs [line, 4000-250]
// [iphone,pixel]
const { devices, open, wait, say, done } = require('./lib.cjs'),
  line = process.argv[2] || '4000-250',
  only = devices(process.argv[3]);
const mid = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const took = async (d, what) => {
  await d.until(w => notes.some(n => n.e === 'note' && n.what === w), 20000, what);
  const n = (await d.notes()).filter(n => n.e === 'note');
  const t = n.find(x => x.what === what);
  return t ? t.took : 99999;
};
// Safari's engine needs 0.1 to 0.2 s for any jump while it plays; the strip's picture is there meanwhile
const limits = { cold: 900, ready: 250, missing: 700, memory: { iphone: 250, pixel: 150 } };
const jobs = [];
for (const as of only) {
  jobs.push(
    (async () => {
      // nothing fetched before the tap, and a new page each time
      const out = [];
      for (let i = 0; i < 3; i++) {
        const d = await open(as, { line, query: '&quiet' });
        await wait(700);
        await d.tap('.big');
        out.push(await took(d, 'began'));
        await d.close();
      }
      say(as, mid(out) < limits.cold, 'the first moving picture, nothing fetched before the tap:', out);
    })(),
  );
  jobs.push(
    (async () => {
      const out = [],
        jump = [],
        mem = [];
      let d;
      for (let i = 0; i < 2; i++) {
        d = await open(as, { line });
        await wait(1800);
        await d.tap('.big');
        out.push(await took(d, 'began'));
        await wait(250);
        for (const to of [14.2, 6.7, 17.9]) {
          await d.p.evaluate(t => v.jump(t), to);
          jump.push(await took(d, 'jumped'));
          await wait(150);
        }
        if (!i) await d.close();
      }
      say(as, mid(out) < limits.ready, 'the first moving picture, its first second fetched before:', out);
      say(as, mid(jump) < limits.missing, 'a jump to a part that is not here:', jump);
      await d.until(() => v.facts().here === 1, 30000);
      for (const to of [3.3, 15.2, 8.7, 1.1, 18.3, 11.9, 5.5, 16.6]) {
        await d.p.evaluate(t => v.jump(t), to);
        mem.push(await took(d, 'jumped'));
        await wait(300);
      }
      say(as, mid(mem) < limits.memory[as], 'a jump from memory:', mem);
      const f = await d.facts();
      say(as, f.state === 'play', 'and it plays', { at: f.at, fed: f.fed.length });
      say(as, !d.wrong.length, 'nothing went wrong', d.wrong);
      await d.close();
    })(),
  );
  jobs.push(
    (async () => {
      // the same with the ordinary file and the browser's own fetching, to compare
      const d = await open(as, { line, query: '&plain' });
      await wait(700);
      await d.tap('.big');
      const a = await took(d, 'began');
      await wait(250);
      await d.p.evaluate(() => v.jump(14.2));
      const b = await took(d, 'jumped');
      say(as, null, 'the ordinary file, to compare: begins after, and jumps after', [a, b]);
      await d.close();
    })(),
  );
}
Promise.all(jobs.map(j => j.catch(e => say('?', false, String(e).slice(0, 300))))).then(done);
