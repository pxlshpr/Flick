# What is in a folder

`flick film.mp4` makes this:

| File | |
| --- | --- |
| `index.json` | What the player reads first, 2 to 6 KB |
| `NAME-0.m4s`, `NAME-1.m4s`, … | The film, in pieces of about a second |
| `strip.jpg` | The little pictures of the strip, on one sheet |
| `first.jpg` | The first frame, full size |
| `plain.mp4` | An ordinary MP4 of the same, for browsers that can't take pieces |

The format has the number 1, and will keep it as long as old players can play new folders and the other way round. You can make these files with a tool of your own.

## index.json

```jsonc
{
  "flick": 1, // the format
  "key": "a0c6eba880", // stands for the video and the settings it was made with: the same key, nothing to do
  "w": 720, // the film's shape in pixels, turned the right way
  "h": 1280,
  "seconds": 22.375,
  "type": "video/mp4; codecs=\"avc1.64001f, mp4a.40.2\"", // for MediaSource.isTypeSupported and addSourceBuffer
  "open": "AAAAGGZ0eXBp…", // the header (ftyp and moov) in base64, given to the browser before any piece
  "pieces": {
    "name": "5b0c1f77e2-{n}.m4s", // where they are, beside this file
    "at": [0, 1, 2, 3], // the second each begins at
    "bytes": [208896, 195102, 187311, 203544] // and how large it is
  },
  "keys": [0, 0.5, 1, 1.5], // where the key frames are
  "first": "first.jpg",
  "strip": { "src": "strip.jpg", "n": 22, "across": 22, "w": 120, "h": 212 }, // n little pictures of w by h, across in a row
  "plain": "plain.mp4"
}
```

`keys`, `first`, `strip` and `plain` may be missing. Addresses are relative to the index; whatever `?query` the index was asked with goes along with all of them, so a signed address or a key works.

The i-th picture of the strip is from the middle of the i-th stretch: from second `(i + 0.5) * seconds / n`.

## A piece

Fragmented MP4 ([ISO BMFF](https://www.w3.org/TR/mse-byte-stream-format-isobmff/)): H.264 without B-frames, 8 bit 4:2:0, and AAC-LC. A piece is a row of `moof` and `mdat` pairs, one for each quarter second, and:

- begins with a key frame, at exactly the second that `at` says. Pieces begin at the first key frame that is at least 0.94 s after the beginning of the one before, and the last one isn't shorter than 0.3 s.
- needs no other piece: `tfdt` has the real time, on a clock where the first frame is at 0. There are no edit lists.
- has its sound first in every `mdat`, in the `traf` of track 2, and the frames after it, in the `traf` of track 1. A sample of sound belongs to the fragment it ends in.
- has its size in `bytes`, exactly. The player takes anything else for a fault of the connection, asks again past the browser's cache, and in the end plays `plain`.

The names of the pieces come from what is in them. Another copy of the film has other names, so they can be cached for good.

`flick check DIR` reads it all back: every frame and every bit of sound there, no holes, sound and picture together, a key frame where every piece begins.
