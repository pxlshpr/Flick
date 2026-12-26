#!/usr/bin/env python3
"""The little film strip on the card that leads to the demo page: homecard.py FILMS OUT.svg

Twelve seconds, round and round: the film comes in, plays, a finger takes the strip, goes forward and back, lets go, and it plays on from there. A picture with its
own movement, not markup, so an extension that darkens pages leaves its colours alone; the same one on a light page and a dark one. Still where motion isn't wanted."""
import base64
import os
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'make'))
import json  # noqa: E402

import flick  # noqa: E402

films, out = sys.argv[1:3]
film = next(f for f in json.load(open(os.path.join(films, 'list.json'), encoding='utf-8')) if f['name'] == 'berry')
LONG, MOMENTS = film['seconds'], film['moments']
X, Y, W, H, N, R = 10, 34, 420, 52, 10, 13                          # the strip, how many pictures in it, its corners
CYCLE = 12.0

shots = []
for i in range(N):
    shots += ['-ss', f'{(i + .5) * LONG / N:.2f}', '-i', os.path.join(films, 'berry', 'plain.mp4')]
graph = ''.join(f'[{i}:v]trim=end_frame=1,scale={W * 2 // N}:{H * 2}:force_original_aspect_ratio=increase:flags=lanczos,crop={W * 2 // N}:{H * 2},setsar=1[p{i}];' for i in range(N)) + ''.join(f'[p{i}]' for i in range(N)) + f'hstack={N}[v]'
jpg = subprocess.run([flick.tool('ffmpeg'), '-v', 'error', '-nostdin', *shots, '-filter_complex', graph, '-map', '[v]', '-frames:v', '1', '-q:v', '4', '-map_metadata', '-1', '-f', 'mjpeg', '-'], check=True, capture_output=True).stdout

ease = lambda k: k * k * (3 - 2 * k)
def place(t):
    """Where the film is at a second of the round: it plays, is dragged forward, back, and plays on."""
    if t < .5: return 0
    if t < 4.3: return t - .5
    if t < 4.7: return 3.8
    if t < 6.1: return 3.8 + (18.4 - 3.8) * ease((t - 4.7) / 1.4)
    if t < 6.4: return 18.4
    if t < 7.3: return 18.4 + (13.2 - 18.4) * ease((t - 6.4) / .9)
    if t < 7.6: return 13.2
    return min(LONG, 13.2 + t - 7.6)
now = lambda s: max([k for k, m in enumerate(MOMENTS) if m['at'] <= s + 1e-6], default=-1)
pc = lambda t: f'{t / CYCLE * 100:.2f}'.rstrip('0').rstrip('.') + '%'
frames = lambda name, stops: f'@keyframes {name}{{' + ''.join(f'{pc(t)}{{{d}}}' for t, d in stops) + '}'
px = lambda s: f'{s / LONG * W:.1f}px'

ticks = [0, .5, 4.3] + [round(4.7 + .07 * k, 2) for k in range(21)] + [round(6.4 + .075 * k, 3) for k in range(13)] + [7.6, CYCLE]
css = [frames('head', [(t, f'transform:translateX({px(place(t))})') for t in ticks]),
       frames('seen', [(0, 'opacity:0'), (.35, 'opacity:1'), (11.5, 'opacity:1'), (11.9, 'opacity:0'), (CYCLE, 'opacity:0')]),
       # what has come: a window that slides open over the bright pictures, which stay where they are
       frames('window', [(0, f'transform:translateX({-W * .94:.0f}px)'), (.3, f'transform:translateX({-W * .9:.0f}px)'), (1.1, f'transform:translateX({-W * .52:.0f}px)'), (1.5, f'transform:translateX({-W * .4:.0f}px)'), (2.5, 'transform:none'), (CYCLE, 'transform:none')]),
       frames('still', [(0, f'transform:translateX({W * .94:.0f}px)'), (.3, f'transform:translateX({W * .9:.0f}px)'), (1.1, f'transform:translateX({W * .52:.0f}px)'), (1.5, f'transform:translateX({W * .4:.0f}px)'), (2.5, 'transform:none'), (CYCLE, 'transform:none')]),
       frames('bright', [(0, 'opacity:0'), (.35, 'opacity:1'), (11.5, 'opacity:1'), (11.9, 'opacity:0'), (CYCLE, 'opacity:0')]),
       frames('sheen', [(0, f'transform:translateX({-W * .3:.0f}px)'), (1.25, f'transform:translateX({W * 1.05:.0f}px)'), (1.26, f'transform:translateX({-W * .3:.0f}px)'), (2.5, f'transform:translateX({W * 1.05:.0f}px)'), (CYCLE, f'transform:translateX({W * 1.05:.0f}px)')]),
       frames('finger', [(0, 'opacity:0;transform:scale(1.7)'), (4.25, 'opacity:0;transform:scale(1.7)'), (4.45, 'opacity:1;transform:none'), (7.35, 'opacity:1;transform:none'), (7.65, 'opacity:0;transform:scale(1.55)'), (CYCLE, 'opacity:0;transform:scale(1.7)')])]
steps = [round(k / 100, 2) for k in range(int(CYCLE * 100) + 1)]
def stretches(on):
    """The times between which something is so."""
    got, since = [], None
    for t in steps:
        if on(t) and since is None: since = t
        if not on(t) and since is not None: got.append((since, t)); since = None
    return got + ([(since, CYCLE)] if since is not None else [])
def switch(name, on, off_, on_, soft=.12):
    stops = [(0, on_ if on(0) else off_)]
    for a, b in stretches(on):
        if a > 0: stops += [(max(stops[-1][0], a - soft / 2), off_), (a + soft / 2, on_)]
        if b < CYCLE: stops += [(max(stops[-1][0], b - soft / 2), on_), (b + soft / 2, off_)]
    return frames(name, stops + [(CYCLE, stops[-1][1])])
held = lambda t: 4.4 < t < 7.45
dots, says = [], []
for k, m in enumerate(MOMENTS):
    css.append(switch(f'd{k}', lambda t: .4 < t < 11.6 and now(place(t)) == k, 'transform:none', 'transform:scale(1.65)', .2))
    dots.append(f'<g transform="translate({X + m["at"] / LONG * W:.1f} {Y + H + 10})"><circle class="a dot" style="animation-name:d{k}" r="3.4" fill="#ff6f91" stroke="#211d28" stroke-width="1.3"/></g>')
    if any(held(t) and now(place(t)) == k for t in steps):
        css.append(switch(f'b{k}', lambda t: held(t) and now(place(t)) == k, 'opacity:0', 'opacity:1', .02)); w = 7.1 * len(m['label']) + 24
        says.append(f'<g class="a say{" rest" if k == 2 else ""}" style="animation-name:b{k}"><rect x="{-w / 2:.0f}" y="2" width="{w:.0f}" height="23" rx="11.5" fill="#211d28" stroke="#fff" stroke-opacity=".2"/><text y="18" text-anchor="middle">{m["label"]}</text></g>')
rest = 13.6                                                           # how it stands where nothing may move
open(out, 'w', encoding='utf-8').write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 104" width="440" height="104"><style>.a{{animation:{CYCLE:g}s linear infinite}}'
    f'.head{{animation-name:head;transform:translateX({px(rest)})}}.seen{{animation-name:seen}}.bright{{animation-name:bright}}.window{{animation-name:window}}.still{{animation-name:still}}.sheen{{animation-name:sheen;transform:translateX({W * 1.05:.0f}px)}}.finger{{animation-name:finger}}'
    '.say{opacity:0}.rest{opacity:1}text{font:700 12.5px ui-rounded,"SF Pro Rounded",system-ui,sans-serif;fill:#f7f4fa}' + ''.join(css) + '@media (prefers-reduced-motion:reduce){.a{animation:none!important}}</style>'
    f'<defs><clipPath id="s"><rect x="{X}" y="{Y}" width="{W}" height="{H}" rx="{R}"/></clipPath><clipPath id="w"><rect x="{X}" y="{Y}" width="{W}" height="{H}"/></clipPath>'
    f'<linearGradient id="g"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    f'<image id="p" x="{X}" y="{Y}" width="{W}" height="{H}" href="data:image/jpeg;base64,{base64.b64encode(jpg).decode()}"/></defs>'
    f'<g clip-path="url(#s)"><use href="#p" opacity=".34"/><rect class="a sheen" x="{X}" y="{Y}" width="{W * .28:.0f}" height="{H}" fill="url(#g)"/>'
    '<g class="a bright"><g class="a window"><g clip-path="url(#w)"><g class="a still"><use href="#p"/></g></g></g></g></g>'
    + ''.join(dots) +
    f'<g class="a seen"><g class="a head"><g transform="translate({X} 0)"><rect x="-4" y="{Y - 7}" width="8" height="{H + 14}" rx="4" fill="#000" opacity=".3"/><rect x="-2.6" y="{Y - 6}" width="5.2" height="{H + 12}" rx="2.6" fill="#fff"/>'
    f'<g transform="translate(0 {Y + H / 2:.0f})"><g class="a finger"><circle r="21" fill="#fff" fill-opacity=".36"/><circle r="21" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".9"/></g></g>'
    + ''.join(says) + '</g></g></g></svg>\n')
print(out, round(os.path.getsize(out) / 1024), 'KB, of which the pictures', round(len(jpg) / 1024))
