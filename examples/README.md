# Examples

The pages here need the films that the tests make: `npm test` once, then `npm run try`, and open http://127.0.0.1:8536/examples/.

- [`one-line.html`](one-line.html): an ordinary MP4
- [`moments.html`](moments.html): moments, colours, and words that lead into the film
- [`swipe.html`](swipe.html): from film to film, as in a feed

And in frameworks, after `npm install github:pxlshpr/Flick` and `npx github:pxlshpr/Flick film.mp4 --out public`:

## React

```jsx
import { useRef } from 'react';
import { Flick } from 'flick-video/react';

export function Birthday() {
  const player = useRef(null);
  return (
    <>
      <Flick ref={player} src="/film/" moments={[{ at: 14, label: 'the candles' }]} />
      <button onClick={() => player.current.go('the candles')}>Show me the candles</button>
    </>
  );
}
```

## Next.js

The same. In a server component `<Flick>` works as it is; a page that listens to it or calls it needs `'use client'` at its top, as always.

```jsx
// app/page.jsx
import { Flick } from 'flick-video/react';

export default function Page() {
  return <Flick src="/film/" moments="0:14 the candles | 0:21 a kiss" />;
}
```

## Vue

```js
// vite.config.js
import vue from '@vitejs/plugin-vue';

export default {
  plugins: [vue({ template: { compilerOptions: { isCustomElement: tag => tag === 'flick-video' } } })],
};
```

```vue
<script setup>
import 'flick-video';
import { ref } from 'vue';
const player = ref(null);
</script>

<template>
  <flick-video ref="player" src="/film/" moments="0:14 the candles" @ended="player.play(0)"></flick-video>
</template>
```

## Svelte

```svelte
<script>
  import 'flick-video';
  let player;
</script>

<flick-video bind:this={player} src="/film/" moments="0:14 the candles" onended={() => player.play(0)}></flick-video>
```

## Astro, Eleventy, Hugo, WordPress, …

The two lines of HTML, in any template.
