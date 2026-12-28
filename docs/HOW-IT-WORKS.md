# How it works

What makes a jump slow in an ordinary player, what Flick does instead, and what we learned about browsers on the way. The code has the same order: [`flick.js`](../flick.js) is one file with a map at its top.

## The problem

Give a `<video>` an address and the browser decides what to fetch. It is good at films of an hour. Tap a moment in the middle of a short one, on a connection that isn't fast, and this happens. It is a recording from Safari's engine, on 3.6 Mbit/s with 0.25 s before each answer; the tap goes to 0:12.9 of 22 seconds:

| After the tap | The browser's own player | Flick |
| --- | --- | --- |
| 0 s | black | a soft picture of 0:12.9, from the strip |
| 0.28 s | data for 0:07 arrives, where its last request had ended | data for 0:12 arrives, and nothing else |
| 0.80 s | 0:07 to 0:08 is here. What it needs, from 0:11.7 on, comes in drips beside it | all of 0:12 to 0:13 is here |
| 0.95 s | black | **it moves** |
| 2.8 s | the first picture, standing still | it is at 0:14.8 |
| 3.6 s | **it moves** | |

(The same recording as a picture that runs: [pxlshpr.app/flick/developers](https://pxlshpr.app/flick/developers).)

Four things are wrong there, and only one of them is speed:

1. **Order.** Most of what the connection carried was not what somebody was waiting for.
2. **Key frames.** A video can only be shown from a key frame on. Here the one before 0:12.9 was a second away; in what a phone or a messenger writes it can be ten.
3. **Caution.** Safari begins only when it believes it can play to the end without a stop. From the start of the same film it takes 3 seconds.
4. **Silence.** Nothing on the screen says that a tap was heard.

## Pieces of a second

[`flick`](../make/flick.mjs) (the command) makes a copy that is cut into pieces of about a second. Each is an MP4 fragment that begins with a key frame and can be played with nothing but itself and a header of 1 KB, which is in the index. The page fetches pieces with `fetch()` and hands them to the `<video>` through [`ManagedMediaSource`](https://developer.mozilla.org/en-US/docs/Web/API/ManagedMediaSource) (iPhone, from iOS 17.1) or [`MediaSource`](https://developer.mozilla.org/en-US/docs/Web/API/MediaSource) (everything else). Now the page decides what comes first.

Details that turned out to matter:

- **Key frames every half second**, two in each piece. A `<video>` that is dragged can show a key frame at once, and has to work its way there from it for every other frame.
- **Each piece is four fragments of a quarter second.** Chrome shows nothing of a fragment until its last byte is there. Safari shows what has come.
- **The sound lies in front of the pictures** in each fragment, and each bit of sound goes with the piece it ends in. So what has come of a piece can be played, from its first moment.
- **No B-frames.** They save 2 to 8 percent, and bring a shift between sound and picture that players undo in different ways. With ffmpeg's `negative_cts_offsets` the picture began 0.067 s after the sound.
- **The sound is copied when it can be**: AAC-LC that begins with the picture and has no holes. Otherwise it is made again.
- Videos that are stored lying down with a "turn me" mark are turned for real. HDR is brought to what every screen shows. Uneven frame rates, as phones write them, stay as they are.

ffmpeg makes one clean MP4 in one pass, and the cutting is done by the maker itself, because ffmpeg's own fragments split the sound loosely at the edges. [FORMAT.md](FORMAT.md) has every byte.

## What is fetched, and when

This is the heart of it: `line` in the code.

**One request after the other.** The obvious idea, several pieces at once, is wrong: they share the connection, and the one somebody waits for gets a part of it. Flick asks for the next piece just early enough that its first byte follows the last byte of the one before. The connection is always full, the wanted piece has all of it, and a jump has next to nothing to wait behind.

**So it has to know how fast the connection is.** It measures two things all the time: how long an answer takes, and how fast bytes come once they do. What it measured a minute ago says little, since phones walk out of Wi-Fi. After a pause, the piece that is wanted has the connection to itself until its own bytes have told. A silence in the middle of a piece counts as slowness; a silence before its first byte doesn't, that is only the way there and back.

**A jump drops what is no longer wanted**, unless it is nearly here, and asks for the piece it needs at once.

**One wait instead of many.** On a connection slower than the film, the naive player starts as soon as it has a picture, and stops again half a second later, again and again: twelve times in eight seconds in our test. Flick works out from the speed whether the next few seconds will run, and gives the `<video>` its data only then. That wait has a percent, and it reaches 100 when the film starts.

**What has come stays**, up to 90 MB for the whole page. Films longer than 100 seconds are fetched only around the place where they are.

**Before the first tap** a player near the screen fetches its index, its strip and its first second. That is why a start takes a tenth of a second.

## A finger on the strip

The strip is one JPEG with 10 to 24 little pictures. While a finger moves, the picture above has to follow, on data that may not be here:

- Where nothing has come yet it shows the strip's little picture, softened, in the size of the film. The same picture stands in for the first moments of every jump. That is what makes a tap feel heard.
- Where the film is here, it seeks: one seek at a time, and the next one goes to wherever the finger is by then. Setting `currentTime` for every move of the finger chokes every browser.
- Let go, and it plays from there.

## Always say why

Ten times a second Flick looks at the `<video>`: is it moving, and if it should and doesn't, why not? Longer than a tenth of a second, light passes over the picture; longer than a third, there are words: how much of what is needed is here, in percent, or where it is going. After five seconds without data it says that the connection is weak and that it is still trying. After 25 there is a button.

A `<video>` that has everything and still stands is nudged, then sent there again, then rebuilt, then given the ordinary file. Each push gets twice as long as the one before: with a fixed time, a very slow phone never arrives.

## An ordinary file

`src="film.mp4"` works as well, at the speed of the browser's own loading. What the folder would have told comes from the file itself: a second, silent `<video>` looks through it once and gives the length, the shape, the first picture, and 10 to 16 little pictures for the strip. It does so only when nothing that plays needs the connection, for one film at a time, and not for large or long files; whatever is missing is filled in while the film plays.

## One `<video>`

All players on a page share one `<video>` element, which moves from shadow root to shadow root.

An iPhone lets a page make sound only after a tap **on that very element**. With one element, the first tap on any player opens all of them, so the next film in a gallery can begin by itself. It is also the way around the small number of videos an iPhone holds at once. The player that gives it up keeps its last frame, on a canvas.

## What browsers do, and nobody tells you

Each of these cost an evening.

- **`ManagedMediaSource` never opens** unless `video.disableRemotePlayback = true`, or there is a second source for AirPlay. No error, only silence.
- **It takes back what it was given** when the phone needs memory (`bufferedchange`, `removedRanges`). Keep the pieces, and hand them over again.
- **Safari can stand for a second after a jump**, `playing` said, `readyState` 3, with data coming in, when the jump lands on its one frame with nothing behind it. With 0.10 s behind it, it hung 6 times of 6, with 0.15 s 3 times, 0.20 s once, 0.25 s never. Flick hands over at least 0.3 s.
- **A jump in Safari takes 0.13 to 0.23 s while it plays**, however it is done, and 0.012 s when it is paused. Pausing first and playing again makes it worse.
- **Chrome stops 0.1 to 0.3 s before the end** of what it has. "There is a frame at this second" doesn't mean that it can go on.
- **`seeked` doesn't mean that the picture is there**, neither on the screen nor for `drawImage`. `requestVideoFrameCallback` does, also for a `<video>` that is on no page. (A busy Safari drew the frame before in 1 to 3 of 32 cases.)
- **An iPhone takes `touchend` and `click` for a tap, not `pointerup`.** Ask for sound again there when a drag was the first touch.
- **The last byte of an answer comes before the end is told.** Wait for the end, and a film on a fast connection stands still at the edge of a piece for up to half a second.
- **CSS variables of a component need names that nobody else has** (`--_ink`, not `--ink`): a page with `--ink` of its own and `flick-video { --flick-ink: var(--ink) }` makes a circle, and CSS drops both without a word.

## What it costs

- A step before you publish: ffmpeg, about 5 seconds for a film of 25.
- **A larger file.** The key frames and the missing B-frames make the copy about half as large again as ffmpeg's own at the same quality (42 to 60 percent in three films). `--keys 1` brings that down to a third, and gives up some of the smoothness under a finger. Next to what a phone wrote it is still small.
- One quality for everybody. For minutes and hours, HLS or DASH with several qualities is the better tool.
- 22 KB of script.

## How it is tested

`npm test` makes ten films (uneven frame rates, sound that starts late or has holes, lying down, 150 seconds long), in which every frame carries its own number as black and white squares. So a test can read off the screen which frame is shown, and compare it with where the player says it is.

They are played in the engines of Safari and Chrome through a server with bad connections: slow ones, ones that are cut and mended, that refuse, that hang up, that turn slow in the middle, that bring everything in lumps. A watcher looks thirty times a second whether the film stood still without a word about it.

The order of fetching has a test of its own that needs no browser: [`test/line.mjs`](../test/line.mjs) runs it against 22 kinds of connections in made-up time, in seconds.
