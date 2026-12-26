# Flick

A video player for short videos on a website: the 5 to 60 second kind, mostly tall, that people send each other. Longer ones work too.

- **It starts at once and jumps at once**, on a slow line as well. The piece that is wanted is fetched first, then the rest, and everything that has come stays in memory.
- **A strip of little pictures** under the video is the one control. A finger on it moves the video, letting go plays from there. A tap on the picture plays or pauses.
- **Moments**: marks on the strip and buttons under it. A tap on "smiling 0:15" lights the button at once and goes there.
- **It always shows what it is doing**: what hasn't come yet is pale on the strip, a wait has its real percent, and a soft picture of the place it is going to is there meanwhile. No grey layer, no spinner, no "10 seconds forward".
- One file, `flick.js`. No build step, nothing else needed. iPhone, Android, computers.

![On a phone: before, playing, going to a moment, dragging](docs/look.jpg)

On a line of 4 Mbit/s with a quarter of a second before each answer:

| | Flick | the browser's own player, the same file |
|---|---|---|
| first moving picture | 0.35 s, or 0.15 s when its first second was fetched ahead | 0.55 to 0.75 s in the test, 2.5 to 3.6 s measured over the internet |
| a jump to a part that hasn't come | 0.45 to 0.65 s | 0.55 to 0.65 s in the test, 2.8 to 3.2 s measured over the internet |
| a jump to a part that has | 0.03 s in Chrome, 0.2 s in Safari with a soft picture after 0.05 s | 0.15 s |

## 1. Make the playing copy

```sh
python3 make/flick.py birthday.mp4 --out public/videos      # or a whole folder of videos
```

This needs `ffmpeg` and Python 3.9, nothing else. It makes `public/videos/birthday/` with everything the player wants, and next time makes only what is new or has changed. About 5 seconds of work for a 25 second video; `--gentle` keeps it in the background.

| in the folder | what it is |
|---|---|
| `index.json` | what the player reads first: size, length, where each piece starts and how large it is (3 to 6 kB) |
| `KEY-0.m4s`, `KEY-1.m4s` … | the video in pieces of about a second |
| `strip.jpg` | the little pictures |
| `first.jpg` | the picture it opens with |
| `plain.mp4` | the ordinary file, for a phone that cannot take pieces |

`python3 make/flick.py --help` has the options. A video larger than 720 across is made smaller (`--side 1080` keeps more); for a large one `--keys 0.25` gives twice as many whole pictures, so that it still follows a finger. `--no-plain` leaves out the ordinary file, for a site that has the original: give the player that as `plain`. `flick.py check DIR` looks again at what was made. From Python:

```python
import sys; sys.path.insert(0, '/path/to/Flick/make')
import flick
index = flick.make('birthday.mp4', 'public/videos/birthday', plain=False, gentle=True)     # raises flick.Trouble, in words, when it can't
index['new'], index['seconds'], index['w'], index['h']
```

## 2. Put it on a page

```html
<script type="module" src="/flick.js"></script>
<flick-video src="/videos/birthday/index.json" moments='[{"at": 14, "label": "the candles"}]'></flick-video>
```

It is as wide as what it stands in, and takes the video's shape. With the attribute `fill` it fits itself into a box that has a height: the picture as large as fits, tall or wide, the strip and the moments under it.

From a script:

```js
import { FlickVideo } from '/flick.js';

const player = document.createElement('flick-video');
player.setAttribute('fill', '');
player.video = {
  index: 'https://media.example.com/birthday/index.json',
  moments: [{ at: 14, label: 'the candles' }, { at: 21.5, to: 24, label: 'a kiss' }],
  label: 'Birthday',                                     // what a screen reader calls it
  start: 'the candles',                                  // where it begins when nobody says otherwise: one of the moments (with its run-up), or a second
  // all of these can be left out; those that are known make it look right before the index has come
  first: '…/first.jpg', width: 464, height: 832, seconds: 31, plain: '…/original.mp4',
};
box.append(player);
button.onclick = () => player.play(13);                  // inside the tap: a phone wants that the first time
```

In React or Next: copy `flick.js`, `flick.d.ts` and [`examples/FlickPlayer.tsx`](examples/FlickPlayer.tsx) into the project, and use `<FlickPlayer video={{…}} fill />`.

### What it can be told

| | |
|---|---|
| `play(at?)` | plays, from a second if one is given; the first time from `start`. The very first one inside a tap, or the phone won't let it make a sound |
| `jump(at, { stay })` | goes there and plays on; with `stay` it stays still if it was paused |
| `go(moment)` | goes to one of the moments (it, one just like it, or its label), a second before it (`run-up="1.4"` changes that) |
| `pause()`, `toggle()` | |
| `stop()` | back to how it was before it was ever played; lets go of the video. For one that goes out of sight |
| `ahead(pieces = 2, from?)` | fetches what it will begin with (or what is at a second) before anybody asks, once the one that plays has a good lead |
| `FlickVideo.ahead(video, pieces, from)` | the same for a video that has no player yet |
| `state`, `at`, `seconds`, `facts()` | how it stands. `state` is `rest`, `play`, `pause`, `wait`, `drag`, `end` or `trouble` |

With `start` it rests at that place: the line on the strip stands there, the button of the moment is lit, and what is fetched ahead is that part. The big button, `play()` and a tap on the picture all begin there; "again" at the end begins at the beginning. (Give the picture of that place as `first`, if you have it.)

By itself it fetches the first second it will need when it comes into view (`preload="none"`: not), and all of the video once it plays; of one longer than 100 seconds only what lies around where it is.

### What it tells

Events on the element, which bubble:

| | `event.detail` |
|---|---|
| `flick-state` | `{ state, at }` |
| `flick-here` | `{ here, bytes, of }`: how much of it has come, 0 to 1 |
| `flick-moment` | `{ moment }`: which one it is at |
| `flick-end` | it is over. It stands on its last picture; play the next one from here if you like |
| `flick-note` | `{ what, … }`: `began` and `jumped` with how long they `took` in ms and whether it was `here`, `dragged`, `went on` after a stall, and every `fault`. `kbit` is how fast the line was. Worth sending home from the first visitors |

### Its looks

CSS variables, on the element or anything around it:

`--flick-ground` (what words and buttons stand on), `--flick-ink`, `--flick-soft` (the times), `--flick-line`, `--flick-accent`, `--flick-on-accent`, `--flick-empty` (before there is a picture), `--flick-strip-height` (58px), `--flick-strip-width` (680px, at most), `--flick-gutter` (space beside the strip; the picture goes to the edge), `--flick-gap`, `--flick-radius` (of the picture), `--flick-max-height`, `--flick-font`, `--flick-moment-font`.

And parts, for anything else: `flick-video::part(moments) { display: none }`. They are `frame`, `first`, `big`, `says`, `sound`, `bar`, `toggle`, `strip`, `film`, `head`, `time`, `mark`, `moments`, `moment`.

Its words: `Object.assign(FlickVideo.words, { play: 'Abspielen', getting: p => `Wird geladen, ${p} %` })` for all players, `player.words = {…}` for one. They are at the top of `flick.js`.

### In a viewer with gestures of its own

On the picture it takes taps and nothing else, so a push to the next one, a pull to close and a pinch are yours. A finger on the strip belongs to the strip: its touch, pointer and wheel events don't go up to you, and it doesn't scroll what it stands in.

There is one `<video>` for the whole page, handed from player to player. So once somebody has tapped one, the next can begin by itself, with sound: `next.play()`. The one before keeps its last picture. Call `stop()` on it when it is out of sight, and `ahead(2)` on the one after.

## 3. What the server has to do

- **Hand out files.** That is all; it needs no ranges for the pieces. For the ordinary file (`plain`) it does: `Range` answered with `206`, or an iPhone won't play it.
- **From another address than the page**: `Access-Control-Allow-Origin` with the page's address (or `*`) on all of them. The requests are plain ones, so there is no `OPTIONS` before them. Cookies go along with `credentials: 'include'`, which wants `Access-Control-Allow-Credentials: true` and the address instead of `*`.
- **`Cache-Control`**: `public, max-age=31536000, immutable` for `*.m4s` (their names change with what is in them), `no-cache` for the rest.
- **HTTP/2** if it can, so that the small requests share one connection. HTTP/1.1 works, with keep-alive.
- **A key in the address**: whatever `?query` the index is asked with goes along with its pieces and pictures.
- **A Content-Security-Policy** needs `media-src blob:`, and the server's address under `connect-src`, `img-src` and `media-src`.
- Send `Content-Length`, and don't compress the pieces.

## How it works

A `<video>` with an address decides by itself what to fetch, in large requests, and a jump waits behind what is already on its way. So the video is cut into pieces of a second, the page asks for them one after the other, each just early enough to follow the one before, and hands them to the video through `ManagedMediaSource` (iPhone, from iOS 17.1) or `MediaSource` (everything else). A jump drops what is no longer wanted. What has been fetched stays in memory (90 MB for the whole page, the oldest video goes first), so going back costs nothing.

- Each piece begins with a whole picture and has another half-way: that is what lets it follow a finger, 60 pictures a second.
- A piece is written in quarters, because Chrome shows nothing of a part until all of it is there.
- No b-pictures. They save 2 to 8 percent, and bring a shift between sound and picture that players undo differently.
- Sound that is fine goes in untouched. Each bit of it goes with the piece it ends in, so every piece can be played from its first moment.
- It measures the line all the while, because one that was quick a minute ago can be slow now: the piece that is waited for has the line to itself until its own bytes have told how fast it is. On a line slower than the film it waits once, until a few seconds will run without a stop, and the percent says how far that is. (Before that it set off with a crumb in hand and stopped twelve times in eight seconds.)
- Where pieces can't be had (an iPhone before iOS 17.1, no index, trouble twice), it plays the ordinary file and looks the same.
- Every 100 ms it looks whether the video moves. One that stands still with everything there is nudged, then sent there again, then rebuilt, then given the ordinary file.

## Trying it, and testing it

```sh
npm i --no-save playwright-core && npx playwright-core install webkit chromium      # once
node test/all.mjs                         # makes ten made-up clips, their copies, and runs everything (about 2 minutes)
node test/line.mjs                        # what is fetched when, on twenty-two kinds of lines: no browser, a few seconds. Give it another flick.js as well, and it shows both side by side
node test/rough.cjs iphone cut            # one device, only the tests with that word
bash test/react.sh                        # the React example: its types, and played in both engines
```

(On a computer that is busy with something else the timings come out wrong. Run `node test/times.cjs` again when it is quiet.)

`test/serve.mjs` is a server with poor lines: put `/line-4000-250/` before an address and it comes at 4000 kbit/s, a quarter of a second late. Lines can be cut and mended while something plays, and turn slow, or bring everything in lumps.

[`try/`](try/index.html) is a page for a real phone: `node test/serve.mjs --port 8536 --host YOUR_IP --at /=. --at /clips=DIR --log log.jsonl`, with `DIR` full of copies and a `list.json` of `[{ "name", "label", "moments" }]`. It has a switch for the line and writes how long everything took into the log.

[`demo/`](demo/index.html) is a page to show it off, on the internet at **https://pxlshpr.app/flick**: four little films, the light of the picture on the whole page, a button that makes the line slow. It is made to be recorded on a phone as well: opened from the Home Screen (Share › Add to Home Screen) it has no browser's bars and shows every touch as a white dot. `?touches=on` or `off` says so by hand, `?film=sea` opens one of them. On a computer there are arrows, the keys ← → and space, and the films beside can be clicked.

```sh
python3 demo/films.py DIR                                       # cuts the four films out of free clips and makes their copies. It says which clips to put in DIR/src by hand
node test/serve.mjs --port 8536 --host YOUR_IP --at /=. --at /demo/clips=DIR/made      # then http://YOUR_IP:8536/demo/ on the phone
node demo/card.cjs http://YOUR_IP:8536/demo/ DIR/made/card.jpg  # the picture that goes with a shared link
node demo/publish.mjs DIR/made SITE https://pxlshpr.app/flick   # packs it, looks through all of it for private words, and puts it in the website's folder: SITE/flick
python3 demo/homecard.py DIR/made SITE/flick-strip.svg          # the little moving strip on the card that leads there from the site's home page
```

- The site is `pxlshpr-website`, a public repository, sent out by hand from what is committed there: commit `flick/`, then `git archive HEAD | tar -x -C NEW_EMPTY_FOLDER`, and in that folder `vercel link --project pxlshpr --yes` and `vercel deploy --prod --yes`. How it is served (what may be kept for good, and that the page can reach nothing but its own address) is in the site's `vercel.json`.
- Then try it where it is: `node test/demopage.cjs https://pxlshpr.app/flick OUT` as a phone, with pictures, `test/demowide.cjs` as a computer, `test/livetimes.cjs` for how quick it is from here.
- What goes out is one packed script and the films, 17 MB for all four; no visitor is counted and nothing is written down. Words that must never be in it go in `DIR/private-words.txt`, a line each.
- The free plan has 100 GB a month for all of the account's sites together. That is some 6,000 people who watch all four films.
- On a slow line a film's weight is what tells: these have 1.4 to 2.3 Mbit/s. In the first cut they had nearly three times that, and an iPhone took 0.7 s to the first picture.
