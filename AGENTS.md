# For AI agents working on this repository

To *use* Flick in a project, read [llms.txt](llms.txt). This page is for changing Flick itself. [CONTRIBUTING.md](CONTRIBUTING.md) is for everybody, and applies to you too.

- `flick.js` is one file on purpose: no build step, no dependencies, no TypeScript. Keep it that way. It has a map at its top.
- Read [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) before you change how something is fetched, seeked or started. Code that looks superfluous is usually there because of one browser; `git log -S` finds the reason.
- Check a change with `node test/line.mjs` (seconds, no browser) when it touches the network, and with `node test/rough.cjs` and `node test/ordinary.cjs` otherwise. `npm test` runs everything. They need ffmpeg and Playwright's browsers.
- A timing test that fails on a busy machine is run again alone before anything is concluded from it.
- `make/flick.mjs` and `make/flick.py` make the same files. Change both, and run `node test/same.mjs`.
- The public interface is what [docs/REFERENCE.md](docs/REFERENCE.md) and `flick.d.ts` say. When it changes, change both, `react.d.ts`, `llms.txt` and `CHANGELOG.md`. `node test/docs.mjs` finds what was forgotten.
- Names that begin with `_` are private. CSS variables of the player's own begin with `--_`, the ones for the page with `--flick-`.
- `index.json` has a format number. A change that an older player couldn't play needs a new one, and a very good reason.
- Write comments and documentation in plain words, for somebody who hasn't seen this before.
- Run `npm run format` at the end.
