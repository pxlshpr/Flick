# Contributing

Fixes and improvements are welcome: a word in the documentation, a phone where something looks off, a whole new thing. If it is large, open an issue first and say what you have in mind, so that nobody's work is wasted.

## Run it

There is nothing to build. You need Node 20 or later and ffmpeg.

```sh
git clone https://github.com/pxlshpr/Flick && cd Flick
npm install
npx playwright-core install chromium webkit
npm test                     # makes ten films and their copies, then runs everything. 3 minutes
npm run try                  # http://127.0.0.1:8536/examples/
```

`npm test` makes the films it needs, once. `node test/all.mjs quick` leaves out the slow half. One group, one device, one test: `node test/rough.cjs iphone cut`.

On a computer that is busy with something else, the tests that measure times can come out wrong. Run them again when it is quiet.

## Find your way

- `flick.js` is the whole player, with a map at its top. `flick.d.ts` has its types, `react.js` the React component.
- `make/flick.mjs` makes the folders. `make/flick.py` is the same in Python, and `test/same.mjs` checks that both write the same bytes: change both.
- `docs/HOW-IT-WORKS.md` says why things are the way they are. Much of what looks odd in `flick.js` is there because a browser is.
- `test/serve.mjs` is a web server with bad connections. Put `/line-4000-250/` in front of an address and it comes at 4000 kbit/s, 250 ms late.

## Send it

- One thing per pull request, with a sentence about what was wrong and how you noticed.
- For a fault: a test that fails without your change, if it can be tested at all.
- `npm run format` lays the code out.
- Tell us which phones and browsers you tried it on. Most of what goes wrong goes wrong on one of them only.
- No new dependencies in the player, and please keep it small.

GitHub runs the tests for every pull request: in Chrome and Firefox at once, in Safari's engine when it has a Mac free ("cancelled" there means that none was). After a release, `test/public.sh` makes blank projects (HTML, React, Next.js) from what is public, the way the README says, and plays a film in each.

## What would be good to have

- **Captions**, from `<track>` or from the moments' own words
- A button for full screen, and one for picture in picture
- AirPlay and Cast while it plays in pieces
- Half and double speed
- AV1 or HEVC pieces where a browser takes them, with H.264 for the rest
- Two qualities, chosen by the speed that is measured anyway
- `flick` without ffmpeg on the machine, with WebCodecs or ffmpeg.wasm
- Words in other languages, ready to import
- Reports from real phones, above all older ones

## Be kind

People of every background and every level of experience are welcome here. Assume the best, explain rather than judge.

By contributing you agree that your work is published under the [MIT license](LICENSE).
