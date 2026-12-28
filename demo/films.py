#!/usr/bin/env python3
"""The four little films of the demo page: films.py DIR. Cuts them out of free clips in DIR/src and makes their playing copies in DIR/made, with DIR/made/list.json.
Only what isn't there yet, or has been cut differently since.

The clips are from Coverr (https://coverr.co/license: free, on websites too, may be edited, no credit needed; not the raw files, and no brand names: "logos in the
footage aren't licensed to you", so the shots with one on a lure and on a cap are left out). They don't belong in this repository, and their site doesn't want to be
fetched from by a script: download them by hand, and put them in DIR/src under the names below."""
import hashlib
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'make'))
import flick  # noqa: E402

CLIPS = dict(two_berries='Blueberries and strawberries (8320)', berries='Berries in containers (4909)', chop='Making Thai ice cream (4635)', cup='Thai berry ice cream (3877)', fishing='A guy is fishing on the rocks by the sea (7522)', waves='Waves crashing near the coast (4158)', sunset='Pink sunset timelapse (4178)', cafe='A girl spends time at an outdoor café (1287)', arrives='Underground subway arrival (6847)', leaves='Blue subway departing (5836)')
# name, title, colour of its buttons and the words on it, pictures a second, the cuts (clip, from, to), the moments (the cut it begins with, seconds into it, words)
FILMS = [
    ('berry', 'Berry ice cream', '#ff6f91', '#3a0713', 30,
     [('two_berries', 7.4, 12.1), ('berries', 1.0, 3.5), ('chop', 0.0, 3.4), ('chop', 12.0, 14.0), ('chop', 17.6, 21.4), ('cup', 1.0, 6.5)],
     [(1, 0, 'all the berries'), (2, 0, 'the chop'), (4, 0, 'turning purple'), (5, 0, 'ready to eat')]),
    ('sea', 'A day by the sea', '#5cc8ee', '#04222e', 24,
     [('fishing', 2.54, 3.46), ('fishing', 3.55, 5.46), ('fishing', 5.55, 7.6), ('fishing', 9.5, 11.4), ('fishing', 11.47, 13.4), ('waves', 9.6, 12.4), ('waves', 17.2, 23.9), ('sunset', 1.0, 5.0)],
     [(2, 0, 'getting ready'), (4, 0, 'a bite'), (6, 0, 'the big wave'), (7, 0, 'pink sky')]),
    ('cafe', 'Coffee break', '#ff8a70', '#3b0d04', 24, [('cafe', 4.62, 18.6)], [(0, 2.88, 'that laugh'), (0, 5.8, 'a quiet minute'), (0, 8.28, 'the swirl'), (0, 11.13, 'first spoon')]),
    ('train', 'The blue train', '#ffc93c', '#2c2000', 30, [('arrives', 1.6, 9.6), ('leaves', 4.6, 12.6)], [(0, 1.9, 'here it comes'), (1, 0, 'off again'), (1, 4.4, 'and gone')]),
]
SIZE = dict(side=864, crf=27)                                        # 1.4 to 2.3 Mbit/s: on a phone hard to tell from 1080, at less than half of what that costs

def main(root):
    src, cut, made = (os.path.join(root, x) for x in ('src', 'cut', 'made'))
    for d in (src, cut, made):
        os.makedirs(d, exist_ok=True)
    said = []
    missing = [c for c in CLIPS if not os.path.exists(os.path.join(src, c + '.mp4'))]
    if missing:
        sys.exit('Not in ' + src + ':\n' + '\n'.join(f'  {c}.mp4, on coverr.co called "{CLIPS[c]}", 1080p' for c in missing))
    for name, title, accent, on, fps, cuts, moments in FILMS:
        film = os.path.join(cut, f"{name}-{hashlib.sha1(repr((fps, cuts)).encode()).hexdigest()[:6]}.mp4")
        if not os.path.exists(film):
            parts, graph = [], []
            for k, (clip, a, b) in enumerate(cuts):
                parts += ['-ss', str(a), '-t', f'{b - a:.3f}', '-i', os.path.join(src, clip + '.mp4')]
                graph.append(f'[{k}:v]fps={fps},scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v{k}]')
            graph.append(''.join(f'[v{k}]' for k in range(len(cuts))) + f'concat=n={len(cuts)}:v=1:a=0[v]')
            subprocess.run([flick.tool('ffmpeg'), '-v', 'error', '-nostdin', '-y', *parts, '-filter_complex', ';'.join(graph), '-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '13', film + '.part.mp4'], check=True)
            os.replace(film + '.part.mp4', film)
        got = flick.make(film, os.path.join(made, name), **SIZE)
        starts = [sum(b - a for _, a, b in cuts[:k]) for k in range(len(cuts))]
        said.append(dict(name=name, title=title, accent=accent, on=on, seconds=got['seconds'], moments=[dict(at=round(starts[k] + s, 2), label=words) for k, s, words in moments]))
        size = sum(got['pieces']['bytes'])
        print(f"{name}: {got['seconds']:.1f} s, {size / 1e6:.1f} MB, {size * 8e-6 / got['seconds']:.2f} Mbit/s, {flick.check(os.path.join(made, name)) or 'all well'}", flush=True)
    with open(os.path.join(made, 'list.json'), 'w', encoding='utf-8') as f:
        json.dump(said, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[1])
