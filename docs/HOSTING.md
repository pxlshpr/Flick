# Hosting

A folder is static files. Any web server, bucket or CDN will do, and nothing has to run on it.

## Caching

- `*.m4s`: for good. Their names change with what is in them.
- Everything else (`index.json`, `strip.jpg`, `first.jpg`, `plain.mp4`): ask again each time, since a new copy of a film has the same names there.

nginx:

```nginx
location ~ \.m4s$ { add_header Cache-Control "public, max-age=31536000, immutable"; }
location /films/ { add_header Cache-Control "no-cache"; }
```

Vercel (`vercel.json`; the order matters, and `no-cache` is what it does by itself):

```json
{
  "headers": [
    { "source": "/films/(.*).m4s", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }
  ]
}
```

Netlify and Cloudflare Pages (`_headers`):

```
/films/*.m4s
  Cache-Control: public, max-age=31536000, immutable
```

Send `Content-Length`, and don't compress the pieces: there is nothing left to compress.

## HTTP/2 or HTTP/3

If it can: many small requests then share one connection. HTTP/1.1 works too, with keep-alive.

## The ordinary file

`plain.mp4`, and any `src` that is an ordinary file, needs a server that answers `Range` requests with `206`. Every real web server does. Without it an iPhone doesn't play the file at all. `python3 -m http.server` is the one that surprises people; `npx serve` is fine.

## From another origin

The films may lie somewhere else than the page. All their answers then need

```
Access-Control-Allow-Origin: *
```

or the origin of your page. The requests are simple ones, so there is no `OPTIONS` before them. To send cookies along, set `player.video = { src: '…', credentials: 'include' }`, and answer with `Access-Control-Allow-Credentials: true` and the origin itself instead of `*`.

An ordinary file from another origin plays without any of this. With the header it also gets its first picture and its frames under a finger.

## Private films

Whatever `?query` the index is asked with goes along with everything beside it: `src="https://media.example.com/film/index.json?token=…"`.

## Content-Security-Policy

```
script-src 'self' https://cdn.jsdelivr.net;
media-src 'self' blob:;
img-src 'self';
connect-src 'self';
```

`blob:` in `media-src` is what `MediaSource` needs. Films from another origin want it under `connect-src`, `img-src` and `media-src`. Leave out jsDelivr when you serve `flick.js` yourself. The player needs no `'unsafe-inline'`.

## Weight

A film at 720p has 1 to 2.5 Mbit/s: 3 to 5 MB for 20 seconds. A visitor who watches all of it fetches all of it, once. Before the first tap it is the index, the strip and the first second, about 0.3 MB, and only for films near the screen; with `preload="none"` nothing.
