import type {
  CSSProperties,
  DetailedHTMLProps,
  ForwardRefExoticComponent,
  HTMLAttributes,
  ReactNode,
  RefAttributes,
} from 'react';
import type { FlickVideo, FlickVideoAttributes, Moment, Note, State, Video, Words } from './flick.js';

type Media =
  | 'onPlay'
  | 'onPlaying'
  | 'onPause'
  | 'onWaiting'
  | 'onSeeking'
  | 'onSeeked'
  | 'onEnded'
  | 'onTimeUpdate'
  | 'onLoadedMetadata'
  | 'onDurationChange'
  | 'onVolumeChange'
  | 'onError';

export interface FlickProps
  extends
    Omit<HTMLAttributes<FlickVideo>, Media | 'children'>,
    Omit<FlickVideoAttributes, 'moments' | 'start' | 'run-up' | 'muted' | 'autoplay' | 'loop' | 'fill'>,
    Partial<Record<Media, (event: Event) => void>> {
  /** A list, or words: "0:14 the candles | 0:21-0:24 a kiss". */
  moments?: Moment[] | string;
  /** Where it begins: a second, "0:14", or a moment (it, or its label). */
  start?: number | string | Moment;
  /** Seconds a moment begins to play before its time. 1 when it isn't said. */
  runUp?: number;
  muted?: boolean;
  autoplay?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  /** Takes the size of the box it is in. */
  fill?: boolean;
  /** Everything at once, in place of `src` and what goes with it. */
  video?: Video;
  /** Its words in another language, or in other ones. Only the ones that change have to be given. */
  words?: Partial<Words>;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  onState?: (state: State, at: number) => void;
  onMoment?: (moment: Moment) => void;
  onHere?: (how: { here: number; bytes: number; of: number }) => void;
  onNote?: (note: Note) => void;
}
export declare const Flick: ForwardRefExoticComponent<FlickProps & RefAttributes<FlickVideo>>;
export default Flick;

// for whoever writes <flick-video> itself
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'flick-video': DetailedHTMLProps<HTMLAttributes<FlickVideo>, FlickVideo> &
        FlickVideoAttributes & { class?: string };
    }
  }
}
