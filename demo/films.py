#!/usr/bin/env python3
"""The four little films of the demo page: films.py DIR. Fetches free clips from Coverr (https://coverr.co/license: free, may be edited, no credit needed), cuts them
together, and makes their playing copies in DIR/made, with DIR/made/list.json. Only what isn't there yet. The clips themselves don't belong in this repository."""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'make'))
import flick  # noqa: E402

CLIPS = dict(two_berries='coverr-blueberries-and-strawberries-8320', berries='coverr-berries-in-containers-4909', chop='coverr-making-thai-ice-cream-4635', cup='coverr-thai-berry-ice-cream-3877', fishing='coverr-a-guy-is-fishing-on-the-rocks-by-the-sea-7522', waves='coverr-waves-crashing-near-the-coast-4158', sunset='coverr-pink-sunset-timelapse-4178', cafe='coverr-a-girl-spends-time-at-an-outdoor-caf-1287', arrives='coverr-underground-subway-arrival-6847', leaves='coverr-blue-subway-departing-5836')
# name, title, colour of its buttons and the words on it, pictures a second, the cuts (clip, from, to), the moments (the cut it begins with, seconds into it, words)
FILMS = [
    ('berry', 'Berry ice cream', '#ff6f91', '#3a0713', 30,
     [('two_berries', 7.4, 12.1), ('berries', 1.0, 3.5), ('chop', 0.0, 3.4), ('chop', 12.0, 14.0), ('chop', 17.6, 21.4), ('cup', 1.0, 6.5)],
     [(1, 0, 'all the berries'), (2, 0, 'the chop'), (4, 0, 'turning purple'), (5, 0, 'ready to eat')]),
    ('sea', 'A day by the sea', '#5cc8ee', '#04222e', 24,
     [('fishing', 0.0, 1.46), ('fishing', 2.54, 3.46), ('fishing', 3.55, 5.46), ('fishing', 5.55, 9.43), ('fishing', 9.5, 11.4), ('fishing', 11.47, 13.4), ('waves', 9.6, 12.4), ('waves', 17.2, 23.9), ('sunset', 1.0, 5.0)],
     [(3, 1.6, 'the cast'), (5, 0, 'a bite'), (7, 0, 'the big wave'), (8, 0, 'pink sky')]),
    ('cafe', 'At the café', '#ff8a70', '#3b0d04', 24, [('cafe', 0.0, 18.6)], [(0, 4.55, 'a call'), (0, 7.5, 'that laugh'), (0, 12.9, 'the swirl'), (0, 15.75, 'first spoon')]),
    ('train', 'The blue train', '#ffc93c', '#2c2000', 30, [('arrives', 0.0, 9.6), ('leaves', 4.6, 12.6)], [(0, 2.6, 'here it comes'), (1, 0, 'off again'), (1, 4.4, 'and gone')]),
]


def main(root):
    src, cut, made = (os.path.join(root, x) for x in ('src', 'cut', 'made'))
    for d in (src, cut, made):
        os.makedirs(d, exist_ok=True)
    said = []
    for name, title, accent, on, fps, cuts, moments in FILMS:
        film = os.path.join(cut, name + '.mp4')
        if not os.path.exists(film):
            for clip in {c[0] for c in cuts}:
                f = os.path.join(src, clip + '.mp4')
                if not os.path.exists(f):
                    subprocess.run(['curl', '-sL', '--fail', '-A', 'Mozilla/5.0', '-o', f + '.part', f'https://cdn.coverr.co/videos/{CLIPS[clip]}/1080p.mp4'], check=True)
                    os.replace(f + '.part', f)
            parts, graph = [], []
            for k, (clip, a, b) in enumerate(cuts):
                parts += ['-ss', str(a), '-t', f'{b - a:.3f}', '-i', os.path.join(src, clip + '.mp4')]
                graph.append(f'[{k}:v]fps={fps},scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v{k}]')
            graph.append(''.join(f'[v{k}]' for k in range(len(cuts))) + f'concat=n={len(cuts)}:v=1:a=0[v]')
            subprocess.run([flick.tool('ffmpeg'), '-v', 'error', '-nostdin', '-y', *parts, '-filter_complex', ';'.join(graph), '-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '13', film + '.part.mp4'], check=True)
            os.replace(film + '.part.mp4', film)
        got = flick.make(film, os.path.join(made, name), side=1080, crf=23, keys=.25)
        starts = [sum(b - a for _, a, b in cuts[:k]) for k in range(len(cuts))]
        said.append(dict(name=name, title=title, accent=accent, on=on, seconds=got['seconds'], moments=[dict(at=round(starts[k] + s, 2), label=words) for k, s, words in moments]))
        size = sum(got['pieces']['bytes'])
        print(f"{name}: {got['seconds']:.1f} s, {size / 1e6:.1f} MB, {size * 8e-6 / got['seconds']:.2f} Mbit/s, {flick.check(os.path.join(made, name)) or 'all well'}", flush=True)
    with open(os.path.join(made, 'list.json'), 'w', encoding='utf-8') as f:
        json.dump(said, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[1])
