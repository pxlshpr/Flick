'use client';
// Flick in a React or Next site. Copy flick.js and flick.d.ts next to this file. (It isn't called Flick.tsx, because a Mac takes that and flick.js for the same name.)
//
//   const player = useRef<FlickVideo>(null);
//   <FlickPlayer ref={player} video={{ index: '/videos/birthday/index.json', moments: [{ at: 14, label: 'the candles' }] }} style={{ height: '80dvh' }} fill />
//   <button onClick={() => player.current?.play(13)}>The candles</button>      a phone wants the first play() inside a tap
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import './flick.js';                                               // by itself: an import that is only used for its types is left out of the page
import type { FlickVideo, Moment, Note, State, Video } from './flick.js';

type Props = {
  video: Video; fill?: boolean; loop?: boolean; className?: string; style?: CSSProperties;
  onState?: (state: State, at: number) => void; onEnd?: () => void; onMoment?: (moment: Moment) => void; onNote?: (note: Note) => void;
};
export const FlickPlayer = forwardRef<FlickVideo, Props>(function FlickPlayer({ video, fill, loop, className, style, ...on }, ref) {
  const el = useRef<FlickVideo>(null), now = useRef(on);
  now.current = on;
  useImperativeHandle(ref, () => el.current!);
  const same = JSON.stringify(video);                               // a new object with the same video in it is no new video
  useEffect(() => { el.current!.video = JSON.parse(same); }, [same]);
  useEffect(() => {
    const e = el.current!, stop = new AbortController(), how = { signal: stop.signal };
    e.addEventListener('flick-state', x => now.current.onState?.(x.detail.state, x.detail.at), how);
    e.addEventListener('flick-end', () => now.current.onEnd?.(), how);
    e.addEventListener('flick-moment', x => now.current.onMoment?.(x.detail.moment), how);
    e.addEventListener('flick-note', x => now.current.onNote?.(x.detail), how);
    return () => stop.abort();
  }, []);
  return createElement('flick-video', { ref: el, class: className, style, fill: fill ? '' : undefined, loop: loop ? '' : undefined });
});
