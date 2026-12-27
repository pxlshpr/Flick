#!/bin/bash
# The package as somebody else gets it: packed, installed in an empty React project, checked by TypeScript, drawn by a
# server, taken over by the browser, and played in both engines.
#   [REACT=18] MADE=/path/to/copies bash test/react.sh
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
export ROOT="$root" MADE="${MADE:-$root/test/made}" REACT="${REACT:-19}" PLAYWRIGHT="${PLAYWRIGHT:-$root/node_modules/playwright-core}"
export WORK="${WORK:-$(mktemp -d)}"
trap 'rm -rf "$WORK"' EXIT
(cd "$root" && npm pack --silent --pack-destination "$WORK" > /dev/null)
cd "$WORK"
echo '{ "name": "try", "private": true, "type": "module" }' > package.json
npm i --silent --no-audit --no-fund ./flick-video-*.tgz "react@$REACT" "react-dom@$REACT" "@types/react@$REACT" "@types/react-dom@$REACT" esbuild typescript
cat > app.tsx <<'J'
import { useRef, useState } from 'react';
import type { FlickVideo } from 'flick-video';
import { Flick } from 'flick-video/react';

export function App() {
  const player = useRef<FlickVideo>(null),
    [state, setState] = useState('rest'),
    [n, setN] = useState(0),
    [clip, setClip] = useState('tall'),
    [moment, setMoment] = useState(''),
    [plays, setPlays] = useState(0);
  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <p id="state">{`${state} ${n} ${moment} ${plays}`}</p>
      <button id="go" onClick={() => player.current?.play()}>go</button>
      <button id="again" onClick={() => setN(n + 1)}>again</button>
      <button id="other" onClick={() => setClip('wide')}>other</button>
      <Flick
        ref={player}
        fill
        id="mine"
        className="mine"
        style={{ flex: 1, minHeight: 0 }}
        src={`/clips/${clip}/`}
        moments={[{ at: 9.4, label: 'halfway' }]}
        start="halfway"
        words={{ play: 'Abspielen' }}
        onState={s => setState(s)}
        onMoment={m => setMoment(m.label)}
        onPlaying={() => setPlays(p => p + 1)}
      />
      <flick-video src="/files/mute.mp4" moments="0:02 two" fill="" style={{ height: 100 }}></flick-video>
    </div>
  );
}
J
cat > client.tsx <<'J'
import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { App } from './app';
hydrateRoot(document.getElementById('root')!, <StrictMode><App /></StrictMode>);
J
cat > server.tsx <<'J'
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './app';
process.stdout.write(renderToString(<StrictMode><App /></StrictMode>));
J
npx tsc --noEmit --strict --jsx react-jsx --module esnext --moduleResolution bundler --target es2022 --lib es2022,dom,dom.iterable client.tsx
echo "ok    React $REACT: its types"
npx esbuild client.tsx --bundle --format=esm --jsx=automatic --outfile=client.js --log-level=warning
npx esbuild server.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=server.cjs --log-level=warning
html="$(node server.cjs)"
case "$html" in *'<flick-video'*'src="/clips/tall/"'*'halfway'*) echo "ok    React $REACT: a server draws the whole player" ;; *) echo "WRONG React $REACT: what the server drew: $html"; exit 1 ;; esac
echo "<!doctype html><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><style>body{margin:0}</style><div id=\"root\">$html</div><script type=\"module\" src=\"/app/client.js\"></script>" > index.html
cat > try.cjs <<'J'
const { webkit, chromium } = require(process.env.PLAYWRIGHT), bad = [], R = `React ${process.env.REACT}`;
(async () => {
  const s = await import(process.env.ROOT + '/test/serve.mjs');
  s.place('/app', process.env.WORK); s.place('/clips', process.env.MADE); s.place('/files', process.env.CLIPS || process.env.ROOT + '/test/clips');
  const port = await s.listen(0);
  await Promise.all([['iphone', webkit], ['pixel', chromium]].filter(([, kind]) => !process.env.ENGINES || process.env.ENGINES.includes(kind.name())).map(async ([as, kind]) => {
    const say = (ok, what, more) => { ok || bad.push(what); console.log(ok ? 'ok   ' : 'WRONG', as, `${R}: ${what}`, JSON.stringify(more)); };
    const b = await kind.launch(kind === chromium ? { args: ['--mute-audio'] } : {}), c = await b.newContext({ viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true }), p = await c.newPage(), wrong = [];
    p.on('pageerror', e => wrong.push(String(e))); p.on('console', m => ['error', 'warning'].includes(m.type()) && wrong.push(m.text()));
    const v = () => p.evaluate(() => { const f = document.querySelector('#mine'), r = f.shadowRoot.querySelector('.frame').getBoundingClientRect(); return { state: f.state, at: +f.facts().at.toFixed(1), class: f.className, says: f.shadowRoot.querySelector('.big').getAttribute('aria-label'), shape: +(r.width / r.height).toFixed(2), page: document.querySelector('#state').textContent }; });
    await p.goto(`http://127.0.0.1:${port}/app/index.html`); await p.waitForFunction(() => document.querySelector('#mine')?.facts?.().pieces, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
    const a = await v(); say(a.at === 8.4 && a.class === 'mine' && a.shape === .56 && a.says === 'Abspielen', 'it rests where it was told to begin, with its own words', a);
    await p.tap('#go'); await p.waitForFunction(() => /^play/.test(document.querySelector('#state').textContent), null, { timeout: 8000 }).catch(() => {}); await p.tap('#again'); await p.tap('#again'); await p.waitForTimeout(700);
    const d = await v(); say(d.state === 'play' && d.at > 8.8 && d.page === 'play 2 halfway 1', 'it plays on while the page is drawn again, and the page hears about it', d);
    await p.tap('#other'); await p.waitForTimeout(600); const e = await v(); say(e.state === 'rest' && e.shape > 1.7, 'another film', e);
    say(!wrong.length, 'nothing went wrong', wrong); await b.close();
  }));
  s.shut(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('WRONG', e); process.exit(1); });
J
node try.cjs
