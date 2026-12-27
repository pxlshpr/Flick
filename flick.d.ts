/** One moment of a film. Times are in seconds, or in words like "1:05". */
export interface Moment {
  at: number;
  /** Where it ends. Left out: at the next moment, four seconds later at most. */
  to?: number;
  label: string;
}

/** The strip's little pictures: one picture with `n` of them, `across` in a row, each `w` by `h`. The i-th is from the
 *  middle of the i-th stretch of the film. */
export interface Strip {
  src: string;
  n: number;
  across: number;
  w: number;
  h: number;
}

/** What is in the index.json of a folder that `flick` made. docs/FORMAT.md explains every part. */
export interface Index {
  flick: 1;
  key: string;
  w: number;
  h: number;
  seconds: number;
  type: string;
  open: string;
  pieces: { name: string; at: number[]; bytes: number[] };
  keys?: number[];
  first?: string;
  strip?: Strip;
  plain?: string;
}

/** Everything about a film in one object, for `player.video = {…}`. */
export interface Video {
  /** A folder made by `flick` (its address ends in "/" or ".json"), or any ordinary video file. */
  src?: string;
  /** The picture it opens with. */
  poster?: string;
  /** Its size and length, when they are known before the film is: nothing on the page moves later. */
  width?: number;
  height?: number;
  seconds?: number;
  moments?: Moment[] | string;
  /** Where it begins when nobody says otherwise: a second, "0:14", or a moment (it, or its label). */
  start?: number | string | Moment;
  /** What a screen reader calls it. */
  label?: string;
  credentials?: RequestCredentials;

  /** In place of `src`, when its parts lie elsewhere: the address of index.json, or what is in it. */
  index?: string | Index;
  /** Where the files are that an `index` given as an object speaks of. */
  base?: string;
  /** The ordinary file, for browsers that cannot take pieces. */
  plain?: string;
  /** The same as `poster`. */
  first?: string;
  strip?: string | Strip;
}

export type State = 'rest' | 'play' | 'pause' | 'wait' | 'drag' | 'end' | 'trouble';

/** Everything the player says. */
export interface Words {
  play: string;
  pause: string;
  again: string;
  place: string;
  moments: string;
  video: string;
  sound: string;
  weak: string;
  gone: string;
  retry: string;
  /** While it fetches. The percent is null while nobody can know it. */
  getting(percent: number | null): string;
  going(time: string): string;
  /** For a screen reader: "0:14 of 0:32, the candles". */
  at(time: string, of: string, moment?: string): string;
}

/** What it measured, and what went wrong: { what: 'began', first: 180, … }. */
export type Note = { what: string } & Record<string, unknown>;

/** The attributes of <flick-video>, as they are written in HTML. */
export interface FlickVideoAttributes {
  src?: string;
  plain?: string;
  poster?: string;
  strip?: string;
  width?: number | string;
  height?: number | string;
  seconds?: number | string;
  /** JSON, or words: "0:14 the candles | 0:21-0:24 a kiss". */
  moments?: string;
  start?: number | string;
  label?: string;
  muted?: boolean | '';
  autoplay?: boolean | '';
  loop?: boolean | '';
  /** Takes the size of the box it is in. */
  fill?: boolean | '';
  /** How much is fetched before anybody taps. */
  preload?: 'auto' | 'metadata' | 'none';
  /** Seconds a moment begins to play before its time. 1 when it isn't said. */
  'run-up'?: number | string;
}

export interface FlickVideoEventMap {
  'flick-state': CustomEvent<{ state: State; at: number }>;
  'flick-here': CustomEvent<{ here: number; bytes: number; of: number }>;
  'flick-moment': CustomEvent<{ moment: Moment }>;
  'flick-end': CustomEvent<object>;
  'flick-note': CustomEvent<Note>;
}

/** <flick-video>. What has the name of something on a <video> does the same as there. */
export declare class FlickVideo extends HTMLElement {
  /** The words for every player: Object.assign(FlickVideo.words, { play: 'Abspielen' }). */
  static words: Words;
  /** Fetches the beginning of a film that has no player yet, in pieces of about a second. */
  static ahead(video: Video, pieces?: number, from?: number): void;

  src: string;
  poster: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  muted: boolean;
  autoplay: boolean;
  loop: boolean;
  fill: boolean;

  /** Everything at once. The same film given again changes nothing. */
  video: Video;
  get moments(): Moment[];
  set moments(list: Moment[] | string);
  /** The words for this one. Only the ones that change have to be given. */
  get words(): Words;
  set words(some: Partial<Words>);
  readonly state: State;
  /** Where it is, and how long it is, in seconds. */
  readonly at: number;
  readonly seconds: number;

  /** Plays, from `at` when it is given. The first call on a page has to come from a tap or a click: browsers want that
   *  before anything makes a sound. */
  play(at?: number): Promise<void>;
  pause(): void;
  toggle(): void;
  /** Goes to a second and plays on from there. With `stay` it stays paused if it was. */
  jump(at: number, how?: { stay?: boolean; moment?: Moment | null }): void;
  /** Goes to a moment: one of `moments`, or its label. */
  go(moment: Moment | string): void;
  /** Back to how it was before it ever played. */
  stop(): void;
  /** Fetches what it will begin with, or what is at `from`, before anybody asks. */
  ahead(pieces?: number, from?: number): void;
  /** How it stands, in detail: for tests, and for whoever wants to know more than the events say. */
  facts(): Record<string, unknown>;

  addEventListener<K extends keyof FlickVideoEventMap>(
    type: K,
    listener: (this: FlickVideo, e: FlickVideoEventMap[K]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (this: FlickVideo, e: HTMLElementEventMap[K]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
}
export declare const words: Words;
export default FlickVideo;

declare global {
  interface HTMLElementTagNameMap {
    'flick-video': FlickVideo;
  }
  // they bubble: a page can listen in one place for all its players
  interface HTMLElementEventMap extends FlickVideoEventMap {}
}
