#!/bin/bash
# The React example, for real: its types, bundled as a site would do it, and played in both engines. Fetches React and esbuild into a temporary folder.
#   MADE=/path/to/copies bash test/react.sh
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"; export ROOT="$root" MADE="${MADE:-$root/test/made}" WORK="${WORK:-${TMPDIR:-/tmp}/flick-react}" PLAYWRIGHT="${PLAYWRIGHT:-$root/node_modules/playwright-core}"
mkdir -p "$WORK/src" && cd "$WORK" && rm -f src/*
[ -f package.json ] || echo '{ "name": "flick-react-try", "private": true, "type": "module" }' > package.json
[ -d node_modules/react ] || npm i --silent --no-audit --no-fund react react-dom esbuild typescript @types/react @types/react-dom
cp "$root/flick.js" "$root/flick.d.ts" "$root/examples/FlickPlayer.tsx" src/
cat > src/app.tsx <<'J'
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FlickPlayer } from './FlickPlayer';
import type { FlickVideo } from './flick.js';
function App() {
  const player = useRef<FlickVideo>(null), [state, setState] = useState('rest'), [n, setN] = useState(0), [clip, setClip] = useState('tall'), [moment, setMoment] = useState('');
  return <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
    <p id="state">{state} {n} {moment}</p>
    <button id="go" onClick={() => player.current?.play()}>go</button><button id="again" onClick={() => setN(n + 1)}>again</button><button id="other" onClick={() => setClip('wide')}>other</button>
    <FlickPlayer ref={player} fill className="mine" style={{ flex: 1, minHeight: 0 }} video={{ index: `/clips/${clip}/index.json`, moments: [{ at: 9.4, label: 'smiling' }], start: 'smiling' }} onState={s => setState(s)} onMoment={m => setMoment(m.label)} />
  </div>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
J
npx tsc --noEmit --strict --jsx react-jsx --module esnext --moduleResolution bundler --target es2022 --lib es2022,dom,dom.iterable src/app.tsx && echo "ok    its types"
npx esbuild src/app.tsx --bundle --format=esm --jsx=automatic --outfile=app.js --log-level=warning
cp src/flick.js src/there.mjs && node --input-type=module -e "const { FlickVideo, words } = await import('$WORK/src/there.mjs'); if (typeof FlickVideo !== 'function' || !words.play) process.exit(1); console.log('ok    a server can import it as well')"
echo '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/app/app.js"></script>' > index.html
cat > try.cjs <<'J'
const { webkit, chromium } = require(process.env.PLAYWRIGHT), bad = [];
(async () => {
  const s = await import(process.env.ROOT + '/test/serve.mjs'); s.place('/app', process.env.WORK); s.place('/clips', process.env.MADE); const port = await s.listen(0);
  await Promise.all([['iphone', webkit], ['pixel', chromium]].map(async ([as, kind]) => {
    const say = (ok, what, more) => { ok || bad.push(what); console.log(ok ? 'ok   ' : 'WRONG', as, what, JSON.stringify(more)); };
    const b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}), c = await b.newContext({ viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true }), p = await c.newPage(), wrong = []; p.on('pageerror', e => wrong.push(String(e))); p.on('console', m => ['error', 'warning'].includes(m.type()) && wrong.push(m.text()));
    const v = () => p.evaluate(() => { const f = document.querySelector('flick-video'), r = f.shadowRoot.querySelector('.frame').getBoundingClientRect(); return { state: f.state, at: +f.facts().at.toFixed(1), class: f.className, fill: f.hasAttribute('fill'), shape: +(r.width / r.height).toFixed(2), page: document.querySelector('#state').textContent }; });
    await p.goto(`http://127.0.0.1:${port}/app/index.html`); await p.waitForFunction(() => document.querySelector('flick-video')?.facts?.().pieces, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300); const a = await v(); say(a.at === 8.4 && a.class === 'mine' && a.fill && a.shape === .56, 'it rests where it was told to begin', a);
    await p.tap('#go'); await p.waitForFunction(() => /^play/.test(document.querySelector('#state').textContent), null, { timeout: 8000 }).catch(() => {}); await p.tap('#again'); await p.tap('#again'); await p.waitForTimeout(700); const d = await v(); say(d.state === 'play' && d.at > 8.8 && d.page === 'play 2 smiling', 'it plays on while the page is drawn again, and the page hears about it', d);
    await p.tap('#other'); await p.waitForTimeout(600); const e = await v(); say(e.state === 'rest' && e.shape > 1.7, 'another video', e); say(!wrong.length, 'nothing went wrong', wrong); await b.close();
  })); s.shut(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('WRONG', e); process.exit(1); });
J
node try.cjs
