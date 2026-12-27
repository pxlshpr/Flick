import type { Index } from '../flick.js';

export interface MakeOptions {
  /** No larger than this on its shorter side. 720 */
  side?: number;
  /** How close to the original: lower is closer, and larger. 25 */
  crf?: number;
  /** Seconds between whole pictures. 0.5; with 0.25 a large video follows a finger more smoothly, and is larger. */
  keys?: number;
  /** How many little pictures the strip has. 0: as many as suit its length. */
  strip?: number;
  /** Make plain.mp4, the ordinary file for browsers that cannot take pieces. true */
  plain?: boolean;
  /** Make first.jpg, the picture it opens with. true */
  first?: boolean;
  /** Make it even when nothing has changed. */
  again?: boolean;
  /** In the background, giving way to everything else on this machine. */
  gentle?: boolean;
}
/** Makes the playing copy of one video in the folder `out`, unless it is there already. Gives back what is in its
 *  index.json, and whether it was made now. Needs ffmpeg and ffprobe. */
export declare function make(video: string, out: string, options?: MakeOptions): Promise<Index & { new: boolean }>;
/** What is wrong with a folder that was made, in words. An empty list when all is well. */
export declare function check(out: string): Promise<string[]>;
/** What is in the index.json of a folder, or null. */
export declare function made(out: string): Index | null;
/** Something about the video that whoever asked should read. */
export declare class Trouble extends Error {}
