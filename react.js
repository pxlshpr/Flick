'use client';
// Flick for React 18 and later, Next.js included.
//
//   import { Flick } from 'flick-video/react';
//   <Flick src="/film/" moments={[{ at: 14, label: 'the candles' }]} onEnded={next} ref={player} />
//
// Everything it is given is written as attributes, so what a server renders is already the whole player. There is no
// JSX in here, so nothing has to be built.
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import './flick.js';

/** What it calls, and the event that is behind it. */
const HEARS = {
  onPlay: 'play',
  onPlaying: 'playing',
  onPause: 'pause',
  onWaiting: 'waiting',
  onSeeking: 'seeking',
  onSeeked: 'seeked',
  onEnded: 'ended',
  onTimeUpdate: 'timeupdate',
  onLoadedMetadata: 'loadedmetadata',
  onDurationChange: 'durationchange',
  onVolumeChange: 'volumechange',
  onError: 'error',
  onState: 'flick-state',
  onHere: 'flick-here',
  onMoment: 'flick-moment',
  onNote: 'flick-note',
};
const FLAGS = ['autoplay', 'loop', 'muted', 'fill'];

export const Flick = forwardRef(function Flick(props, ref) {
  const { className, moments, start, runUp, autoPlay, words, video, ...rest } = props,
    el = useRef(null),
    now = useRef(props),
    put = { ref: el };
  now.current = props;
  useImperativeHandle(ref, () => el.current);

  for (const name in rest) if (!(name in HEARS)) put[name] = rest[name];
  if (className) put.class = className;
  if (moments != null) put.moments = typeof moments === 'string' ? moments : JSON.stringify(moments);
  if (start != null) put.start = typeof start === 'object' ? start.label : start;
  if (runUp != null) put['run-up'] = runUp;
  for (const flag of FLAGS)
    put[flag] = (flag === 'autoplay' ? (rest.autoplay ?? autoPlay) : rest[flag]) ? '' : undefined;

  // these two can't be written as attributes
  useEffect(() => {
    if (words) el.current.words = words;
  }, [words]);
  const same = video && JSON.stringify(video);
  useEffect(() => {
    if (same) el.current.video = JSON.parse(same);
  }, [same]);

  useEffect(() => {
    const player = el.current,
      stop = new AbortController();
    for (const [name, event] of Object.entries(HEARS))
      player.addEventListener(
        event,
        e => {
          const call = now.current[name];
          if (!call) return;
          if (name === 'onState') call(e.detail.state, e.detail.at);
          else if (name === 'onMoment') call(e.detail.moment);
          else call(event.startsWith('flick-') ? e.detail : e);
        },
        { signal: stop.signal },
      );
    return () => stop.abort();
  }, []);
  return createElement('flick-video', put);
});
export default Flick;
