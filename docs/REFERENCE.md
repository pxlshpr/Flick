# Reference

- [Attributes](#attributes)
- [Properties](#properties)
- [Methods](#methods)
- [Events](#events)
- [Colours, sizes and fonts](#colours-sizes-and-fonts)
- [Parts](#parts)
- [Words](#words)
- [React](#react)
- [The command](#the-command)
- [In a page with gestures of its own](#in-a-page-with-gestures-of-its-own)

## Attributes

| Attribute | Value | |
| --- | --- | --- |
| `src` | URL | A folder made by `flick`: the address ends in `/` or `.json`. Anything else is an ordinary video file |
| `moments` | words or JSON | `"0:14 the candles \| 0:21-0:24 a kiss"` with `\|` or a new line between them, or `[{ "at": 21, "to": 24, "label": "a kiss" }]` |
| `start` | seconds, `"0:14"`, or the label of a moment | Where it begins. It rests there, with the button of the moment lit |
| `poster` | URL | The picture it opens with. A folder has one; an ordinary file shows its first frame |
| `width`, `height` | pixels | The film's shape, so that nothing on the page moves when it is known. A folder brings it |
| `seconds` | number | The film's length, for the strip and the clock, before the film is known |
| `autoplay` | | Plays by itself, without sound, when at least half of it is in view. One at a time; it rests when it is out of view, and there is a "Tap for sound" button. Not with reduced motion |
| `loop` | | Begins again at the end |
| `muted` | | Without sound |
| `fill` | | Takes the size of the box it stands in. The picture is as large as fits, with the strip and the moments under it |
| `preload` | `auto`, `metadata`, `none` | What is fetched before the first tap, once it is near the screen. `auto`: what it takes to look right, and the first second. `metadata`: only to look right. `none`: nothing. With the phone's data saver on it is always `none` |
| `label` | text | What a screen reader calls it |
| `run-up` | seconds | A moment begins to play this long before its time, so that the eye is ready. `1` when it isn't said |
| `plain` | URL | An ordinary file for browsers that can't take pieces, when it isn't the `plain.mp4` in the folder |
| `strip` | URL | Another picture for the strip than the one in the folder |

Without `fill` it is as wide as what it stands in, and as high as the film's shape asks for, but never higher than the window.

## Properties

| Property | |
| --- | --- |
| `src`, `poster`, `muted`, `loop`, `autoplay`, `fill` | The attributes |
| `currentTime`, `duration`, `paused`, `ended` | As on a `<video>` |
| `moments` | A list or words; read, it is always a list |
| `state` | `rest`, `play`, `pause`, `wait`, `drag`, `end` or `trouble` |
| `words` | [What it says](#words) |
| `video` | Everything about the film in one object, see below |

`player.video = { … }` sets everything at once: `src`, `poster`, `width`, `height`, `seconds`, `moments`, `start`, `label`, and `credentials` (`'include'` sends cookies to another origin). When the parts of a film lie in different places, give them in place of `src`:

```js
player.video = {
  index: 'https://media.example.com/film/index.json', // or what is in it, with `base` for its files
  plain: 'https://example.com/original.mp4',
  first: 'https://example.com/poster.jpg',
  moments: [{ at: 14, label: 'the candles' }],
};
```

Giving it the same film again changes nothing, so a framework may do it as often as it likes.

## Methods

| Method | |
| --- | --- |
| `play(at?)` | Plays, from a second if one is given. The first call on a page has to come from a tap or a click. Returns a promise that is kept when it plays, or when something else came of it |
| `pause()`, `toggle()` | |
| `jump(at, { stay })` | Goes to a second and plays on from there. With `stay` it stays paused if it was. Setting `currentTime` does the same as `jump(at, { stay: true })` |
| `go(moment)` | Goes to a moment: its label, or the object |
| `stop()` | Back to how it was before it ever played. For one that goes out of sight in a gallery |
| `ahead(pieces = 2, from?)` | Fetches the beginning (or what is at a second) before anybody asks, as soon as the film that is playing can spare it |
| `FlickVideo.ahead(video, pieces, from)` | The same for a film that has no player yet |
| `facts()` | How it stands, in detail: for tests, and for whoever wants to know more than the events say |

`FlickVideo` is the element's class: `import { FlickVideo } from 'flick-video'`.

## Events

The ones a `<video>` has: `loadedmetadata`, `durationchange`, `play`, `playing`, `pause`, `waiting`, `seeking`, `seeked`, `timeupdate`, `volumechange`, `ended`, `error`.

And its own, which bubble, so that one listener can serve a whole page of players:

| Event | `event.detail` |
| --- | --- |
| `flick-state` | `{ state, at }` whenever the state changes |
| `flick-moment` | `{ moment }` when it comes to a moment |
| `flick-here` | `{ here, bytes, of }`: how much of the film has come, from 0 to 1 and in bytes |
| `flick-end` | `{}` when it is over. It stands on its last frame |
| `flick-note` | `{ what, … }`: what it measured. `began` and `jumped` say after how many ms the picture was there (`took`), whether that part had been fetched before (`here`), and how fast the connection was (`kbit`); then there are `dragged`, `went on` after a stall, and every `fault`. Worth sending home from your first visitors |

## Colours, sizes and fonts

CSS variables, on the element or on anything around it. By default the colours follow the page's `color-scheme`.

| Variable | |
| --- | --- |
| `--flick-accent`, `--flick-on-accent` | The moment that is on, and the words on it |
| `--flick-ground` | Behind buttons and words |
| `--flick-ink`, `--flick-soft` | Words, and the times beside them |
| `--flick-line` | Thin borders |
| `--flick-empty` | Where there is no picture yet |
| `--flick-radius` | Corners of the picture |
| `--flick-gap` | Between picture, strip and moments |
| `--flick-gutter` | Beside the strip and the moments; the picture goes to the edge |
| `--flick-strip-height`, `--flick-strip-width` | `58px`, and `680px` at most |
| `--flick-max-height` | Of the picture. By default everything fits into the window |
| `--flick-font`, `--flick-moment-font` | |

## Parts

For what the variables don't reach: `flick-video::part(moments) { display: none }`.

`stage` around `frame` (the picture) and in it `first`, `big` (the round button), `says` (its words over the picture) and `sound`; `bar` with `toggle` and `strip`, in it `film`, `head` (the line where it stands), `time` and `mark`; `moments` with a `moment` for each.

## Words

```js
import { FlickVideo } from 'flick-video';

Object.assign(FlickVideo.words, { play: 'Abspielen', getting: percent => `Wird geladen, ${percent} %` }); // all players
player.words = { sound: 'Ton an' }; // this one
```

They are `play`, `pause`, `again`, `place`, `moments`, `video`, `sound`, `weak`, `gone`, `retry`, and three functions: `getting(percent)`, where the percent is `null` while nobody can know it, `going(time)` and `at(time, of, moment)`.

## React

`import { Flick } from 'flick-video/react'` takes every attribute as a prop, and:

- `moments` as a list or in words, `runUp`, `autoPlay` as well as `autoplay`, `words`, `video`
- `onPlay`, `onPlaying`, `onPause`, `onEnded`, `onWaiting`, `onTimeUpdate`, … with the event, and `onState(state, at)`, `onMoment(moment)`, `onHere({ here })`, `onNote(note)`
- a `ref`, which is the element: `ref.current.play(13)`
- `className`, `style`, and anything else an element takes

Everything is written as attributes, so a server renders the whole element. To write `<flick-video>` itself in TypeScript, add `import type {} from 'flick-video/react'` once.

## The command

```
flick VIDEO...  [--out DIR]     a folder for each video, named after the file
flick FOLDER    [--out DIR]     every video in FOLDER; only what is new, or has changed, is made
flick check DIR...              looks again at what was made
```

| Option | |
| --- | --- |
| `--out DIR` | Where the folders go. Here, when it isn't said |
| `--name NAME` | Another name for the folder |
| `--side 720` | No larger than this on its shorter side |
| `--crf 25` | How close to the original: lower is closer, and larger |
| `--keys 0.5` | Seconds between key frames. `0.25` follows a finger more smoothly in a large video, and is larger |
| `--strip 0` | How many little pictures the strip has. `0`: as many as suit its length |
| `--no-plain`, `--no-first` | Leave out `plain.mp4` or `first.jpg` |
| `--again` | Make it even when nothing has changed |
| `--gentle` | In the background, giving way to everything else |
| `--json` | Say what was made as lines of JSON |

Run it with `npx github:pxlshpr/Flick`, as `npx flick` in a project that has the package, or from a script:

```js
import { make } from 'flick-video/make';

const index = await make('film.mp4', 'public/film', { side: 1080 }); // index.new says whether it was made now
```

`python3 make/flick.py` takes the same options and makes the same files. It can be imported too: `flick.make('film.mp4', 'public/film', side=1080)`.

## In a page with gestures of its own

On the picture Flick takes taps and nothing else, so a swipe to the next film, a pull to close and a pinch are yours. A finger on the strip belongs to the strip: its touch, pointer and wheel events don't reach you.

There is one `<video>` for the whole page, handed from player to player. Once somebody has tapped one, the next can begin by itself with sound, which an iPhone would otherwise refuse. In a gallery:

```js
gallery.addEventListener('change', () => {
  before.stop();
  now.play();
  next.ahead();
});
```

[`examples/swipe.html`](../examples/swipe.html) is a small one that works.
