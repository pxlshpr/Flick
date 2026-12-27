#!/bin/bash
# As a stranger: blank projects that get Flick from GitHub and from the CDN, the way the README says, and play a film.
#   test/public.sh [VERSION] [FILM.mp4]      VERSION is what stands behind Flick@ at the CDN: 1, or a branch or a commit
# No SSH key, no npm settings, an empty home: nothing that is only on this computer can help.
here=$(cd "$(dirname "$0")/.." && pwd) version=${1:-1} film=${2:-$here/test/clips/tall.mp4}
film=$(cd "$(dirname "$film")" && pwd)/$(basename "$film")
work=$(mktemp -d) && cd "$work" && mkdir home || exit 1
export HOME=$work/home npm_config_cache=$work/cache npm_config_fund=false npm_config_audit=false GIT_SSH_COMMAND=false
export NEXT_TELEMETRY_DISABLED=1 CI=1
trap 'kill $(jobs -p) 2>/dev/null; wait 2>/dev/null; rm -rf "$work"' EXIT

html() {
  mkdir html && cd html && cp "$film" film.mp4 && npx --yes github:pxlshpr/Flick film.mp4 || return 1
  local script="<script type=\"module\" src=\"https://cdn.jsdelivr.net/gh/pxlshpr/Flick@$version/flick.min.js\"></script>"
  printf '%s\n' "$script" '<flick-video src="film.mp4"></flick-video>' >index.html
  printf '%s\n' "$script" '<flick-video src="film/" moments="0:01 one | 0:02 two"></flick-video>' >folder.html
}
react() {
  npx --yes create-vite@latest react --template react --no-interactive && cd react && npm install &&
    npm install github:pxlshpr/Flick || return 1
  cp -R ../html/film public/film
  cat >src/App.jsx <<'JSX'
import { Flick } from 'flick-video/react';

export default function App() {
  return <Flick src="/film/" moments={[{ at: 1, label: 'the candles' }]} onEnded={() => console.log('over')} />;
}
JSX
  npx vite build
}
nextjs() {
  npx --yes create-next-app@latest next --js --app --no-src-dir --no-tailwind --no-linter --use-npm --disable-git --yes &&
    cd next && npm install github:pxlshpr/Flick || return 1
  cp -R ../html/film public/film
  cat >app/page.js <<'JSX'
import { Flick } from 'flick-video/react';

export default function Home() {
  return <Flick src="/film/" moments={[{ at: 1, label: 'the candles' }]} />;
}
JSX
  npx next build
}

(html) >html.log 2>&1 || { tail -20 html.log; echo "WRONG html"; exit 1; }
tail -2 html.log
(react) >react.log 2>&1 &
(nextjs) >next.log 2>&1 &
wait
for p in react next; do [ -d $p/dist ] || [ -d $p/.next ] || { tail -20 $p.log; echo "WRONG $p"; }; done
node "$here/test/serve.mjs" --port 8551 --host 127.0.0.1 --at "/=$work/html" >/dev/null 2>&1 &
(cd react && exec npx vite preview --port 8552 --host 127.0.0.1) >/dev/null 2>&1 &
(cd next && exec npx next start -p 8553 -H 127.0.0.1) >/dev/null 2>&1 &
sleep 4
node "$here/test/plays.cjs" http://127.0.0.1:8551/index.html http://127.0.0.1:8551/folder.html http://127.0.0.1:8552/ http://127.0.0.1:8553/
status=$?
echo "react $(node -p "require('$work/react/node_modules/react/package.json').version"), vite $(node -p "require('$work/react/node_modules/vite/package.json').version"), next $(node -p "require('$work/next/node_modules/next/package.json').version")"
exit $status
