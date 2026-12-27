#!/usr/bin/env python3
"""flick: makes the playing copy of short videos, for the Flick player.

    flick.py VIDEO...  --out DIR       a folder for each video in DIR, named after the file: DIR/<name>/index.json and what it names
    flick.py FOLDER    --out DIR       every video in FOLDER. Only what is new, or has changed, is made
    flick.py check DIR...              looks again at what was made: every piece there, whole, and sound and picture still together

  --name NAME      call the folder something else (one video only)
  --side 720       no larger than this on its shorter side
  --crf 25         how close to the original (lower is closer, and larger)
  --no-plain       leave out plain.mp4, the ordinary file: for a site that gives the player the original instead
  --no-first       leave out first.jpg, the picture it opens with
  --strip 0        how many little pictures the strip has (0: as many as suit its length)
  --keys 0.5       seconds between whole pictures: 0.25 follows a finger more smoothly in a large video, and is larger
  --again          make it even when nothing has changed
  --gentle         in the background, giving way to everything else on this machine
  --json           say what was made as lines of JSON

What it makes, for each video:

    index.json     what the player reads: size, length, the opening bytes, where each piece starts and how large it is
    NAME-0.m4s …   the video itself in pieces of about a second. Another copy has another NAME: store them for good
    strip.jpg      the little pictures of the strip
    first.jpg      the first picture, full size
    plain.mp4      the ordinary file: older iPhones, AirPlay, saving

From Python:  import flick; flick.make('in.mp4', 'out/in')  gives back what is in index.json.
Needs ffmpeg and ffprobe, and nothing else. Python 3.9 or later. The files are written aside and put in place whole.
"""
import argparse
import base64
import hashlib
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile

FORMAT = 1                      # goes up only when a player made for the old one could not play the new one
HOW = 'a'                       # goes up when the same video should be made again
PIECE = 1.0                     # seconds in a piece, about
KEYS = 0.5                      # seconds between whole pictures: what makes it follow a finger
PART = 0.25                     # a piece is written in parts this long: Chrome shows nothing of a part until all of it is there, and a whole second is too long for that
VIDEOS = ('.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp')
STRIP_H, STRIP_SIZE = 180, 26000 # a little picture: high enough for a strip of 60 points on a phone with three dots to a point, and never more dots than this


class Trouble(Exception):
    """Something about this video that whoever asked should read."""


def tool(name):
    got = os.environ.get('FLICK_' + name.upper()) or shutil.which(name)
    for d in ('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'):
        got = got or (os.path.join(d, name) if os.path.exists(os.path.join(d, name)) else None)
    if not got:
        raise Trouble(f'{name} is needed, and is not here')
    return got


def run(cmd, gentle=False):
    if gentle:
        cmd = ['nice', '-n', '15', *cmd]
        if sys.platform == 'darwin':
            cmd = ['taskpolicy', '-c', 'utility', *cmd]
    r = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True)
    if r.returncode:
        raise Trouble(' '.join(r.stderr.decode('utf-8', 'replace').split())[-400:] or f'{os.path.basename(cmd[0])} ended with {r.returncode}')
    return r.stdout


# ---------- what the video is ----------

def ratio(s, default=0.0):
    try:
        a, b = str(s).replace(':', '/').split('/')
        return float(a) / float(b) if float(b) else default
    except ValueError:
        return default


def look(src):
    j = json.loads(run([tool('ffprobe'), '-v', 'error', '-show_streams', '-show_format', '-of', 'json', src]))
    videos = [s for s in j['streams'] if s['codec_type'] == 'video' and not (s.get('disposition') or {}).get('attached_pic')]
    if not videos:
        raise Trouble('there is no video in it')
    v, a = videos[0], next((s for s in j['streams'] if s['codec_type'] == 'audio' and s.get('sample_rate') not in (None, '0')), None)
    turned = next((int(round(float(d['rotation']))) for d in v.get('side_data_list') or [] if 'rotation' in d), 0) % 360
    sar = ratio(v.get('sample_aspect_ratio') or '1:1', 1.0) or 1.0
    w, h = v['width'] * sar, v['height']
    if turned in (90, 270):
        w, h = h, w
    return dict(v=v, a=a, w=w, h=h, fps=ratio(v.get('avg_frame_rate') or '0/1'), hdr=v.get('color_transfer') in ('arib-std-b67', 'smpte2084'),
                v_index=v['index'], a_index=a and a['index'])


def sound_is_fine(src, about):
    """The sound can go in as it is: ordinary AAC that begins with the picture and has no holes. Otherwise it is made again."""
    a = about['a']
    if a['codec_name'] != 'aac' or a.get('profile') != 'LC' or int(a.get('channels') or 0) not in (1, 2) or int(a.get('bit_rate') or 0) > 200000:
        return False
    rows = run([tool('ffprobe'), '-v', 'error', '-select_streams', str(about['a_index']), '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', src]).decode().split()
    times = [float(r.strip(',')) for r in rows if r.strip(',') not in ('', 'N/A')]
    if not times:
        return False
    one = 1024 / float(a['sample_rate'])
    first = next((t for t in times if t + one > 0), times[0])
    begins = float(about['v'].get('start_time') or 0)
    return first - begins < one + .005 and all(abs(b - a - one) < .02 for a, b in zip(times, times[1:]))


# ---------- one pass through ffmpeg: a clean copy, whole pictures where the pieces will begin ----------

def copy(src, about, out, side, crf, gentle, keys=KEYS):
    w, h = about['w'], about['h']
    scale = min(1.0, side / min(w, h))
    w, h = (max(2, int(round(x * scale / 2)) * 2) for x in (w, h))
    pictures = []
    if about['hdr']:                                                      # an iPhone's bright video, brought to what every browser shows
        pictures.append('zscale=t=linear:npl=203,format=gbrpf32le,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv' if has_filter('zscale')
                        else 'format=p010le,hwupload,scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le')
    if about['fps'] > 61:
        pictures.append('fps=60')
    pictures += [f'scale={w}:{h}:flags=lanczos', 'setsar=1', 'format=yuv420p']
    rate = 1600 if min(w, h) <= 480 else 2600 if min(w, h) <= 720 else 4500        # a busy second may not become too heavy for a slow line
    cmd = [tool('ffmpeg'), '-v', 'error', '-nostdin', '-y']
    if about['hdr'] and not has_filter('zscale'):
        cmd += ['-init_hw_device', 'videotoolbox']
    cmd += ['-i', src, '-map', f'0:{about["v_index"]}']
    if about['a']:
        cmd += ['-map', f'0:{about["a_index"]}']
    cmd += ['-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1', '-vf', ','.join(pictures), '-fps_mode', 'passthrough',
            '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-maxrate', f'{rate}k', '-bufsize', f'{rate}k', '-profile:v', 'high', '-bf', '0',
            '-force_key_frames', f'expr:gte(t,n_forced*{keys})', '-x264-params', 'scenecut=0:keyint=infinite:open-gop=0',
            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-video_track_timescale', '90000']
    if gentle:
        cmd += ['-threads', '2']
    if about['a']:
        if sound_is_fine(src, about):
            cmd += ['-c:a', 'copy']
        else:
            cmd += ['-af', 'aresample=async=1:first_pts=0', '-c:a', 'aac', '-b:a', '128k' if int(about['a'].get('channels') or 2) > 1 else '80k', '-ac', '1' if int(about['a'].get('channels') or 2) == 1 else '2',
                    '-ar', '48000' if int(about['a']['sample_rate']) not in (44100, 48000) else about['a']['sample_rate']]
    run(cmd + ['-movflags', '+faststart', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-f', 'mp4', out], gentle)


_filters = {}


def has_filter(name):
    if not _filters:
        for line in run([tool('ffmpeg'), '-hide_banner', '-filters']).decode().splitlines():
            bits = line.split()
            if len(bits) > 2:
                _filters[bits[1]] = True
    return name in _filters


# ---------- reading an ordinary MP4 ----------

def boxes(d, a=0, b=None):
    """(kind, start of what is in it, end) of each box between a and b."""
    b = len(d) if b is None else b
    while a + 8 <= b:
        n, kind = struct.unpack_from('>I4s', d, a)
        head = 8
        if n == 1:
            n, head = struct.unpack_from('>Q', d, a + 8)[0], 16
        elif n == 0:
            n = b - a
        if n < head:
            raise Trouble('the copy came out broken')
        yield kind.decode('latin1'), a + head, a + n
        a += n


def inside(d, a, b, *path):
    for want in path:
        a, b = next(((x, y) for kind, x, y in boxes(d, a, b) if kind == want), (None, None))
        if a is None:
            return None
    return a, b


def tracks(path):
    """Every track of an MP4: what it is, and each of its samples as (start, length, size, where, whole picture?), times in seconds from the video's zero."""
    with open(path, 'rb') as f:
        d = f.read()
    top = {kind: (a, b) for kind, a, b in boxes(d)}
    a, b = top['moov']
    clock = struct.unpack_from('>I', d, inside(d, a, b, 'mvhd')[0] + (20 if d[inside(d, a, b, 'mvhd')[0]] else 12))[0]
    out = []
    for kind, ta, tb in boxes(d, a, b):
        if kind != 'trak':
            continue
        what = d[inside(d, ta, tb, 'mdia', 'hdlr')[0] + 8:][:4].decode('latin1')
        x = inside(d, ta, tb, 'mdia', 'mdhd')[0]
        scale = struct.unpack_from('>I', d, x + (20 if d[x] else 12))[0]
        sa, sb = inside(d, ta, tb, 'mdia', 'minf', 'stbl')
        t = {k: (p, q) for k, p, q in boxes(d, sa, sb)}
        n4 = lambda p, i=0: struct.unpack_from('>I', d, p + 4 * i)[0]
        times, lengths, at = [], [], 0
        p = t['stts'][0] + 4
        for i in range(n4(p)):
            many, each = struct.unpack_from('>II', d, p + 4 + 8 * i)
            for _ in range(many):
                times.append(at)
                lengths.append(each)
                at += each
        if 'ctts' in t and what == 'vide':
            p = t['ctts'][0] + 4
            if any(struct.unpack_from('>i', d, p + 8 + 8 * i)[0] for i in range(n4(p))):
                raise Trouble('the copy has its pictures out of order')
        p = t['stsz'][0] + 4
        same, many = n4(p), n4(p, 1)
        sizes = [same] * many if same else list(struct.unpack_from(f'>{many}I', d, p + 8))
        if 'co64' in t:
            p = t['co64'][0] + 4
            chunks = struct.unpack_from(f'>{n4(p)}Q', d, p + 4)
        else:
            p = t['stco'][0] + 4
            chunks = struct.unpack_from(f'>{n4(p)}I', d, p + 4)
        p = t['stsc'][0] + 4
        runs = [struct.unpack_from('>III', d, p + 4 + 12 * i) for i in range(n4(p))]
        where, r, s = [], 0, 0
        for c, start in enumerate(chunks, 1):
            while r + 1 < len(runs) and runs[r + 1][0] <= c:
                r += 1
            for _ in range(runs[r][1]):
                if s < many:
                    where.append(start)
                    start += sizes[s]
                    s += 1
        keys = None
        if 'stss' in t:
            p = t['stss'][0] + 4
            keys = {k - 1 for k in struct.unpack_from(f'>{n4(p)}I', d, p + 4)}
        shift = 0.0                                                       # an edit list says what is to be skipped, or waited for, at the beginning
        e = inside(d, ta, tb, 'edts', 'elst')
        if e:
            p = e[0]
            wide = d[p]
            for i in range(n4(p + 4)):
                span, begins = struct.unpack_from('>Qq', d, p + 8 + 20 * i) if wide else struct.unpack_from('>Ii', d, p + 8 + 12 * i)
                if begins == -1:
                    shift += span / clock
                else:
                    shift -= begins / scale
                    break
        if not len(times) == len(sizes) == len(where):
            raise Trouble('the copy came out broken')
        out.append(dict(what=what, scale=scale, stsd=d[t['stsd'][0] - 8:t['stsd'][1]], shift=shift, data=d,
                        samples=[(times[i], lengths[i], sizes[i], where[i], keys is None or i in keys) for i in range(many)]))
    return out


def codec(stsd):
    """How a browser wants the codec named: avc1.64001f, mp4a.40.2."""
    i = stsd.find(b'avcC')
    if i > 0:
        return 'avc1.' + stsd[i + 5:i + 8].hex()
    i = stsd.find(b'esds')
    if i > 0:
        j = stsd.find(b'\x05', i + 12)                                     # the decoder's own words: a length of one to four bytes, then the kind of AAC
        while j > 0:
            k = j + 1
            while stsd[k] & 0x80:
                k += 1
            if 2 <= stsd[k] <= 64:
                kind = stsd[k + 1] >> 3
                if kind == 31:
                    kind = 32 + ((stsd[k + 1] & 7) << 3 | stsd[k + 2] >> 5)
                if kind in (2, 5, 29):
                    return f'mp4a.40.{kind}'
            j = stsd.find(b'\x05', j + 1)
        return 'mp4a.40.2'
    raise Trouble('a kind of sound or picture the player does not know')


# ---------- writing the pieces ----------

def box(kind, *parts):
    body = b''.join(parts)
    return struct.pack('>I', len(body) + 8) + kind.encode('latin1') + body


def full(kind, version, flags, *parts):
    return box(kind, struct.pack('>I', version << 24 | flags), *parts)


UNITY = struct.pack('>9I', 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)


def opening(ts, w, h, seconds):
    """What a browser needs before any piece: the sizes and the codecs, and no pictures yet."""
    traks, trexs = [], []
    for t in ts:
        video = t['what'] == 'vide'
        tkhd = full('tkhd', 0, 7, struct.pack('>5I', 0, 0, t['id'], 0, 0), b'\0' * 8, struct.pack('>4H', 0, 0, 0 if video else 0x100, 0), UNITY,
                    struct.pack('>2I', w << 16 if video else 0, h << 16 if video else 0))
        mdia = box('mdia', full('mdhd', 0, 0, struct.pack('>4I2H', 0, 0, t['scale'], 0, 0x55c4, 0)),
                   full('hdlr', 0, 0, b'\0' * 4, t['what'].encode(), b'\0' * 12, b'flick\0'),
                   box('minf', full('vmhd', 0, 1, b'\0' * 8) if video else full('smhd', 0, 0, b'\0' * 4), box('dinf', full('dref', 0, 0, struct.pack('>I', 1), full('url ', 0, 1))),
                       box('stbl', t['stsd'], full('stts', 0, 0, b'\0' * 4), full('stsc', 0, 0, b'\0' * 4), full('stsz', 0, 0, b'\0' * 8), full('stco', 0, 0, b'\0' * 4))))
        traks.append(box('trak', tkhd, mdia))
        trexs.append(full('trex', 0, 0, struct.pack('>5I', t['id'], 1, 0, 0, 0)))
    mvhd = full('mvhd', 0, 0, struct.pack('>4I', 0, 0, 1000, 0), struct.pack('>IH', 0x10000, 0x100), b'\0' * 10, UNITY, b'\0' * 24, struct.pack('>I', len(ts) + 1))
    return box('ftyp', b'iso6\0\0\0\0iso6iso5mp41') + box('moov', mvhd, box('mvex', full('mehd', 0, 0, struct.pack('>I', round(seconds * 1000))), *trexs), *traks)


def part(number, runs):
    """One part of a piece. runs: (track, when it starts in its own clock, [(length, size, where, whole)]). The sound's bytes go first: then what has arrived
    of the pictures can be shown at once, before the rest is here."""
    def moof(at):
        trafs = []
        for t, start, samples in runs:
            video = t['what'] == 'vide'
            rows = b''.join(struct.pack('>3I', length, size, 0x02000000 if whole else 0x01010000) if video else struct.pack('>2I', length, size) for length, size, _, whole in samples)
            trafs.append(box('traf', full('tfhd', 0, 0x20020, struct.pack('>2I', t['id'], 0x01010000 if video else 0x02000000)), full('tfdt', 1, 0, struct.pack('>Q', start)),
                             full('trun', 0, 0x701 if video else 0x301, struct.pack('>Ii', len(samples), at[t['id']]), rows)))
        return box('moof', full('mfhd', 0, 0, struct.pack('>I', number + 1)), *trafs)
    zero = {t['id']: 0 for t, _, _ in runs}
    size, at = len(moof(zero)) + 8, {}
    for t, _, samples in runs:
        at[t['id']] = size
        size += sum(s[1] for s in samples)
    return moof(at) + box('mdat', *(t['data'][where:where + n] for t, _, samples in runs for _, n, where, _ in samples))


def cut(path, out):
    """The clean copy, cut into pieces in the folder out. Gives what the index says about them."""
    with open(path, 'rb') as f:                                           # named after what is in them: whoever stores a piece can keep it for good
        named = hashlib.sha256(HOW.encode() + f.read()).hexdigest()[:10]
    ts = tracks(path)
    video = next(t for t in ts if t['what'] == 'vide')
    sound = next((t for t in ts if t['what'] == 'soun' and t['samples']), None)
    i = video['stsd'].find(b'avc1')
    w, h = struct.unpack_from('>2H', video['stsd'], i + 28)
    video['id'] = 1
    # every sample's own place on the one clock everything goes by, whole ticks, first picture at 0
    vs, rate = video['samples'], video['scale']
    begins = round((vs[0][0] / rate + video['shift']) * rate)              # a picture that comes a little after the sound is shown from the start
    times = [max(0, round((s[0] / rate + video['shift']) * rate)) for s in vs]
    times[0] = 0
    if begins < 0:
        raise Trouble('the copy begins before its own beginning')
    ends = times[1:] + [times[-1] + max(vs[-1][1], rate // 60)]
    if any(b <= a for a, b in zip(times, times[1:])):
        raise Trouble('two pictures of the copy are at the same moment')
    heard = []
    if sound:
        sound['id'] = 2
        r = sound['scale']
        heard = [(round((s[0] / r + sound['shift']) * r), s[1], s[2], s[3]) for s in sound['samples']]
        heard = [s for s in heard if s[0] > -8]                            # what was before the beginning was only there to warm up the decoder
        if heard and heard[0][0] < 0:
            heard = [(max(0, s[0]), *s[1:]) for s in heard]
        last = (heard[-1][0] + heard[-1][1]) / r if heard else 0
        if last > ends[-1] / rate:                                         # the last picture stays while the sound goes on
            ends[-1] = round(last * rate)
    keys = [i for i, s in enumerate(vs) if s[4]]
    if not keys or keys[0]:
        raise Trouble('the copy does not begin with a whole picture')
    starts = [0]
    for k in keys:
        if times[k] - times[starts[-1]] >= (PIECE - .06) * rate:
            starts.append(k)
    if len(starts) > 1 and ends[-1] - times[starts[-1]] < .3 * rate:       # not a crumb of its own at the very end
        starts.pop()
    seconds = ends[-1] / rate
    head = opening([sound, video] if heard else [video], w, h, seconds)
    sizes = []
    for n, a in enumerate(starts):
        b = starts[n + 1] if n + 1 < len(starts) else len(vs)
        parts = [a]
        for i in range(a, b):
            if times[i] - times[parts[-1]] >= (PART - .004) * rate and ends[b - 1] - times[i] >= .06 * rate:
                parts.append(i)
        data = b''
        for k, c in enumerate(parts):
            d = parts[k + 1] if k + 1 < len(parts) else b
            runs = [(video, times[c], [(ends[i] - times[i], vs[i][2], vs[i][3], vs[i][4]) for i in range(c, d)])]
            if heard:                                                      # each bit of sound goes with the part it ends in, so every piece can be heard from its first moment
                r = sound['scale']
                lo = times[c] / rate * r if c else -1
                hi = times[d] / rate * r if d < len(vs) else float('inf')
                mine = [s for s in heard if lo < s[0] + s[1] <= hi]
                if mine:
                    runs.insert(0, (sound, mine[0][0], [((mine[j + 1][0] if j + 1 < len(mine) else mine[j][0] + mine[j][1]) - mine[j][0], mine[j][2], mine[j][3], True) for j in range(len(mine))]))
            data += part(n * 100 + k, runs)
        sizes.append(len(data))
        with open(os.path.join(out, f'{named}-{n}.m4s'), 'wb') as f:
            f.write(data)
    kinds = [codec(video['stsd'])] + ([codec(sound['stsd'])] if heard else [])
    place = lambda i: round(times[i] / rate, 3)
    return dict(w=w, h=h, seconds=round(seconds, 3), type=f'video/mp4; codecs="{", ".join(kinds)}"', open=base64.b64encode(head).decode(),
                pieces=dict(name=named + '-{n}.m4s', at=[place(i) for i in starts], bytes=sizes), keys=[place(k) for k in keys])


# ---------- the strip and the first picture ----------

def pictures(path, out, about, strip, first, gentle):
    w, h, s = about['w'], about['h'], about['seconds']
    n = strip or max(10, min(24, round(s)))
    each_h = min(STRIP_H, h, int((STRIP_SIZE * h / w) ** .5)) // 2 * 2
    each_w = max(2, round(w * each_h / h / 2) * 2)
    across = max(1, min(n, 4000 // each_w))
    down = -(-n // across)
    if first:
        run([tool('ffmpeg'), '-v', 'error', '-nostdin', '-y', '-i', path, '-frames:v', '1', '-q:v', '4', '-huffman', 'optimal', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', os.path.join(out, 'first.jpg')], gentle)
        about['first'] = 'first.jpg'
    # the picture in the middle of each stretch; the last one is given again where the video ends before the sheet is full
    run([tool('ffmpeg'), '-v', 'error', '-nostdin', '-y', '-i', path, '-an', '-vf',
         f"select='gte(t,(selected_n+0.5)*{s / n:.5f})',scale={each_w}:{each_h}:flags=area,tpad=stop_mode=clone:stop={n},trim=end_frame={n},tile={across}x{down}",
         '-fps_mode', 'passthrough', '-frames:v', '1', '-q:v', '5', '-huffman', 'optimal', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', os.path.join(out, 'strip.jpg')], gentle)
    about['strip'] = dict(src='strip.jpg', n=n, across=across, w=each_w, h=each_h)


# ---------- one video ----------

def key_of(src, settings):
    h = hashlib.sha256(json.dumps([FORMAT, HOW, settings], sort_keys=True).encode())
    with open(src, 'rb') as f:
        for part in iter(lambda: f.read(1 << 20), b''):
            h.update(part)
    return h.hexdigest()[:10]


def made(out):
    try:
        with open(os.path.join(out, 'index.json'), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def files(about):
    """Every file an index speaks of, with its size where the index knows it."""
    p = about['pieces']
    out = {p['name'].replace('{n}', str(n)): size for n, size in enumerate(p['bytes'])}
    out.update({f: None for f in (about.get('plain'), about.get('first'), (about.get('strip') or {}).get('src')) if f})
    return out


def whole(out, about):
    try:
        return all(os.path.getsize(os.path.join(out, f)) == n if n else os.path.getsize(os.path.join(out, f)) for f, n in files(about).items())
    except OSError:
        return False


def make(src, out, side=720, crf=25, plain=True, first=True, strip=0, again=False, gentle=False, keys=KEYS):
    """The playing copy of one video, in the folder out. Does nothing when it is there already. Gives back its index; ['new'] says whether it was made now."""
    if not os.path.isfile(src):
        raise Trouble('there is no such file')
    how = dict(side=side, crf=crf, plain=plain, first=first, strip=strip)
    if keys != KEYS:                                                      # said only when it is another, so that what was made before stays as it is
        how['keys'] = keys
    key = key_of(src, how)
    was = made(out)
    if was and not again and was.get('key') == key and whole(out, was):
        return dict(was, new=False)
    above = os.path.dirname(os.path.abspath(out))
    os.makedirs(above, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='.flick-', dir=above)
    try:
        about = look(src)
        clean = os.path.join(tmp, 'plain.mp4')
        copy(src, about, clean, side, crf, gentle, keys)
        index = dict(flick=FORMAT, key=key, **cut(clean, tmp))
        pictures(clean, tmp, index, strip, first, gentle)
        if plain:
            index['plain'] = 'plain.mp4'
        else:
            os.remove(clean)
        with open(os.path.join(tmp, 'index.json'), 'w', encoding='utf-8') as f:
            json.dump(index, f, separators=(',', ':'))
        os.chmod(tmp, 0o755)
        old = None
        if os.path.isdir(out):                                             # whoever is watching the old one still finds its pieces until the new one is in place
            old = tempfile.mkdtemp(prefix='.flick-old-', dir=above)
            os.replace(out, os.path.join(old, 'was'))
        os.replace(tmp, out)
        if old:
            shutil.rmtree(old, ignore_errors=True)
        return dict(index, new=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def check(out):
    """What is wrong with a made video, as a list of words; empty when all is well. Every picture and every bit of sound is read back from the pieces."""
    about, wrong = made(out), []
    if not about:
        return ['there is no index']
    if not whole(out, about):
        return ['a file is missing, or cut short']
    p = about['pieces']
    with tempfile.NamedTemporaryFile(suffix='.mp4') as f:
        f.write(base64.b64decode(about['open']))
        for n in range(len(p['bytes'])):
            with open(os.path.join(out, p['name'].replace('{n}', str(n))), 'rb') as g:
                f.write(g.read())
        f.flush()
        got = json.loads(run([tool('ffprobe'), '-v', 'error', '-show_entries', 'packet=codec_type,pts_time,dts_time,duration_time,flags', '-of', 'json', f.name]))['packets']
        said = subprocess.run([tool('ffmpeg'), '-v', 'warning', '-nostdin', '-i', f.name, '-fps_mode', 'passthrough', '-enc_time_base:v', '1:90000', '-f', 'null', '-'],
                              capture_output=True, text=True).stderr.strip()
    if said:
        wrong.append('ffmpeg said: ' + ' '.join(said.split())[:200])
    v = [(float(x['pts_time']), float(x.get('duration_time') or 0), 'K' in x['flags']) for x in got if x['codec_type'] == 'video']
    a = [(float(x['pts_time']), float(x.get('duration_time') or 0)) for x in got if x['codec_type'] == 'audio']
    if any(float(x['pts_time']) != float(x['dts_time']) for x in got if x['codec_type'] == 'video'):
        wrong.append('pictures out of order')
    if v[0][0] != 0:
        wrong.append(f'the first picture is at {v[0][0]}')
    hole = max((y[0] - x[0] - x[1] for x, y in zip(v, v[1:])), default=0)
    if abs(hole) > .002:
        wrong.append(f'a hole of {hole:.3f} s between pictures')
    if a:
        hole = max((abs(y[0] - x[0] - x[1]) for x, y in zip(a, a[1:])), default=0)
        if hole > .03:
            wrong.append(f'a hole of {hole:.3f} s in the sound')
        if a[0][0] > .05:
            wrong.append(f'the sound begins at {a[0][0]}')
    whole_at = [x[0] for x in v if x[2]]
    for t in p['at']:
        if min(abs(t - k) for k in whole_at) > .002:
            wrong.append(f'the piece at {t} does not begin with a whole picture')
    if about.get('plain'):
        rows = json.loads(run([tool('ffprobe'), '-v', 'error', '-show_entries', 'packet=codec_type,pts_time,size', '-of', 'json', os.path.join(out, about['plain'])]))['packets']
        for kind, mine in (('video', v), ('audio', a)):
            his = [float(x['pts_time']) for x in rows if x['codec_type'] == kind]
            his = [t for t in his if t > -.0002] if kind == 'audio' else his
            if len(his) != len(mine):
                wrong.append(f'{len(mine)} of {len(his)} bits of {kind}')
            elif max((abs(x - y[0]) for x, y in list(zip(his, mine))[1:]), default=0) > .002:
                wrong.append(f'the {kind} has moved by up to {max(abs(x - y[0]) for x, y in list(zip(his, mine))[1:]):.3f} s')
    return wrong


# ---------- from the command line ----------

def main(args=None):
    args = sys.argv[1:] if args is None else args
    if args[:1] == ['check']:
        bad = 0
        for d in args[1:]:
            for out in ([d] if made(d) else sorted(os.path.join(d, x) for x in os.listdir(d) if made(os.path.join(d, x)))):
                wrong = check(out)
                bad += bool(wrong)
                print(f'{os.path.basename(os.path.abspath(out))}: {"; ".join(wrong) or "all well"}', flush=True)
        return 1 if bad else 0
    p = argparse.ArgumentParser(prog='flick.py', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('what', nargs='+')
    p.add_argument('--out', required=True)
    p.add_argument('--name')
    p.add_argument('--side', type=int, default=720)
    p.add_argument('--crf', type=int, default=25)
    p.add_argument('--strip', type=int, default=0)
    p.add_argument('--keys', type=float, default=KEYS)
    for flag in ('no-plain', 'no-first', 'again', 'gentle', 'json'):
        p.add_argument('--' + flag, action='store_true')
    o = p.parse_args(args)
    todo = []
    for w in o.what:
        todo += sorted(os.path.join(w, f) for f in os.listdir(w) if f.lower().endswith(VIDEOS) and not f.startswith('.')) if os.path.isdir(w) else [w]
    if o.name and len(todo) != 1:
        p.error('--name is for one video')
    names = [o.name or os.path.splitext(os.path.basename(f))[0] for f in todo]
    twice = {n for n in names if names.count(n) > 1}
    if twice:
        p.error('two videos would go in the same folder: ' + ', '.join(sorted(twice)))
    failed = 0
    for k, (f, name) in enumerate(zip(todo, names), 1):
        try:
            got = make(f, os.path.join(o.out, name), side=o.side, crf=o.crf, plain=not o.no_plain, first=not o.no_first, strip=o.strip, again=o.again, gentle=o.gentle, keys=o.keys)
            size = sum(got['pieces']['bytes'])
            line = dict(name=name, new=got['new'], seconds=got['seconds'], w=got['w'], h=got['h'], pieces=len(got['pieces']['at']), bytes=size, done=k, of=len(todo))
            words = f'{name}: {"made" if got["new"] else "there already"}, {got["seconds"]:.1f} s, {got["w"]}x{got["h"]}, {len(got["pieces"]["at"])} pieces, {size / 1e6:.1f} MB ({size * 8 / 1e6 / got["seconds"]:.2f} Mbit/s)'
        except (Trouble, OSError, StopIteration, KeyError, struct.error) as e:
            failed += 1
            line = dict(name=name, error=str(e) or type(e).__name__, done=k, of=len(todo))
            words = f'{name}: NOT MADE. {line["error"]}'
        print(json.dumps(line, ensure_ascii=False) if o.json else words, flush=True)
    return 1 if failed else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Trouble as e:
        sys.exit(str(e))
