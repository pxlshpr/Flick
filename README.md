# Flick

[![tests](https://github.com/pxlshpr/Flick/actions/workflows/test.yml/badge.svg)](https://github.com/pxlshpr/Flick/actions/workflows/test.yml) [![MIT license](https://img.shields.io/badge/license-MIT-d6235f)](LICENSE)

A web player for short videos. They start at once, jump at once, and you move them with a strip of little pictures from the film.

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/pxlshpr/Flick@1/flick.min.js"></script>
<flick-video src="film.mp4"></flick-video>
```

That is all it takes, with any MP4. One file, 22 KB on the wire, no dependencies, no build step. It works in plain HTML and in any framework, on iPhone, Android and computers.

![Flick on a phone: before it plays, playing, on its way to a moment, and with a finger on the strip](docs/look.jpg)

**[Try the demo](https://pxlshpr.app/flick)**, or read [the page for developers](https://pxlshpr.app/flick/developers), with a recording of what it does differently.

## Why

A browser's own controls are made for films of an hour. In a video of 12 seconds, "10 seconds forward" is no help. A layer of controls lies over the picture. And a jump to a part that hasn't loaded yet leaves you with a picture that is frozen, or black, and no word about why.

Flick is made for videos of 5 to 60 seconds, tall ones first (longer and wide ones work too):

- **A strip of frames is the one control.** Put a finger on it and the film follows; let go and it plays from there. A tap on the picture plays or pauses.
- **Moments.** Name the places people look for, and each gets a mark on the strip and a button under it: `moments="0:14 the candles | 0:21 a kiss"`.
- **It fetches the second you asked for first**, then what follows. What has come stays in memory, so going back costs nothing.
- **It always shows what it is doing.** Parts that haven't loaded are pale on the strip, a wait has its real percent, and a soft picture of the place it is going to is there from the first frame on.

How long from the tap until the film moves, in seconds. The same film of 22 seconds at the same quality, on a connection of 3.6 Mbit/s that takes 0.25 s to answer; the middle of ten tries, and the slowest in brackets:

| | Safari's own player | Flick in Safari | Chrome's own player | Flick in Chrome |
| --- | --- | --- | --- | --- |
| Play from the start | 3.0 | **0.15** | 0.08 | **0.07** |
| The first tap is on a moment | 3.6 (4.5) | **0.83** (1.1) | 1.3 (2.6) | **0.72** (1.0) |
| Jump to a part that hasn't loaded | 1.9 (3.6) | **0.77** (1.0) | 1.3 (2.6) | **0.73** (1.0) |

The heavier the film, the more it gains. Chrome's own player starts just as quickly, and in a lighter film (0.8 Mbit/s instead of 1.2) it jumped just as quickly too. Safari's took three seconds to start with either.

Measured with [`test/compare.cjs`](test/compare.cjs) in both browsers' engines on a Mac. Run it with a film of your own: `node test/compare.cjs film.mp4`.

## Make a film start at once

An ordinary file plays as well as the browser loads it. For the speed in the table, turn it into a folder once. This needs [ffmpeg](https://ffmpeg.org) and Node:

```sh
npx github:pxlshpr/Flick film.mp4
```

```html
<flick-video src="film/"></flick-video>
```

The folder has the film in pieces of a second (`*.m4s`), an index, the strip, the first picture, and an ordinary MP4 for browsers that can't take pieces. Put it with your other static files; any web server or CDN will do ([what the server has to do](docs/HOSTING.md)).

`npx github:pxlshpr/Flick videos/ --out public/films` does a whole folder, and only what is new or has changed. `--help` has the rest. No Node where you make them? [`make/flick.py`](make/flick.py) makes the same files with nothing but Python and ffmpeg.

## In a project

```sh
npm install github:pxlshpr/Flick
```

**React and Next.js.** Works with server rendering, needs no `'use client'` of yours:

```jsx
import { Flick } from 'flick-video/react';

<Flick src="/film/" moments={[{ at: 14, label: 'the candles' }]} onEnded={next} />;
```

**Everything else.** Import it once, and `<flick-video>` is an element like any other:

```js
import 'flick-video';
```

Vue wants to know that it isn't one of its own components: `compilerOptions: { isCustomElement: tag => tag === 'flick-video' }`. Angular wants `CUSTOM_ELEMENTS_SCHEMA`. Svelte, Solid, Astro and Preact want nothing. There are [examples](examples) for each kind.

**With an AI.** Tell it to read `https://pxlshpr.app/flick/llms.txt`, one page with everything it needs to put Flick into your project.

## Use it

What has the name of something on a `<video>` does the same as there.

```html
<flick-video
  src="/film/"
  moments="0:14 the candles | 0:21-0:24 a kiss"
  width="720" height="1280"
  style="--flick-accent: #0a7d5a; --flick-radius: 18px"
></flick-video>
```

```js
const player = document.querySelector('flick-video');

player.play(); // the first time inside a tap or click, as with every video that has sound
player.play(13); // from a second
player.go('the candles'); // to a moment
player.pause();
player.currentTime; // and duration, paused, ended, muted, loop, …

player.addEventListener('ended', () => next.play());
player.addEventListener('flick-moment', e => console.log(e.detail.moment.label));
```

| Attribute | |
| --- | --- |
| `src` | a folder made by `flick` (ends in `/`), or any video file |
| `moments` | `"0:14 the candles \| 0:21-0:24 a kiss"`, or JSON: `[{ "at": 14, "label": "the candles" }]` |
| `start` | where it begins: a second, `"0:14"`, or the label of a moment |
| `poster`, `width`, `height` | as on a `<video>`. A folder brings its own |
| `autoplay` | plays by itself, without sound, when it is in view; one at a time, and there is a button for the sound |
| `loop`, `muted` | as on a `<video>` |
| `fill` | takes the size of the box it stands in, whatever the film's shape |
| `preload="none"` | fetches nothing before the first tap |

Colours, sizes and fonts are CSS variables, every part of it can be reached with `::part()`, and every word it says can be changed or translated. All of that, and the rest of the methods and events, is in [the reference](docs/REFERENCE.md).

## Browsers

Safari, Chrome, Edge, Firefox and Samsung Internet of the last few years, and every browser on iPhone. Pieces need `ManagedMediaSource` (iPhone, from iOS 17.1) or `MediaSource` (everything else); where there is neither it plays the ordinary file, and looks the same.

It is tested in the engines of Safari, Chrome and Firefox, on made-up connections that are slow, that break, that turn slow halfway, and with twenty wild taps and drags in a row.

It is not for hours of film, live video or copy protection. There is one quality for everybody, about 1 to 2 Mbit/s at 720p.

## Documentation

- [Reference](docs/REFERENCE.md): every attribute, method, event, CSS variable and part
- [How it works](docs/HOW-IT-WORKS.md): why a jump is slow, what Flick does instead, and what browsers do that nobody tells you
- [What is in a folder](docs/FORMAT.md): the format of the pieces and the index
- [Hosting](docs/HOSTING.md): caching, other origins, Content-Security-Policy
- [llms.txt](llms.txt): all of it on one page, for AIs

## Contributing

Fixes and improvements are welcome, large and small. [CONTRIBUTING.md](CONTRIBUTING.md) says how to run and test it, and has a list of things that would be good to have, captions first. If something doesn't work for you, [open an issue](https://github.com/pxlshpr/Flick/issues); a link to the page and the name of the phone help most.

## License

[MIT](LICENSE). Made by [Ahmed Ragheb Khalaf](https://pxlshpr.app).
