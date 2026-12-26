/** What make/flick.py writes as index.json. */
export interface Index {
  flick: 1; key: string; w: number; h: number; seconds: number; type: string; open: string;
  pieces: { name: string; at: number[]; bytes: number[] }; keys?: number[];
  first?: string; strip?: Strip; plain?: string;
}
/** One picture that holds n little ones, `across` in a row, each w by h; the i-th is from the middle of the i-th stretch of the video. */
export interface Strip { src: string; n: number; across: number; w: number; h: number }
export interface Moment { at: number; to?: number; label: string }
export interface Video {
  /** The address of index.json, or what is in it (then `base` says where its files are). */
  index?: string | Index; base?: string;
  /** The ordinary file, for what cannot take pieces. */
  plain?: string;
  first?: string; strip?: string | Strip; width?: number; height?: number; seconds?: number;
  moments?: Moment[]; label?: string; credentials?: RequestCredentials;
  /** Where it begins when nobody says otherwise: a second, or one of the moments (it, or its label) with its run-up. */
  start?: number | string | Moment;
}
export type State = 'rest' | 'play' | 'pause' | 'wait' | 'drag' | 'end' | 'trouble';
export interface Words {
  play: string; pause: string; again: string; place: string; moments: string; video: string; weak: string; gone: string; retry: string; sound: string;
  getting(percent: number | null): string; going(time: string): string; at(time: string, of: string, moment?: string): string;
}
export type Note = { what: string } & Record<string, unknown>;
export declare const words: Words;
export declare class FlickVideo extends HTMLElement {
  static words: Words;
  /** Fetches the beginning of a video that has no player yet. */
  static ahead(video: Video, pieces?: number, from?: number): void;
  video: Video; moments: Moment[];
  get words(): Words; set words(some: Partial<Words>);
  readonly state: State; readonly at: number; readonly seconds: number;
  play(at?: number): void; pause(): void; toggle(): void; stop(): void;
  jump(at: number, how?: { stay?: boolean; moment?: Moment | null }): void;
  go(moment: Moment | string): void;
  /** Fetches what it will begin with, or what is at `from`, before anybody asks. */
  ahead(pieces?: number, from?: number): void;
  facts(): Record<string, unknown>;
}
export default FlickVideo;
declare global {
  interface HTMLElementTagNameMap { 'flick-video': FlickVideo }
  interface HTMLElementEventMap {
    'flick-state': CustomEvent<{ state: State; at: number }>; 'flick-here': CustomEvent<{ here: number; bytes: number; of: number }>;
    'flick-end': CustomEvent<object>; 'flick-moment': CustomEvent<{ moment: Moment }>; 'flick-note': CustomEvent<Note>;
  }
}
